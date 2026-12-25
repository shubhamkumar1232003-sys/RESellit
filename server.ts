import dotenv from 'dotenv';
dotenv.config();

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import {
  actionTokenExpiryIso,
  generateOpaqueToken,
  hashPassword,
  hashStableToken,
  sanitizeUrl,
  sessionExpiryIso,
  verifyEnvPasscode,
  verifyPassword,
} from './server/auth.ts';
import { createId, store, toPublicProfile, toSelfProfile, UPLOADS_DIR } from './server/store.ts';
import type {
  AdminActivityLogRecord,
  NotificationRecord,
  ProductCondition,
  ProductRecord,
  ProfileRecord,
} from './server/types.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

interface AuthRequest extends Request {
  user?: ProfileRecord;
  tokenHash?: string;
}

const wsClients = new Map<string, Set<WebSocket>>();

function pushWsEvent(userId: string, event: string, payload: unknown): void {
  const sockets = wsClients.get(userId);
  if (!sockets || sockets.size === 0) return;
  const serialized = JSON.stringify({ event, payload });
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function logAdminActivity(
  admin: ProfileRecord,
  action: string,
  entityType: string,
  entityId: string,
  details: string,
): void {
  const entry: AdminActivityLogRecord = {
    id: createId('log'),
    adminId: admin.id,
    adminName: admin.fullName,
    action,
    entityType,
    entityId,
    details: details.slice(0, 400),
    createdAt: new Date().toISOString(),
  };
  store.state.adminActivityLogs.unshift(entry);
  if (store.state.adminActivityLogs.length > 500) {
    store.state.adminActivityLogs = store.state.adminActivityLogs.slice(0, 500);
  }
}

function createNotification(params: {
  userId: string;
  type: NotificationRecord['type'];
  title: string;
  body: string;
  linkPath: string;
}): NotificationRecord {
  const notification: NotificationRecord = {
    id: createId('ntf'),
    userId: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    linkPath: params.linkPath,
    read: false,
    createdAt: new Date().toISOString(),
  };
  store.state.notifications.unshift(notification);
  store.commit();
  pushWsEvent(params.userId, 'notification:created', notification);
  return notification;
}

function getAuthenticatedUserFromToken(
  rawToken: string,
): { user: ProfileRecord; tokenHash: string } | null {
  if (!rawToken) return null;
  const tokenHash = hashStableToken(rawToken);
  const session = store.state.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    store.state.sessions = store.state.sessions.filter((s) => s.tokenHash !== tokenHash);
    store.commit();
    return null;
  }
  const user = store.state.profiles.find((p) => p.id === session.userId);
  if (!user || user.suspended) return null;
  return { user, tokenHash };
}

const SESSION_COOKIE_NAME = 'resellit_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isSecureRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  if (req.secure) return true;
  return false;
}

function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    'HttpOnly',
  ];
  if (isSecureRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isSecureRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractBearer(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice('Bearer '.length).trim();
}

function extractAuthToken(req: Request): { token: string; source: 'bearer' | 'cookie' | 'none' } {
  const bearer = extractBearer(req);
  if (bearer) return { token: bearer, source: 'bearer' };
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
  if (cookieToken) return { token: cookieToken, source: 'cookie' };
  return { token: '', source: 'none' };
}

function verifyCsrfForCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (String(req.headers['x-requested-with'] || '') === 'RESellit') return true;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return false;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  if (!expectedHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const { token } = extractAuthToken(req);
  if (token) {
    const resolved = getAuthenticatedUserFromToken(token);
    if (resolved) {
      req.user = resolved.user;
      req.tokenHash = resolved.tokenHash;
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const { token, source } = extractAuthToken(req);
  if (source === 'cookie' && !verifyCsrfForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-site request blocked.' });
    return;
  }
  const resolved = getAuthenticatedUserFromToken(token);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = resolved.user;
  req.tokenHash = resolved.tokenHash;
  next();
}

function isServerAdmin(user: ProfileRecord): boolean {
  if (user.role === 'admin') return true;
  return store.state.adminRoles.some((r) => r.userId === user.id);
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  const { token, source } = extractAuthToken(req);
  if (source === 'cookie' && !verifyCsrfForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-site request blocked.' });
    return;
  }
  const resolved = getAuthenticatedUserFromToken(token);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isServerAdmin(resolved.user)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  req.user = resolved.user;
  req.tokenHash = resolved.tokenHash;
  next();
}

function sanitizeSafeLink(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '/';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  return sanitizeUrl(trimmed) || '/';
}

function enrichProduct(product: ProductRecord, viewerId?: string) {
  const seller = store.state.profiles.find((p) => p.id === product.sellerId);
  const category = store.state.categories.find((c) => c.slug === product.categorySlug);
  const favoriteCount = store.state.favorites.filter((f) => f.productId === product.id).length;
  const isFavorited = viewerId
    ? store.state.favorites.some((f) => f.userId === viewerId && f.productId === product.id)
    : false;
  return {
    ...product,
    currency: product.currency || store.state.websiteSettings.defaultCurrency || 'INR',
    categoryName: category?.name ?? 'General',
    favoriteCount,
    isFavorited,
    seller: seller
      ? toPublicProfile(seller, {
          includePhone: product.contactPreference === 'message_and_phone',
          includeEmail: product.contactPreference === 'email',
        })
      : {
          id: product.sellerId,
          fullName: 'Campus Student',
          college: product.college,
          bio: '',
          avatarUrl: '',
          emailVerified: false,
          isDemo: product.isDemo,
          createdAt: product.createdAt,
        },
  };
}

function pruneExpiredTokens(): void {
  const now = Date.now();
  store.state.sessions = store.state.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  store.state.actionTokens = store.state.actionTokens.filter(
    (t) => new Date(t.expiresAt).getTime() > now,
  );
}

function saveValidatedImage(dataUrl: string, maxBytes: number): { url?: string; error?: string } {
  const match = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    return { error: 'Only JPEG, PNG, and WebP images are supported.' };
  }
  const mime = match[1];
  const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
  const buffer = Buffer.from(match[3], 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) {
    return { error: `Image must be smaller than ${Math.round(maxBytes / (1024 * 1024) * 10) / 10} MB.` };
  }
  const isJpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length > 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.length > 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (mime === 'image/jpeg' && !isJpeg) ||
    (mime === 'image/png' && !isPng) ||
    (mime === 'image/webp' && !isWebp)
  ) {
    return { error: 'File contents do not match the declared image format.' };
  }
  const filename = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return { error: 'Invalid upload destination.' };
  }
  fs.writeFileSync(targetPath, buffer);
  return { url: `/uploads/${filename}` };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

// Validation schemas
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  college: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(24).optional().default(''),
  avatarUrl: z.string().max(400).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  college: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(24).optional(),
  showPhone: z.boolean().optional(),
  bio: z.string().trim().max(400).optional(),
  avatarUrl: z.string().max(400).optional(),
});

const productCreateSchema = z.object({
  title: z.string().trim().min(4).max(120),
  categorySlug: z.string().trim().min(1).max(60),
  description: z.string().trim().min(15).max(2000),
  price: z.coerce.number().positive().max(10000000),
  originalPrice: z.coerce.number().positive().max(10000000).nullable().optional(),
  condition: z.enum(['New', 'Like New', 'Good', 'Fair']),
  images: z.array(z.string().max(400)).min(1).max(6),
  college: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(120),
  contactPreference: z.enum(['message', 'message_and_phone', 'email']).default('message'),
});

const productUpdateSchema = productCreateSchema.partial().extend({
  status: z.enum(['pending', 'active', 'rejected', 'sold', 'archived', 'removed']).optional(),
  rejectionReason: z.string().trim().max(400).optional(),
  isFeatured: z.boolean().optional(),
});

