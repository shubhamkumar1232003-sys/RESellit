import { Component, lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { Layout } from './components/Layout';
import { StartupSplash } from './components/StartupSplash';
import { AuthProvider } from './lib/auth';
import { CampusProvider } from './lib/campus';
import { PWAProvider } from './lib/pwa';
import { RouterProvider, useRouter } from './lib/router';
import { SiteConfigProvider } from './lib/siteConfig';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|does not provide an export/i.test(
    msg,
  );
}

function reloadOnceForStaleChunk(): boolean {
  try {
    const key = 'resellit_chunk_reload_at';
    const last = Number(sessionStorage.getItem(key) || '0');
    if (Date.now() - last < 15_000) return false;
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

function lazyWithRetry<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(() =>
    factory().catch((err) => {
      if (isChunkLoadError(err) && reloadOnceForStaleChunk()) {
        return new Promise<{ default: T }>(() => {});
      }
      throw err;
    }),
  );
}

interface RouteErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Could not load this page.' };
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error)) {
      reloadOnceForStaleChunk();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Page updated — please refresh
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            A newer version of RESellit is ready. Reload to continue cleanly.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const ExplorePage = lazyWithRetry(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage })),
);
const ProductDetailPage = lazyWithRetry(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const SellPage = lazyWithRetry(() =>
  import('./pages/SellPage').then((m) => ({ default: m.SellPage })),
);
const DashboardPage = lazyWithRetry(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AdminPage = lazyWithRetry(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const AboutPage = lazyWithRetry(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazyWithRetry(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.ContactPage })),
);
const HelpPage = lazyWithRetry(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.HelpPage })),
);
const LegalPage = lazyWithRetry(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.LegalPage })),
);
const NotFoundPage = lazyWithRetry(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.NotFoundPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="h-8 w-48 rounded-lg bg-slate-200/80 dark:bg-slate-800/80 animate-pulse mb-6" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-64 rounded-2xl glass-surface animate-pulse" />
        ))}
      </div>
    </div>
  );
}

function AppRoutes() {
  const { path } = useRouter();
  const normalized = path === '/' ? '/' : path.replace(/\/+$/, '');

  let content = <NotFoundPage />;
  if (normalized === '/') {
    content = <HomePage />;
  } else if (normalized === '/explore') {
    content = <ExplorePage />;
  } else if (normalized.startsWith('/products/')) {
    const id = normalized.slice('/products/'.length);
    content = id ? <ProductDetailPage productId={id} /> : <NotFoundPage />;
  } else if (normalized === '/sell') {
    content = <SellPage />;
  } else if (normalized === '/auth') {
    content = <AuthPage />;
  } else if (normalized === '/chats') {
    content = <DashboardPage standaloneTab="messages" />;
  } else if (normalized === '/my-ads') {
    content = <DashboardPage standaloneTab="listings" />;
  } else if (normalized === '/account') {
    content = <DashboardPage standaloneTab="profile" />;
  } else if (normalized === '/settings') {
    content = <DashboardPage standaloneTab="settings" />;
  } else if (normalized === '/wishlist') {
    content = <DashboardPage standaloneTab="wishlist" />;
  } else if (normalized === '/notifications') {
    content = <DashboardPage standaloneTab="notifications" />;
  } else if (normalized === '/dashboard') {
    content = <DashboardPage />;
  } else if (normalized === '/admin') {
    content = <AdminPage />;
  } else if (normalized === '/about') {
    content = <AboutPage />;
  } else if (normalized === '/contact') {
    content = <ContactPage />;
  } else if (normalized === '/help') {
    content = <HelpPage />;
  } else if (normalized === '/privacy') {
    content = <LegalPage type="privacy" />;
  } else if (normalized === '/terms') {
    content = <LegalPage type="terms" />;
  }

  return (
    <Layout>
      <RouteErrorBoundary>
        <Suspense fallback={<RouteLoadingFallback />}>{content}</Suspense>
      </RouteErrorBoundary>
    </Layout>
  );
}

export default function App() {
  return (
    <SiteConfigProvider>
      <StartupSplash />
      <RouterProvider>
        <CampusProvider>
          <PWAProvider>
            <AuthProvider>
              <AppRoutes />
            </AuthProvider>
          </PWAProvider>
        </CampusProvider>
      </RouterProvider>
    </SiteConfigProvider>
  );
}

