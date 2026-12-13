import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Crown, Sparkles, Download, Inbox, LogOut, Plus, Repeat, Search, SlidersHorizontal, X } from "lucide-react";
import { z } from "zod";
import { Bar, BarChart, ResponsiveContainer, XAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { ExpenseDialog, SettingsDialog } from "@/components/outlay/dialogs";
import { ImportDialog } from "@/components/outlay/import-dialog";
import { ProDialog, subscriptionQuery } from "@/components/outlay/pro-dialog";
import { AssistantDialog } from "@/components/outlay/assistant-dialog";
import { isPro } from "@/lib/billing";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/outlay/brand";
import {
  budgetQuery, CATEGORIES, categoryBudgetsQuery, categoryStatus, expensesQuery, filterExpenses, formatMoney,
  monthlyTotals, recurringQuery, summarizeMonth, toCsv, type Expense,
} from "@/lib/expenses";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "Veylora — Track your spending" },
      { name: "description", content: "Add spending, set a monthly budget and see statistics by category and month." },
      { property: "og:title", content: "Veylora — Track your spending" },
      { property: "og:description", content: "Add spending, set a monthly budget and see statistics by category and month." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: z.object({ q: z.string().optional(), cat: z.string().optional() }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(expensesQuery),
      context.queryClient.ensureQueryData(budgetQuery),
      context.queryClient.ensureQueryData(categoryBudgetsQuery),
      context.queryClient.ensureQueryData(recurringQuery),
      context.queryClient.ensureQueryData(subscriptionQuery),
    ]),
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
  const routeNavigate = Route.useNavigate();
  const { q, cat } = Route.useSearch();
  const { data: expenses } = useSuspenseQuery(expensesQuery);
  const { data: settings } = useSuspenseQuery(budgetQuery);
  const { data: catBudgets } = useSuspenseQuery(categoryBudgetsQuery);
  const { data: recurring } = useSuspenseQuery(recurringQuery);
  const { budget, currency } = settings;
  const money = (n: number) => formatMoney(n, currency);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [editing, setEditing] = useState<Expense | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [proOpen, setProOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const { data: proUntil } = useSuspenseQuery(subscriptionQuery);
  const pro = isPro(proUntil);
  const proOnly = (open: () => void) => () => (pro ? open() : setProOpen(true));

  const s = useMemo(() => summarizeMonth(expenses, month, budget), [expenses, month, budget]);
  const trend = useMemo(() => monthlyTotals(expenses, month, 6), [expenses, month]);
  const searching = Boolean(q?.trim() || cat);
  // Searching looks across every month; otherwise show the selected month.
  const shown = useMemo(() => (searching ? filterExpenses(expenses, q, cat) : s.items), [searching, expenses, q, cat, s.items]);
  const shownTotal = shown.reduce((sum, e) => sum + e.amount, 0);
  const warnings = s.categories.filter((c) => ["near", "over"].includes(categoryStatus(c.amount, catBudgets[c.category])));

  const setSearch = (next: { q?: string; cat?: string }) =>
    routeNavigate({ to: ".", search: (prev) => {
      const merged = { ...prev, ...next };
      return { ...(merged.q ? { q: merged.q } : {}), ...(merged.cat ? { cat: merged.cat } : {}) };
    }, replace: true });

  function openExpense(e: Expense | null) { setEditing(e); setDialogOpen(true); }

  function exportCsv() {
    const list = searching ? shown : expenses;
    const blob = new Blob([toCsv(list, currency)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `outlay-expenses-${today()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const iconBtn = "rounded-full p-2 hover:bg-accent";

  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-background px-5 pb-36 pt-[env(safe-area-inset-top)]">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border py-5">
        <div className="min-w-0"><Brand /><p className="mt-1 text-xs text-muted-foreground">Less guesswork. More living.</p></div>
        {pro && <span data-testid="pro-badge" className="shrink-0 rounded-full border border-border px-3 py-1 text-xs font-medium">Pro</span>}
      </header>
      <nav aria-label="Tracker tools" className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-40 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 grid-cols-7 items-center gap-1 rounded-full border border-border bg-card/95 p-2 shadow-lg backdrop-blur-md">
          <Button variant="ghost" size="icon" onClick={() => setProOpen(true)} aria-label="Veylora Pro" title="Veylora Pro" className={iconBtn}><Crown className="size-5" /></Button>
          <Button variant="ghost" size="icon" onClick={proOnly(() => { setAskOpen(true); window.__lovableEvents?.track?.("project.spending_assistant_opened"); })} aria-label="Ask Veylora" title="Ask Veylora" className={iconBtn}><Sparkles className="size-5" /></Button>
          <Button variant="ghost" size="icon" onClick={proOnly(() => setImportOpen(true))} aria-label="Import from bank messages" title="Import from bank messages" className={iconBtn}><Inbox className="size-5" /></Button>
          <Button size="icon" onClick={() => openExpense(null)} aria-label="Add expense" title="Add expense" className="size-10 justify-self-center rounded-full"><Plus className="size-5" /></Button>
          <Button variant="ghost" size="icon" onClick={exportCsv} aria-label="Download spreadsheet" title="Download spreadsheet" className={iconBtn}><Download className="size-5" /></Button>
          <Button variant="ghost" size="icon" onClick={() => setSettingsOpen(true)} aria-label="Budgets and settings" title="Budgets and settings" className={iconBtn}><SlidersHorizontal className="size-5" /></Button>
          <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out" title="Sign out" className={iconBtn}><LogOut className="size-5" /></Button>
      </nav>

      <div className="mt-5 flex items-center justify-between">
        <button aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} className={iconBtn}><ChevronLeft className="size-5" /></button>
        <h1 className="text-base font-medium">{monthLabel(month)}</h1>
        <button aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className={iconBtn}><ChevronRight className="size-5" /></button>
      </div>

      <section className="mt-6 text-center">
        <p className="text-sm text-muted-foreground">Spent this month</p>
        <p className="mt-1 break-words text-4xl font-semibold sm:text-6xl" data-testid="month-total">{money(s.total)}</p>
        <button onClick={() => setSettingsOpen(true)} className="mt-6 w-full rounded-2xl border border-border p-4 text-left hover:bg-accent">
          {budget > 0 ? (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Budget {money(budget)}</span>
                <span className={s.overBudget ? "font-medium text-destructive" : "font-medium"}>
                  {s.overBudget ? `${money(-s.remaining)} over` : `${money(s.remaining)} left`}
                </span>
              </div>
              <Progress value={s.usedPct} className="mt-3 h-2" />
            </>
          ) : (
            <span className="text-sm text-muted-foreground">Set a monthly budget →</span>
          )}
        </button>
        {warnings.length > 0 && (
          <div role="status" className="mt-3 space-y-1 rounded-2xl border border-destructive/40 p-3 text-left text-sm">
            {warnings.map((w) => {
              const limit = catBudgets[w.category] ?? 0;
              const over = categoryStatus(w.amount, limit) === "over";
              return (
                <p key={w.category} className={over ? "text-destructive" : ""}>
                  {over ? `${w.category} is ${money(w.amount - limit)} over its ${money(limit)} limit` : `${w.category} is at ${Math.round((w.amount / limit) * 100)}% of its ${money(limit)} limit`}
                </p>
              );
            })}
          </div>
        )}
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
            {s.categories.map((c) => {
              const limit = catBudgets[c.category];
              const status = categoryStatus(c.amount, limit);
              const pct = limit ? Math.min(100, (c.amount / limit) * 100) : (c.amount / s.total) * 100;
              return (
                <li key={c.category}>
                  <button onClick={() => setSearch({ cat: c.category })} className="w-full text-left">
                    <div className="flex justify-between text-sm">
                      <span>{c.category}</span>
                      <span className={status === "over" ? "font-medium text-destructive" : "font-medium"}>
                        {money(c.amount)}{limit ? <span className="text-muted-foreground"> / {money(limit)}</span> : null}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                      <div className={`h-full rounded-full ${status === "over" ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-muted-foreground">{searching ? "Search results" : "Spending"}</h2>
          {recurring.length > 0 && (
            <button onClick={() => setSettingsOpen(true)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <Repeat className="size-3.5" /> {recurring.length} monthly
            </button>
          )}
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Search expenses"
            placeholder="Search all expenses"
            value={q ?? ""}
            onChange={(e) => setSearch({ q: e.target.value })}
            className="h-11 w-full rounded-full border border-border bg-transparent pl-10 pr-10 text-sm outline-hidden focus:border-ring"
          />
          {q && <button aria-label="Clear search" onClick={() => setSearch({ q: "" })} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 hover:bg-accent"><X className="size-4" /></button>}
        </div>
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
          <button onClick={() => setSearch({ cat: "" })} aria-pressed={!cat} className={`shrink-0 rounded-full border px-3 py-1 text-xs ${!cat ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>All</button>
          {CATEGORIES.map((c) => (
            <button key={c} onClick={() => setSearch({ cat: cat === c ? "" : c })} aria-pressed={cat === c}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs ${cat === c ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{c}</button>
          ))}
        </div>
        {searching && <p className="mt-3 text-xs text-muted-foreground">{shown.length} found · {money(shownTotal)} across all months</p>}
        {shown.length === 0 ? (
          <p className="mt-6 text-center text-muted-foreground">{searching ? "No expenses match." : "Nothing yet this month. Tap + to add your first expense."}</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {shown.map((e) => (
              <li key={e.id}>
                <button onClick={() => openExpense(e)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 text-left hover:opacity-80">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{e.note || e.category}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.category} · {new Date(`${e.spent_on}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(searching ? { year: "numeric" } : {}), timeZone: "UTC" })}
                    </p>
                  </div>
                  <span className="font-medium">{money(e.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ExpenseDialog open={dialogOpen} onOpenChange={setDialogOpen} expense={editing} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} currency={currency} />
      <ProDialog open={proOpen} onOpenChange={setProOpen} />
      <AssistantDialog open={askOpen} onOpenChange={setAskOpen} />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} budget={budget} currency={currency} categoryBudgets={catBudgets} recurring={recurring} />
    </div>
  );
}