const reportCreateSchema = z.object({
  targetType: z.enum(['product', 'user']),
  targetId: z.string().trim().min(1).max(80),
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().max(1000).optional().default(''),
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(2000),
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().max(60).optional(),
  description: z.string().trim().max(240).optional().default(''),
  iconName: z.string().trim().max(40).optional().default('Package'),
  imageUrl: z.string().max(400).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const bannerSchema = z.object({
  heading: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).optional().default(''),
  imageUrl: z.string().max(400).optional().default(''),
  buttonText: z.string().trim().max(40).optional().default(''),
  buttonLink: z.string().trim().max(240).optional().default('/explore'),
  isEnabled: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

const faqSchema = z.object({
  question: z.string().trim().min(5).max(240),
  answer: z.string().trim().min(5).max(1500),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const developerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  designation: z.string().trim().max(120).optional().default(''),
  photoUrl: z.string().max(400).optional().default(''),
  shortIntro: z.string().trim().max(320).optional().default(''),
  biography: z.string().trim().max(3000).optional().default(''),
  skills: z.array(z.string().trim().min(1).max(40)).max(30).optional().default([]),
  projects: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(100),
        description: z.string().trim().max(400).optional().default(''),
        url: z.string().max(300).optional().default(''),
      }),
    )
    .max(12)
    .optional()
    .default([]),
  githubUrl: z.string().max(300).optional().default(''),
  linkedinUrl: z.string().max(300).optional().default(''),
  portfolioUrl: z.string().max(300).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  isVisible: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

// Simple in-memory rate limiter for auth & contact routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${keyPrefix}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    next();
  };
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.path.startsWith('/api/auth') || req.path.startsWith('/api/admin')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

// Safe image upload serving
app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.sendFile(resolved);
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// ---------- Public Site Config & CMS ----------
app.get('/api/site/config', (_req, res) => {
  res.json({
    settings: store.state.websiteSettings,
    homepage: store.state.homepageContent,
    about: store.state.aboutContent,
    banners: store.state.siteBanners
      .filter((b) => b.isEnabled)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    faqs: store.state.faqs
      .filter((f) => f.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    developers: store.state.developerProfiles
      .filter((d) => d.isVisible)
      .sort((a, b) => a.sortOrder - b.sortOrder),
  });
});

// ---------- Categories & Marketplace Public ----------
app.get('/api/categories', (_req, res) => {
  const categories = store.state.categories
    .filter((c) => c.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => ({
      ...cat,
      productCount: store.state.products.filter(
        (p) => p.categorySlug === cat.slug && p.status === 'active',
      ).length,
    }));
  res.json({ categories });
});

app.get('/api/marketplace/stats', (_req, res) => {
  const activeProducts = store.state.products.filter((p) => p.status === 'active');
  const campuses = new Set(activeProducts.map((p) => p.college.toLowerCase().trim()));
  res.json({
    activeListings: activeProducts.length,
    registeredStudents: store.state.profiles.filter((p) => !p.suspended).length,
    campuses: campuses.size,
    demoListings: activeProducts.filter((p) => p.isDemo).length,
  });
});

app.get('/api/products', optionalAuth, (req: AuthRequest, res) => {
  const search = String(req.query['search'] || '').trim().toLowerCase();
  const category = String(req.query['category'] || '').trim().toLowerCase();
  const condition = String(req.query['condition'] || '').trim();
  const sort = String(req.query['sort'] || 'newest').trim();
  const minPriceRaw = req.query['minPrice'];
  const maxPriceRaw = req.query['maxPrice'];
  const trending = req.query['trending'] === 'true';
  const featured = req.query['featured'] === 'true';
  const page = Math.max(1, Number(req.query['page'] || 1) || 1);
  const limit = Math.min(48, Math.max(1, Number(req.query['limit'] || 12) || 12));

  let items = store.state.products.filter((p) => p.status === 'active');

  if (search) {
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        p.college.toLowerCase().includes(search) ||
        p.location.toLowerCase().includes(search),
    );
  }
  if (category && category !== 'all') {
    items = items.filter((p) => p.categorySlug === category);
  }
  if (condition && condition !== 'all') {
    const allowedConditions: ProductCondition[] = ['New', 'Like New', 'Good', 'Fair'];
    if (allowedConditions.includes(condition as ProductCondition)) {
      items = items.filter((p) => p.condition === condition);
    }
  }
  if (minPriceRaw !== undefined && minPriceRaw !== '') {
    const min = Number(minPriceRaw);
    if (Number.isFinite(min)) items = items.filter((p) => p.price >= min);
  }
  if (maxPriceRaw !== undefined && maxPriceRaw !== '') {
    const max = Number(maxPriceRaw);
    if (Number.isFinite(max)) items = items.filter((p) => p.price <= max);
  }
  if (featured) {
    items = items.filter((p) => p.isFeatured);
  } else if (trending) {
    items = items.filter((p) => p.isTrending || p.isFeatured || p.views >= 100);
  }

  if (sort === 'price_asc') {
    items.sort((a, b) => a.price - b.price);
  } else if (sort === 'price_desc') {
    items.sort((a, b) => b.price - a.price);
  } else if (sort === 'popular') {
    items.sort((a, b) => b.views - a.views);
  } else {
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paged = items.slice((page - 1) * limit, page * limit);

  res.json({
    products: paged.map((p) => enrichProduct(p, req.user?.id)),
    pagination: { page, limit, total, totalPages },
  });
});

app.get('/api/products/:id', optionalAuth, (req: AuthRequest, res) => {
  const product = store.state.products.find((p) => p.id === req.params.id);
  const canViewHidden =
    req.user && (isServerAdmin(req.user) || product?.sellerId === req.user.id);
  if (!product || (product.status !== 'active' && product.status !== 'sold' && !canViewHidden)) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  product.views += 1;
  store.commit();

  const similar = store.state.products
    .filter(
      (p) =>
        p.id !== product.id &&
        p.status === 'active' &&
        (p.categorySlug === product.categorySlug || p.college === product.college),
    )
    .slice(0, 4)
    .map((p) => enrichProduct(p, req.user?.id));

  res.json({
    product: enrichProduct(product, req.user?.id),
    similar,
  });
});

// ---------- Safe Image Uploads ----------
app.post('/api/uploads', requireAuth, (req: AuthRequest, res) => {
  const result = saveValidatedImage(String(req.body?.dataUrl || ''), 2 * 1024 * 1024);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ url: result.url });
});

app.post('/api/uploads/signup-avatar', rateLimit('avatar', 10, 60_000), (req, res) => {
  const result = saveValidatedImage(String(req.body?.dataUrl || ''), 1 * 1024 * 1024);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ url: result.url });
});

