import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { parseBankMessages } from "@/lib/import.functions";
import { expensesQuery, formatMoney } from "@/lib/expenses";

type Draft = { amount: number; category: string; note: string; spent_on: string };
const btn = "h-12 w-full rounded-full bg-primary font-medium text-primary-foreground disabled:opacity-60";

export function ImportDialog({ open, onOpenChange, currency }: { open: boolean; onOpenChange: (o: boolean) => void; currency: string }) {
  const qc = useQueryClient();
  const parse = useServerFn(parseBankMessages);
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  useEffect(() => { if (open) { setText(""); setDrafts(null); } }, [open]);

  const read = useMutation({
    mutationFn: () => parse({ data: { text, today: new Date().toISOString().slice(0, 10) } }),
    onSuccess: (r) => { if (r.error) toast.error(r.error); else if (!r.expenses.length) toast.error("No purchases found in that text."); else setDrafts(r.expenses); },
    onError: () => toast.error("Couldn't read those messages. Try again."),
  });
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("expenses").insert((drafts ?? []).map((d) => ({ ...d, note: d.note || null })));
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: expensesQuery.queryKey }); toast.success(`${drafts?.length} expenses added`); onOpenChange(false); },
    onError: () => toast.error("Couldn't save. Try again."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>Import from bank messages</DialogTitle></DialogHeader>
        {!drafts ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Paste your bank, card, Google Pay or Apple Pay notifications (emails or SMS). Several at once is fine.</p>
            <textarea aria-label="Bank messages" value={text} onChange={(e) => setText(e.target.value)} maxLength={8000} rows={8}
              placeholder="e.g. You paid $12.40 at Starbucks with your card ending 1234 on 12/12/2026"
              className="w-full rounded-xl border border-border bg-transparent p-3 text-sm outline-hidden focus:border-foreground" />
            <button onClick={() => read.mutate()} disabled={!text.trim() || read.isPending} className={btn}>{read.isPending ? "Reading…" : "Find expenses"}</button>
          </div>
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-border">
              {drafts.map((d, i) => (
                <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{d.note || d.category}</p><p className="text-xs text-muted-foreground">{d.category} · {d.spent_on}</p></div>
                  <span className="text-sm font-medium">{formatMoney(d.amount, currency)}</span>
                  <button aria-label={`Remove ${d.note}`} onClick={() => setDrafts(drafts.filter((_, j) => j !== i))} className="rounded-full px-2 text-muted-foreground hover:text-foreground">×</button>
                </li>
              ))}
            </ul>
            <button onClick={() => save.mutate()} disabled={!drafts.length || save.isPending} className={btn}>{save.isPending ? "Saving…" : `Add ${drafts.length} expenses`}</button>
            <button onClick={() => setDrafts(null)} className="h-11 w-full rounded-full text-sm hover:bg-accent">Back</button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
