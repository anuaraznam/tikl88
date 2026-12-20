import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("CHECKOUT_ALLOWED_ORIGIN") ?? "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const requiredText = (value: unknown, max: number): string => {
  if (typeof value !== "string") throw new Error("Invalid customer details.");
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > max) throw new Error("Invalid customer details.");
  return cleaned;
};

const hashToken = async (token: string) => {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
};

const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json({ error: "Checkout service is not configured." }, 500);
    }

    const service = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let userId: string | null = null;
    const authorization = req.headers.get("Authorization");
    if (authorization) {
      const token = authorization.replace(/^Bearer\s+/i, "");
      const authClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await authClient.auth.getUser(token);
      if (error || !data.user) return json({ error: "Your session is invalid. Sign in again." }, 401);
      userId = data.user.id;
    }

    const body = await req.json();
    const customerInput = body?.customer;
    const cart = body?.items;
    if (!customerInput || !Array.isArray(cart) || cart.length < 1 || cart.length > 30) {
      return json({ error: "Provide customer details and a valid cart." }, 400);
    }

    const customer = {
      name: requiredText(customerInput.name, 120),
      email: requiredText(customerInput.email, 254).toLowerCase(),
      phone: requiredText(customerInput.phone, 40),
      address1: requiredText(customerInput.address1, 180),
      address2: typeof customerInput.address2 === "string" ? customerInput.address2.trim().slice(0, 180) : "",
      city: requiredText(customerInput.city, 100),
      state: requiredText(customerInput.state, 80).toUpperCase(),
      postcode: requiredText(customerInput.postcode, 16),
      country: "MY",
    };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
      return json({ error: "Enter a valid email address." }, 400);
    }
    if (!/^[0-9A-Z -]{3,16}$/.test(customer.postcode)) {
      return json({ error: "Enter a valid Malaysian postcode." }, 400);
    }

    const quantities = new Map<string, number>();
    for (const line of cart) {
      if (!line || typeof line.variant_id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(line.variant_id)) {
        throw new Error("The cart contains an invalid item.");
      }
      const quantity = Number(line.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        throw new Error("Each item quantity must be between 1 and 20.");
      }
      const combined = (quantities.get(line.variant_id) ?? 0) + quantity;
      if (combined > 20) throw new Error("Combined quantity for an item cannot exceed 20.");
      quantities.set(line.variant_id, combined);
    }
    const items = Array.from(quantities, ([variant_id, quantity]) => ({ variant_id, quantity }));

    const { data: rate, error: rateError } = await service
      .from("shipping_rates")
      .select("fee_sen")
      .eq("country_code", "MY")
      .eq("state_code", customer.state)
      .eq("active", true)
      .maybeSingle();
    if (rateError) throw new Error("Unable to verify the shipping rate.");
    if (!rate) return json({ error: "Shipping is not configured for the selected state yet." }, 422);

    const guestToken = userId ? null : randomToken();
    const guestTokenHash = guestToken ? await hashToken(guestToken) : null;

    const { data: orderRows, error: orderError } = await service.rpc("create_checkout_order", {
      p_user_id: userId,
      p_guest_token_hash: guestTokenHash,
      p_customer: customer,
      p_shipping_fee_sen: rate.fee_sen,
      p_items: items,
    });
    if (orderError) {
      console.error("create_checkout_order failed", orderError);
      const message = orderError.message.includes("Insufficient stock")
        ? "One or more items no longer have enough stock."
        : orderError.message.includes("unavailable")
        ? "One or more selected items are no longer available."
        : "Unable to create this order. Check the cart and try again.";
      return json({ error: message }, 409);
    }

    const order = orderRows?.[0];
    if (!order) return json({ error: "Order creation returned no result." }, 500);

    return json({
      order_id: order.order_id,
      order_number: order.order_number,
      currency: "MYR",
      subtotal_sen: order.subtotal_sen,
      shipping_fee_sen: rate.fee_sen,
      total_sen: order.total_sen,
      reservation_expires_at: order.reservation_expires_at,
      payment_status: "unpaid",
      next_step: "payment_provider_not_configured",
      ...(guestToken ? { guest_access_token: guestToken } : {}),
    }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected checkout error.";
    return json({ error: message }, 400);
  }
});
