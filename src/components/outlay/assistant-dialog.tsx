import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { askAssistant } from "@/lib/assistant.functions";

type Msg = { role: "user" | "assistant"; content: string };
const SUGGESTIONS = [
  { id: "top_spending", text: "Where did most of my money go this month?" },
  { id: "save_next_month", text: "How can I save 100 next month?" },
  { id: "month_comparison", text: "Am I spending more than last month?" },
];

export function AssistantDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const ask = useServerFn(askAssistant);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [failed, setFailed] = useState<Msg[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const m = useMutation({
    mutationFn: (next: Msg[]) => ask({ data: { messages: next.slice(-20), today: new Date().toISOString().slice(0, 10) } }),
    onSuccess: (r, next) => {
      if (r.error || !r.answer) { setFailed(next); setError(r.error || "No answer was returned."); return; }
      setFailed(null); setError(null);
      setMsgs((p) => [...p, { role: "assistant", content: r.answer }]);
    },
    onError: (_e, next) => { setFailed(next); setError("Couldn't get an answer. Your question is saved below."); },
  });
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [msgs, m.isPending]);
  function send(q: string, suggestion?: string) {
    const t = q.trim(); if (!t || m.isPending) return;
    const next = [...msgs, { role: "user" as const, content: t.slice(0, 4000) }];
    setMsgs(next); setText(""); setError(null); setFailed(null); m.mutate(next);
    window.__lovableEvents?.track?.("project.spending_question_asked", { source: suggestion ? "suggestion" : "typed" });
    if (suggestion) window.__lovableEvents?.track?.("project.spending_suggestion_used", { suggestion });
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(38rem,90dvh)] min-h-0 flex-col sm:max-w-lg">
        <DialogHeader><DialogTitle>Ask Veylora</DialogTitle></DialogHeader>
        <div aria-live="polite" aria-busy={m.isPending} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
          {msgs.length === 0 && (
            <div className="space-y-2">
              <Sparkles className="mb-4 size-7 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Your expenses. Your budget. A clearer picture.</p>
              {SUGGESTIONS.map((s) => <Button key={s.id} variant="outline" onClick={() => send(s.text, s.id)} className="h-auto w-full justify-start whitespace-normal rounded-lg p-3 text-left text-sm">{s.text}</Button>)}
            </div>
          )}
          {msgs.map((x, i) => (
            <div key={i} className={`break-words whitespace-pre-wrap rounded-lg p-3 text-sm leading-relaxed ${x.role === "user" ? "ml-6 bg-primary text-primary-foreground" : "mr-6 border border-border"}`}><p className="mb-1 text-xs font-medium opacity-60">{x.role === "user" ? "You" : "Veylora"}</p>{x.content}</div>
          ))}
          {m.isPending && <div className="mr-8 rounded-2xl border border-border p-3 text-sm text-muted-foreground">Thinking…</div>}
          {error && <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 p-3 text-sm"><p>{error}</p>{failed && <Button variant="outline" size="sm" disabled={m.isPending} onClick={() => { setError(null); m.mutate(failed); }}><RotateCcw /> Retry question</Button>}</div>}
          <div ref={end} />
        </div>
        {msgs.length > 0 && <div className="flex flex-wrap gap-1.5">{SUGGESTIONS.map((s, i) => <Button key={s.id} variant="outline" size="sm" disabled={m.isPending} onClick={() => send(s.text, s.id)}>{["Top spending", "Save next month", "Compare months"][i]}</Button>)}</div>}
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex shrink-0 gap-2">
          <input aria-label="Your question" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="Ask about your spending"
            className="h-11 min-w-0 flex-1 rounded-full border border-border bg-transparent px-4 text-sm outline-hidden focus:border-ring" />
          <Button type="submit" size="icon" aria-label="Send" disabled={m.isPending || !text.trim()} className="size-11 shrink-0 rounded-full"><ArrowUp className="size-4" /></Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
