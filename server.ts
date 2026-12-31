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
  generateSixDigitOtp,
  hashPassword,
  hashStableToken,
  otpExpiryIso,
  sanitizeUrl,
  sessionExpiryIso,
  verifyEnvPasscode,
  verifyPassword,
} from './server/auth.ts';
import {
  isEmailDeliveryConfigured,
  sendEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './server/email.ts';
import {
  createAnonSupabaseClient,
  hydrateDatabaseFromSupabase,
  pgAddFavorite,
  pgDeleteBanner,
  pgDeleteCategory,
  pgDeleteDeveloper,
  pgDeleteFaq,
  pgDeleteNotification,
  pgDeleteProduct,
  pgIncrementProductViews,
  pgInsertAdminLog,
  pgInsertAdminRole,
  pgInsertMessage,
  pgInsertNotification,
  pgMarkAllNotificationsRead,
  pgDeletePushSubscriptionByEndpoint,
  pgMarkNotificationRead,
  pgRemoveFavorite,
  pgSaveAbout,
  pgSaveHomepage,
  pgSaveSettings,
  pgUpdateMessageReadBy,
  pgUpsertBanner,
  pgUpsertCategory,
  pgUpsertConversation,
  pgUpsertDeveloper,
  pgUpsertFaq,
  pgUpsertProduct,
  pgUpsertProfile,
  pgUpsertPushSubscription,
  pgUpsertReport,
} from './server/pgSync.ts';
import {
  getWebPushConfigStatus,
  isWebPushConfigured,
  sendWebPushToSubscriptions,
} from './server/push.ts';
import { createId, store, toPublicProfile, toSelfProfile, UPLOADS_DIR } from './server/store.ts';
import {
  checkSupabaseReadiness,
  getSupabaseAdmin,
  isSupabaseServerConfigured,
  uploadBufferToSupabaseStorage,
  type SupabaseBucketName,
} from './server/supabase.ts';
import type {
  AdminActivityLogRecord,
  ConversationRecord,
  MessageRecord,
  NotificationRecord,
  ProductCondition,
  ProductRecord,
  ProfileRecord,
  PushSubscriptionRecord,
} from './server/types.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

// True ONLY after all 16 PostgreSQL tables are verified and hydrated from Supabase.
let supabaseDbActive = false;
let supabaseActivationPromise: Promise<boolean> | null = null;

// Short-lived cache for verified Supabase Auth JWTs (tokenHash -> userId)
const verifiedJwtCache = new Map<string, { userId: string; expiresAt: number }>();

// Revocation tracking for explicitly logged-out tokens & password-reset/suspended users
const revokedTokenHashes = new Map<string, number>(); // tokenHash -> expMs
const userRevokedBeforeMs = new Map<string, number>(); // userId -> epochMs
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
let ephemeralSessionSecret: Buffer | null = null;

function getSessionSigningKey(): Buffer {
  const seed =
    process.env['SESSION_SECRET']?.trim() ||
    process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim() ||
    process.env['ADMIN_PASSCODE']?.trim() ||
    '';
  if (seed) {
    return crypto.createHash('sha256').update(`resellit:session:v1:${seed}`).digest();
  }
  if (!ephemeralSessionSecret) {
    ephemeralSessionSecret = crypto.randomBytes(32);
  }
  return ephemeralSessionSecret;
}

function issueSignedSessionToken(userId: string): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    uid: userId,
    iat: nowSec,
    exp: nowSec + SESSION_MAX_AGE_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payloadB64)
    .digest('base64url');
  return `rs1.${payloadB64}.${sigB64}`;
}

