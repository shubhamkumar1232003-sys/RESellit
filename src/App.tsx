import { lazy, Suspense } from 'react';
import { Layout } from './components/Layout';
import { AuthProvider } from './lib/auth';
import { RouterProvider, useRouter } from './lib/router';
import { SiteConfigProvider } from './lib/siteConfig';
import { HomePage } from './pages/HomePage';

const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage })),
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const SellPage = lazy(() => import('./pages/SellPage').then((m) => ({ default: m.SellPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const AboutPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.ContactPage })),
);
const HelpPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.HelpPage })));
const LegalPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.LegalPage })));
const NotFoundPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.NotFoundPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="h-8 w-48 rounded-lg bg-slate-800/80 animate-pulse mb-6" />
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
      <Suspense fallback={<RouteLoadingFallback />}>{content}</Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <SiteConfigProvider>
      <RouterProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </RouterProvider>
    </SiteConfigProvider>
  );
}
