import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Flag,
  GraduationCap,
  MessageSquare,
  Plus,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { DeveloperDirectory } from '../components/DeveloperDirectory';
import { ProductCard } from '../components/ProductCard';
import { SmartSearchBar } from '../components/SmartSearchBar';
import { apiRequest } from '../lib/api';
import { useCampus } from '../lib/campus';
import { getCategoryVisual, HERO_CAMPUS_BANNER } from '../lib/categoryVisuals';
import { useRouter } from '../lib/router';
import { useSiteConfig } from '../lib/siteConfig';
import type { Category, MarketplaceStats, Product } from '../types';

export function HomePage() {
  const { navigate } = useRouter();
  const { config } = useSiteConfig();
  const { selectedCampus } = useCampus();
  const hp = config.homepage;
  const settings = config.settings;

  const [categories, setCategories] = useState<Category[]>([]);
  const [recommended, setRecommended] = useState<Product[]>([]);
  const [recent, setRecent] = useState<Product[]>([]);
  const [deals, setDeals] = useState<Product[]>([]);
  const [stats, setStats] = useState<MarketplaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [trustOpen, setTrustOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const campusQs =
      selectedCampus && selectedCampus !== 'all'
        ? `&college=${encodeURIComponent(selectedCampus)}`
        : '';

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [catRes, recRes, recentRes, dealsRes, statsRes] = await Promise.all([
          apiRequest<{ categories: Category[] }>('/api/categories'),
          apiRequest<{ products: Product[] }>(`/api/products?sort=popular&limit=6${campusQs}`),
          apiRequest<{ products: Product[] }>(`/api/products?sort=newest&limit=8${campusQs}`),
          apiRequest<{ products: Product[] }>(`/api/products?deals=true&sort=discount&limit=4${campusQs}`),
          apiRequest<MarketplaceStats>('/api/marketplace/stats'),
        ]);
        if (!active) return;
        setCategories(catRes.categories);
        setRecommended(recRes.products);
        setRecent(recentRes.products);
        setDeals(dealsRes.products);
        setStats(statsRes);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load marketplace listings.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [selectedCampus]);

  const campusLabel = selectedCampus && selectedCampus !== 'all' ? selectedCampus : null;

  const exploreUrl = (extra: Record<string, string> = {}) => {
    const p = new URLSearchParams(extra);
    if (campusLabel) p.set('college', campusLabel);
    const qs = p.toString();
    return qs ? `/explore?${qs}` : '/explore';
  };

  const bannerImage = hp.heroBackgroundUrl || hp.heroImageUrl || HERO_CAMPUS_BANNER;

  // Prioritize Accessories, Books, Electronics for the compact single-row default view
  const prioritizedCategories = [...categories].sort((a, b) => {
    const rank = (cat: Category) => {
      const k = `${cat.slug} ${cat.name}`.toLowerCase();
      if (/accessor/.test(k)) return 0;
      if (/book/.test(k)) return 1;
      if (/electron/.test(k)) return 2;
      return 3;
    };
    return rank(a) - rank(b);
  });
  const visibleCategories = categoriesExpanded ? prioritizedCategories : prioritizedCategories.slice(0, 3);

  const sections: Record<string, ReactNode> = {
    hero: (
      <section key="hero" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 space-y-3.5">
        {/* Prominent Smart Search Bar right below header */}
        <SmartSearchBar categories={categories} />

        {/* Premium Promotional Campus Banner */}
        <motion.div
          initial={{ opacity: 1, y: settings.animationIntensity === 'minimal' ? 0 : 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative rounded-3xl overflow-hidden shadow-[0_14px_38px_-18px_rgba(11,59,140,0.35)] border border-slate-200/60 dark:border-slate-800 bg-[#0B3B8C]"
        >
          <img
            src={bannerImage}
            alt="Students buying and selling campus essentials on RESellit"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          {/* Measured gradient scrim for effortless text readability */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#071D46]/95 via-[#0B3B8C]/85 to-[#0D9488]/45"
            aria-hidden="true"
          />

          <div className="relative z-10 px-4 sm:px-8 lg:px-10 py-6 sm:py-9 lg:py-11 max-w-2xl space-y-3">
            <p className="text-xs sm:text-sm font-semibold tracking-wide text-teal-200">
              {campusLabel ? `Marketplace · ${campusLabel}` : hp.heroSubtitle || 'RESellit · Buy Smart. Sell Easy.'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-[2.65rem] font-bold tracking-tight text-white leading-[1.12]">
              {hp.heroHeading || 'Buy and Sell Within Your Campus.'}
            </h1>
            <p className="text-xs sm:text-sm lg:text-base text-slate-100/90 leading-relaxed max-w-xl">
              {hp.heroDescription ||
                'Find affordable textbooks, handwritten notes, laptops, cycles, and hostel essentials directly from verified students near you.'}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => navigate(hp.primaryCtaLink || exploreUrl())}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white text-[#0B3B8C] hover:bg-teal-50 transition-colors inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
              >
                <span>{hp.primaryCtaText || 'Explore Marketplace'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => navigate(hp.secondaryCtaLink || '/sell')}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{hp.secondaryCtaText || 'Post Your Ad'}</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Collapsible Campus Stats Strip (collapsed by default) */}
        {hp.showStatsSection && stats && (
          <div
            className={`rounded-2xl bg-white dark:bg-slate-900 border transition-colors overflow-hidden ${
              statsOpen
                ? 'border-[#0D9488]/50 dark:border-teal-500/50'
                : 'border-slate-200/85 dark:border-slate-800 hover:border-[#0D9488]/40 dark:hover:border-teal-500/40'
            }`}
          >
            <button
              type="button"
              aria-expanded={statsOpen}
              onClick={() => setStatsOpen((prev) => !prev)}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                Marketplace Stats
              </span>
              <span className="inline-flex items-center gap-2 shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>{statsOpen ? 'Hide' : 'Show'}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    statsOpen ? 'rotate-180 text-[#0B3B8C] dark:text-teal-300' : ''
                  }`}
                />
              </span>
            </button>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                statsOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 border-t border-slate-100 dark:border-slate-800">
                  {[
                    { label: 'Active listings', value: String(stats.activeListings), accent: false },
                    { label: 'Student profiles', value: String(stats.registeredStudents), accent: false },
                    { label: 'Campuses', value: String(stats.campuses), accent: false },
                    { label: 'Listing fee', value: '0%', accent: true },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 px-3 py-2.5"
                    >
                      <p
                        className={`font-mono text-lg sm:text-xl font-bold tabular-nums leading-tight ${
                          stat.accent ? 'text-teal-600 dark:text-teal-400' : 'text-[#0B3B8C] dark:text-white'
                        }`}
                      >
                        {stat.value}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{stat.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    ),

    banners:
      hp.showBannersSection && config.banners.length > 0 ? (
        <section key="banners" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          {config.banners.map((banner) => (
            <div
              key={banner.id}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch"
            >
              <div
                className={`${banner.imageUrl ? 'md:col-span-7' : 'md:col-span-12'} p-6 sm:p-8 flex flex-col justify-center gap-3`}
              >
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {banner.heading}
                </h2>
                {banner.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                    {banner.description}
                  </p>
                )}
                {banner.buttonText && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => navigate(banner.buttonLink || exploreUrl())}
                      className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      {banner.buttonText} <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
              {banner.imageUrl && (
                <div className="md:col-span-5 min-h-[180px] bg-slate-100 dark:bg-slate-800">
                  <img
                    src={banner.imageUrl}
                    alt={banner.heading}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          ))}
        </section>
      ) : null,

    categories: hp.showCategoriesSection ? (
      <section key="categories" id="categories" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
            Browse Categories
          </h2>
          <div className="flex items-center gap-3 shrink-0">
            {prioritizedCategories.length > 3 && (
              <button
                type="button"
                aria-expanded={categoriesExpanded}
                onClick={() => setCategoriesExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0D9488] cursor-pointer"
              >
                <span>{categoriesExpanded ? 'Show Less' : `More (${prioritizedCategories.length - 3})`}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    categoriesExpanded ? 'rotate-180 text-[#0B3B8C] dark:text-teal-300' : ''
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(exploreUrl())}
              className="text-xs font-semibold text-[#0B3B8C] dark:text-teal-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          {visibleCategories.map((cat) => {
            const visual = getCategoryVisual(cat.slug, cat.name, cat.iconName, cat.imageUrl);
            const Icon = visual.icon;
            return (
              <motion.button
                key={cat.id}
                type="button"
                whileHover={{ y: settings.animationIntensity === 'minimal' ? 0 : -2 }}
                transition={{ duration: 0.15 }}
                onClick={() => navigate(exploreUrl({ category: cat.slug }))}
                className="group flex flex-col items-center text-center gap-1.5 p-2 sm:p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 hover:border-[#0D9488]/60 dark:hover:border-teal-500/60 shadow-[0_1px_4px_-2px_rgba(15,23,42,0.06)] transition-all cursor-pointer"
              >
                <div
                  className={`w-full h-18 sm:h-24 md:h-28 rounded-xl overflow-hidden flex items-center justify-center ${visual.tintClass}`}
                >
                  {visual.image ? (
                    <img
                      src={visual.image}
                      alt={cat.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <Icon className={`w-6 h-6 sm:w-7 sm:h-7 ${visual.iconClass}`} />
                  )}
                </div>
                <div className="w-full min-w-0">
                  <p className="font-display text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
                    {cat.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {cat.productCount} {cat.productCount === 1 ? 'ad' : 'ads'}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>
    ) : null,

    featured: hp.showFeaturedSection ? (
      <section key="featured" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Recommended For You
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {campusLabel
                ? `Popular listings right now at ${campusLabel}.`
                : 'Popular picks from your campus community.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(exploreUrl({ sort: 'popular' }))}
            className="text-xs sm:text-sm font-semibold text-[#0B3B8C] dark:text-teal-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View All <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-[270px] sm:h-[330px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : recommended.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No active listings found{campusLabel ? ` for ${campusLabel}` : ''}.
            </p>
            <button
              type="button"
              onClick={() => navigate('/sell')}
              className="px-4 py-2 rounded-xl bg-[#0B3B8C] text-white dark:bg-teal-500 dark:text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Post the first ad
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
            {recommended.map((product) => (
              <ProductCard key={product.id} product={product} featuredLabel={product.isTrending} />
            ))}
          </div>
        )}
      </section>
    ) : null,

    recent: hp.showRecentSection ? (
      <section key="recent" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Recently Added Grid */}
        <div className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                Recently Added
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Fresh listings posted by students across campus.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(exploreUrl({ sort: 'newest' }))}
              className="text-xs sm:text-sm font-semibold text-[#0B3B8C] dark:text-teal-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-[260px] sm:h-[310px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {recent.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>

        {/* Genuine Student Deals Section — shown ONLY when real discounted items exist */}
        {!loading && deals.length > 0 && (
          <div className="rounded-3xl bg-gradient-to-br from-teal-50/90 via-white to-blue-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/30 border border-teal-200/60 dark:border-teal-800/50 p-5 sm:p-7 space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950 shrink-0">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Student Deals
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    Verified listings priced below their listed original price.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(exploreUrl({ deals: 'true', sort: 'discount' }))}
                className="text-xs sm:text-sm font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                All Deals <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {deals.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        )}
      </section>
    ) : null,

    how_it_works:
      hp.showHowItWorksSection || hp.showTrustSection ? (
        <section
          key="how_it_works"
          id="how-it-works"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24 space-y-4"
        >
          {hp.showHowItWorksSection && (
            <div
              className={`rounded-2xl bg-white dark:bg-slate-900 border transition-colors overflow-hidden ${
                howItWorksOpen
                  ? 'border-[#0D9488]/50 dark:border-teal-500/50'
                  : 'border-slate-200/85 dark:border-slate-800 hover:border-[#0D9488]/40 dark:hover:border-teal-500/40'
              }`}
            >
              <button
                type="button"
                aria-expanded={howItWorksOpen}
                onClick={() => setHowItWorksOpen((prev) => !prev)}
                className="w-full px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    How It Works
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Four simple steps to turn unused gear into savings.
                  </p>
                </div>
                <span
                  className={`p-2 rounded-xl border shrink-0 transition-transform duration-300 ${
                    howItWorksOpen
                      ? 'rotate-180 bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-[#0B3B8C] dark:text-teal-300'
                      : 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                  aria-hidden="true"
                >
                  <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
                </span>
              </button>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                  howItWorksOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-4 border-t border-slate-200/70 dark:border-slate-800/70">
                    <ol className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {[
                        {
                          num: '01',
                          title: 'Create your student account',
                          desc: 'Sign up with email or Google and join your campus community.',
                        },
                        {
                          num: '02',
                          title: 'Post your ad in minutes',
                          desc: 'Upload clear photos, choose a category, and set your INR price.',
                        },
                        {
                          num: '03',
                          title: 'Chat safely inside RESellit',
                          desc: 'Message buyers directly with live alerts — no public phone numbers.',
                        },
                        {
                          num: '04',
                          title: 'Meet on campus and exchange',
                          desc: 'Meet in public spots like the library or cafeteria to inspect and trade.',
                        },
                      ].map((step) => (
                        <li key={step.num} className="flex gap-3.5">
                          <span className="font-mono text-xs font-bold text-white bg-[#0B3B8C] dark:bg-teal-500 dark:text-slate-950 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                            {step.num}
                          </span>
                          <div>
                            <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                              {step.title}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                              {step.desc}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          )}

          {hp.showTrustSection && (
            <div
              className={`rounded-2xl bg-white dark:bg-slate-900 border transition-colors overflow-hidden ${
                trustOpen
                  ? 'border-[#0D9488]/50 dark:border-teal-500/50'
                  : 'border-slate-200/85 dark:border-slate-800 hover:border-[#0D9488]/40 dark:hover:border-teal-500/40'
              }`}
            >
              <button
                type="button"
                aria-expanded={trustOpen}
                onClick={() => setTrustOpen((prev) => !prev)}
                className="w-full px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    Built Around Campus Trust
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Privacy-first trading made for students.
                  </p>
                </div>
                <span
                  className={`p-2 rounded-xl border shrink-0 transition-transform duration-300 ${
                    trustOpen
                      ? 'rotate-180 bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-[#0B3B8C] dark:text-teal-300'
                      : 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                  aria-hidden="true"
                >
                  <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
                </span>
              </button>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                  trustOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-4 border-t border-slate-200/70 dark:border-slate-800/70">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {(hp.trustItems || []).map((item, idx) => {
                        const icons = [GraduationCap, ShieldCheck, MessageSquare, Flag];
                        const Icon = icons[idx % icons.length];
                        return (
                          <div
                            key={item.title + idx}
                            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2"
                          >
                            <Icon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                              {item.title}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {item.desc}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null,

    developer:
      hp.showDeveloperSection && config.developers.length > 0 ? (
        <section key="developer" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="pt-4">
            <DeveloperDirectory
              developers={config.developers}
              heading={config.developers.length > 1 ? 'Meet the Developers' : 'Meet the Developer'}
              subheading={
                config.developers.length > 1
                  ? `Click to expand all developer profiles behind ${settings.siteName}.`
                  : `Click to view the builder behind ${settings.siteName}.`
              }
            />
          </div>
        </section>
      ) : null,
  };

  const order =
    Array.isArray(hp.sectionOrder) && hp.sectionOrder.length > 0
      ? hp.sectionOrder
      : ['hero', 'banners', 'categories', 'featured', 'recent', 'how_it_works', 'developer'];

  return (
    <div className="space-y-7 sm:space-y-11 pb-6 sm:pb-10">
      {order.map((key) => sections[key] ?? null)}
    </div>
  );
}
