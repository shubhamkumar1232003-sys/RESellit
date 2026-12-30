import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  ArrowLeft,
  Ban,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Clock,
  Edit3,
  Eye,
  Flag,
  Heart,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Package,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { apiRequest, formatCurrency, formatRelativeTime, uploadImageFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { usePWA } from '../lib/pwa';
import { useRouter } from '../lib/router';
import type {
  Conversation,
  DashboardOverview,
  Message,
  NotificationItem,
  Product,
  ProductStatus,
} from '../types';

type DashTab =
  | 'overview'
  | 'messages'
  | 'notifications'
  | 'listings'
  | 'sales'
  | 'purchases'
  | 'wishlist'
  | 'profile'
  | 'settings';

const VALID_TABS: DashTab[] = [
  'overview',
  'messages',
  'notifications',
  'listings',
  'sales',
  'purchases',
  'wishlist',
  'profile',
  'settings',
];

function UserAvatar({
  src,
  name,
  size = 'md',
}: {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const cls =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl text-xs'
      : size === 'lg'
        ? 'w-16 h-16 rounded-2xl text-lg'
        : 'w-10 h-10 rounded-xl text-sm';
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${cls} object-cover border border-slate-300/70 dark:border-slate-700 shrink-0`}
      />
    );
  }
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <div
      className={`${cls} bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900 border border-slate-300/70 dark:border-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 shrink-0`}
    >
      {initial}
    </div>
  );
}

interface DashboardPageProps {
  standaloneTab?: DashTab;
}

export function DashboardPage({ standaloneTab }: DashboardPageProps = {}) {
  const {
    user,
    authLoading,
    unreadNotifications,
    unreadMessages,
    lastVerificationCode,
    browserNotifPermission,
    browserNotifEnabled,
    requestBrowserNotifications,
    toggleBrowserNotifications,
    setActiveConversationId,
    setUnreadCounts,
    clearVerificationCode,
    logout,
    refreshProfile,
    subscribeRealtime,
  } = useAuth();
  const {
    pushSupported,
    pushConfigured,
    pushConfigReason,
    pushSubscribed,
    pushBusy,
    pushError,
    pushStatusMessage,
    subscribeToPush,
    unsubscribeFromPush,
  } = usePWA();
  const { search, navigate } = useRouter();
  const params = new URLSearchParams(search);
  const rawTab = params.get('tab') as DashTab | null;
  const initialTab: DashTab =
    standaloneTab || (rawTab && VALID_TABS.includes(rawTab) ? rawTab : 'overview');
  const initialConv = params.get('conv');

  const [tab, setTab] = useState<DashTab>(initialTab);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [myListings, setMyListings] = useState<Product[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConv);
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(initialConv));
  const [convSearch, setConvSearch] = useState('');
  const [convFilter, setConvFilter] = useState<'all' | 'unread'>('all');

  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageDraft, setMessageDraft] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    college: user?.college || '',
    phone: user?.phone || '',
    showPhone: user?.showPhone || false,
    bio: user?.bio || '',
    avatarUrl: user?.avatarUrl || '',
  });
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [verifyCodeInput, setVerifyCodeInput] = useState(lastVerificationCode || '');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pendingMsgIds, setPendingMsgIds] = useState<string[]>([]);
  const [blockingUser, setBlockingUser] = useState(false);
  const [reportingUser, setReportingUser] = useState(false);
  const [reportPanelOpen, setReportPanelOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Suspicious or abusive messaging');
  const [reportedUserIds, setReportedUserIds] = useState<string[]>([]);
  const [chatNotice, setChatNotice] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);
  activeConvIdRef.current = activeConvId;
  const tabRef = useRef<DashTab>(tab);
  tabRef.current = tab;
  const mobileShowChatRef = useRef<boolean>(mobileShowChat);
  mobileShowChatRef.current = mobileShowChat;
  const prevConvIdRef = useRef<string | null>(null);

  // Sync standalone prop or URL query params into tab/conversation selection
  useEffect(() => {
    const p = new URLSearchParams(search);
    if (standaloneTab) {
      setTab(standaloneTab);
    } else {
      const requested = p.get('tab') as DashTab | null;
      if (requested && VALID_TABS.includes(requested)) {
        setTab(requested);
      }
    }
    const conv = p.get('conv');
    if (conv) {
      setActiveConvId(conv);
      setMobileShowChat(true);
    } else if (standaloneTab === 'messages') {
      setMobileShowChat(false);
    }
  }, [search, standaloneTab]);

  // Report currently open chat to AuthContext so active thread suppresses duplicate toasts
  useEffect(() => {
    if (user && tab === 'messages' && activeConvId) {
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      setActiveConversationId(isMobile && !mobileShowChat ? null : activeConvId);
    } else {
      setActiveConversationId(null);
    }
    return () => setActiveConversationId(null);
  }, [user, tab, activeConvId, mobileShowChat, setActiveConversationId]);

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      fullName: user.fullName,
      college: user.college,
      phone: user.phone,
      showPhone: user.showPhone,
      bio: user.bio,
      avatarUrl: user.avatarUrl || '',
    });
  }, [user]);

  useEffect(() => {
    if (lastVerificationCode) setVerifyCodeInput(lastVerificationCode);
  }, [lastVerificationCode]);

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setOverviewLoading(true);
    try {
      const data = await apiRequest<DashboardOverview>('/api/dashboard/overview');
      setOverview(data);
      setUnreadCounts({
        unreadMessages: data.stats.unreadMessages,
        unreadNotifications: data.stats.unreadNotifications,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load dashboard overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, [user, setUnreadCounts]);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    setConversationsLoading(true);
    setConversationsError(null);
    try {
      const r = await apiRequest<{ conversations: Conversation[] }>('/api/conversations');
      setConversations(r.conversations);
      setActiveConvId((prev) => {
        if (prev && r.conversations.some((c) => c.id === prev)) return prev;
        return r.conversations[0]?.id || null;
      });
    } catch (err) {
      setConversationsError(err instanceof Error ? err.message : 'Could not load conversations.');
    } finally {
      setConversationsLoading(false);
    }
  }, [user]);

  // Real-time updates for messages, new/updated conversations, read receipts & notifications
  useEffect(() => {
    if (!user) return;
    return subscribeRealtime({
      onMessage: (msg) => {
        const currentTab = tabRef.current;
        const currentConv = activeConvIdRef.current;

        if (currentTab === 'messages' && msg.conversationId === currentConv) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            // Replace optimistic temp bubble for sender when real WS echo arrives first
            if (msg.senderId === user.id) {
              const tempIdx = prev.findIndex(
                (m) => m.id.startsWith('tmp_') && m.body === msg.body,
              );
              if (tempIdx >= 0) {
                const copy = [...prev];
                copy[tempIdx] = msg;
                return copy;
              }
            }
            return [...prev, msg];
          });
          // Mark incoming message as seen ONLY when receiver is actually viewing this open thread
          const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
          const activelyViewingThread = !document.hidden && (!isMobile || mobileShowChatRef.current);
          if (msg.senderId !== user.id && activelyViewingThread) {
            void apiRequest<{ unreadMessages: number; unreadNotifications: number }>(
              `/api/conversations/${msg.conversationId}/read`,
              { method: 'POST' },
            )
              .then((res) => {
                setUnreadCounts({
                  unreadMessages: res.unreadMessages,
                  unreadNotifications: res.unreadNotifications,
                });
                setConversations((prev) =>
                  prev.map((c) => (c.id === msg.conversationId ? { ...c, unreadCount: 0 } : c)),
                );
              })
              .catch(() => {});
          }
        }

        // Refresh overview counters/previews silently when viewing overview/sales/purchases
        if (currentTab === 'overview' || currentTab === 'sales' || currentTab === 'purchases') {
          void loadOverview();
        }
      },
      onConversationUpdated: (conv) => {
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
        const isViewingConv =
          tabRef.current === 'messages' &&
          activeConvIdRef.current === conv.id &&
          !document.hidden &&
          (!isMobile || mobileShowChatRef.current);
        const nextConv = isViewingConv ? { ...conv, unreadCount: 0 } : conv;

        setConversations((prev) => {
          const exists = prev.some((c) => c.id === conv.id);
          const merged = exists
            ? prev.map((c) => (c.id === conv.id ? nextConv : c))
            : [nextConv, ...prev];
          return merged.sort(
            (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
          );
        });

        setOverview((prev) => {
          if (!prev) return prev;
          const exists = prev.recentConversations.some((c) => c.id === conv.id);
          const updatedRecent = (
            exists
              ? prev.recentConversations.map((c) => (c.id === conv.id ? nextConv : c))
              : [nextConv, ...prev.recentConversations]
          )
            .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
            .slice(0, 6);
          return { ...prev, recentConversations: updatedRecent };
        });
      },
      onMessagesRead: (payload) => {
        if (payload.conversationId === activeConvIdRef.current) {
          setMessages((prev) =>
            prev.map((m) =>
              payload.messageIds.includes(m.id) && !m.readBy.includes(payload.readerId)
                ? { ...m, readBy: [...m.readBy, payload.readerId] }
                : m,
            ),
          );
        }
      },
      onNotification: (ntf) => {
        setNotifications((prev) => (prev.some((n) => n.id === ntf.id) ? prev : [ntf, ...prev]));
        setOverview((prev) => {
          if (!prev) return prev;
          const list = prev.recentNotifications.some((n) => n.id === ntf.id)
            ? prev.recentNotifications
            : [ntf, ...prev.recentNotifications].slice(0, 8);
          return { ...prev, recentNotifications: list };
        });
      },
    });
  }, [user, loadOverview, setUnreadCounts, subscribeRealtime]);

  // Tab data loaders
  useEffect(() => {
    if (!user) return;
    if (tab === 'overview' || tab === 'sales' || tab === 'purchases') {
      void loadOverview();
    }
    if (tab === 'listings') {
      void apiRequest<{ products: Product[] }>('/api/my/products')
        .then((r) => setMyListings(r.products))
        .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Could not load listings.'));
    } else if (tab === 'wishlist') {
      void apiRequest<{ products: Product[] }>('/api/favorites')
        .then((r) => setWishlist(r.products))
        .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Could not load wishlist.'));
    } else if (tab === 'messages') {
      void loadConversations();
    } else if (tab === 'notifications') {
      void apiRequest<{
        notifications: NotificationItem[];
        unreadNotifications: number;
        unreadMessages: number;
      }>('/api/notifications')
        .then((r) => {
          setNotifications(r.notifications);
          setUnreadCounts({
            unreadNotifications: r.unreadNotifications,
            unreadMessages: r.unreadMessages,
          });
        })
        .catch((err) =>
          setErrorMsg(err instanceof Error ? err.message : 'Could not load notifications.'),
        );
    }
  }, [tab, user, loadOverview, loadConversations, setUnreadCounts]);

  // Fetch messages for the actively selected conversation (marks them read explicitly)
  useEffect(() => {
    if (!user || !activeConvId || tab !== 'messages') return;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isMobile && !mobileShowChat) return;

    setReportPanelOpen(false);
    setChatNotice(null);
    setMessagesLoading(true);
    let cancelled = false;

    void apiRequest<{
      messages: Message[];
      unreadMessages: number;
      unreadNotifications: number;
    }>(`/api/conversations/${activeConvId}/messages`)
      .then((r) => {
        if (cancelled) return;
        setMessages(r.messages);
        setUnreadCounts({
          unreadMessages: r.unreadMessages,
          unreadNotifications: r.unreadNotifications,
        });
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConvId ? { ...c, unreadCount: 0 } : c)),
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setChatNotice({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Could not load messages.',
        });
      })
      .finally(() => {
        if (!cancelled) setMessagesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConvId, tab, mobileShowChat, user, setUnreadCounts]);

  // Auto-mark active conversation as seen when user returns to browser tab
  useEffect(() => {
    if (!user) return;
    const onFocusVisible = () => {
      if (document.hidden || tabRef.current !== 'messages' || !activeConvIdRef.current) return;
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      if (isMobile && !mobileShowChatRef.current) return;
      const cid = activeConvIdRef.current;
      void apiRequest<{ unreadMessages: number; unreadNotifications: number }>(
        `/api/conversations/${cid}/read`,
        { method: 'POST' },
      )
        .then((res) => {
          setUnreadCounts({
            unreadMessages: res.unreadMessages,
            unreadNotifications: res.unreadNotifications,
          });
          setConversations((prev) => prev.map((c) => (c.id === cid ? { ...c, unreadCount: 0 } : c)));
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', onFocusVisible);
    return () => document.removeEventListener('visibilitychange', onFocusVisible);
  }, [user, setUnreadCounts]);

  useEffect(() => {
    if (tab !== 'messages' || !messagesEndRef.current) return;
    const switchedThread = prevConvIdRef.current !== activeConvId;
    prevConvIdRef.current = activeConvId;
    messagesEndRef.current.scrollIntoView({
      behavior: switchedThread ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, tab, activeConvId]);

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (convFilter === 'unread' && conv.unreadCount <= 0) return false;
      if (!q) return true;
      return (
        conv.otherUser.fullName.toLowerCase().includes(q) ||
        (conv.product?.title || '').toLowerCase().includes(q) ||
        (conv.lastMessage?.body || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, convFilter, convSearch]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => (notifFilter === 'unread' ? !n.read : true));
  }, [notifications, notifFilter]);

  const openConversationDirect = (convId: string) => {
    setActiveConvId(convId);
    setMobileShowChat(true);
    setTab('messages');
    setStatusMsg(null);
    setErrorMsg(null);
    navigate(standaloneTab === 'messages' ? `/chats?conv=${convId}` : `/dashboard?tab=messages&conv=${convId}`, {
      replace: true,
    });
  };

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <div className="h-8 w-56 rounded-lg bg-slate-200/80 dark:bg-slate-800/80 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-3 h-72 rounded-2xl glass-surface animate-pulse" />
          <div className="lg:col-span-9 h-80 rounded-2xl glass-surface animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    const nextPath =
      standaloneTab === 'messages'
        ? '/chats'
        : standaloneTab === 'listings'
          ? '/my-ads'
          : standaloneTab === 'profile'
            ? '/account'
            : standaloneTab === 'settings'
              ? '/settings'
              : standaloneTab === 'wishlist'
                ? '/wishlist'
                : standaloneTab === 'notifications'
                  ? '/notifications'
                  : '/dashboard';
    const title =
      standaloneTab === 'messages'
        ? 'Your Chats'
        : standaloneTab === 'listings'
          ? 'My Ads'
          : standaloneTab === 'profile'
            ? 'Your Account'
            : standaloneTab === 'settings'
              ? 'Settings'
              : standaloneTab === 'wishlist'
                ? 'Your Wishlist'
                : standaloneTab === 'notifications'
                  ? 'Notifications'
                  : 'Your Student Dashboard';
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">{title}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in to access your messages, posted ads, wishlist, profile, and account settings.
        </p>
        <button
          type="button"
          onClick={() => navigate(`/auth?next=${encodeURIComponent(nextPath)}`)}
          className="px-6 py-3 rounded-xl bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold cursor-pointer"
        >
          Login / Sign Up
        </button>
      </div>
    );
  }

  const handleDeleteListing = async (id: string) => {
    setErrorMsg(null);
    try {
      await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
      setMyListings((prev) => prev.filter((p) => p.id !== id));
      setConfirmDeleteId(null);
      setStatusMsg('Listing deleted.');
      void loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleSetListingStatus = async (product: Product, nextStatus: ProductStatus) => {
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ product: Product }>(`/api/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setMyListings((prev) => prev.map((p) => (p.id === product.id ? res.product : p)));
      setStatusMsg(`Listing marked as ${nextStatus}.`);
      void loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarUploading(true);
    setErrorMsg(null);
    try {
      const url = await uploadImageFile(file, '/api/uploads', 2 * 1024 * 1024);
      setProfileForm((p) => ({ ...p, avatarUrl: url }));
      setStatusMsg('Photo uploaded. Click Save Profile to apply.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Avatar upload failed.');
    } finally {
      setAvatarUploading(false);
      e.target.value = '';
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    const draft = messageDraft.trim();
    const convId = activeConvId;
    if (!convId || !draft) return;
    setChatNotice(null);

    // 0ms optimistic render so chat feels completely instant
    const tempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const optimisticMsg: Message = {
      id: tempId,
      conversationId: convId,
      senderId: user.id,
      body: draft,
      readBy: [user.id],
      createdAt: nowIso,
    };

    setMessageDraft('');
    setPendingMsgIds((prev) => [...prev, tempId]);
    setMessages((prev) => [...prev, optimisticMsg]);
    setConversations((prev) =>
      prev
        .map((c) =>
          c.id === convId ? { ...c, lastMessage: optimisticMsg, lastMessageAt: nowIso } : c,
        )
        .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()),
    );

    try {
      const res = await apiRequest<{ message: Message }>(
        `/api/conversations/${convId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body: draft }),
        },
      );
      setMessages((prev) => {
        const alreadyHasReal = prev.some((m) => m.id === res.message.id);
        if (alreadyHasReal) {
          return prev.filter((m) => m.id !== tempId);
        }
        return prev.map((m) => (m.id === tempId ? res.message : m));
      });
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === convId
              ? { ...c, lastMessage: res.message, lastMessageAt: res.message.createdAt }
              : c,
          )
          .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()),
      );
    } catch (err) {
      // Remove failed optimistic bubble and restore text so user never loses it
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setMessageDraft((curr) => (curr ? curr : draft));
      setChatNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Message failed to send. Please try again.',
      });
    } finally {
      setPendingMsgIds((prev) => prev.filter((id) => id !== tempId));
    }
  };

  const handleBlockUser = async (targetUserId: string) => {
    if (blockingUser) return;
    setBlockingUser(true);
    setChatNotice(null);
    try {
      const res = await apiRequest<{ blocked: boolean }>(`/api/users/${targetUserId}/block`, {
        method: 'POST',
      });
      await refreshProfile();
      setChatNotice({
        tone: res.blocked ? 'warn' : 'ok',
        text: res.blocked
          ? 'User blocked. Messages are paused until you unblock them.'
          : 'User unblocked. You can message each other again.',
      });
    } catch (err) {
      setChatNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not update block list.',
      });
    } finally {
      setBlockingUser(false);
    }
  };

  const handleReportUser = async (targetUserId: string) => {
    if (reportingUser) return;
    setReportingUser(true);
    setChatNotice(null);
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'user',
          targetId: targetUserId,
          reason: reportReason,
        }),
      });
      setReportedUserIds((prev) => (prev.includes(targetUserId) ? prev : [...prev, targetUserId]));
      setReportPanelOpen(false);
      setChatNotice({ tone: 'ok', text: 'Report submitted to moderation. Thank you.' });
    } catch (err) {
      setChatNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not submit report.',
      });
    } finally {
      setReportingUser(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(profileForm),
      });
      await refreshProfile();
      setStatusMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    }
  };

  const handleVerifyEmail = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verifyCodeInput.trim() }),
      });
      clearVerificationCode();
      await refreshProfile();
      setStatusMsg('Student email verified successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleRequestNewCode = async () => {
    try {
      const res = await apiRequest<{ verificationCode: string | null; emailSent?: boolean }>(
        '/api/auth/request-verification',
        { method: 'POST' },
      );
      if (res.verificationCode) {
        setVerifyCodeInput(res.verificationCode);
        setStatusMsg('New 6-digit OTP generated below.');
      } else {
        setStatusMsg('A fresh 6-digit OTP has been sent to your email address.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate code.');
    }
  };

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const isActiveOtherBlocked = activeConv
    ? user.blockedUserIds.includes(activeConv.otherUser.id)
    : false;
  const isActiveOtherReported = activeConv
    ? reportedUserIds.includes(activeConv.otherUser.id)
    : false;

  const navItems: Array<{
    id: DashTab;
    label: string;
    icon: typeof Package;
    count?: number;
    badgeTone?: 'lime' | 'rose';
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    {
      id: 'messages',
      label: unreadMessages > 0 ? `Messages (${unreadMessages})` : 'Messages',
      icon: MessageSquare,
      count: unreadMessages,
      badgeTone: 'lime',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      count: unreadNotifications,
      badgeTone: 'rose',
    },
    { id: 'listings', label: 'My Listings', icon: Package },
    { id: 'sales', label: 'My Sales', icon: Tag },
    { id: 'purchases', label: 'My Purchases', icon: ShoppingBag },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const renderConversationRow = (conv: Conversation, compact = false) => {
    const blocked = user.blockedUserIds.includes(conv.otherUser.id);
    const isSelected = tab === 'messages' && activeConvId === conv.id;
    const isUnread = conv.unreadCount > 0;

    return (
      <button
        key={conv.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() => openConversationDirect(conv.id)}
        className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${
          isSelected
            ? 'bg-blue-50 dark:bg-slate-800/90 border-[#0D9488]/60 dark:border-teal-500/60 text-slate-900 dark:text-white'
            : isUnread
              ? 'bg-teal-50/60 dark:bg-slate-800/70 border-[#0D9488]/45 text-slate-900 dark:text-white hover:bg-teal-50 dark:hover:bg-slate-800'
              : 'border-transparent hover:bg-slate-200/60 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
        }`}
      >
        <div className="relative shrink-0">
          <UserAvatar src={conv.otherUser.avatarUrl} name={conv.otherUser.fullName} size="sm" />
          {isUnread && (
            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-teal-500 border-2 border-white dark:border-slate-900" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`text-sm truncate ${isUnread ? 'font-bold' : 'font-semibold'}`}>
              {conv.otherUser.fullName}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
              {formatRelativeTime(conv.lastMessageAt)}
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {conv.product?.image && !compact && (
              <img
                src={conv.product.image}
                alt=""
                className="w-4 h-4 rounded object-cover shrink-0 border border-slate-300/60 dark:border-slate-700"
              />
            )}
            <p className="text-[11px] font-medium text-[#0B3B8C] dark:text-teal-300 truncate">
              {conv.product?.title || 'Listing'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p
              className={`text-xs truncate flex items-center gap-1 ${
                isUnread
                  ? 'text-slate-900 dark:text-slate-100 font-medium'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {conv.lastMessage?.senderId === user.id && (
                conv.lastMessage.readBy.some((id) => id !== user.id) ? (
                  <CheckCheck
                    className="w-3.5 h-3.5 text-sky-500 dark:text-teal-400 shrink-0"
                    aria-label="Seen"
                  />
                ) : (
                  <Check
                    className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0"
                    aria-label="Sent"
                  />
                )
              )}
              <span className="truncate">
                {conv.lastMessage ? conv.lastMessage.body : 'No messages yet'}
              </span>
            </p>
            <div className="flex items-center gap-1 shrink-0">
              {blocked && (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-semibold">
                  Blocked
                </span>
              )}
              {isUnread && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {conv.unreadCount}
                </span>
              )}
            </div>
          </div>
        </div>

        {compact && conv.product?.image && (
          <img
            src={conv.product.image}
            alt={conv.product.title}
            className="w-11 h-11 rounded-lg object-cover border border-slate-300/70 dark:border-slate-700 shrink-0"
          />
        )}
      </button>
    );
  };

  const standaloneTitle =
    standaloneTab === 'messages'
      ? 'Chats'
      : standaloneTab === 'listings'
        ? 'My Ads'
        : standaloneTab === 'profile'
          ? 'My Account'
          : standaloneTab === 'settings'
            ? 'Settings'
            : standaloneTab === 'wishlist'
              ? 'Wishlist'
              : standaloneTab === 'notifications'
                ? 'Notifications'
                : null;

  const standaloneSubtitle =
    standaloneTab === 'messages'
      ? 'Your real-time conversations with campus buyers & sellers.'
      : standaloneTab === 'listings'
        ? 'Manage your active ads, sales, and purchases.'
        : standaloneTab === 'profile'
          ? `${user.email} · ${user.college}`
          : standaloneTab === 'settings'
            ? 'Manage notifications, privacy, and account preferences.'
            : standaloneTab === 'wishlist'
              ? 'Items you saved for later.'
              : standaloneTab === 'notifications'
                ? 'Alerts about your messages and listings.'
                : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 overflow-x-hidden">
      {/* Focused Page Header */}
      {standaloneTab ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            {standaloneTab === 'profile' ? (
              <UserAvatar src={user.avatarUrl} name={user.fullName} size="lg" />
            ) : (
              <button
                type="button"
                aria-label="Back to home"
                onClick={() => navigate('/')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#0D9488] shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                {standaloneTab === 'profile' ? user.fullName : standaloneTitle}
              </h1>
              {standaloneSubtitle && (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                  {standaloneSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {standaloneTab === 'listings' && (
              <button
                type="button"
                onClick={() => navigate('/sell')}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 cursor-pointer"
              >
                + Post Ad
              </button>
            )}
            {standaloneTab === 'profile' && (
              <>
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => navigate('/admin')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#0D9488]/50 text-[#0B3B8C] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" /> Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigate('/');
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar src={user.avatarUrl} name={user.fullName} size="md" />
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white truncate">
                {user.fullName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 truncate">
                {user.college} · {user.emailVerified ? 'Verified email' : 'Unverified email'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {browserNotifPermission === 'default' && (
              <button
                type="button"
                onClick={() => void requestBrowserNotifications()}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-[#0D9488] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5 text-[#0B3B8C] dark:text-teal-300" />
                <span>Enable Message Alerts</span>
              </button>
            )}
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#0D9488]/50 text-[#0B3B8C] dark:text-teal-300 hover:bg-teal-50/80 dark:bg-teal-950/40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" /> Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/sell')}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 cursor-pointer"
            >
              New Listing
            </button>
          </div>
        </div>
      )}

      {/* Original-style Account Quick Links (shown on /account) */}
      {standaloneTab === 'profile' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mb-5">
          {[
            { label: 'My Ads', icon: Package, to: '/my-ads', count: 0 },
            { label: 'Chats', icon: MessageSquare, to: '/chats', count: unreadMessages },
            { label: 'Wishlist', icon: Heart, to: '/wishlist', count: 0 },
            { label: 'Notifications', icon: Bell, to: '/notifications', count: unreadNotifications },
            { label: 'Settings', icon: Settings, to: '/settings', count: 0 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.to)}
                className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0D9488]/60 text-left transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-[#0B3B8C] dark:text-teal-300 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {item.label}
                  </span>
                </span>
                {item.count > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                    {item.count > 99 ? '99+' : item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Compact sub-tabs on standalone /my-ads for Active Ads / Sales / Purchases */}
      {standaloneTab === 'listings' && (
        <div className="flex items-center gap-2 mb-5 overflow-x-auto no-scrollbar">
          {[
            { id: 'listings' as DashTab, label: 'My Listings', icon: Package },
            { id: 'sales' as DashTab, label: 'My Sales', icon: Tag },
            { id: 'purchases' as DashTab, label: 'My Purchases', icon: ShoppingBag },
          ].map((sub) => {
            const Icon = sub.icon;
            const active = tab === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTab(sub.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sub.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {statusMsg && (
        <div className="mb-5 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/40 px-4 py-3 text-sm text-[#0B3B8C] dark:text-teal-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mb-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Sidebar Navigation (only on classic /dashboard) */}
        {!standaloneTab && (
          <aside className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 lg:sticky lg:top-20 lg:self-start">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTab(item.id);
                    setStatusMsg(null);
                    setErrorMsg(null);
                    if (item.id === 'messages') setMobileShowChat(false);
                    navigate(`/dashboard?tab=${item.id}`, { replace: true });
                  }}
                  className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3.5 lg:px-4 py-2.5 lg:py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-accent font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.count ? (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full font-mono text-[11px] font-bold flex items-center justify-center tabular-nums ${
                        active
                          ? 'bg-white dark:bg-slate-950 text-[#0B3B8C] dark:text-teal-300'
                          : item.badgeTone === 'rose'
                            ? 'bg-rose-500 text-white'
                            : 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950'
                      }`}
                    >
                      {item.count > 99 ? '99+' : item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
              className="shrink-0 lg:w-full flex items-center gap-2 px-3.5 lg:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap text-rose-700 dark:text-rose-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 cursor-pointer lg:mt-4"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </aside>
        )}

        {/* Active Section */}
        <section className={`${standaloneTab ? 'lg:col-span-12' : 'lg:col-span-9'} min-w-0`}>
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* KPI Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[
                  {
                    label: 'Active Listings',
                    value: overview?.stats.activeListings ?? 0,
                    icon: Package,
                    action: () => setTab('listings'),
                  },
                  {
                    label: 'Sold Products',
                    value: overview?.stats.soldListings ?? 0,
                    icon: Tag,
                    action: () => setTab('sales'),
                  },
                  {
                    label: 'Unread Messages',
                    value: unreadMessages,
                    icon: MessageSquare,
                    highlight: unreadMessages > 0,
                    action: () => setTab('messages'),
                  },
                  {
                    label: 'Listing Views',
                    value: overview?.stats.totalViews ?? 0,
                    icon: Eye,
                    action: () => setTab('listings'),
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.label}
                      type="button"
                      onClick={card.action}
                      className={`text-left rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer ${
                        card.highlight
                          ? 'bg-teal-50/80 dark:bg-teal-950/35 border-[#0D9488]/60 dark:border-teal-500/60 shadow-lg shadow-teal-500/10'
                          : 'glass-surface hover:border-slate-400/70 dark:hover:border-slate-600/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {card.label}
                        </span>
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            card.highlight
                              ? 'text-[#0B3B8C] dark:text-teal-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        />
                      </div>
                      <p
                        className={`font-mono text-2xl sm:text-3xl font-bold tabular-nums ${
                          card.highlight
                            ? 'text-[#0B3B8C] dark:text-teal-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {overviewLoading && !overview ? '—' : card.value}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Recent Messages Preview */}
                <div className="xl:col-span-7 rounded-2xl glass-surface p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Recent Messages
                      </h2>
                      {unreadMessages > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 font-mono text-[11px] font-bold">
                          {unreadMessages} unread
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('messages')}
                      className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Open Inbox
                    </button>
                  </div>

                  {overviewLoading && !overview ? (
                    <div className="space-y-2.5">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="h-16 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
                      ))}
                    </div>
                  ) : !overview || overview.recentConversations.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
                      <MessageSquare className="w-6 h-6 text-slate-400 mx-auto" />
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        No conversations yet. Messages from buyers and sellers will appear here
                        instantly.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {overview.recentConversations.map((conv) => renderConversationRow(conv, true))}
                    </div>
                  )}
                </div>

                {/* Recent Activity / Notifications */}
                <div className="xl:col-span-5 rounded-2xl glass-surface p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Recent Activity
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('notifications')}
                      className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>

                  {!overview || overview.recentNotifications.length === 0 ? (
                    <p className="text-sm text-slate-500 py-8 text-center">No recent activity yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {overview.recentNotifications.slice(0, 6).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) {
                              await apiRequest<{ unreadNotifications: number; unreadMessages: number }>(
                                `/api/notifications/${n.id}/read`,
                                { method: 'PATCH' },
                              )
                                .then((r) =>
                                  setUnreadCounts({
                                    unreadNotifications: r.unreadNotifications,
                                    unreadMessages: r.unreadMessages,
                                  }),
                                )
                                .catch(() => {});
                            }
                            if (n.linkPath) navigate(n.linkPath);
                          }}
                          className={`w-full text-left p-3 rounded-xl border cursor-pointer ${
                            n.read
                              ? 'border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                              : 'bg-teal-50/70 dark:bg-teal-950/35 border-teal-300 dark:border-teal-700/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {n.title}
                            </p>
                            <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                            {n.body}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'messages' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[520px]">
              {/* Left Panel: Conversation List */}
              <div
                className={`md:col-span-5 rounded-2xl glass-surface p-3 flex flex-col max-h-[640px] ${
                  mobileShowChat ? 'hidden md:flex' : 'flex'
                }`}
              >
                <div className="space-y-2.5 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Inbox {unreadMessages > 0 && `(${unreadMessages})`}
                    </h2>
                    <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-[#0C1220] p-0.5 rounded-lg">
                      <button
                        type="button"
                        aria-pressed={convFilter === 'all'}
                        onClick={() => setConvFilter('all')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          convFilter === 'all'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        aria-pressed={convFilter === 'unread'}
                        onClick={() => setConvFilter('unread')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          convFilter === 'unread'
                            ? 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Unread
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={convSearch}
                      onChange={(e) => setConvSearch(e.target.value)}
                      placeholder="Search by user or product..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto pt-2 space-y-1.5 min-h-[260px]">
                  {conversationsError && (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200">
                      {conversationsError}
                    </div>
                  )}
                  {conversationsLoading && conversations.length === 0 ? (
                    <div className="space-y-2 p-1">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="h-16 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
                      ))}
                    </div>
                  ) : filteredConversations.length === 0 ? (
                    <p className="text-xs text-slate-500 px-3 py-10 text-center">
                      {convFilter === 'unread'
                        ? 'You are all caught up — no unread messages.'
                        : convSearch
                          ? 'No conversations match your search.'
                          : 'No conversations yet. Click Contact Seller on any product to start chatting.'}
                    </p>
                  ) : (
                    filteredConversations.map((conv) => renderConversationRow(conv, false))
                  )}
                </div>
              </div>

              {/* Right Panel: Active Conversation */}
              <div
                className={`md:col-span-7 rounded-2xl glass-surface flex flex-col max-h-[640px] min-h-[480px] overflow-hidden ${
                  mobileShowChat ? 'flex' : 'hidden md:flex'
                }`}
              >
                {activeConv ? (
                  <>
                    <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => setMobileShowChat(false)}
                            aria-label="Back to conversations"
                            className="md:hidden p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                          >
                            <ArrowLeft className="w-4 h-4" />
                          </button>
                          <UserAvatar
                            src={activeConv.otherUser.avatarUrl}
                            name={activeConv.otherUser.fullName}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {activeConv.otherUser.fullName}
                              </p>
                              {isActiveOtherBlocked && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[10px] font-semibold text-rose-700 dark:text-rose-300 shrink-0">
                                  Blocked
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {activeConv.otherUser.college || 'Campus Member'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={blockingUser}
                            aria-pressed={isActiveOtherBlocked}
                            onClick={() => handleBlockUser(activeConv.otherUser.id)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                              isActiveOtherBlocked
                                ? 'bg-rose-500/20 border-rose-500/70 text-rose-800 dark:text-rose-200'
                                : 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-500/15 hover:border-rose-500/50'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {blockingUser ? '...' : isActiveOtherBlocked ? 'Unblock' : 'Block'}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-pressed={reportPanelOpen || isActiveOtherReported}
                            onClick={() => setReportPanelOpen((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              isActiveOtherReported
                                ? 'bg-amber-500/20 border-amber-500/70 text-amber-800 dark:text-amber-200'
                                : reportPanelOpen
                                  ? 'bg-rose-500/20 border-rose-500/70 text-rose-800 dark:text-rose-200'
                                  : 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-500/15 hover:border-amber-500/50'
                            }`}
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {isActiveOtherReported ? 'Reported' : 'Report'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Associated Product Strip */}
                      {activeConv.product && (
                        <button
                          type="button"
                          onClick={() => navigate(`/products/${activeConv.product!.id}`)}
                          className="w-full flex items-center gap-3 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 hover:border-[#0D9488]/60 p-2 text-left cursor-pointer"
                        >
                          {activeConv.product.image && (
                            <img
                              src={activeConv.product.image}
                              alt={activeConv.product.title}
                              className="w-11 h-11 rounded-lg object-cover shrink-0 bg-slate-200 dark:bg-slate-900"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {activeConv.product.title}
                            </p>
                            <p className="font-mono text-xs font-bold text-[#0B3B8C] dark:text-teal-300 tabular-nums">
                              {formatCurrency(activeConv.product.price)}
                              <span className="ml-2 font-sans font-normal text-[11px] capitalize text-slate-500">
                                · {activeConv.product.status}
                              </span>
                            </p>
                          </div>
                        </button>
                      )}
                    </div>

                    {reportPanelOpen && (
                      <div className="px-4 py-3 bg-amber-500/10 dark:bg-amber-500/15 border-b border-amber-500/35 flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <select
                          value={reportReason}
                          onChange={(e) => setReportReason(e.target.value)}
                          className="flex-1 rounded-lg bg-white dark:bg-[#0C1220] border border-amber-500/40 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="Suspicious or abusive messaging">
                            Suspicious or abusive messaging
                          </option>
                          <option value="Scam or payment fraud">Scam or payment fraud</option>
                          <option value="Fake or misleading listing">
                            Fake or misleading listing
                          </option>
                          <option value="Spam or harassment">Spam or harassment</option>
                        </select>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={reportingUser}
                            onClick={() => handleReportUser(activeConv.otherUser.id)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-600 disabled:opacity-60 cursor-pointer"
                          >
                            {reportingUser ? 'Submitting...' : 'Submit Report'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportPanelOpen(false)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {chatNotice && (
                      <div
                        className={`px-4 py-2 text-xs font-medium border-b ${
                          chatNotice.tone === 'error'
                            ? 'bg-rose-500/15 border-rose-500/35 text-rose-800 dark:text-rose-200'
                            : chatNotice.tone === 'warn'
                              ? 'bg-amber-500/15 border-amber-500/35 text-amber-900 dark:text-amber-200'
                              : 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-700/70 text-[#0B3B8C] dark:text-teal-200'
                        }`}
                      >
                        {chatNotice.text}
                      </div>
                    )}

                    <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
                      {messagesLoading ? (
                        <div className="space-y-3">
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              className={`h-12 w-2/3 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse ${
                                i % 2 === 1 ? 'ml-auto' : ''
                              }`}
                            />
                          ))}
                        </div>
                      ) : messages.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-12">
                          No messages yet. Say hello to coordinate your campus meetup.
                        </p>
                      ) : (
                        messages.map((m) => {
                          const mine = m.senderId === user.id;
                          const isPending = m.id.startsWith('tmp_') || pendingMsgIds.includes(m.id);
                          const seenByOther =
                            mine && !isPending && m.readBy.some((id) => id !== user.id);
                          return (
                            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                              <div
                                className={`max-w-[82%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                                  mine
                                    ? 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950'
                                    : 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                                } ${isPending ? 'opacity-85' : ''}`}
                              >
                                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                <div
                                  className={`flex items-center gap-1 mt-1 text-[10px] ${
                                    mine
                                      ? 'justify-end text-white/85 dark:text-slate-950/75'
                                      : 'text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  <span>{isPending ? 'Sending' : formatRelativeTime(m.createdAt)}</span>
                                  {mine &&
                                    (isPending ? (
                                      <Clock className="w-3 h-3 opacity-80" aria-label="Sending" />
                                    ) : seenByOther ? (
                                      <span className="inline-flex items-center gap-0.5 text-sky-300 dark:text-[#0B3B8C] font-semibold">
                                        <CheckCheck className="w-3.5 h-3.5" strokeWidth={2.4} aria-label="Seen" />
                                        <span>Seen</span>
                                      </span>
                                    ) : (
                                      <Check className="w-3.5 h-3.5 opacity-80" aria-label="Sent" />
                                    ))}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {isActiveOtherBlocked ? (
                      <div className="p-3.5 border-t border-rose-500/35 bg-rose-500/10 flex items-center justify-between gap-3">
                        <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                          You blocked {activeConv.otherUser.fullName}. Unblock to continue chatting.
                        </p>
                        <button
                          type="button"
                          disabled={blockingUser}
                          onClick={() => handleBlockUser(activeConv.otherUser.id)}
                          className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          Unblock
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSendMessage}
                        className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
                      >
                        <input
                          type="text"
                          value={messageDraft}
                          maxLength={1500}
                          onChange={(e) => setMessageDraft(e.target.value)}
                          placeholder="Write a message..."
                          autoComplete="off"
                          className="flex-1 min-w-0 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!messageDraft.trim()}
                          aria-label="Send message"
                          className="px-4 py-2.5 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 font-semibold hover:bg-[#0D9488] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </form>
                    )}
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                    <MessageSquare className="w-8 h-8 text-slate-400" />
                    <p className="text-sm text-slate-500">
                      Select a conversation to view messages and reply live.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Notifications {unreadNotifications > 0 && `(${unreadNotifications})`}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-[#0C1220] p-0.5 rounded-lg">
                    <button
                      type="button"
                      aria-pressed={notifFilter === 'all'}
                      onClick={() => setNotifFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        notifFilter === 'all'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      aria-pressed={notifFilter === 'unread'}
                      onClick={() => setNotifFilter('unread')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        notifFilter === 'unread'
                          ? 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Unread
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await apiRequest<{
                          unreadNotifications: number;
                          unreadMessages: number;
                        }>('/api/notifications/read-all', { method: 'POST' });
                        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                        setUnreadCounts({
                          unreadNotifications: r.unreadNotifications,
                          unreadMessages: r.unreadMessages,
                        });
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Could not update notifications.',
                        );
                      }
                    }}
                    className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" /> Mark all read
                  </button>
                </div>
              </div>

              {browserNotifPermission === 'default' && (
                <div className="rounded-2xl border border-teal-300 dark:border-teal-700/70 bg-teal-50/80 dark:bg-teal-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BellRing className="w-5 h-5 text-[#0B3B8C] dark:text-teal-300 shrink-0" />
                    <p className="text-xs text-slate-800 dark:text-slate-100">
                      Turn on browser alerts so you never miss a buyer message even in another tab.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void requestBrowserNotifications()}
                    className="px-4 py-2 rounded-lg bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Allow Browser Alerts
                  </button>
                </div>
              )}

              {filteredNotifications.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center text-sm text-slate-600 dark:text-slate-400">
                  {notifFilter === 'unread' ? 'No unread notifications.' : 'No notifications yet.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${
                        n.read
                          ? 'glass-surface text-slate-700 dark:text-slate-300'
                          : 'bg-teal-50/80 dark:bg-slate-800/80 border-[#0D9488]/60 dark:border-teal-500/50 text-slate-900 dark:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={async () => {
                          if (!n.read) {
                            await apiRequest<{
                              unreadNotifications: number;
                              unreadMessages: number;
                            }>(`/api/notifications/${n.id}/read`, { method: 'PATCH' })
                              .then((r) => {
                                setNotifications((prev) =>
                                  prev.map((item) =>
                                    item.id === n.id ? { ...item, read: true } : item,
                                  ),
                                );
                                setUnreadCounts({
                                  unreadNotifications: r.unreadNotifications,
                                  unreadMessages: r.unreadMessages,
                                });
                              })
                              .catch(() => {});
                          }
                          if (n.linkPath) navigate(n.linkPath);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold">{n.title}</p>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatRelativeTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{n.body}</p>
                      </button>
                      <button
                        type="button"
                        aria-label="Delete notification"
                        onClick={async () => {
                          await apiRequest<{
                            unreadNotifications: number;
                            unreadMessages: number;
                          }>(`/api/notifications/${n.id}`, { method: 'DELETE' })
                            .then((r) => {
                              setNotifications((prev) => prev.filter((item) => item.id !== n.id));
                              setUnreadCounts({
                                unreadNotifications: r.unreadNotifications,
                                unreadMessages: r.unreadMessages,
                              });
                            })
                            .catch(() => {});
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'listings' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                My Listings
              </h2>
              {myListings.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center space-y-4">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    You haven&apos;t published any items yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/sell')}
                    className="px-5 py-2.5 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    Create Your First Listing
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {myListings.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl glass-surface p-4 flex flex-col sm:flex-row gap-4 sm:items-center justify-between"
                    >
                      <div
                        className="flex items-center gap-4 min-w-0 cursor-pointer"
                        onClick={() => navigate(`/products/${item.id}`)}
                      >
                        <img
                          src={item.images[0]}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-20 aspect-[4/3] rounded-lg object-cover shrink-0 bg-slate-100 dark:bg-slate-900"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
                            {formatCurrency(item.price, item.currency)} · {item.condition} ·{' '}
                            <span
                              className={`capitalize font-medium ${
                                item.status === 'active'
                                  ? 'text-accent'
                                  : item.status === 'pending'
                                    ? 'text-amber-500'
                                    : item.status === 'rejected'
                                      ? 'text-rose-700 dark:text-rose-300'
                                      : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {item.status}
                            </span>{' '}
                            · {item.views} views
                          </p>
                          {item.status === 'rejected' && item.rejectionReason && (
                            <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">
                              Moderation note: {item.rejectionReason}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {item.status !== 'pending' && item.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSetListingStatus(item, item.status === 'sold' ? 'active' : 'sold')
                            }
                            className="px-3 py-2 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {item.status === 'sold' ? 'Relist' : 'Mark Sold'}
                          </button>
                        )}
                        {item.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleSetListingStatus(item, 'archived')}
                            title="Archive listing"
                            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}
                        {item.status === 'archived' && (
                          <button
                            type="button"
                            onClick={() => handleSetListingStatus(item, 'active')}
                            className="px-3 py-2 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Restore
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/sell?edit=${item.id}`)}
                          aria-label="Edit listing"
                          className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteListing(item.id)}
                              className="px-3 py-2 rounded-lg bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Delete listing"
                            className="p-2 rounded-lg border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'sales' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  My Sales &amp; Buyer Inquiries
                </h2>
                <span className="font-mono text-xs text-slate-500">
                  {overview?.stats.soldListings ?? 0} sold
                </span>
              </div>
              {!overview || overview.sales.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center text-sm text-slate-600 dark:text-slate-400">
                  No buyer inquiries on your listings yet.
                </div>
              ) : (
                <div className="rounded-2xl glass-surface p-3 space-y-2">
                  {overview.sales.map((conv) => renderConversationRow(conv, true))}
                </div>
              )}
            </div>
          )}

          {tab === 'purchases' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                My Purchases &amp; Inquiries
              </h2>
              {!overview || overview.purchases.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center space-y-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    You haven&apos;t contacted any sellers yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/explore')}
                    className="px-5 py-2.5 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    Browse Marketplace
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl glass-surface p-3 space-y-2">
                  {overview.purchases.map((conv) => renderConversationRow(conv, true))}
                </div>
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Saved Wishlist
              </h2>
              {wishlist.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center space-y-4">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Your wishlist is empty.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/explore')}
                    className="px-5 py-2.5 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    Browse Marketplace
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {wishlist.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      onWishlistChange={(id, isFav) => {
                        if (!isFav) setWishlist((prev) => prev.filter((item) => item.id !== id));
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              {!user.emailVerified && (
                <div className="rounded-2xl border border-indigo-400/35 bg-indigo-500/10 p-5 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Verify Your Student Email
                  </h3>
                  <p className="text-xs text-indigo-900/80 dark:text-indigo-100/80">
                    Enter the 6-digit OTP sent to your email to display verified status on your
                    listings.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={verifyCodeInput}
                      onChange={(e) => setVerifyCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="flex-1 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs text-slate-900 dark:text-white font-mono tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyEmail}
                      className="px-4 py-2 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={handleRequestNewCode}
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      New Code
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="rounded-2xl glass-surface p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  My Profile
                </h2>
                <div className="flex items-center gap-4 pb-2 border-b border-slate-200/70 dark:border-slate-800/70">
                  <UserAvatar src={profileForm.avatarUrl} name={profileForm.fullName} size="lg" />
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{avatarUploading ? 'Uploading...' : 'Upload Avatar'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={avatarUploading}
                          onChange={handleAvatarUpload}
                          className="sr-only"
                        />
                      </label>
                      {profileForm.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setProfileForm((p) => ({ ...p, avatarUrl: '' }))}
                          className="px-3 py-1.5 rounded-lg text-xs text-rose-700 dark:text-rose-300 border border-rose-500/35 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      JPEG, PNG, or WebP · Compressed automatically
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-700 dark:text-slate-300 block">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-700 dark:text-slate-300 block">
                      College Name
                    </label>
                    <input
                      type="text"
                      value={profileForm.college}
                      onChange={(e) => setProfileForm((p) => ({ ...p, college: e.target.value }))}
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-700 dark:text-slate-300 block">
                    Phone Number (optional)
                  </label>
                  <input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-700 dark:text-slate-300 block">
                    Short Bio
                  </label>
                  <textarea
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
                    className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.showPhone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, showPhone: e.target.checked }))}
                    className="accent-[#0D9488]"
                  />
                  Allow buyers to see my phone number on listings where I opt in
                </label>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Save Profile
                </button>
              </form>
            </div>
          )}

          {tab === 'settings' && (
            <div className="rounded-2xl glass-surface p-6 space-y-6">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Account &amp; Notification Settings
              </h2>

              <div className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Browser Message Notifications
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Receive desktop/mobile browser alerts when a buyer or seller sends a message.
                    </p>
                  </div>
                  {browserNotifPermission === 'granted' ? (
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={browserNotifEnabled}
                        onChange={(e) => toggleBrowserNotifications(e.target.checked)}
                        className="accent-[#0D9488] w-4 h-4"
                      />
                      <span>{browserNotifEnabled ? 'On' : 'Off'}</span>
                    </label>
                  ) : browserNotifPermission === 'denied' ? (
                    <span className="text-[11px] font-medium text-rose-600 dark:text-rose-300 shrink-0">
                      Blocked in browser
                    </span>
                  ) : browserNotifPermission === 'unsupported' ? (
                    <span className="text-[11px] text-slate-500 shrink-0">Unsupported</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void requestBrowserNotifications()}
                      className="px-3 py-1.5 rounded-lg bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Enable
                    </button>
                  )}
                </div>
              </div>

              {/* Background Web Push Notifications (App) */}
              {(pushSupported && (pushConfigured || user.role === 'admin')) && (
                <div className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Background Message Alerts (App)
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Receive alerts even when RESellit is closed or running in the background.
                        You can turn this off anytime.
                      </p>
                    </div>
                    {!pushConfigured ? (
                      <span className="text-[11px] text-amber-700 dark:text-amber-300 shrink-0">
                        {pushConfigReason === 'keys_swapped'
                          ? 'VAPID keys swapped'
                          : pushConfigReason === 'invalid_keys' || pushConfigReason === 'invalid_subject'
                            ? 'VAPID keys invalid'
                            : 'VAPID setup pending'}
                      </span>
                    ) : pushSubscribed ? (
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void unsubscribeFromPush()}
                        className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 disabled:opacity-50 shrink-0 cursor-pointer"
                      >
                        Disable
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void subscribeToPush()}
                        className="px-3 py-1.5 rounded-lg bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        {pushBusy ? 'Enabling...' : 'Enable'}
                      </button>
                    )}
                  </div>
                  {pushError && (
                    <p className="text-xs text-rose-700 dark:text-rose-300">{pushError}</p>
                  )}
                  {pushStatusMessage && (
                    <p className="text-xs text-[#0B3B8C] dark:text-teal-300">{pushStatusMessage}</p>
                  )}
                  {user.role === 'admin' && !pushConfigured && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {pushConfigReason === 'keys_swapped' ? (
                        <>
                          <code>VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code> look
                          swapped. The public key is longer (~87–88 characters) and the private key
                          is 43 characters. Swap them in your server Secrets and restart.
                        </>
                      ) : pushConfigReason === 'invalid_keys' ? (
                        <>
                          The configured <code>VAPID_PUBLIC_KEY</code> /{' '}
                          <code>VAPID_PRIVATE_KEY</code> format is invalid. Public key must be
                          ~87–88 chars and private key 43 chars (generated by{' '}
                          <code>npx web-push generate-vapid-keys</code>).
                        </>
                      ) : (
                        <>
                          Admin only: set <code>VAPID_PUBLIC_KEY</code> and{' '}
                          <code>VAPID_PRIVATE_KEY</code> in your server Secrets to enable background
                          push notifications.
                        </>
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* Install RESellit App (PWA) */}
              <PWAInstallButton variant="card" />

              <div className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
                <p>Account Email: {user.email}</p>
                <p>Role: {user.role === 'admin' ? 'Administrator' : 'Student'}</p>
                <p>Blocked users: {user.blockedUserIds.length}</p>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Need to reset your password? Sign out and use &ldquo;Forgot your password?&rdquo; on
                the sign-in screen to issue a secure reset token.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/auth');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Sign Out &amp; Reset Password
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
