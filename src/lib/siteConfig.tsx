import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, setDefaultCurrency } from './api';
import type { AccentPreset, SiteConfig } from '../types';

const ACCENT_MAP: Record<AccentPreset, { main: string; hover: string; ink: string; hexNum: number }> = {
  lime: { main: '#B8FF2C', hover: '#C8FF59', ink: '#090D16', hexNum: 0xb8ff2c },
  cyan: { main: '#22D3EE', hover: '#67E8F9', ink: '#082F49', hexNum: 0x22d3ee },
  amber: { main: '#FBBF24', hover: '#FCD34D', ink: '#1C1917', hexNum: 0xfbbf24 },
  violet: { main: '#A78BFA', hover: '#C4B5FD', ink: '#1E1B4B', hexNum: 0xa78bfa },
};

const FALLBACK_CONFIG: SiteConfig = {
  settings: {
    siteName: 'RESellit',
    tagline: 'Buy Smart. Sell Easy.',
    logoUrl: '',
    faviconUrl: '',
    contactEmail: 'shubhamkumar1232003@gmail.com',
    contactPhone: '',
    collegeInfo: 'Built for Indian College Campuses',
    defaultCurrency: 'INR',
    themeMode: 'dark',
    accentPreset: 'lime',
    animationIntensity: 'normal',
    maintenanceMode: false,
    maintenanceMessage: 'RESellit is undergoing scheduled maintenance.',
    seoTitle: 'RESellit — Buy Smart. Sell Easy. | Indian Campus Marketplace',
    seoDescription:
      'Student-to-student Indian college marketplace for books, handwritten notes, laptops, electronics, hostel essentials, and sports gear.',
    requireListingApproval: false,
    footerDescription:
      'Buy Smart. Sell Easy. A trusted campus marketplace built for Indian college students.',
    footerCopyright: 'RESellit. Built for campus communities.',
    socialGithub: 'https://github.com/shubhamkumar1232003-sys',
    socialLinkedin: 'https://www.linkedin.com/in/shubham-kumar-bb24a1326',
    socialTwitter: '',
    socialInstagram: '',
    importantLinks: [
      { label: 'Explore Products', url: '/explore' },
      { label: 'Start Selling', url: '/sell' },
      { label: 'About Us', url: '/about' },
      { label: 'Help Center', url: '/help' },
    ],
    updatedAt: '',
  },
  homepage: {
    heroSubtitle: 'Buy Smart. Sell Easy.',
    heroHeading: 'Your Campus. Your Marketplace.',
    heroDescription:
      "Buy what you need. Sell what you don't. Discover smarter deals from students around you.",
    primaryCtaText: 'Explore Marketplace',
    primaryCtaLink: '/explore',
    secondaryCtaText: 'Start Selling',
    secondaryCtaLink: '/sell',
    heroBackgroundUrl: '',
    heroImageUrl: '',
    show3dSection: true,
    show3dObjects: true,
    showStatsSection: true,
    showCategoriesSection: true,
    showFeaturedSection: true,
    showRecentSection: true,
    showHowItWorksSection: true,
    showTrustSection: true,
    showBannersSection: true,
    showDeveloperSection: true,
    sectionOrder: [
      'hero',
      'banners',
      'categories',
      'featured',
      'recent',
      'how_it_works',
      'developer',
    ],
    trustItems: [
      {
        title: 'Student-focused marketplace',
        desc: 'Listings highlight campus name, pickup location, and semester relevance.',
      },
      {
        title: 'Transparent product info',
        desc: 'Standardized condition grades from New to Fair plus original MRP comparison in INR.',
      },
      {
        title: 'Private seller messaging',
        desc: 'Phone numbers and email stay hidden unless a seller chooses to share them.',
      },
      {
        title: 'Community reporting',
        desc: 'Report suspicious items or users directly for server-verified admin moderation.',
      },
    ],
    updatedAt: '',
  },
  about: {
    heading: 'Built to make campus buying smarter and selling effortless.',
    description:
      'RESellit connects Indian college students to buy, sell, and exchange books, notes, electronics, and hostel essentials directly on campus.',
    mission:
      'Make academic, tech, and hostel essentials affordable and reusable for every student across campus.',
    vision:
      'A connected student network where useful gear stays in circulation and peer trading feels effortless and safe.',
    story:
      'Started from the everyday hostel problem of seniors leaving campus with great gear and freshers searching everywhere for honest deals.',
    whyResellit:
      'Zero commissions, INR-native pricing, built-in real-time chat, and server-verified moderation.',
    benefits: [],
    images: [],
    teamMembers: [],
    updatedAt: '',
  },
  banners: [],
  faqs: [],
  developers: [],
};

interface SiteConfigContextValue {
  config: SiteConfig;
  accentHex: number;
  loading: boolean;
  refreshConfig: () => Promise<void>;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: FALLBACK_CONFIG,
  accentHex: ACCENT_MAP.lime.hexNum,
  loading: true,
  refreshConfig: async () => {},
});

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(FALLBACK_CONFIG);
  const [loading, setLoading] = useState(true);

  const applyThemeAndSeo = useCallback((cfg: SiteConfig) => {
    setDefaultCurrency(cfg.settings.defaultCurrency || 'INR');
    const root = document.documentElement;
    if (cfg.settings.themeMode === 'light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    const accent = ACCENT_MAP[cfg.settings.accentPreset] || ACCENT_MAP.lime;
    root.style.setProperty('--accent', accent.main);
    root.style.setProperty('--accent-hover', accent.hover);
    root.style.setProperty('--accent-ink', accent.ink);

    if (cfg.settings.seoTitle) {
      document.title = cfg.settings.seoTitle;
    }
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta && cfg.settings.seoDescription) {
      descMeta.setAttribute('content', cfg.settings.seoDescription);
    }
    if (cfg.settings.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = cfg.settings.faviconUrl;
    }
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await apiRequest<SiteConfig>('/api/site/config');
      setConfig(data);
      applyThemeAndSeo(data);
    } catch {
      applyThemeAndSeo(FALLBACK_CONFIG);
    } finally {
      setLoading(false);
    }
  }, [applyThemeAndSeo]);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const accentHex = (ACCENT_MAP[config.settings.accentPreset] || ACCENT_MAP.lime).hexNum;

  return (
    <SiteConfigContext.Provider value={{ config, accentHex, loading, refreshConfig }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig(): SiteConfigContextValue {
  return useContext(SiteConfigContext);
}
