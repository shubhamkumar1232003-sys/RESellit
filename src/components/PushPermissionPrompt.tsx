import { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { usePWA } from '../lib/pwa';
import { useRouter } from '../lib/router';

const DISMISS_KEY = 'resellit_notif_prompt_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isRecentlyDismissed(): boolean {
  try {
    const raw = Number(localStorage.getItem(DISMISS_KEY) || '0');
    return raw > 0 && Date.now() - raw < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function PushPermissionPrompt() {
  const { user, browserNotifPermission, requestBrowserNotifications } = useAuth();
  const { pushSupported, pushConfigured, pushSubscribed, pushBusy, subscribeToPush } = usePWA();
  const { path } = useRouter();
  const [visible, setVisible] = useState(false);
  const [enabling, setEnabling] = useState(false);

  const shouldOffer =
    Boolean(user) &&
    path !== '/auth' &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    browserNotifPermission === 'default' &&
    !pushSubscribed &&
    !isRecentlyDismissed();

  // Appear smoothly right after opening the site (short delay avoids jarring initial flash)
  useEffect(() => {
    if (!shouldOffer) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!isRecentlyDismissed()) {
        setVisible(true);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [shouldOffer]);

  if (!visible || !shouldOffer) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setVisible(false);
  };

  const handleEnable = async () => {
    setEnabling(true);
    try {
      if (pushSupported && pushConfigured) {
        await subscribeToPush();
      }
      // Sync AuthProvider's Notification.permission state (and cover browsers without PushManager)
      await requestBrowserNotifications();
    } finally {
      setEnabling(false);
      setVisible(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Enable message alerts"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:w-[360px] z-40 rounded-2xl border border-[#B8FF2C]/45 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md shadow-2xl p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#B8FF2C]/20 border border-[#B8FF2C]/45 flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4 text-lime-800 dark:text-[#B8FF2C]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Turn on message alerts?
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              Get instant notifications when buyers or sellers reply — even when RESellit is closed.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Dismiss alert prompt"
          onClick={handleDismiss}
          className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={handleDismiss}
          className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 cursor-pointer"
        >
          Not now
        </button>
        <button
          type="button"
          disabled={enabling || pushBusy}
          onClick={() => void handleEnable()}
          className="px-4 py-2 rounded-lg text-xs font-bold bg-[#B8FF2C] text-[#090D16] hover:bg-[#C8FF59] disabled:opacity-60 cursor-pointer"
        >
          {enabling || pushBusy ? 'Enabling...' : 'Allow Alerts'}
        </button>
      </div>
    </div>
  );
}
