import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, PieChart, Target, Plus } from "lucide-react";
import logo from "@/assets/outlay-logo.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Outlay — See where your money goes" },
      { name: "description", content: "A minimalist expense tracker. Add spending, set a monthly budget and see clear statistics by category and month." },
      { property: "og:title", content: "Outlay — See where your money goes" },
      { property: "og:description", content: "A minimalist expense tracker. Add spending, set a monthly budget and see clear statistics by category and month." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  { icon: Plus, title: "Add in seconds", body: "Amount, category, done. Log spending the moment it happens." },
  { icon: Target, title: "Monthly budget", body: "Set one number and always know what's left this month." },
  { icon: PieChart, title: "Clear statistics", body: "See which categories take the most and how months compare." },
];

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <img src={logo.url} alt="Outlay" className="logo-mark h-8 w-auto" fetchPriority="high" />
        <Link to="/app" className="text-sm font-medium hover:underline">Open app</Link>
      </header>
      <main className="mx-auto max-w-5xl px-6">
        <section className="py-20 sm:py-32">
          <h1 className="max-w-3xl text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl">
            See where your money goes.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            A minimalist expense tracker for your phone. Add spending, set a monthly budget and see clear statistics by category and month.
          </p>
          <Link
            to="/app"
            className="mt-10 inline-flex h-14 items-center gap-2 rounded-full bg-primary px-8 text-base font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Start tracking <ArrowRight className="size-4" />
          </Link>
        </section>
        <section className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="bg-background p-8">
              <f.icon className="size-6" />
              <h2 className="mt-6 text-lg font-semibold">{f.title}</h2>
              <p className="mt-2 text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="mx-auto max-w-5xl px-6 py-16 text-sm text-muted-foreground">© Outlay</footer>
    </div>
  );
}
