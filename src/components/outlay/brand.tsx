import { cn } from "@/lib/utils";

export function Brand({ className, compact = false }: { className?: string; compact?: boolean }) {
  return <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
    <svg aria-hidden="true" viewBox="0 0 40 40" className="size-9 shrink-0 text-foreground" fill="none">
      <path d="M8 9L20 31L32 9M15 9L20 18L25 9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 35H32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
    {!compact && <span className="truncate text-xl font-semibold">Veylora</span>}
  </span>;
}