function verifySignedSessionToken(
  rawToken: string,
): { uid: string; iat: number; exp: number } | null {
  if (!rawToken.startsWith('rs1.')) return null;
  const parts = rawToken.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payloadB64)
    .digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

  let parsed: { uid?: unknown; iat?: unknown; exp?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (
    typeof parsed.uid !== 'string' ||
    typeof parsed.iat !== 'number' ||
    typeof parsed.exp !== 'number'
  ) {
    return null;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (parsed.exp <= nowSec) return null;

  const tokenHash = hashStableToken(rawToken);
  const revokedExp = revokedTokenHashes.get(tokenHash);
  if (revokedExp !== undefined) {
    if (revokedExp <= Date.now()) revokedTokenHashes.delete(tokenHash);
    else return null;
  }
  const revokedBefore = userRevokedBeforeMs.get(parsed.uid);
  if (revokedBefore !== undefined && parsed.iat * 1000 < revokedBefore) {
    return null;
  }
  return { uid: parsed.uid, iat: parsed.iat, exp: parsed.exp };
}

function evictJwtCacheForUser(userId: string): void {
  userRevokedBeforeMs.set(userId, Date.now());
  for (const [k, v] of verifiedJwtCache.entries()) {
    if (v.userId === userId) verifiedJwtCache.delete(k);
  }
}

function newRecordId(prefix: string): string {
  return supabaseDbActive ? crypto.randomUUID() : createId(prefix);
}

function persistLocalIfFallback(immediate = false): void {
  if (supabaseDbActive || isProduction) return;
  if (immediate) store.commitNow();
  else store.commit();
}

function escapeHtmlBasic(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function tryActivateSupabaseDb(): Promise<boolean> {
  if (supabaseDbActive) return true;
  if (!isSupabaseServerConfigured()) return false;
  if (!supabaseActivationPromise) {
    supabaseActivationPromise = (async () => {
      try {
        const ok = await hydrateDatabaseFromSupabase(store.state);
        if (ok) {
          supabaseDbActive = true;
          console.log('[DB] Active storage mode: Supabase PostgreSQL + Supabase Auth (permanent).');
          return true;
        }
        return false;
      } catch (err) {
        console.error('[DB] Supabase activation failed:', err instanceof Error ? err.message : err);
        return false;
      } finally {
        supabaseActivationPromise = null;
      }
    })();
  }
  return supabaseActivationPromise;
}

async function fetchProfileFromSupabase(userId: string): Promise<ProfileRecord | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const [profRes, roleRes] = await Promise.all([
    sb.from('profiles').select('*').eq('id', userId).maybeSingle(),
    sb.from('admin_roles').select('*').eq('user_id', userId).maybeSingle(),
  ]);
  if (profRes.error || !profRes.data) return null;
  const row = profRes.data as Record<string, unknown>;
  const isAdmin = Boolean(roleRes.data);
  if (roleRes.data) {
    const r = roleRes.data as Record<string, unknown>;
    if (!store.state.adminRoles.some((ar) => ar.userId === userId)) {
      store.state.adminRoles.push({
        userId,
        role: r.role === 'moderator' ? 'moderator' : 'super_admin',
        grantedBy: r.granted_by ? String(r.granted_by) : null,
        createdAt: String(r.created_at || new Date().toISOString()),
      });
    }
  }
  const profile: ProfileRecord = {
    id: String(row.id),
    email: String(row.email || '').toLowerCase(),
    passwordHash: '',
    fullName: String(row.full_name || ''),
    college: String(row.college || ''),
    phone: String(row.phone || ''),
    showPhone: Boolean(row.show_phone),
    bio: String(row.bio || ''),
    avatarUrl: String(row.avatar_url || ''),
    role: isAdmin ? 'admin' : 'student',
    emailVerified: Boolean(row.email_verified),
    suspended: Boolean(row.suspended),
    blockedUserIds: Array.isArray(row.blocked_user_ids) ? (row.blocked_user_ids as string[]) : [],
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
  const idx = store.state.profiles.findIndex((p) => p.id === profile.id);
  if (idx >= 0) store.state.profiles[idx] = profile;
  else store.state.profiles.push(profile);
  return profile;
}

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

function isEphemeralPasscodeAdmin(user: ProfileRecord): boolean {
  return user.email === 'admin@resellit.campus' && user.id !== store.state.adminClaim.adminUserId;
}

function logAdminActivity(
  admin: ProfileRecord,
  action: string,
  entityType: string,
  entityId: string,
  details: string,
): void {
  const entry: AdminActivityLogRecord = {
    id: newRecordId('log'),
    adminId: isEphemeralPasscodeAdmin(admin) ? '' : admin.id,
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
  if (supabaseDbActive) {
    void pgInsertAdminLog(entry);
  }
}

function countUnreadForUser(userId: string): {
  unreadNotifications: number;
  unreadMessages: number;
} {
  const unreadNotifications = store.state.notifications.filter(
    (n) => n.userId === userId && !n.read,
  ).length;
  const unreadMessages = store.state.messages.filter((m) => {
    const conv = store.state.conversations.find((c) => c.id === m.conversationId);
    if (!conv) return false;
    if (conv.buyerId !== userId && conv.sellerId !== userId) return false;
    return m.senderId !== userId && !m.readBy.includes(userId);
  }).length;
  return { unreadNotifications, unreadMessages };
}

function buildConversationSummary(conv: ConversationRecord, userId: string) {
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
}

function enrichMessageEvent(message: MessageRecord, conv: ConversationRecord, sender: ProfileRecord) {
  const product = store.state.products.find((p) => p.id === conv.productId);
  return {
    ...message,
    senderName: sender.fullName,
    senderAvatarUrl: sender.avatarUrl || '',
    productId: conv.productId,
    productTitle: product?.title || 'Listing',
    productImage: product?.images[0] || '',
    productPrice: product?.price ?? 0,
  };
}

function markConversationMessagesRead(conv: ConversationRecord, readerId: string): string[] {
  const updatedIds: string[] = [];
  for (const m of store.state.messages) {
    if (m.conversationId !== conv.id) continue;
    if (m.senderId !== readerId && !m.readBy.includes(readerId)) {
      m.readBy.push(readerId);
      updatedIds.push(m.id);
      if (supabaseDbActive) {
        void pgUpdateMessageReadBy(m.id, m.readBy);
      }
    }
  }
  if (updatedIds.length > 0) {
    persistLocalIfFallback();
    const otherId = conv.buyerId === readerId ? conv.sellerId : conv.buyerId;
    const readPayload = {
      conversationId: conv.id,
      readerId,
      messageIds: updatedIds,
      readAt: new Date().toISOString(),
    };
    pushWsEvent(otherId, 'message:read', readPayload);
    pushWsEvent(otherId, 'conversation:updated', buildConversationSummary(conv, otherId));
    pushWsEvent(readerId, 'unread:updated', countUnreadForUser(readerId));
  }
  return updatedIds;
}

function removeExpiredPushEndpoint(endpoint: string): void {
  const before = store.state.pushSubscriptions.length;
  store.state.pushSubscriptions = store.state.pushSubscriptions.filter(
    (s) => s.endpoint !== endpoint,
  );
  if (store.state.pushSubscriptions.length !== before) {
    if (supabaseDbActive) {
      void pgDeletePushSubscriptionByEndpoint(endpoint);
    } else {
      store.commit();
    }
  }
}

function dispatchWebPushForUser(params: {
  userId: string;
  title: string;
  body: string;
  linkPath: string;
  tag?: string;
}): void {
  if (!isWebPushConfigured()) return;
  const subs = store.state.pushSubscriptions.filter((s) => s.userId === params.userId);
  if (subs.length === 0) return;
  void sendWebPushToSubscriptions(
    subs,
    {
      title: params.title,
      body: params.body,
      url: params.linkPath || '/dashboard?tab=notifications',
      tag: params.tag || 'resellit-alert',
    },
    removeExpiredPushEndpoint,
  );
}

function createNotification(params: {
  userId: string;
  type: NotificationRecord['type'];
  title: string;
  body: string;
  linkPath: string;
}): NotificationRecord {
  const notification: NotificationRecord = {
    id: newRecordId('ntf'),
    userId: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    linkPath: params.linkPath,
    read: false,
    createdAt: new Date().toISOString(),
  };
  store.state.notifications.unshift(notification);
  if (supabaseDbActive) {
    void pgInsertNotification(notification);
  } else {
    store.commit();
  }
  pushWsEvent(params.userId, 'notification:created', notification);
  // Deliver encrypted Web Push to recipient's subscribed PWA devices (never sender)
  dispatchWebPushForUser({
    userId: params.userId,
    title: params.title,
    body: params.body,
    linkPath: params.linkPath,
    tag: params.type === 'message' ? `msg-${params.linkPath}` : `ntf-${notification.type}`,
  });
  return notification;
}

async function getAuthenticatedUserFromToken(
  rawToken: string,
): Promise<{ user: ProfileRecord; tokenHash: string } | null> {
  if (!rawToken) return null;
  const tokenHash = hashStableToken(rawToken);

  // 1) Primary: 30-day HMAC-SHA256 signed session token (never expires after 1 hour, survives restarts)
  if (rawToken.startsWith('rs1.')) {
    const verified = verifySignedSessionToken(rawToken);
    if (!verified) return null;
    const user =
      store.state.profiles.find((p) => p.id === verified.uid) ||
      (supabaseDbActive ? await fetchProfileFromSupabase(verified.uid) : null);
    if (!user || user.suspended) return null;
    return { user, tokenHash };
  }

  // 2) Compatibility: accept active Supabase Auth JWTs (upgraded to 30-day rs1 cookie on /api/auth/me)
  if (supabaseDbActive) {
    const cached = verifiedJwtCache.get(tokenHash);
    if (cached && cached.expiresAt > Date.now()) {
      const user =
        store.state.profiles.find((p) => p.id === cached.userId) ||
        (await fetchProfileFromSupabase(cached.userId));
      if (!user || user.suspended) return null;
      return { user, tokenHash };
    }
    const sb = getSupabaseAdmin();
    const looksLikeJwt = rawToken.split('.').length === 3;
    if (sb && looksLikeJwt) {
      const { data, error } = await sb.auth.getUser(rawToken);
      if (!error && data?.user?.id) {
        const user =
          store.state.profiles.find((p) => p.id === data.user.id) ||
          (await fetchProfileFromSupabase(data.user.id));
        if (!user || user.suspended) return null;
        verifiedJwtCache.set(tokenHash, {
          userId: user.id,
          expiresAt: Date.now() + 60_000,
        });
        return { user, tokenHash };
      }
    }
    // Fall through to check local session store (e.g., legacy ADMIN_PASSCODE unlock session)
  }

  // 3) Fallback: opaque session records (local JSON mode or legacy admin tokens)
  const session = store.state.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    store.state.sessions = store.state.sessions.filter((s) => s.tokenHash !== tokenHash);
    persistLocalIfFallback();
    return null;
  }
  const user = store.state.profiles.find((p) => p.id === session.userId);
  if (!user || user.suspended) return null;
  return { user, tokenHash };
}

const SESSION_COOKIE_NAME = 'resellit_session';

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
  if (!token) {
    next();
    return;
  }
  void getAuthenticatedUserFromToken(token)
    .then((resolved) => {
      if (resolved) {
        req.user = resolved.user;
        req.tokenHash = resolved.tokenHash;
      }
      next();
    })
    .catch(() => next());
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const { token, source } = extractAuthToken(req);
  if (source === 'cookie' && !verifyCsrfForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-site request blocked.' });
    return;
  }
  void getAuthenticatedUserFromToken(token)
    .then((resolved) => {
      if (!resolved) {
        res.status(401).json({ error: 'Authentication required. Please sign in.' });
        return;
      }
      req.user = resolved.user;
      req.tokenHash = resolved.tokenHash;
      next();
    })
    .catch(next);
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
  void getAuthenticatedUserFromToken(token)
    .then((resolved) => {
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
    })
    .catch(next);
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

async function saveValidatedImage(
  dataUrl: string,
  maxBytes: number,
  bucket: SupabaseBucketName = 'product-images',
  ownerFolder = 'shared',
): Promise<{ url?: string; error?: string }> {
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

  // When Supabase server credentials are configured, persist images in Supabase Storage
  if (isSupabaseServerConfigured()) {
    const safeFolder = ownerFolder.replace(/[^a-zA-Z0-9_-]/g, '') || 'shared';
    const uploaded = await uploadBufferToSupabaseStorage({
      bucket,
      objectPath: `${safeFolder}/${filename}`,
      buffer,
      contentType: mime,
    });
    if (uploaded.publicUrl) {
      return { url: uploaded.publicUrl };
    }
    return { error: uploaded.error || 'Could not upload image to Supabase Storage.' };
  }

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
  res.json({
    ok: true,
    dbMode: supabaseDbActive
      ? 'supabase_postgres'
      : isProduction
        ? 'supabase_unavailable'
        : 'local_json_ephemeral',
  });
});

// In production, refuse temporary JSON-file persistence so user accounts & listings are never lost silently.
app.use('/api', (req, res, next) => {
  if (!isProduction || supabaseDbActive) {
    next();
    return;
  }
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  res.status(503).json({
    error: 'Persistent database is not ready yet. Please complete Supabase SQL setup and permissions (supabase/GRANT_FIX.sql).',
  });
});

function toPublicSettings(s: typeof store.state.websiteSettings) {
  const { managedCampuses: _m, removedCampuses: _r, ...publicFields } = s;
  return {
    ...publicFields,
    importantLinks: (s.importantLinks || []).filter((l) => l && l.label !== '__resellit_campuses__'),
  };
}

function buildCampusRegistry() {
  const settings = store.state.websiteSettings;
  const managedList = Array.isArray(settings.managedCampuses) ? settings.managedCampuses : [];
  const removedList = Array.isArray(settings.removedCampuses) ? settings.removedCampuses : [];
  const removedSet = new Set(removedList.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const managedMap = new Map<string, string>();
  for (const raw of managedList) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!managedMap.has(key)) managedMap.set(key, clean);
  }

  const counts = new Map<string, { name: string; count: number; fromListings: boolean }>();
  for (const p of store.state.products) {
    if (p.status !== 'active') continue;
    const raw = (p.college || '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const existing = counts.get(key);
    if (existing) existing.count += 1;
    else counts.set(key, { name: raw, count: 1, fromListings: true });
  }

  // Merge admin-managed campuses (even when they have 0 listings)
  for (const [key, displayName] of managedMap.entries()) {
    const existing = counts.get(key);
    if (existing) {
      existing.name = displayName;
    } else {
      counts.set(key, { name: displayName, count: 0, fromListings: false });
    }
  }

  const publicCampuses = Array.from(counts.entries())
    .filter(([key]) => !removedSet.has(key))
    .map(([, val]) => ({ name: val.name, count: val.count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const adminCampuses = Array.from(counts.entries())
    .map(([key, val]) => ({
      name: val.name,
      count: val.count,
      source: managedMap.has(key) ? ('managed' as const) : ('listing' as const),
      hidden: removedSet.has(key),
    }))
    .sort((a, b) => Number(a.hidden) - Number(b.hidden) || b.count - a.count || a.name.localeCompare(b.name));

  return { publicCampuses, adminCampuses, totalVisible: publicCampuses.length };
}

// ---------- Public Site Config & CMS ----------
app.get('/api/site/config', (_req, res) => {
  res.json({
    settings: toPublicSettings(store.state.websiteSettings),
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
  const { totalVisible } = buildCampusRegistry();
  res.json({
    activeListings: activeProducts.length,
    registeredStudents: store.state.profiles.filter((p) => !p.suspended).length,
    campuses: totalVisible,
    demoListings: activeProducts.filter((p) => p.isDemo).length,
  });
});

app.get('/api/campuses', (_req, res) => {
  const { publicCampuses } = buildCampusRegistry();
  res.json({ campuses: publicCampuses });
});

app.get('/api/products', optionalAuth, (req: AuthRequest, res) => {
  const search = String(req.query['search'] || '').trim().toLowerCase();
  const category = String(req.query['category'] || '').trim().toLowerCase();
  const college = String(req.query['college'] || '').trim().toLowerCase();
  const condition = String(req.query['condition'] || '').trim();
  const sort = String(req.query['sort'] || 'newest').trim();
  const minPriceRaw = req.query['minPrice'];
  const maxPriceRaw = req.query['maxPrice'];
  const trending = req.query['trending'] === 'true';
  const featured = req.query['featured'] === 'true';
  const deals = req.query['deals'] === 'true';
  const page = Math.max(1, Number(req.query['page'] || 1) || 1);
  const limit = Math.min(48, Math.max(1, Number(req.query['limit'] || 12) || 12));

  const categoryNameBySlug = new Map(
    store.state.categories.map((c) => [c.slug.toLowerCase(), c.name.toLowerCase()]),
  );
  const sellerNameById = new Map(
    store.state.profiles.map((u) => [u.id, u.fullName.toLowerCase()]),
  );

  let items = store.state.products.filter((p) => p.status === 'active');

  if (search) {
    items = items.filter((p) => {
      const catName = categoryNameBySlug.get(p.categorySlug.toLowerCase()) || '';
      const sellerName = sellerNameById.get(p.sellerId) || '';
      return (
        p.title.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        p.college.toLowerCase().includes(search) ||
        p.location.toLowerCase().includes(search) ||
        p.categorySlug.toLowerCase().includes(search) ||
        catName.includes(search) ||
        sellerName.includes(search)
      );
    });
  }
  if (category && category !== 'all') {
    items = items.filter((p) => p.categorySlug.toLowerCase() === category);
  }
  if (college && college !== 'all') {
    items = items.filter(
      (p) =>
        p.college.toLowerCase().includes(college) ||
        p.location.toLowerCase().includes(college),
    );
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
  if (deals) {
    items = items.filter((p) => p.originalPrice !== null && p.originalPrice > p.price);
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
  } else if (sort === 'discount' || deals) {
    items.sort((a, b) => {
      const da = a.originalPrice && a.originalPrice > a.price ? (a.originalPrice - a.price) / a.originalPrice : 0;
      const db = b.originalPrice && b.originalPrice > b.price ? (b.originalPrice - b.price) / b.originalPrice : 0;
      return db - da;
    });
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
  if (supabaseDbActive) {
    void pgIncrementProductViews(product.id, product.views);
  } else {
    store.commit();
  }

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
app.post('/api/uploads', requireAuth, async (req: AuthRequest, res) => {
  const result = await saveValidatedImage(
    String(req.body?.dataUrl || ''),
    2 * 1024 * 1024,
    'product-images',
    req.user?.id || 'shared',
  );
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ url: result.url });
});

app.post('/api/uploads/signup-avatar', rateLimit('avatar', 10, 60_000), async (req, res) => {
  const result = await saveValidatedImage(
    String(req.body?.dataUrl || ''),
    1 * 1024 * 1024,
    'avatars',
    'signup',
  );
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ url: result.url });
});

// ---------- Authentication ----------
app.post('/api/auth/register', rateLimit('register', 12, 60_000), async (req, res) => {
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
  let user: ProfileRecord;
  let createdAuthId = '';

  if (supabaseDbActive) {
    const sb = getSupabaseAdmin();
    if (!sb) {
      res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
      return;
    }
    const { data: created, error: createErr } = await sb.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: false,
      user_metadata: {
        full_name: parsed.data.fullName,
        college: parsed.data.college,
        phone: parsed.data.phone || '',
      },
    });
    if (createErr || !created.user) {
      const msg = (createErr?.message || '').toLowerCase();
      if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      res.status(400).json({ error: createErr?.message || 'Could not create account.' });
      return;
    }
    createdAuthId = created.user.id;

    user = {
      id: created.user.id,
      email,
      passwordHash: '',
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
    try {
      await pgUpsertProfile(user);
    } catch (err) {
      await sb.auth.admin.deleteUser(created.user.id).catch(() => {});
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save student profile.' });
      return;
    }
  } else {
    user = {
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
  }

  const otpCode = generateSixDigitOtp();
  const emailResult = isEmailDeliveryConfigured()
    ? await sendVerificationEmail(user.email, user.fullName, otpCode)
    : { sent: false, provider: 'none' as const, error: 'Email delivery (Resend) is not configured on the server.' };

  if (!emailResult.sent) {
    // Email delivery is unavailable or restricted (e.g., Resend free sandbox allows only owner email).
    // Instead of blocking student signup, allow direct Email + Password access while keeping
    // profile.emailVerified = false so the verified student badge still requires real verification.
    if (supabaseDbActive && createdAuthId) {
      const sb = getSupabaseAdmin();
      if (sb) {
        const { error: confirmErr } = await sb.auth.admin.updateUserById(createdAuthId, {
          email_confirm: true,
        });
        if (confirmErr) {
          res.status(500).json({ error: confirmErr.message || 'Could not activate account.' });
          return;
        }
      }
    }

    store.state.profiles.push(user);
    createNotification({
      userId: user.id,
      type: 'verification',
      title: 'Welcome to RESellit',
      body: 'Your account is active. You can verify your student email badge from Profile anytime.',
      linkPath: '/dashboard?tab=profile',
    });

    const sessionToken = issueSignedSessionToken(user.id);
    setSessionCookie(req, res, sessionToken);

    persistLocalIfFallback(true);
    res.status(201).json({
      requiresVerification: false,
      email: user.email,
      emailSent: false,
      token: sessionToken,
      user: toSelfProfile(user),
      message:
        'Account created! You are signed in now. (Email OTP is optional until email delivery is verified.)',
    });
    return;
  }

  store.state.profiles.push(user);
  store.state.actionTokens = store.state.actionTokens.filter(
    (t) => !(t.userId === user.id && t.purpose === 'email_verify'),
  );
  store.state.actionTokens.push({
    tokenHash: hashStableToken(otpCode),
    userId: user.id,
    purpose: 'email_verify',
    expiresAt: otpExpiryIso(),
    createdAt: now,
  });

  createNotification({
    userId: user.id,
    type: 'verification',
    title: 'Welcome to RESellit',
    body: 'Your campus account is ready after verifying your email OTP.',
    linkPath: '/dashboard?tab=profile',
  });

  persistLocalIfFallback(true);
  res.status(201).json({
    requiresVerification: true,
    email: user.email,
    emailSent: true,
    message: `We sent a 6-digit OTP to ${user.email}. Enter it below to activate your account.`,
  });
});

app.post('/api/auth/login', rateLimit('login', 20, 60_000), async (req, res) => {
  pruneExpiredTokens();
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();

  if (supabaseDbActive) {
    const anon = createAnonSupabaseClient();
    if (!anon) {
      res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
      return;
    }
    const { data, error } = await anon.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });
    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        res.status(403).json({
          error: 'Please verify your email using the 6-digit OTP before signing in.',
          requiresVerification: true,
          email,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!data.user || !data.session?.access_token) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const user =
      (await fetchProfileFromSupabase(data.user.id)) ||
      store.state.profiles.find((p) => p.id === data.user.id);
    if (!user) {
      res.status(401).json({ error: 'Profile record not found for this account.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended by moderation.' });
      return;
    }
    // Issue a long-lived 30-day HMAC-signed HttpOnly session cookie (avoids Supabase's 1-hour JWT auto-logout).
    const sessionToken = issueSignedSessionToken(user.id);
    setSessionCookie(req, res, sessionToken);
    res.json({ token: sessionToken, user: toSelfProfile(user) });
    return;
  }

  const user = store.state.profiles.find((p) => p.email.toLowerCase() === email);
  if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.suspended) {
    res.status(403).json({ error: 'This account has been suspended by moderation.' });
    return;
  }
  // Keep emailVerified false until actually verified via OTP without blocking valid password login.

  const sessionToken = issueSignedSessionToken(user.id);
  setSessionCookie(req, res, sessionToken);

  res.json({ token: sessionToken, user: toSelfProfile(user) });
});

app.post('/api/auth/oauth/exchange', rateLimit('oauth_exchange', 20, 60_000), async (req, res) => {
  if (!supabaseDbActive) {
    res.status(503).json({ error: 'Google Sign-In requires Supabase Auth to be configured.' });
    return;
  }
  const accessToken = String(req.body?.accessToken || '').trim();
  if (!accessToken || accessToken.split('.').length !== 3) {
    res.status(400).json({ error: 'Valid Google login session token is required.' });
    return;
  }
  const sb = getSupabaseAdmin();
  if (!sb) {
    res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
    return;
  }
  const { data, error } = await sb.auth.getUser(accessToken);
  if (error || !data?.user?.id || !data.user.email) {
    res.status(401).json({ error: 'Could not verify Google login session.' });
    return;
  }

  const authUser = data.user;
  const authEmail = authUser.email;
  if (!authEmail) {
    res.status(401).json({ error: 'Google account did not provide an email address.' });
    return;
  }
  const email = authEmail.toLowerCase();
  const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
  const now = new Date().toISOString();

  let user =
    (await fetchProfileFromSupabase(authUser.id)) ||
    store.state.profiles.find((p) => p.id === authUser.id);

  if (!user) {
    const fullName = String(meta['full_name'] || meta['name'] || email.split('@')[0] || 'Student').slice(0, 80);
    const avatarUrl = sanitizeUrl(String(meta['avatar_url'] || meta['picture'] || ''));
    user = {
      id: authUser.id,
      email,
      passwordHash: '',
      fullName,
      college: 'Campus Student',
      phone: '',
      showPhone: false,
      bio: '',
      avatarUrl,
      role: 'student',
      emailVerified: true,
      suspended: false,
      blockedUserIds: [],
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await pgUpsertProfile(user);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create Google profile.' });
      return;
    }
    store.state.profiles.push(user);
  } else if (!user.emailVerified && authUser.email_confirmed_at) {
    user.emailVerified = true;
    user.updatedAt = now;
    await pgUpsertProfile(user).catch(() => {});
  }

  if (user.suspended) {
    res.status(403).json({ error: 'This account has been suspended by moderation.' });
    return;
  }

  const sessionToken = issueSignedSessionToken(user.id);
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
    verifiedJwtCache.delete(tokenHash);
    revokedTokenHashes.set(tokenHash, Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
    store.state.sessions = store.state.sessions.filter((s) => s.tokenHash !== tokenHash);
    persistLocalIfFallback(true);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const { token } = extractAuthToken(req);
  // Sliding refresh: smoothly upgrade legacy 1-hour Supabase JWTs or refresh tokens past halfway to 30 days
  let refreshedToken: string | undefined;
  const shouldUpgradeOrRefresh = (() => {
    if (!token || !token.startsWith('rs1.')) return true;
    const verified = verifySignedSessionToken(token);
    if (!verified) return false;
    const remainingSec = verified.exp - Math.floor(Date.now() / 1000);
    return remainingSec < SESSION_MAX_AGE_SECONDS / 2;
  })();
  if (shouldUpgradeOrRefresh) {
    refreshedToken = issueSignedSessionToken(req.user!.id);
    setSessionCookie(req, res, refreshedToken);
  }

  const { unreadNotifications, unreadMessages } = countUnreadForUser(req.user!.id);
  res.json({
    user: toSelfProfile(req.user!),
    unreadNotifications,
    unreadMessages,
    ...(refreshedToken ? { token: refreshedToken } : {}),
  });
});

app.get('/api/dashboard/overview', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const myProducts = store.state.products.filter(
    (p) => p.sellerId === userId && p.status !== 'removed',
  );
  const activeListings = myProducts.filter((p) => p.status === 'active').length;
  const soldListings = myProducts.filter((p) => p.status === 'sold').length;
  const pendingListings = myProducts.filter((p) => p.status === 'pending').length;
  const archivedListings = myProducts.filter((p) => p.status === 'archived').length;
  const totalViews = myProducts.reduce((sum, p) => sum + (p.views || 0), 0);
  const wishlistCount = store.state.favorites.filter((f) => f.userId === userId).length;

  const allConversations = store.state.conversations
    .filter((c) => c.buyerId === userId || c.sellerId === userId)
    .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
    .map((conv) => buildConversationSummary(conv, userId));

  const recentNotifications = store.state.notifications
    .filter((n) => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);

  const { unreadNotifications, unreadMessages } = countUnreadForUser(userId);
  const purchases = allConversations.filter((c) => c.buyerId === userId);
  const sales = allConversations.filter((c) => c.sellerId === userId);

  res.json({
    stats: {
      activeListings,
      soldListings,
      pendingListings,
      archivedListings,
      totalViews,
      wishlistCount,
      totalConversations: allConversations.length,
      buyerConversations: purchases.length,
      sellerConversations: sales.length,
      unreadMessages,
      unreadNotifications,
    },
    recentConversations: allConversations.slice(0, 6),
    recentNotifications,
    purchases,
    sales,
  });
});

app.post('/api/auth/resend-otp', rateLimit('resend_otp', 5, 60_000), async (req, res) => {
  pruneExpiredTokens();
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Email address is required.' });
    return;
  }
  const user = store.state.profiles.find((p) => p.email.toLowerCase() === email);
  if (!user || user.emailVerified) {
    res.json({
      ok: true,
      emailSent: true,
      message: 'If this email is pending verification, a new 6-digit OTP has been sent.',
    });
    return;
  }
  const otpCode = generateSixDigitOtp();
  const emailResult = isEmailDeliveryConfigured()
    ? await sendVerificationEmail(user.email, user.fullName, otpCode)
    : { sent: false, provider: 'none' as const, error: 'Email delivery is not configured.' };
  if (!emailResult.sent) {
    res.status(502).json({
      error: 'Could not deliver OTP email right now. Please try again shortly or use Google Sign-In.',
    });
    return;
  }
  store.state.actionTokens = store.state.actionTokens.filter(
    (t) => !(t.userId === user.id && t.purpose === 'email_verify'),
  );
  store.state.actionTokens.push({
    tokenHash: hashStableToken(otpCode),
    userId: user.id,
    purpose: 'email_verify',
    expiresAt: otpExpiryIso(),
    createdAt: new Date().toISOString(),
  });
  persistLocalIfFallback(true);
  res.json({
    ok: true,
    emailSent: true,
    message: `A fresh 6-digit OTP has been sent to ${user.email}.`,
  });
});

app.post('/api/auth/request-verification', requireAuth, rateLimit('req_verify', 5, 60_000), async (req: AuthRequest, res) => {
  pruneExpiredTokens();
  const otpCode = generateSixDigitOtp();
  const emailResult = isEmailDeliveryConfigured()
    ? await sendVerificationEmail(req.user!.email, req.user!.fullName, otpCode)
    : { sent: false, provider: 'none' as const };
  if (!emailResult.sent) {
    res.status(502).json({
      error: 'Could not send OTP email right now. Please check email settings.',
    });
    return;
  }
  store.state.actionTokens = store.state.actionTokens.filter(
    (t) => !(t.userId === req.user!.id && t.purpose === 'email_verify'),
  );
  store.state.actionTokens.push({
    tokenHash: hashStableToken(otpCode),
    userId: req.user!.id,
    purpose: 'email_verify',
    expiresAt: otpExpiryIso(),
    createdAt: new Date().toISOString(),
  });
  persistLocalIfFallback(true);
  res.json({
    verificationCode: null,
    emailSent: true,
  });
});

app.post('/api/auth/verify-email', rateLimit('verify_otp', 10, 60_000), async (req, res) => {
  pruneExpiredTokens();
  const token = String(req.body?.code || req.body?.token || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!token) {
    res.status(400).json({ error: '6-digit OTP code is required.' });
    return;
  }
  const hash = hashStableToken(token);
  const record = store.state.actionTokens.find((t) => {
    if (t.tokenHash !== hash || t.purpose !== 'email_verify') return false;
    if (!email) return true;
    const owner = store.state.profiles.find((p) => p.id === t.userId);
    return owner?.email.toLowerCase() === email;
  });
  if (!record) {
    res.status(400).json({ error: 'OTP code is invalid or expired. Please request a new OTP.' });
    return;
  }
  const user = store.state.profiles.find((p) => p.id === record.userId);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.emailVerified = true;
  user.updatedAt = new Date().toISOString();
  if (supabaseDbActive) {
    try {
      const sb = getSupabaseAdmin();
      if (sb) {
        await sb.auth.admin.updateUserById(user.id, { email_confirm: true });
      }
      await pgUpsertProfile(user);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not update verification status.' });
      return;
    }
  }
  store.state.actionTokens = store.state.actionTokens.filter((t) => t.tokenHash !== hash);

  let sessionToken: string | null = null;
  if (password) {
    if (supabaseDbActive) {
      const anon = createAnonSupabaseClient();
      if (anon) {
        const { data: signedIn } = await anon.auth.signInWithPassword({
          email: user.email,
          password,
        });
        if (signedIn?.session?.access_token) {
          sessionToken = issueSignedSessionToken(user.id);
          setSessionCookie(req, res, sessionToken);
        }
      }
    } else if (user.passwordHash && verifyPassword(password, user.passwordHash)) {
      sessionToken = issueSignedSessionToken(user.id);
      setSessionCookie(req, res, sessionToken);
    }
  }

  persistLocalIfFallback(true);
  res.json({
    ok: true,
    verified: true,
    token: sessionToken,
    user: toSelfProfile(user),
  });
});

app.post('/api/auth/forgot-password', rateLimit('forgot', 8, 60_000), async (req, res) => {
  pruneExpiredTokens();
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Please provide your email address.' });
    return;
  }
  const user = store.state.profiles.find(
    (p) => p.email.toLowerCase() === email && (supabaseDbActive || Boolean(p.passwordHash)),
  );
  if (!user) {
    res.json({
      message: 'If an account matches that email, a reset code has been generated.',
      resetTokenPreview: null,
      emailSent: false,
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
  persistLocalIfFallback(true);
  const emailResult = isEmailDeliveryConfigured()
    ? await sendPasswordResetEmail(user.email, resetToken)
    : { sent: false, provider: 'none' as const };
  res.json({
    message: emailResult.sent
      ? 'We sent a password reset code to your email address.'
      : isProduction
        ? 'If an account matches that email, password reset instructions have been prepared.'
        : 'Reset code generated (local preview mode — no email provider connected). Use it below to set a new password.',
    resetTokenPreview: emailResult.sent || isProduction ? null : resetToken,
    emailSent: emailResult.sent,
  });
});

app.post('/api/auth/reset-password', rateLimit('reset_pw', 10, 60_000), async (req, res) => {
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
  if (supabaseDbActive) {
    const sb = getSupabaseAdmin();
    if (!sb) {
      res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
      return;
    }
    const { error } = await sb.auth.admin.updateUserById(user.id, { password: newPassword });
    if (error) {
      res.status(500).json({ error: error.message || 'Could not update password.' });
      return;
    }
    evictJwtCacheForUser(user.id);
  } else {
    user.passwordHash = hashPassword(newPassword);
  }
  user.updatedAt = new Date().toISOString();
  store.state.actionTokens = store.state.actionTokens.filter((t) => t.tokenHash !== hash);
  store.state.sessions = store.state.sessions.filter((s) => s.userId !== user.id);
  persistLocalIfFallback(true);
  res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
});

// ---------- Admin Claim & Unlock ----------
app.get('/api/admin/status', (_req, res) => {
  res.json({
    hasEnvPasscode: Boolean(process.env['ADMIN_PASSCODE']?.trim()),
    claimed: store.state.adminClaim.claimed,
  });
});

app.post('/api/admin/claim', rateLimit('admin_claim', 8, 60_000), async (req, res) => {
  if (Boolean(process.env['ADMIN_PASSCODE']?.trim())) {
    const passcode = String(req.body?.passcode || '');
    if (!verifyEnvPasscode(passcode)) {
      res.status(403).json({
        error: 'Valid ADMIN_PASSCODE is required to link your permanent administrator account.',
      });
      return;
    }
  }
  if (supabaseDbActive) {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data: existingRoles } = await sb.from('admin_roles').select('user_id').limit(1);
      if (existingRoles && existingRoles.length > 0) {
        store.state.adminClaim.claimed = true;
        res.status(409).json({ error: 'Administrator account has already been claimed.' });
        return;
      }
    }
  } else if (store.state.adminClaim.claimed) {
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
  let token: string;

  if (supabaseDbActive) {
    const sb = getSupabaseAdmin();
    const anon = createAnonSupabaseClient();
    if (!sb || !anon) {
      res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
      return;
    }
    let authUserId = existing?.id || '';
    if (!authUserId) {
      const { data: listed } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
      const foundAuth = listed?.users?.find((u) => (u.email || '').toLowerCase() === email);
      if (foundAuth) authUserId = foundAuth.id;
    }

    if (authUserId) {
      const { error: updateErr } = await sb.auth.admin.updateUserById(authUserId, {
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: {
          full_name: parsed.data.fullName,
          college: parsed.data.college,
          phone: parsed.data.phone || '',
        },
      });
      if (updateErr) {
        res.status(400).json({ error: updateErr.message || 'Could not set admin password.' });
        return;
      }
      if (existing) {
        existing.fullName = parsed.data.fullName || existing.fullName;
        existing.college = parsed.data.college || existing.college;
        existing.role = 'admin';
        existing.emailVerified = true;
        existing.suspended = false;
        existing.updatedAt = now;
        adminUser = existing;
      } else {
        adminUser = {
          id: authUserId,
          email,
          passwordHash: '',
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
    } else {
      const { data: created, error: createErr } = await sb.auth.admin.createUser({
        email,
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: {
          full_name: parsed.data.fullName,
          college: parsed.data.college,
          phone: parsed.data.phone || '',
        },
      });
      if (createErr || !created.user) {
        res.status(400).json({ error: createErr?.message || 'Could not create admin account.' });
        return;
      }
      adminUser = {
        id: created.user.id,
        email,
        passwordHash: '',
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

    const roleEntry = {
      userId: adminUser.id,
      role: 'super_admin' as const,
      grantedBy: null,
      createdAt: now,
    };
    try {
      await pgUpsertProfile(adminUser);
      await pgInsertAdminRole(roleEntry);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to persist admin role.' });
      return;
    }
    store.state.adminRoles.push(roleEntry);
    store.state.profiles = store.state.profiles.filter(
      (p) => p.id === adminUser.id || p.email !== 'admin@resellit.campus',
    );
    store.state.adminRoles = store.state.adminRoles.filter(
      (r) => r.userId === adminUser.id || store.state.profiles.some((p) => p.id === r.userId),
    );
    const { data: signedIn, error: signInErr } = await anon.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });
    if (signInErr || !signedIn.session?.access_token) {
      res.status(500).json({ error: 'Admin claimed, please sign in with your email and password.' });
      return;
    }
    token = signedIn.session.access_token;
    verifiedJwtCache.set(hashStableToken(token), {
      userId: adminUser.id,
      expiresAt: Date.now() + 60_000,
    });
  } else {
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
    token = generateOpaqueToken();
    store.state.sessions.push({
      tokenHash: hashStableToken(token),
      userId: adminUser.id,
      expiresAt: sessionExpiryIso(),
      createdAt: now,
    });
  }

  store.state.adminClaim = { claimed: true, adminUserId: adminUser.id, claimedAt: now };
  logAdminActivity(adminUser, 'ADMIN_CLAIMED', 'admin_roles', adminUser.id, 'Initial super admin claimed.');
  persistLocalIfFallback(true);
  setSessionCookie(req, res, token);
  res.status(201).json({ token, user: toSelfProfile(adminUser) });
});

app.post('/api/admin/unlock', rateLimit('admin_unlock', 8, 60_000), (req, res) => {
  const passcode = String(req.body?.passcode || '');
  if (!verifyEnvPasscode(passcode)) {
    res.status(401).json({
      error: 'Invalid ADMIN_PASSCODE. This box requires your configured server ADMIN_PASSCODE (not your student email/password).',
    });
    return;
  }
  const now = new Date().toISOString();
  let adminUser = store.state.profiles.find((p) => p.role === 'admin' && !p.isDemo);
  if (!adminUser) {
    adminUser = {
      id: newRecordId('usr'),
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
  const token = issueSignedSessionToken(adminUser.id);
  setSessionCookie(req, res, token);
  res.json({ token, user: toSelfProfile(adminUser) });
});

// ---------- Profile Management ----------
app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertProfile(user);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save profile.' });
      return;
    }
  } else {
    persistLocalIfFallback();
  }
  res.json({ user: toSelfProfile(user) });
});

app.post('/api/users/:id/block', requireAuth, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertProfile(req.user!);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update block list.' });
      return;
    }
  } else {
    persistLocalIfFallback();
  }
  res.json({ blocked: !exists, blockedUserIds: req.user!.blockedUserIds });
});

// ---------- Product CRUD (Student & Admin) ----------
app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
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
    id: newRecordId('prd'),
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
  if (supabaseDbActive) {
    try {
      await pgUpsertProduct(product);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save listing.' });
      return;
    }
  }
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
  persistLocalIfFallback(true);
  res.status(201).json({ product: enrichProduct(product, req.user!.id) });
});

