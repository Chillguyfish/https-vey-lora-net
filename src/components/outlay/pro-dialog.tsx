import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Check, Crown, LoaderCircle, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { captureProOrder, createProOrder } from "@/lib/billing.functions";
import { isPro, PRO_CURRENCY } from "@/lib/billing";

export const subscriptionQuery = queryOptions({
  queryKey: ["subscription"],
  refetchOnWindowFocus: "always",
  queryFn: async () => {
    const { data, error } = await supabase.from("subscriptions").select("pro_until").maybeSingle();
    if (error) throw error;
    return data?.pro_until ?? null;
  },
});

type PayPalNS = { Buttons: (o: Record<string, unknown>) => { render: (el: HTMLElement) => Promise<void>; close: () => void } };
let sdk: Promise<PayPalNS> | null = null;
function loadPayPal(): Promise<PayPalNS> {
  const w = window as unknown as { paypal?: PayPalNS };
  if (w.paypal) return Promise.resolve(w.paypal);
  const clientId = import.meta.env["VITE_LOVABLE_CONNECTOR_PAYPAL_CLIENT_ID"];
  if (!clientId) return Promise.reject(new Error("PayPal is not configured."));
  if (sdk) return sdk;
  sdk = new Promise<PayPalNS>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${PRO_CURRENCY}&intent=capture&components=buttons`;
    s.onload = () => w.paypal ? resolve(w.paypal) : reject(new Error("PayPal failed to load"));
    s.onerror = () => { s.remove(); reject(new Error("PayPal failed to load")); };
    document.head.appendChild(s);
  }).catch((error: unknown) => { sdk = null; throw error; });
  return sdk;
}

export function ProDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const { data: proUntil } = useQuery(subscriptionQuery);
  const create = useServerFn(createProOrder);
  const capture = useServerFn(captureProOrder);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const busy = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [storageKey, setStorageKey] = useState<string | null>(null);
  const pro = isPro(proUntil);

  useEffect(() => {
    if (!open) return;
    void supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      const key = `veylora-pending-payment-${data.user.id}`;
      setStorageKey(key);
      try { setPending(localStorage.getItem(key)); } catch { /* Checkout remains usable without storage. */ }
    });
  }, [open]);

  async function confirm(orderId: string) {
    if (busy.current) return;
    busy.current = true; setConfirming(true); setError(null); setPending(orderId);
    if (storageKey) { try { localStorage.setItem(storageKey, orderId); } catch { /* Keep in-memory recovery. */ } }
    try {
      const r = await capture({ data: { orderId } });
      if (!r.ok) { setError("Payment is not completed yet. Check your PayPal activity before paying again."); return; }
      qc.setQueryData(subscriptionQuery.queryKey, r.proUntil);
      await qc.invalidateQueries({ queryKey: subscriptionQuery.queryKey });
      setPending(null);
      if (storageKey) { try { localStorage.removeItem(storageKey); } catch { /* No access decisions use storage. */ } }
      toast.success("Welcome to Veylora Pro!"); onOpenChange(false);
    } catch {
      setError("We couldn't confirm your payment. Check its status below before starting another payment.");
    } finally { busy.current = false; setConfirming(false); }
  }
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;

  useEffect(() => {
    if (!open || !box || pending) return;
    let disposed = false;
    let buttons: { close: () => void } | null = null;
    setLoading(true); setError(null);
    void loadPayPal().then(async (pp) => {
      if (disposed) return;
      const b = pp.Buttons({
        style: { shape: "rect", color: "white", label: "pay", layout: "vertical", height: 45 },
        createOrder: async () => (await create()).id,
        onApprove: ({ orderID }: { orderID: string }) => confirmRef.current(orderID),
        onCancel: () => toast.info("Checkout cancelled. Pro was not activated."),
        onError: () => { if (!disposed) setError("PayPal couldn't finish checkout. Please try again."); },
      });
      buttons = b; box.replaceChildren(); await b.render(box);
      if (!disposed) setLoading(false);
    }).catch(() => { if (!disposed) { setLoading(false); setError("Couldn't load PayPal. Check your connection and retry."); } });
    return () => { disposed = true; buttons?.close(); };
  }, [open, box, create, attempt, pending]);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!confirming) onOpenChange(next); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><Crown className="mb-2 size-8" /><DialogTitle>Veylora Pro</DialogTitle><DialogDescription>Less guesswork. More living.</DialogDescription></DialogHeader>
        <div className="space-y-5">
          <div className="border-y border-border py-5"><p className="text-5xl font-semibold">$3<span className="text-base font-normal text-muted-foreground"> / month</span></p><p className="mt-2 text-xs text-muted-foreground">One simple price. Your next month, clearer.</p></div>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-2"><Check className="size-4 shrink-0" />Personal spending insights with AI</li>
            <li className="flex items-center gap-2"><Check className="size-4 shrink-0" />Import expenses from bank messages</li>
          </ul>
          {pro && proUntil && <p className="rounded-lg border border-border p-3 text-sm">You're Pro until {new Date(proUntil).toLocaleDateString()}. Paying again adds another month.</p>}
          {pending ? <div className="space-y-3 border-y border-border py-4"><p className="text-sm">You have a payment waiting for confirmation.</p><Button className="w-full" disabled={confirming} onClick={() => void confirm(pending)}>{confirming ? <LoaderCircle className="animate-spin" /> : <ShieldCheck />}Check payment status</Button></div> : <div className="relative min-h-12" aria-busy={loading}>{loading && <p role="status" className="mb-2 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading secure checkout…</p>}<div ref={setBox} className="min-w-0" /></div>}
          {confirming && <p role="status" className="text-sm text-muted-foreground">Confirming your payment…</p>}
          {error && <div role="alert" className="space-y-2 text-sm"><p className="text-destructive">{error}</p>{!pending && <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}><RotateCcw />Retry checkout</Button>}</div>}
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />Secure checkout with PayPal or card.</p>
          <p className="text-xs text-muted-foreground">Each $3 payment gives one month. No automatic renewal.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
