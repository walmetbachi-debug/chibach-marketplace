import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { confirmPaystackPayment } from "../_shared/paystack.ts";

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

async function isValidPaystackSignature(
  payload: string,
  signature: string | null,
  secret: string
): Promise<boolean> {
  if (!signature) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const expected = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return expected === signature;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");
    const webhookSecret = Deno.env.get("PAYSTACK_WEBHOOK_SECRET") ?? paystackSecret;

    if (!paystackSecret || !webhookSecret) {
      return json({ error: "Payments are not configured" }, 503);
    }

    const rawBody = await req.text();
    const signature = req.headers.get("x-paystack-signature");

    // Validate the signature BEFORE trusting the payload.
    const valid = await isValidPaystackSignature(rawBody, signature, webhookSecret);
    if (!valid) {
      return json({ error: "Invalid signature" }, 401);
    }

    let event: { event?: string; data?: { reference?: string } };
    try {
      event = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    const reference = event?.data?.reference;
    if (!reference) {
      return json({ received: true, note: "no reference, ignored" }, 200);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Duplicate webhook events are safe: confirmPaystackPayment is idempotent.
    const result = await confirmPaystackPayment(admin, reference, paystackSecret);

    return json({ received: true, handled: result.handled, reason: result.reason }, 200);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Unexpected server error" },
      500
    );
  }
});
