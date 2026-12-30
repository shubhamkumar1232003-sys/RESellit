import { useEffect, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, uploadImageFile } from '../../lib/api';
import { useRouter } from '../../lib/router';
import { useSiteConfig } from '../../lib/siteConfig';
import type {
  AboutContent,
  AccentPreset,
  AnimationIntensity,
  CurrencyCode,
  FaqItem,
  HomepageContent,
  SiteBanner,
  ThemeMode,
  WebsiteSettings,
} from '../../types';

interface Props {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type CmsTab = 'homepage' | 'about' | 'banners' | 'faqs' | 'settings';

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero & 3D Section',
  banners: 'Promotional Banners',
  categories: 'Featured Categories',
  featured: 'Featured / Trending Products',
  recent: 'Recently Listed Products',
  how_it_works: 'How It Works & Trust',
  developer: 'Meet the Developer',
};

export function AdminCmsPanel({ onNotify, onError }: Props) {
  const { config, refreshConfig } = useSiteConfig();
  const { navigate } = useRouter();
  const [subTab, setSubTab] = useState<CmsTab>('homepage');
  const [saving, setSaving] = useState(false);

  const [homepage, setHomepage] = useState<HomepageContent>(config.homepage);
  const [about, setAbout] = useState<AboutContent>(config.about);
  const [settings, setSettings] = useState<WebsiteSettings>(config.settings);
  const [banners, setBanners] = useState<SiteBanner[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);

  const [bannerDraft, setBannerDraft] = useState({
    id: '' as string,
    heading: '',
    description: '',
    imageUrl: '',
    buttonText: 'Explore Deals',
    buttonLink: '/explore',
    isEnabled: true,
    sortOrder: 0,
  });

  const [faqDraft, setFaqDraft] = useState({
    id: '' as string,
    question: '',
    answer: '',
    isActive: true,
    sortOrder: 0,
  });

  useEffect(() => {
    setHomepage(config.homepage);
    setAbout(config.about);
    setSettings(config.settings);
  }, [config]);

  useEffect(() => {
    if (subTab === 'banners') {
      void apiRequest<{ banners: SiteBanner[] }>('/api/admin/banners')
        .then((r) => setBanners(r.banners))
        .catch((e) => onError(e instanceof Error ? e.message : 'Failed to load banners.'));
    } else if (subTab === 'faqs') {
      void apiRequest<{ faqs: FaqItem[] }>('/api/admin/faqs')
        .then((r) => setFaqs(r.faqs))
        .catch((e) => onError(e instanceof Error ? e.message : 'Failed to load FAQs.'));
    }
  }, [subTab, onError]);

  const handleImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    onUrl: (url: string) => void,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, '/api/uploads', 2 * 1024 * 1024);
      onUrl(url);
      onNotify('Image uploaded. Click Save to apply changes.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      e.target.value = '';
    }
  };

  const saveHomepage = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/admin/cms/homepage', {
        method: 'PUT',
        body: JSON.stringify(homepage),
      });
      await refreshConfig();
      onNotify('Homepage content saved and published.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save homepage.');
    } finally {
      setSaving(false);
    }
  };

  const saveAbout = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/admin/cms/about', {
        method: 'PUT',
        body: JSON.stringify(about),
      });
      await refreshConfig();
      onNotify('About Us page updated.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save About Us.');
    } finally {
      setSaving(false);
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/admin/cms/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      await refreshConfig();
      onNotify('Website settings & theme updated.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const moveSection = (index: number, delta: number) => {
    const next = [...homepage.sectionOrder];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setHomepage((h) => ({ ...h, sectionOrder: next }));
  };

  const saveBanner = async () => {
    if (!bannerDraft.heading.trim()) {
      onError('Banner heading is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        heading: bannerDraft.heading.trim(),
        description: bannerDraft.description.trim(),
        imageUrl: bannerDraft.imageUrl,
        buttonText: bannerDraft.buttonText.trim(),
        buttonLink: bannerDraft.buttonLink.trim() || '/explore',
        isEnabled: bannerDraft.isEnabled,
        sortOrder: Number(bannerDraft.sortOrder) || 0,
      };
      if (bannerDraft.id) {
        const res = await apiRequest<{ banner: SiteBanner }>(`/api/admin/banners/${bannerDraft.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setBanners((prev) => prev.map((b) => (b.id === res.banner.id ? res.banner : b)));
        onNotify('Banner updated.');
      } else {
        const res = await apiRequest<{ banner: SiteBanner }>('/api/admin/banners', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setBanners((prev) => [...prev, res.banner]);
        onNotify('Banner created.');
      }
      setBannerDraft({
        id: '',
        heading: '',
        description: '',
        imageUrl: '',
        buttonText: 'Explore Deals',
        buttonLink: '/explore',
        isEnabled: true,
        sortOrder: banners.length + 1,
      });
      await refreshConfig();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save banner.');
    } finally {
      setSaving(false);
    }
  };

  const saveFaq = async () => {
    if (!faqDraft.question.trim() || !faqDraft.answer.trim()) {
      onError('Both question and answer are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        question: faqDraft.question.trim(),
        answer: faqDraft.answer.trim(),
        isActive: faqDraft.isActive,
        sortOrder: Number(faqDraft.sortOrder) || 0,
      };
      if (faqDraft.id) {
        const res = await apiRequest<{ faq: FaqItem }>(`/api/admin/faqs/${faqDraft.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFaqs((prev) => prev.map((f) => (f.id === res.faq.id ? res.faq : f)));
        onNotify('FAQ updated.');
      } else {
        const res = await apiRequest<{ faq: FaqItem }>('/api/admin/faqs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFaqs((prev) => [...prev, res.faq]);
        onNotify('FAQ created.');
      }
      setFaqDraft({ id: '', question: '', answer: '', isActive: true, sortOrder: faqs.length + 1 });
      await refreshConfig();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save FAQ.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 rounded-xl p-1">
          {(
            [
              { id: 'homepage', label: 'Homepage' },
              { id: 'about', label: 'About Us' },
              { id: 'banners', label: 'Banners' },
              { id: 'faqs', label: 'FAQs' },
              { id: 'settings', label: 'Settings & Theme' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                subTab === t.id ? 'bg-accent' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Preview Website
        </button>
      </div>

      {/* Homepage Editor */}
      {subTab === 'homepage' && (
        <div className="rounded-2xl glass-surface p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Hero Subtitle</label>
              <input
                type="text"
                value={homepage.heroSubtitle}
                onChange={(e) => setHomepage((h) => ({ ...h, heroSubtitle: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Hero Heading</label>
              <input
                type="text"
                value={homepage.heroHeading}
                onChange={(e) => setHomepage((h) => ({ ...h, heroHeading: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-700 dark:text-slate-300 block">Hero Description</label>
            <textarea
              rows={2}
              value={homepage.heroDescription}
              onChange={(e) => setHomepage((h) => ({ ...h, heroDescription: e.target.value }))}
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Primary CTA Text</label>
              <input
                type="text"
                value={homepage.primaryCtaText}
                onChange={(e) => setHomepage((h) => ({ ...h, primaryCtaText: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Primary CTA Link</label>
              <input
                type="text"
                value={homepage.primaryCtaLink}
                onChange={(e) => setHomepage((h) => ({ ...h, primaryCtaLink: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Secondary CTA Text</label>
              <input
                type="text"
                value={homepage.secondaryCtaText}
                onChange={(e) => setHomepage((h) => ({ ...h, secondaryCtaText: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Secondary CTA Link</label>
              <input
                type="text"
                value={homepage.secondaryCtaLink}
                onChange={(e) => setHomepage((h) => ({ ...h, secondaryCtaLink: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="space-y-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Hero Background Image (optional)</label>
              <div className="flex items-center gap-2">
                <label className="px-3 py-2 rounded-lg text-xs bg-slate-200 dark:bg-slate-800 text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      handleImageUpload(e, (url) =>
                        setHomepage((h) => ({ ...h, heroBackgroundUrl: url })),
                      )
                    }
                    className="sr-only"
                  />
                </label>
                {homepage.heroBackgroundUrl && (
                  <button
                    type="button"
                    onClick={() => setHomepage((h) => ({ ...h, heroBackgroundUrl: '' }))}
                    className="text-xs text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              {homepage.heroBackgroundUrl && (
                <img
                  src={homepage.heroBackgroundUrl}
                  alt=""
                  className="h-20 w-full object-cover rounded-lg border border-slate-300 dark:border-slate-700"
                />
              )}
            </div>
            <div className="space-y-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Fallback Hero Image (when 3D hidden)</label>
              <div className="flex items-center gap-2">
                <label className="px-3 py-2 rounded-lg text-xs bg-slate-200 dark:bg-slate-800 text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      handleImageUpload(e, (url) =>
                        setHomepage((h) => ({ ...h, heroImageUrl: url })),
                      )
                    }
                    className="sr-only"
                  />
                </label>
                {homepage.heroImageUrl && (
                  <button
                    type="button"
                    onClick={() => setHomepage((h) => ({ ...h, heroImageUrl: '' }))}
                    className="text-xs text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              {homepage.heroImageUrl && (
                <img
                  src={homepage.heroImageUrl}
                  alt=""
                  className="h-20 w-full object-cover rounded-lg border border-slate-300 dark:border-slate-700"
                />
              )}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Section &amp; 3D Visibility</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              {(
                [
                  ['show3dSection', 'Show 3D Hero Section'],
                  ['show3dObjects', 'Show Floating 3D Objects'],
                  ['showStatsSection', 'Show Live Marketplace Stats'],
                  ['showBannersSection', 'Show Promotional Banners'],
                  ['showCategoriesSection', 'Show Categories'],
                  ['showFeaturedSection', 'Show Featured / Trending'],
                  ['showRecentSection', 'Show Recent Listings'],
                  ['showHowItWorksSection', 'Show How It Works'],
                  ['showTrustSection', 'Show Trust Block'],
                  ['showDeveloperSection', 'Show Meet the Developer'],
                ] as Array<[keyof HomepageContent, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 px-3 py-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(homepage[key])}
                    onChange={(e) =>
                      setHomepage((h) => ({ ...h, [key]: e.target.checked }))
                    }
                    className="accent-[#0D9488]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Homepage Section Order</h3>
            <div className="space-y-1.5 max-w-md">
              {homepage.sectionOrder.map((sec, idx) => (
                <div
                  key={sec}
                  className="flex items-center justify-between rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-200"
                >
                  <span>
                    {idx + 1}. {SECTION_LABELS[sec] || sec}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === homepage.sectionOrder.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Trust Highlights</h3>
              <button
                type="button"
                onClick={() =>
                  setHomepage((h) => ({
                    ...h,
                    trustItems: [...h.trustItems, { title: '', desc: '' }],
                  }))
                }
                className="text-xs text-accent inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>
            <div className="space-y-2">
              {homepage.trustItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Title"
                    value={item.title}
                    onChange={(e) => {
                      const next = [...homepage.trustItems];
                      next[idx] = { ...next[idx], title: e.target.value };
                      setHomepage((h) => ({ ...h, trustItems: next }));
                    }}
                    className="sm:col-span-4 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    placeholder="Short description"
                    value={item.desc}
                    onChange={(e) => {
                      const next = [...homepage.trustItems];
                      next[idx] = { ...next[idx], desc: e.target.value };
                      setHomepage((h) => ({ ...h, trustItems: next }));
                    }}
                    className="sm:col-span-7 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setHomepage((h) => ({
                        ...h,
                        trustItems: h.trustItems.filter((_, i) => i !== idx),
                      }))
                    }
                    className="sm:col-span-1 p-2 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 rounded-lg cursor-pointer justify-self-end"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={saveHomepage}
            className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-accent inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Homepage Changes'}
          </button>
        </div>
      )}

      {/* About Us Editor */}
      {subTab === 'about' && (
        <div className="rounded-2xl glass-surface p-6 space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs text-slate-700 dark:text-slate-300 block">Heading</label>
            <input
              type="text"
              value={about.heading}
              onChange={(e) => setAbout((a) => ({ ...a, heading: e.target.value }))}
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-slate-700 dark:text-slate-300 block">Description</label>
            <textarea
              rows={3}
              value={about.description}
              onChange={(e) => setAbout((a) => ({ ...a, description: e.target.value }))}
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Mission</label>
              <textarea
                rows={3}
                value={about.mission}
                onChange={(e) => setAbout((a) => ({ ...a, mission: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Vision</label>
              <textarea
                rows={3}
                value={about.vision}
                onChange={(e) => setAbout((a) => ({ ...a, vision: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Platform Story</label>
              <textarea
                rows={3}
                value={about.story}
                onChange={(e) => setAbout((a) => ({ ...a, story: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Why RESellit</label>
              <textarea
                rows={3}
                value={about.whyResellit}
                onChange={(e) => setAbout((a) => ({ ...a, whyResellit: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">About Gallery Images</h3>
              <label className="px-3 py-1.5 rounded-lg text-xs bg-slate-200 dark:bg-slate-800 text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Add Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) =>
                    handleImageUpload(e, (url) =>
                      setAbout((a) => ({ ...a, images: [...a.images, url].slice(0, 6) })),
                    )
                  }
                  className="sr-only"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-3">
              {about.images.map((img, i) => (
                <div key={img + i} className="relative w-28 aspect-[4/3] rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700">
                  <img src={img} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setAbout((a) => ({ ...a, images: a.images.filter((_, idx) => idx !== i) }))
                    }
                    className="absolute top-1 right-1 p-1 rounded bg-black/70 text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={saveAbout}
            className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-accent inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save About Us'}
          </button>
        </div>
      )}

      {/* Banners Manager */}
      {subTab === 'banners' && (
        <div className="space-y-6">
          <div className="rounded-2xl glass-surface p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {bannerDraft.id ? 'Edit Banner' : 'Add Promotional Banner'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Heading"
                value={bannerDraft.heading}
                onChange={(e) => setBannerDraft((b) => ({ ...b, heading: e.target.value }))}
                className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Description"
                value={bannerDraft.description}
                onChange={(e) => setBannerDraft((b) => ({ ...b, description: e.target.value }))}
                className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Button text"
                value={bannerDraft.buttonText}
                onChange={(e) => setBannerDraft((b) => ({ ...b, buttonText: e.target.value }))}
                className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Button link (e.g. /explore)"
                value={bannerDraft.buttonLink}
                onChange={(e) => setBannerDraft((b) => ({ ...b, buttonLink: e.target.value }))}
                className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="px-3 py-2 rounded-lg text-xs bg-slate-200 dark:bg-slate-800 text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {bannerDraft.imageUrl ? 'Replace Image' : 'Upload Banner Image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) =>
                    handleImageUpload(e, (url) => setBannerDraft((b) => ({ ...b, imageUrl: url })))
                  }
                  className="sr-only"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bannerDraft.isEnabled}
                  onChange={(e) => setBannerDraft((b) => ({ ...b, isEnabled: e.target.checked }))}
                  className="accent-[#0D9488]"
                />
                Enabled
              </label>
              <input
                type="number"
                value={bannerDraft.sortOrder}
                onChange={(e) => setBannerDraft((b) => ({ ...b, sortOrder: Number(e.target.value) }))}
                placeholder="Order"
                className="w-24 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={saving}
                onClick={saveBanner}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-accent cursor-pointer"
              >
                {bannerDraft.id ? 'Update Banner' : 'Create Banner'}
              </button>
              {bannerDraft.id && (
                <button
                  type="button"
                  onClick={() =>
                    setBannerDraft({
                      id: '',
                      heading: '',
                      description: '',
                      imageUrl: '',
                      buttonText: 'Explore Deals',
                      buttonLink: '/explore',
                      isEnabled: true,
                      sortOrder: banners.length + 1,
                    })
                  }
                  className="text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {banners.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">No promotional banners created yet.</p>
            ) : (
              banners.map((b) => (
                <div key={b.id} className="rounded-2xl glass-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {b.imageUrl && (
                      <img src={b.imageUrl} alt="" className="w-20 h-14 rounded-lg object-cover shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{b.heading}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {b.isEnabled ? 'Enabled' : 'Disabled'} · Order {b.sortOrder} · {b.buttonLink}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBannerDraft({ ...b })}
                      className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-200 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/banners/${b.id}`, { method: 'DELETE' });
                        setBanners((prev) => prev.filter((x) => x.id !== b.id));
                        await refreshConfig();
                        onNotify('Banner deleted.');
                      }}
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-700 dark:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* FAQ Manager */}
      {subTab === 'faqs' && (
        <div className="space-y-6">
          <div className="rounded-2xl glass-surface p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {faqDraft.id ? 'Edit FAQ' : 'Add FAQ Item'}
            </h3>
            <input
              type="text"
              placeholder="Question"
              value={faqDraft.question}
              onChange={(e) => setFaqDraft((f) => ({ ...f, question: e.target.value }))}
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
            <textarea
              rows={3}
              placeholder="Answer"
              value={faqDraft.answer}
              onChange={(e) => setFaqDraft((f) => ({ ...f, answer: e.target.value }))}
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={faqDraft.isActive}
                  onChange={(e) => setFaqDraft((f) => ({ ...f, isActive: e.target.checked }))}
                  className="accent-[#0D9488]"
                />
                Visible on Help page
              </label>
              <input
                type="number"
                value={faqDraft.sortOrder}
                onChange={(e) => setFaqDraft((f) => ({ ...f, sortOrder: Number(e.target.value) }))}
                className="w-24 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={saving}
                onClick={saveFaq}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-accent cursor-pointer"
              >
                {faqDraft.id ? 'Update FAQ' : 'Add FAQ'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {faqs.map((f) => (
              <div key={f.id} className="rounded-2xl glass-surface p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{f.question}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{f.answer}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFaqDraft({ ...f })}
                    className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-200 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/faqs/${f.id}`, { method: 'DELETE' });
                      setFaqs((prev) => prev.filter((x) => x.id !== f.id));
                      await refreshConfig();
                      onNotify('FAQ deleted.');
                    }}
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Website Settings & Appearance */}
      {subTab === 'settings' && (
        <div className="rounded-2xl glass-surface p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Site Name</label>
              <input
                type="text"
                value={settings.siteName}
                onChange={(e) => setSettings((s) => ({ ...s, siteName: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Tagline</label>
              <input
                type="text"
                value={settings.tagline}
                onChange={(e) => setSettings((s) => ({ ...s, tagline: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Contact Email</label>
              <input
                type="email"
                value={settings.contactEmail}
                onChange={(e) => setSettings((s) => ({ ...s, contactEmail: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Contact Phone</label>
              <input
                type="text"
                value={settings.contactPhone}
                onChange={(e) => setSettings((s) => ({ ...s, contactPhone: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Default Currency</label>
              <select
                value={settings.defaultCurrency}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, defaultCurrency: e.target.value as CurrencyCode }))
                }
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="INR">INR (₹ Indian Rupee)</option>
                <option value="USD">USD ($ US Dollar)</option>
                <option value="EUR">EUR (€ Euro)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Theme Mode</label>
              <select
                value={settings.themeMode}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, themeMode: e.target.value as ThemeMode }))
                }
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="dark">Dark Mode</option>
                <option value="light">Light Mode</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Accent Preset</label>
              <select
                value={settings.accentPreset}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, accentPreset: e.target.value as AccentPreset }))
                }
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="lime">Electric Lime</option>
                <option value="cyan">Cyber Cyan</option>
                <option value="amber">Solar Amber</option>
                <option value="violet">Violet Pulse</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">3D Motion Intensity</label>
              <select
                value={settings.animationIntensity}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    animationIntensity: e.target.value as AnimationIntensity,
                  }))
                }
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="normal">Normal</option>
                <option value="subtle">Subtle</option>
                <option value="minimal">Minimal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="space-y-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Brand Logo</label>
              <div className="flex items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg text-xs bg-slate-200 dark:bg-slate-800 text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload Logo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      handleImageUpload(e, (url) => setSettings((s) => ({ ...s, logoUrl: url })))
                    }
                    className="sr-only"
                  />
                </label>
                {settings.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, logoUrl: '' }))}
                    className="text-xs text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Favicon</label>
              <div className="flex items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg text-xs bg-slate-200 dark:bg-slate-800 text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload Favicon
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      handleImageUpload(e, (url) => setSettings((s) => ({ ...s, faviconUrl: url })))
                    }
                    className="sr-only"
                  />
                </label>
                {settings.faviconUrl && (
                  <button
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, faviconUrl: '' }))}
                    className="text-xs text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">SEO Title</label>
              <input
                type="text"
                value={settings.seoTitle}
                onChange={(e) => setSettings((s) => ({ ...s, seoTitle: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Footer Copyright</label>
              <input
                type="text"
                value={settings.footerCopyright}
                onChange={(e) => setSettings((s) => ({ ...s, footerCopyright: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">SEO Description</label>
              <textarea
                rows={2}
                value={settings.seoDescription}
                onChange={(e) => setSettings((s) => ({ ...s, seoDescription: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Footer Description</label>
              <textarea
                rows={2}
                value={settings.footerDescription}
                onChange={(e) => setSettings((s) => ({ ...s, footerDescription: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="md:col-span-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Social Media Links</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Leave blank to hide a link from the footer.
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">GitHub URL</label>
              <input
                type="url"
                placeholder="https://github.com/your-username"
                value={settings.socialGithub}
                onChange={(e) => setSettings((s) => ({ ...s, socialGithub: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">LinkedIn URL</label>
              <input
                type="url"
                placeholder="https://linkedin.com/in/your-profile"
                value={settings.socialLinkedin}
                onChange={(e) => setSettings((s) => ({ ...s, socialLinkedin: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Instagram URL</label>
              <input
                type="url"
                placeholder="https://instagram.com/your-handle"
                value={settings.socialInstagram}
                onChange={(e) => setSettings((s) => ({ ...s, socialInstagram: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">X / Twitter URL</label>
              <input
                type="url"
                placeholder="https://x.com/your-handle"
                value={settings.socialTwitter}
                onChange={(e) => setSettings((s) => ({ ...s, socialTwitter: e.target.value }))}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.requireListingApproval}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, requireListingApproval: e.target.checked }))
                }
                className="accent-[#0D9488]"
              />
              Require admin approval for new student listings
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.maintenanceMode}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, maintenanceMode: e.target.checked }))
                }
                className="accent-[#0D9488]"
              />
              Maintenance Mode (blocks non-admin visitors)
            </label>
          </div>

          {settings.maintenanceMode && (
            <input
              type="text"
              placeholder="Maintenance message"
              value={settings.maintenanceMessage}
              onChange={(e) => setSettings((s) => ({ ...s, maintenanceMessage: e.target.value }))}
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
          )}

          <button
            type="button"
            disabled={saving}
            onClick={saveSettings}
            className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-accent inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings & Theme'}
          </button>
        </div>
      )}
    </div>
  );
}
