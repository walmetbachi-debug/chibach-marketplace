/*
# Remove stray typo column amount_kboe from payments

1. Overview
   The previous migration (chibach_04_payments) accidentally created both
   `amount_kobo` (correct) and `amount_kboe` (typo, nullable, no data).
   This migration drops the unused typo column. Verified before applying:
   public.payments contained 0 rows, so no data is lost.

2. Modified Tables
   - `payments`: drops the nullable `amount_kboe` column (always NULL,
     never referenced by any code).

3. Security
   - No policy or grant changes; the dropped column had no separate grants.
*/

ALTER TABLE public.payments
  DROP COLUMN IF EXISTS amount_kboe;