// ---------- Authentication ----------
app.post('/api/auth/register', rateLimit('register', 12, 60_000), (req, res) => {
  pruneExpiredTokens();
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  if (store.state.profiles.some((p) => p.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const user: ProfileRecord = {
    id: createId('usr'),
    email,
    passwordHash: hashPassword(parsed.data.password),
    fullName: parsed.data.fullName,
    college: parsed.data.college,
    phone: parsed.data.phone || '',
    showPhone: false,
    bio: '',
    avatarUrl: sanitizeUrl(parsed.data.avatarUrl || ''),
    role: 'student',
    emailVerified: false,
    suspended: false,
    blockedUserIds: [],
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };
  store.state.profiles.push(user);

  const sessionToken = generateOpaqueToken();
  store.state.sessions.push({
    tokenHash: hashStableToken(sessionToken),
    userId: user.id,
    expiresAt: sessionExpiryIso(),
    createdAt: now,
  });

  const verifyToken = generateOpaqueToken();
  store.state.actionTokens.push({
    tokenHash: hashStableToken(verifyToken),
    userId: user.id,
    purpose: 'email_verify',
    expiresAt: actionTokenExpiryIso(),
    createdAt: now,
  });

  createNotification({
    userId: user.id,
    type: 'verification',
    title: 'Verify your student email',
    body: 'Confirm your email address in your dashboard profile to unlock verified campus status.',
    linkPath: '/dashboard?tab=profile',
  });

  store.commitNow();
  setSessionCookie(req, res, sessionToken);
  res.status(201).json({
    token: sessionToken,
    user: toSelfProfile(user),
    verificationCode: verifyToken,
  });
});

app.post('/api/auth/login', rateLimit('login', 20, 60_000), (req, res) => {
  pruneExpiredTokens();
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const user = store.state.profiles.find((p) => p.email.toLowerCase() === email);
  if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.suspended) {
    res.status(403).json({ error: 'This account has been suspended by moderation.' });
    return;
  }

  const sessionToken = generateOpaqueToken();
  store.state.sessions.push({
    tokenHash: hashStableToken(sessionToken),
    userId: user.id,
    expiresAt: sessionExpiryIso(),
    createdAt: new Date().toISOString(),
  });
  store.commitNow();
  setSessionCookie(req, res, sessionToken);

  res.json({ token: sessionToken, user: toSelfProfile(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const { token, source } = extractAuthToken(req);
  if (source === 'cookie' && !verifyCsrfForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-site request blocked.' });
    return;
  }
  if (token) {
    const tokenHash = hashStableToken(token);
    store.state.sessions = store.state.sessions.filter((s) => s.tokenHash !== tokenHash);
    store.commitNow();
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const unreadNotifications = store.state.notifications.filter(
    (n) => n.userId === req.user!.id && !n.read,
  ).length;
  const unreadMessages = store.state.messages.filter((m) => {
    const conv = store.state.conversations.find((c) => c.id === m.conversationId);
    if (!conv) return false;
    if (conv.buyerId !== req.user!.id && conv.sellerId !== req.user!.id) return false;
    return m.senderId !== req.user!.id && !m.readBy.includes(req.user!.id);
  }).length;
  res.json({
    user: toSelfProfile(req.user!),
    unreadNotifications,
    unreadMessages,
  });
});

app.post('/api/auth/request-verification', requireAuth, (req: AuthRequest, res) => {
  pruneExpiredTokens();
  const verifyToken = generateOpaqueToken();
  store.state.actionTokens = store.state.actionTokens.filter(
    (t) => !(t.userId === req.user!.id && t.purpose === 'email_verify'),
  );
  store.state.actionTokens.push({
    tokenHash: hashStableToken(verifyToken),
    userId: req.user!.id,
    purpose: 'email_verify',
    expiresAt: actionTokenExpiryIso(),
    createdAt: new Date().toISOString(),
  });
  store.commitNow();
  res.json({ verificationCode: verifyToken });
});

app.post('/api/auth/verify-email', (req, res) => {
  pruneExpiredTokens();
  const token = String(req.body?.token || '').trim();
  if (!token) {
    res.status(400).json({ error: 'Verification code is required.' });
    return;
  }
  const hash = hashStableToken(token);
  const record = store.state.actionTokens.find(
    (t) => t.tokenHash === hash && t.purpose === 'email_verify',
  );
  if (!record) {
    res.status(400).json({ error: 'Verification code is invalid or expired.' });
    return;
  }
  const user = store.state.profiles.find((p) => p.id === record.userId);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.emailVerified = true;
  user.updatedAt = new Date().toISOString();
  store.state.actionTokens = store.state.actionTokens.filter((t) => t.tokenHash !== hash);
  store.commitNow();
  res.json({ ok: true, user: toSelfProfile(user) });
});

app.post('/api/auth/forgot-password', rateLimit('forgot', 8, 60_000), (req, res) => {
  pruneExpiredTokens();
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Please provide your email address.' });
    return;
  }
  const user = store.state.profiles.find((p) => p.email.toLowerCase() === email && p.passwordHash);
  if (!user) {
    res.json({
      message: 'If an account matches that email, a reset code has been generated.',
      resetTokenPreview: null,
    });
    return;
  }
  const resetToken = generateOpaqueToken();
  store.state.actionTokens = store.state.actionTokens.filter(
    (t) => !(t.userId === user.id && t.purpose === 'password_reset'),
  );
  store.state.actionTokens.push({
    tokenHash: hashStableToken(resetToken),
    userId: user.id,
    purpose: 'password_reset',
    expiresAt: actionTokenExpiryIso(),
    createdAt: new Date().toISOString(),
  });
  store.commitNow();
  res.json({
    message: isProduction
      ? 'If an account matches that email, password reset instructions have been prepared.'
      : 'Reset code generated (local preview mode — no email provider connected). Use it below to set a new password.',
    resetTokenPreview: isProduction ? null : resetToken,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  pruneExpiredTokens();
  const token = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (!token || newPassword.length < 8) {
    res.status(400).json({ error: 'Valid reset code and password (min 8 characters) required.' });
    return;
  }
  const hash = hashStableToken(token);
  const record = store.state.actionTokens.find(
    (t) => t.tokenHash === hash && t.purpose === 'password_reset',
  );
  if (!record) {
    res.status(400).json({ error: 'Reset code is invalid or expired.' });
    return;
  }
  const user = store.state.profiles.find((p) => p.id === record.userId);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.passwordHash = hashPassword(newPassword);
  user.updatedAt = new Date().toISOString();
  store.state.actionTokens = store.state.actionTokens.filter((t) => t.tokenHash !== hash);
  store.state.sessions = store.state.sessions.filter((s) => s.userId !== user.id);
  store.commitNow();
  res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
});

// ---------- Admin Claim & Unlock ----------
app.get('/api/admin/status', (_req, res) => {
  res.json({
    hasEnvPasscode: Boolean(process.env['ADMIN_PASSCODE']?.trim()),
    claimed: store.state.adminClaim.claimed,
  });
});

app.post('/api/admin/claim', (req, res) => {
  if (Boolean(process.env['ADMIN_PASSCODE']?.trim())) {
    res.status(403).json({ error: 'Admin access is managed by ADMIN_PASSCODE environment secret.' });
    return;
  }
  if (store.state.adminClaim.claimed) {
    res.status(409).json({ error: 'Administrator account has already been claimed.' });
    return;
  }
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin details.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const existing = store.state.profiles.find((p) => p.email.toLowerCase() === email);
  const now = new Date().toISOString();

  let adminUser: ProfileRecord;
  if (existing) {
    if (!existing.passwordHash || !verifyPassword(parsed.data.password, existing.passwordHash)) {
      res.status(409).json({ error: 'Email is registered with a different password.' });
      return;
    }
    existing.role = 'admin';
    existing.emailVerified = true;
    existing.updatedAt = now;
    adminUser = existing;
  } else {
    adminUser = {
      id: createId('usr'),
      email,
      passwordHash: hashPassword(parsed.data.password),
      fullName: parsed.data.fullName,
      college: parsed.data.college,
      phone: parsed.data.phone || '',
      showPhone: false,
      bio: 'RESellit Super Administrator',
      avatarUrl: '',
      role: 'admin',
      emailVerified: true,
      suspended: false,
      blockedUserIds: [],
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    store.state.profiles.push(adminUser);
  }

  store.state.adminRoles.push({
    userId: adminUser.id,
    role: 'super_admin',
    grantedBy: null,
    createdAt: now,
  });

  store.state.adminClaim = { claimed: true, adminUserId: adminUser.id, claimedAt: now };
  const token = generateOpaqueToken();
  store.state.sessions.push({
    tokenHash: hashStableToken(token),
    userId: adminUser.id,
    expiresAt: sessionExpiryIso(),
    createdAt: now,
  });
  logAdminActivity(adminUser, 'ADMIN_CLAIMED', 'admin_roles', adminUser.id, 'Initial super admin claimed.');
  store.commitNow();
  setSessionCookie(req, res, token);
  res.status(201).json({ token, user: toSelfProfile(adminUser) });
});

app.post('/api/admin/unlock', rateLimit('admin_unlock', 8, 60_000), (req, res) => {
  const passcode = String(req.body?.passcode || '');
  if (!verifyEnvPasscode(passcode)) {
    res.status(401).json({ error: 'Invalid administrator passcode.' });
    return;
  }
  const now = new Date().toISOString();
  let adminUser = store.state.profiles.find((p) => p.role === 'admin' && !p.isDemo);
  if (!adminUser) {
    adminUser = {
      id: createId('usr'),
      email: 'admin@resellit.campus',
      passwordHash: '',
      fullName: 'Marketplace Admin',
      college: 'RESellit Moderation',
      phone: '',
      showPhone: false,
      bio: 'Platform moderation account',
      avatarUrl: '',
      role: 'admin',
      emailVerified: true,
      suspended: false,
      blockedUserIds: [],
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    store.state.profiles.push(adminUser);
    store.state.adminRoles.push({
      userId: adminUser.id,
      role: 'super_admin',
      grantedBy: null,
      createdAt: now,
    });
  }
  const token = generateOpaqueToken();
  store.state.sessions.push({
    tokenHash: hashStableToken(token),
    userId: adminUser.id,
    expiresAt: sessionExpiryIso(),
    createdAt: now,
  });
  store.commitNow();
  setSessionCookie(req, res, token);
  res.json({ token, user: toSelfProfile(adminUser) });
});

// ---------- Profile Management ----------
app.patch('/api/profile', requireAuth, (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
    return;
  }
  const user = req.user!;
  if (parsed.data.fullName !== undefined) user.fullName = parsed.data.fullName;
  if (parsed.data.college !== undefined) user.college = parsed.data.college;
  if (parsed.data.phone !== undefined) user.phone = parsed.data.phone;
  if (parsed.data.showPhone !== undefined) user.showPhone = parsed.data.showPhone;
  if (parsed.data.bio !== undefined) user.bio = parsed.data.bio;
  if (parsed.data.avatarUrl !== undefined) user.avatarUrl = sanitizeUrl(parsed.data.avatarUrl);
  user.updatedAt = new Date().toISOString();
  store.commit();
  res.json({ user: toSelfProfile(user) });
});

app.post('/api/users/:id/block', requireAuth, (req: AuthRequest, res) => {
  const targetId = String(req.params.id || '');
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'You cannot block yourself.' });
    return;
  }
  const target = store.state.profiles.find((p) => p.id === targetId);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const list = req.user!.blockedUserIds;
  const exists = list.includes(targetId);
  req.user!.blockedUserIds = exists ? list.filter((id) => id !== targetId) : [...list, targetId];
  req.user!.updatedAt = new Date().toISOString();
  store.commit();
  res.json({ blocked: !exists, blockedUserIds: req.user!.blockedUserIds });
});

// ---------- Product CRUD (Student & Admin) ----------
app.post('/api/products', requireAuth, (req: AuthRequest, res) => {
  const parsed = productCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid listing details.' });
    return;
  }
  const category = store.state.categories.find((c) => c.slug === parsed.data.categorySlug);
  if (!category) {
    res.status(400).json({ error: 'Please select a valid category.' });
    return;
  }
  const cleanImages = parsed.data.images.map(sanitizeUrl).filter(Boolean);
  if (cleanImages.length === 0) {
    res.status(400).json({ error: 'Please include at least one valid product image.' });
    return;
  }

  const now = new Date().toISOString();
  const initialStatus =
    store.state.websiteSettings.requireListingApproval && !isServerAdmin(req.user!)
      ? 'pending'
      : 'active';
  const product: ProductRecord = {
    id: createId('prd'),
    sellerId: req.user!.id,
    title: parsed.data.title,
    categorySlug: category.slug,
    description: parsed.data.description,
    price: Number(parsed.data.price.toFixed(2)),
    originalPrice:
      parsed.data.originalPrice && parsed.data.originalPrice > 0
        ? Number(parsed.data.originalPrice.toFixed(2))
        : null,
    currency: store.state.websiteSettings.defaultCurrency || 'INR',
    condition: parsed.data.condition,
    images: cleanImages,
    college: parsed.data.college,
    location: parsed.data.location,
    contactPreference: parsed.data.contactPreference,
    status: initialStatus,
    rejectionReason: '',
    views: 0,
    isFeatured: false,
    isTrending: false,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };
  store.state.products.unshift(product);
  createNotification({
    userId: req.user!.id,
    type: 'listing',
    title: initialStatus === 'pending' ? 'Listing submitted for approval' : 'Listing published',
    body:
      initialStatus === 'pending'
        ? `"${product.title}" is awaiting moderator review.`
        : `"${product.title}" is now live in the RESellit marketplace.`,
    linkPath: `/products/${product.id}`,
  });
  if (isServerAdmin(req.user!)) {
    logAdminActivity(req.user!, 'PRODUCT_CREATED', 'product', product.id, product.title);
  }
  store.commitNow();
  res.status(201).json({ product: enrichProduct(product, req.user!.id) });
});

app.get('/api/my/products', requireAuth, (req: AuthRequest, res) => {
  const products = store.state.products
    .filter((p) => p.sellerId === req.user!.id && p.status !== 'removed')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((p) => enrichProduct(p, req.user!.id));
  res.json({ products });
});

app.patch('/api/products/:id', requireAuth, (req: AuthRequest, res) => {
  const product = store.state.products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }
  const admin = isServerAdmin(req.user!);
  if (product.sellerId !== req.user!.id && !admin) {
    res.status(403).json({ error: 'You do not have permission to edit this listing.' });
    return;
  }
  const parsed = productUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    return;
  }
  if (parsed.data.title !== undefined) product.title = parsed.data.title;
  if (parsed.data.categorySlug !== undefined) {
    if (!store.state.categories.some((c) => c.slug === parsed.data.categorySlug)) {
      res.status(400).json({ error: 'Invalid category.' });
      return;
    }
    product.categorySlug = parsed.data.categorySlug;
  }
  if (parsed.data.description !== undefined) product.description = parsed.data.description;
  if (parsed.data.price !== undefined) product.price = Number(parsed.data.price.toFixed(2));
  if (parsed.data.originalPrice !== undefined) {
    product.originalPrice =
      parsed.data.originalPrice && parsed.data.originalPrice > 0
        ? Number(parsed.data.originalPrice.toFixed(2))
        : null;
  }
  if (parsed.data.condition !== undefined) product.condition = parsed.data.condition;
  if (parsed.data.images !== undefined) {
    const clean = parsed.data.images.map(sanitizeUrl).filter(Boolean);
    if (clean.length === 0) {
      res.status(400).json({ error: 'At least one valid image is required.' });
      return;
    }
    product.images = clean;
  }
  if (parsed.data.college !== undefined) product.college = parsed.data.college;
  if (parsed.data.location !== undefined) product.location = parsed.data.location;
  if (parsed.data.contactPreference !== undefined) {
    product.contactPreference = parsed.data.contactPreference;
  }
  if (parsed.data.status !== undefined) {
    if (!admin && !['active', 'sold', 'archived'].includes(parsed.data.status)) {
      res.status(403).json({ error: 'Only moderators can set that listing status.' });
      return;
    }
    product.status = parsed.data.status;
  }
  if (admin && parsed.data.rejectionReason !== undefined) {
    product.rejectionReason = parsed.data.rejectionReason;
  }
  if (admin && parsed.data.isFeatured !== undefined) {
    product.isFeatured = parsed.data.isFeatured;
  }
  product.updatedAt = new Date().toISOString();
  if (admin) {
    logAdminActivity(req.user!, 'PRODUCT_UPDATED', 'product', product.id, `${product.title} (${product.status})`);
  }
  store.commitNow();
  res.json({ product: enrichProduct(product, req.user!.id) });
});

app.delete('/api/products/:id', requireAuth, (req: AuthRequest, res) => {
  const product = store.state.products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }
  const admin = isServerAdmin(req.user!);
  if (product.sellerId !== req.user!.id && !admin) {
    res.status(403).json({ error: 'You do not have permission to delete this listing.' });
    return;
  }
  store.state.products = store.state.products.filter((p) => p.id !== product.id);
  store.state.favorites = store.state.favorites.filter((f) => f.productId !== product.id);
  if (admin) {
    logAdminActivity(req.user!, 'PRODUCT_DELETED', 'product', product.id, product.title);
  }
  store.commitNow();
  res.json({ ok: true });
});

