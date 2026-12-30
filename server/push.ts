import { sendNotification, setVapidDetails } from 'web-push';
import type { PushSubscriptionRecord } from './types.ts';

let configured = false;
let initialized = false;
let publicKeyCache = '';

function ensureInitialized(): boolean {
  if (initialized) return configured;
  initialized = true;

  const publicKey = process.env['VAPID_PUBLIC_KEY']?.trim() || '';
  const privateKey = process.env['VAPID_PRIVATE_KEY']?.trim() || '';
  const subject =
    process.env['VAPID_SUBJECT']?.trim() ||
    (process.env['EMAIL_FROM']?.trim().match(/<([^>]+)>/)?.[1]
      ? `mailto:${process.env['EMAIL_FROM']!.trim().match(/<([^>]+)>/)![1]}`
      : 'mailto:shubhamkumar1232003@gmail.com');

  if (!publicKey || !privateKey) {
    configured = false;
    publicKeyCache = '';
    return false;
  }

  try {
    setVapidDetails(subject, publicKey, privateKey);
    publicKeyCache = publicKey;
    configured = true;
    return true;
  } catch (err) {
    console.warn('[Push] Invalid VAPID configuration; Web Push disabled:', err instanceof Error ? err.message : err);
    configured = false;
    publicKeyCache = '';
    return false;
  }
}

export function isWebPushConfigured(): boolean {
  return ensureInitialized();
}

export function getVapidPublicKey(): string | null {
  return ensureInitialized() ? publicKeyCache : null;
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
