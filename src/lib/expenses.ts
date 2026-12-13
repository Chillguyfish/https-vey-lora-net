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
    // Add any recurring expenses that have come due before reading.
    await supabase.rpc("apply_recurring_expenses");
    const { data, error } = await supabase
      .from("expenses")
      .select("id, amount, category, note, spent_on")
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data.map((r) => ({ ...r, amount: Number(r.amount) }));
  },
});

export const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "CAD", "AUD", "JPY", "INR", "BRL", "MXN"] as const;

export type Settings = { budget: number; currency: string };

/** Accept decimal comma and common grouped money formats without silently changing their value. */
export function parseMoneyInput(value: string): number {
  const input = value.trim().replace(/[\s\u00a0]/g, "");
  if (!input) return 0;
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(input)) return Number(input.replace(/,/g, ""));
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(input)) return Number(input.replace(/\./g, "").replace(",", "."));
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(input)) return NaN;
  return Number(input.replace(",", "."));
}

export const budgetQuery = queryOptions({
  queryKey: ["budget"],
  queryFn: async (): Promise<Settings> => {
    const { data, error } = await supabase.from("budgets").select("monthly_amount, currency").maybeSingle();
    if (error) throw error;
    return { budget: data ? Number(data.monthly_amount) : 0, currency: data?.currency ?? "EUR" };
  },
});

export const categoryBudgetsQuery = queryOptions({
  queryKey: ["category-budgets"],
  queryFn: async (): Promise<Record<string, number>> => {
    const { data, error } = await supabase.from("category_budgets").select("category, amount");
    if (error) throw error;
    return Object.fromEntries(data.map((r) => [r.category, Number(r.amount)]));
  },
});

export type Recurring = { id: string; amount: number; category: string; note: string | null; day_of_month: number };

export const recurringQuery = queryOptions({
  queryKey: ["recurring"],
  queryFn: async (): Promise<Recurring[]> => {
    const { data, error } = await supabase
      .from("recurring_expenses")
      .select("id, amount, category, note, day_of_month")
      .order("day_of_month");
    if (error) throw error;
    return data.map((r) => ({ ...r, amount: Number(r.amount) }));
  },
});

/** Spending against a category limit: "near" from 80% of the limit, "over" above it. */
export function categoryStatus(spent: number, limit: number | undefined): "none" | "ok" | "near" | "over" {
  if (!limit || limit <= 0) return "none";
  if (spent > limit) return "over";
  if (spent >= limit * 0.8) return "near";
  return "ok";
}

/** Matches note or category text (case-insensitive) and an optional exact category. */
export function filterExpenses(list: Expense[], q: string | undefined, cat: string | undefined) {
  const needle = (q ?? "").trim().toLowerCase();
  return list.filter(
    (e) =>
      (!cat || e.category === cat) &&
      (!needle || (e.note ?? "").toLowerCase().includes(needle) || e.category.toLowerCase().includes(needle)),
  );
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" : "") + v.replace(/"/g, '""')}"` : v);

export function toCsv(list: Expense[], currency: string) {
  const rows = [["Date", "Category", "Note", "Amount", "Currency"]];
  for (const e of list) rows.push([e.spent_on, e.category, e.note ?? "", e.amount.toFixed(2), currency]);
  return rows.map((r) => r.map(csvCell).join(",")).join("\n");
}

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

export const formatMoney = (n: number, currency = "EUR") =>
  new Intl.NumberFormat(undefined, { style: "currency", currency }).format(n);
