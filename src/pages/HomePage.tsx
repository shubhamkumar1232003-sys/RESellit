import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Cpu,
  ExternalLink,
  FileText,
  Flag,
  GraduationCap,
  Headphones,
  Home as HomeIcon,
  Laptop,
  MessageSquare,
  Package,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { HeroScene3D } from '../components/HeroScene3D';
import { ProductCard } from '../components/ProductCard';
import { apiRequest } from '../lib/api';
import { useRouter } from '../lib/router';
import { useSiteConfig } from '../lib/siteConfig';
import type { Category, MarketplaceStats, Product } from '../types';

const categoryIconMap: Record<string, typeof BookOpen> = {
  BookOpen,
  Cpu,
  FileText,
  Headphones,
  Home: HomeIcon,
  Laptop,
  Trophy,
  Package,
};

export function HomePage() {
  const { navigate } = useRouter();
  const { config, accentHex } = useSiteConfig();
  const hp = config.homepage;
  const settings = config.settings;

  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [recent, setRecent] = useState<Product[]>([]);
  const [stats, setStats] = useState<MarketplaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [catRes, featRes, recentRes, statsRes] = await Promise.all([
          apiRequest<{ categories: Category[] }>('/api/categories'),
          apiRequest<{ products: Product[] }>('/api/products?trending=true&sort=popular&limit=3'),
          apiRequest<{ products: Product[] }>('/api/products?sort=newest&limit=6'),
          apiRequest<MarketplaceStats>('/api/marketplace/stats'),
        ]);
        if (!active) return;
        setCategories(catRes.categories);
        setFeatured(featRes.products);
        setRecent(recentRes.products);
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
  }, []);

  const sections: Record<string, ReactNode> = {
    hero: (
      <section key="hero" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 lg:pt-16">
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 lg:gap-8 items-center rounded-3xl"
          style={
            hp.heroBackgroundUrl
              ? {
                  backgroundImage: `linear-gradient(to right, rgba(9,13,22,0.88), rgba(9,13,22,0.55)), url(${hp.heroBackgroundUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  padding: '1.5rem',
                }
              : undefined
          }
        >
          <motion.div
            initial={{ opacity: 1, y: settings.animationIntensity === 'minimal' ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={`${hp.show3dSection || hp.heroImageUrl ? 'lg:col-span-5' : 'lg:col-span-8'} space-y-4 sm:space-y-6`}
          >
            <p className="text-xs sm:text-sm font-medium text-accent">{hp.heroSubtitle}</p>
            <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.1]">
              {hp.heroHeading}
            </h1>
            <p className="text-sm sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
              {hp.heroDescription}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate(hp.primaryCtaLink || '/explore')}
                className="px-6 py-3 rounded-xl text-sm font-semibold bg-accent lime-glow-shadow transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>{hp.primaryCtaText}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate(hp.secondaryCtaLink || '/sell')}
                className="px-6 py-3 rounded-xl text-sm font-semibold text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors whitespace-nowrap cursor-pointer"
              >
                {hp.secondaryCtaText}
              </button>
            </div>
          </motion.div>

          {(hp.show3dSection || hp.heroImageUrl) && (
            <div className="lg:col-span-7">
              {hp.show3dSection ? (
                <HeroScene3D
                  showObjects={hp.show3dObjects}
                  intensity={settings.animationIntensity}
                  accentColorHex={accentHex}
                />
              ) : (
                <div className="aspect-[4/3] rounded-3xl overflow-hidden border border-slate-700/60">
                  <img
                    src={hp.heroImageUrl}
                    alt={hp.heroHeading}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {hp.showStatsSection && stats && (
          <div className="mt-8 sm:mt-12 pt-6 sm:pt-8 border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-5 sm:gap-8">
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stats.activeListings}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Active listings right now</p>
            </div>
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stats.registeredStudents}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Student profiles</p>
            </div>
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stats.campuses}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Represented campuses</p>
            </div>
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-accent tabular-nums">
                0%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Listing fee for students</p>
            </div>
          </div>
        )}
      </section>
    ),

    banners:
      hp.showBannersSection && config.banners.length > 0 ? (
        <section key="banners" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          {config.banners.map((banner) => (
            <div
              key={banner.id}
              className="rounded-3xl glass-surface overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch"
            >
              <div
                className={`${banner.imageUrl ? 'md:col-span-7' : 'md:col-span-12'} p-8 flex flex-col justify-center gap-4`}
              >
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  {banner.heading}
                </h2>
                {banner.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                    {banner.description}
                  </p>
                )}
                {banner.buttonText && (
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(banner.buttonLink || '/explore')}
                      className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-accent inline-flex items-center gap-2 cursor-pointer"
                    >
                      {banner.buttonText} <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
              {banner.imageUrl && (
                <div className="md:col-span-5 min-h-[200px] bg-slate-900">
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
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Browse by Category
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Find semester essentials organized for quick campus discovery.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/explore')}
            className="text-sm font-medium text-accent inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            View all products <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {categories.map((cat) => {
            const Icon = categoryIconMap[cat.iconName] || BookOpen;
            return (
              <motion.button
                key={cat.id}
                type="button"
                whileHover={{ y: settings.animationIntensity === 'minimal' ? 0 : -3 }}
                transition={{ duration: 0.18 }}
                onClick={() => navigate(`/explore?category=${encodeURIComponent(cat.slug)}`)}
                className="text-left p-6 rounded-2xl glass-surface hover:border-slate-500/70 transition-colors cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-4 mb-4">
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-200 dark:bg-slate-800/80 text-slate-900 dark:text-[#B8FF2C]">
                      <Icon className="w-5 h-5" />
                    </div>
                  )}
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {cat.productCount} {cat.productCount === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {cat.name}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {cat.description}
                </p>
              </motion.button>
            );
          })}
        </div>
      </section>
    ) : null,

    featured: hp.showFeaturedSection ? (
      <section key="featured" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            {error}
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Featured & Trending
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Most-viewed student deals across campuses this week.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/explore?sort=popular')}
            className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            See popular <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[340px] rounded-2xl glass-surface animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    ) : null,

    recent: hp.showRecentSection ? (
      <section key="recent" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Recently Listed
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Fresh campus listings pulled live from the database.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/explore?sort=newest')}
            className="text-sm font-medium text-accent inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            Explore all <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-[340px] rounded-2xl glass-surface animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recent.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    ) : null,

    how_it_works:
      hp.showHowItWorksSection || hp.showTrustSection ? (
        <section
          key="how_it_works"
          id="how-it-works"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 pt-12 border-t border-slate-200 dark:border-slate-800/80">
            {hp.showHowItWorksSection && (
              <div className={`${hp.showTrustSection ? 'lg:col-span-6' : 'lg:col-span-12'} space-y-8`}>
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                    How It Works
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                    Four simple steps from clutter in your hostel room to cash in hand.
                  </p>
                </div>
                <ol className="space-y-6">
                  {[
                    {
                      num: '01.',
                      title: 'Create your student account',
                      desc: 'Register with your college details and verify your email address in minutes.',
                    },
                    {
                      num: '02.',
                      title: 'List your product',
                      desc: 'Upload clear photos, select condition, set your INR price, and pick your campus meetup spot.',
                    },
                    {
                      num: '03.',
                      title: 'Connect with interested buyers',
                      desc: 'Chat securely in real time without exposing your personal phone number publicly.',
                    },
                    {
                      num: '04.',
                      title: 'Complete your deal safely',
                      desc: 'Meet in public campus spots like libraries or hostels to inspect and exchange.',
                    },
                  ].map((step) => (
                    <li key={step.num} className="flex gap-4">
                      <span className="font-mono text-sm font-semibold text-accent pt-0.5 tabular-nums shrink-0">
                        {step.num}
                      </span>
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          {step.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                          {step.desc}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {hp.showTrustSection && (
              <div className={`${hp.showHowItWorksSection ? 'lg:col-span-6' : 'lg:col-span-12'} space-y-8`}>
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                    Built Around Campus Trust
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                    Privacy controls and moderation tools keep student trading transparent.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {(hp.trustItems || []).map((item, idx) => {
                    const icons = [GraduationCap, ShieldCheck, MessageSquare, Flag];
                    const Icon = icons[idx % icons.length];
                    return (
                      <div key={item.title + idx} className="p-5 rounded-2xl glass-surface space-y-2.5">
                        <Icon className="w-5 h-5 text-accent" />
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
            )}
          </div>
        </section>
      ) : null,

    developer:
      hp.showDeveloperSection && config.developers.length > 0 ? (
        <section key="developer" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="pt-12 border-t border-slate-200 dark:border-slate-800/80 space-y-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Meet the Developer
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                The builder behind {settings.siteName}.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6">
              {config.developers.map((dev) => (
                <div
                  key={dev.id}
                  className="rounded-3xl glass-surface p-6 sm:p-8 flex flex-col md:flex-row gap-8 items-start"
                >
                  {dev.photoUrl ? (
                    <img
                      src={dev.photoUrl}
                      alt={dev.fullName}
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 sm:w-36 sm:h-36 rounded-2xl object-cover shrink-0 border border-slate-700/60"
                    />
                  ) : (
                    <div className="w-24 h-24 sm:w-36 sm:h-36 rounded-2xl bg-slate-800/80 flex items-center justify-center shrink-0 font-display text-3xl sm:text-4xl font-bold text-accent">
                      {dev.fullName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="space-y-4 flex-1 min-w-0">
                    <div>
                      <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        {dev.fullName}
                      </h3>
                      {dev.designation && (
                        <p className="text-sm text-accent mt-0.5">{dev.designation}</p>
                      )}
                    </div>
                    {dev.shortIntro && (
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {dev.shortIntro}
                      </p>
                    )}
                    {dev.biography && (
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                        {dev.biography}
                      </p>
                    )}
                    {dev.skills.length > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {dev.skills.join(' · ')}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-4 text-xs font-medium">
                      {dev.githubUrl && (
                        <a href={dev.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                          GitHub <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {dev.linkedinUrl && (
                        <a href={dev.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                          LinkedIn <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {dev.portfolioUrl && (
                        <a href={dev.portfolioUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                          Portfolio <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {dev.email && (
                        <a href={`mailto:${dev.email}`} className="text-slate-600 dark:text-slate-300 hover:underline">
                          {dev.email}
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null,
  };

  const order =
    Array.isArray(hp.sectionOrder) && hp.sectionOrder.length > 0
      ? hp.sectionOrder
      : ['hero', 'banners', 'categories', 'featured', 'recent', 'how_it_works', 'developer'];

  return <div className="space-y-16 sm:space-y-24 pb-10 sm:pb-12">{order.map((key) => sections[key] ?? null)}</div>;
}
