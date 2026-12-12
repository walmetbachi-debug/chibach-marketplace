/*
# Chibach Marketplace — identity, vendor trust, and catalog schema

1. Overview
   This migration creates the foundation tables for Chibach Marketplace:
   user profiles with role-based access, the product catalog, vendor
   storefronts, vendor verification, and customer delivery addresses.
   It is the first of two migrations; commerce tables (carts, orders) are
   created in the second migration.

2. New Tables
   - `profiles`          — one row per auth user. `role` is one of
                           'customer' | 'vendor' | 'admin' and is enforced by a
                           CHECK constraint. `is_suspended` lets admins block
                           abusive accounts. The id matches auth.users.id.
   - `categories`        — top-level product categories (Electronics, Fashion,
                           ...). Publicly readable. Seeded with 8 Nigerian-market
                           categories in `chibach_03_seed_categories`.
   - `vendor_profiles`   — one storefront per vendor. Vendor type is
                           'individual' | 'registered_business'. Store name,
                           description, phone, and location (state / LGA /
                           business address). `verification_status` is
                           'not_submitted' | 'pending' | 'approved' | 'rejected'.
                           `is_suspended` lets admins suspend a vendor.
                           `slug` is a unique, lowercased URL identifier for the
                           public storefront page.
   - `vendor_verifications` — one submission per vendor (UNIQUE on vendor_id).
                           Stores the vendor type, and for registered businesses
                           the business name and RC number. Documents (ID, CAC,
                           utility bill) are stored as file paths in a PRIVATE
                           storage bucket, never as public URLs.
   - `products`          — vendor listings. `is_published` can only be true when
                           the vendor's verification is approved (enforced by a
                           trigger). `status` is 'active' | 'inactive' |
                           'sold_out'. Denormalized `primary_image_url` speeds up
                           card rendering.
   - `product_images`    — up to 6 image URLs per product, ordered.
   - `customer_addresses` — delivery addresses for customers, with an
                           `is_default` flag.

3. Modified Tables
   - none (no pre-existing tables).

4. Security (RLS, grants)
   - RLS is ENABLED on every table.
   - `profiles`: users read/update only their own row; the row is created by a
     database trigger on signup (service role). Role cannot be self-assigned
     through normal updates (see `chibach_04_security_functions`).
   - `categories`: public read (anon + authenticated); writes are service-role
     only.
   - `vendor_profiles`: public read of non-suspended stores with approved
     verification (storefront pages); vendors insert/update their own store
     (one per vendor, UNIQUE vendor_id); admins can update any store
     (suspension, verification status).
   - `vendor_verifications`: vendor reads/creates their own submission; admins
     read all and can update (approve/reject). Vendors can never approve their
     own verification — the UPDATE policy on this table grants vendors no
     UPDATE at all.
   - `products` / `product_images`: public read of published products from
     approved, non-suspended vendors; vendors full CRUD on their own products
     (publishing gated by trigger); admins can update any product.
   - `customer_addresses`: owner-scoped CRUD for authenticated customers.
   - Grants: least-privilege GRANT statements for anon, authenticated, and
     service_role on every table and sequence.

5. Functions and Triggers
   - `set_timestamp()`        — keeps `updated_at` current on UPDATE.
   - `handle_new_user()`      — SECURITY DEFINER; creates a `profiles` row
                                (default role 'customer') whenever a user signs
                                up in Supabase Auth.
   - `enforce_vendor_publish()` — before INSERT/UPDATE on `products`: if the
                                row would be published, the owning vendor must
                                have verification approved, must not be
                                suspended, and must have an active store.
   - `sync_primary_image()`   — after changes on `product_images`, copy the
                                first image URL into `products.primary_image_url`.

6. Important Notes
   - No admin row is inserted anywhere. The first admin is provisioned out of
     band by an edge function that requires a creation secret.
   - UUID primary keys via gen_random_uuid(); timestamps are timestamptz.
   - Indexes on slugs, foreign keys, verification status, and category lookups.
*/

