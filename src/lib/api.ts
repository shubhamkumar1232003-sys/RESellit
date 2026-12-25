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
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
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

export async function uploadImageFile(
  file: File,
  endpoint: '/api/uploads' | '/api/uploads/signup-avatar' = '/api/uploads',
  maxBytes = 2 * 1024 * 1024,
): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP image.');
  }
  if (file.size > maxBytes) {
    throw new Error(`Image must be smaller than ${Math.round((maxBytes / (1024 * 1024)) * 10) / 10} MB.`);
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
  const res = await apiRequest<{ url: string }>(endpoint, {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
  return res.url;
}
