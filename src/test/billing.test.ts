import { describe, expect, it } from "vitest";
import { extendProUntil, isCompletedProCapture, isPro, PRO_CURRENCY, PRO_PRICE } from "@/lib/billing";

describe("Veylora Pro payments", () => {
  it("charges exactly 3 USD", () => {
    expect(PRO_PRICE).toBe("3.00");
    expect(PRO_CURRENCY).toBe("USD");
  });
  it("only accepts a completed capture for 3 USD", () => {
    const captured = { id: "CAPTURE123", status: "COMPLETED", amount: { value: "3.00", currency_code: "USD" } };
    expect(isCompletedProCapture(captured)).toBe(true);
    expect(isCompletedProCapture({ ...captured, status: "PENDING" })).toBe(false);
    expect(isCompletedProCapture({ ...captured, amount: { value: "0.01", currency_code: "USD" } })).toBe(false);
    expect(isCompletedProCapture({ ...captured, amount: { value: "3.00", currency_code: "EUR" } })).toBe(false);
    expect(isCompletedProCapture(undefined)).toBe(false);
  });
  it("expired complimentary access does not unlock Pro", () => {
    expect(isPro("2026-12-12T14:00:00Z", new Date("2026-12-12T14:12:00Z"))).toBe(false);
    expect(isPro(null)).toBe(false);
  });
  it("a payment grants one month and extends active access", () => {
    const now = new Date("2026-12-12T14:12:00Z");
    expect(extendProUntil(null, now).toISOString()).toBe("2027-01-12T14:12:00.000Z");
    expect(extendProUntil("2027-01-12T14:12:00Z", now).toISOString()).toBe("2027-02-12T14:12:00.000Z");
  });
});