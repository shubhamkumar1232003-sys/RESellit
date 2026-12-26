-- =====================================================================
-- RESellit — COMPLETE IDEMPOTENT SUPABASE SETUP (RUN THIS ONCE!)
-- Paste into: Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to run more than once (uses IF NOT EXISTS / DROP IF EXISTS / ON CONFLICT).
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper: updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. profiles (linked 1:1 to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  college TEXT NOT NULL CHECK (char_length(trim(college)) >= 2),
  phone TEXT DEFAULT '',
  show_phone BOOLEAN NOT NULL DEFAULT FALSE,
  bio TEXT DEFAULT '',
  avatar_url TEXT DEFAULT '',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  suspended BOOLEAN NOT NULL DEFAULT FALSE,
  blocked_user_ids UUID[] NOT NULL DEFAULT '{}',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. admin_roles (server-managed RBAC — never self-assignable by students)
CREATE TABLE IF NOT EXISTS public.admin_roles (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'moderator')),
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  icon_name TEXT NOT NULL DEFAULT 'BookOpen',
  image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. products
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 4),
  category_slug TEXT NOT NULL REFERENCES public.categories(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 15),
  price NUMERIC(12, 2) NOT NULL CHECK (price > 0),
  original_price NUMERIC(12, 2) CHECK (original_price IS NULL OR original_price > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD', 'EUR')),
  condition TEXT NOT NULL CHECK (condition IN ('New', 'Like New', 'Good', 'Fair')),
  images TEXT[] NOT NULL DEFAULT '{}' CHECK (array_length(images, 1) >= 1),
  college TEXT NOT NULL,
  location TEXT NOT NULL,
  contact_preference TEXT NOT NULL DEFAULT 'message' CHECK (contact_preference IN ('message', 'message_and_phone', 'email')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'rejected', 'sold', 'archived')),
  rejection_reason TEXT NOT NULL DEFAULT '',
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. favorites
CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

-- 6. conversations
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (buyer_id <> seller_id),
  UNIQUE (product_id, buyer_id, seller_id)
);

-- 7. messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 1500),
  read_by UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('message', 'wishlist', 'listing', 'report', 'verification', 'system')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_path TEXT NOT NULL DEFAULT '/dashboard',
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. reports
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('product', 'user')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  resolution_note TEXT NOT NULL DEFAULT '',
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. website_settings
CREATE TABLE IF NOT EXISTS public.website_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  site_name TEXT NOT NULL DEFAULT 'RESellit',
  tagline TEXT NOT NULL DEFAULT 'Buy Smart. Sell Easy.',
  logo_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT 'shubhamkumar1232003@gmail.com',
  contact_phone TEXT NOT NULL DEFAULT '',
  college_info TEXT NOT NULL DEFAULT 'Built for Indian College Campuses',
  default_currency TEXT NOT NULL DEFAULT 'INR' CHECK (default_currency IN ('INR', 'USD', 'EUR')),
  theme_mode TEXT NOT NULL DEFAULT 'dark' CHECK (theme_mode IN ('dark', 'light')),
  accent_preset TEXT NOT NULL DEFAULT 'lime' CHECK (accent_preset IN ('lime', 'cyan', 'amber', 'violet')),
  animation_intensity TEXT NOT NULL DEFAULT 'normal' CHECK (animation_intensity IN ('normal', 'subtle', 'minimal')),
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message TEXT NOT NULL DEFAULT 'RESellit is undergoing scheduled maintenance. Please check back shortly.',
  seo_title TEXT NOT NULL DEFAULT 'RESellit — Buy Smart. Sell Easy. | Campus Student Marketplace',
  seo_description TEXT NOT NULL DEFAULT 'Student-to-student campus marketplace for books, handwritten notes, laptops, electronics, hostel essentials, and sports gear.',
  require_listing_approval BOOLEAN NOT NULL DEFAULT FALSE,
  footer_description TEXT NOT NULL DEFAULT 'Buy Smart. Sell Easy. A trusted campus marketplace built for college students.',
  footer_copyright TEXT NOT NULL DEFAULT 'RESellit. Built for campus communities.',
  social_github TEXT NOT NULL DEFAULT '',
  social_linkedin TEXT NOT NULL DEFAULT '',
  social_twitter TEXT NOT NULL DEFAULT '',
  social_instagram TEXT NOT NULL DEFAULT '',
  important_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. homepage_content
