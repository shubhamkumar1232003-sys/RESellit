import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

interface RouterContextValue {
  path: string;
  search: string;
  hash: string;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [locationState, setLocationState] = useState(() => ({
    path: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || '',
  }));

  useEffect(() => {
    const sync = () => {
      setLocationState({
        path: window.location.pathname || '/',
        search: window.location.search || '',
        hash: window.location.hash || '',
      });
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const url = new URL(to, window.location.origin);
    const samePath = (url.pathname || '/') === (window.location.pathname || '/');
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (options?.replace) {
      window.history.replaceState({}, '', nextUrl);
    } else {
      window.history.pushState({}, '', nextUrl);
    }
    setLocationState({
      path: url.pathname || '/',
      search: url.search || '',
      hash: url.hash || '',
    });

    if (url.hash) {
      const targetId = url.hash.slice(1);
      const scrollToTarget = () => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      if (samePath) {
        scrollToTarget();
      } else {
        window.setTimeout(scrollToTarget, 80);
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  return (
    <RouterContext.Provider value={{ ...locationState, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}
