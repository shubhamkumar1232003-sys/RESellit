import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { GraduationCap, MapPin, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useCampus } from '../../lib/campus';

interface AdminCampusEntry {
  name: string;
  count: number;
  source: 'managed' | 'listing';
  hidden: boolean;
}

interface Props {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminCampusesPanel({ onNotify, onError }: Props) {
  const { refreshCampuses } = useCampus();
  const [campuses, setCampuses] = useState<AdminCampusEntry[]>([]);
  const [totalVisible, setTotalVisible] = useState(0);
  const [loading, setLoading] = useState(true);
  const [newCampusName, setNewCampusName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyName, setBusyName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadCampuses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ campuses: AdminCampusEntry[]; totalVisible: number }>(
        '/api/admin/campuses',
      );
      setCampuses(res.campuses || []);
      setTotalVisible(res.totalVisible ?? 0);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load campuses.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadCampuses();
  }, [loadCampuses]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCampusName.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2) {
      onError('Please enter a valid campus or college name (at least 2 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ campuses: AdminCampusEntry[]; totalVisible: number }>(
        '/api/admin/campuses',
        {
          method: 'POST',
          body: JSON.stringify({ name: trimmed }),
        },
      );
      setCampuses(res.campuses || []);
      setTotalVisible(res.totalVisible ?? 0);
      setNewCampusName('');
      await refreshCampuses();
      onNotify(`"${trimmed}" is now live in the All Campuses selector.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add campus.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (name: string) => {
    setBusyName(name);
    try {
      const res = await apiRequest<{ campuses: AdminCampusEntry[]; totalVisible: number }>(
        '/api/admin/campuses',
        {
          method: 'DELETE',
          body: JSON.stringify({ name }),
        },
      );
      setCampuses(res.campuses || []);
      setTotalVisible(res.totalVisible ?? 0);
      await refreshCampuses();
      onNotify(`"${name}" removed from the All Campuses selector.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove campus.');
    } finally {
      setBusyName(null);
    }
  };

  const handleRestore = async (name: string) => {
    setBusyName(name);
    try {
      const res = await apiRequest<{ campuses: AdminCampusEntry[]; totalVisible: number }>(
        '/api/admin/campuses',
        {
          method: 'POST',
          body: JSON.stringify({ name }),
        },
      );
      setCampuses(res.campuses || []);
      setTotalVisible(res.totalVisible ?? 0);
      await refreshCampuses();
      onNotify(`"${name}" restored to the All Campuses selector.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to restore campus.');
    } finally {
      setBusyName(null);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? campuses.filter((c) => c.name.toLowerCase().includes(q))
    : campuses;

  return (
    <div className="space-y-6">
      {/* Add Campus Card */}
      <div className="rounded-2xl glass-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              Manage Campuses &amp; Colleges
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Add or remove colleges displayed in the top &ldquo;All Campuses&rdquo; dropdown. Removing a listing-based campus hides it from the selector without deleting students&apos; ads.
            </p>
          </div>
          <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-700 dark:text-teal-300 tabular-nums whitespace-nowrap">
            {totalVisible} active {totalVisible === 1 ? 'campus' : 'campuses'}
          </span>
        </div>

        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <MapPin className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={newCampusName}
              onChange={(e) => setNewCampusName(e.target.value)}
              maxLength={120}
              placeholder="e.g., IIT Delhi, NIT Trichy, DU North Campus..."
              className="w-full rounded-xl bg-slate-50 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-60 whitespace-nowrap cursor-pointer icon-pop-3d"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            {submitting ? 'Adding...' : 'Add Campus'}
          </button>
        </form>
      </div>

      {/* Campus List */}
      <div className="rounded-2xl glass-surface overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            All Campuses ({filtered.length})
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search campuses..."
              className="w-full rounded-xl bg-slate-50 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-700 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading campuses...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {q ? `No campus matches "${searchQuery}".` : 'No campuses yet. Add your first college above.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {filtered.map((c) => {
              const isBusy = busyName === c.name;
              return (
                <li
                  key={c.name}
                  className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 transition-colors ${
                    c.hidden
                      ? 'bg-slate-50/80 dark:bg-slate-900/40 opacity-75'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        c.hidden
                          ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-500'
                          : 'bg-[#0B3B8C]/10 dark:bg-teal-500/15 text-[#0B3B8C] dark:text-teal-300'
                      }`}
                    >
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate ${
                          c.hidden
                            ? 'text-slate-500 line-through'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {c.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {c.count} active {c.count === 1 ? 'listing' : 'listings'} ·{' '}
                        {c.source === 'managed' ? 'Admin Added' : 'From Listings'}
                        {c.hidden ? ' · Hidden' : ''}
                      </p>
                    </div>
                  </div>

                  {c.hidden ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRestore(c.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 disabled:opacity-60 cursor-pointer shrink-0 icon-pop-3d"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {isBusy ? 'Restoring...' : 'Restore'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRemove(c.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-900/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60 cursor-pointer shrink-0 icon-pop-3d"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {isBusy ? 'Removing...' : 'Remove'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
