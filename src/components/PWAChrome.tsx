import { RefreshCw, WifiOff, X } from 'lucide-react';
import { usePWA } from '../lib/pwa';
import { PWAInstallGuideModal } from './PWAInstallButton';

export function PWAChrome() {
  const { isOnline, updateAvailable, applyUpdate, dismissUpdate } = usePWA();

  return (
    <>
      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-18 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-slate-900/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-2xl backdrop-blur-md"
        >
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>You’re offline — private data isn’t cached.</span>
        </div>
      )}

      {/* New Version Deployed Update Prompt */}
      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-teal-400/60 bg-slate-900/95 backdrop-blur-md shadow-2xl px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <RefreshCw className="w-4 h-4 text-teal-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                New RESellit update ready
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                Tap Update to load the latest version safely.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={applyUpdate}
              className="px-3 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Update
            </button>
            <button
              type="button"
              aria-label="Dismiss update notification"
              onClick={dismissUpdate}
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <PWAInstallGuideModal />
    </>
  );
}
