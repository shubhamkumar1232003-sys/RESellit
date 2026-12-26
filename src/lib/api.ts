import type { CurrencyCode } from '../types';

// Session bearer token held strictly in JS memory (never persisted to localStorage/sessionStorage)
let sessionToken: string | null = null;
let activeDefaultCurrency: CurrencyCode = 'INR';

export function setApiToken(token: string | null): void {
  sessionToken = token;
}

export function getApiToken(): string | null {
  return sessionToken;
}

export function setDefaultCurrency(currency: CurrencyCode): void {
  activeDefaultCurrency = currency;
}

export function getDefaultCurrency(): CurrencyCode {
  return activeDefaultCurrency;
}

export function getCurrencySymbol(currency: CurrencyCode = activeDefaultCurrency): string {
  if (currency === 'USD') return '$';
  if (currency === 'EUR') return '€';
  return '₹';
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;
  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'RESellit');
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path, { ...options, headers, credentials: 'include' });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    throw new ApiError(
      (data && typeof data.error === 'string' && data.error) || `Request failed (${response.status})`,
      response.status,
      data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined,
    );
  }
  return data as T;
}

/**
 * Single reusable currency formatter across the entire RESellit platform.
 * Default: INR (₹) using Indian digit grouping (`en-IN`).
 */
export function formatCurrency(amount: number, currency?: CurrencyCode): string {
  const code: CurrencyCode = currency || activeDefaultCurrency || 'INR';
  const locale = code === 'INR' ? 'en-IN' : code === 'EUR' ? 'en-IE' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function discountPercent(price: number, originalPrice: number | null): number {
  if (!originalPrice || originalPrice <= price) return 0;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

async function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  quality = 0.82,
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });
    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    // Prefer WebP for smaller free-tier storage/bandwidth, fallback to JPEG
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp;base64,')) return webp;
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadImageFile(
  file: File,
  endpoint: '/api/uploads' | '/api/uploads/signup-avatar' = '/api/uploads',
  maxBytes = 2 * 1024 * 1024,
): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP image.');
  }
  const hardRawLimit = Math.max(maxBytes * 3, 6 * 1024 * 1024);
  if (file.size > hardRawLimit) {
    throw new Error(`Image must be smaller than ${Math.round((hardRawLimit / (1024 * 1024)) * 10) / 10} MB.`);
  }
  let dataUrl: string;
  try {
    const targetDim = endpoint === '/api/uploads/signup-avatar' ? 512 : 1280;
    const compressed = await compressImageToDataUrl(file, targetDim, 0.82);
    dataUrl = compressed;
  } catch {
    if (file.size > maxBytes) {
      throw new Error(`Image must be smaller than ${Math.round((maxBytes / (1024 * 1024)) * 10) / 10} MB.`);
    }
    dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
  }
  const res = await apiRequest<{ url: string }>(endpoint, {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
  return res.url;
}
