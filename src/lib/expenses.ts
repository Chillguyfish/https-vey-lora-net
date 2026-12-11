import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const CATEGORIES = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Home",
  "Health",
  "Fun",
  "Travel",
  "Other",
] as const;

export type Expense = {
  id: string;
  amount: number;
  category: string;
  note: string | null;
  spent_on: string;
};

export const expensesQuery = queryOptions({
  queryKey: ["expenses"],
  queryFn: async (): Promise<Expense[]> => {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, amount, category, note, spent_on")
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data.map((r) => ({ ...r, amount: Number(r.amount) }));
  },
});

export const budgetQuery = queryOptions({
  queryKey: ["budget"],
  queryFn: async (): Promise<number> => {
    const { data, error } = await supabase.from("budgets").select("monthly_amount").maybeSingle();
    if (error) throw error;
    return data ? Number(data.monthly_amount) : 0;
  },
});

/** "YYYY-MM" key of a "YYYY-MM-DD" date. */
export const monthKey = (date: string) => date.slice(0, 7);

export function summarizeMonth(expenses: Expense[], month: string, budget: number) {
  const inMonth = expenses.filter((e) => monthKey(e.spent_on) === month);
  const total = Math.round(inMonth.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  const byCategory = new Map<string, number>();
  for (const e of inMonth) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
  const categories = [...byCategory.entries()]
    .map(([category, amount]) => ({ category, amount: Math.round(amount * 100) / 100 }))
    .sort((a, b) => b.amount - a.amount);
  const remaining = Math.round((budget - total) * 100) / 100;
  const usedPct = budget > 0 ? Math.min(100, (total / budget) * 100) : 0;
  return { items: inMonth, total, categories, remaining, usedPct, overBudget: budget > 0 && total > budget };
}

/** Totals for the last `count` months ending at `month`, oldest first. */
export function monthlyTotals(expenses: Expense[], month: string, count = 6) {
  const [y, m] = month.split("-").map(Number);
  const out: { month: string; total: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 - i, 1));
    const key = d.toISOString().slice(0, 7);
    const total = expenses.filter((e) => monthKey(e.spent_on) === key).reduce((s, e) => s + e.amount, 0);
    out.push({ month: key, total: Math.round(total * 100) / 100 });
  }
  return out;
}

export const formatMoney = (n: number) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR" }).format(n);
