<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Expenses and budgets live in Cloud tables `expenses` and `budgets`, owner-only RLS; the browser reads/writes them directly with the Supabase client (RLS enforces ownership).
- Money summaries (month totals, categories, budget left, monthly trend) live in `src/lib/expenses.ts` with tests in `src/test/expenses.test.ts`; keep calculations out of components.
- The tracker sits at `/app` under `_authenticated`; sign-in is Google and Lovable at `/auth`.
- Recurring expenses are materialized by the `apply_recurring_expenses()` database function (security invoker), called before each expenses read; no cron job.
- Expense search/category filter live in the `/app` URL (`q`, `cat`); CSV export is built in the browser by `toCsv` (formula-safe).
- Bank-message import: `parseBankMessages` server fn (src/lib/import.functions.ts, auth-required) uses the AI Gateway to extract drafts; the browser saves confirmed drafts via RLS. Why: user reviews before anything is written.
- Pro plan: PayPal (connector gateway) orders created/captured in `src/lib/billing.functions.ts`; server verifies custom_id=user and amount, then writes `subscriptions.pro_until` with the admin client. Browser can only read its own row. Why: users must not grant themselves Pro.
- Pro gating: `requirePro` (src/lib/pro.server.ts) runs in every Pro server fn (assistant, bank import); the UI hides behind Pro too but the server check is the real gate. AI assistant: `askAssistant` reads the user's own data via RLS and calls the AI Gateway.
- Assistant analytics are emitted directly from open/send handlers with fixed suggestion identifiers and no question text; this keeps behavioral measurement free of financial and personal data.
- Checkout retains a pending order per account only for explicit server-side reconciliation, never as proof of Pro; this helps recover interrupted payments without a second purchase.
- Budget settings initialize once per dialog opening and cache the saved database response; background refetches must not overwrite an unfinished budget edit.
- The tracker uses a centered safe-area-aware bottom toolbar and shared vector wordmark; this keeps primary actions reachable across phone and desktop screens.
- PayPal orders are stored server-side before approval and authorized through owner-only reads before provider lookup; fulfillment is atomic and capture-unique to prevent order probing and replayed Pro months.
