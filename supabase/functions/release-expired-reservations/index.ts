import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("RESERVATION_CRON_SECRET");
  const supplied = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || supplied !== secret) return new Response("Unauthorized", { status: 401 });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return new Response("Service not configured", { status: 500 });

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("release_expired_order_reservations");
  if (error) {
    console.error("Reservation cleanup failed", error);
    return new Response("Reservation cleanup failed", { status: 500 });
  }
  return Response.json({ released_orders: data });
});