app.get('/api/my/products', requireAuth, (req: AuthRequest, res) => {
  const products = store.state.products
    .filter((p) => p.sellerId === req.user!.id && p.status !== 'removed')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((p) => enrichProduct(p, req.user!.id));
  res.json({ products });
});

app.patch('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertProduct(product);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update listing.' });
      return;
    }
  }
  if (admin) {
    logAdminActivity(req.user!, 'PRODUCT_UPDATED', 'product', product.id, `${product.title} (${product.status})`);
  }
  persistLocalIfFallback(true);
  res.json({ product: enrichProduct(product, req.user!.id) });
});

app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgDeleteProduct(product.id);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete listing.' });
      return;
    }
  }
  store.state.products = store.state.products.filter((p) => p.id !== product.id);
  store.state.favorites = store.state.favorites.filter((f) => f.productId !== product.id);
  if (admin) {
    logAdminActivity(req.user!, 'PRODUCT_DELETED', 'product', product.id, product.title);
  }
  persistLocalIfFallback(true);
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

app.post('/api/favorites/toggle', requireAuth, async (req: AuthRequest, res) => {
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
    if (supabaseDbActive) {
      try {
        await pgRemoveFavorite(req.user!.id, productId);
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update wishlist.' });
        return;
      }
    }
    store.state.favorites = store.state.favorites.filter((f) => f.id !== existing.id);
    persistLocalIfFallback();
    res.json({ isFavorited: false });
    return;
  }
  const favRecord = {
    id: newRecordId('fav'),
    userId: req.user!.id,
    productId,
    createdAt: new Date().toISOString(),
  };
  if (supabaseDbActive) {
    try {
      await pgAddFavorite(favRecord);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update wishlist.' });
      return;
    }
  }
  store.state.favorites.push(favRecord);
  if (product.sellerId !== req.user!.id) {
    createNotification({
      userId: product.sellerId,
      type: 'wishlist',
      title: 'Saved to a wishlist',
      body: `${req.user!.fullName} saved "${product.title}".`,
      linkPath: `/products/${product.id}`,
    });
  }
  persistLocalIfFallback();
  res.json({ isFavorited: true });
});

