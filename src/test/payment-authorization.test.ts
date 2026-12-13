import { beforeEach, describe, expect, it, vi } from "vitest";

const { paypal, rpc, owned } = vi.hoisted(() => ({ paypal: vi.fn(), rpc: vi.fn(), owned: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/paypal.server", () => ({ paypal }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
import { captureProOrder } from "@/lib/billing.functions";

const userId = "11111111-1111-4111-8111-111111111111";
const orderId = "ORDER12345";
const call = captureProOrder as unknown as (args: { data: { orderId: string }; context: { userId: string; supabase: { from: () => unknown } } }) => Promise<unknown>;
function context() {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: owned };
  return { userId, supabase: { from: () => chain } };
}
beforeEach(() => { paypal.mockReset(); rpc.mockReset(); owned.mockReset(); });
describe("payment authorization", () => {
  it("never looks up another buyer's unstored order", async () => {
    owned.mockResolvedValue({ data: null, error: null });
    await expect(call({ data: { orderId }, context: context() })).rejects.toThrow("doesn't belong");
    expect(paypal).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("fulfills a verified 3 USD capture through atomic payment recording", async () => {
    owned.mockResolvedValue({ data: { order_id: orderId }, error: null });
    paypal.mockResolvedValue({ status: "COMPLETED", purchase_units: [{ custom_id: userId, amount: { value: "3.00", currency_code: "USD" }, payments: { captures: [{ id: "CAPTURE123", status: "COMPLETED", amount: { value: "3.00", currency_code: "USD" } }] } }] });
    rpc.mockResolvedValue({ data: "2027-01-13T00:00:00Z", error: null });
    await expect(call({ data: { orderId }, context: context() })).resolves.toEqual({ ok: true, proUntil: "2027-01-13T00:00:00Z" });
    expect(rpc).toHaveBeenCalledWith("fulfill_pro_payment", { p_order_id: orderId, p_user_id: userId, p_capture_id: "CAPTURE123" });
  });
});