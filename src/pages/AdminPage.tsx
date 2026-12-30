import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AdminCampusesPanel } from '../components/admin/AdminCampusesPanel';
import { AdminCategoriesPanel } from '../components/admin/AdminCategoriesPanel';
import { AdminCmsPanel } from '../components/admin/AdminCmsPanel';
import { AdminDevelopersPanel } from '../components/admin/AdminDevelopersPanel';
import { apiRequest, formatCurrency, formatRelativeTime } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import type {
  AdminActivityLog,
  Product,
  ProductStatus,
  ReportItem,
  SelfUser,
} from '../types';

interface AdminOverview {
  metrics: {
    totalUsers: number;
    totalStudents: number;
    totalProducts: number;
    activeListings: number;
    pendingListings: number;
    soldProducts: number;
    rejectedListings: number;
    openReports: number;
    newRegistrations: number;
    totalConversations: number;
    totalMessages: number;
    inventoryValue: number;
  };
  categoryBreakdown: Array<{ name: string; slug: string; count: number }>;
  recentActivity: AdminActivityLog[];
}

interface AdminUser extends SelfUser {
  listingsCount: number;
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'products'
  | 'categories'
  | 'campuses'
  | 'reports'
  | 'cms'
  | 'developers'
  | 'logs';

export function AdminPage() {
  const { user, authLoading, setSession, logout } = useAuth();
  const { navigate } = useRouter();
  const [adminStatus, setAdminStatus] = useState<{ hasEnvPasscode: boolean; claimed: boolean } | null>(
    null,
  );
  const [claimForm, setClaimForm] = useState({
    fullName: '',
    college: 'RESellit Moderation',
    email: '',
    password: '',
    passcode: '',
  });
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [adminAccessMode, setAdminAccessMode] = useState<'unlock' | 'link'>('unlock');
  const [linkPanelOpen, setLinkPanelOpen] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'suspended' | 'admin'>('all');
  const [productSearch, setProductSearch] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | ProductStatus>('all');
  const [rejectTarget, setRejectTarget] = useState<Product | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setError(null);
    setInfo(msg);
  }, []);
  const notifyError = useCallback((msg: string) => {
    setInfo(null);
    setError(msg);
  }, []);

  useEffect(() => {
    void apiRequest<{ hasEnvPasscode: boolean; claimed: boolean }>('/api/admin/status')
      .then(setAdminStatus)
      .catch(() => {});
  }, []);

  const loadCoreData = useCallback(async () => {
    try {
      const [ov, us, pr, rp, lg] = await Promise.all([
        apiRequest<AdminOverview>('/api/admin/overview'),
        apiRequest<{ users: AdminUser[] }>('/api/admin/users'),
        apiRequest<{ products: Product[] }>('/api/admin/products'),
        apiRequest<{ reports: ReportItem[] }>('/api/admin/reports'),
        apiRequest<{ logs: AdminActivityLog[] }>('/api/admin/activity-logs'),
      ]);
      setOverview(ov);
      setUsers(us.users);
      setProducts(pr.products);
      setReports(rp.reports);
      setLogs(lg.logs);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to load admin console.');
    }
  }, [notifyError]);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    void loadCoreData();
  }, [user, loadCoreData]);

  const handleClaim = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<{ token: string; user: SelfUser }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify(claimForm),
      });
      setSession(res.token, res.user);
      setAdminStatus((prev) => ({
        hasEnvPasscode: prev?.hasEnvPasscode ?? false,
        claimed: true,
      }));
      setLinkPanelOpen(false);
      notify('Administrator email & password linked permanently in Supabase.');
      void loadCoreData();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not claim admin access.');
    }
  };

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<{ token: string; user: SelfUser }>('/api/admin/unlock', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setSession(res.token, res.user);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Invalid passcode.');
    }
  };

  const updateProductStatus = async (
    productId: string,
    status: ProductStatus,
    extra: { rejectionReason?: string; isFeatured?: boolean } = {},
  ) => {
    try {
      const res = await apiRequest<{ product: Product }>(
        `/api/admin/products/${productId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, ...extra }),
        },
      );
      setProducts((prev) => prev.map((x) => (x.id === productId ? res.product : x)));
      notify(`Listing updated to ${status}.`);
      void loadCoreData();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to update product.');
    }
  };

  const handleModerateReport = async (
    r: ReportItem,
    status: 'reviewed' | 'resolved' | 'dismissed',
    moderationAction?: 'remove_product' | 'suspend_user',
  ) => {
    try {
      await apiRequest(`/api/admin/reports/${r.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          moderationAction,
          resolutionNote: reportNotes[r.id] || '',
        }),
      });
      notify(
        moderationAction
          ? `Report ${status} and action "${moderationAction}" applied.`
          : `Report marked as ${status}.`,
      );
      await loadCoreData();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Moderation update failed.');
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <div className="h-8 w-64 rounded-lg bg-slate-200/80 dark:bg-slate-800/80 animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl glass-surface animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (user?.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl glass-surface-elevated p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-accent">
            <ShieldCheck className="w-5 h-5" />
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Super Admin Access</h1>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {adminStatus?.hasEnvPasscode ? (
            <div className="space-y-4">
              {!adminStatus.claimed && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    aria-pressed={adminAccessMode === 'unlock'}
                    onClick={() => {
                      setAdminAccessMode('unlock');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      adminAccessMode === 'unlock'
                        ? 'bg-accent'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Passcode Unlock
                  </button>
                  <button
                    type="button"
                    aria-pressed={adminAccessMode === 'link'}
                    onClick={() => {
                      setAdminAccessMode('link');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      adminAccessMode === 'link'
                        ? 'bg-accent'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Link Email &amp; Password
                  </button>
                </div>
              )}

              {adminAccessMode === 'link' && !adminStatus.claimed ? (
                <form onSubmit={handleClaim} className="space-y-3.5">
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Verify your server <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">ADMIN_PASSCODE</span> once to permanently link your own Email &amp; Password as Super Admin in Supabase. After this, you can sign in normally on the Sign In page.
                  </p>
                  <div className="relative">
                    <input
                      required
                      type={showPasscode ? 'text' : 'password'}
                      value={claimForm.passcode}
                      onChange={(e) => setClaimForm((f) => ({ ...f, passcode: e.target.value }))}
                      placeholder="Server ADMIN_PASSCODE"
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((v) => !v)}
                      aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                      className="no-3d-lift absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <input
                    required
                    type="text"
                    value={claimForm.fullName}
                    onChange={(e) => setClaimForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="Admin full name"
                    className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                  <input
                    required
                    type="email"
                    value={claimForm.email}
                    onChange={(e) => setClaimForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="Your Admin Email (e.g. Gmail)"
                    className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={claimForm.password}
                    onChange={(e) => setClaimForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Account password (min 8 chars)"
                    className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
                  >
                    Link &amp; Open Admin Console
                  </button>
                </form>
              ) : (
                <form onSubmit={handleUnlock} className="space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Enter your server <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">ADMIN_PASSCODE</span> secret (not your student email/password). To use Email &amp; Password login instead, switch to <span className="font-semibold text-slate-900 dark:text-slate-200">Link Email &amp; Password</span> above.
                  </p>
                  <div className="relative">
                    <input
                      required
                      type={showPasscode ? 'text' : 'password'}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Server ADMIN_PASSCODE"
                      className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((v) => !v)}
                      aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                      className="no-3d-lift absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
                  >
                    Unlock Admin Console
                  </button>
                </form>
              )}
            </div>
          ) : adminStatus && !adminStatus.claimed ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                First-run setup: claim the sole administrator account for this RESellit instance.
                Once claimed, this bootstrap form locks permanently.
              </p>
              <input
                required
                type="text"
                value={claimForm.fullName}
                onChange={(e) => setClaimForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Admin full name"
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                required
                type="email"
                value={claimForm.email}
                onChange={(e) => setClaimForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="Admin email"
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                required
                type="password"
                minLength={8}
                value={claimForm.password}
                onChange={(e) => setClaimForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Choose password (min 8 characters)"
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
              >
                Claim Admin Account
              </button>
            </form>
          ) : user ? (
            <div className="space-y-4">
              <p className="text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                You are currently signed in as <span className="font-semibold text-slate-900 dark:text-white">{user.email}</span> (Student account).
                Please sign out and sign in with your administrator account to access Super Admin controls.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/auth?next=/admin');
                }}
                className="w-full py-2.5 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
              >
                Sign Out &amp; Sign In as Admin
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Sign in with your administrator account to access moderation, analytics, CMS, and
                developer profile controls. Privileges are verified strictly on the server.
              </p>
              <button
                type="button"
                onClick={() => navigate('/auth?next=/admin')}
                className="w-full py-2.5 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
              >
                Go to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.college.toLowerCase().includes(q);
    if (!matchesQ) return false;
    if (userFilter === 'suspended') return u.suspended;
    if (userFilter === 'active') return !u.suspended;
    if (userFilter === 'admin') return u.role === 'admin';
    return true;
  });

  const filteredProducts = products.filter((p) => {
    const q = productSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.seller.fullName.toLowerCase().includes(q) ||
      p.categoryName.toLowerCase().includes(q);
    const matchesStatus = productStatusFilter === 'all' || p.status === productStatusFilter;
    return matchesQ && matchesStatus;
  });

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'users', label: 'Users' },
    { id: 'products', label: 'Products' },
    { id: 'categories', label: 'Categories' },
    { id: 'campuses', label: 'Campuses' },
    { id: 'reports', label: 'Reports' },
    { id: 'cms', label: 'Website CMS' },
    { id: 'developers', label: 'Developer Profile' },
    { id: 'logs', label: 'Activity Logs' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-7">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">RESellit Super Admin</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Server-verified RBAC console for marketplace moderation, analytics, CMS, and INR settings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/sell')}
          className="self-start lg:self-auto px-4 py-2 rounded-xl text-xs font-semibold bg-accent inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Listing
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex overflow-x-auto lg:flex-wrap gap-1.5 bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 rounded-xl p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => {
              setTab(item.id);
              setError(null);
              setInfo(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === item.id ? 'bg-accent font-semibold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {info && (
        <div className="rounded-xl border border-[#B8FF2C]/40 bg-[#B8FF2C]/10 p-3 text-sm text-slate-900 dark:text-[#E5FFB0] flex items-center justify-between">
          <span>{info}</span>
          <button type="button" onClick={() => setInfo(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-200 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {adminStatus && !adminStatus.claimed && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong className="block text-sm font-semibold text-slate-900 dark:text-white">
                Permanent Admin Email &amp; Password abhi link nahi hai
              </strong>
              Abhi aap temporary passcode session par hain. Apna Gmail aur password ek baar link kar dein taaki hamesha normal login kaam kare.
            </div>
            <button
              type="button"
              onClick={() => setLinkPanelOpen((v) => !v)}
              className="self-start sm:self-auto px-4 py-2 rounded-xl text-xs font-semibold bg-accent whitespace-nowrap shrink-0 cursor-pointer"
            >
              {linkPanelOpen ? 'Close Form' : 'Set Admin Email & Password'}
            </button>
          </div>
          {linkPanelOpen && (
            <form onSubmit={handleClaim} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-amber-500/30">
              <input
                required
                type={showPasscode ? 'text' : 'password'}
                value={claimForm.passcode}
                onChange={(e) => setClaimForm((f) => ({ ...f, passcode: e.target.value }))}
                placeholder="Server ADMIN_PASSCODE"
                className="rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                required
                type="text"
                value={claimForm.fullName}
                onChange={(e) => setClaimForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Admin full name"
                className="rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                required
                type="email"
                value={claimForm.email}
                onChange={(e) => setClaimForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="Your Email (e.g. Gmail)"
                className="rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                required
                type="password"
                minLength={8}
                value={claimForm.password}
                onChange={(e) => setClaimForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="New Admin Password (8+ chars)"
                className="rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-accent text-xs font-semibold cursor-pointer"
                >
                  Save Permanent Admin Account
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  className="text-xs text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showPasscode ? 'Hide Passcode' : 'Show Passcode'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Overview */}
      {tab === 'overview' && overview && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Students', value: overview.metrics.totalStudents },
              { label: 'Total Products', value: overview.metrics.totalProducts },
              { label: 'Active Listings', value: overview.metrics.activeListings },
              { label: 'Pending Approval', value: overview.metrics.pendingListings },
              { label: 'Sold Products', value: overview.metrics.soldProducts },
              { label: 'Rejected Listings', value: overview.metrics.rejectedListings },
              { label: 'Open Reports', value: overview.metrics.openReports },
              { label: 'New Users (7d)', value: overview.metrics.newRegistrations },
            ].map((m) => (
              <div key={m.label} className="rounded-2xl glass-surface p-5">
                <p className="text-xs text-slate-600 dark:text-slate-400">{m.label}</p>
                <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                  {m.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-2xl glass-surface p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Active Listings by Category
                </h2>
                <span className="font-mono text-xs text-accent tabular-nums">
                  Inventory: {formatCurrency(overview.metrics.inventoryValue)}
                </span>
              </div>
              <div className="space-y-3">
                {overview.categoryBreakdown.map((cat) => {
                  const max = Math.max(1, ...overview.categoryBreakdown.map((c) => c.count));
                  const pct = Math.round((cat.count / max) * 100);
                  return (
                    <div key={cat.slug} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300">{cat.name}</span>
                        <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">{cat.count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl glass-surface p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <Activity className="w-4 h-4 text-accent" /> Recent Activity
              </h2>
              {overview.recentActivity.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">No admin actions recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {overview.recentActivity.slice(0, 6).map((a) => (
                    <div key={a.id} className="border-b border-slate-200/70 dark:border-slate-800/70 pb-2.5 last:border-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-white">{a.action}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">{a.details}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {a.adminName} · {formatRelativeTime(a.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Users */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name, email, or college..."
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value as typeof userFilter)}
              className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="all">All Users</option>
              <option value="active">Active Only</option>
              <option value="suspended">Suspended Only</option>
              <option value="admin">Admins Only</option>
            </select>
            <button
              type="button"
              onClick={() => void loadCoreData()}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#0C1220] text-sm text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
            <span>
              Total: <strong className="text-slate-900 dark:text-white font-mono">{users.length}</strong>
            </span>
            <span>
              Students:{' '}
              <strong className="text-accent font-mono">
                {users.filter((u) => u.role === 'student').length}
              </strong>
            </span>
            <span>
              Admins:{' '}
              <strong className="text-slate-900 dark:text-white font-mono">
                {users.filter((u) => u.role === 'admin').length}
              </strong>
            </span>
            <span>
              Showing: <strong className="text-slate-900 dark:text-white font-mono">{filteredUsers.length}</strong>
            </span>
          </div>

          <div className="rounded-2xl glass-surface overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Name</th>
                  <th className="px-5 py-3.5 font-medium">College</th>
                  <th className="px-5 py-3.5 font-medium">Role</th>
                  <th className="px-5 py-3.5 font-medium">Listings</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3.5 text-slate-900 dark:text-white font-medium">
                      <p>
                        {u.fullName}{' '}
                        {u.isDemo && <span className="text-xs text-indigo-700 dark:text-indigo-300">(Demo)</span>}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-normal">{u.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">{u.college}</td>
                    <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300 capitalize">{u.role}</td>
                    <td className="px-5 py-3.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {u.listingsCount}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <span className={u.suspended ? 'text-rose-700 dark:text-rose-300' : 'text-accent'}>
                        {u.suspended ? 'Suspended' : 'Active'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {u.id !== user.id && (
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await apiRequest<{ user: SelfUser }>(
                                  `/api/admin/users/${u.id}`,
                                  {
                                    method: 'PATCH',
                                    body: JSON.stringify({ suspended: !u.suspended }),
                                  },
                                );
                                setUsers((prev) =>
                                  prev.map((item) =>
                                    item.id === u.id ? { ...item, ...res.user } : item,
                                  ),
                                );
                                notify(
                                  res.user.suspended
                                    ? `${u.fullName} suspended.`
                                    : `${u.fullName} reactivated.`,
                                );
                              } catch (err) {
                                notifyError(err instanceof Error ? err.message : 'Action failed.');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {u.suspended ? 'Reactivate' : 'Suspend'}
                          </button>
                          {u.role !== 'admin' && (
                            confirmDeleteUserId === u.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingUserId === u.id}
                                  onClick={async () => {
                                    setDeletingUserId(u.id);
                                    try {
                                      await apiRequest(`/api/admin/users/${u.id}`, {
                                        method: 'DELETE',
                                      });
                                      setUsers((prev) => prev.filter((item) => item.id !== u.id));
                                      setConfirmDeleteUserId(null);
                                      notify(`Deleted ${u.fullName} permanently.`);
                                      void loadCoreData();
                                    } catch (err) {
                                      notifyError(err instanceof Error ? err.message : 'Delete failed.');
                                    } finally {
                                      setDeletingUserId(null);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-500 text-white hover:bg-rose-600 disabled:opacity-60 cursor-pointer"
                                >
                                  {deletingUserId === u.id ? 'Deleting...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(u.id)}
                                title={`Delete ${u.fullName}`}
                                className="px-2.5 py-1.5 rounded-lg text-xs border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Products */}
      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search listings, sellers, or categories..."
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={productStatusFilter}
              onChange={(e) => setProductStatusFilter(e.target.value as typeof productStatusFilter)}
              className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="active">Active</option>
              <option value="rejected">Rejected</option>
              <option value="sold">Sold</option>
              <option value="archived">Archived</option>
              <option value="removed">Removed</option>
            </select>
          </div>

          <div className="rounded-2xl glass-surface overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Listing</th>
                  <th className="px-5 py-3.5 font-medium">Seller</th>
                  <th className="px-5 py-3.5 font-medium">Price</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredProducts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3.5 text-slate-900 dark:text-white font-medium max-w-xs">
                      <p className="truncate">{p.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-normal">
                        {p.categoryName} {p.isFeatured ? '· Featured' : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">{p.seller.fullName}</td>
                    <td className="px-5 py-3.5 font-mono tabular-nums text-accent">
                      {formatCurrency(p.price, p.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-xs capitalize text-slate-700 dark:text-slate-300">{p.status}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex justify-end items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          title={p.isFeatured ? 'Remove from featured' : 'Feature on homepage'}
                          onClick={() =>
                            updateProductStatus(p.id, p.status, { isFeatured: !p.isFeatured })
                          }
                          className={`p-1.5 rounded-lg border cursor-pointer ${
                            p.isFeatured
                              ? 'border-[#B8FF2C]/60 text-accent bg-[#B8FF2C]/10'
                              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" fill={p.isFeatured ? 'currentColor' : 'none'} />
                        </button>
                        {p.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => updateProductStatus(p.id, 'active')}
                            title="Approve / Activate"
                            className="p-1.5 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {p.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(p);
                              setRejectReason(p.rejectionReason || '');
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs border border-amber-500/40 text-amber-900 dark:text-amber-200 hover:bg-amber-500/10 cursor-pointer"
                          >
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/sell?edit=${p.id}`)}
                          title="Edit listing"
                          className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateProductStatus(p.id, p.status === 'archived' ? 'active' : 'archived')
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {p.status === 'archived' ? 'Unarchive' : 'Archive'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/products/${p.id}`, { method: 'DELETE' });
                            setProducts((prev) => prev.filter((x) => x.id !== p.id));
                            notify('Listing deleted permanently.');
                            void loadCoreData();
                          }}
                          aria-label="Delete listing permanently"
                          className="p-1.5 rounded-lg border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Categories */}
      {tab === 'categories' && <AdminCategoriesPanel onNotify={notify} onError={notifyError} />}

      {/* Reports */}
      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-2xl glass-surface p-10 text-center text-sm text-slate-600 dark:text-slate-400">
              No moderation reports submitted yet.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="rounded-2xl glass-surface p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {r.reason} ·{' '}
                      <span className="text-slate-600 dark:text-slate-400 font-normal">{r.targetLabel}</span>
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Reported by {r.reporterName} · Status:{' '}
                      <span className="capitalize text-slate-200">{r.status}</span>
                    </p>
                    {r.details && <p className="text-xs text-slate-700 dark:text-slate-300">{r.details}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleModerateReport(r, 'resolved')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-accent cursor-pointer"
                    >
                      Resolve
                    </button>
                    {r.targetType === 'product' && (
                      <button
                        type="button"
                        onClick={() => handleModerateReport(r, 'resolved', 'remove_product')}
                        className="px-3 py-1.5 rounded-lg text-xs border border-rose-500/40 text-rose-800 dark:text-rose-200 hover:bg-rose-500/15 cursor-pointer"
                      >
                        Remove Product
                      </button>
                    )}
                    {r.targetType === 'user' && (
                      <button
                        type="button"
                        onClick={() => handleModerateReport(r, 'resolved', 'suspend_user')}
                        className="px-3 py-1.5 rounded-lg text-xs border border-rose-500/40 text-rose-800 dark:text-rose-200 hover:bg-rose-500/15 cursor-pointer"
                      >
                        Suspend User
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleModerateReport(r, 'dismissed')}
                      className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Optional resolution note..."
                  value={reportNotes[r.id] ?? r.resolutionNote ?? ''}
                  onChange={(e) =>
                    setReportNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                  }
                  className="w-full rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            ))
          )}
        </div>
      )}

      {/* Campuses */}
      {tab === 'campuses' && <AdminCampusesPanel onNotify={notify} onError={notifyError} />}

      {/* Website CMS */}
      {tab === 'cms' && <AdminCmsPanel onNotify={notify} onError={notifyError} />}

      {/* Developer Profiles */}
      {tab === 'developers' && <AdminDevelopersPanel onNotify={notify} onError={notifyError} />}

      {/* Activity Logs */}
      {tab === 'logs' && (
        <div className="rounded-2xl glass-surface overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3.5 font-medium">Action</th>
                <th className="px-5 py-3.5 font-medium">Details</th>
                <th className="px-5 py-3.5 font-medium">Admin</th>
                <th className="px-5 py-3.5 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-600 dark:text-slate-400">
                    No activity logs recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-3 text-xs font-mono text-accent">{l.action}</td>
                    <td className="px-5 py-3 text-xs text-slate-700 dark:text-slate-300">{l.details}</td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">{l.adminName}</td>
                    <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatRelativeTime(l.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl glass-surface-elevated p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Reject Listing</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Provide a clear reason for rejecting &ldquo;{rejectTarget.title}&rdquo;. The seller
              will receive this note in their dashboard.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Photos are blurry or item violates campus guidelines."
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 p-3 text-sm text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = rejectTarget;
                  setRejectTarget(null);
                  await updateProductStatus(target.id, 'rejected', {
                    rejectionReason: rejectReason.trim() || 'Policy review',
                  });
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-500 text-white hover:bg-rose-400 cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
