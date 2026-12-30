import { useEffect, useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useCampus } from '../lib/campus';
import { useRouter } from '../lib/router';
import { useSiteConfig } from '../lib/siteConfig';
import { MobileBottomNav } from './MobileBottomNav';
import { PWAChrome } from './PWAChrome';
import { PWAInstallButton } from './PWAInstallButton';
import { PushPermissionPrompt } from './PushPermissionPrompt';

export function Layout({ children }: { children: ReactNode }) {
  const { user, unreadNotifications, unreadMessages, toasts, dismissToast, logout } = useAuth();
  const { path, navigate } = useRouter();
  const { config, isDark, toggleThemeMode } = useSiteConfig();
  const { selectedCampus, campuses, setSelectedCampus } = useCampus();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const settings = config.settings;
  const totalUnread = unreadNotifications + unreadMessages;
  const isMaintenanceBlocked =
    settings.maintenanceMode && user?.role !== 'admin' && path !== '/admin' && path !== '/auth';

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [path]);

  const go = (to: string) => {
    setMobileMenuOpen(false);
    navigate(to);
  };

  const handleCampusChange = (campus: string) => {
    setSelectedCampus(campus);
    if (path.startsWith('/explore')) {
      const p = new URLSearchParams(window.location.search);
      if (campus === 'all') p.delete('college');
      else p.set('college', campus);
      p.delete('page');
      const qs = p.toString();
      navigate(qs ? `/explore?${qs}` : '/explore', { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] dark:bg-[#0B1220] text-slate-900 dark:text-slate-100">
      {/* Clean Modern Marketplace Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-5">
          {/* Left: Original RESellit Brand + Campus Selector */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => go('/')}
              className="flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer"
              aria-label={`${settings.siteName} home`}
            >
              <img
                src={settings.logoUrl || '/icons/icon-96.png?v=2'}
                alt={settings.siteName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover shrink-0"
              />
              <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0B3B8C] dark:text-white">
                {settings.siteName}
              </span>
            </button>

            {/* Campus / Location Selector */}
            <div className="hidden sm:flex items-center gap-1.5 pl-3 border-l border-slate-200 dark:border-slate-700 min-w-0 max-w-[200px]">
              <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <div className="relative min-w-0 flex-1">
                <select
                  aria-label="Filter by campus location"
                  value={selectedCampus}
                  onChange={(e) => handleCampusChange(e.target.value)}
                  className="w-full appearance-none bg-transparent pr-5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 truncate cursor-pointer focus:outline-none"
                >
                  <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                    All Campuses
                  </option>
                  {campuses.map((c) => (
                    <option
                      key={c.name}
                      value={c.name}
                      className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    >
                      {c.name} ({c.count})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute right-0 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          {/* Center Nav (Desktop only — concise single-line links) */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => go('/')}
              aria-current={path === '/' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer ${
                path === '/' ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => go('/explore')}
              aria-current={path.startsWith('/explore') ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer ${
                path.startsWith('/explore') ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold' : ''
              }`}
            >
              Explore
            </button>
            <button
              type="button"
              onClick={() => go('/#categories')}
              className="whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => go('/about')}
              aria-current={path === '/about' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer ${
                path === '/about' ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold' : ''
              }`}
            >
              About
            </button>
          </nav>

          {/* Right Action Icons (Functional — every icon navigates or toggles real state) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Compact Mobile Campus Selector */}
            <div className="sm:hidden relative flex items-center max-w-[96px]">
              <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mr-0.5" aria-hidden="true" />
              <select
                aria-label="Filter by campus"
                value={selectedCampus}
                onChange={(e) => handleCampusChange(e.target.value)}
                className="w-full appearance-none bg-transparent pr-3.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate cursor-pointer focus:outline-none"
              >
                <option value="all" className="bg-white dark:bg-slate-900">
                  All Campus
                </option>
                {campuses.map((c) => (
                  <option key={c.name} value={c.name} className="bg-white dark:bg-slate-900">
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-slate-500 pointer-events-none absolute right-0 top-1/2 -translate-y-1/2" />
            </div>

            {/* Wishlist Icon */}
            <button
              type="button"
              onClick={() => go(user ? '/dashboard?tab=wishlist' : '/auth?next=/dashboard?tab=wishlist')}
              aria-label="Wishlist"
              title="Wishlist"
              className="hidden sm:flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Heart className="w-5 h-5" />
            </button>

            {/* Notifications Icon */}
            <button
              type="button"
              onClick={() => go(user ? '/dashboard?tab=notifications' : '/auth?next=/dashboard?tab=notifications')}
              aria-label={`Notifications (${unreadNotifications} unread)`}
              title="Notifications"
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>

            {/* Messages (Desktop) */}
            {user && (
              <button
                type="button"
                onClick={() => go('/dashboard?tab=messages')}
                aria-label={`Messages (${unreadMessages} unread)`}
                title="Chats"
                className="hidden lg:flex relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <MessageSquare className="w-5 h-5" />
                {unreadMessages > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-teal-600 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadMessages > 99 ? '99+' : unreadMessages}
                  </span>
                )}
              </button>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleThemeMode}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className="hidden sm:flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            {/* Account Button (Desktop) */}
            <button
              type="button"
              onClick={() => go(user ? '/dashboard' : '/auth')}
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="w-4 h-4" />
              )}
              <span>{user ? 'Account' : 'Sign In'}</span>
              {totalUnread > 0 && (
                <span className="font-mono text-xs text-teal-700 dark:text-teal-300 tabular-nums">
                  ({totalUnread})
                </span>
              )}
            </button>

            {/* Primary CTA: Post Ad (Desktop) */}
            <button
              type="button"
              onClick={() => go('/sell')}
              className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Post Ad</span>
            </button>

            {/* Mobile Menu Trigger (secondary links, theme, PWA install, logout) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="lg:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1.5 shadow-lg">
            {[
              { label: 'Explore Marketplace', to: '/explore' },
              { label: 'Categories', to: '/#categories' },
              { label: 'Wishlist', to: user ? '/dashboard?tab=wishlist' : '/auth?next=/dashboard?tab=wishlist' },
              { label: 'About Us', to: '/about' },
              { label: 'Help Center', to: '/help' },
              { label: 'Contact', to: '/contact' },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => go(item.to)}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={toggleThemeMode}
              className="flex w-full items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <span>Appearance</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {isDark ? 'Dark' : 'Light'}
              </span>
            </button>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => go('/admin')}
                  className="flex w-full items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0B3B8C] dark:text-teal-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" /> Admin Console
                </button>
              )}
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => go('/dashboard')}
                    className="flex w-full items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <LayoutDashboard className="w-4 h-4" /> Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      go('/');
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => go('/auth')}
                  className="block w-full text-center px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#0B3B8C] text-white cursor-pointer"
                >
                  Sign In / Sign Up
                </button>
              )}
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

      <main className="flex-1 pb-6 lg:pb-0">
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
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#0B3B8C] text-white cursor-pointer"
            >
              Admin Sign In
            </button>
          </div>
        ) : (
          children
        )}
      </main>

      {/* Clean Marketplace Footer (with extra bottom clearance on mobile for bottom nav) */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-6 pb-20 lg:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <img
                  src={settings.logoUrl || '/icons/icon-96.png?v=2'}
                  alt={settings.siteName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-lg object-cover"
                />
                <p className="font-display text-lg font-bold text-[#0B3B8C] dark:text-white">
                  {settings.siteName}
                </p>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {settings.footerDescription}
              </p>
              {settings.contactEmail && (
                <p className="text-xs text-slate-500">{settings.contactEmail}</p>
              )}
              <PWAInstallButton variant="header" className="mt-2" />
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Marketplace</p>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                {(settings.importantLinks || []).map((lnk) => (
                  <li key={lnk.label + lnk.url}>
                    <button
                      type="button"
                      onClick={() => go(lnk.url)}
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
                    >
                      {lnk.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => go('/admin')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
                  >
                    Admin Console
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Company &amp; Support</p>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => go('/about')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
                  >
                    About
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/contact')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
                  >
                    Contact
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/help')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
                  >
                    Help Center
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Policies &amp; Social</p>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => go('/privacy')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/terms')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
                  >
                    Terms of Service
                  </button>
                </li>
                {settings.socialGithub && (
                  <li>
                    <a
                      href={settings.socialGithub}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300"
                    >
                      GitHub
                    </a>
                  </li>
                )}
                {settings.socialLinkedin && (
                  <li>
                    <a
                      href={settings.socialLinkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300"
                    >
                      LinkedIn
                    </a>
                  </li>
                )}
                {settings.socialInstagram && (
                  <li>
                    <a
                      href={settings.socialInstagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300"
                    >
                      Instagram
                    </a>
                  </li>
                )}
                {settings.socialTwitter && (
                  <li>
                    <a
                      href={settings.socialTwitter}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300"
                    >
                      X / Twitter
                    </a>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} {settings.footerCopyright}</p>
            <p>{settings.tagline}</p>
          </div>
        </div>
      </footer>

      {/* In-App Real-Time Toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-18 lg:bottom-5 right-4 z-50 flex flex-col gap-2.5 w-[calc(100%-2rem)] max-w-sm"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3.5 flex items-start gap-3"
            >
              <button
                type="button"
                onClick={() => {
                  dismissToast(toast.id);
                  if (toast.linkPath) go(toast.linkPath);
                }}
                className="flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer"
              >
                {toast.avatarUrl ? (
                  <img
                    src={toast.avatarUrl}
                    alt={toast.title}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
                    {toast.kind === 'message' ? (
                      <MessageSquare className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    ) : (
                      <Bell className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {toast.title}
                  </p>
                  {toast.subtitle && (
                    <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300 truncate">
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
      <MobileBottomNav />
    </div>
  );
}