// ---------- Wishlist ----------
app.get('/api/favorites', requireAuth, (req: AuthRequest, res) => {
  const favIds = store.state.favorites
    .filter((f) => f.userId === req.user!.id)
    .map((f) => f.productId);
  const products = store.state.products
    .filter((p) => favIds.includes(p.id) && p.status !== 'removed')
    .map((p) => enrichProduct(p, req.user!.id));
  res.json({ products });
});

app.post('/api/favorites/toggle', requireAuth, (req: AuthRequest, res) => {
  const productId = String(req.body?.productId || '').trim();
  const product = store.state.products.find((p) => p.id === productId && p.status !== 'removed');
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const existing = store.state.favorites.find(
    (f) => f.userId === req.user!.id && f.productId === productId,
  );
  if (existing) {
    store.state.favorites = store.state.favorites.filter((f) => f.id !== existing.id);
    store.commit();
    res.json({ isFavorited: false });
    return;
  }
  store.state.favorites.push({
    id: createId('fav'),
    userId: req.user!.id,
    productId,
    createdAt: new Date().toISOString(),
  });
  if (product.sellerId !== req.user!.id) {
    createNotification({
      userId: product.sellerId,
      type: 'wishlist',
      title: 'Saved to a wishlist',
      body: `${req.user!.fullName} saved "${product.title}".`,
      linkPath: `/products/${product.id}`,
    });
  }
  store.commit();
  res.json({ isFavorited: true });
});