// ---------- Messaging ----------
app.get('/api/conversations', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const list = store.state.conversations
    .filter((c) => c.buyerId === userId || c.sellerId === userId)
    .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
    .map((conv) => buildConversationSummary(conv, userId));
  res.json({ conversations: list });
});

app.post('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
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
  if (
    seller?.blockedUserIds.includes(req.user!.id) ||
    req.user!.blockedUserIds.includes(product.sellerId)
  ) {
    res.status(403).json({
      error: req.user!.blockedUserIds.includes(product.sellerId)
        ? 'You blocked this seller. Unblock them to send a message.'
        : 'You cannot message this seller.',
    });
    return;
  }

  let conv = store.state.conversations.find(
    (c) =>
      c.productId === product.id &&
      c.buyerId === req.user!.id &&
      c.sellerId === product.sellerId,
  );
  const now = new Date().toISOString();
  const isNewConv = !conv;
  if (!conv) {
    conv = {
      id: newRecordId('cnv'),
      productId: product.id,
      buyerId: req.user!.id,
      sellerId: product.sellerId,
      lastMessageAt: now,
      createdAt: now,
    };
  }

  if (supabaseDbActive && isNewConv) {
    try {
      await pgUpsertConversation(conv);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to start conversation.' });
      return;
    }
  }
  if (isNewConv) {
    store.state.conversations.push(conv);
  }

  let createdMessage = null;
  if (initialMessage) {
    const body = initialMessage.slice(0, 1200);
    createdMessage = {
      id: newRecordId('msg'),
      conversationId: conv.id,
      senderId: req.user!.id,
      body,
      readBy: [req.user!.id],
      createdAt: now,
    };
    if (supabaseDbActive) {
      try {
        conv.lastMessageAt = now;
        await pgInsertMessage(createdMessage);
        await pgUpsertConversation(conv);
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send message.' });
        return;
      }
    } else {
      conv.lastMessageAt = now;
    }
    store.state.messages.push(createdMessage);
    const enriched = enrichMessageEvent(createdMessage, conv, req.user!);
    pushWsEvent(product.sellerId, 'message:created', enriched);
    pushWsEvent(req.user!.id, 'message:created', enriched);
    pushWsEvent(product.sellerId, 'conversation:updated', buildConversationSummary(conv, product.sellerId));
    pushWsEvent(req.user!.id, 'conversation:updated', buildConversationSummary(conv, req.user!.id));
    pushWsEvent(product.sellerId, 'unread:updated', countUnreadForUser(product.sellerId));
    createNotification({
      userId: product.sellerId,
      type: 'message',
      title: `New inquiry on ${product.title}`,
      body: `${req.user!.fullName}: ${body.slice(0, 90)}`,
      linkPath: `/dashboard?tab=messages&conv=${conv.id}`,
    });
  } else if (isNewConv) {
    pushWsEvent(product.sellerId, 'conversation:updated', buildConversationSummary(conv, product.sellerId));
    pushWsEvent(req.user!.id, 'conversation:updated', buildConversationSummary(conv, req.user!.id));
  }
  persistLocalIfFallback(true);
  res.status(isNewConv ? 201 : 200).json({
    conversation: buildConversationSummary(conv, req.user!.id),
    message: createdMessage,
    isNew: isNewConv,
  });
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

  const shouldMarkRead = req.query.markRead !== 'false';
  const markedIds = shouldMarkRead ? markConversationMessagesRead(conv, req.user!.id) : [];
  res.json({
    messages,
    markedReadIds: markedIds,
    ...countUnreadForUser(req.user!.id),
  });
});

