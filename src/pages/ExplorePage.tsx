import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { apiRequest } from '../lib/api';
import { useRouter } from '../lib/router';
import type { Category, Product } from '../types';

export function ExplorePage() {
  const { search, navigate } = useRouter();
  const params = new URLSearchParams(search);

  const [query, setQuery] = useState(params.get('search') || '');
  const [category, setCategory] = useState(params.get('category') || 'all');
  const [condition, setCondition] = useState(params.get('condition') || 'all');
  const [sort, setSort] = useState(params.get('sort') || 'newest');
  const [minPrice, setMinPrice] = useState(params.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(params.get('maxPrice') || '');
  const [page, setPage] = useState(Number(params.get('page') || 1) || 1);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    void apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const p = new URLSearchParams(search);
    setQuery(p.get('search') || '');
    setCategory(p.get('category') || 'all');
    setCondition(p.get('condition') || 'all');
    setSort(p.get('sort') || 'newest');
    setMinPrice(p.get('minPrice') || '');
    setMaxPrice(p.get('maxPrice') || '');
    setPage(Number(p.get('page') || 1) || 1);
  }, [search]);

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (query.trim()) nextParams.set('search', query.trim());
    if (category !== 'all') nextParams.set('category', category);
    if (condition !== 'all') nextParams.set('condition', condition);
    if (sort !== 'newest') nextParams.set('sort', sort);
    if (minPrice) nextParams.set('minPrice', minPrice);
    if (maxPrice) nextParams.set('maxPrice', maxPrice);
    if (page > 1) nextParams.set('page', String(page));

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{
          products: Product[];
          pagination: { total: number; totalPages: number };
        }>(`/api/products?${nextParams.toString()}&limit=9`);
        setProducts(res.products);
        setTotalCount(res.pagination.total);
        setTotalPages(res.pagination.totalPages);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load products.');
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [query, category, condition, sort, minPrice, maxPrice, page]);

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setCondition('all');
    setSort('newest');
    setMinPrice('');
    setMaxPrice('');
    setPage(1);
    navigate('/explore', { replace: true });
  };

  const priceRangeInvalid =
    minPrice.trim() !== '' &&
    maxPrice.trim() !== '' &&
    Number.isFinite(Number(minPrice)) &&
    Number.isFinite(Number(maxPrice)) &&
    Number(minPrice) > Number(maxPrice);

  const activeCategoryName =
    category !== 'all' ? categories.find((c) => c.slug === category)?.name || category : null;

  const activeChips: { key: string; label: string; onClear: () => void }[] = [];
  if (query.trim()) {
    activeChips.push({
      key: 'query',
      label: `"${query.trim()}"`,
      onClear: () => {
        setQuery('');
        setPage(1);
      },
    });
  }
  if (activeCategoryName) {
    activeChips.push({
      key: 'category',
      label: activeCategoryName,
      onClear: () => {
        setCategory('all');
        setPage(1);
      },
    });
  }
  if (condition !== 'all') {
    activeChips.push({
      key: 'condition',
      label: `Condition: ${condition}`,
      onClear: () => {
        setCondition('all');
        setPage(1);
      },
    });
  }
  if (minPrice.trim()) {
    activeChips.push({
      key: 'minPrice',
      label: `Min ₹${minPrice}`,
      onClear: () => {
        setMinPrice('');
        setPage(1);
      },
    });
  }
  if (maxPrice.trim()) {
    activeChips.push({
      key: 'maxPrice',
      label: `Max ₹${maxPrice}`,
      onClear: () => {
        setMaxPrice('');
        setPage(1);
      },
    });
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            Explore Marketplace
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Search textbooks, laptops, notes, audio gear, and hostel essentials from students.
          </p>
        </div>
        <p className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          {totalCount} {totalCount === 1 ? 'listing' : 'listings'} found
        </p>
      </div>

      {/* Search & Primary Sort Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search products, courses, colleges, or locations..."
            className="w-full pl-11 pr-4 py-3 rounded-xl bg-white dark:bg-[#111827] border border-slate-300/70 dark:border-slate-700/70 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-[#B8FF2C] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="px-4 py-3 rounded-xl bg-white dark:bg-[#111827] border border-slate-300/70 dark:border-slate-700/70 text-sm text-slate-900 dark:text-slate-200 focus:border-[#B8FF2C] focus:outline-none"
          >
            <option value="newest">Newest First</option>
            <option value="popular">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <button
            type="button"
            aria-pressed={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden px-4 py-3 rounded-xl bg-white dark:bg-[#111827] border border-slate-300/70 dark:border-slate-700/70 text-sm text-slate-900 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters{activeChips.length > 0 ? ` (${activeChips.length})` : ''}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          aria-pressed={category === 'all'}
          onClick={() => {
            setCategory('all');
            setPage(1);
          }}
          className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            category === 'all'
              ? 'bg-[#B8FF2C] text-[#090D16] font-semibold'
              : 'bg-slate-200/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-300/70 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            aria-pressed={category === cat.slug}
            onClick={() => {
              setCategory(cat.slug);
              setPage(1);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === cat.slug
                ? 'bg-[#B8FF2C] text-[#090D16] font-semibold'
                : 'bg-slate-200/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-300/70 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Sidebar Filters */}
        <aside
          className={`lg:col-span-3 space-y-6 ${
            mobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="rounded-2xl glass-surface p-5 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Refine Results</h2>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-slate-600 dark:text-slate-400 hover:text-[#B8FF2C] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Reset
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Condition</label>
              <div className="grid grid-cols-2 gap-2">
                {['all', 'New', 'Like New', 'Good', 'Fair'].map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={condition === item}
                    onClick={() => {
                      setCondition(item);
                      setPage(1);
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      condition === item
                        ? 'bg-[#B8FF2C] text-[#090D16] font-semibold'
                        : 'bg-slate-200/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item === 'all' ? 'Any' : item}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Price Range (INR ₹)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Min"
                  className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300/70 dark:border-slate-700/70 text-xs text-slate-900 dark:text-white tabular-nums focus:border-[#B8FF2C] focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Max"
                  className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300/70 dark:border-slate-700/70 text-xs text-slate-900 dark:text-white tabular-nums focus:border-[#B8FF2C] focus:outline-none"
                />
              </div>
              {priceRangeInvalid && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                  Min price is higher than max price. Adjust either bound to see matching listings.
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9 space-y-6">
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 hover:bg-slate-300/80 dark:hover:bg-slate-700/80 cursor-pointer"
                >
                  <span>{chip.label}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-lime-700 dark:text-[#B8FF2C] hover:underline px-2 py-1 cursor-pointer"
              >
                Clear All
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-[340px] rounded-2xl glass-surface animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl glass-surface p-12 text-center space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                No listings match your filters
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Try clearing a price limit or searching a broader keyword. You can also list your
                own item for free.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear Filters
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/sell')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#B8FF2C] text-[#090D16] hover:bg-[#C8FF59] cursor-pointer"
                >
                  Sell an Item
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
