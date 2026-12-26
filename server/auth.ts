import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const ACTION_TOKEN_TTL_MS = 1000 * 60 * 30; // 30 minutes

const runtimeHmacFallback = crypto.randomBytes(32).toString('hex');

function getHmacSecret(): string {
  return process.env['SESSION_SECRET'] || runtimeHmacFallback;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashToken(token: string): string {
  return crypto.createHmac('sha256', getHmacSecret()).update(token).digest('hex');
}

export function hashStableToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyEnvPasscode(candidate: string): boolean {
  const configured = (process.env['ADMIN_PASSCODE'] || '').trim();
  const input = (candidate || '').trim();
  if (!configured || !input) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sessionExpiryIso(): string {
  return new Date(Date.now() + SESSION_TTL_MS).toISOString();
}

export function actionTokenExpiryIso(): string {
  return new Date(Date.now() + ACTION_TOKEN_TTL_MS).toISOString();
}

export function otpExpiryIso(): string {
  return new Date(Date.now() + 1000 * 60 * 10).toISOString();
}

export function sanitizeUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('..')) return '';
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}