app.post('/api/conversations/:id/read', requireAuth, (req: AuthRequest, res) => {
  const conv = store.state.conversations.find((c) => c.id === req.params.id);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (conv.buyerId !== req.user!.id && conv.sellerId !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const markedReadIds = markConversationMessagesRead(conv, req.user!.id);
  res.json({
    ok: true,
    markedReadIds,
    ...countUnreadForUser(req.user!.id),
  });
});

app.post('/api/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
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
  const message: MessageRecord = {
    id: newRecordId('msg'),
    conversationId: conv.id,
    senderId: req.user!.id,
    body,
    readBy: [req.user!.id],
    createdAt: now,
  };

  // Update in-memory state and broadcast immediately so chat delivery is sub-50ms instant
  conv.lastMessageAt = now;
  store.state.messages.push(message);
  persistLocalIfFallback(true);

  const enriched = enrichMessageEvent(message, conv, req.user!);
  pushWsEvent(recipientId, 'message:created', enriched);
  pushWsEvent(req.user!.id, 'message:created', enriched);
  pushWsEvent(recipientId, 'conversation:updated', buildConversationSummary(conv, recipientId));
  pushWsEvent(req.user!.id, 'conversation:updated', buildConversationSummary(conv, req.user!.id));
  pushWsEvent(recipientId, 'unread:updated', countUnreadForUser(recipientId));

  res.status(201).json({ message: enriched });

  // Persist to Supabase Postgres & send notification/push asynchronously in background
  if (supabaseDbActive) {
    void Promise.all([pgInsertMessage(message), pgUpsertConversation(conv)]).catch((err) => {
      console.error('Background message persistence failed:', err instanceof Error ? err.message : err);
    });
  }
  createNotification({
    userId: recipientId,
    type: 'message',
    title: `Message from ${req.user!.fullName}`,
    body: body.slice(0, 100),
    linkPath: `/chats?conv=${conv.id}`,
  });
});

