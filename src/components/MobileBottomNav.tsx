import { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Home, LayoutGrid, MessageSquare, Plus, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';

type NavKey = 'home' | 'chats' | 'sell' | 'my-ads' | 'account';

const SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 22,
  mass: 0.72,
};

export function MobileBottomNav() {
  const { user, unreadMessages } = useAuth();
  const { path, search, navigate } = useRouter();
  const [tapPulse, setTapPulse] = useState<{ key: NavKey; count: number }>({
    key: 'home',
    count: 0,
  });

  const params = new URLSearchParams(search);
  const dashTab = params.get('tab') || 'overview';

  const isHome = path === '/';
  const isChats =
    path.startsWith('/chats') || (path.startsWith('/dashboard') && dashTab === 'messages');
  const isSell = path.startsWith('/sell');
  const isMyAds =
    path.startsWith('/my-ads') || (path.startsWith('/dashboard') && dashTab === 'listings');
  const isAccount =
    path.startsWith('/account') ||
    path.startsWith('/auth') ||
    (path.startsWith('/dashboard') && dashTab !== 'messages' && dashTab !== 'listings');

  const trigger = (key: NavKey, to: string) => {
    setTapPulse((prev) => ({ key, count: prev.count + 1 }));
    navigate(to);
  };

  if (typeof document === 'undefined') return null;

  const renderTab = ({
    navKey,
    label,
    active,
    to,
    Icon,
    badgeCount = 0,
  }: {
    navKey: NavKey;
    label: string;
    active: boolean;
    to: string;
    Icon: typeof Home;
    badgeCount?: number;
  }) => {
    const isPulsing = tapPulse.key === navKey;
    return (
      <motion.button
        key={navKey}
        type="button"
        aria-current={active ? 'page' : undefined}
        aria-label={badgeCount > 0 ? `${label} (${badgeCount} unread)` : label}
        whileTap={{ y: -8, scale: 1.12 }}
        transition={SPRING}
        onClick={() => trigger(navKey, to)}
        className={`no-3d-lift relative w-full min-w-0 h-full flex flex-col items-center justify-center px-1 text-[10px] leading-none cursor-pointer ${
          active
            ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold'
            : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <motion.span
          key={isPulsing ? `${navKey}-${tapPulse.count}` : `${navKey}-idle`}
          animate={
            active
              ? { y: -11, scale: 1.1 }
              : { y: 0, scale: 1 }
          }
          transition={SPRING}
          className="relative flex items-center justify-center w-9 h-9"
        >
          {active && (
            <motion.span
              layoutId="mobileNavRaisedBubble"
              transition={SPRING}
              className="absolute inset-0 rounded-full bg-[#0B3B8C] dark:bg-teal-500 border-[3px] border-white dark:border-slate-900 shadow-[0_10px_22px_-4px_rgba(11,59,140,0.48)] dark:shadow-[0_10px_22px_-4px_rgba(20,184,166,0.48)]"
            />
          )}
          <Icon
            className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-colors ${
              active ? 'text-white dark:text-slate-950' : ''
            }`}
            strokeWidth={active ? 2.3 : 1.8}
          />
          {badgeCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 z-20 min-w-[15px] h-[15px] px-1 rounded-full bg-teal-600 text-white border border-white dark:border-slate-900 font-mono text-[8px] font-bold flex items-center justify-center tabular-nums">
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          )}
        </motion.span>
        <motion.span
          animate={active ? { y: -3 } : { y: 0 }}
          transition={SPRING}
          className="truncate max-w-full -mt-0.5"
        >
          {label}
        </motion.span>
      </motion.button>
    );
  };

  const navContent = (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed inset-x-0 bottom-0 z-50 w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_-10px_rgba(15,23,42,0.16)]"
    >
      <div className="grid grid-cols-5 items-center w-full max-w-2xl mx-auto h-14 px-1 overflow-visible">
        {/* 1. Home */}
        {renderTab({
          navKey: 'home',
          label: 'Home',
          active: isHome,
          to: '/',
          Icon: Home,
        })}

        {/* 2. Chats — opens dedicated /chats page */}
        {renderTab({
          navKey: 'chats',
          label: 'Chats',
          active: isChats,
          to: user ? '/chats' : '/auth?next=/chats',
          Icon: MessageSquare,
          badgeCount: unreadMessages,
        })}

        {/* 3. Raised Central Post Ad Button */}
        <div className="w-full min-w-0 h-full flex flex-col items-center justify-center overflow-visible">
          <motion.button
            type="button"
            aria-label="Post your ad"
            aria-current={isSell ? 'page' : undefined}
            whileHover={{ y: -5, scale: 1.12 }}
            whileTap={{ y: -12, scale: 1.22 }}
            animate={isSell ? { y: -8, scale: 1.14 } : { y: 0, scale: 1 }}
            transition={SPRING}
            onClick={() => trigger('sell', '/sell')}
            className={`no-3d-lift -mt-4 w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-[3px] border-white dark:border-slate-900 cursor-pointer ${
              isSell
                ? 'bg-[#0D9488] text-white shadow-[0_12px_26px_-4px_rgba(13,148,136,0.58)]'
                : 'bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 shadow-[0_8px_20px_-4px_rgba(11,59,140,0.45)]'
            }`}
          >
            <Plus className="w-5 h-5" strokeWidth={2.5} />
          </motion.button>
          <motion.span
            animate={isSell ? { y: -3 } : { y: 0 }}
            transition={SPRING}
            className={`text-[10px] mt-0.5 leading-none font-semibold whitespace-nowrap ${
              isSell ? 'text-[#0D9488] dark:text-teal-300' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            Post Ad
          </motion.span>
        </div>

        {/* 4. My Ads — opens dedicated /my-ads page */}
        {renderTab({
          navKey: 'my-ads',
          label: 'My Ads',
          active: isMyAds,
          to: user ? '/my-ads' : '/auth?next=/my-ads',
          Icon: LayoutGrid,
        })}

        {/* 5. Account — opens dedicated /account page */}
        {renderTab({
          navKey: 'account',
          label: 'Account',
          active: isAccount,
          to: user ? '/account' : '/auth?next=/account',
          Icon: User,
        })}
      </div>
    </nav>
  );

  return createPortal(navContent, document.body);
}
