import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiRequest, getApiToken, setApiToken } from './api';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import type {
  Conversation,
  ConversationReadPayload,
  Message,
  NotificationItem,
  SelfUser,
} from '../types';

export interface ToastItem {
  id: string;
  title: string;
  body: string;
  subtitle?: string;
  avatarUrl?: string;
  linkPath?: string;
  kind: 'message' | 'notification' | 'info';
  createdAt: number;
}

interface WsListener {
  onMessage?: (msg: Message) => void;
  onConversationUpdated?: (conv: Conversation) => void;
  onMessagesRead?: (payload: ConversationReadPayload) => void;
  onNotification?: (ntf: NotificationItem) => void;
  onUnreadUpdated?: (counts: { unreadNotifications: number; unreadMessages: number }) => void;
}

interface AuthContextValue {
  user: SelfUser | null;
  token: string | null;
  authLoading: boolean;
  unreadNotifications: number;
  unreadMessages: number;
  lastVerificationCode: string | null;
  realtimeConnected: boolean;
  toasts: ToastItem[];
  browserNotifPermission: NotificationPermission | 'unsupported';
  browserNotifEnabled: boolean;
  dismissToast: (id: string) => void;
  requestBrowserNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  toggleBrowserNotifications: (enabled: boolean) => void;
  setActiveConversationId: (id: string | null) => void;
  setUnreadCounts: (counts: { unreadNotifications?: number; unreadMessages?: number }) => void;
  clearVerificationCode: () => void;
  setSession: (token: string, user: SelfUser, verificationCode?: string | null) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  adjustUnread: (delta: { notifications?: number; messages?: number }) => void;
  subscribeRealtime: (listener: WsListener) => () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const BROWSER_NOTIF_PREF_KEY = 'resellit_browser_notifs';

function getInitialPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function getInitialBrowserNotifEnabled(): boolean {
  try {
    return localStorage.getItem(BROWSER_NOTIF_PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SelfUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [lastVerificationCode, setLastVerificationCode] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(getInitialPermission);
  const [browserNotifEnabled, setBrowserNotifEnabled] = useState<boolean>(
    getInitialBrowserNotifEnabled,
  );

  const listenersRef = useRef<Set<WsListener>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const hasConnectedOnceRef = useRef(false);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const browserPrefRef = useRef(browserNotifEnabled);
  const browserPermRef = useRef(browserNotifPermission);

  useEffect(() => {
    activeUserIdRef.current = user?.id ?? null;
  }, [user?.id]);

  useEffect(() => {
    browserPrefRef.current = browserNotifEnabled;
  }, [browserNotifEnabled]);

  useEffect(() => {
    browserPermRef.current = browserNotifPermission;
  }, [browserNotifPermission]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((item: Omit<ToastItem, 'createdAt'>) => {
    const next: ToastItem = { ...item, createdAt: Date.now() };
    setToasts((prev) => {
      if (prev.some((t) => t.id === next.id)) return prev;
      return [next, ...prev].slice(0, 4);
    });
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== next.id));
    }, 6000);
  }, []);

  const fireBrowserNotification = useCallback(
    (title: string, body: string, linkPath?: string, tag?: string) => {
      if (
        typeof window === 'undefined' ||
        !('Notification' in window) ||
        browserPermRef.current !== 'granted' ||
        !browserPrefRef.current
      ) {
        return;
      }
      try {
        const n = new Notification(title, {
          body,
          tag: tag || title,
          icon: '/icons/icon-192.png?v=2',
          badge: '/icons/icon-96.png?v=2',
        });
        n.onclick = () => {
          window.focus();
          if (linkPath) {
            window.history.pushState({}, '', linkPath);
            window.dispatchEvent(new PopStateEvent('popstate'));
          }
          n.close();
        };
      } catch {
        // Ignore browsers blocking notifications in restricted contexts
      }
    },
    [],
  );

