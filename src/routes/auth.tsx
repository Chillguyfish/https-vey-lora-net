import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "@/components/outlay/brand";
import { Button } from "@/components/ui/button";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Veylora" },
      { name: "description", content: "Sign in to Veylora to track your spending." },
      { property: "og:title", content: "Sign in — Veylora" },
      { property: "og:description", content: "Sign in to Veylora to track your spending." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/app", replace: true });
      else setSignedOut(true);
    });
  }, [navigate]);

  async function signIn(provider: "google" | "lovable") {
    setBusy(provider);
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: `${window.location.origin}/auth` });
    if (result.error) {
      toast.error("Sign-in didn't work. Please try again.");
      setBusy(null);
      return;
    }
    if (!result.redirected) navigate({ to: "/app", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-sm text-center">
        <Link to="/" aria-label="Veylora home"><Brand /></Link>
        <h1 className="mt-10 text-3xl font-semibold tracking-tight">Welcome</h1>
        <p className="mt-2 text-muted-foreground">Less guesswork. More living.</p>
        {!signedOut ? <p role="status" className="mt-8 text-sm text-muted-foreground">Opening your account…</p> : <div className="mt-8 space-y-3">
          <Button variant="outline"
            onClick={() => signIn("google")}
            disabled={busy !== null}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-border bg-background font-medium transition-colors hover:bg-accent disabled:opacity-60"
          >
            <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            {busy === "google" ? "Opening…" : "Continue with Google"}
          </Button>
          <Button
            onClick={() => signIn("lovable")}
            disabled={busy !== null}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-full bg-primary font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <LovableMark />
            {busy === "lovable" ? "Opening…" : "Continue with Lovable"}
          </Button>
        </div>}
      </div>
    </main>
  );
}
