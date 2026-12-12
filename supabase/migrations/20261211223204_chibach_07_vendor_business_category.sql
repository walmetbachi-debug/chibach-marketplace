/*
# Add business_category to vendor_profiles

1. Overview
   Vendors choose a primary business category at registration. Stored on the
   store profile for display and admin review.

2. Modified Tables
   - `vendor_profiles`: NEW COLUMN `business_category` text NULL.
*/

ALTER TABLE public.vendor_profiles
  ADD COLUMN IF NOT EXISTS business_category text;