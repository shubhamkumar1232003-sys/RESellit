import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useCampus } from '../lib/campus';
import { useRouter } from '../lib/router';
import { useSiteConfig } from '../lib/siteConfig';
import { CampusSelector } from './CampusSelector';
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
      <header className="sticky top-0 z-40 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-[0_1px_12px_-8px_rgba(15,23,42,0.12)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-5">
          {/* Left: Original RESellit Brand + Campus Selector */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => go('/')}
              className="flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer menu-pop-3d"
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

            {/* Desktop Searchable In-Site Campus Selector */}
            <div className="hidden sm:flex items-center pl-3 border-l border-slate-200 dark:border-slate-700 min-w-0">
              <CampusSelector
                selectedCampus={selectedCampus}
                campuses={campuses}
                onChange={handleCampusChange}
              />
            </div>
          </div>

          {/* Center Nav (Desktop only — concise single-line links) */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => go('/')}
              aria-current={path === '/' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer menu-pop-3d ${
                path === '/' ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => go('/explore')}
              aria-current={path.startsWith('/explore') ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer menu-pop-3d ${
                path.startsWith('/explore') ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold' : ''
              }`}
            >
              Explore
            </button>
            <button
              type="button"
              onClick={() => go('/#categories')}
              className="whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer menu-pop-3d"
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => go('/about')}
              aria-current={path === '/about' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer menu-pop-3d ${
                path === '/about' ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold' : ''
              }`}
            >
              About
            </button>
          </nav>

          {/* Right Action Icons (Functional — every icon navigates or toggles real state) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Mobile Searchable In-Site Campus Selector */}
            <div className="sm:hidden flex items-center">
              <CampusSelector
                selectedCampus={selectedCampus}
                campuses={campuses}
                onChange={handleCampusChange}
                compact
              />
            </div>

            {/* Wishlist Icon */}
            <button
              type="button"
              onClick={() => go(user ? '/wishlist' : '/auth?next=/wishlist')}
              aria-label="Wishlist"
              title="Wishlist"
              className={`hidden sm:flex p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer nav-rise-3d ${
                path.startsWith('/wishlist')
                  ? 'text-white bg-[#0B3B8C] dark:bg-teal-500 dark:text-slate-950 shadow-md -translate-y-0.5 active-pop-up'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Heart className="w-5 h-5" />
            </button>

            {/* Notifications Icon */}
            <button
              type="button"
              onClick={() => go(user ? '/notifications' : '/auth?next=/notifications')}
              aria-label={`Notifications (${unreadNotifications} unread)`}
              title="Notifications"
              className={`relative p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center nav-rise-3d ${
                path.startsWith('/notifications')
                  ? 'text-white bg-[#0B3B8C] dark:bg-teal-500 dark:text-slate-950 shadow-md -translate-y-0.5 active-pop-up'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Bell className="w-[19px] h-[19px]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>

            {/* Settings Icon — directly in top header bar with raised pop animation */}
            <button
              type="button"
              onClick={() => go(user ? '/settings' : '/auth?next=/settings')}
              aria-label="Settings"
              title="Settings"
              className={`p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center nav-rise-3d ${
                path.startsWith('/settings')
                  ? 'text-white bg-[#0B3B8C] dark:bg-teal-500 dark:text-slate-950 shadow-md -translate-y-0.5 active-pop-up'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Settings className="w-[19px] h-[19px]" />
            </button>

            {/* Messages (Desktop) */}
            {user && (
              <button
                type="button"
                onClick={() => go('/chats')}
                aria-label={`Messages (${unreadMessages} unread)`}
                title="Chats"
                className={`hidden lg:flex relative p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer nav-rise-3d ${
                  path.startsWith('/chats')
                    ? 'text-white bg-[#0B3B8C] dark:bg-teal-500 dark:text-slate-950 shadow-md -translate-y-0.5 active-pop-up'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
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
              className="hidden sm:flex p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer nav-rise-3d"
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            {/* Account Button (Desktop) */}
            <button
              type="button"
              onClick={() => go(user ? '/account' : '/auth?next=/account')}
              className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer nav-rise-3d ${
                path.startsWith('/account')
                  ? 'text-[#0B3B8C] dark:text-teal-300 bg-slate-100 dark:bg-slate-800 font-semibold -translate-y-0.5 active-pop-up'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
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
              className={`hidden lg:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white dark:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer nav-rise-3d ${
                path.startsWith('/sell')
                  ? 'bg-[#0D9488] shadow-md -translate-y-0.5 active-pop-up'
                  : 'bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400'
              }`}
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Post Ad</span>
            </button>

            {/* Mobile Menu Trigger (secondary links, theme, PWA install, logout) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="lg:hidden p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer nav-rise-3d"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer with smooth rise-up animations on every menu item */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10, scaleY: 0.96 }}
              animate={{ opacity: 1, y: 0, scaleY: 1 }}
              exit={{ opacity: 0, y: -8, scaleY: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              style={{ transformOrigin: 'top center' }}
              className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1.5 shadow-xl"
            >
              {[
                { label: 'Explore Marketplace', to: '/explore' },
                { label: 'Categories', to: '/#categories' },
                { label: 'Wishlist', to: user ? '/wishlist' : '/auth?next=/wishlist' },
                { label: 'Settings', to: user ? '/settings' : '/auth?next=/settings' },
                { label: 'About Us', to: '/about' },
                { label: 'Help Center', to: '/help' },
                { label: 'Contact', to: '/contact' },
              ].map((item) => {
                const active =
                  item.to === '/#categories'
                    ? false
                    : path === item.to || (item.to.startsWith('/') && path.startsWith(item.to.split('?')[0]));
                return (
                  <motion.button
                    key={item.label}
                    type="button"
                    whileTap={{ y: -5, scale: 1.04 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                    onClick={() => go(item.to)}
                    className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer drawer-rise-3d ${
                      active
                        ? 'bg-[#0B3B8C]/10 dark:bg-teal-500/15 text-[#0B3B8C] dark:text-teal-200 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </motion.button>
                );
              })}

              <motion.button
                type="button"
                whileTap={{ y: -5, scale: 1.04 }}
                transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                onClick={toggleThemeMode}
                className="flex w-full items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer drawer-rise-3d"
              >
                <span>Appearance</span>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  {isDark ? 'Dark' : 'Light'}
                </span>
              </motion.button>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                {user?.role === 'admin' && (
                  <motion.button
                    type="button"
                    whileTap={{ y: -5, scale: 1.04 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                    onClick={() => go('/admin')}
                    className="flex w-full items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#0B3B8C] dark:text-teal-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer drawer-rise-3d"
                  >
                    <ShieldCheck className="w-4 h-4" /> Admin Console
                  </motion.button>
                )}
                {user ? (
                  <>
                    <motion.button
                      type="button"
                      whileTap={{ y: -5, scale: 1.04 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                      onClick={() => go('/dashboard')}
                      className="flex w-full items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer drawer-rise-3d"
                    >
                      <LayoutDashboard className="w-4 h-4" /> Dashboard
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ y: -5, scale: 1.04 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                      onClick={async () => {
                        await logout();
                        go('/');
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer drawer-rise-3d"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </motion.button>
                  </>
                ) : (
                  <motion.button
                    type="button"
                    whileTap={{ y: -5, scale: 1.04 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                    onClick={() => go('/auth')}
                    className="block w-full text-center px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#0B3B8C] text-white cursor-pointer drawer-rise-3d"
                  >
                    Sign In / Sign Up
                  </motion.button>
                )}
                <PWAInstallButton variant="menu" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {settings.maintenanceMode && user?.role === 'admin' && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2 text-center text-xs text-amber-900 dark:text-amber-200">
          Maintenance mode is enabled — only administrators can browse public pages right now.
        </div>
      )}

      <main className="relative flex-1 pb-6 lg:pb-0">
        <div
          aria-hidden="true"
          className="ambient-page-wash pointer-events-none absolute inset-x-0 top-0 h-[440px]"
        />
        <div className="relative z-10">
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
        </div>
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
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer footer-rise-3d"
                    >
                      {lnk.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => go('/admin')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer footer-rise-3d"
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
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer footer-rise-3d"
                  >
                    About
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/contact')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer footer-rise-3d"
                  >
                    Contact
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/help')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer footer-rise-3d"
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
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer footer-rise-3d"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/terms')}
                    className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer footer-rise-3d"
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
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300 footer-rise-3d"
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
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300 footer-rise-3d"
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
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300 footer-rise-3d"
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
                      className="hover:text-[#0B3B8C] dark:hover:text-teal-300 footer-rise-3d"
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
              className="rounded-2xl bg-white dark:bg-[#0F172A] glass-layered-floating p-3.5 flex items-start gap-3"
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
