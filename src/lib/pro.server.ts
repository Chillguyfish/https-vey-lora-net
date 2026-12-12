import { isPro } from "./billing";
type Ctx = { supabase: { from: (t: "subscriptions") => any } };
// Server-side Pro check using the caller's own session (RLS: own row only).
export async function requirePro(ctx: Ctx) {
  const { data } = await ctx.supabase.from("subscriptions").select("pro_until").maybeSingle();
  if (!isPro(data?.pro_until)) throw new Error("PRO_REQUIRED");
}
