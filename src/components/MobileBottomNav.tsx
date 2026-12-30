import { createPortal } from 'react-dom';
import { Home, LayoutGrid, MessageSquare, Plus, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';

export function MobileBottomNav() {
  const { user, unreadMessages } = useAuth();
  const { path, search, navigate } = useRouter();
  const params = new URLSearchParams(search);
  const dashTab = params.get('tab') || 'overview';

  const isHome = path === '/';
  const isChats = path.startsWith('/dashboard') && dashTab === 'messages';
  const isSell = path.startsWith('/sell');
  const isMyAds = path.startsWith('/dashboard') && dashTab === 'listings';
  const isAccount =
    path.startsWith('/auth') ||
    (path.startsWith('/dashboard') && dashTab !== 'messages' && dashTab !== 'listings');

  const itemClass = (active: boolean) =>
    `relative w-full min-w-0 h-full flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] leading-none transition-colors cursor-pointer ${
      active
        ? 'text-[#0B3B8C] dark:text-teal-300 font-semibold'
        : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-white'
    }`;

  if (typeof document === 'undefined') return null;

  const navContent = (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed inset-x-0 bottom-0 z-50 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-10px_rgba(15,23,42,0.16)]"
    >
      <div className="grid grid-cols-5 items-center w-full max-w-2xl mx-auto h-14 px-1">
        {/* 1. Home */}
        <button
          type="button"
          aria-current={isHome ? 'page' : undefined}
          onClick={() => navigate('/')}
          className={itemClass(isHome)}
        >
          <Home className="w-[18px] h-[18px] shrink-0" strokeWidth={isHome ? 2.3 : 1.8} />
          <span className="truncate max-w-full mt-0.5">Home</span>
        </button>

        {/* 2. Chats */}
        <button
          type="button"
          aria-current={isChats ? 'page' : undefined}
          aria-label={unreadMessages > 0 ? `Chats (${unreadMessages} unread)` : 'Chats'}
          onClick={() => navigate(user ? '/dashboard?tab=messages' : '/auth?next=/dashboard?tab=messages')}
          className={itemClass(isChats)}
        >
          <span className="relative flex items-center justify-center">
            <MessageSquare className="w-[18px] h-[18px] shrink-0" strokeWidth={isChats ? 2.3 : 1.8} />
            {unreadMessages > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-teal-600 text-white font-mono text-[8px] font-bold flex items-center justify-center tabular-nums">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            )}
          </span>
          <span className="truncate max-w-full mt-0.5">Chats</span>
        </button>

        {/* 3. Compact Central Post Ad Button */}
        <div className="w-full min-w-0 h-full flex flex-col items-center justify-center">
          <button
            type="button"
            aria-label="Post your ad"
            aria-current={isSell ? 'page' : undefined}
            onClick={() => navigate('/sell')}
            className={`-mt-4 w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-md border-[3px] border-white dark:border-slate-900 transition-transform active:scale-95 cursor-pointer ${
              isSell
                ? 'bg-[#0D9488] text-white'
                : 'bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950'
            }`}
          >
            <Plus className="w-5 h-5" strokeWidth={2.5} />
          </button>
          <span
            className={`text-[10px] mt-0.5 leading-none font-semibold whitespace-nowrap ${
              isSell ? 'text-[#0D9488] dark:text-teal-300' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            Post Ad
          </span>
        </div>

        {/* 4. My Ads */}
        <button
          type="button"
          aria-current={isMyAds ? 'page' : undefined}
          onClick={() => navigate(user ? '/dashboard?tab=listings' : '/auth?next=/dashboard?tab=listings')}
          className={itemClass(isMyAds)}
        >
          <LayoutGrid className="w-[18px] h-[18px] shrink-0" strokeWidth={isMyAds ? 2.3 : 1.8} />
          <span className="truncate max-w-full mt-0.5">My Ads</span>
        </button>

        {/* 5. Account */}
        <button
          type="button"
          aria-current={isAccount ? 'page' : undefined}
          onClick={() => navigate(user ? '/dashboard' : '/auth')}
          className={itemClass(isAccount)}
        >
          <User className="w-[18px] h-[18px] shrink-0" strokeWidth={isAccount ? 2.3 : 1.8} />
          <span className="truncate max-w-full mt-0.5">Account</span>
        </button>
      </div>
    </nav>
  );

  return createPortal(navContent, document.body);
}