CREATE TABLE IF NOT EXISTS public.homepage_content (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  hero_subtitle TEXT NOT NULL DEFAULT 'Buy Smart. Sell Easy.',
  hero_heading TEXT NOT NULL DEFAULT 'Your Campus. Your Marketplace.',
  hero_description TEXT NOT NULL DEFAULT 'Buy what you need. Sell what you don''t. Discover smarter deals from students around you.',
  primary_cta_text TEXT NOT NULL DEFAULT 'Explore Marketplace',
  primary_cta_link TEXT NOT NULL DEFAULT '/explore',
  secondary_cta_text TEXT NOT NULL DEFAULT 'Start Selling',
  secondary_cta_link TEXT NOT NULL DEFAULT '/sell',
  hero_background_url TEXT NOT NULL DEFAULT '',
  hero_image_url TEXT NOT NULL DEFAULT '',
  show_3d_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_3d_objects BOOLEAN NOT NULL DEFAULT TRUE,
  show_stats_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_categories_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_featured_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_recent_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_how_it_works_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_trust_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_banners_section BOOLEAN NOT NULL DEFAULT TRUE,
  show_developer_section BOOLEAN NOT NULL DEFAULT TRUE,
  section_order TEXT[] NOT NULL DEFAULT ARRAY['hero', 'banners', 'categories', 'featured', 'recent', 'how_it_works', 'developer'],
  trust_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. about_content
CREATE TABLE IF NOT EXISTS public.about_content (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  heading TEXT NOT NULL DEFAULT 'Built to make campus buying smarter and selling effortless.',
  description TEXT NOT NULL DEFAULT '',
  mission TEXT NOT NULL DEFAULT '',
  vision TEXT NOT NULL DEFAULT '',
  story TEXT NOT NULL DEFAULT '',
  why_resellit TEXT NOT NULL DEFAULT '',
  benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  images TEXT[] NOT NULL DEFAULT '{}',
  team_members JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. developer_profiles
CREATE TABLE IF NOT EXISTS public.developer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  short_intro TEXT NOT NULL DEFAULT '',
  biography TEXT NOT NULL DEFAULT '',
  skills TEXT[] NOT NULL DEFAULT '{}',
  projects JSONB NOT NULL DEFAULT '[]'::jsonb,
  github_url TEXT NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL DEFAULT '',
  portfolio_url TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. site_banners
CREATE TABLE IF NOT EXISTS public.site_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  heading TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  button_text TEXT NOT NULL DEFAULT '',
  button_link TEXT NOT NULL DEFAULT '',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. faqs
CREATE TABLE IF NOT EXISTS public.faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. admin_activity_logs
CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_products_status_created ON public.products(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_slug) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_products_seller ON public.products(seller_id);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products(is_featured) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_favorites_user ON public.favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON public.messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON public.admin_activity_logs(created_at DESC);

-- Idempotent Triggers
DROP TRIGGER IF EXISTS trg_profiles_updated ON public.profiles;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_categories_updated ON public.categories;
CREATE TRIGGER trg_categories_updated BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_products_updated ON public.products;
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_reports_updated ON public.reports;
CREATE TRIGGER trg_reports_updated BEFORE UPDATE ON public.reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_settings_updated ON public.website_settings;
CREATE TRIGGER trg_settings_updated BEFORE UPDATE ON public.website_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_homepage_updated ON public.homepage_content;
CREATE TRIGGER trg_homepage_updated BEFORE UPDATE ON public.homepage_content FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_about_updated ON public.about_content;
CREATE TRIGGER trg_about_updated BEFORE UPDATE ON public.about_content FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_developer_updated ON public.developer_profiles;
CREATE TRIGGER trg_developer_updated BEFORE UPDATE ON public.developer_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_banners_updated ON public.site_banners;
CREATE TRIGGER trg_banners_updated BEFORE UPDATE ON public.site_banners FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_faqs_updated ON public.faqs;
CREATE TRIGGER trg_faqs_updated BEFORE UPDATE ON public.faqs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile row after Supabase Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, college, phone)
  VALUES (
    NEW.id,
    LOWER(NEW.email),
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1)),
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'college'), ''), 'Campus Student'),
    COALESCE(NEW.raw_user_meta_data->>'phone', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- RLS Helpers
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_roles
    WHERE user_id = auth.uid() AND role IN ('super_admin', 'moderator')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_roles
    WHERE user_id = auth.uid() AND role = 'super_admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.current_user_suspended()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN COALESCE((SELECT suspended FROM public.profiles WHERE id = auth.uid()), FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.about_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.developer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;

-- Policies (idempotent)
DROP POLICY IF EXISTS "profiles_select_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin" ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id AND suspended = public.current_user_suspended());
DROP POLICY IF EXISTS "profiles_admin_update" ON public.profiles;
CREATE POLICY "profiles_admin_update" ON public.profiles FOR UPDATE USING (public.is_admin());

