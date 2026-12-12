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

    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!paystackSecret) {
      return fail("Payments are not configured yet", 503);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) {
      return fail("Authentication required", 401);
    }

    let body: { reference?: string };
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON body", 400);
    }

    const reference = body.reference;
    if (typeof reference !== "string" || !reference) {
      return fail("reference is required", 400);
    }

    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Ownership check: the payment must belong to the signed-in customer.
    const { data: payment } = await admin
      .from("payments")
      .select("customer_id")
      .eq("provider_reference", reference)
      .maybeSingle();

    if (!payment) {
      return fail("Payment not found", 404);
    }
    if (payment.customer_id !== userData.user.id) {
      return fail("You can only verify your own payments", 403);
    }

    const result = await confirmPaystackPayment(admin, reference, paystackSecret);

    const { data: finalPayment } = await admin
      .from("payments")
      .select("status")
      .eq("provider_reference", reference)
      .maybeSingle();

    return json(
      {
        status: finalPayment?.status ?? "pending",
        reason: result.reason,
      },
      200
    );
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Unexpected server error", 500);
  }
});
