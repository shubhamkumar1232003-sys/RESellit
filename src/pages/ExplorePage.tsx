import { useEffect, useState } from 'react';
import { MapPin, SlidersHorizontal, Tag, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SmartSearchBar } from '../components/SmartSearchBar';
import { apiRequest } from '../lib/api';
import { useCampus } from '../lib/campus';
import { useRouter } from '../lib/router';
import type { Category, Product } from '../types';

export function ExplorePage() {
  const { search, navigate } = useRouter();
  const { selectedCampus, setSelectedCampus } = useCampus();
  const params = new URLSearchParams(search);

  const [query, setQuery] = useState(params.get('search') || '');
  const [category, setCategory] = useState(params.get('category') || 'all');
  const [condition, setCondition] = useState(params.get('condition') || 'all');
  const [sort, setSort] = useState(params.get('sort') || 'newest');
  const [dealsOnly, setDealsOnly] = useState(params.get('deals') === 'true');
  const [minPrice, setMinPrice] = useState(params.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(params.get('maxPrice') || '');
  const [college, setCollege] = useState(params.get('college') || selectedCampus || 'all');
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
    setDealsOnly(p.get('deals') === 'true');
    setMinPrice(p.get('minPrice') || '');
    setMaxPrice(p.get('maxPrice') || '');
    const urlCollege = p.get('college');
    if (urlCollege) {
      setCollege(urlCollege);
    } else {
      setCollege(selectedCampus || 'all');
    }
    setPage(Number(p.get('page') || 1) || 1);
  }, [search, selectedCampus]);

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (query.trim()) nextParams.set('search', query.trim());
    if (category !== 'all') nextParams.set('category', category);
    if (condition !== 'all') nextParams.set('condition', condition);
    if (sort !== 'newest') nextParams.set('sort', sort);
    if (dealsOnly) nextParams.set('deals', 'true');
    if (college && college !== 'all') nextParams.set('college', college);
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
        }>(`/api/products?${nextParams.toString()}&limit=12`);
        setProducts(res.products);
        setTotalCount(res.pagination.total);
        setTotalPages(res.pagination.totalPages);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load products.');
      } finally {
        setLoading(false);
      }
    }, 160);

    return () => window.clearTimeout(timer);
  }, [query, category, condition, sort, dealsOnly, college, minPrice, maxPrice, page]);

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setCondition('all');
    setSort('newest');
    setDealsOnly(false);
    setMinPrice('');
    setMaxPrice('');
    setCollege('all');
    setSelectedCampus('all');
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
  if (college && college !== 'all') {
    activeChips.push({
      key: 'college',
      label: college,
      onClear: () => {
        setCollege('all');
        setSelectedCampus('all');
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
  if (dealsOnly) {
    activeChips.push({
      key: 'deals',
      label: 'Student Deals',
      onClear: () => {
        setDealsOnly(false);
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Explore Marketplace
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Browse textbooks, notes, laptops, electronics, and campus essentials.
          </p>
        </div>
        <p className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          {totalCount} {totalCount === 1 ? 'listing' : 'listings'} found
        </p>
      </div>

      {/* Smart Search Bar & Sort Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="flex-1 min-w-0">
          <SmartSearchBar
            initialQuery={query}
            categories={categories}
            compact
            onSubmitQuery={(nextQuery) => {
              setQuery(nextQuery);
              setPage(1);
            }}
          />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-200 focus:border-[#0D9488] focus:outline-none"
          >
            <option value="newest">Newest First</option>
            <option value="popular">Most Popular</option>
            <option value="discount">Biggest Discount</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <button
            type="button"
            aria-pressed={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters{activeChips.length > 0 ? ` (${activeChips.length})` : ''}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Category Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          aria-pressed={category === 'all' && !dealsOnly}
          onClick={() => {
            setCategory('all');
            setDealsOnly(false);
            setPage(1);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            category === 'all' && !dealsOnly
              ? 'bg-[#0B3B8C] text-white dark:bg-teal-500 dark:text-slate-950 shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          All Categories
        </button>

        <button
          type="button"
          aria-pressed={dealsOnly}
          onClick={() => {
            setDealsOnly((v) => !v);
            setPage(1);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            dealsOnly
              ? 'bg-teal-600 text-white dark:bg-teal-400 dark:text-slate-950 shadow-xs'
              : 'bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50'
          }`}
        >
          <Tag className="w-3.5 h-3.5" />
          Student Deals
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
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === cat.slug
                ? 'bg-[#0B3B8C] text-white dark:bg-teal-500 dark:text-slate-950 shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Sidebar Filters */}
        <aside className={`lg:col-span-3 space-y-5 ${mobileFiltersOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-5 space-y-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">Refine Results</h2>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-slate-500 hover:text-[#0B3B8C] dark:hover:text-teal-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Reset
              </button>
            </div>

            {college && college !== 'all' && (
              <div className="rounded-xl bg-blue-50/70 dark:bg-slate-800/80 border border-blue-100 dark:border-slate-700 px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B3B8C] dark:text-teal-300 truncate">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{college}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCollege('all');
                    setSelectedCampus('all');
                    setPage(1);
                  }}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Condition</label>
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
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      condition === item
                        ? 'bg-[#0B3B8C] text-white dark:bg-teal-500 dark:text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {item === 'all' ? 'Any' : item}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Price Range (INR ₹)
              </label>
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
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums focus:border-[#0D9488] focus:outline-none"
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
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              {priceRangeInvalid && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                  Min price is higher than max price. Adjust either bound to see matching listings.
                </p>
              )}
            </div>

            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dealsOnly}
                onChange={(e) => {
                  setDealsOnly(e.target.checked);
                  setPage(1);
                }}
                className="w-4 h-4 rounded accent-teal-600"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Only show discounted deals
              </span>
            </label>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9 space-y-5">
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span>{chip.label}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 hover:underline px-2 py-1 cursor-pointer"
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
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-[270px] sm:h-[330px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                No listings match your filters
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Try clearing a price limit, switching campuses, or searching a broader keyword.
              </p>
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear Filters
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/sell')}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 cursor-pointer"
                >
                  Post an Ad
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5">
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
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
