-- RESellit — Supabase Storage Buckets & Security Policies

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('site-assets', 'site-assets', TRUE, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/x-icon']),
  ('developer-photos', 'developer-photos', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Public read for display buckets
CREATE POLICY "Public read product images" ON storage.objects
  FOR SELECT USING (bucket_id IN ('product-images', 'avatars', 'site-assets', 'developer-photos'));

-- Authenticated users upload to their own folder inside product-images and avatars
CREATE POLICY "Users upload own product images" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'product-images'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users delete own product images" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users upload own avatar" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'avatars'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Only admins can upload/replace/delete site-assets and developer-photos
CREATE POLICY "Admins manage site and developer assets" ON storage.objects
  FOR ALL USING (
    bucket_id IN ('site-assets', 'developer-photos')
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id IN ('site-assets', 'developer-photos')
    AND public.is_admin()
  );
