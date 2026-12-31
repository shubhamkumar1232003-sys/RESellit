import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSiteConfig } from '../lib/siteConfig';

const SPLASH_SESSION_KEY = 'resellit_splash_seen';

function shouldShowSplash(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
  } catch {
    return false;
  }
}

export function StartupSplash() {
  const { config } = useSiteConfig();
  const [visible, setVisible] = useState<boolean>(() => shouldShowSplash());

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
    const timer = window.setTimeout(() => setVisible(false), 950);
    return () => window.clearTimeout(timer);
  }, [visible]);

  const settings = config.settings;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="startup-splash"
          aria-label="Loading RESellit"
          role="status"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-[#F5F7FA] dark:bg-[#0B1220] pointer-events-none select-none"
        >
          {/* Soft zero-blur radial ambient light */}
          <div
            aria-hidden="true"
            className="ambient-auth-halo absolute inset-0 opacity-90"
          />

          <div className="relative flex flex-col items-center gap-3">
            {/* Compact animated logo mark with subtle expanding ring */}
            <div className="relative w-[54px] h-[54px] flex items-center justify-center">
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0.55, scale: 0.85 }}
                animate={{ opacity: 0, scale: 1.65 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                className="absolute -inset-1.5 rounded-[18px] border border-teal-500/50 dark:border-teal-400/50"
              />
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.68 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24, mass: 0.7 }}
                className="relative w-[54px] h-[54px] rounded-[15px] overflow-hidden shadow-[0_14px_30px_-10px_rgba(11,59,140,0.36)] dark:shadow-[0_16px_34px_-10px_rgba(20,184,166,0.32)] ring-1 ring-white/70 dark:ring-white/15"
              >
                <img
                  src={settings.logoUrl || '/icons/icon-192.png?v=2'}
                  alt={settings.siteName || 'RESellit'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </motion.div>
            </div>

            {/* Compact wordmark & tagline sliding up smoothly */}
            <motion.div
              initial={{ opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="text-center"
            >
              <p className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-[#0B3B8C] dark:text-white leading-tight">
                {settings.siteName || 'RESellit'}
              </p>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {settings.tagline || 'Buy Smart. Sell Easy.'}
              </p>
            </motion.div>

            {/* Sleek sliding progress bar */}
            <div className="w-20 h-[2.5px] rounded-full bg-[#0B3B8C]/15 dark:bg-slate-700/70 overflow-hidden mt-0.5">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '220%' }}
                transition={{ duration: 0.9, ease: [0.4, 0, 0.2, 1] }}
                className="w-1/2 h-full rounded-full bg-gradient-to-r from-[#0B3B8C] to-[#0D9488] dark:from-teal-400 dark:to-sky-400"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
