import { describe, expect, it } from "vitest";
import { monthlyTotals, summarizeMonth, type Expense } from "@/lib/expenses";

const e = (amount: number, category: string, spent_on: string): Expense => ({
  id: Math.random().toString(), amount, category, note: null, spent_on,
});
const data = [e(10.1, "Food", "2026-12-01"), e(5.2, "Food", "2026-12-05"), e(40, "Bills", "2026-12-09"), e(99, "Fun", "2026-11-30")];

describe("summarizeMonth", () => {
  it("totals only the chosen month and ranks categories", () => {
    const s = summarizeMonth(data, "2026-12", 100);
    expect(s.total).toBe(55.3);
    expect(s.categories.map((c) => c.category)).toEqual(["Bills", "Food"]);
    expect(s.remaining).toBe(44.7);
    expect(s.overBudget).toBe(false);
  });
  it("flags spending over the budget", () => {
    expect(summarizeMonth(data, "2026-12", 50).overBudget).toBe(true);
  });
  it("never flags over budget when no budget is set", () => {
    expect(summarizeMonth(data, "2026-12", 0).overBudget).toBe(false);
  });
});

describe("monthlyTotals", () => {
  it("returns oldest-first months including empty ones", () => {
    const t = monthlyTotals(data, "2026-12", 3);
    expect(t).toEqual([{ month: "2026-10", total: 0 }, { month: "2026-11", total: 99 }, { month: "2026-12", total: 55.3 }]);
  });
});
