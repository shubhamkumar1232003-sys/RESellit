import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Package, Search, Tag, X } from 'lucide-react';
import { apiRequest, formatCurrency } from '../lib/api';
import { useCampus } from '../lib/campus';
import { useRouter } from '../lib/router';
import type { Category, Product } from '../types';

interface SmartSearchBarProps {
  initialQuery?: string;
  categories?: Category[];
  compact?: boolean;
  onSubmitQuery?: (query: string) => void;
}

export function SmartSearchBar({
  initialQuery = '',
  categories = [],
  compact = false,
  onSubmitQuery,
}: SmartSearchBarProps) {
  const { navigate } = useRouter();
  const { selectedCampus } = useCampus();
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Fetch genuine live suggestions from the backend products database
  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ search: trimmed, limit: '5' });
        if (selectedCampus && selectedCampus !== 'all') {
          params.set('college', selectedCampus);
        }
        const res = await apiRequest<{ products: Product[] }>(`/api/products?${params.toString()}`);
        if (!cancelled) {
          setSuggestions(res.products);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open, selectedCampus]);

  const matchingCategories = query.trim()
    ? categories
        .filter((c) =>
          `${c.name} ${c.slug} ${c.description}`.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .slice(0, 3)
    : categories.slice(0, 4);

  const runSearch = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    setOpen(false);
    if (onSubmitQuery) {
      onSubmitQuery(trimmed);
      return;
    }
    const params = new URLSearchParams();
    if (trimmed) params.set('search', trimmed);
    if (selectedCampus && selectedCampus !== 'all') params.set('college', selectedCampus);
    const qs = params.toString();
    navigate(qs ? `/explore?${qs}` : '/explore');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <form
        onSubmit={handleSubmit}
        role="search"
        className={`flex items-center gap-2 rounded-2xl glass-surface-elevated focus-within:border-[#0D9488] focus-within:ring-2 focus-within:ring-[#0D9488]/22 transition-shadow ${
          compact ? 'px-3 py-1.5' : 'px-3.5 sm:px-4 py-2'
        }`}
      >
        <Search className="w-[18px] h-[18px] text-[#0B3B8C]/75 dark:text-teal-300/80 shrink-0" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search books, notes, laptops, cycles, sellers..."
          aria-label="Search marketplace products"
          className="w-full min-w-0 bg-transparent text-[13.5px] sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none py-1.5"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
              if (onSubmitQuery) onSubmitQuery('');
            }}
            aria-label="Clear search"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          className={`rounded-xl bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_-8px_rgba(11,59,140,0.45)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_16px_-8px_rgba(20,184,166,0.5)] ${
            compact ? 'px-3.5 py-2 text-xs' : 'px-4 sm:px-5 py-2 text-xs sm:text-sm'
          }`}
        >
          Search
        </button>
      </form>

      {/* Live Database Suggestions Dropdown */}
      {open && (query.trim().length >= 2 || matchingCategories.length > 0) && (
        <div
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 rounded-2xl bg-white dark:bg-[#0F172A] glass-layered-floating overflow-hidden"
        >
          {matchingCategories.length > 0 && (
            <div className="p-3 border-b border-slate-100 dark:border-slate-800">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2 px-1">
                {query.trim() ? 'Matching categories' : 'Popular categories'}
              </p>
              <div className="flex flex-wrap gap-2">
                {matchingCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      const p = new URLSearchParams({ category: cat.slug });
                      if (selectedCampus && selectedCampus !== 'all') p.set('college', selectedCampus);
                      navigate(`/explore?${p.toString()}`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {query.trim().length >= 2 && (
            <div className="p-2">
              {loading ? (
                <div className="px-3 py-4 text-xs text-slate-500">Searching listings...</div>
              ) : suggestions.length === 0 ? (
                <div className="px-3 py-4 text-xs text-slate-500">
                  No active listings matched &ldquo;{query.trim()}&rdquo;. Press Search to view all filters.
                </div>
              ) : (
                <div className="space-y-1">
                  {suggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigate(`/products/${item.id}`);
                      }}
                      className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {item.images[0] ? (
                          <img
                            src={item.images[0]}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.categoryName} · {item.college}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#0B3B8C] dark:text-teal-300 tabular-nums shrink-0">
                        {formatCurrency(item.price, item.currency)}
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => runSearch(query)}
                    className="w-full flex items-center justify-center gap-1.5 py-2.5 mt-1 rounded-xl text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    See all results for &ldquo;{query.trim()}&rdquo;
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
