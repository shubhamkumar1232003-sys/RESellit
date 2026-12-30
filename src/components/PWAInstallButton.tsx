import { Download, MoreVertical, PlusSquare, Share, Smartphone, Monitor, X } from 'lucide-react';
import { usePWA } from '../lib/pwa';

interface PWAInstallButtonProps {
  variant?: 'header' | 'menu' | 'card';
  className?: string;
}

export function PWAInstallButton({ variant = 'header', className = '' }: PWAInstallButtonProps) {
  const {
    isInstalled,
    canPromptInstall,
    promptInstall,
  } = usePWA();

  // Hide install CTA completely when already installed / running in standalone mode
  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 p-4 flex items-center gap-3">
          <img
            src="/icons/icon-72.png?v=2"
            alt="RESellit"
            className="w-10 h-10 rounded-xl shrink-0"
          />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              RESellit App Installed
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              You’re running RESellit in standalone app mode.
            </p>
          </div>
        </div>
      );
    }
    return null;
  }

  if (variant === 'menu') {
    return (
      <button
        type="button"
        onClick={() => void promptInstall()}
        className={`flex w-full items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-[#0B3B8C] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors cursor-pointer ${className}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install RESellit App</span>
      </button>
    );
  }

  if (variant === 'card') {
    return (
      <div className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <img
            src="/icons/icon-72.png?v=2"
            alt="RESellit"
            className="w-11 h-11 rounded-xl shrink-0 border border-slate-300/60 dark:border-slate-700/60"
          />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Install RESellit App
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
              {canPromptInstall
                ? 'Add RESellit to your home screen or desktop for instant app-style access.'
                : 'Install RESellit directly from your browser on Android, iPhone, iPad, Windows, or macOS.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void promptInstall()}
          className="px-4 py-2 rounded-xl bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install RESellit App</span>
        </button>
      </div>
    );
  }

  // Header compact button
  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      title="Install RESellit App"
      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-[#0B3B8C] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${className}`}
    >
      <Download className="w-3.5 h-3.5" />
      <span>Install App</span>
    </button>
  );
}

export function PWAInstallGuideModal() {
  const { installGuideOpen, closeInstallGuide, isIOS, isAndroid, isMacSafari, isInstalled } =
    usePWA();

  if (!installGuideOpen || isInstalled) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={closeInstallGuide}
    >
      <div
        className="w-full max-w-md rounded-2xl glass-surface-elevated border border-slate-300/60 dark:border-slate-700/80 p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-96.png?v=2"
              alt="RESellit"
              className="w-12 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-700/60 shrink-0"
            />
            <div>
              <h2
                id="pwa-install-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                Install RESellit App
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Quick full-screen access from your home screen or desktop.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close install guide"
            onClick={closeInstallGuide}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <div className="space-y-3 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" /> iPhone / iPad (Safari)
            </p>
            <ol className="space-y-2.5 text-xs leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  1
                </span>
                <span>
                  Open <strong>RESellit</strong> in <strong>Safari</strong>, then tap the{' '}
                  <strong className="inline-flex items-center gap-1">
                    Share <Share className="w-3 h-3" />
                  </strong>{' '}
                  button at the bottom or top bar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  2
                </span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="inline-flex items-center gap-1">
                    Add to Home Screen <PlusSquare className="w-3 h-3" />
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  3
                </span>
                <span>
                  Tap <strong>Add</strong> in the top-right corner to launch RESellit like a native
                  app.
                </span>
              </li>
            </ol>
          </div>
        ) : isAndroid ? (
          <div className="space-y-3 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" /> Android Browser Steps
            </p>
            <ol className="space-y-2.5 text-xs leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  1
                </span>
                <span>
                  Tap the browser menu{' '}
                  <strong className="inline-flex items-center gap-0.5">
                    (<MoreVertical className="w-3 h-3" />)
                  </strong>{' '}
                  in Chrome, Edge, or Brave.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  2
                </span>
                <span>
                  Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  3
                </span>
                <span>Confirm to add RESellit to your app drawer and home screen.</span>
              </li>
            </ol>
          </div>
        ) : isMacSafari ? (
          <div className="space-y-3 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" /> macOS Safari
            </p>
            <ol className="space-y-2.5 text-xs leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  1
                </span>
                <span>
                  Click <strong>File</strong> in the top menu bar (or the <strong>Share</strong> icon
                  in Safari).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-[#0B3B8C] dark:text-teal-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  2
                </span>
                <span>
                  Choose <strong>Add to Dock...</strong> and click <strong>Add</strong>.
                </span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" /> Desktop / Browser Instructions
            </p>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li>
                <strong>Chrome / Edge / Brave (Windows &amp; macOS):</strong> Click the{' '}
                <strong>Install RESellit</strong> icon on the right side of the address bar, or open
                the browser menu → <strong>Save and share / Apps → Install RESellit</strong>.
              </li>
              <li>
                <strong>Safari (iPhone / iPad):</strong> Tap <strong>Share → Add to Home Screen</strong>.
              </li>
              <li>
                <strong>Safari (macOS):</strong> Click <strong>File → Add to Dock</strong>.
              </li>
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={closeInstallGuide}
          className="w-full py-2.5 rounded-xl bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold cursor-pointer"
        >
          Got It
        </button>
      </div>
    </div>
  );
}
