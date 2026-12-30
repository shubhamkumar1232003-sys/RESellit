import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, setDefaultCurrency } from './api';
import type { AccentPreset, SiteConfig } from '../types';

const ACCENT_MAP: Record<AccentPreset, { main: string; hover: string; ink: string; hexNum: number }> = {
  lime: { main: '#0B3B8C', hover: '#082F70', ink: '#FFFFFF', hexNum: 0x0d9488 },
  cyan: { main: '#0D9488', hover: '#0F766E', ink: '#FFFFFF', hexNum: 0x0d9488 },
  amber: { main: '#D97706', hover: '#B45309', ink: '#FFFFFF', hexNum: 0xd97706 },
  violet: { main: '#4338CA', hover: '#3730A3', ink: '#FFFFFF', hexNum: 0x4338ca },
};

const DARK_ACCENT_MAP: Record<AccentPreset, { main: string; hover: string; ink: string; hexNum: number }> = {
  lime: { main: '#14B8A6', hover: '#2DD4BF', ink: '#042F2E', hexNum: 0x14b8a6 },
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
    themeMode: 'light',
    accentPreset: 'cyan',
    animationIntensity: 'subtle',
    maintenanceMode: false,
    maintenanceMessage: 'RESellit is undergoing scheduled maintenance.',
    seoTitle: 'RESellit — Buy Smart. Sell Easy. | College Campus Marketplace',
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
      { label: 'Post Your Ad', url: '/sell' },
      { label: 'About Us', url: '/about' },
      { label: 'Help Center', url: '/help' },
    ],
    updatedAt: '',
  },
  homepage: {
    heroSubtitle: 'Campus Marketplace',
    heroHeading: 'Buy and Sell Within Your Campus.',
    heroDescription:
      'Find affordable textbooks, notes, laptops, bicycles, and hostel essentials from students near you — zero commissions.',
    primaryCtaText: 'Explore Marketplace',
    primaryCtaLink: '/explore',
    secondaryCtaText: 'Post Your Ad',
    secondaryCtaLink: '/sell',
    heroBackgroundUrl: '',
    heroImageUrl: '',
    show3dSection: false,
    show3dObjects: false,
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
        title: 'Campus-first trading',
        desc: 'Listings highlight college name, pickup spot, and semester relevance.',
      },
      {
        title: 'Transparent INR pricing',
        desc: 'Clear condition grades from New to Fair with original MRP comparison.',
      },
      {
        title: 'Private in-app chat',
        desc: 'Your phone number and email stay private unless you choose to share them.',
      },
      {
        title: 'Community reporting',
        desc: 'Report suspicious items or accounts directly for admin moderation.',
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
  isDark: boolean;
  toggleThemeMode: () => void;
  refreshConfig: () => Promise<void>;
}

const THEME_OVERRIDE_KEY = 'resellit_user_theme_mode';

function getUserThemeOverride(): 'light' | 'dark' | null {
  try {
    const v = localStorage.getItem(THEME_OVERRIDE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: FALLBACK_CONFIG,
  accentHex: ACCENT_MAP.cyan.hexNum,
  loading: true,
  isDark: false,
  toggleThemeMode: () => {},
  refreshConfig: async () => {},
});

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(FALLBACK_CONFIG);
  const [loading, setLoading] = useState(true);
  const [userTheme, setUserTheme] = useState<'light' | 'dark' | null>(getUserThemeOverride);

  // Clean light marketplace default on first load (honors explicit user toggle or light/dark CMS)
  const effectiveDark = userTheme ? userTheme === 'dark' : false;

  const applyThemeAndSeo = useCallback(
    (cfg: SiteConfig, dark: boolean) => {
      setDefaultCurrency(cfg.settings.defaultCurrency || 'INR');
      const root = document.documentElement;
      if (dark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      const palette = dark ? DARK_ACCENT_MAP : ACCENT_MAP;
      const accent = palette[cfg.settings.accentPreset] || palette.cyan;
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
    },
    [],
  );

  useEffect(() => {
    applyThemeAndSeo(config, effectiveDark);
  }, [config, effectiveDark, applyThemeAndSeo]);

  const toggleThemeMode = useCallback(() => {
    setUserTheme((prev) => {
      const next = (prev ? prev === 'dark' : false) ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_OVERRIDE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await apiRequest<SiteConfig>('/api/site/config');
      setConfig(data);
    } catch {
      // keep fallback config
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const palette = effectiveDark ? DARK_ACCENT_MAP : ACCENT_MAP;
  const accentHex = (palette[config.settings.accentPreset] || palette.cyan).hexNum;

  return (
    <SiteConfigContext.Provider
      value={{ config, accentHex, loading, isDark: effectiveDark, toggleThemeMode, refreshConfig }}
    >
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig(): SiteConfigContextValue {
  return useContext(SiteConfigContext);
}
