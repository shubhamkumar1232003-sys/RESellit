-- RESellit — Row Level Security (RLS) Policies for All 16 Tables

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_roles
    WHERE user_id = auth.uid()
      AND role IN ('super_admin', 'moderator')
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

-- Enable RLS everywhere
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

CREATE OR REPLACE FUNCTION public.current_user_suspended()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN COALESCE(
    (SELECT suspended FROM public.profiles WHERE id = auth.uid()),
    FALSE
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- 1. profiles (public reads only non-sensitive columns via views/API; direct select scoped to self or admin)
CREATE POLICY "profiles_select_self_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND suspended = public.current_user_suspended());
CREATE POLICY "profiles_admin_update" ON public.profiles
  FOR UPDATE USING (public.is_admin());

-- 2. admin_roles (read self or super_admin; only super_admin writes)
CREATE POLICY "admin_roles_select" ON public.admin_roles
  FOR SELECT USING (auth.uid() = user_id OR public.is_super_admin());
CREATE POLICY "admin_roles_manage" ON public.admin_roles
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- 3. categories (public read active, admin full)
CREATE POLICY "categories_public_read" ON public.categories
  FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "categories_admin_write" ON public.categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 4. products (public sees active; seller sees own; admin sees & manages all)
CREATE POLICY "products_public_read" ON public.products
  FOR SELECT USING (status = 'active' OR seller_id = auth.uid() OR public.is_admin());
CREATE POLICY "products_insert_own" ON public.products
  FOR INSERT WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "products_update_own_or_admin" ON public.products
  FOR UPDATE USING (auth.uid() = seller_id OR public.is_admin())
  WITH CHECK (auth.uid() = seller_id OR public.is_admin());
CREATE POLICY "products_delete_own_or_admin" ON public.products
  FOR DELETE USING (auth.uid() = seller_id OR public.is_admin());

-- 5. favorites
CREATE POLICY "favorites_own_all" ON public.favorites
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 6. conversations
CREATE POLICY "conversations_participants_read" ON public.conversations
  FOR SELECT USING (auth.uid() IN (buyer_id, seller_id) OR public.is_admin());
CREATE POLICY "conversations_buyer_insert" ON public.conversations
  FOR INSERT WITH CHECK (auth.uid() = buyer_id AND buyer_id <> seller_id);

-- 7. messages
CREATE POLICY "messages_participants_read" ON public.messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND auth.uid() IN (c.buyer_id, c.seller_id)
    )
  );
CREATE POLICY "messages_participants_insert" ON public.messages
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND auth.uid() IN (c.buyer_id, c.seller_id)
    )
  );

-- 8. notifications
CREATE POLICY "notifications_own_read_update" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "notifications_own_update" ON public.notifications
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 9. reports
CREATE POLICY "reports_insert_auth" ON public.reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "reports_select_own_or_admin" ON public.reports
  FOR SELECT USING (auth.uid() = reporter_id OR public.is_admin());
CREATE POLICY "reports_admin_update" ON public.reports
  FOR UPDATE USING (public.is_admin());

-- 10–15. Public CMS tables (public read, admin write only)
CREATE POLICY "website_settings_read" ON public.website_settings FOR SELECT USING (TRUE);
CREATE POLICY "website_settings_admin_write" ON public.website_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "homepage_content_read" ON public.homepage_content FOR SELECT USING (TRUE);
CREATE POLICY "homepage_content_admin_write" ON public.homepage_content FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "about_content_read" ON public.about_content FOR SELECT USING (TRUE);
CREATE POLICY "about_content_admin_write" ON public.about_content FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "developer_profiles_read" ON public.developer_profiles FOR SELECT USING (is_visible = TRUE OR public.is_admin());
CREATE POLICY "developer_profiles_admin_write" ON public.developer_profiles FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "site_banners_read" ON public.site_banners FOR SELECT USING (is_enabled = TRUE OR public.is_admin());
CREATE POLICY "site_banners_admin_write" ON public.site_banners FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "faqs_read" ON public.faqs FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "faqs_admin_write" ON public.faqs FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 16. admin_activity_logs (append-only for admins, no delete/update)
CREATE POLICY "admin_logs_select" ON public.admin_activity_logs FOR SELECT USING (public.is_admin());
CREATE POLICY "admin_logs_insert" ON public.admin_activity_logs FOR INSERT WITH CHECK (public.is_admin());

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
