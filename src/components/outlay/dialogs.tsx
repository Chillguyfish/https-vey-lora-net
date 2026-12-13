import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { parseMoneyInput } from "@/lib/expenses";
import {
  budgetQuery, CATEGORIES, categoryBudgetsQuery, CURRENCIES, expensesQuery, formatMoney, recurringQuery,
  type Expense, type Recurring,
} from "@/lib/expenses";

const today = () => new Date().toISOString().slice(0, 10);
const parseAmount = parseMoneyInput;
const pill = (on: boolean) =>
  `rounded-full border px-3.5 py-1.5 text-sm transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-accent"}`;
const primaryBtn = "h-12 w-full rounded-full bg-primary font-medium text-primary-foreground disabled:opacity-60";

export function ExpenseDialog({ open, onOpenChange, expense }: { open: boolean; onOpenChange: (o: boolean) => void; expense: Expense | null }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("Food");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today());
  const [repeat, setRepeat] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount(expense ? String(expense.amount) : "");
    setCategory(expense?.category ?? "Food");
    setNote(expense?.note ?? "");
    setDate(expense?.spent_on ?? today());
    setRepeat(false);
  }, [open, expense]);

  const save = useMutation({
    mutationFn: async () => {
      const value = parseAmount(amount);
      if (!(value > 0)) throw new Error("amount");
      const row = { amount: value, category, note: note.trim() || null };
      if (expense) {
        const { error } = await supabase.from("expenses").update({ ...row, spent_on: date }).eq("id", expense.id);
        if (error) throw error;
      } else if (repeat) {
        const day = Number(date.slice(8, 10));
        const { error } = await supabase.from("recurring_expenses").insert({ ...row, day_of_month: day, next_month: `${date.slice(0, 7)}-01` });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("expenses").insert({ ...row, spent_on: date });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: expensesQuery.queryKey });
      qc.invalidateQueries({ queryKey: recurringQuery.queryKey });
      onOpenChange(false);
      toast.success(expense ? "Expense updated" : repeat ? "Monthly expense added" : "Expense added");
    },
    onError: (e) => toast.error(e instanceof Error && e.message === "amount" ? "Enter an amount above 0." : "Couldn't save. Try again."),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (!expense) return;
      const { error } = await supabase.from("expenses").delete().eq("id", expense.id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: expensesQuery.queryKey }); onOpenChange(false); toast.success("Expense deleted"); },
    onError: () => toast.error("Couldn't delete. Try again."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{expense ? "Edit expense" : "Add expense"}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-5">
          <div>
            <Label htmlFor="amount">Amount</Label>
            <Input id="amount" inputMode="decimal" autoFocus placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1.5 h-14 text-2xl font-semibold" />
          </div>
          <div>
            <Label>Category</Label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button type="button" key={c} onClick={() => setCategory(c)} aria-pressed={category === c} className={pill(category === c)}>{c}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="note">Note</Label>
              <Input id="note" maxLength={200} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="date">{repeat ? "First date" : "Date"}</Label>
              <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          {!expense && (
            <label className="flex items-center justify-between rounded-xl border border-border p-3 text-sm">
              <span>Repeat every month<span className="block text-xs text-muted-foreground">Added automatically on this day each month</span></span>
              <Switch checked={repeat} onCheckedChange={setRepeat} aria-label="Repeat every month" />
            </label>
          )}
          <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? "Saving…" : expense ? "Save changes" : "Save expense"}</button>
          {expense && (
            <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm text-destructive hover:bg-accent">
              <Trash2 className="size-4" /> Delete expense
            </button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsDialog({ open, onOpenChange, budget, currency, categoryBudgets, recurring }: {
  open: boolean; onOpenChange: (o: boolean) => void; budget: number; currency: string;
  categoryBudgets: Record<string, number>; recurring: Recurring[];
}) {
  const qc = useQueryClient();
  const [total, setTotal] = useState("");
  const [cur, setCur] = useState(currency);
  const [limits, setLimits] = useState<Record<string, string>>({});
  const initialized = useRef(false);

  useEffect(() => {
    if (!open) { initialized.current = false; return; }
    // A background refetch must never replace the user's unfinished edits.
    if (initialized.current) return;
    initialized.current = true;
    setTotal(budget ? String(budget) : "");
    setCur(currency);
    setLimits(Object.fromEntries(CATEGORIES.map((c) => [c, categoryBudgets[c] ? String(categoryBudgets[c]) : ""])));
  }, [open, budget, currency, categoryBudgets]);

  const save = useMutation({
    mutationFn: async () => {
      const n = total.trim() ? parseAmount(total) : 0;
      if (!Number.isFinite(n) || n < 0 || n > 10_000_000) throw new Error("amount");
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("auth");
      const set: { user_id: string; category: string; amount: number }[] = [];
      const cleared: string[] = [];
      for (const c of CATEGORIES) {
        const v = (limits[c] ?? "").trim();
        if (!v) { cleared.push(c); continue; }
        const a = parseAmount(v);
        if (!Number.isFinite(a) || a <= 0 || a > 10_000_000) throw new Error("amount");
        set.push({ user_id: u.user.id, category: c, amount: a });
      }
      const { data: saved, error } = await supabase.from("budgets").upsert({ user_id: u.user.id, monthly_amount: n, currency: cur, updated_at: new Date().toISOString() }).select("monthly_amount, currency").single();
      if (error) throw error;
      qc.setQueryData(budgetQuery.queryKey, { budget: Number(saved.monthly_amount), currency: saved.currency });
      if (set.length) { const r = await supabase.from("category_budgets").upsert(set); if (r.error) throw r.error; }
      if (cleared.length) { const r = await supabase.from("category_budgets").delete().in("category", cleared); if (r.error) throw r.error; }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: budgetQuery.queryKey });
      qc.invalidateQueries({ queryKey: categoryBudgetsQuery.queryKey });
      onOpenChange(false);
      toast.success("Settings saved");
    },
    onError: (e) => toast.error(e instanceof Error && e.message === "amount" ? "Enter a budget from 0 to 10,000,000; category limits must be above 0." : "Couldn't save settings. Your changes are still here."),
  });

  const stopRecurring = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recurring_expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: recurringQuery.queryKey }); toast.success("Stopped repeating"); },
    onError: () => toast.error("Couldn't remove it. Try again."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>Budgets & settings</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-6">
          <div>
            <Label>Currency</Label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {CURRENCIES.map((c) => <button type="button" key={c} onClick={() => setCur(c)} aria-pressed={cur === c} className={pill(cur === c)}>{c}</button>)}
            </div>
          </div>
          <div>
            <Label htmlFor="total-budget">Monthly budget</Label>
            <Input id="total-budget" inputMode="decimal" placeholder="No limit" value={total} onChange={(e) => setTotal(e.target.value)} className="mt-1.5 h-12 text-lg font-semibold" />
          </div>
          <div>
            <Label>Category limits</Label>
            <p className="text-xs text-muted-foreground">You'll see a warning at 80% of a limit. Leave empty for no limit.</p>
            <div className="mt-2 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
              {CATEGORIES.map((c) => (
                <label key={c} className="flex items-center gap-2 rounded-xl border border-border px-3 py-1.5">
                  <span className="w-20 shrink-0 text-sm">{c}</span>
                  <input aria-label={`${c} limit`} inputMode="decimal" placeholder="—" value={limits[c] ?? ""}
                    onChange={(e) => setLimits((p) => ({ ...p, [c]: e.target.value }))}
                    className="min-w-0 flex-1 bg-transparent py-1 text-right text-sm outline-hidden" />
                </label>
              ))}
            </div>
          </div>
          <div className="sticky bottom-0 bg-background pt-2"><Button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? "Saving…" : "Save settings"}</Button></div>
        </form>
        <div className="border-t border-border pt-5">
          <h3 className="text-sm font-medium">Monthly expenses</h3>
          {recurring.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">None yet. Turn on "Repeat every month" when adding an expense.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {recurring.map((r) => (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{r.note || r.category}</p>
                    <p className="text-xs text-muted-foreground">{r.category} · every month on day {r.day_of_month}</p>
                  </div>
                  <span className="text-sm font-medium">{formatMoney(r.amount, currency)}</span>
                  <button aria-label={`Stop repeating ${r.note || r.category}`} onClick={() => stopRecurring.mutate(r.id)} className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
