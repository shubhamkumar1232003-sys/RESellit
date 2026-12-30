import { sendNotification, setVapidDetails } from 'web-push';
import type { PushSubscriptionRecord } from './types.ts';

let configured = false;
let publicKeyCache = '';
let lastConfigError = '';

function cleanEnv(value: string | undefined): string {
  return (value || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function normalizeSubject(raw: string): string {
  const cleaned = cleanEnv(raw);
  if (!cleaned) {
    const emailFrom = cleanEnv(process.env['EMAIL_FROM']);
    const match = emailFrom.match(/<([^>]+)>/);
    const addr = match?.[1] || (emailFrom.includes('@') ? emailFrom : 'shubhamkumar1232003@gmail.com');
    return `mailto:${addr}`;
  }
  if (cleaned.startsWith('mailto:') || cleaned.startsWith('https://')) {
    return cleaned;
  }
  if (cleaned.includes('@')) {
    return `mailto:${cleaned}`;
  }
  return 'mailto:shubhamkumar1232003@gmail.com';
}

function ensureInitialized(): boolean {
  const publicKey = cleanEnv(process.env['VAPID_PUBLIC_KEY']);
  const privateKey = cleanEnv(process.env['VAPID_PRIVATE_KEY']);

  if (!publicKey || !privateKey) {
    configured = false;
    publicKeyCache = '';
    lastConfigError = 'missing_keys';
    return false;
  }

  if (configured && publicKeyCache === publicKey) {
    return true;
  }

  const subject = normalizeSubject(process.env['VAPID_SUBJECT'] || '');

  try {
    setVapidDetails(subject, publicKey, privateKey);
    publicKeyCache = publicKey;
    configured = true;
    lastConfigError = '';
    return true;
  } catch (err) {
    const rawMsg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    let safeReason = 'invalid_keys';
    if (rawMsg.includes('public key') && rawMsg.includes('65') && publicKey.length === 43 && privateKey.length >= 86) {
      safeReason = 'keys_swapped';
    } else if (rawMsg.includes('subject')) {
      safeReason = 'invalid_subject';
    }
    console.warn('[Push] Invalid VAPID configuration; Web Push disabled:', safeReason);
    configured = false;
    publicKeyCache = '';
    lastConfigError = safeReason;
    return false;
  }
}

export function isWebPushConfigured(): boolean {
  return ensureInitialized();
}

export function getVapidPublicKey(): string | null {
  return ensureInitialized() ? publicKeyCache : null;
}

export function getWebPushConfigStatus(): {
  configured: boolean;
  publicKey: string | null;
  reason?: string;
} {
  const ok = ensureInitialized();
  if (ok) {
    return { configured: true, publicKey: publicKeyCache };
  }
  return {
    configured: false,
    publicKey: null,
    reason: lastConfigError || 'missing_keys',
  };
}

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export async function sendWebPushToSubscriptions(
  subscriptions: PushSubscriptionRecord[],
  payload: WebPushPayload,
  onExpiredEndpoint: (endpoint: string) => void,
): Promise<{ sent: number; failed: number }> {
  if (!ensureInitialized() || subscriptions.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const encoded = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          encoded,
          {
            TTL: 86_400,
            urgency: 'high',
          },
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          onExpiredEndpoint(sub.endpoint);
        }
      }
    }),
  );

  return { sent, failed };
}
