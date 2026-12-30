import { useEffect, useState, type ReactNode } from 'react';
import { Menu, X, LogOut, LayoutDashboard, ShieldCheck, Bell, MessageSquare } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import { useSiteConfig } from '../lib/siteConfig';
import { PWAChrome } from './PWAChrome';
import { PWAInstallButton } from './PWAInstallButton';
import { PushPermissionPrompt } from './PushPermissionPrompt';

type HomeSection = 'home' | 'categories' | 'how-it-works';

export function Layout({ children }: { children: ReactNode }) {
  const { user, unreadNotifications, unreadMessages, toasts, dismissToast, logout } = useAuth();
  const { path, hash, navigate } = useRouter();
  const { config } = useSiteConfig();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<HomeSection>('home');

  useEffect(() => {
    if (path !== '/') return;
    if (hash === '#categories') {
      setActiveSection('categories');
    } else if (hash === '#how-it-works') {
      setActiveSection('how-it-works');
    } else {
      setActiveSection('home');
    }
  }, [path, hash]);

  useEffect(() => {
    if (path !== '/') return;
    let rafId = 0;
    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const howEl = document.getElementById('how-it-works');
        const catEl = document.getElementById('categories');
        const probeY = 180;
        if (howEl && howEl.getBoundingClientRect().top <= probeY) {
          setActiveSection('how-it-works');
        } else if (catEl && catEl.getBoundingClientRect().top <= probeY) {
          setActiveSection('categories');
        } else {
          setActiveSection('home');
        }
      });
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [path]);

  const settings = config.settings;
  const go = (to: string) => {
    setMobileOpen(false);
    if (to === '/#categories') setActiveSection('categories');
    else if (to === '/#how-it-works') setActiveSection('how-it-works');
    else if (to === '/') setActiveSection('home');
    navigate(to);
  };

  const isHomeActive = path === '/' && activeSection === 'home';
  const isCategoriesActive = path === '/' && activeSection === 'categories';
  const isHowItWorksActive = path === '/' && activeSection === 'how-it-works';

  const navBtnClass = (active: boolean) =>
    `px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'bg-slate-900/10 dark:bg-white/12 text-slate-900 dark:text-white font-semibold'
        : 'hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
    }`;

  const totalUnread = unreadNotifications + unreadMessages;
  const isMaintenanceBlocked =
    settings.maintenanceMode && user?.role !== 'admin' && path !== '/admin' && path !== '/auth';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#090D16]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => go('/')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white hover:text-[#B8FF2C] transition-colors whitespace-nowrap shrink-0 flex items-center gap-2.5 cursor-pointer"
          >
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.siteName}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-lg object-cover"
              />
            ) : null}
            <span>{settings.siteName}</span>
          </button>

          {/* Zone 2: 5 single-line nav links */}
          <nav className="hidden md:flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => go('/')}
              aria-current={isHomeActive ? 'page' : undefined}
              className={navBtnClass(isHomeActive)}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => go('/explore')}
              aria-current={path.startsWith('/explore') ? 'page' : undefined}
              className={navBtnClass(path.startsWith('/explore'))}
            >
              Explore
            </button>
            <button
              type="button"
              onClick={() => go('/#categories')}
              aria-current={isCategoriesActive ? 'page' : undefined}
              className={navBtnClass(isCategoriesActive)}
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => go('/#how-it-works')}
              aria-current={isHowItWorksActive ? 'page' : undefined}
              className={navBtnClass(isHowItWorksActive)}
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => go('/about')}
              aria-current={path === '/about' ? 'page' : undefined}
              className={navBtnClass(path === '/about')}
            >
              About Us
            </button>
          </nav>

          {/* Zone 3: Account + Sell CTA */}
          <div className="hidden md:flex items-center gap-4 shrink-0">
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => go('/dashboard?tab=messages')}
                  aria-label={`Messages (${unreadMessages} unread)`}
                  title="Messages"
                  className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  {unreadMessages > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B8FF2C] text-[#090D16] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums shadow">
                      {unreadMessages > 99 ? '99+' : unreadMessages}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => go('/dashboard?tab=notifications')}
                  aria-label={`Notifications (${unreadNotifications} unread)`}
                  title="Notifications"
                  className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums shadow">
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => go('/dashboard')}
                  aria-current={path.startsWith('/dashboard') ? 'page' : undefined}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    path.startsWith('/dashboard')
                      ? 'bg-slate-900/10 dark:bg-white/12 text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Dashboard</span>
                  {totalUnread > 0 && (
                    <span className="font-mono text-xs text-accent tabular-nums">({totalUnread})</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => go('/sell')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sell Now
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => go('/auth')}
                  aria-current={path.startsWith('/auth') ? 'page' : undefined}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    path.startsWith('/auth')
                      ? 'bg-slate-900/10 dark:bg-white/12 text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => go('/sell')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sell Now
                </button>
              </div>
            )}
            <PWAInstallButton variant="header" className="hidden lg:inline-flex" />
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] px-4 py-4 space-y-2">
            {[
              { label: 'Home', to: '/', active: isHomeActive },
              { label: 'Explore Products', to: '/explore', active: path.startsWith('/explore') },
              { label: 'Categories', to: '/#categories', active: isCategoriesActive },
              { label: 'How It Works', to: '/#how-it-works', active: isHowItWorksActive },
              { label: 'About Us', to: '/about', active: path === '/about' },
            ].map((item) => (
              <button
                key={item.to}
                type="button"
                aria-current={item.active ? 'page' : undefined}
                onClick={() => go(item.to)}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  item.active
                    ? 'bg-slate-900/10 dark:bg-white/12 text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                {item.label}
              </button>
            ))}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => go('/dashboard')}
                    className="flex w-full items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <span className="flex items-center gap-2">
                      <LayoutDashboard className="w-4 h-4" /> Dashboard
                    </span>
                    {totalUnread > 0 && (
                      <span className="font-mono text-xs text-accent">{totalUnread} new</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => go('/dashboard?tab=messages')}
                    className="flex w-full items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <span className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4" /> Messages
                    </span>
                    {unreadMessages > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#B8FF2C] text-[#090D16] font-mono text-[11px] font-bold tabular-nums">
                        {unreadMessages}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => go('/dashboard?tab=notifications')}
                    className="flex w-full items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <span className="flex items-center gap-2">
                      <Bell className="w-4 h-4" /> Notifications
                    </span>
                    {unreadNotifications > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white font-mono text-[11px] font-bold tabular-nums">
                        {unreadNotifications}
                      </span>
                    )}
                  </button>
                  {user.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => go('/admin')}
                      className="flex w-full items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-accent hover:bg-slate-100 dark:hover:bg-slate-800/70"
                    >
                      <ShieldCheck className="w-4 h-4" /> Admin Console
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      go('/');
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-rose-500 dark:text-rose-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => go('/auth')}
                  className="block w-full text-center px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700"
                >
                  Login / Sign Up
                </button>
              )}
              <button
                type="button"
                onClick={() => go('/sell')}
                className="block w-full text-center px-4 py-2.5 rounded-lg text-sm font-semibold bg-accent"
              >
                Sell Now
              </button>
              <PWAInstallButton variant="menu" />
            </div>
          </div>
        )}
      </header>

      {settings.maintenanceMode && user?.role === 'admin' && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2 text-center text-xs text-amber-900 dark:text-amber-200">
          Maintenance mode is enabled — only administrators can browse public pages right now.
        </div>
      )}

      <main className="flex-1">
        {isMaintenanceBlocked ? (
          <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
              Scheduled Maintenance
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {settings.maintenanceMessage}
            </p>
            <button
              type="button"
              onClick={() => go('/auth')}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-accent cursor-pointer"
            >
              Admin Sign In
            </button>
          </div>
        ) : (
          children
        )}
      </main>

      {/* CMS-Driven Editorial Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-slate-100 dark:bg-[#070B13] mt-14 sm:mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 sm:gap-10">
            <div className="space-y-3 md:col-span-1">
              <p className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {settings.siteName}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {settings.footerDescription}
              </p>
              {settings.contactEmail && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{settings.contactEmail}</p>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Marketplace</p>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                {(settings.importantLinks || []).map((lnk) => (
                  <li key={lnk.label + lnk.url}>
                    <button
                      type="button"
                      onClick={() => go(lnk.url)}
                      className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {lnk.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => go('/admin')}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    Admin Console
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Company & Support</p>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button type="button" onClick={() => go('/about')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                    About
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/contact')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                    Contact
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/help')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                    Help Center
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Policies & Social</p>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button type="button" onClick={() => go('/privacy')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/terms')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                    Terms of Service
                  </button>
                </li>
                {settings.socialGithub && (
                  <li>
                    <a href={settings.socialGithub} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
                      GitHub
                    </a>
                  </li>
                )}
                {settings.socialLinkedin && (
                  <li>
                    <a href={settings.socialLinkedin} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
                      LinkedIn
                    </a>
                  </li>
                )}
                {settings.socialInstagram && (
                  <li>
                    <a href={settings.socialInstagram} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
                      Instagram
                    </a>
                  </li>
                )}
                {settings.socialTwitter && (
                  <li>
                    <a href={settings.socialTwitter} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
                      X / Twitter
                    </a>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-slate-200 dark:border-slate-800/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} {settings.footerCopyright}</p>
          </div>
        </div>
      </footer>

      {/* Global Real-Time In-App Notification Toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2.5 pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto rounded-2xl border border-[#B8FF2C]/50 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md shadow-2xl p-3.5 flex items-start gap-3"
            >
              <button
                type="button"
                onClick={() => {
                  dismissToast(toast.id);
                  if (toast.linkPath) go(toast.linkPath);
                }}
                className="flex-1 min-w-0 flex items-start gap-3 text-left cursor-pointer"
              >
                {toast.avatarUrl ? (
                  <img
                    src={toast.avatarUrl}
                    alt=""
                    className="w-9 h-9 rounded-xl object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-[#B8FF2C]/20 border border-[#B8FF2C]/40 flex items-center justify-center shrink-0">
                    {toast.kind === 'message' ? (
                      <MessageSquare className="w-4 h-4 text-lime-800 dark:text-[#B8FF2C]" />
                    ) : (
                      <Bell className="w-4 h-4 text-lime-800 dark:text-[#B8FF2C]" />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {toast.title}
                  </p>
                  {toast.subtitle && (
                    <p className="text-[11px] font-medium text-lime-700 dark:text-[#B8FF2C] truncate">
                      {toast.subtitle}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
                    {toast.body}
                  </p>
                </div>
              </button>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <PushPermissionPrompt />
      <PWAChrome />
    </div>
  );
}
