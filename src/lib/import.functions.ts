import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CATEGORIES } from "./expenses";
import { requirePro } from "./pro.server";

const item = z.object({ amount: z.number(), category: z.string(), note: z.string(), spent_on: z.string() });

// Turns pasted bank / card notification text into expense drafts. The user reviews them before saving.
export const parseBankMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(1).max(8000), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    try { await requirePro(context); } catch { return { expenses: [], error: "Veylora Pro is needed to import bank messages." as string | null }; }
    const schema = {
      type: "object", additionalProperties: false, required: ["expenses"],
      properties: { expenses: { type: "array", items: { type: "object", additionalProperties: false,
        required: ["amount", "category", "note", "spent_on"],
        properties: {
          amount: { type: "number" }, category: { type: "string", enum: [...CATEGORIES] },
          note: { type: "string" }, spent_on: { type: "string" },
        } } } },
    } as const;
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: `Extract every purchase/payment (money spent) from bank, card, Google Pay or Apple Pay notifications. Ignore incoming money, balances, OTP codes. note = merchant name, short. spent_on = YYYY-MM-DD; if no date use ${data.today}. amount positive number.`,
        input: data.text,
        text: { format: { type: "json_schema", name: "expenses", schema, strict: true } },
      });
      let out = "";
      for await (const ev of stream) if (ev.type === "response.output_text.delta") out += ev.delta;
      const parsed = z.object({ expenses: z.array(item) }).parse(JSON.parse(out));
      const cats: readonly string[] = CATEGORIES;
      return { expenses: parsed.expenses.filter((e) => e.amount > 0 && e.amount <= 1_000_000 && /^\d{4}-\d{2}-\d{2}$/.test(e.spent_on))
        .map((e) => ({ ...e, category: cats.includes(e.category) ? e.category : "Other", note: e.note.slice(0, 200) })), error: null as string | null };
    } catch (e) {
      console.error(e);
      return { expenses: [], error: e instanceof GatewayError && e.code === "payment_required" ? "AI credits are used up." : "Couldn't read those messages. Try again." };
    }
  });
