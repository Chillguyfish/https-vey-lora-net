const GATEWAY_URL = "https://connector-gateway.lovable.dev/paypal";

export async function paypal(path: string, init: RequestInit = {}) {
  const key = process.env["LOVABLE_API_KEY"], conn = process.env["PAYPAL_API_KEY"];
  if (!key || !conn) throw new Error("Missing LOVABLE_API_KEY or PAYPAL_API_KEY");
  const res = await fetch(`${GATEWAY_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "X-Connection-Api-Key": conn, "Content-Type": "application/json", Accept: "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`PayPal ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}