// ---------- Notifications ----------
app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
  res.json({
    notifications: store.state.notifications
      .filter((n) => n.userId === req.user!.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 80),
    ...countUnreadForUser(req.user!.id),
  });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  for (const n of store.state.notifications) {
    if (n.userId === req.user!.id) n.read = true;
  }
  if (supabaseDbActive) {
    void pgMarkAllNotificationsRead(req.user!.id);
  } else {
    store.commit();
  }
  pushWsEvent(req.user!.id, 'unread:updated', countUnreadForUser(req.user!.id));
  res.json({ ok: true, ...countUnreadForUser(req.user!.id) });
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
  if (supabaseDbActive) {
    void pgMarkNotificationRead(n.id, req.user!.id);
  } else {
    store.commit();
  }
  pushWsEvent(req.user!.id, 'unread:updated', countUnreadForUser(req.user!.id));
  res.json({ notification: n, ...countUnreadForUser(req.user!.id) });
});

app.delete('/api/notifications/:id', requireAuth, (req: AuthRequest, res) => {
  const idx = store.state.notifications.findIndex(
    (item) => item.id === req.params.id && item.userId === req.user!.id,
  );
  if (idx === -1) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  store.state.notifications.splice(idx, 1);
  if (supabaseDbActive) {
    void pgDeleteNotification(req.params.id, req.user!.id);
  } else {
    store.commit();
  }
  pushWsEvent(req.user!.id, 'unread:updated', countUnreadForUser(req.user!.id));
  res.json({ ok: true, ...countUnreadForUser(req.user!.id) });
});

// ---------- Web Push Subscriptions (PWA) ----------
const pushSubscribeSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine((v) => {
      try {
        const parsed = new URL(v);
        if (parsed.protocol !== 'https:') return false;
        const host = parsed.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '::1' ||
          host.endsWith('.local') ||
          /^127\./.test(host) ||
          /^10\./.test(host) ||
          /^192\.168\./.test(host) ||
          /^169\.254\./.test(host) ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(host)
        ) {
          return false;
        }
        return true;
      } catch {
        return false;
      }
    }, 'Push endpoint must be a valid public HTTPS URL.'),
  keys: z.object({
    p256dh: z.string().min(16).max(512),
    auth: z.string().min(8).max(256),
  }),
});

app.get('/api/push/config', (_req, res) => {
  res.json(getWebPushConfigStatus());
});

app.get('/api/push/status', requireAuth, (req: AuthRequest, res) => {
  const subs = store.state.pushSubscriptions.filter((s) => s.userId === req.user!.id);
  res.json({
    configured: isWebPushConfigured(),
    subscribedCount: subs.length,
    endpoints: subs.map((s) => s.endpoint),
  });
});

app.post('/api/push/subscribe', requireAuth, (req: AuthRequest, res) => {
  if (!isWebPushConfigured()) {
    res.status(503).json({
      error: 'Web Push keys (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) are not configured on the server yet.',
    });
    return;
  }
  const parsed = pushSubscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid push subscription.' });
    return;
  }
  const now = new Date().toISOString();
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 240);
  const existing = store.state.pushSubscriptions.find(
    (s) => s.endpoint === parsed.data.endpoint,
  );
  let record: PushSubscriptionRecord;
  if (existing) {
    existing.userId = req.user!.id;
    existing.p256dh = parsed.data.keys.p256dh;
    existing.auth = parsed.data.keys.auth;
    existing.userAgent = userAgent;
    existing.updatedAt = now;
    record = existing;
  } else {
    record = {
      id: newRecordId('psh'),
      userId: req.user!.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      userAgent,
      createdAt: now,
      updatedAt: now,
    };
    store.state.pushSubscriptions.push(record);
  }
  if (supabaseDbActive) {
    void pgUpsertPushSubscription(record);
  } else {
    store.commit();
  }
  res.status(201).json({ ok: true, id: record.id });
});

app.post('/api/push/unsubscribe', requireAuth, (req: AuthRequest, res) => {
  const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
  if (!endpoint) {
    res.status(400).json({ error: 'Endpoint is required.' });
    return;
  }
  store.state.pushSubscriptions = store.state.pushSubscriptions.filter(
    (s) => !(s.endpoint === endpoint && s.userId === req.user!.id),
  );
  if (supabaseDbActive) {
    void pgDeletePushSubscriptionByEndpoint(endpoint, req.user!.id);
  } else {
    store.commit();
  }
  res.json({ ok: true });
});

app.post('/api/push/test', requireAuth, requireAdmin, rateLimit('push_test', 5, 60_000), async (req: AuthRequest, res) => {
  if (!isWebPushConfigured()) {
    res.status(503).json({
      error: 'Web Push keys (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) are not configured on the server yet.',
    });
    return;
  }
  const subs = store.state.pushSubscriptions.filter((s) => s.userId === req.user!.id);
  if (subs.length === 0) {
    res.status(400).json({ error: 'No subscribed device found for your account.' });
    return;
  }
  const result = await sendWebPushToSubscriptions(
    subs,
    {
      title: 'RESellit Push Active',
      body: 'Background message and listing notifications are working on this device.',
      url: '/dashboard?tab=settings',
      tag: 'resellit-push-test',
    },
    removeExpiredPushEndpoint,
  );
  res.json({ ok: true, ...result });
});

// ---------- Reports & Contact ----------
app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  const parsed = reportCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report details.' });
    return;
  }
  const now = new Date().toISOString();
  const report = {
    id: newRecordId('rpt'),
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
  if (supabaseDbActive) {
    try {
      await pgUpsertReport(report);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to submit report.' });
      return;
    }
  }
  store.state.reports.unshift(report);
  persistLocalIfFallback(true);
  res.status(201).json({ report });
});

app.post('/api/contact', rateLimit('contact', 10, 60_000), async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all fields.' });
    return;
  }
  const submission = {
    id: newRecordId('cnt'),
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  store.state.contacts.unshift(submission);
  persistLocalIfFallback(true);

  let emailed = false;
  const recipient = store.state.websiteSettings.contactEmail?.trim();
  if (isEmailDeliveryConfigured() && recipient) {
    const html = `<div style="font-family:sans-serif;line-height:1.5;color:#111827;">
      <h2>New RESellit Contact Message</h2>
      <p><strong>From:</strong> ${escapeHtmlBasic(submission.name)} (${escapeHtmlBasic(submission.email)})</p>
      <p><strong>Subject:</strong> ${escapeHtmlBasic(submission.subject)}</p>
      <p style="white-space:pre-wrap;background:#f3f4f6;padding:12px;border-radius:8px;">${escapeHtmlBasic(submission.message)}</p>
    </div>`;
    const mailRes = await sendEmail({
      to: recipient,
      subject: `[RESellit Contact] ${submission.subject}`,
      html,
    });
    emailed = mailRes.sent;
  }

  res.status(201).json({ ok: true, id: submission.id, emailed });
});

