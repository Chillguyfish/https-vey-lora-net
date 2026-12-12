import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { askAssistant } from "@/lib/assistant.functions";

type Msg = { role: "user" | "assistant"; content: string };
const SUGGESTIONS = ["Where did most of my money go this month?", "How can I save 100 next month?", "Am I spending more than last month?"];

export function AssistantDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const ask = useServerFn(askAssistant);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const m = useMutation({
    mutationFn: (next: Msg[]) => ask({ data: { messages: next.slice(-20), today: new Date().toISOString().slice(0, 10) } }),
    onSuccess: (r) => setMsgs((p) => [...p, { role: "assistant", content: r.answer ?? r.error ?? "" }]),
    onError: () => setMsgs((p) => [...p, { role: "assistant", content: "The assistant couldn't answer. Try again." }]),
  });
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [msgs, m.isPending]);
  function send(q: string) {
    const t = q.trim(); if (!t || m.isPending) return;
    const next = [...msgs, { role: "user" as const, content: t.slice(0, 4000) }];
    setMsgs(next); setText(""); m.mutate(next);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-md">
        <DialogHeader><DialogTitle>Ask Veylora</DialogTitle></DialogHeader>
        <div className="min-h-48 flex-1 space-y-3 overflow-y-auto">
          {msgs.length === 0 && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Ask anything about your spending.</p>
              {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="block w-full rounded-xl border border-border p-3 text-left text-sm hover:bg-accent">{s}</button>)}
            </div>
          )}
          {msgs.map((x, i) => (
            <div key={i} className={`whitespace-pre-wrap rounded-2xl p-3 text-sm ${x.role === "user" ? "ml-8 bg-primary text-primary-foreground" : "mr-8 border border-border"}`}>{x.content}</div>
          ))}
          {m.isPending && <div className="mr-8 rounded-2xl border border-border p-3 text-sm text-muted-foreground">Thinking…</div>}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2">
          <input aria-label="Your question" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="Ask about your spending"
            className="h-11 min-w-0 flex-1 rounded-full border border-border bg-transparent px-4 text-sm outline-hidden focus:border-ring" />
          <button type="submit" aria-label="Send" disabled={m.isPending || !text.trim()} className="rounded-full bg-primary p-3 text-primary-foreground disabled:opacity-50"><Send className="size-4" /></button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