DROP POLICY IF EXISTS "admin_roles_select" ON public.admin_roles;
CREATE POLICY "admin_roles_select" ON public.admin_roles FOR SELECT USING (auth.uid() = user_id OR public.is_super_admin());
DROP POLICY IF EXISTS "admin_roles_manage" ON public.admin_roles;
CREATE POLICY "admin_roles_manage" ON public.admin_roles FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read" ON public.categories FOR SELECT USING (is_active = TRUE OR public.is_admin());
DROP POLICY IF EXISTS "categories_admin_write" ON public.categories;
CREATE POLICY "categories_admin_write" ON public.categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products FOR SELECT USING (status = 'active' OR seller_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "products_insert_own" ON public.products;
CREATE POLICY "products_insert_own" ON public.products FOR INSERT WITH CHECK (auth.uid() = seller_id);
DROP POLICY IF EXISTS "products_update_own_or_admin" ON public.products;
CREATE POLICY "products_update_own_or_admin" ON public.products FOR UPDATE USING (auth.uid() = seller_id OR public.is_admin()) WITH CHECK (auth.uid() = seller_id OR public.is_admin());
DROP POLICY IF EXISTS "products_delete_own_or_admin" ON public.products;
CREATE POLICY "products_delete_own_or_admin" ON public.products FOR DELETE USING (auth.uid() = seller_id OR public.is_admin());

DROP POLICY IF EXISTS "favorites_own_all" ON public.favorites;
CREATE POLICY "favorites_own_all" ON public.favorites FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "conversations_participants_read" ON public.conversations;
CREATE POLICY "conversations_participants_read" ON public.conversations FOR SELECT USING (auth.uid() IN (buyer_id, seller_id) OR public.is_admin());
DROP POLICY IF EXISTS "conversations_buyer_insert" ON public.conversations;
CREATE POLICY "conversations_buyer_insert" ON public.conversations FOR INSERT WITH CHECK (auth.uid() = buyer_id AND buyer_id <> seller_id);

DROP POLICY IF EXISTS "messages_participants_read" ON public.messages;
CREATE POLICY "messages_participants_read" ON public.messages FOR SELECT USING (EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND auth.uid() IN (c.buyer_id, c.seller_id)));
DROP POLICY IF EXISTS "messages_participants_insert" ON public.messages;
CREATE POLICY "messages_participants_insert" ON public.messages FOR INSERT WITH CHECK (auth.uid() = sender_id AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND auth.uid() IN (c.buyer_id, c.seller_id)));