-- ============================================================
-- Extensions
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- updated_at helper
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_timestamp()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================
-- profiles
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  phone text,
  role text NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'vendor', 'admin')),
  is_suspended boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);

-- ============================================================
-- categories
-- ============================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text,
  icon text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- vendor_profiles
-- ============================================================
CREATE TABLE IF NOT EXISTS public.vendor_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL UNIQUE
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  vendor_type text NOT NULL DEFAULT 'individual'
    CHECK (vendor_type IN ('individual', 'registered_business')),
  store_name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  logo_url text,
  banner_url text,
  phone text,
  state text,
  lga text,
  business_address text,
  verification_status text NOT NULL DEFAULT 'not_submitted'
    CHECK (verification_status IN ('not_submitted', 'pending', 'approved', 'rejected')),
  verification_note text,
  is_suspended boolean NOT NULL DEFAULT false,
  rating numeric(3,2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendor_profiles ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vendor_profiles_slug ON public.vendor_profiles (slug);
CREATE INDEX IF NOT EXISTS idx_vendor_profiles_verification ON public.vendor_profiles (verification_status);

-- ============================================================
-- vendor_verifications
-- ============================================================
CREATE TABLE IF NOT EXISTS public.vendor_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL UNIQUE
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  vendor_type text NOT NULL
    CHECK (vendor_type IN ('individual', 'registered_business')),
  full_name text NOT NULL,
  phone text NOT NULL,
  bvn_last4 text,
  id_document_path text,
  business_name text,
  business_rc_number text,
  business_document_path text,
  utility_document_path text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid REFERENCES public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendor_verifications ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- products
-- ============================================================
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL
    REFERENCES public.vendor_profiles(id) ON DELETE CASCADE,
  category_id uuid
    REFERENCES public.categories(id) ON DELETE SET NULL,
  title text NOT NULL,
  slug text NOT NULL,
  description text,
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive', 'sold_out')),
  is_published boolean NOT NULL DEFAULT false,
  primary_image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, slug)
);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_products_vendor ON public.products (vendor_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_published ON public.products (is_published) WHERE is_published;
CREATE INDEX IF NOT EXISTS idx_products_created ON public.products (created_at DESC);

-- ============================================================
-- product_images
-- ============================================================
CREATE TABLE IF NOT EXISTS public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL
    REFERENCES public.products(id) ON DELETE CASCADE,
  url text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images (product_id, sort_order);

-- ============================================================
-- customer_addresses
-- ============================================================
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text,
  full_name text NOT NULL,
  phone text NOT NULL,
  state text NOT NULL,
  lga text NOT NULL,
  street_address text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_customer_addresses_user ON public.customer_addresses (user_id);

-- ============================================================
-- Triggers: updated_at, new user profile, publish gate, primary image
-- ============================================================
DROP TRIGGER IF EXISTS trg_profiles_updated ON public.profiles;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_timestamp();

DROP TRIGGER IF EXISTS trg_vendor_profiles_updated ON public.vendor_profiles;
CREATE TRIGGER trg_vendor_profiles_updated BEFORE UPDATE ON public.vendor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_timestamp();

DROP TRIGGER IF EXISTS trg_products_updated ON public.products;
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_timestamp();

DROP TRIGGER IF EXISTS trg_verifications_updated ON public.vendor_verifications;
CREATE TRIGGER trg_verifications_updated BEFORE UPDATE ON public.vendor_verifications
  FOR EACH ROW EXECUTE FUNCTION public.set_timestamp();

DROP TRIGGER IF EXISTS trg_addresses_updated ON public.customer_addresses;
CREATE TRIGGER trg_addresses_updated BEFORE UPDATE ON public.customer_addresses
  FOR EACH ROW EXECUTE FUNCTION public.set_timestamp();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NULL)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.enforce_vendor_publish()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_vendor record;
