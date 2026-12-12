/*
# Seed product categories and set up storage buckets

1. Overview
   Seeds the eight launch categories for the Nigerian marketplace with
   explicit, stable UUIDs (so re-running or rebuilding the database produces
   the same ids), and creates the two storage buckets:
   - `product-images` (public read) for vendor product photos.
   - `vendor-documents` (fully private) for verification documents.

2. Data
   - Categories: Electronics, Fashion, Phones & Tablets, Home & Kitchen,
     Health & Beauty, Groceries, Computing, Sports & Fitness.
   Idempotent via ON CONFLICT (id) DO NOTHING.

3. Security
   - Storage: product-images gets public read + authenticated vendor uploads
     scoped to their own folder; vendor-documents is private — vendors can
     only upload/read files inside their own user folder, and admins can read
     for verification review. No public access whatsoever.
*/

INSERT INTO public.categories (id, name, slug, icon) VALUES
  ('11111111-1111-1111-1111-111111111101', 'Electronics', 'electronics', 'tv'),
  ('11111111-1111-1111-1111-111111111102', 'Fashion', 'fashion', 'shirt'),
  ('11111111-1111-1111-1111-111111111103', 'Phones & Tablets', 'phones-tablets', 'smartphone'),
  ('11111111-1111-1111-1111-111111111104', 'Home & Kitchen', 'home-kitchen', 'armchair'),
  ('11111111-1111-1111-1111-111111111105', 'Health & Beauty', 'health-beauty', 'heart-pulse'),
  ('11111111-1111-1111-1111-111111111106', 'Groceries', 'groceries', 'shopping-basket'),
  ('11111111-1111-1111-1111-111111111107', 'Computing', 'computing', 'laptop'),
  ('11111111-1111-1111-1111-111111111108', 'Sports & Fitness', 'sports-fitness', 'dumbbell')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- Storage buckets
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('vendor-documents', 'vendor-documents', false)
ON CONFLICT (id) DO NOTHING;

-- ---------- product-images policies ----------
DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
CREATE POLICY "Public read product images"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Authenticated vendors upload product images" ON storage.objects;
CREATE POLICY "Authenticated vendors upload product images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'product-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Vendors manage own product image files" ON storage.objects;
CREATE POLICY "Vendors manage own product image files"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'product-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Vendors delete own product image files" ON storage.objects;
CREATE POLICY "Vendors delete own product image files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'product-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- ---------- vendor-documents policies (private bucket) ----------
DROP POLICY IF EXISTS "Vendors upload own verification documents" ON storage.objects;
CREATE POLICY "Vendors upload own verification documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'vendor-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Vendors read own verification documents" ON storage.objects;
CREATE POLICY "Vendors read own verification documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'vendor-documents'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  )
);

DROP POLICY IF EXISTS "Vendors delete own verification documents" ON storage.objects;
CREATE POLICY "Vendors delete own verification documents"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'vendor-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);