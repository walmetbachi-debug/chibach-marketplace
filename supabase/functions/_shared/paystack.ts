import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.4";

/**
 * Shared server-side confirmation of a Paystack transaction.
 * Verifies directly against the Paystack API (never trusting the frontend),
 * checks amount and currency against the trusted payment record, and is
 * idempotent through the payments.provider_reference unique key and status
 * guards. Used by both payment-verify and payment-webhook.
 */
export async function confirmPaystackPayment(
  admin: SupabaseClient,
  reference: string,
  paystackSecret: string
): Promise<{ handled: boolean; reason?: string }> {
  const { data: existing } = await admin
    .from("payments")
    .select("id, order_id, amount_kobo, currency, status")
    .eq("provider_reference", reference)
    .maybeSingle();

  if (!existing) {
    return { handled: false, reason: "unknown_reference" };
  }
  if (existing.status === "successful") {
    return { handled: true, reason: "already_successful" };
  }

  const verifyResponse = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${paystackSecret}` } }
  );
  if (!verifyResponse.ok) {
    return { handled: false, reason: "verify_request_failed" };
  }
  const payload = await verifyResponse.json();
  const data = payload?.data;
  if (!data) {
    return { handled: false, reason: "verify_bad_payload" };
  }

  const paystackStatus: string = data.status;
  const amountKobo = Number(data.amount);
  const currency: string = data.currency ?? "NGN";

  if (currency !== existing.currency) {
    await admin
      .from("payments")
      .update({
        status: "failed",
        provider_response: { error: "currency_mismatch", expected: existing.currency, got: currency },
      })
      .eq("id", existing.id);
    return { handled: true, reason: "currency_mismatch" };
  }
  if (amountKobo !== existing.amount_kobo) {
    await admin
      .from("payments")
      .update({
        status: "failed",
        provider_response: { error: "amount_mismatch", expected: existing.amount_kobo, got: amountKobo },
      })
      .eq("id", existing.id);
    return { handled: true, reason: "amount_mismatch" };
  }

  if (paystackStatus === "success") {
    await admin
      .from("payments")
      .update({
        status: "successful",
        paid_at: new Date().toISOString(),
        provider_response: data,
      })
      .eq("id", existing.id);
    await admin
      .from("orders")
      .update({ payment_status: "paid", paid_at: new Date().toISOString() })
      .eq("id", existing.order_id);
    return { handled: true, reason: "paid" };
  }

  if (paystackStatus === "abandoned") {
    await admin
      .from("payments")
      .update({ status: "abandoned", provider_response: data })
      .eq("id", existing.id);
    return { handled: true, reason: "abandoned" };
  }

  if (paystackStatus === "failed" || paystackStatus === "cancelled") {
    await admin
      .from("payments")
      .update({ status: "failed", provider_response: data })
      .eq("id", existing.id);
    await admin
      .from("orders")
      .update({ payment_status: "failed" })
      .eq("id", existing.order_id)
      .neq("payment_status", "paid");
    return { handled: true, reason: paystackStatus };
  }

  return { handled: true, reason: "pending" };
}
