import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiRequest, getApiToken, setApiToken } from './api';
import type { Message, NotificationItem, SelfUser } from '../types';

interface WsListener {
  onMessage?: (msg: Message) => void;
  onNotification?: (ntf: NotificationItem) => void;
}

interface AuthContextValue {
  user: SelfUser | null;
  token: string | null;
  authLoading: boolean;
  unreadNotifications: number;
  unreadMessages: number;
  lastVerificationCode: string | null;
  clearVerificationCode: () => void;
  setSession: (token: string, user: SelfUser, verificationCode?: string | null) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  adjustUnread: (delta: { notifications?: number; messages?: number }) => void;
  subscribeRealtime: (listener: WsListener) => () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SelfUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [lastVerificationCode, setLastVerificationCode] = useState<string | null>(null);
  const listenersRef = useRef<Set<WsListener>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeUserIdRef.current = user?.id ?? null;
  }, [user?.id]);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: SelfUser;
        unreadNotifications: number;
        unreadMessages: number;
      }>('/api/auth/me');
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications);
      setUnreadMessages(data.unreadMessages);
    } catch {
      setApiToken(null);
      setToken(null);
      setUser(null);
      setUnreadNotifications(0);
      setUnreadMessages(0);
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
        }>('/api/auth/me');
        if (!active) return;
        setUser(data.user);
        setUnreadNotifications(data.unreadNotifications);
        setUnreadMessages(data.unreadMessages);
      } catch {
        if (!active) return;
        setApiToken(null);
        setToken(null);
        setUser(null);
        setUnreadNotifications(0);
        setUnreadMessages(0);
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
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setApiToken(null);
    setToken(null);
    setUser(null);
    setUnreadNotifications(0);
    setUnreadMessages(0);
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

  // Connect WebSocket for live messages & notifications whenever authenticated (works with HttpOnly cookie or bearer token)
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
      return;
    }

    let cancelled = false;
    const connect = () => {
      if (cancelled || !activeUserIdRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        const currentToken = getApiToken();
        if (currentToken) {
          ws.send(JSON.stringify({ type: 'auth', token: currentToken }));
        }
      });

      ws.addEventListener('message', (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as { event?: string; payload?: unknown };
          if (parsed.event === 'message:created' && parsed.payload) {
            const msg = parsed.payload as Message;
            setUnreadMessages((prev) => (msg.senderId !== activeUserIdRef.current ? prev + 1 : prev));
            listenersRef.current.forEach((l) => l.onMessage?.(msg));
          } else if (parsed.event === 'notification:created' && parsed.payload) {
            const ntf = parsed.payload as NotificationItem;
            setUnreadNotifications((prev) => prev + 1);
            listenersRef.current.forEach((l) => l.onNotification?.(ntf));
          }
        } catch {
          // Ignore invalid socket frames
        }
      });

      ws.addEventListener('close', () => {
        if (!cancelled && activeUserIdRef.current) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
        }
      });
    };

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [authenticatedUserId, token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authLoading,
        unreadNotifications,
        unreadMessages,
        lastVerificationCode,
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