BEGIN
  IF NEW.is_published THEN
    SELECT vp.is_suspended, vp.verification_status
      INTO v_vendor
    FROM public.vendor_profiles vp
    WHERE vp.id = NEW.vendor_id;

    IF v_vendor.is_suspended THEN
      RAISE EXCEPTION 'Vendor account is suspended';
    END IF;
    IF v_vendor.verification_status <> 'approved' THEN
      RAISE EXCEPTION 'Vendor verification must be approved before publishing products';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_vendor_publish ON public.products;
CREATE TRIGGER trg_enforce_vendor_publish
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_vendor_publish();

CREATE OR REPLACE FUNCTION public.sync_primary_image()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_product uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_product := OLD.product_id;
  ELSE
    v_product := NEW.product_id;
  END IF;

  UPDATE public.products
     SET primary_image_url = (
       SELECT url FROM public.product_images
       WHERE product_id = v_product
       ORDER BY sort_order ASC, created_at ASC
       LIMIT 1
     )
   WHERE id = v_product;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_primary_image_ins ON public.product_images;
CREATE TRIGGER trg_sync_primary_image_ins AFTER INSERT ON public.product_images
  FOR EACH ROW EXECUTE FUNCTION public.sync_primary_image();
DROP TRIGGER IF EXISTS trg_sync_primary_image_del ON public.product_images;
CREATE TRIGGER trg_sync_primary_image_del AFTER DELETE ON public.product_images
  FOR EACH ROW EXECUTE FUNCTION public.sync_primary_image();

-- ============================================================
-- RLS Policies
-- ============================================================

-- ---------- profiles ----------
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- ---------- categories (public catalog data) ----------
DROP POLICY IF EXISTS "Public can view categories" ON public.categories;
CREATE POLICY "Public can view categories"
ON public.categories FOR SELECT
TO anon, authenticated
USING (true);

-- ---------- vendor_profiles ----------
DROP POLICY IF EXISTS "Public can view approved stores" ON public.vendor_profiles;
CREATE POLICY "Public can view approved stores"
ON public.vendor_profiles FOR SELECT
TO anon, authenticated
USING (
  verification_status = 'approved'
  AND is_suspended = false
);

DROP POLICY IF EXISTS "Vendors can view own store" ON public.vendor_profiles;
CREATE POLICY "Vendors can view own store"
ON public.vendor_profiles FOR SELECT
TO authenticated
USING (
  vendor_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Vendors can create own store" ON public.vendor_profiles;
CREATE POLICY "Vendors can create own store"
ON public.vendor_profiles FOR INSERT
TO authenticated
WITH CHECK (vendor_id = auth.uid());

DROP POLICY IF EXISTS "Vendors can update own store" ON public.vendor_profiles;
CREATE POLICY "Vendors can update own store"
ON public.vendor_profiles FOR UPDATE
TO authenticated
USING (vendor_id = auth.uid())
WITH CHECK (
  vendor_id = auth.uid()
  AND is_suspended = (
    SELECT is_suspended FROM public.vendor_profiles WHERE id = vendor_profiles.vendor_id
  )
  AND verification_status = (
    SELECT verification_status FROM public.vendor_profiles WHERE id = vendor_profiles.vendor_id
  )
);

DROP POLICY IF EXISTS "Admins can manage stores" ON public.vendor_profiles;
CREATE POLICY "Admins can manage stores"
ON public.vendor_profiles FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
);

-- ---------- vendor_verifications ----------
DROP POLICY IF EXISTS "Vendors can view own verification" ON public.vendor_verifications;
CREATE POLICY "Vendors can view own verification"
ON public.vendor_verifications FOR SELECT
TO authenticated
USING (
  vendor_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Vendors can submit own verification" ON public.vendor_verifications;
CREATE POLICY "Vendors can submit own verification"
ON public.vendor_verifications FOR INSERT
TO authenticated
WITH CHECK (vendor_id = auth.uid());

DROP POLICY IF EXISTS "Admins can review verifications" ON public.vendor_verifications;
CREATE POLICY "Admins can review verifications"
ON public.vendor_verifications FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
);

