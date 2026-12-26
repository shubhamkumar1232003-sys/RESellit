/**
 * Non-destructive migration helper: copies RESellit CMS, categories, FAQs,
 * developer profiles, banners, and referenced upload images from local
 * data/resellit-db.json into a configured Supabase Free project.
 *
 * Does NOT delete any existing Supabase rows or local files.
 *
 * Usage:
 *   VITE_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/migrate-to-supabase.ts
 */
import dotenv from 'dotenv';
dotenv.config();

import fs from 'node:fs';
import path from 'node:path';
import { getSupabaseAdmin, isSupabaseServerConfigured } from '../server/supabase.ts';
import type { DatabaseSchema } from '../server/types.ts';

async function main(): Promise<void> {
  if (!isSupabaseServerConfigured()) {
    console.error('Missing VITE_SUPABASE_URL (or SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in environment.');
    process.exit(1);
  }
  const dbPath = path.resolve(process.cwd(), 'data', 'resellit-db.json');
  if (!fs.existsSync(dbPath)) {
    console.error(`Local database file not found at ${dbPath}`);
    process.exit(1);
  }
  const supabase = getSupabaseAdmin()!;
  const db = JSON.parse(fs.readFileSync(dbPath, 'utf-8')) as DatabaseSchema;

  console.log('1/5 Migrating categories (upsert by slug)...');
  if (db.categories?.length) {
    const { error } = await supabase.from('categories').upsert(
      db.categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        description: c.description || '',
        icon_name: c.iconName || 'Package',
        image_url: c.imageUrl || '',
        sort_order: c.sortOrder ?? 0,
        is_active: c.isActive !== false,
      })),
      { onConflict: 'slug' },
    );
    if (error) throw new Error(`categories upsert failed: ${error.message}`);
  }

  console.log('2/5 Migrating website_settings, homepage_content, about_content...');
  if (db.websiteSettings) {
    const s = db.websiteSettings;
    const { error } = await supabase.from('website_settings').upsert({
      id: 1,
      site_name: s.siteName,
      tagline: s.tagline,
      logo_url: s.logoUrl || '',
      favicon_url: s.faviconUrl || '',
      contact_email: s.contactEmail,
      contact_phone: s.contactPhone || '',
      college_info: s.collegeInfo || '',
      default_currency: s.defaultCurrency || 'INR',
      theme_mode: s.themeMode || 'dark',
      accent_preset: s.accentPreset || 'lime',
      animation_intensity: s.animationIntensity || 'normal',
      maintenance_mode: Boolean(s.maintenanceMode),
      maintenance_message: s.maintenanceMessage || '',
      seo_title: s.seoTitle || '',
      seo_description: s.seoDescription || '',
      require_listing_approval: Boolean(s.requireListingApproval),
      footer_description: s.footerDescription || '',
      footer_copyright: s.footerCopyright || '',
      social_github: s.socialGithub || '',
      social_linkedin: s.socialLinkedin || '',
      social_twitter: s.socialTwitter || '',
      social_instagram: s.socialInstagram || '',
      important_links: s.importantLinks || [],
    });
    if (error) throw new Error(`website_settings upsert failed: ${error.message}`);
  }

  if (db.homepageContent) {
    const h = db.homepageContent;
    const { error } = await supabase.from('homepage_content').upsert({
      id: 1,
      hero_subtitle: h.heroSubtitle,
      hero_heading: h.heroHeading,
      hero_description: h.heroDescription,
      primary_cta_text: h.primaryCtaText,
      primary_cta_link: h.primaryCtaLink,
      secondary_cta_text: h.secondaryCtaText,
      secondary_cta_link: h.secondaryCtaLink,
      hero_background_url: h.heroBackgroundUrl || '',
      hero_image_url: h.heroImageUrl || '',
      show_3d_section: h.show3dSection,
      show_3d_objects: h.show3dObjects,
      show_stats_section: h.showStatsSection,
      show_categories_section: h.showCategoriesSection,
      show_featured_section: h.showFeaturedSection,
      show_recent_section: h.showRecentSection,
      show_how_it_works_section: h.showHowItWorksSection,
      show_trust_section: h.showTrustSection,
      show_banners_section: h.showBannersSection,
      show_developer_section: h.showDeveloperSection,
      section_order: h.sectionOrder || [],
      trust_items: h.trustItems || [],
    });
    if (error) throw new Error(`homepage_content upsert failed: ${error.message}`);
  }

  if (db.aboutContent) {
    const a = db.aboutContent;
    const { error } = await supabase.from('about_content').upsert({
      id: 1,
      heading: a.heading,
      description: a.description,
      mission: a.mission,
      vision: a.vision,
      story: a.story,
      why_resellit: a.whyResellit,
      benefits: a.benefits || [],
      images: a.images || [],
      team_members: a.teamMembers || [],
    });
    if (error) throw new Error(`about_content upsert failed: ${error.message}`);
  }

  console.log('3/5 Migrating FAQs, developer_profiles, site_banners (non-destructive insert)...');
  const { count: existingFaqCount } = await supabase
    .from('faqs')
    .select('*', { count: 'exact', head: true });
  if (!existingFaqCount && db.faqs?.length) {
    const { error } = await supabase.from('faqs').insert(
      db.faqs.map((f) => ({
        question: f.question,
        answer: f.answer,
        sort_order: f.sortOrder ?? 0,
        is_active: f.isActive !== false,
      })),
    );
    if (error) throw new Error(`faqs insert failed: ${error.message}`);
  }

  if (db.developerProfiles?.length) {
    const { count: devCount } = await supabase
      .from('developer_profiles')
      .select('*', { count: 'exact', head: true });
    if (!devCount) {
      const { error } = await supabase.from('developer_profiles').insert(
        db.developerProfiles.map((d) => ({
          full_name: d.fullName,
          designation: d.designation || '',
          photo_url: d.photoUrl || '',
          short_intro: d.shortIntro || '',
          biography: d.biography || '',
          skills: d.skills || [],
          projects: d.projects || [],
          github_url: d.githubUrl || '',
          linkedin_url: d.linkedinUrl || '',
          portfolio_url: d.portfolioUrl || '',
          email: d.email || '',
          is_visible: d.isVisible !== false,
          sort_order: d.sortOrder ?? 0,
        })),
      );
      if (error) throw new Error(`developer_profiles insert failed: ${error.message}`);
    }
  }

  if (db.siteBanners?.length) {
    const { count: bannerCount } = await supabase
      .from('site_banners')
      .select('*', { count: 'exact', head: true });
    if (!bannerCount) {
      const { error } = await supabase.from('site_banners').insert(
        db.siteBanners.map((b) => ({
          heading: b.heading,
          description: b.description || '',
          image_url: b.imageUrl || '',
          button_text: b.buttonText || '',
          button_link: b.buttonLink || '/explore',
          is_enabled: b.isEnabled !== false,
          sort_order: b.sortOrder ?? 0,
        })),
      );
      if (error) throw new Error(`site_banners insert failed: ${error.message}`);
    }
  }

  console.log('4/5 Checking referenced local uploads...');
  const rawDb = JSON.stringify(db);
  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  let migratedUploads = 0;
  if (fs.existsSync(uploadsDir)) {
    for (const file of fs.readdirSync(uploadsDir)) {
      if (!rawDb.includes(file)) continue;
      const filePath = path.join(uploadsDir, file);
      const ext = path.extname(file).toLowerCase();
      const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const buf = fs.readFileSync(filePath);
      const { error } = await supabase.storage
        .from('product-images')
        .upload(`migrated/${file}`, buf, { contentType, upsert: true });
      if (error) {
        console.warn(`Skipped ${file}: ${error.message}`);
      } else {
        migratedUploads += 1;
      }
    }
  }

  console.log(`5/5 Done. Referenced uploads migrated: ${migratedUploads}.`);
  console.log('Note: Auth users must be created via Supabase Auth (passwords are hashed with scrypt locally and are never stored in plaintext).');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
