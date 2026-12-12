/*
# Paystack payments foundation

1. Overview
   Adds provider-independent payment records and multi-method checkout.
   Money is stored as INTEGER KOBO. Payment status is kept separate from
   order status. Card and bank-transfer payments go through Paystack and are
   only marked successful after SERVER-SIDE verification or a signature-
   verified webhook — never from the frontend.

2. Modified Tables
   - `orders`
     - NEW COLUMN `payment_status` text NOT NULL DEFAULT 'unpaid'
       CHECK (payment_status IN ('unpaid','pending','paid','failed'))
       'unpaid' = pay on delivery awaiting collection;
       'pending' = initiated with Paystack; 'paid' = verified;
       'failed' = failed/cancelled/abandoned.
     - NEW COLUMN `paid_at` timestamptz NULL — when payment was confirmed.
     - `payment_method` CHECK widened from pay_on_delivery-only to
       pay_on_delivery | card | bank_transfer. Existing rows untouched.
     - Column-level UPDATE grant for payment_status added for the vendor and
       admin roles (used to record cash collection on delivery orders).

3. New Tables
   - `payments` — one row per payment attempt.
     `provider` text CHECK (provider IN ('paystack')) — extensible.
     `provider_reference` text UNIQUE NOT NULL — idempotency key for verify
     and webhooks; duplicates are impossible at the database level.
     `amount_kobo` integer NOT NULL CHECK (amount_kboe >= 0).
     `currency` text NOT NULL DEFAULT 'NGN'.
     `method` text CHECK (method IN ('card','bank_transfer','pay_on_delivery')).
     `status` text CHECK (status IN
        ('pending','successful','failed','cancelled','abandoned')).
     `access_code` / `authorization_url` from Paystack initialization.
     `paid_at` timestamptz.
     `provider_response` jsonb — the last trusted provider payload for
     audit/debug (no card data is ever stored).
   No card numbers, CVVs or tokens are stored anywhere.

4. Security (RLS, grants)
   - RLS ENABLED on `payments`.
   - SELECT: the customer who owns the order, the vendor whose store the
     order belongs to, and admins. anon gets nothing.
   - INSERT/UPDATE/DELETE: no client policies at all — only the service_role
     (edge functions) can write payment rows, so the frontend can never forge
     a successful payment.
   - `orders`: grant UPDATE (payment_status, paid_at) TO authenticated —
     scoped by the existing vendor/admin RLS policies, used to record
     pay-on-delivery collection.

5. Important Notes
   - Payment amount is validated server-side against the trusted order total
     before any success is recorded.
   - The unique reference makes duplicate webhooks and duplicate payment
     attempts safe.
*/

-- ============================================================
-- orders: payment method + payment status
-- ============================================================
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_method_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('pay_on_delivery', 'card', 'bank_transfer'));

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed'));

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_orders_payment_status
  ON public.orders (payment_status);

-- ============================================================
-- payments
-- ============================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'paystack'
    CHECK (provider IN ('paystack')),
  provider_reference text NOT NULL UNIQUE,
  provider_access_code text,
  authorization_url text,
  amount_kboe integer,
  amount_kobo integer NOT NULL CHECK (amount_kobo >= 0),
  currency text NOT NULL DEFAULT 'NGN',
  method text NOT NULL
    CHECK (method IN ('card', 'bank_transfer', 'pay_on_delivery')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'successful', 'failed', 'cancelled', 'abandoned')),
  paid_at timestamptz,
  provider_response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_reference ON public.payments (provider_reference);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments (status);

DROP TRIGGER IF EXISTS trg_payments_updated ON public.payments;
CREATE TRIGGER trg_payments_updated BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_timestamp();

-- ============================================================
-- RLS Policies
-- ============================================================

DROP POLICY IF EXISTS "Order participants can view payments" ON public.payments;
CREATE POLICY "Order participants can view payments"
ON public.payments FOR SELECT
TO authenticated
USING (
  customer_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = payments.order_id
      AND (
        o.vendor_id IN (SELECT id FROM public.vendor_profiles WHERE vendor_id = auth.uid())
        OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
      )
  )
);

-- No INSERT/UPDATE/DELETE policies for clients: payments are written only
-- by edge functions using the service role.

-- ============================================================
-- Grants
-- ============================================================
GRANT SELECT ON public.payments TO authenticated;

-- Vendors and admins record pay-on-delivery cash collection through the
-- existing vendor/admin RLS policies on orders.
GRANT UPDATE (payment_status, paid_at) ON public.orders TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payments TO service_role;
GRANT SELECT ON public.payments TO service_role;