import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { captureProOrder, createProOrder } from "@/lib/billing.functions";
import { isPro, PRO_CURRENCY } from "@/lib/billing";

export const subscriptionQuery = queryOptions({
  queryKey: ["subscription"],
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
  sdk ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://www.paypal.com/sdk/js?client-id=${import.meta.env["VITE_LOVABLE_CONNECTOR_PAYPAL_CLIENT_ID"]}&currency=${PRO_CURRENCY}&intent=capture`;
    s.onload = () => (w.paypal ? resolve(w.paypal) : reject(new Error("PayPal failed to load")));
    s.onerror = () => { sdk = null; reject(new Error("PayPal failed to load")); };
    document.head.appendChild(s);
  });
  return sdk;
}

export function ProDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const { data: proUntil } = useQuery(subscriptionQuery);
  const create = useServerFn(createProOrder);
  const capture = useServerFn(captureProOrder);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const busy = useRef(false);
  const pro = isPro(proUntil);

  useEffect(() => {
    if (!open || !box) return;
    let buttons: { close: () => void } | null = null;
    loadPayPal().then((pp) => {
      const b = pp.Buttons({
        style: { shape: "pill", color: "white", label: "pay" },
        createOrder: async () => (await create()).id,
        onApprove: async ({ orderID }: { orderID: string }) => {
          if (busy.current) return; busy.current = true;
          try {
            const r = await capture({ data: { orderId: orderID } });
            if (r.ok) { toast.success("Welcome to Veylora Pro!"); qc.invalidateQueries({ queryKey: subscriptionQuery.queryKey }); onOpenChange(false); }
            else toast.error("Payment wasn't completed. You weren't charged.");
          } catch { toast.error("Couldn't confirm the payment. Try again."); }
          finally { busy.current = false; }
        },
        onError: () => toast.error("PayPal had a problem. Try again."),
      });
      buttons = b; box.innerHTML = ""; return b.render(box);
    }).catch(() => toast.error("Couldn't load PayPal. Check your connection."));
    return () => buttons?.close();
  }, [open, box, create, capture, qc, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Veylora Pro</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <p className="text-4xl font-semibold">$3<span className="text-base font-normal text-muted-foreground"> / month</span></p>
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li>• AI assistant for your spending</li>
            <li>• Auto-add expenses from bank messages</li>
          </ul>
          {pro && <p className="rounded-xl border border-border p-3 text-sm">You're Pro until {new Date(proUntil!).toLocaleDateString()}. Paying again adds another month.</p>}
          <div ref={setBox} className="min-h-12 rounded-xl bg-white p-2" />
          <p className="text-xs text-muted-foreground">Pay with PayPal or card. Each payment gives one month.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
