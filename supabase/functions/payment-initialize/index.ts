import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fail(message: string, status: number) {
  return json({ error: message }, status);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return fail("Method not allowed", 405);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return fail("Authentication required", 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");

    if (!paystackSecret) {
      return fail("Payments are not configured yet", 503);
    }

    // Authenticated client (respects RLS) — used to identify the caller.
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) {
      return fail("Authentication required", 401);
    }
    const userId = userData.user.id;

    let body: { orderId?: string; method?: string };
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON body", 400);
    }

    const { orderId, method } = body;
    if (typeof orderId !== "string" || !orderId) {
      return fail("orderId is required", 400);
    }
    if (method !== "card" && method !== "bank_transfer") {
      return fail("method must be card or bank_transfer", 400);
    }

    // Service client for trusted reads/writes.
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Load the order and validate ownership, state, and amount server-side.
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, order_reference, customer_id, status, payment_status, payment_method, total")
      .eq("id", orderId)
      .maybeSingle();

    if (orderError || !order) {
      return fail("Order not found", 404);
    }
    if (order.customer_id !== userId) {
      return fail("You can only pay for your own orders", 403);
    }
    if (order.payment_status === "paid") {
      return fail("This order is already paid", 409);
    }
    if (order.status === "cancelled") {
      return fail("This order was cancelled", 409);
    }

    const totalKobo = Math.round(Number(order.total) * 100);
    if (!Number.isFinite(totalKobo) || totalKobo <= 0) {
      return fail("Order total is invalid", 422);
    }

    // Reuse a still-pending payment for this order if one exists (prevents
    // duplicate transactions when the customer retries).
    const { data: existing } = await admin
      .from("payments")
      .select("provider_reference, authorization_url, access_code, status")
      .eq("order_id", orderId)
      .eq("provider", "paystack")
      .eq("method", method)
      .eq("status", "pending")
      .maybeSingle();

    if (existing?.authorization_url) {
      return json(
        {
          authorizationUrl: existing.authorization_url,
          reference: existing.provider_reference,
          accessCode: existing.access_code,
          reused: true,
        },
        200
      );
    }

    // Generate a unique reference; collisions are retried by the unique index.
    const reference = `CHB-${order.order_reference}-${method.toUpperCase().slice(0, 4)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const { data: payment, error: paymentError } = await admin
      .from("payments")
      .insert({
        order_id: orderId,
        customer_id: userId,
        provider: "paystack",
        provider_reference: reference,
        amount_kobo: totalKobo,
        currency: "NGN",
        method,
        status: "pending",
      })
      .select("id")
      .single();

    if (paymentError || !payment) {
      return fail("Could not start this payment", 500);
    }

    // Initialize the transaction with Paystack (server-to-server).
    const initResponse = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        reference,
        amount: totalKobo,
        currency: "NGN",
        email: userData.user.email,
        metadata: {
          order_id: orderId,
          order_reference: order.order_reference,
          customer_id: userId,
          method,
        },
        channels: method === "bank_transfer" ? ["bank_transfer"] : ["card"],
      }),
    });

    if (!initResponse.ok) {
      const detail = await initResponse.text().catch(() => "");
      await admin
        .from("payments")
        .update({ status: "failed", provider_response: { initError: detail.slice(0, 500) } })
        .eq("id", payment.id);
      return fail("Payment could not be started. Please try again.", 502);
    }

    const payload = await initResponse.json();
    const authorizationUrl: string | undefined = payload?.data?.authorization_url;
    const accessCode: string | undefined = payload?.data?.access_code;

    if (!authorizationUrl) {
      await admin.from("payments").update({ status: "failed" }).eq("id", payment.id);
      return fail("Payment could not be started. Please try again.", 502);
    }

    await admin
      .from("payments")
      .update({
        authorization_url: authorizationUrl,
        provider_access_code: accessCode ?? null,
      })
      .eq("id", payment.id);

    await admin
      .from("orders")
      .update({ payment_status: "pending" })
      .eq("id", orderId);

    return json(
      { authorizationUrl, reference, accessCode: accessCode ?? null },
      201
    );
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Unexpected server error", 500);
  }
});
