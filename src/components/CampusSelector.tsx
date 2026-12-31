import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, GraduationCap, MapPin, Search, X } from 'lucide-react';
import type { CampusOption } from '../lib/campus';

interface CampusSelectorProps {
  selectedCampus: string;
  campuses: CampusOption[];
  onChange: (campus: string) => void;
  compact?: boolean;
}

export function CampusSelector({
  selectedCampus,
  campuses,
  onChange,
  compact = false,
}: CampusSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const totalListings = useMemo(
    () => campuses.reduce((sum, c) => sum + c.count, 0),
    [campuses],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return campuses;
    return campuses.filter((c) => c.name.toLowerCase().includes(q));
  }, [campuses, query]);

  const activeLabel =
    selectedCampus === 'all'
      ? compact
        ? 'All Campus'
        : 'All Campuses'
      : selectedCampus;

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      if (window.innerWidth >= 640) {
        inputRef.current?.focus();
      }
    }, 60);

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (wrapperRef.current && target && !wrapperRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const pick = (campus: string) => {
    onChange(campus);
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Filter by campus location"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1 rounded-xl transition-all cursor-pointer icon-pop-3d ${
          compact
            ? 'max-w-[92px] px-1.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
            : 'max-w-[210px] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-50/90 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700/80'
        } ${open ? 'ring-2 ring-teal-500/35 border-teal-500/50 dark:border-teal-400/50' : ''}`}
      >
        <MapPin
          className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-teal-600 dark:text-teal-400 shrink-0`}
          aria-hidden="true"
        />
        <span className="truncate">{activeLabel}</span>
        <ChevronDown
          className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-slate-500 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-teal-600 dark:text-teal-400' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="campus-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 top-[56px] sm:hidden z-[55] bg-slate-950/35"
          />
        )}
        {open && (
          <motion.div
            key="campus-panel"
              role="dialog"
              aria-label="Select campus"
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 460, damping: 30, mass: 0.7 }}
              style={{ transformOrigin: 'top center' }}
              className="fixed left-3 right-3 top-[62px] sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-2 sm:w-80 z-[60] rounded-2xl bg-white dark:bg-[#0F172A] glass-layered-floating overflow-hidden"
            >
              {/* Header + Search Input */}
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#131D31] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0B3B8C] dark:text-teal-300">
                    <GraduationCap className="w-3.5 h-3.5" />
                    Select Campus
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close campus selector"
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search your campus..."
                    aria-label="Search your campus"
                    className="w-full rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 pl-9 pr-8 py-2 text-xs sm:text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear campus search"
                      onClick={() => setQuery('')}
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Campus Options List */}
              <div
                role="listbox"
                aria-label="Available campuses"
                className="max-h-72 overflow-y-auto p-1.5 space-y-0.5 bg-white dark:bg-[#0F172A]"
              >
              {/* All Campuses option (shown when search is empty or matches "all") */}
              {(!query.trim() || 'all campuses'.includes(query.trim().toLowerCase())) && (
                <button
                  type="button"
                  role="option"
                  aria-selected={selectedCampus === 'all'}
                  onClick={() => pick('all')}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer menu-pop-3d ${
                    selectedCampus === 'all'
                      ? 'bg-[#0B3B8C]/10 dark:bg-teal-500/15 text-[#0B3B8C] dark:text-teal-200'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        selectedCampus === 'all'
                          ? 'bg-[#0B3B8C] text-white dark:bg-teal-500 dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs sm:text-[13px] font-semibold truncate">
                        All Campuses
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {totalListings} active {totalListings === 1 ? 'ad' : 'ads'}
                      </span>
                    </span>
                  </span>
                  {selectedCampus === 'all' && (
                    <Check className="w-4 h-4 text-[#0B3B8C] dark:text-teal-300 shrink-0" />
                  )}
                </button>
              )}

              {filtered.map((campus) => {
                const isSelected = selectedCampus.toLowerCase() === campus.name.toLowerCase();
                return (
                  <button
                    key={campus.name}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => pick(campus.name)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer menu-pop-3d ${
                      isSelected
                        ? 'bg-[#0B3B8C]/10 dark:bg-teal-500/15 text-[#0B3B8C] dark:text-teal-200'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                            : 'bg-slate-100 dark:bg-slate-800 text-teal-600 dark:text-teal-400'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs sm:text-[13px] font-medium truncate">
                          {campus.name}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {campus.count === 0
                            ? 'Available campus'
                            : `${campus.count} active ${campus.count === 1 ? 'ad' : 'ads'}`}
                        </span>
                      </span>
                    </span>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[#0B3B8C] dark:text-teal-300 shrink-0" />
                    )}
                  </button>
                );
              })}

              {filtered.length === 0 &&
                !(!query.trim() || 'all campuses'.includes(query.trim().toLowerCase())) && (
                  <div className="px-4 py-6 text-center space-y-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      No campus found
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Try searching with a shorter name like &ldquo;IIT&rdquo; or &ldquo;DU&rdquo;.
                    </p>
                  </div>
                )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