// ---------- Super Admin API (Server-Side RBAC + Activity Logs) ----------
app.get('/api/admin/supabase-status', requireAdmin, async (_req, res) => {
  const status = await checkSupabaseReadiness();
  if (!supabaseDbActive && status.configured && status.tablesReady.length === 16 && status.tablesMissing.length === 0) {
    await tryActivateSupabaseDb();
  }
  const hasPermissionDenied = Object.values(status.tableErrors || {}).some((msg) => msg.startsWith('42501'));
  res.json({
    ...status,
    activeDbMode: supabaseDbActive
      ? 'supabase_postgres'
      : isProduction
        ? 'supabase_unavailable'
        : 'local_json_ephemeral',
    permissionDeniedHint: hasPermissionDenied
      ? 'Run supabase/GRANT_FIX.sql in Supabase SQL Editor to grant table privileges to service_role, authenticated, and anon.'
      : null,
    emailDeliveryConfigured: isEmailDeliveryConfigured(),
  });
});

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

app.patch('/api/admin/users/:id', requireAdmin, async (req: AuthRequest, res) => {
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
      evictJwtCacheForUser(target.id);
      store.state.sessions = store.state.sessions.filter((s) => s.userId !== target.id);
    }
    if (supabaseDbActive) {
      try {
        await pgUpsertProfile(target);
        const sb = getSupabaseAdmin();
        if (sb) {
          await sb.auth.admin.updateUserById(target.id, {
            ban_duration: target.suspended ? '876000h' : 'none',
          });
        }
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update user.' });
        return;
      }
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
  persistLocalIfFallback(true);
  res.json({ user: toSelfProfile(target) });
});

app.delete('/api/admin/users/:id', requireAdmin, async (req: AuthRequest, res) => {
  const targetId = String(req.params.id || '');
  const target = store.state.profiles.find((p) => p.id === targetId);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.id === req.user!.id || isServerAdmin(target)) {
    res.status(403).json({ error: 'Administrator accounts cannot be deleted here.' });
    return;
  }
  if (supabaseDbActive) {
    const sb = getSupabaseAdmin();
    if (sb) {
      try {
        await sb.from('favorites').delete().eq('user_id', targetId);
        await sb.from('notifications').delete().eq('user_id', targetId);
        await sb.from('reports').delete().eq('reporter_id', targetId);
        const convIds = store.state.conversations
          .filter((c) => c.buyerId === targetId || c.sellerId === targetId)
          .map((c) => c.id);
        for (const cid of convIds) {
          await sb.from('messages').delete().eq('conversation_id', cid);
          await sb.from('conversations').delete().eq('id', cid);
        }
        await sb.from('products').delete().eq('seller_id', targetId);
        await sb.from('profiles').delete().eq('id', targetId);
        const { error: authDelErr } = await sb.auth.admin.deleteUser(targetId);
        if (authDelErr && !/not found/i.test(authDelErr.message)) {
          console.error('Auth delete warning:', authDelErr.message);
        }
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete user.' });
        return;
      }
    }
  }
  evictJwtCacheForUser(targetId);
  const removedConvIds = new Set(
    store.state.conversations
      .filter((c) => c.buyerId === targetId || c.sellerId === targetId)
      .map((c) => c.id),
  );
  store.state.messages = store.state.messages.filter(
    (m) => m.senderId !== targetId && !removedConvIds.has(m.conversationId),
  );
  store.state.conversations = store.state.conversations.filter((c) => !removedConvIds.has(c.id));
  store.state.favorites = store.state.favorites.filter((f) => f.userId !== targetId);
  store.state.notifications = store.state.notifications.filter((n) => n.userId !== targetId);
  store.state.reports = store.state.reports.filter((r) => r.reporterId !== targetId);
  store.state.products = store.state.products.filter((p) => p.sellerId !== targetId);
  store.state.sessions = store.state.sessions.filter((s) => s.userId !== targetId);
  store.state.profiles = store.state.profiles.filter((p) => p.id !== targetId);
  logAdminActivity(req.user!, 'USER_DELETED', 'profile', targetId, `Deleted user ${target.fullName} (${target.email})`);
  persistLocalIfFallback(true);
  res.json({ ok: true, deletedId: targetId });
});

app.get('/api/admin/products', requireAdmin, (_req, res) => {
  const products = store.state.products
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((p) => enrichProduct(p));
  res.json({ products });
});

app.patch('/api/admin/products/:id/status', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertProduct(product);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update product status.' });
      return;
    }
  }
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
  persistLocalIfFallback(true);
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

app.post('/api/admin/categories', requireAdmin, async (req: AuthRequest, res) => {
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
    id: newRecordId('cat'),
    slug,
    name: parsed.data.name,
    description: parsed.data.description,
    iconName: parsed.data.iconName,
    imageUrl: sanitizeUrl(parsed.data.imageUrl),
    sortOrder: parsed.data.sortOrder,
    isActive: parsed.data.isActive,
  };
  if (supabaseDbActive) {
    try {
      await pgUpsertCategory(cat);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create category.' });
      return;
    }
  }
  store.state.categories.push(cat);
  logAdminActivity(req.user!, 'CATEGORY_CREATED', 'category', cat.id, cat.name);
  persistLocalIfFallback(true);
  res.status(201).json({ category: cat });
});

app.patch('/api/admin/categories/:id', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertCategory(cat);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update category.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'CATEGORY_UPDATED', 'category', cat.id, cat.name);
  persistLocalIfFallback(true);
  res.json({ category: cat });
});

app.delete('/api/admin/categories/:id', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgDeleteCategory(cat.id);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete category.' });
      return;
    }
  }
  store.state.categories = store.state.categories.filter((c) => c.id !== cat.id);
  logAdminActivity(req.user!, 'CATEGORY_DELETED', 'category', cat.id, cat.name);
  persistLocalIfFallback(true);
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

app.patch('/api/admin/reports/:id', requireAdmin, async (req: AuthRequest, res) => {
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
    if (prd) {
      prd.status = 'removed';
      if (supabaseDbActive) await pgUpsertProduct(prd);
    }
  } else if (moderationAction === 'suspend_user' && report.targetType === 'user') {
    const usr = store.state.profiles.find((p) => p.id === report.targetId);
    if (usr && usr.id !== req.user!.id) {
      usr.suspended = true;
      evictJwtCacheForUser(usr.id);
      store.state.sessions = store.state.sessions.filter((s) => s.userId !== usr.id);
      if (supabaseDbActive) {
        await pgUpsertProfile(usr);
        await getSupabaseAdmin()?.auth.admin.updateUserById(usr.id, { ban_duration: '876000h' });
      }
    }
  }
  report.status = status as typeof report.status;
  report.resolutionNote = String(req.body?.resolutionNote || '').trim().slice(0, 500);
  report.actionTaken = moderationAction || report.actionTaken || '';
  report.resolvedBy = isEphemeralPasscodeAdmin(req.user!) ? null : req.user!.id;
  report.updatedAt = new Date().toISOString();
  if (supabaseDbActive) {
    try {
      await pgUpsertReport(report);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update report.' });
      return;
    }
  }
  logAdminActivity(
    req.user!,
    'REPORT_MODERATED',
    'report',
    report.id,
    `${report.reason} -> ${report.status}${moderationAction ? ` (${moderationAction})` : ''}`,
  );
  persistLocalIfFallback(true);
  res.json({ report });
});

// Website Settings CMS
app.put('/api/admin/cms/settings', requireAdmin, async (req: AuthRequest, res) => {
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
      .filter((l: { label: string }) => l.label.length > 0 && l.label !== '__resellit_campuses__');
  }
  s.updatedAt = new Date().toISOString();
  if (supabaseDbActive) {
    try {
      await pgSaveSettings(s);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save website settings.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'SETTINGS_UPDATED', 'website_settings', 'singleton', `Currency: ${s.defaultCurrency}, Theme: ${s.themeMode}`);
  persistLocalIfFallback(true);
  res.json({ settings: toPublicSettings(s) });
});

// Admin Campus / College Management
const campusNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Campus name must be at least 2 characters.')
    .max(120, 'Campus name must be under 120 characters.'),
});

app.get('/api/admin/campuses', requireAdmin, (_req: AuthRequest, res) => {
  const { adminCampuses, totalVisible } = buildCampusRegistry();
  res.json({ campuses: adminCampuses, totalVisible });
});

app.post('/api/admin/campuses', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = campusNameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campus name.' });
    return;
  }
  const clean = parsed.data.name.replace(/\s+/g, ' ');
  const key = clean.toLowerCase();
  const s = store.state.websiteSettings;
  const prevManaged = Array.isArray(s.managedCampuses) ? [...s.managedCampuses] : [];
  const prevRemoved = Array.isArray(s.removedCampuses) ? [...s.removedCampuses] : [];

  const wasRemoved = prevRemoved.some((n) => n.trim().toLowerCase() === key);
  const alreadyManaged = prevManaged.some((n) => n.trim().toLowerCase() === key);
  if (alreadyManaged && !wasRemoved) {
    res.status(409).json({ error: `"${clean}" is already in the campus list.` });
    return;
  }

  s.removedCampuses = prevRemoved.filter((n) => n.trim().toLowerCase() !== key);
  if (!alreadyManaged) {
    s.managedCampuses = [...prevManaged, clean];
  } else {
    s.managedCampuses = prevManaged.map((n) => (n.trim().toLowerCase() === key ? clean : n));
  }
  s.updatedAt = new Date().toISOString();

  if (supabaseDbActive) {
    try {
      await pgSaveSettings(s);
    } catch (err) {
      s.managedCampuses = prevManaged;
      s.removedCampuses = prevRemoved;
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save campus.' });
      return;
    }
  }
  logAdminActivity(req.user!, wasRemoved ? 'CAMPUS_RESTORED' : 'CAMPUS_ADDED', 'campus', clean, clean);
  persistLocalIfFallback(true);
  const { adminCampuses, totalVisible } = buildCampusRegistry();
  res.status(wasRemoved ? 200 : 201).json({ campuses: adminCampuses, totalVisible });
});

