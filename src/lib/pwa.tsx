import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest } from './api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallMode = 'installed' | 'prompt' | 'ios' | 'manual';

interface PWAContextValue {
  isInstalled: boolean;
  isOnline: boolean;
  installMode: InstallMode;
  canPromptInstall: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isMacSafari: boolean;
  installGuideOpen: boolean;
  openInstallGuide: () => void;
  closeInstallGuide: () => void;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'guide'>;
  updateAvailable: boolean;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  swRegistered: boolean;
  // Real Web Push
  pushSupported: boolean;
  pushConfigured: boolean;
  pushConfigReason: string | null;
  pushSubscribed: boolean;
  pushBusy: boolean;
  pushError: string | null;
  pushStatusMessage: string | null;
  refreshPushState: () => Promise<void>;
  subscribeToPush: () => Promise<boolean>;
  unsubscribeFromPush: () => Promise<boolean>;
  sendTestPush: () => Promise<boolean>;
  isHttpsReady: boolean;
}

const PWAContext = createContext<PWAContextValue | null>(null);

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mqStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const mqMinimal = window.matchMedia?.('(display-mode: minimal-ui)').matches;
  const navStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(mqStandalone || mqMinimal || navStandalone);
}

function detectPlatform() {
  if (typeof window === 'undefined') {
    return { isIOS: false, isAndroid: false, isMacSafari: false };
  }
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPadOS =
    /macintosh/.test(ua) &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;
  const isAndroid = /android/.test(ua);
  const isSafari = /safari/.test(ua) && !/chrome|crios|fxios|edg|opr|opera/.test(ua);
  const isMacSafari = !isIOS && /macintosh/.test(ua) && isSafari;
  return { isIOS, isAndroid, isMacSafari };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PWAProvider({ children }: { children: ReactNode }) {
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [swRegistered, setSwRegistered] = useState(false);

  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushConfigReason, setPushConfigReason] = useState<string | null>(null);
  const [pushPublicKey, setPushPublicKey] = useState<string | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [pushStatusMessage, setPushStatusMessage] = useState<string | null>(null);

  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const refreshingRef = useRef(false);

  const { isIOS, isAndroid, isMacSafari } = detectPlatform();
  const isHttpsReady =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const pushSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    isHttpsReady;

  // Online / offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Install prompt & standalone display-mode detection
  useEffect(() => {
    setIsInstalled(detectStandalone());

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayChange = () => {
      setIsInstalled(detectStandalone());
    };
    mq?.addEventListener?.('change', handleDisplayChange);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallGuideOpen(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mq?.removeEventListener?.('change', handleDisplayChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Register Service Worker & detect deployments cleanly
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !isHttpsReady) {
      return;
    }

    let updateCheckTimer: number | undefined;

    const handleControllerChange = () => {
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    const watchWorker = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = worker;
          setUpdateAvailable(true);
        }
      });
    };

    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        swRegRef.current = registration;
        setSwRegistered(true);

        if (registration.waiting && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = registration.waiting;
          setUpdateAvailable(true);
        }

        registration.addEventListener('updatefound', () => {
          watchWorker(registration.installing);
        });

        // Periodically check for deployed updates every 30 minutes
        updateCheckTimer = window.setInterval(() => {
          void registration.update().catch(() => {});
        }, 30 * 60 * 1000);
      })
      .catch(() => {
        // Ignore registration failures in restricted browser sandboxes
      });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      if (updateCheckTimer !== undefined) {
        window.clearInterval(updateCheckTimer);
      }
    };
  }, [isHttpsReady]);

  const applyUpdate = useCallback(() => {
    const waiting = waitingWorkerRef.current || swRegRef.current?.waiting;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  const refreshPushState = useCallback(async () => {
    try {
      const cfg = await apiRequest<{
        configured: boolean;
        publicKey: string | null;
        reason?: string;
      }>('/api/push/config');
      setPushConfigured(Boolean(cfg.configured && cfg.publicKey));
      setPushConfigReason(cfg.configured ? null : cfg.reason || 'missing_keys');
      setPushPublicKey(cfg.publicKey || null);
    } catch {
      setPushConfigured(false);
      setPushConfigReason('missing_keys');
      setPushPublicKey(null);
    }

    if (!pushSupported) {
      setPushSubscribed(false);
      return;
    }

    try {
      const reg = swRegRef.current || (await navigator.serviceWorker.ready);
      swRegRef.current = reg;
      const existing = await reg.pushManager.getSubscription();
      setPushSubscribed(Boolean(existing));
    } catch {
      setPushSubscribed(false);
    }
  }, [pushSupported]);

  useEffect(() => {
    void refreshPushState();
  }, [refreshPushState]);

  const subscribeToPush = useCallback(async (): Promise<boolean> => {
    setPushError(null);
    setPushStatusMessage(null);

    if (!pushSupported) {
      setPushError('Push notifications are not supported in this browser.');
      return false;
    }
    if (!pushConfigured || !pushPublicKey) {
      setPushError('Push keys are not configured on the server yet.');
      return false;
    }

    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushError(
          permission === 'denied'
            ? 'Notification permission is blocked in your browser settings.'
            : 'Notification permission was dismissed.',
        );
        return false;
      }

      const reg = swRegRef.current || (await navigator.serviceWorker.ready);
      swRegRef.current = reg;

      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pushPublicKey),
        });
      }

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Browser returned an incomplete push subscription.');
      }

      await apiRequest('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
        }),
      });

      setPushSubscribed(true);
      setPushStatusMessage('Push notifications enabled for this device.');
      return true;
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Could not enable push notifications.');
      return false;
    } finally {
      setPushBusy(false);
    }
  }, [pushConfigured, pushPublicKey, pushSupported]);

  const unsubscribeFromPush = useCallback(async (): Promise<boolean> => {
    setPushError(null);
    setPushStatusMessage(null);
    setPushBusy(true);
    try {
      const reg = swRegRef.current || (await navigator.serviceWorker.ready);
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        const endpoint = existing.endpoint;
        await apiRequest('/api/push/unsubscribe', {
          method: 'POST',
          body: JSON.stringify({ endpoint }),
        }).catch(() => {});
        await existing.unsubscribe().catch(() => {});
      }
      setPushSubscribed(false);
      setPushStatusMessage('Push notifications disabled on this device.');
      return true;
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Could not disable push notifications.');
      return false;
    } finally {
      setPushBusy(false);
    }
  }, []);

  const sendTestPush = useCallback(async (): Promise<boolean> => {
    setPushError(null);
    setPushStatusMessage(null);
    setPushBusy(true);
    try {
      await apiRequest('/api/push/test', { method: 'POST' });
      setPushStatusMessage('Test push notification sent. Check your device notification tray.');
      return true;
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Could not send test push notification.');
      return false;
    } finally {
      setPushBusy(false);
    }
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'guide'> => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return 'accepted';
      }
      setDeferredPrompt(null);
      return 'dismissed';
    }
    setInstallGuideOpen(true);
    return 'guide';
  }, [deferredPrompt]);

  const installMode: InstallMode = isInstalled
    ? 'installed'
    : deferredPrompt
      ? 'prompt'
      : isIOS
        ? 'ios'
        : 'manual';

  return (
    <PWAContext.Provider
      value={{
        isInstalled,
        isOnline,
        installMode,
        canPromptInstall: Boolean(deferredPrompt),
        isIOS,
        isAndroid,
        isMacSafari,
        installGuideOpen,
        openInstallGuide: () => setInstallGuideOpen(true),
        closeInstallGuide: () => setInstallGuideOpen(false),
        promptInstall,
        updateAvailable,
        applyUpdate,
        dismissUpdate,
        swRegistered,
        pushSupported,
        pushConfigured,
        pushConfigReason,
        pushSubscribed,
        pushBusy,
        pushError,
        pushStatusMessage,
        refreshPushState,
        subscribeToPush,
        unsubscribeFromPush,
        sendTestPush,
        isHttpsReady,
      }}
    >
      {children}
    </PWAContext.Provider>
  );
}

export function usePWA(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) throw new Error('usePWA must be used inside PWAProvider');
  return ctx;
}