// ---------- Messaging ----------
app.get('/api/conversations', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const list = store.state.conversations
    .filter((c) => c.buyerId === userId || c.sellerId === userId)
    .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
    .map((conv) => {
      const otherId = conv.buyerId === userId ? conv.sellerId : conv.buyerId;
      const other = store.state.profiles.find((p) => p.id === otherId);
      const product = store.state.products.find((p) => p.id === conv.productId);
      const messages = store.state.messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      const lastMessage = messages[messages.length - 1] ?? null;
      const unreadCount = messages.filter(
        (m) => m.senderId !== userId && !m.readBy.includes(userId),
      ).length;
      return {
        ...conv,
        unreadCount,
        lastMessage,
        otherUser: other
          ? toPublicProfile(other)
          : {
              id: otherId,
              fullName: 'Former Member',
              college: '',
              bio: '',
              avatarUrl: '',
              emailVerified: false,
              isDemo: false,
              createdAt: conv.createdAt,
            },
        product: product
          ? {
              id: product.id,
              title: product.title,
              price: product.price,
              image: product.images[0] || '',
              status: product.status,
            }
          : null,
      };
    });
  res.json({ conversations: list });
});

app.post('/api/conversations', requireAuth, (req: AuthRequest, res) => {
  const productId = String(req.body?.productId || '').trim();
  const initialMessage = String(req.body?.message || '').trim();
  const product = store.state.products.find((p) => p.id === productId && p.status !== 'removed');
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (product.sellerId === req.user!.id) {
    res.status(400).json({ error: 'You cannot start a conversation with yourself.' });
    return;
  }
  const seller = store.state.profiles.find((p) => p.id === product.sellerId);
  if (seller?.blockedUserIds.includes(req.user!.id)) {
    res.status(403).json({ error: 'You cannot message this seller.' });
    return;
  }

  let conv = store.state.conversations.find(
    (c) =>
      c.productId === product.id &&
      c.buyerId === req.user!.id &&
      c.sellerId === product.sellerId,
  );
  const now = new Date().toISOString();
  if (!conv) {
    conv = {
      id: createId('cnv'),
      productId: product.id,
      buyerId: req.user!.id,
      sellerId: product.sellerId,
      lastMessageAt: now,
      createdAt: now,
    };
    store.state.conversations.push(conv);
  }

  let createdMessage = null;
  if (initialMessage) {
    const body = initialMessage.slice(0, 1200);
    createdMessage = {
      id: createId('msg'),
      conversationId: conv.id,
      senderId: req.user!.id,
      body,
      readBy: [req.user!.id],
      createdAt: now,
    };
    store.state.messages.push(createdMessage);
    conv.lastMessageAt = now;
    pushWsEvent(product.sellerId, 'message:created', createdMessage);
    createNotification({
      userId: product.sellerId,
      type: 'message',
      title: `New inquiry on ${product.title}`,
      body: `${req.user!.fullName}: ${body.slice(0, 90)}`,
      linkPath: `/dashboard?tab=messages&conv=${conv.id}`,
    });
  }
  store.commitNow();
  res.status(201).json({ conversation: conv, message: createdMessage });
});

app.get('/api/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const conv = store.state.conversations.find((c) => c.id === req.params.id);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (conv.buyerId !== req.user!.id && conv.sellerId !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const messages = store.state.messages
    .filter((m) => m.conversationId === conv.id)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  let markedRead = false;
  for (const m of messages) {
    if (m.senderId !== req.user!.id && !m.readBy.includes(req.user!.id)) {
      m.readBy.push(req.user!.id);
      markedRead = true;
    }
  }
  if (markedRead) store.commit();
  res.json({ messages });
});

app.post('/api/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const conv = store.state.conversations.find((c) => c.id === req.params.id);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (conv.buyerId !== req.user!.id && conv.sellerId !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const body = String(req.body?.body || '').trim();
  if (!body || body.length > 1500) {
    res.status(400).json({ error: 'Message must be between 1 and 1500 characters.' });
    return;
  }
  const recipientId = conv.buyerId === req.user!.id ? conv.sellerId : conv.buyerId;
  const recipient = store.state.profiles.find((p) => p.id === recipientId);
  if (
    req.user!.blockedUserIds.includes(recipientId) ||
    recipient?.blockedUserIds.includes(req.user!.id)
  ) {
    res.status(403).json({ error: 'Messaging is disabled because one participant is blocked.' });
    return;
  }

  const now = new Date().toISOString();
  const message = {
    id: createId('msg'),
    conversationId: conv.id,
    senderId: req.user!.id,
    body,
    readBy: [req.user!.id],
    createdAt: now,
  };
  store.state.messages.push(message);
  conv.lastMessageAt = now;
  store.commitNow();

  pushWsEvent(recipientId, 'message:created', message);
  pushWsEvent(req.user!.id, 'message:created', message);
  createNotification({
    userId: recipientId,
    type: 'message',
    title: `Message from ${req.user!.fullName}`,
    body: body.slice(0, 100),
    linkPath: `/dashboard?tab=messages&conv=${conv.id}`,
  });

  res.status(201).json({ message });
});

// ---------- Notifications ----------
app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
  res.json({
    notifications: store.state.notifications
      .filter((n) => n.userId === req.user!.id)
      .slice(0, 60),
  });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  for (const n of store.state.notifications) {
    if (n.userId === req.user!.id) n.read = true;
  }
  store.commit();
  res.json({ ok: true });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
  const n = store.state.notifications.find(
    (item) => item.id === req.params.id && item.userId === req.user!.id,
  );
  if (!n) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  n.read = true;
  store.commit();
  res.json({ notification: n });
});

// ---------- Reports & Contact ----------
app.post('/api/reports', requireAuth, (req: AuthRequest, res) => {
  const parsed = reportCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report details.' });
    return;
  }
  const now = new Date().toISOString();
  const report = {
    id: createId('rpt'),
    reporterId: req.user!.id,
    targetType: parsed.data.targetType,
    targetId: parsed.data.targetId,
    reason: parsed.data.reason,
    details: parsed.data.details,
    status: 'open' as const,
    resolutionNote: '',
    actionTaken: '',
    resolvedBy: null,
    createdAt: now,
    updatedAt: now,
  };
  store.state.reports.unshift(report);
  store.commitNow();
  res.status(201).json({ report });
});

app.post('/api/contact', rateLimit('contact', 10, 60_000), (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all fields.' });
    return;
  }
  const submission = {
    id: createId('cnt'),
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  store.state.contacts.unshift(submission);
  store.commitNow();
  res.status(201).json({ ok: true, id: submission.id });
});

// ---------- Super Admin API (Server-Side RBAC + Activity Logs) ----------
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const users = store.state.profiles;
  const products = store.state.products;
  const reports = store.state.reports;
  const weekAgo = Date.now() - 7 * 86400_000;
  const categories = store.state.categories.map((c) => ({
    name: c.name,
    slug: c.slug,
    count: products.filter((p) => p.categorySlug === c.slug && p.status === 'active').length,
  }));

  res.json({
    metrics: {
      totalUsers: users.length,
      totalStudents: users.filter((u) => u.role === 'student').length,
      totalProducts: products.length,
      activeListings: products.filter((p) => p.status === 'active').length,
      pendingListings: products.filter((p) => p.status === 'pending').length,
      soldProducts: products.filter((p) => p.status === 'sold').length,
      rejectedListings: products.filter((p) => p.status === 'rejected').length,
      openReports: reports.filter((r) => r.status === 'open').length,
      newRegistrations: users.filter((u) => new Date(u.createdAt).getTime() >= weekAgo).length,
      totalConversations: store.state.conversations.length,
      totalMessages: store.state.messages.length,
      inventoryValue: products
        .filter((p) => p.status === 'active')
        .reduce((acc, p) => acc + p.price, 0),
    },
    categoryBreakdown: categories,
    recentActivity: store.state.adminActivityLogs.slice(0, 10),
  });
});

app.get('/api/admin/activity-logs', requireAdmin, (_req, res) => {
  res.json({ logs: store.state.adminActivityLogs.slice(0, 200) });
});

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const users = store.state.profiles
    .slice()
    .sort((a, b) => {
      if (Boolean(a.isDemo) !== Boolean(b.isDemo)) return a.isDemo ? 1 : -1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .map((p) => ({
      ...toSelfProfile(p),
      listingsCount: store.state.products.filter((prd) => prd.sellerId === p.id).length,
    }));
  res.json({
    users,
    counts: {
      total: users.length,
      students: users.filter((u) => u.role === 'student').length,
      admins: users.filter((u) => u.role === 'admin').length,
      demo: users.filter((u) => u.isDemo).length,
    },
  });
});