app.delete('/api/admin/campuses', requireAdmin, async (req: AuthRequest, res) => {
  const rawName =
    typeof req.body?.name === 'string'
      ? req.body.name
      : typeof req.query['name'] === 'string'
        ? req.query['name']
        : '';
  const clean = rawName.trim().replace(/\s+/g, ' ');
  if (!clean) {
    res.status(400).json({ error: 'Campus name is required.' });
    return;
  }
  const key = clean.toLowerCase();
  const s = store.state.websiteSettings;
  const prevManaged = Array.isArray(s.managedCampuses) ? [...s.managedCampuses] : [];
  const prevRemoved = Array.isArray(s.removedCampuses) ? [...s.removedCampuses] : [];

  const hasActiveListings = store.state.products.some(
    (p) => p.status === 'active' && (p.college || '').trim().toLowerCase() === key,
  );
  s.managedCampuses = prevManaged.filter((n) => n.trim().toLowerCase() !== key);
  if (hasActiveListings) {
    if (!prevRemoved.some((n) => n.trim().toLowerCase() === key)) {
      s.removedCampuses = [...prevRemoved, clean];
    }
  } else {
    s.removedCampuses = prevRemoved.filter((n) => n.trim().toLowerCase() !== key);
  }
  s.updatedAt = new Date().toISOString();

  if (supabaseDbActive) {
    try {
      await pgSaveSettings(s);
    } catch (err) {
      s.managedCampuses = prevManaged;
      s.removedCampuses = prevRemoved;
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to remove campus.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'CAMPUS_REMOVED', 'campus', clean, hasActiveListings ? 'Hidden from selector' : 'Deleted');
  persistLocalIfFallback(true);
  const { adminCampuses, totalVisible } = buildCampusRegistry();
  res.json({ campuses: adminCampuses, totalVisible });
});

// Homepage CMS
app.put('/api/admin/cms/homepage', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgSaveHomepage(h);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save homepage content.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'HOMEPAGE_CMS_UPDATED', 'homepage_content', 'singleton', h.heroHeading);
  persistLocalIfFallback(true);
  res.json({ homepage: h });
});

// About Us CMS
app.put('/api/admin/cms/about', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgSaveAbout(a);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save about content.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'ABOUT_CMS_UPDATED', 'about_content', 'singleton', a.heading);
  persistLocalIfFallback(true);
  res.json({ about: a });
});

// Banners CRUD
app.get('/api/admin/banners', requireAdmin, (_req, res) => {
  res.json({ banners: store.state.siteBanners.slice().sort((a, b) => a.sortOrder - b.sortOrder) });
});

app.post('/api/admin/banners', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = bannerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid banner.' });
    return;
  }
  const now = new Date().toISOString();
  const banner = {
    id: newRecordId('bnr'),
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
  if (supabaseDbActive) {
    try {
      await pgUpsertBanner(banner);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create banner.' });
      return;
    }
  }
  store.state.siteBanners.push(banner);
  logAdminActivity(req.user!, 'BANNER_CREATED', 'site_banner', banner.id, banner.heading);
  persistLocalIfFallback(true);
  res.status(201).json({ banner });
});

app.patch('/api/admin/banners/:id', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertBanner(banner);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update banner.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'BANNER_UPDATED', 'site_banner', banner.id, banner.heading);
  persistLocalIfFallback(true);
  res.json({ banner });
});

app.delete('/api/admin/banners/:id', requireAdmin, async (req: AuthRequest, res) => {
  if (supabaseDbActive) await pgDeleteBanner(String(req.params.id));
  store.state.siteBanners = store.state.siteBanners.filter((b) => b.id !== req.params.id);
  logAdminActivity(req.user!, 'BANNER_DELETED', 'site_banner', String(req.params.id), 'Removed banner');
  persistLocalIfFallback(true);
  res.json({ ok: true });
});

// FAQ CRUD
app.get('/api/admin/faqs', requireAdmin, (_req, res) => {
  res.json({ faqs: store.state.faqs.slice().sort((a, b) => a.sortOrder - b.sortOrder) });
});

app.post('/api/admin/faqs', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = faqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid FAQ.' });
    return;
  }
  const now = new Date().toISOString();
  const faq = {
    id: newRecordId('faq'),
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };
  if (supabaseDbActive) {
    try {
      await pgUpsertFaq(faq);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create FAQ.' });
      return;
    }
  }
  store.state.faqs.push(faq);
  logAdminActivity(req.user!, 'FAQ_CREATED', 'faq', faq.id, faq.question);
  persistLocalIfFallback(true);
  res.status(201).json({ faq });
});

app.patch('/api/admin/faqs/:id', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertFaq(faq);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update FAQ.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'FAQ_UPDATED', 'faq', faq.id, faq.question);
  persistLocalIfFallback(true);
  res.json({ faq });
});

app.delete('/api/admin/faqs/:id', requireAdmin, async (req: AuthRequest, res) => {
  if (supabaseDbActive) await pgDeleteFaq(String(req.params.id));
  store.state.faqs = store.state.faqs.filter((f) => f.id !== req.params.id);
  logAdminActivity(req.user!, 'FAQ_DELETED', 'faq', String(req.params.id), 'Removed FAQ');
  persistLocalIfFallback(true);
  res.json({ ok: true });
});

// Developer Profile Management CRUD
app.get('/api/admin/developers', requireAdmin, (_req, res) => {
  res.json({
    developers: store.state.developerProfiles.slice().sort((a, b) => a.sortOrder - b.sortOrder),
  });
});

app.post('/api/admin/developers', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = developerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid developer profile.' });
    return;
  }
  const now = new Date().toISOString();
  const dev = {
    id: newRecordId('dev'),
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
  if (supabaseDbActive) {
    try {
      await pgUpsertDeveloper(dev);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save developer profile.' });
      return;
    }
  }
  store.state.developerProfiles.push(dev);
  logAdminActivity(req.user!, 'DEVELOPER_ADDED', 'developer_profile', dev.id, dev.fullName);
  persistLocalIfFallback(true);
  res.status(201).json({ developer: dev });
});

app.patch('/api/admin/developers/:id', requireAdmin, async (req: AuthRequest, res) => {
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
  if (supabaseDbActive) {
    try {
      await pgUpsertDeveloper(dev);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update developer profile.' });
      return;
    }
  }
  logAdminActivity(req.user!, 'DEVELOPER_UPDATED', 'developer_profile', dev.id, dev.fullName);
  persistLocalIfFallback(true);
  res.json({ developer: dev });
});

app.delete('/api/admin/developers/:id', requireAdmin, async (req: AuthRequest, res) => {
  if (supabaseDbActive) await pgDeleteDeveloper(String(req.params.id));
  store.state.developerProfiles = store.state.developerProfiles.filter((d) => d.id !== req.params.id);
  logAdminActivity(req.user!, 'DEVELOPER_DELETED', 'developer_profile', String(req.params.id), 'Removed developer profile');
  persistLocalIfFallback(true);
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
    void getAuthenticatedUserFromToken(cookieToken).then((resolved) => {
      if (resolved) {
        attachUser(resolved.user.id);
      }
    });
  }

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as { type?: string; token?: string };
      if (msg.type === 'auth' && typeof msg.token === 'string') {
        void getAuthenticatedUserFromToken(msg.token).then((resolved) => {
          if (!resolved) {
            ws.send(JSON.stringify({ event: 'auth:error', payload: { error: 'Unauthorized' } }));
            ws.close();
            return;
          }
          attachUser(resolved.user.id);
        });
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

// Keep mobile WebSocket connections alive so incoming chats & seen ticks never stall
const wsHeartbeat = setInterval(() => {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.ping();
      } catch {
        // Ignore terminated sockets
      }
    }
  }
}, 25_000);
wss.on('close', () => clearInterval(wsHeartbeat));

async function startServer(): Promise<void> {
  if (isSupabaseServerConfigured()) {
    const activated = await tryActivateSupabaseDb();
    if (!activated) {
      console.error(
        '[DB] Supabase credentials are configured, but PostgreSQL tables are missing or missing GRANT permissions (42501). ' +
          'Run supabase/GRANT_FIX.sql (or updated supabase/RUN_THIS_ONCE.sql) in your Supabase SQL Editor.',
      );
    }
  } else if (isProduction) {
    console.error('[DB] CRITICAL: Supabase env vars are missing in production. Temporary JSON-file persistence is DISABLED.');
  } else {
    console.warn('[DB] Running in local development mode (Supabase env vars not set).');
  }

  // Ensure service worker never gets aggressively cached and manifest serves with standard MIME type
  app.use((req, res, next) => {
    if (req.path === '/sw.js') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    } else if (req.path === '/manifest.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
    }
    next();
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const studioAssetsDir = path.resolve(process.cwd(), 'src/assets/images');
    app.use('/src/assets/images', express.static(studioAssetsDir, { maxAge: '30d' }));
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const modeLabel = supabaseDbActive
    ? 'supabase_postgres'
    : isProduction
      ? 'supabase_unavailable'
      : 'local_json_ephemeral';
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RESellit server running on http://0.0.0.0:${PORT} [dbMode=${modeLabel}]`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RESellit server:', err);
  process.exit(1);
});
