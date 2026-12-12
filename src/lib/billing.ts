export const PRO_PRICE = "3.00";
export const PRO_CURRENCY = "USD";

/** New Pro end date after a paid month: extends from the later of now and the current end. */
export function extendProUntil(current: string | null, now: Date = new Date()): Date {
  const base = current && new Date(current) > now ? new Date(current) : new Date(now);
  const next = new Date(base);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

export function isPro(proUntil: string | null | undefined, now: Date = new Date()) {
  return !!proUntil && new Date(proUntil) > now;
}