app.patch('/api/admin/users/:id', requireAdmin, (req: AuthRequest, res) => {
  const target = store.state.profiles.find((p) => p.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (typeof req.body?.suspended === 'boolean') {
    if (target.id === req.user!.id) {
      res.status(400).json({ error: 'Cannot suspend your own admin account.' });
      return;
    }
    target.suspended = req.body.suspended;
    if (target.suspended) {
      store.state.sessions = store.state.sessions.filter((s) => s.userId !== target.id);
    }
    logAdminActivity(
      req.user!,
      target.suspended ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
      'profile',
      target.id,
      target.fullName,
    );
  }
  target.updatedAt = new Date().toISOString();
  store.commitNow();
  res.json({ user: toSelfProfile(target) });
});

app.get('/api/admin/products', requireAdmin, (_req, res) => {
  const products = store.state.products
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((p) => enrichProduct(p));
  res.json({ products });
});

app.patch('/api/admin/products/:id/status', requireAdmin, (req: AuthRequest, res) => {
  const product = store.state.products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const status = String(req.body?.status || '');
  if (!['pending', 'active', 'rejected', 'sold', 'archived', 'removed'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  product.status = status as ProductRecord['status'];
  if (typeof req.body?.rejectionReason === 'string') {
    product.rejectionReason = req.body.rejectionReason.trim().slice(0, 400);
  }
  if (typeof req.body?.isFeatured === 'boolean') {
    product.isFeatured = req.body.isFeatured;
  }
  product.updatedAt = new Date().toISOString();
  logAdminActivity(
    req.user!,
    'PRODUCT_STATUS_CHANGED',
    'product',
    product.id,
    `${product.title} -> ${product.status}`,
  );
  if (product.status === 'active' || product.status === 'rejected') {
    createNotification({
      userId: product.sellerId,
      type: 'listing',
      title:
        product.status === 'active' ? 'Listing approved' : 'Listing needs changes',
      body:
        product.status === 'active'
          ? `"${product.title}" is now visible in the marketplace.`
          : `"${product.title}" was rejected: ${product.rejectionReason || 'Policy review'}`,
      linkPath: `/products/${product.id}`,
    });
  }
  store.commitNow();
  res.json({ product: enrichProduct(product) });
});

// Category Management
app.get('/api/admin/categories', requireAdmin, (_req, res) => {
  const categories = store.state.categories
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((c) => ({
      ...c,
      productCount: store.state.products.filter((p) => p.categorySlug === c.slug).length,
    }));
  res.json({ categories });
});

app.post('/api/admin/categories', requireAdmin, (req: AuthRequest, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category.' });
    return;
  }
  const slug = slugify(parsed.data.slug || parsed.data.name);
  if (!slug || store.state.categories.some((c) => c.slug === slug)) {
    res.status(409).json({ error: 'A category with that name or slug already exists.' });
    return;
  }
  const cat = {
    id: createId('cat'),
    slug,
    name: parsed.data.name,
    description: parsed.data.description,
    iconName: parsed.data.iconName,
    imageUrl: sanitizeUrl(parsed.data.imageUrl),
    sortOrder: parsed.data.sortOrder,
    isActive: parsed.data.isActive,
  };
  store.state.categories.push(cat);
  logAdminActivity(req.user!, 'CATEGORY_CREATED', 'category', cat.id, cat.name);
  store.commitNow();
  res.status(201).json({ category: cat });
});

app.patch('/api/admin/categories/:id', requireAdmin, (req: AuthRequest, res) => {
  const cat = store.state.categories.find((c) => c.id === req.params.id);
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const parsed = categorySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category update.' });
    return;
  }
  if (parsed.data.name !== undefined) cat.name = parsed.data.name;
  if (parsed.data.description !== undefined) cat.description = parsed.data.description;
  if (parsed.data.iconName !== undefined) cat.iconName = parsed.data.iconName;
  if (parsed.data.imageUrl !== undefined) cat.imageUrl = sanitizeUrl(parsed.data.imageUrl);
  if (parsed.data.sortOrder !== undefined) cat.sortOrder = parsed.data.sortOrder;
  if (parsed.data.isActive !== undefined) cat.isActive = parsed.data.isActive;
  logAdminActivity(req.user!, 'CATEGORY_UPDATED', 'category', cat.id, cat.name);
  store.commitNow();
  res.json({ category: cat });
});

app.delete('/api/admin/categories/:id', requireAdmin, (req: AuthRequest, res) => {
  const cat = store.state.categories.find((c) => c.id === req.params.id);
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const inUse = store.state.products.some((p) => p.categorySlug === cat.slug);
  if (inUse) {
    res.status(409).json({
      error: 'Cannot delete a category that still has products. Deactivate it or reassign products first.',
    });
    return;
  }
  store.state.categories = store.state.categories.filter((c) => c.id !== cat.id);
  logAdminActivity(req.user!, 'CATEGORY_DELETED', 'category', cat.id, cat.name);
  store.commitNow();
  res.json({ ok: true });
});

// Reports Management
app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  const reports = store.state.reports.map((r) => {
    const reporter = store.state.profiles.find((p) => p.id === r.reporterId);
    const targetProduct =
      r.targetType === 'product' ? store.state.products.find((p) => p.id === r.targetId) : null;
    const targetUser =
      r.targetType === 'user' ? store.state.profiles.find((p) => p.id === r.targetId) : null;
    return {
      ...r,
      reporterName: reporter?.fullName || 'Unknown',
      targetLabel:
        targetProduct?.title || targetUser?.fullName || `${r.targetType}: ${r.targetId}`,
    };
  });
  res.json({ reports });
});

