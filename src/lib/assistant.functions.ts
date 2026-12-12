import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePro } from "./pro.server";

const msg = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) });

// Answers questions about the signed-in user's own spending. Pro only.
export const askAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ messages: z.array(msg).min(1).max(20), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    try { await requirePro(context); } catch { return { answer: null as string | null, error: "Veylora Pro is needed for the AI assistant." }; }
    const sb = context.supabase;
    const [{ data: ex }, { data: b }, { data: cb }] = await Promise.all([
      sb.from("expenses").select("amount, category, note, spent_on").order("spent_on", { ascending: false }).limit(1500),
      sb.from("budgets").select("monthly_amount, currency").maybeSingle(),
      sb.from("category_budgets").select("category, amount"),
    ]);
    const currency = b?.currency ?? "EUR";
    const lines = (ex ?? []).map((e) => `${e.spent_on},${e.category},${Number(e.amount)},${(e.note ?? "").replace(/[\n,]/g, " ")}`).join("\n");
    const instructions = `You are Veylora's friendly spending coach. Today is ${data.today}. Currency: ${currency}.
Monthly budget: ${b?.monthly_amount ?? "not set"}. Category limits: ${(cb ?? []).map((c) => `${c.category} ${c.amount}`).join(", ") || "none"}.
Answer only from the user's expenses below (date,category,amount,note). Do the maths carefully, be concise, give concrete personal tips. Plain text, short bullet lines allowed. If there's no data, say so.
EXPENSES:
${lines || "(none)"}`;
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions,
        input: data.messages.map((m) => ({ role: m.role, content: m.content })),
      });
      let out = "";
      for await (const ev of stream) if (ev.type === "response.output_text.delta") out += ev.delta;
      return { answer: out.trim(), error: null };
    } catch (e) {
      console.error(e);
      return { answer: null, error: e instanceof GatewayError && e.code === "payment_required" ? "AI credits are used up." : "The assistant couldn't answer. Try again." };
    }
  });