  const requestBrowserNotifications = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserNotifPermission(result);
      if (result === 'granted') {
        setBrowserNotifEnabled(true);
        try {
          localStorage.setItem(BROWSER_NOTIF_PREF_KEY, 'on');
        } catch {
          // ignore
        }
      }
      return result;
    } catch {
      return Notification.permission;
    }
  }, []);

  const toggleBrowserNotifications = useCallback((enabled: boolean) => {
    setBrowserNotifEnabled(enabled);
    try {
      localStorage.setItem(BROWSER_NOTIF_PREF_KEY, enabled ? 'on' : 'off');
    } catch {
      // ignore
    }
  }, []);

  const setActiveConversationId = useCallback((id: string | null) => {
    activeConvIdRef.current = id;
  }, []);

  const setUnreadCounts = useCallback(
    (counts: { unreadNotifications?: number; unreadMessages?: number }) => {
      if (typeof counts.unreadNotifications === 'number') {
        setUnreadNotifications(Math.max(0, counts.unreadNotifications));
      }
      if (typeof counts.unreadMessages === 'number') {
        setUnreadMessages(Math.max(0, counts.unreadMessages));
      }
    },
    [],
  );

  const rememberSeen = (set: Set<string>, id: string): boolean => {
    if (!id) return false;
    if (set.has(id)) return false;
    set.add(id);
    if (set.size > 400) {
      const first = set.values().next().value;
      if (first) set.delete(first);
    }
    return true;
  };

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: SelfUser;
        unreadNotifications: number;
        unreadMessages: number;
        token?: string;
      }>('/api/auth/me');
      if (data.token) {
        setApiToken(data.token);
        setToken(data.token);
      }
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications);
      setUnreadMessages(data.unreadMessages);
    } catch (err) {
      // Only log out when server explicitly rejects credentials (401/403), never on transient network blips
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setApiToken(null);
        setToken(null);
        setUser(null);
        setUnreadNotifications(0);
        setUnreadMessages(0);
      }
    }
  }, []);

  // Automatically restore session from HttpOnly cookie on initial load and every refresh
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest<{
          user: SelfUser;
          unreadNotifications: number;
          unreadMessages: number;
          token?: string;
        }>('/api/auth/me');
        if (!active) return;
        if (data.token) {
          setApiToken(data.token);
          setToken(data.token);
        }
        setUser(data.user);
        setUnreadNotifications(data.unreadNotifications);
        setUnreadMessages(data.unreadMessages);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setApiToken(null);
          setToken(null);
          setUser(null);
          setUnreadNotifications(0);
          setUnreadMessages(0);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setSession = useCallback(
    (nextToken: string, nextUser: SelfUser, verificationCode?: string | null) => {
      seenMessageIdsRef.current.clear();
      seenNotificationIdsRef.current.clear();
      activeConvIdRef.current = null;
      setToasts([]);
      setApiToken(nextToken);
      setToken(nextToken);
      setUser(nextUser);
      setAuthLoading(false);
      if (verificationCode) {
        setLastVerificationCode(verificationCode);
      }
      void refreshProfile();
    },
    [refreshProfile],
  );

  const logout = useCallback(async () => {
    try {
      if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager?.getSubscription();
        if (sub) {
          await apiRequest('/api/push/unsubscribe', {
            method: 'POST',
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        }
      }
    } catch {
      // Proceed with logout even if push cleanup fails
    }
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    try {
      const sb = getSupabaseClient();
      if (sb) {
        await sb.auth.signOut({ scope: 'local' });
      }
    } catch {
      // Ignore browser signout failures
    }
    seenMessageIdsRef.current.clear();
    seenNotificationIdsRef.current.clear();
    activeConvIdRef.current = null;
    hasConnectedOnceRef.current = false;
    setToasts([]);
    setApiToken(null);
    setToken(null);
    setUser(null);
    setUnreadNotifications(0);
    setUnreadMessages(0);
    setRealtimeConnected(false);
    setLastVerificationCode(null);
  }, []);

  const adjustUnread = useCallback((delta: { notifications?: number; messages?: number }) => {
    if (delta.notifications !== undefined) {
      setUnreadNotifications((prev) => Math.max(0, prev + delta.notifications!));
    }
    if (delta.messages !== undefined) {
      setUnreadMessages((prev) => Math.max(0, prev + delta.messages!));
    }
  }, []);

  const subscribeRealtime = useCallback((listener: WsListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const handleIncomingMessage = useCallback(
    (msg: Message) => {
      const currentUserId = activeUserIdRef.current;
      if (!currentUserId) return;
      const isNew = rememberSeen(seenMessageIdsRef.current, msg.id);
      if (!isNew) return;

      const fromOther = msg.senderId !== currentUserId;
      const isViewingThisConv =
        activeConvIdRef.current === msg.conversationId &&
        typeof document !== 'undefined' &&
        !document.hidden;

      if (fromOther && !isViewingThisConv) {
        const senderLabel = msg.senderName || 'New message';
        const linkPath = `/dashboard?tab=messages&conv=${msg.conversationId}`;
        pushToast({
          id: `msg-${msg.id}`,
          title: senderLabel,
          subtitle: msg.productTitle ? `About: ${msg.productTitle}` : undefined,
          body: msg.body.slice(0, 120),
          avatarUrl: msg.senderAvatarUrl || undefined,
          linkPath,
          kind: 'message',
        });
        fireBrowserNotification(
          msg.productTitle ? `${senderLabel} · ${msg.productTitle}` : senderLabel,
          msg.body.slice(0, 120),
          linkPath,
          `conv-${msg.conversationId}`,
        );
      }
      listenersRef.current.forEach((l) => l.onMessage?.(msg));
    },
    [fireBrowserNotification, pushToast],
  );

  const handleIncomingNotification = useCallback(
    (ntf: NotificationItem) => {
      const currentUserId = activeUserIdRef.current;
      if (!currentUserId || ntf.userId !== currentUserId) return;
      const isNew = rememberSeen(seenNotificationIdsRef.current, ntf.id);
      if (!isNew) return;

      if (!ntf.read) {
        setUnreadNotifications((prev) => prev + 1);
      }
      // Avoid duplicate toast/browser alert for message notifications (message:created already pops a richer toast)
      if (ntf.type !== 'message' && !ntf.read) {
        pushToast({
          id: `ntf-${ntf.id}`,
          title: ntf.title,
          body: ntf.body,
          linkPath: ntf.linkPath || '/dashboard?tab=notifications',
          kind: 'notification',
        });
      }
      listenersRef.current.forEach((l) => l.onNotification?.(ntf));
    },
    [pushToast],
  );

  // Connect WebSocket for live messages, read receipts, conversations & notifications
  const authenticatedUserId = user?.id ?? null;
  useEffect(() => {
    if (!authenticatedUserId) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      setRealtimeConnected(false);
      return;
    }

    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      if (cancelled || !activeUserIdRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        attempt = 0;
        setRealtimeConnected(true);
        const currentToken = getApiToken();
        if (currentToken) {
          ws.send(JSON.stringify({ type: 'auth', token: currentToken }));
        }
        // Re-sync authoritative unread counts on reconnect so zero drift happens
        if (hasConnectedOnceRef.current) {
          void apiRequest<{ unreadNotifications: number; unreadMessages: number }>('/api/auth/me')
            .then((d) => {
              if (!cancelled) {
                setUnreadNotifications(d.unreadNotifications);
                setUnreadMessages(d.unreadMessages);
              }
            })
            .catch(() => {});
        }
        hasConnectedOnceRef.current = true;
      });

      ws.addEventListener('message', (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as { event?: string; payload?: unknown };
          if (parsed.event === 'message:created' && parsed.payload) {
            handleIncomingMessage(parsed.payload as Message);
          } else if (parsed.event === 'conversation:updated' && parsed.payload) {
            const conv = parsed.payload as Conversation;
            listenersRef.current.forEach((l) => l.onConversationUpdated?.(conv));
          } else if (parsed.event === 'message:read' && parsed.payload) {
            const payload = parsed.payload as ConversationReadPayload;
            listenersRef.current.forEach((l) => l.onMessagesRead?.(payload));
          } else if (parsed.event === 'notification:created' && parsed.payload) {
            handleIncomingNotification(parsed.payload as NotificationItem);
          } else if (parsed.event === 'unread:updated' && parsed.payload) {
            const counts = parsed.payload as {
              unreadNotifications: number;
              unreadMessages: number;
            };
            setUnreadNotifications(Math.max(0, counts.unreadNotifications));
            setUnreadMessages(Math.max(0, counts.unreadMessages));
            listenersRef.current.forEach((l) => l.onUnreadUpdated?.(counts));
          }
        } catch {
          // Ignore invalid socket frames
        }
      });

      ws.addEventListener('close', () => {
        setRealtimeConnected(false);
        if (!cancelled && activeUserIdRef.current) {
          const delay = Math.min(15_000, 1500 * Math.pow(1.5, attempt));
          attempt += 1;
          reconnectTimerRef.current = window.setTimeout(connect, delay);
        }
      });

      ws.addEventListener('error', () => {
        ws.close();
      });
    };

    connect();
    return () => {
      cancelled = true;
      setRealtimeConnected(false);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [authenticatedUserId, handleIncomingMessage, handleIncomingNotification, token]);

  // Optional Supabase Realtime supplement (deduplicated via seen IDs; runs only when Supabase session exists)
  useEffect(() => {
    if (!authenticatedUserId || !isSupabaseConfigured) return;
    const sb = getSupabaseClient();
    if (!sb) return;
    let channel: ReturnType<typeof sb.channel> | null = null;
    let active = true;

    void sb.auth.getSession().then(({ data }) => {
      if (!active || !data.session?.user || data.session.user.id !== authenticatedUserId) return;
      channel = sb
        .channel(`resellit-ntf-${authenticatedUserId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${authenticatedUserId}`,
          },
          (payload) => {
            const row = payload.new as Record<string, unknown>;
            if (!row?.id || row.user_id !== authenticatedUserId) return;
            handleIncomingNotification({
              id: String(row.id),
              userId: String(row.user_id),
              type: (row.type as NotificationItem['type']) || 'system',
              title: String(row.title || ''),
              body: String(row.body || ''),
              linkPath: String(row.link_path || '/dashboard?tab=notifications'),
              read: Boolean(row.read),
              createdAt: String(row.created_at || new Date().toISOString()),
            });
          },
        )
        .subscribe();
    });

    return () => {
      active = false;
      if (channel) {
        void sb.removeChannel(channel);
      }
    };
  }, [authenticatedUserId, handleIncomingNotification]);

  // Re-sync unread counts when tab regains focus
  useEffect(() => {
    if (!authenticatedUserId) return;
    const onVisibility = () => {
      if (!document.hidden && activeUserIdRef.current) {
        void apiRequest<{ unreadNotifications: number; unreadMessages: number }>('/api/auth/me')
          .then((d) => {
            setUnreadNotifications(d.unreadNotifications);
            setUnreadMessages(d.unreadMessages);
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [authenticatedUserId]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authLoading,
        unreadNotifications,
        unreadMessages,
        lastVerificationCode,
        realtimeConnected,
        toasts,
        browserNotifPermission,
        browserNotifEnabled,
        dismissToast,
        requestBrowserNotifications,
        toggleBrowserNotifications,
        setActiveConversationId,
        setUnreadCounts,
        clearVerificationCode: () => setLastVerificationCode(null),
        setSession,
        logout,
        refreshProfile,
        adjustUnread,
        subscribeRealtime,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