app.patch('/api/admin/reports/:id', requireAdmin, (req: AuthRequest, res) => {
  const report = store.state.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const status = String(req.body?.status || report.status);
  if (!['open', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
    res.status(400).json({ error: 'Invalid report status.' });
    return;
  }
  const moderationAction = String(req.body?.moderationAction || '');
  if (moderationAction === 'remove_product' && report.targetType === 'product') {
    const prd = store.state.products.find((p) => p.id === report.targetId);
    if (prd) prd.status = 'removed';
  } else if (moderationAction === 'suspend_user' && report.targetType === 'user') {
    const usr = store.state.profiles.find((p) => p.id === report.targetId);
    if (usr && usr.id !== req.user!.id) {
      usr.suspended = true;
      store.state.sessions = store.state.sessions.filter((s) => s.userId !== usr.id);
    }
  }
  report.status = status as typeof report.status;
  report.resolutionNote = String(req.body?.resolutionNote || '').trim().slice(0, 500);
  report.actionTaken = moderationAction || report.actionTaken || '';
  report.resolvedBy = req.user!.id;
  report.updatedAt = new Date().toISOString();
  logAdminActivity(
    req.user!,
    'REPORT_MODERATED',
    'report',
    report.id,
    `${report.reason} -> ${report.status}${moderationAction ? ` (${moderationAction})` : ''}`,
  );
  store.commitNow();
  res.json({ report });
});

// Website Settings CMS
app.put('/api/admin/cms/settings', requireAdmin, (req: AuthRequest, res) => {
  const body = req.body ?? {};
  const s = store.state.websiteSettings;
  const str = (v: unknown, max: number, fb: string) =>
    typeof v === 'string' ? v.trim().slice(0, max) : fb;

  s.siteName = str(body.siteName, 60, s.siteName) || 'RESellit';
  s.tagline = str(body.tagline, 120, s.tagline);
  if (typeof body.logoUrl === 'string') s.logoUrl = sanitizeUrl(body.logoUrl);
  if (typeof body.faviconUrl === 'string') s.faviconUrl = sanitizeUrl(body.faviconUrl);
  s.contactEmail = str(body.contactEmail, 120, s.contactEmail);
  s.contactPhone = str(body.contactPhone, 30, s.contactPhone);
  s.collegeInfo = str(body.collegeInfo, 160, s.collegeInfo);
  if (['INR', 'USD', 'EUR'].includes(body.defaultCurrency)) s.defaultCurrency = body.defaultCurrency;
  if (['dark', 'light'].includes(body.themeMode)) s.themeMode = body.themeMode;
  if (['lime', 'cyan', 'amber', 'violet'].includes(body.accentPreset)) s.accentPreset = body.accentPreset;
  if (['normal', 'subtle', 'minimal'].includes(body.animationIntensity)) {
    s.animationIntensity = body.animationIntensity;
  }
  if (typeof body.maintenanceMode === 'boolean') s.maintenanceMode = body.maintenanceMode;
  s.maintenanceMessage = str(body.maintenanceMessage, 400, s.maintenanceMessage);
  s.seoTitle = str(body.seoTitle, 140, s.seoTitle);
  s.seoDescription = str(body.seoDescription, 300, s.seoDescription);
  if (typeof body.requireListingApproval === 'boolean') {
    s.requireListingApproval = body.requireListingApproval;
  }
  s.footerDescription = str(body.footerDescription, 400, s.footerDescription);
  s.footerCopyright = str(body.footerCopyright, 160, s.footerCopyright);
  if (typeof body.socialGithub === 'string') s.socialGithub = sanitizeUrl(body.socialGithub);
  if (typeof body.socialLinkedin === 'string') s.socialLinkedin = sanitizeUrl(body.socialLinkedin);
  if (typeof body.socialTwitter === 'string') s.socialTwitter = sanitizeUrl(body.socialTwitter);
  if (typeof body.socialInstagram === 'string') s.socialInstagram = sanitizeUrl(body.socialInstagram);
  if (Array.isArray(body.importantLinks)) {
    s.importantLinks = body.importantLinks
      .slice(0, 8)
      .map((l: { label?: string; url?: string }) => ({
        label: String(l?.label || '').trim().slice(0, 50),
        url: sanitizeSafeLink(String(l?.url || '/')),
      }))
      .filter((l: { label: string }) => l.label.length > 0);
  }
  s.updatedAt = new Date().toISOString();
  logAdminActivity(req.user!, 'SETTINGS_UPDATED', 'website_settings', 'singleton', `Currency: ${s.defaultCurrency}, Theme: ${s.themeMode}`);
  store.commitNow();
  res.json({ settings: s });
});

// Homepage CMS
app.put('/api/admin/cms/homepage', requireAdmin, (req: AuthRequest, res) => {
  const b = req.body ?? {};
  const h = store.state.homepageContent;
  const str = (v: unknown, max: number, fb: string) =>
    typeof v === 'string' ? v.trim().slice(0, max) : fb;
  const bool = (v: unknown, fb: boolean) => (typeof v === 'boolean' ? v : fb);

  h.heroSubtitle = str(b.heroSubtitle, 100, h.heroSubtitle);
  h.heroHeading = str(b.heroHeading, 140, h.heroHeading);
  h.heroDescription = str(b.heroDescription, 400, h.heroDescription);
  h.primaryCtaText = str(b.primaryCtaText, 40, h.primaryCtaText);
  if (typeof b.primaryCtaLink === 'string') h.primaryCtaLink = sanitizeSafeLink(b.primaryCtaLink);
  h.secondaryCtaText = str(b.secondaryCtaText, 40, h.secondaryCtaText);
  if (typeof b.secondaryCtaLink === 'string') h.secondaryCtaLink = sanitizeSafeLink(b.secondaryCtaLink);
  if (typeof b.heroBackgroundUrl === 'string') h.heroBackgroundUrl = sanitizeUrl(b.heroBackgroundUrl);
  if (typeof b.heroImageUrl === 'string') h.heroImageUrl = sanitizeUrl(b.heroImageUrl);
  h.show3dSection = bool(b.show3dSection, h.show3dSection);
  h.show3dObjects = bool(b.show3dObjects, h.show3dObjects);
  h.showStatsSection = bool(b.showStatsSection, h.showStatsSection);
  h.showCategoriesSection = bool(b.showCategoriesSection, h.showCategoriesSection);
  h.showFeaturedSection = bool(b.showFeaturedSection, h.showFeaturedSection);
  h.showRecentSection = bool(b.showRecentSection, h.showRecentSection);
  h.showHowItWorksSection = bool(b.showHowItWorksSection, h.showHowItWorksSection);
  h.showTrustSection = bool(b.showTrustSection, h.showTrustSection);
  h.showBannersSection = bool(b.showBannersSection, h.showBannersSection);
  h.showDeveloperSection = bool(b.showDeveloperSection, h.showDeveloperSection);
  if (Array.isArray(b.sectionOrder)) {
    const allowed = ['hero', 'banners', 'categories', 'featured', 'recent', 'how_it_works', 'developer'];
    const filtered = b.sectionOrder.filter((s: unknown): s is string => typeof s === 'string' && allowed.includes(s));
    if (filtered.length > 0) h.sectionOrder = filtered;
  }
  if (Array.isArray(b.trustItems)) {
    h.trustItems = b.trustItems
      .slice(0, 6)
      .map((t: { title?: string; desc?: string }) => ({
        title: String(t?.title || '').trim().slice(0, 80),
        desc: String(t?.desc || '').trim().slice(0, 220),
      }))
      .filter((t: { title: string }) => t.title.length > 0);
  }
  h.updatedAt = new Date().toISOString();
  logAdminActivity(req.user!, 'HOMEPAGE_CMS_UPDATED', 'homepage_content', 'singleton', h.heroHeading);
  store.commitNow();
  res.json({ homepage: h });
});

// About Us CMS
app.put('/api/admin/cms/about', requireAdmin, (req: AuthRequest, res) => {
  const b = req.body ?? {};
  const a = store.state.aboutContent;
  const str = (v: unknown, max: number, fb: string) =>
    typeof v === 'string' ? v.trim().slice(0, max) : fb;

  a.heading = str(b.heading, 160, a.heading);
  a.description = str(b.description, 1500, a.description);
  a.mission = str(b.mission, 800, a.mission);
  a.vision = str(b.vision, 800, a.vision);
  a.story = str(b.story, 1200, a.story);
  a.whyResellit = str(b.whyResellit, 1000, a.whyResellit);
  if (Array.isArray(b.benefits)) {
    a.benefits = b.benefits
      .slice(0, 6)
      .map((item: { title?: string; body?: string }) => ({
        title: String(item?.title || '').trim().slice(0, 80),
        body: String(item?.body || '').trim().slice(0, 300),
      }))
      .filter((item: { title: string }) => item.title.length > 0);
  }
  if (Array.isArray(b.images)) {
    a.images = b.images.map((img: unknown) => sanitizeUrl(String(img || ''))).filter(Boolean).slice(0, 6);
  }
  if (Array.isArray(b.teamMembers)) {
    a.teamMembers = b.teamMembers
      .slice(0, 12)
      .map((m: { name?: string; role?: string; bio?: string; photoUrl?: string }) => ({
        name: String(m?.name || '').trim().slice(0, 80),
        role: String(m?.role || '').trim().slice(0, 80),
        bio: String(m?.bio || '').trim().slice(0, 300),
        photoUrl: sanitizeUrl(String(m?.photoUrl || '')),
      }))
      .filter((m: { name: string }) => m.name.length > 0);
  }
  a.updatedAt = new Date().toISOString();
  logAdminActivity(req.user!, 'ABOUT_CMS_UPDATED', 'about_content', 'singleton', a.heading);
  store.commitNow();
  res.json({ about: a });
});

// Banners CRUD
app.get('/api/admin/banners', requireAdmin, (_req, res) => {
  res.json({ banners: store.state.siteBanners.slice().sort((a, b) => a.sortOrder - b.sortOrder) });
});

app.post('/api/admin/banners', requireAdmin, (req: AuthRequest, res) => {
  const parsed = bannerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid banner.' });
    return;
  }
  const now = new Date().toISOString();
  const banner = {
    id: createId('bnr'),
    heading: parsed.data.heading,
    description: parsed.data.description,
    imageUrl: sanitizeUrl(parsed.data.imageUrl),
    buttonText: parsed.data.buttonText,
    buttonLink: sanitizeSafeLink(parsed.data.buttonLink),
    isEnabled: parsed.data.isEnabled,
    sortOrder: parsed.data.sortOrder,
    createdAt: now,
    updatedAt: now,
  };
  store.state.siteBanners.push(banner);
  logAdminActivity(req.user!, 'BANNER_CREATED', 'site_banner', banner.id, banner.heading);
  store.commitNow();
  res.status(201).json({ banner });
});

