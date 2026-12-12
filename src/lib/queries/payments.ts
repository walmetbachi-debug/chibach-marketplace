import { supabase } from '@/lib/supabase';

/**
 * Starts a Paystack payment for an order through the payment-initialize
 * edge function. The function validates ownership, amount and currency
 * server-side; the returned authorization URL is the only supported way
 * to pay by card or bank transfer.
 */
export interface InitializeResult {
  authorizationUrl: string;
  reference: string;
  accessCode: string | null;
  reused?: boolean;
}

export async function initializePayment(orderId: string, method: 'card' | 'bank_transfer'): Promise<InitializeResult> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('You need to be signed in to pay');

  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/payment-initialize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ orderId, method }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error ?? 'Payment could not be started. Please try again.');
  }
  return payload as InitializeResult;
}

export interface VerifyResult {
  status: string;
  reason?: string;
}

export async function verifyPayment(reference: string): Promise<VerifyResult> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('You need to be signed in to verify a payment');

  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/payment-verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ reference }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error ?? 'Could not verify this payment.');
  }
  return payload as VerifyResult;
}

/** Marks a pay-on-delivery order as cash-collected (vendor/admin workflow). */
export async function recordCashCollection(orderId: string): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .update({ payment_status: 'paid', paid_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('payment_method', 'pay_on_delivery')
    .neq('payment_status', 'paid');
  if (error) throw new Error('Could not record the cash payment');
}
