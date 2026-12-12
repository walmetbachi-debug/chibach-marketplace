/*
# Vendor GPS coordinates + secure signup role assignment

1. Overview
   Two changes:
   a) Store vendor GPS coordinates separately from the typed business
      address. Coordinates are captured from the device at registration and
      are recorded for logistics/reference only — they are NOT treated as
      proof of business ownership or as verification.
   b) Tighten signup role assignment: a new user's role is derived
      server-side in the existing handle_new_user trigger. Passing
      account_type = 'vendor' at signup creates a vendor account (unprivileged
      until verification is approved); every other value, including 'admin',
      falls back to 'customer'. Admin can never be self-assigned.

2. Modified Tables
   - `vendor_profiles`
     - NEW COLUMN `gps_latitude` numeric(9,6) NULL
     - NEW COLUMN `gps_longitude` numeric(9,6) NULL
     - NEW COLUMN `gps_captured_at` timestamptz NULL
   - `handle_new_user()` function updated (see above).

3. Security
   - New columns are included in the existing authenticated UPDATE grant
     pattern for vendor_profiles? No: vendors must not be able to write GPS
     columns directly (coordinates are captured once at registration by the
     app through the same authenticated insert used to create the store, so
     they are covered by the existing INSERT grant on the row). No new grants
     beyond what exists; no policy changes.
*/

ALTER TABLE public.vendor_profiles
  ADD COLUMN IF NOT EXISTS gps_latitude numeric(9,6),
  ADD COLUMN IF NOT EXISTS gps_longitude numeric(9,6),
  ADD COLUMN IF NOT EXISTS gps_captured_at timestamptz;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NULL),
    COALESCE(NEW.raw_user_meta_data->>'phone', NULL),
    CASE
      WHEN NEW.raw_user_meta_data->>'account_type' = 'vendor' THEN 'vendor'
      ELSE 'customer'
    END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;