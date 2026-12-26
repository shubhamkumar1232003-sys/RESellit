-- =====================================================================
-- RESellit — SUPABASE ROLE GRANTS FIX (Fixes PostgreSQL error 42501)
-- Paste into: Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to run multiple times (idempotent).
-- =====================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Backend service_role (bypasses RLS, used securely by Express server.ts only)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Public read-only access for anon (strictly filtered by RLS policies)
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

-- Authenticated student/admin access (strictly enforced by RLS policies)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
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

GRANT SELECT ON public.admin_roles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.admin_roles TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_suspended() TO anon, authenticated, service_role;

-- Ensure future tables/sequences created in public also grant access to service_role
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;

-- Reload PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
