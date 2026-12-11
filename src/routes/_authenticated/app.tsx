import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, LogOut, Plus, Trash2 } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, XAxis } from "recharts";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  budgetQuery, CATEGORIES, expensesQuery, formatMoney, monthlyTotals, summarizeMonth,
} from "@/lib/expenses";
import logo from "@/assets/outlay-logo.png.asset.json";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "Outlay — Track your spending" },
      { name: "description", content: "Add spending, set a monthly budget and see statistics by category and month." },
      { property: "og:title", content: "Outlay — Track your spending" },
      { property: "og:description", content: "Add spending, set a monthly budget and see statistics by category and month." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(expensesQuery), context.queryClient.ensureQueryData(budgetQuery)]),
  errorComponent: () => <p className="p-10 text-center">Couldn't load your spending. Please refresh.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Not found.</p>,
  component: AppPage,
});

const today = () => new Date().toISOString().slice(0, 10);
const shiftMonth = (m: string, by: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2000, (mo ?? 1) - 1 + by, 1)).toISOString().slice(0, 7);
};
const monthLabel = (m: string, short = false) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, short ? { month: "short", timeZone: "UTC" } : { month: "long", year: "numeric", timeZone: "UTC" });

function AppPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: expenses } = useSuspenseQuery(expensesQuery);
  const { data: budget } = useSuspenseQuery(budgetQuery);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [adding, setAdding] = useState(false);
  const [editingBudget, setEditingBudget] = useState(false);

  const s = useMemo(() => summarizeMonth(expenses, month, budget), [expenses, month, budget]);
  const trend = useMemo(() => monthlyTotals(expenses, month, 6), [expenses, month]);

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: expensesQuery.queryKey }),
    onError: () => toast.error("Couldn't delete. Try again."),
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="mx-auto min-h-screen max-w-xl bg-background px-5 pb-32">
      <header className="flex items-center justify-between py-5">
        <img src={logo.url} alt="Outlay" className="logo-mark h-7 w-auto" />
        <button onClick={signOut} aria-label="Sign out" className="rounded-full p-2 hover:bg-accent">
          <LogOut className="size-5" />
        </button>
      </header>

      <div className="flex items-center justify-between">
        <button aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-full p-2 hover:bg-accent"><ChevronLeft className="size-5" /></button>
        <h1 className="text-base font-medium">{monthLabel(month)}</h1>
        <button aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-full p-2 hover:bg-accent"><ChevronRight className="size-5" /></button>
      </div>

      <section className="mt-6 text-center">
        <p className="text-sm text-muted-foreground">Spent this month</p>
        <p className="mt-1 text-6xl font-semibold tracking-tight" data-testid="month-total">{formatMoney(s.total)}</p>
        <button onClick={() => setEditingBudget(true)} className="mt-6 w-full rounded-2xl border border-border p-4 text-left hover:bg-accent">
          {budget > 0 ? (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Budget {formatMoney(budget)}</span>
                <span className={s.overBudget ? "font-medium text-destructive" : "font-medium"}>
                  {s.overBudget ? `${formatMoney(-s.remaining)} over` : `${formatMoney(s.remaining)} left`}
                </span>
              </div>
              <Progress value={s.usedPct} className="mt-3 h-2" />
            </>
          ) : (
            <span className="text-sm text-muted-foreground">Set a monthly budget →</span>
          )}
        </button>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-medium text-muted-foreground">Last 6 months</h2>
        <div className="mt-3 h-36">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend.map((t) => ({ ...t, label: monthLabel(t.month, true) }))}>
              <XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={12} stroke="var(--muted-foreground)" />
              <Bar dataKey="total" radius={[6, 6, 6, 6]} fill="var(--primary)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {s.categories.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-medium text-muted-foreground">By category</h2>
          <ul className="mt-3 space-y-3">
            {s.categories.map((c) => (
              <li key={c.category}>
                <div className="flex justify-between text-sm"><span>{c.category}</span><span className="font-medium">{formatMoney(c.amount)}</span></div>
                <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(c.amount / s.total) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-sm font-medium text-muted-foreground">Spending</h2>
        {s.items.length === 0 ? (
          <p className="mt-6 text-center text-muted-foreground">Nothing yet this month. Tap + to add your first expense.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {s.items.map((e) => (
              <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{e.note || e.category}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.category} · {new Date(`${e.spent_on}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" })}
                  </p>
                </div>
                <span className="font-medium">{formatMoney(e.amount)}</span>
                <button aria-label={`Delete ${e.note || e.category}`} onClick={() => remove.mutate(e.id)} className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground">
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button
        onClick={() => setAdding(true)}
        aria-label="Add expense"
        className="fixed bottom-8 left-1/2 flex size-16 -translate-x-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105"
      >
        <Plus className="size-7" />
      </button>

      <AddExpenseDialog open={adding} onOpenChange={setAdding} />
      <BudgetDialog open={editingBudget} onOpenChange={setEditingBudget} current={budget} />
    </div>
  );
}

function AddExpenseDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("Food");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today());

  const add = useMutation({
    mutationFn: async () => {
      const value = Number(amount.replace(",", "."));
      if (!(value > 0)) throw new Error("amount");
      const { error } = await supabase.from("expenses").insert({ amount: value, category, note: note.trim() || null, spent_on: date });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: expensesQuery.queryKey });
      setAmount(""); setNote(""); setDate(today());
      onOpenChange(false);
      toast.success("Expense added");
    },
    onError: (e) => toast.error(e instanceof Error && e.message === "amount" ? "Enter an amount above 0." : "Couldn't save. Try again."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add expense</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); add.mutate(); }} className="space-y-5">
          <div>
            <Label htmlFor="amount">Amount</Label>
            <Input id="amount" inputMode="decimal" autoFocus placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1.5 h-14 text-2xl font-semibold" />
          </div>
          <div>
            <Label>Category</Label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button type="button" key={c} onClick={() => setCategory(c)} aria-pressed={category === c}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${category === c ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-accent"}`}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="note">Note</Label>
              <Input id="note" maxLength={200} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="date">Date</Label>
              <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          <button type="submit" disabled={add.isPending} className="h-12 w-full rounded-full bg-primary font-medium text-primary-foreground disabled:opacity-60">
            {add.isPending ? "Saving…" : "Save expense"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BudgetDialog({ open, onOpenChange, current }: { open: boolean; onOpenChange: (o: boolean) => void; current: number }) {
  const qc = useQueryClient();
  const [value, setValue] = useState(current ? String(current) : "");
  const save = useMutation({
    mutationFn: async () => {
      const n = Number(value.replace(",", ".") || "0");
      if (!(n >= 0)) throw new Error("amount");
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("auth");
      const { error } = await supabase.from("budgets").upsert({ user_id: u.user.id, monthly_amount: n, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: budgetQuery.queryKey }); onOpenChange(false); toast.success("Budget saved"); },
    onError: () => toast.error("Couldn't save the budget."),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Monthly budget</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-5">
          <Input aria-label="Monthly budget" inputMode="decimal" placeholder="0.00" value={value} onChange={(e) => setValue(e.target.value)} className="h-14 text-2xl font-semibold" />
          <button type="submit" disabled={save.isPending} className="h-12 w-full rounded-full bg-primary font-medium text-primary-foreground disabled:opacity-60">Save budget</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