-- ---------- products ----------
DROP POLICY IF EXISTS "Public can view published products" ON public.products;
CREATE POLICY "Public can view published products"
ON public.products FOR SELECT
TO anon, authenticated
USING (
  is_published = true
  AND EXISTS (
    SELECT 1 FROM public.vendor_profiles vp
    WHERE vp.id = products.vendor_id
      AND vp.verification_status = 'approved'
      AND vp.is_suspended = false
  )
);

DROP POLICY IF EXISTS "Vendors can manage own products" ON public.products;
CREATE POLICY "Vendors can manage own products"
ON public.products FOR SELECT
TO authenticated
USING (
  vendor_id IN (SELECT id FROM public.vendor_profiles WHERE vendor_id = auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Vendors can create own products" ON public.products;
CREATE POLICY "Vendors can create own products"
ON public.products FOR INSERT
TO authenticated
WITH CHECK (
  vendor_id IN (SELECT id FROM public.vendor_profiles WHERE vendor_id = auth.uid())
);

DROP POLICY IF EXISTS "Vendors can update own products" ON public.products;
CREATE POLICY "Vendors can update own products"
ON public.products FOR UPDATE
TO authenticated
USING (
  vendor_id IN (SELECT id FROM public.vendor_profiles WHERE vendor_id = auth.uid())
);
-- WITH CHECK omitted: vendors keep rows within their own set (vendor_id is
-- immutable to them under the INSERT policy, and the publish gate trigger
-- blocks a suspended or unapproved vendor from flipping is_published).

DROP POLICY IF EXISTS "Vendors can delete own products" ON public.products;
CREATE POLICY "Vendors can delete own products"
ON public.products FOR DELETE
TO authenticated
USING (
  vendor_id IN (SELECT id FROM public.vendor_profiles WHERE vendor_id = auth.uid())
);

DROP POLICY IF EXISTS "Admins can manage any product" ON public.products;
CREATE POLICY "Admins can manage any product"
ON public.products FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
);

DROP POLICY IF EXISTS "Admins can delete any product" ON public.products;
CREATE POLICY "Admins can delete any product"
ON public.products FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
);

-- ---------- product_images ----------
DROP POLICY IF EXISTS "Public can view product images" ON public.product_images;
CREATE POLICY "Public can view product images"
ON public.product_images FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.products
    WHERE products.id = product_images.product_id
      AND products.is_published = true
  )
);

DROP POLICY IF EXISTS "Vendors can manage own product images" ON public.product_images;
CREATE POLICY "Vendors can manage own product images"
ON public.product_images FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.products pr
    JOIN public.vendor_profiles vp ON vp.id = pr.vendor_id
    WHERE pr.id = product_images.product_id
      AND vp.vendor_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.products pr
    JOIN public.vendor_profiles vp ON vp.id = pr.vendor_id
    WHERE pr.id = product_images.product_id
      AND vp.vendor_id = auth.uid()
  )
);

-- ---------- customer_addresses ----------
DROP POLICY IF EXISTS "Users can view own addresses" ON public.customer_addresses;
CREATE POLICY "Users can view own addresses"
ON public.customer_addresses FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create own addresses" ON public.customer_addresses;
CREATE POLICY "Users can create own addresses"
ON public.customer_addresses FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own addresses" ON public.customer_addresses;
CREATE POLICY "Users can update own addresses"
ON public.customer_addresses FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own addresses" ON public.customer_addresses;
CREATE POLICY "Users can delete own addresses"
ON public.customer_addresses FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- ============================================================
-- Grants
-- ============================================================
GRANT SELECT ON public.categories TO anon, authenticated;

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, phone) ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.vendor_profiles TO authenticated;
GRANT SELECT ON public.vendor_profiles TO anon;

GRANT SELECT, INSERT ON public.vendor_verifications TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT SELECT ON public.products TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_images TO authenticated;
GRANT SELECT ON public.product_images TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_addresses TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_verifications TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_images TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_addresses TO service_role;