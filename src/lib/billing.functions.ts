import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { paypal } from "./paypal.server";
import { isCompletedProCapture, PRO_CURRENCY, PRO_PRICE } from "./billing";

// Creates a PayPal order for one month of Veylora Pro, tied to the signed-in user.
export const createProOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const order = await paypal("/v2/checkout/orders", {
      method: "POST",
      headers: { "PayPal-Request-Id": crypto.randomUUID() },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{ custom_id: context.userId, description: "Veylora Pro — 1 month", amount: { currency_code: PRO_CURRENCY, value: PRO_PRICE } }],
        application_context: { brand_name: "Veylora", shipping_preference: "NO_SHIPPING" },
      }),
    });
    if (typeof order.id !== "string") throw new Error("PayPal did not return an order.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("payment_orders").insert({ order_id: order.id, user_id: context.userId });
    if (error) throw new Error("Couldn't save your checkout. No payment was captured.");
    return { id: order.id };
  });

// Captures the approved order on the server and grants a month of Pro.
export const captureProOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().regex(/^[A-Z0-9]{5,40}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    // Authorize the stored order before making any request to the merchant's PayPal account.
    const { data: owned, error: ownershipError } = await context.supabase.from("payment_orders").select("order_id").eq("order_id", data.orderId).eq("user_id", context.userId).maybeSingle();
    if (ownershipError || !owned) throw new Error("This checkout doesn't belong to your account.");
    const order = await paypal(`/v2/checkout/orders/${data.orderId}`);
    const unit = order.purchase_units?.[0];
    if (unit?.custom_id !== context.userId || unit?.amount?.value !== PRO_PRICE || unit?.amount?.currency_code !== PRO_CURRENCY)
      throw new Error("This payment doesn't match your account.");
    if (order.status !== "COMPLETED" && order.status !== "APPROVED") return { ok: false, proUntil: null as string | null };
    const done = order.status === "COMPLETED" ? order
      : await paypal(`/v2/checkout/orders/${data.orderId}/capture`, { method: "POST", headers: { "PayPal-Request-Id": `cap-${data.orderId}` } });
    const capture = done.purchase_units?.[0]?.payments?.captures?.[0];
    if (done.status !== "COMPLETED" || !isCompletedProCapture(capture)) return { ok: false, proUntil: null as string | null };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: proUntil, error } = await supabaseAdmin.rpc("fulfill_pro_payment", { p_order_id: data.orderId, p_user_id: context.userId, p_capture_id: capture.id });
    if (error) throw new Error("Payment received but saving failed. Contact us with your PayPal receipt.");
    return { ok: true, proUntil };
  });
