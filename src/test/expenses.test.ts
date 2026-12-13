import { describe, expect, it } from "vitest";
import { monthlyTotals, parseMoneyInput, summarizeMonth, type Expense } from "@/lib/expenses";

const e = (amount: number, category: string, spent_on: string): Expense => ({
  id: Math.random().toString(), amount, category, note: null, spent_on,
});
const data = [e(10.1, "Food", "2026-12-01"), e(5.2, "Food", "2026-12-05"), e(40, "Bills", "2026-12-09"), e(99, "Fun", "2026-11-30")];

describe("budget input", () => {
  it("keeps different budgets instead of forcing one fixed amount", () => {
    expect(parseMoneyInput("500")).toBe(500);
    expect(parseMoneyInput("2500")).toBe(2500);
    expect(parseMoneyInput("1,000")).toBe(1000);
    expect(parseMoneyInput("1.000,50")).toBe(1000.5);
    expect(parseMoneyInput("1000,50")).toBe(1000.5);
    expect(parseMoneyInput("garbage")).toBeNaN();
  });
});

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

import { categoryStatus, filterExpenses, toCsv } from "@/lib/expenses";

describe("categoryStatus", () => {
  it("warns from 80% and flags over the limit", () => {
    expect(categoryStatus(239, 300)).toBe("ok");
    expect(categoryStatus(240, 300)).toBe("near");
    expect(categoryStatus(301, 300)).toBe("over");
    expect(categoryStatus(50, undefined)).toBe("none");
  });
});

describe("filterExpenses", () => {
  const list = [e(5, "Food", "2026-12-01"), { ...e(9, "Fun", "2026-12-02"), note: "Cinema" }];
  it("searches notes and filters by category", () => {
    expect(filterExpenses(list, "cine", undefined)).toHaveLength(1);
    expect(filterExpenses(list, undefined, "Food")).toHaveLength(1);
    expect(filterExpenses(list, "cine", "Food")).toHaveLength(0);
  });
});

describe("toCsv", () => {
  it("quotes commas and neutralises formulas", () => {
    const csv = toCsv([{ ...e(3, "Food", "2026-12-01"), note: "=SUM(A1), lunch" }], "EUR");
    expect(csv.split("\n")[1]).toBe(`2026-12-01,Food,"'=SUM(A1), lunch",3.00,EUR`);
  });
});

import { extendProUntil, isPro } from "@/lib/billing";
describe("Pro plan", () => {
  it("a payment adds one month from now when not Pro", () => {
    expect(extendProUntil(null, new Date("2026-01-15T00:00:00Z")).toISOString()).toBe("2026-02-15T00:00:00.000Z");
  });
  it("a payment while Pro extends from the current end", () => {
    expect(extendProUntil("2026-03-01T00:00:00Z", new Date("2026-02-20T00:00:00Z")).toISOString()).toBe("2026-04-01T00:00:00.000Z");
  });
  it("Pro ends after its end date", () => {
    expect(isPro("2026-01-01T00:00:00Z", new Date("2026-01-02T00:00:00Z"))).toBe(false);
  });
});