app.patch('/api/admin/banners/:id', requireAdmin, (req: AuthRequest, res) => {
  const banner = store.state.siteBanners.find((b) => b.id === req.params.id);
  if (!banner) {
    res.status(404).json({ error: 'Banner not found.' });
    return;
  }
  const parsed = bannerSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid banner update.' });
    return;
  }
  if (parsed.data.heading !== undefined) banner.heading = parsed.data.heading;
  if (parsed.data.description !== undefined) banner.description = parsed.data.description;
  if (parsed.data.imageUrl !== undefined) banner.imageUrl = sanitizeUrl(parsed.data.imageUrl);
  if (parsed.data.buttonText !== undefined) banner.buttonText = parsed.data.buttonText;
  if (parsed.data.buttonLink !== undefined) banner.buttonLink = sanitizeSafeLink(parsed.data.buttonLink);
  if (parsed.data.isEnabled !== undefined) banner.isEnabled = parsed.data.isEnabled;
  if (parsed.data.sortOrder !== undefined) banner.sortOrder = parsed.data.sortOrder;
  banner.updatedAt = new Date().toISOString();
  logAdminActivity(req.user!, 'BANNER_UPDATED', 'site_banner', banner.id, banner.heading);
  store.commitNow();
  res.json({ banner });
});

app.delete('/api/admin/banners/:id', requireAdmin, (req: AuthRequest, res) => {
  store.state.siteBanners = store.state.siteBanners.filter((b) => b.id !== req.params.id);
  logAdminActivity(req.user!, 'BANNER_DELETED', 'site_banner', String(req.params.id), 'Removed banner');
  store.commitNow();
  res.json({ ok: true });
});

// FAQ CRUD
app.get('/api/admin/faqs', requireAdmin, (_req, res) => {
  res.json({ faqs: store.state.faqs.slice().sort((a, b) => a.sortOrder - b.sortOrder) });
});

app.post('/api/admin/faqs', requireAdmin, (req: AuthRequest, res) => {
  const parsed = faqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid FAQ.' });
    return;
  }
  const now = new Date().toISOString();
  const faq = {
    id: createId('faq'),
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };
  store.state.faqs.push(faq);
  logAdminActivity(req.user!, 'FAQ_CREATED', 'faq', faq.id, faq.question);
  store.commitNow();
  res.status(201).json({ faq });
});

app.patch('/api/admin/faqs/:id', requireAdmin, (req: AuthRequest, res) => {
  const faq = store.state.faqs.find((f) => f.id === req.params.id);
  if (!faq) {
    res.status(404).json({ error: 'FAQ not found.' });
    return;
  }
  const parsed = faqSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid FAQ update.' });
    return;
  }
  Object.assign(faq, parsed.data, { updatedAt: new Date().toISOString() });
  logAdminActivity(req.user!, 'FAQ_UPDATED', 'faq', faq.id, faq.question);
  store.commitNow();
  res.json({ faq });
});

app.delete('/api/admin/faqs/:id', requireAdmin, (req: AuthRequest, res) => {
  store.state.faqs = store.state.faqs.filter((f) => f.id !== req.params.id);
  logAdminActivity(req.user!, 'FAQ_DELETED', 'faq', String(req.params.id), 'Removed FAQ');
  store.commitNow();
  res.json({ ok: true });
});

// Developer Profile Management CRUD
app.get('/api/admin/developers', requireAdmin, (_req, res) => {
  res.json({
    developers: store.state.developerProfiles.slice().sort((a, b) => a.sortOrder - b.sortOrder),
  });
});

app.post('/api/admin/developers', requireAdmin, (req: AuthRequest, res) => {
  const parsed = developerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid developer profile.' });
    return;
  }
  const now = new Date().toISOString();
  const dev = {
    id: createId('dev'),
    fullName: parsed.data.fullName,
    designation: parsed.data.designation,
    photoUrl: sanitizeUrl(parsed.data.photoUrl),
    shortIntro: parsed.data.shortIntro,
    biography: parsed.data.biography,
    skills: parsed.data.skills,
    projects: parsed.data.projects.map((p) => ({
      title: p.title,
      description: p.description,
      url: sanitizeUrl(p.url),
    })),
    githubUrl: sanitizeUrl(parsed.data.githubUrl),
    linkedinUrl: sanitizeUrl(parsed.data.linkedinUrl),
    portfolioUrl: sanitizeUrl(parsed.data.portfolioUrl),
    email: parsed.data.email,
    isVisible: parsed.data.isVisible,
    sortOrder: parsed.data.sortOrder,
    createdAt: now,
    updatedAt: now,
  };
  store.state.developerProfiles.push(dev);
  logAdminActivity(req.user!, 'DEVELOPER_ADDED', 'developer_profile', dev.id, dev.fullName);
  store.commitNow();
  res.status(201).json({ developer: dev });
});

app.patch('/api/admin/developers/:id', requireAdmin, (req: AuthRequest, res) => {
  const dev = store.state.developerProfiles.find((d) => d.id === req.params.id);
  if (!dev) {
    res.status(404).json({ error: 'Developer profile not found.' });
    return;
  }
  const parsed = developerSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid developer update.' });
    return;
  }
  if (parsed.data.fullName !== undefined) dev.fullName = parsed.data.fullName;
  if (parsed.data.designation !== undefined) dev.designation = parsed.data.designation;
  if (parsed.data.photoUrl !== undefined) dev.photoUrl = sanitizeUrl(parsed.data.photoUrl);
  if (parsed.data.shortIntro !== undefined) dev.shortIntro = parsed.data.shortIntro;
  if (parsed.data.biography !== undefined) dev.biography = parsed.data.biography;
  if (parsed.data.skills !== undefined) dev.skills = parsed.data.skills;
  if (parsed.data.projects !== undefined) {
    dev.projects = parsed.data.projects.map((p) => ({
      title: p.title,
      description: p.description,
      url: sanitizeUrl(p.url),
    }));
  }
  if (parsed.data.githubUrl !== undefined) dev.githubUrl = sanitizeUrl(parsed.data.githubUrl);
  if (parsed.data.linkedinUrl !== undefined) dev.linkedinUrl = sanitizeUrl(parsed.data.linkedinUrl);
  if (parsed.data.portfolioUrl !== undefined) dev.portfolioUrl = sanitizeUrl(parsed.data.portfolioUrl);
  if (parsed.data.email !== undefined) dev.email = parsed.data.email;
  if (parsed.data.isVisible !== undefined) dev.isVisible = parsed.data.isVisible;
  if (parsed.data.sortOrder !== undefined) dev.sortOrder = parsed.data.sortOrder;
  dev.updatedAt = new Date().toISOString();
  logAdminActivity(req.user!, 'DEVELOPER_UPDATED', 'developer_profile', dev.id, dev.fullName);
  store.commitNow();
  res.json({ developer: dev });
});

app.delete('/api/admin/developers/:id', requireAdmin, (req: AuthRequest, res) => {
  store.state.developerProfiles = store.state.developerProfiles.filter((d) => d.id !== req.params.id);
  logAdminActivity(req.user!, 'DEVELOPER_DELETED', 'developer_profile', String(req.params.id), 'Removed developer profile');
  store.commitNow();
  res.json({ ok: true });
});

app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err.message);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Internal server error.' });
});

const server = http.createServer(app);

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  let boundUserId: string | null = null;
  const attachUser = (userId: string) => {
    if (boundUserId === userId) return;
    if (boundUserId) {
      const prevSet = wsClients.get(boundUserId);
      if (prevSet) {
        prevSet.delete(ws);
        if (prevSet.size === 0) wsClients.delete(boundUserId);
      }
    }
    boundUserId = userId;
    let set = wsClients.get(boundUserId);
    if (!set) {
      set = new Set();
      wsClients.set(boundUserId, set);
    }
    set.add(ws);
    ws.send(JSON.stringify({ event: 'auth:ok', payload: { userId: boundUserId } }));
  };

  // Auto-authenticate from HttpOnly session cookie when restored after browser refresh
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
  if (cookieToken) {
    const resolved = getAuthenticatedUserFromToken(cookieToken);
    if (resolved) {
      attachUser(resolved.user.id);
    }
  }

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as { type?: string; token?: string };
      if (msg.type === 'auth' && typeof msg.token === 'string') {
        const resolved = getAuthenticatedUserFromToken(msg.token);
        if (!resolved) {
          ws.send(JSON.stringify({ event: 'auth:error', payload: { error: 'Unauthorized' } }));
          ws.close();
          return;
        }
        attachUser(resolved.user.id);
      }
    } catch {
      // Ignore malformed frames
    }
  });
  ws.on('close', () => {
    if (boundUserId) {
      const set = wsClients.get(boundUserId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) wsClients.delete(boundUserId);
      }
    }
  });
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RESellit server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RESellit server:', err);
  process.exit(1);
});
