import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  Ban,
  Bell,
  CheckCheck,
  Edit3,
  Flag,
  Heart,
  LogOut,
  MessageSquare,
  Package,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { apiRequest, formatCurrency, formatRelativeTime, uploadImageFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import type { Conversation, Message, NotificationItem, Product, ProductStatus } from '../types';

type DashTab = 'listings' | 'wishlist' | 'messages' | 'notifications' | 'profile' | 'settings';

export function DashboardPage() {
  const {
    user,
    authLoading,
    unreadNotifications,
    unreadMessages,
    lastVerificationCode,
    clearVerificationCode,
    logout,
    refreshProfile,
    adjustUnread,
    subscribeRealtime,
  } = useAuth();
  const { search, navigate } = useRouter();
  const params = new URLSearchParams(search);
  const initialTab = (params.get('tab') as DashTab) || 'listings';
  const initialConv = params.get('conv');

  const [tab, setTab] = useState<DashTab>(initialTab);
  const [myListings, setMyListings] = useState<Product[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConv);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageDraft, setMessageDraft] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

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

  useEffect(() => {
    const requested = params.get('tab') as DashTab | null;
    if (requested) setTab(requested);
    const conv = params.get('conv');
    if (conv) setActiveConvId(conv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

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
    if (lastVerificationCode) {
      setVerifyCodeInput(lastVerificationCode);
    }
  }, [lastVerificationCode]);

  // Real-time WebSocket updates (idempotent append)
  useEffect(() => {
    if (!user) return;
    return subscribeRealtime({
      onMessage: (msg) => {
        if (msg.conversationId === activeConvId) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
        setConversations((prev) =>
          prev
            .map((c) =>
              c.id === msg.conversationId
                ? {
                    ...c,
                    lastMessage: msg,
                    lastMessageAt: msg.createdAt,
                    unreadCount:
                      msg.senderId !== user.id && msg.conversationId !== activeConvId
                        ? c.unreadCount + 1
                        : c.unreadCount,
                  }
                : c,
            )
            .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()),
        );
      },
      onNotification: (ntf) => {
        setNotifications((prev) => (prev.some((n) => n.id === ntf.id) ? prev : [ntf, ...prev]));
      },
    });
  }, [user, activeConvId, subscribeRealtime]);

  useEffect(() => {
    if (!user) return;
    if (tab === 'listings') {
      void apiRequest<{ products: Product[] }>('/api/my/products').then((r) =>
        setMyListings(r.products),
      );
    } else if (tab === 'wishlist') {
      void apiRequest<{ products: Product[] }>('/api/favorites').then((r) =>
        setWishlist(r.products),
      );
    } else if (tab === 'messages') {
      void apiRequest<{ conversations: Conversation[] }>('/api/conversations').then((r) => {
        setConversations(r.conversations);
        if (!activeConvId && r.conversations[0]) {
          setActiveConvId(r.conversations[0].id);
        }
      });
    } else if (tab === 'notifications') {
      void apiRequest<{ notifications: NotificationItem[] }>('/api/notifications').then((r) =>
        setNotifications(r.notifications),
      );
    }
  }, [tab, user, activeConvId]);

  useEffect(() => {
    if (!user || !activeConvId || tab !== 'messages') return;
    void apiRequest<{ messages: Message[] }>(`/api/conversations/${activeConvId}/messages`).then(
      (r) => {
        setMessages(r.messages);
        const cleared = conversations.find((c) => c.id === activeConvId)?.unreadCount || 0;
        if (cleared > 0) adjustUnread({ messages: -cleared });
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConvId ? { ...c, unreadCount: 0 } : c)),
        );
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConvId, tab, user]);

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <div className="h-8 w-56 rounded-lg bg-slate-800/80 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-3 h-64 rounded-2xl glass-surface animate-pulse" />
          <div className="lg:col-span-9 h-80 rounded-2xl glass-surface animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold text-white">Your Student Dashboard</h1>
        <p className="text-sm text-slate-400">
          Sign in to manage listings, check live messages, view saved items, and update your campus
          profile.
        </p>
        <button
          type="button"
          onClick={() => navigate('/auth?next=/dashboard')}
          className="px-6 py-3 rounded-xl bg-[#B8FF2C] text-[#090D16] text-sm font-semibold hover:bg-[#C8FF59] cursor-pointer"
        >
          Login / Sign Up
        </button>
      </div>
    );
  }

  const handleDeleteListing = async (id: string) => {
    try {
      await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
      setMyListings((prev) => prev.filter((p) => p.id !== id));
      setStatusMsg('Listing deleted.');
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
    if (!activeConvId || !messageDraft.trim()) return;
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ message: Message }>(
        `/api/conversations/${activeConvId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body: messageDraft.trim() }),
        },
      );
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setMessageDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Message failed.');
    }
  };

  const handleBlockUser = async (targetUserId: string) => {
    try {
      const res = await apiRequest<{ blocked: boolean }>(`/api/users/${targetUserId}/block`, {
        method: 'POST',
      });
      setStatusMsg(res.blocked ? 'User blocked from messaging you.' : 'User unblocked.');
      await refreshProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update block list.');
    }
  };

  const handleReportUser = async (targetUserId: string) => {
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'user',
          targetId: targetUserId,
          reason: 'Suspicious or abusive messaging',
        }),
      });
      setStatusMsg('User reported to moderation.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit report.');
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
      const res = await apiRequest<{ verificationCode: string }>(
        '/api/auth/request-verification',
        { method: 'POST' },
      );
      setVerifyCodeInput(res.verificationCode);
      setStatusMsg('New verification code generated below.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate code.');
    }
  };

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const navItems: Array<{ id: DashTab; label: string; icon: typeof Package; count?: number }> = [
    { id: 'listings', label: 'My Listings', icon: Package },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
    { id: 'messages', label: 'Messages', icon: MessageSquare, count: unreadMessages },
    { id: 'notifications', label: 'Notifications', icon: Bell, count: unreadNotifications },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">{user.fullName}</h1>
          <p className="text-sm text-slate-400 mt-1">
            {user.college} · {user.emailVerified ? 'Verified email' : 'Unverified email'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#B8FF2C]/50 text-[#B8FF2C] hover:bg-[#B8FF2C]/10 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" /> Admin Console
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/sell')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#B8FF2C] text-[#090D16] hover:bg-[#C8FF59] cursor-pointer"
          >
            New Listing
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="mb-6 rounded-xl border border-[#B8FF2C]/35 bg-[#B8FF2C]/10 px-4 py-3 text-sm text-[#E5FFB0]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mb-6 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Sidebar Navigation (horizontal scroll on mobile) */}
        <aside className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setStatusMsg(null);
                  setErrorMsg(null);
                }}
                className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-accent'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
                {item.count ? (
                  <span className="font-mono text-xs tabular-nums">{item.count}</span>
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
            className="shrink-0 lg:w-full flex items-center gap-2 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap text-rose-300 hover:bg-slate-800/70 cursor-pointer lg:mt-4"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </aside>

        {/* Active Section */}
        <section className="lg:col-span-9">
          {tab === 'listings' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-white">My Listings</h2>
              {myListings.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center space-y-4">
                  <p className="text-sm text-slate-400">You haven&apos;t published any items yet.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/sell')}
                    className="px-5 py-2.5 rounded-xl bg-[#B8FF2C] text-[#090D16] text-xs font-semibold cursor-pointer"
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
                          className="w-20 aspect-[4/3] rounded-lg object-cover shrink-0 bg-slate-900"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">{item.title}</h3>
                          <p className="text-xs text-slate-400 mt-1 tabular-nums">
                            {formatCurrency(item.price, item.currency)} · {item.condition} ·{' '}
                            <span
                              className={`capitalize font-medium ${
                                item.status === 'active'
                                  ? 'text-accent'
                                  : item.status === 'pending'
                                    ? 'text-amber-300'
                                    : item.status === 'rejected'
                                      ? 'text-rose-300'
                                      : 'text-slate-400'
                              }`}
                            >
                              {item.status}
                            </span>{' '}
                            · {item.views} views
                          </p>
                          {item.status === 'rejected' && item.rejectionReason && (
                            <p className="text-xs text-rose-300 mt-1">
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
                            className="px-3 py-2 rounded-lg text-xs border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                          >
                            {item.status === 'sold' ? 'Relist' : 'Mark Sold'}
                          </button>
                        )}
                        {item.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleSetListingStatus(item, 'archived')}
                            title="Archive listing"
                            className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}
                        {item.status === 'archived' && (
                          <button
                            type="button"
                            onClick={() => handleSetListingStatus(item, 'active')}
                            className="px-3 py-2 rounded-lg text-xs border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                          >
                            Restore
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/sell?edit=${item.id}`)}
                          aria-label="Edit listing"
                          className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteListing(item.id)}
                          aria-label="Delete listing"
                          className="p-2 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-white">Saved Wishlist</h2>
              {wishlist.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center space-y-4">
                  <p className="text-sm text-slate-400">Your wishlist is empty.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/explore')}
                    className="px-5 py-2.5 rounded-xl bg-[#B8FF2C] text-[#090D16] text-xs font-semibold cursor-pointer"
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

          {tab === 'messages' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[480px]">
              <div className="md:col-span-4 rounded-2xl glass-surface p-3 space-y-1.5 overflow-y-auto max-h-[540px]">
                <p className="text-xs font-semibold text-slate-400 px-2 py-1">Conversations</p>
                {conversations.length === 0 ? (
                  <p className="text-xs text-slate-500 px-2 py-6 text-center">
                    No conversations yet. Click Contact Seller on any product to start chatting.
                  </p>
                ) : (
                  conversations.map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setActiveConvId(conv.id)}
                      className={`w-full text-left p-3 rounded-xl transition-colors cursor-pointer ${
                        activeConvId === conv.id
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-300 hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">
                          {conv.otherUser.fullName}
                        </span>
                        {conv.unreadCount > 0 && (
                          <span className="font-mono text-xs text-[#B8FF2C]">{conv.unreadCount}</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {conv.product?.title || 'Listing'}
                      </p>
                    </button>
                  ))
                )}
              </div>

              <div className="md:col-span-8 rounded-2xl glass-surface flex flex-col max-h-[540px] overflow-hidden">
                {activeConv ? (
                  <>
                    <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {activeConv.otherUser.fullName}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {activeConv.product?.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleBlockUser(activeConv.otherUser.id)}
                          title="Block or unblock user"
                          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportUser(activeConv.otherUser.id)}
                          title="Report user"
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800 cursor-pointer"
                        >
                          <Flag className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {messages.map((m) => {
                        const mine = m.senderId === user.id;
                        return (
                          <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                                mine
                                  ? 'bg-[#B8FF2C] text-[#090D16]'
                                  : 'bg-slate-800 text-slate-100'
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words">{m.body}</p>
                              <p
                                className={`text-[10px] mt-1 ${
                                  mine ? 'text-[#090D16]/70' : 'text-slate-400'
                                }`}
                              >
                                {formatRelativeTime(m.createdAt)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={handleSendMessage}
                      className="p-3 border-t border-slate-800 flex gap-2"
                    >
                      <input
                        type="text"
                        value={messageDraft}
                        onChange={(e) => setMessageDraft(e.target.value)}
                        placeholder="Write a message..."
                        className="flex-1 rounded-xl bg-[#0C1220] border border-slate-700 px-4 py-2.5 text-sm text-white focus:border-[#B8FF2C] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-[#B8FF2C] text-[#090D16] hover:bg-[#C8FF59] cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500">
                    Select a conversation to view messages.
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold text-white">Notifications</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest('/api/notifications/read-all', { method: 'POST' });
                    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                    adjustUnread({ notifications: -unreadNotifications });
                  }}
                  className="text-xs text-[#B8FF2C] hover:text-[#C8FF59] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCheck className="w-4 h-4" /> Mark all read
                </button>
              </div>
              {notifications.length === 0 ? (
                <div className="rounded-2xl glass-surface p-10 text-center text-sm text-slate-400">
                  No notifications yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={async () => {
                        if (!n.read) {
                          await apiRequest(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
                          setNotifications((prev) =>
                            prev.map((item) => (item.id === n.id ? { ...item, read: true } : item)),
                          );
                          adjustUnread({ notifications: -1 });
                        }
                        if (n.linkPath) navigate(n.linkPath);
                      }}
                      className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                        n.read
                          ? 'glass-surface text-slate-300'
                          : 'bg-[#152038] border-[#B8FF2C]/40 text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{n.title}</p>
                        <span className="text-xs text-slate-400">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{n.body}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              {!user.emailVerified && (
                <div className="rounded-2xl border border-indigo-400/35 bg-indigo-500/10 p-5 space-y-3">
                  <h3 className="font-display text-base font-semibold text-white">
                    Verify Your Student Email
                  </h3>
                  <p className="text-xs text-indigo-100/80">
                    Enter your verification code below to display verified status on your listings.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={verifyCodeInput}
                      onChange={(e) => setVerifyCodeInput(e.target.value)}
                      placeholder="Paste verification code"
                      className="flex-1 rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2 text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyEmail}
                      className="px-4 py-2 rounded-xl bg-[#B8FF2C] text-[#090D16] text-xs font-semibold cursor-pointer"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={handleRequestNewCode}
                      className="px-4 py-2 rounded-xl border border-slate-600 text-xs text-slate-200 cursor-pointer"
                    >
                      New Code
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="rounded-2xl glass-surface p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-white">My Profile</h2>
                <div className="flex items-center gap-4 pb-2 border-b border-slate-800/70">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                    {profileForm.avatarUrl ? (
                      <img
                        src={profileForm.avatarUrl}
                        alt={profileForm.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UserIcon className="w-6 h-6 text-slate-500" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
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
                          className="px-3 py-1.5 rounded-lg text-xs text-rose-300 border border-rose-500/35 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">JPEG, PNG, or WebP · Max 2 MB</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-300 block">Full Name</label>
                    <input
                      type="text"
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                      className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-300 block">College Name</label>
                    <input
                      type="text"
                      value={profileForm.college}
                      onChange={(e) => setProfileForm((p) => ({ ...p, college: e.target.value }))}
                      className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300 block">Phone Number (optional)</label>
                  <input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300 block">Short Bio</label>
                  <textarea
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
                    className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.showPhone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, showPhone: e.target.checked }))}
                    className="accent-[#B8FF2C]"
                  />
                  Allow buyers to see my phone number on listings where I opt in
                </label>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#B8FF2C] text-[#090D16] text-xs font-semibold cursor-pointer"
                >
                  Save Profile
                </button>
              </form>
            </div>
          )}

          {tab === 'settings' && (
            <div className="rounded-2xl glass-surface p-6 space-y-5">
              <h2 className="font-display text-xl font-semibold text-white">Account Settings</h2>
              <div className="space-y-1 text-sm text-slate-300">
                <p>Account Email: {user.email}</p>
                <p>Role: {user.role === 'admin' ? 'Administrator' : 'Student'}</p>
                <p>Blocked users: {user.blockedUserIds.length}</p>
              </div>
              <p className="text-xs text-slate-400">
                Need to reset your password? Sign out and use &ldquo;Forgot your password?&rdquo; on
                the sign-in screen to issue a secure reset token.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/auth');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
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