DROP POLICY IF EXISTS "notifications_own_read_update" ON public.notifications;
CREATE POLICY "notifications_own_read_update" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications_own_update" ON public.notifications;
CREATE POLICY "notifications_own_update" ON public.notifications FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "reports_insert_auth" ON public.reports;
CREATE POLICY "reports_insert_auth" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
DROP POLICY IF EXISTS "reports_select_own_or_admin" ON public.reports;
CREATE POLICY "reports_select_own_or_admin" ON public.reports FOR SELECT USING (auth.uid() = reporter_id OR public.is_admin());
DROP POLICY IF EXISTS "reports_admin_update" ON public.reports;
CREATE POLICY "reports_admin_update" ON public.reports FOR UPDATE USING (public.is_admin());

DROP POLICY IF EXISTS "website_settings_read" ON public.website_settings;
CREATE POLICY "website_settings_read" ON public.website_settings FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "website_settings_admin_write" ON public.website_settings;
CREATE POLICY "website_settings_admin_write" ON public.website_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "homepage_content_read" ON public.homepage_content;
CREATE POLICY "homepage_content_read" ON public.homepage_content FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "homepage_content_admin_write" ON public.homepage_content;
CREATE POLICY "homepage_content_admin_write" ON public.homepage_content FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "about_content_read" ON public.about_content;
CREATE POLICY "about_content_read" ON public.about_content FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "about_content_admin_write" ON public.about_content;
CREATE POLICY "about_content_admin_write" ON public.about_content FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "developer_profiles_read" ON public.developer_profiles;
CREATE POLICY "developer_profiles_read" ON public.developer_profiles FOR SELECT USING (is_visible = TRUE OR public.is_admin());
DROP POLICY IF EXISTS "developer_profiles_admin_write" ON public.developer_profiles;
CREATE POLICY "developer_profiles_admin_write" ON public.developer_profiles FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "site_banners_read" ON public.site_banners;
CREATE POLICY "site_banners_read" ON public.site_banners FOR SELECT USING (is_enabled = TRUE OR public.is_admin());
DROP POLICY IF EXISTS "site_banners_admin_write" ON public.site_banners;
CREATE POLICY "site_banners_admin_write" ON public.site_banners FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "faqs_read" ON public.faqs;
CREATE POLICY "faqs_read" ON public.faqs FOR SELECT USING (is_active = TRUE OR public.is_admin());
DROP POLICY IF EXISTS "faqs_admin_write" ON public.faqs;
CREATE POLICY "faqs_admin_write" ON public.faqs FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_logs_select" ON public.admin_activity_logs;
CREATE POLICY "admin_logs_select" ON public.admin_activity_logs FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "admin_logs_insert" ON public.admin_activity_logs;
CREATE POLICY "admin_logs_insert" ON public.admin_activity_logs FOR INSERT WITH CHECK (public.is_admin());

-- Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('site-assets', 'site-assets', TRUE, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/x-icon']),
  ('developer-photos', 'developer-photos', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
CREATE POLICY "Public read product images" ON storage.objects FOR SELECT USING (bucket_id IN ('product-images', 'avatars', 'site-assets', 'developer-photos'));
DROP POLICY IF EXISTS "Users upload own product images" ON storage.objects;
CREATE POLICY "Users upload own product images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'product-images' AND auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Users delete own product images" ON storage.objects;
CREATE POLICY "Users delete own product images" ON storage.objects FOR DELETE USING (bucket_id = 'product-images' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Users upload own avatar" ON storage.objects;
CREATE POLICY "Users upload own avatar" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Admins manage site and developer assets" ON storage.objects;
CREATE POLICY "Admins manage site and developer assets" ON storage.objects FOR ALL USING (bucket_id IN ('site-assets', 'developer-photos') AND public.is_admin()) WITH CHECK (bucket_id IN ('site-assets', 'developer-photos') AND public.is_admin());

-- Initial Seed (INR, Real Contact Email & Socials)
INSERT INTO public.categories (slug, name, description, icon_name, sort_order) VALUES
  ('books', 'Books', 'Textbooks, reference manuals, competitive prep guides, and novels.', 'BookOpen', 1),
  ('electronics', 'Electronics', 'Laptops, monitors, tablets, calculators, and lab instruments.', 'Cpu', 2),
  ('notes', 'Notes', 'Curated handwritten lecture notebooks, solved problem sets, and formula sheets.', 'FileText', 3),
  ('accessories', 'Accessories', 'Headphones, keyboards, backpacks, laptop sleeves, and desk gear.', 'Headphones', 4),
  ('hostel-essentials', 'Hostel Essentials', 'Study lamps, electric kettles, organizers, chairs, and room upgrades.', 'Home', 5),
  ('sports', 'Sports', 'Rackets, cycles, dumbbells, running gear, and tournament kits.', 'Trophy', 6)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.website_settings (id, default_currency, college_info, contact_email, social_github, social_linkedin)
VALUES (
  1,
  'INR',
  'Built for Indian College Campuses',
  'shubhamkumar1232003@gmail.com',
  'https://github.com/shubhamkumar1232003-sys',
  'https://www.linkedin.com/in/shubham-kumar-bb24a1326'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.homepage_content (id, trust_items)
VALUES (
  1,
  '[
    {"title":"Student-focused marketplace","desc":"Listings highlight campus name, pickup location, and semester relevance."},
    {"title":"Transparent product info","desc":"Standardized condition grades from New to Fair plus original MRP comparison."},
    {"title":"Private seller messaging","desc":"Phone numbers and email stay hidden unless a seller chooses to share them."},
    {"title":"Community reporting","desc":"Report suspicious items or users directly for server-verified admin moderation."}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.about_content (id, description, mission, vision, story, why_resellit, benefits)
VALUES (
  1,
  'Every semester, valuable textbooks, laptops, desk lamps, handwritten notes, and sports kits sit unused in hostel rooms while incoming students buy them brand new at full price.',
  'To make essential academic and hostel gear affordable, accessible, and sustainable for every college student in India.',
  'A connected campus network where nothing useful goes to waste and every student trades with total confidence.',
  'RESellit started with a simple hostel-corridor problem: graduating seniors needed fast buyers and freshers needed fair prices without shady online listings.',
  'Zero commission fees, campus-verified profiles, INR-native pricing, and private built-in chat keep deals fast and safe.',
  '[
    {"title":"Zero Listing Fees","body":"Students keep 100% of every sale made directly with peers on campus."},
    {"title":"Privacy by Default","body":"Phone numbers and email addresses remain hidden unless you opt in to share them."},
    {"title":"Verified Moderation","body":"Community reporting connects directly to server-enforced admin moderation."}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.faqs (question, answer, sort_order)
SELECT v.question, v.answer, v.sort_order
FROM (VALUES
  ('How do I complete a purchase safely?', 'Message the seller inside RESellit first, then meet in a busy campus space (library plaza, student union, or hostel lobby) to inspect the item before paying.', 1),
  ('How is my phone number protected?', 'By default your phone number and email are hidden on listings. You can opt in per listing and toggle visibility in your dashboard profile.', 2),
  ('How do I report a suspicious item or user?', 'Use the Report listing button on any product detail page or the flag icon inside any chat thread.', 3)
) AS v(question, answer, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.faqs);

-- Explicit PostgreSQL role grants (required on newer Supabase projects using sb_secret/sb_publishable keys)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

GRANT SELECT ON
  public.categories,
  public.products,
  public.website_settings,
  public.homepage_content,
  public.about_content,
  public.developer_profiles,
  public.site_banners,
  public.faqs
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.admin_roles,
  public.products,
  public.favorites,
  public.conversations,
  public.messages,
  public.notifications,
  public.reports,
  public.categories,
  public.website_settings,
  public.homepage_content,
  public.about_content,
  public.developer_profiles,
  public.site_banners,
  public.faqs,
  public.admin_activity_logs
TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_suspended() TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;

NOTIFY pgrst, 'reload schema';
