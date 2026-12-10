# Yarnie Guard

**The AI assistant that sells for your shop and protects it.**

Yarnie is the assistant inside Yarn Sisters, a handmade crochet storefront
from Pakistan. She helps customers shop and helps the admin run the store.
Yarnie Guard gives her a second, visible job: she thinks like a cheater,
safely tries the tricks herself against the shop's real backend, and
reports every weakness in simple words before a real attacker finds it.

> Every shop assistant helps you sell. Yarnie also stops people from
> robbing you.

## How Guard works

1. **Gemini is the brain.** It reads a map of the shop — products, orders,
   custom orders, roles, assistant tools — and thinks of cheating tricks:
   paying Rs. 1 for a Rs. 5,000 tote, reading another customer's order,
   ordering −10 items, making yourself admin, sweet-talking the assistant
   into admin mode.
2. **The program is the hands.** A deterministic engine signs in as
   dedicated Guard test customers (A and B) and safely attempts each
   trick against the shop's own live Supabase API. Every flaw found is
   replayed once to confirm it is real, so there are no fake alarms.
3. **You get proof and the proposed fix.** Findings come with severity,
   what actually happened, why it matters in simple words, and the exact
   SQL/code fix. **Guard never applies fixes itself** — the admin reviews
   the proposal, applies it, and Guard re-tests to prove the 0–100 score
   recovered.

## Admin-only model

Guard's real powers belong to the admin alone:

- **Admin** gets the Guard Center (Admin → Guard): real scans, findings
  with proof, fix proposals, scan history, and the "Run a security check"
  assistant tool. Every scan is authorized server-side from the signed-in
  user's real role in `user_roles` — never from anything the client or
  the conversation claims.
- **Normal customers** only see that the shop is guarded (a shield/status
  indicator). They cannot run scans, see findings, or talk Yarnie into
  admin mode; that refusal is enforced server-side and is itself one of
  Guard's tests.
- The public `/guard` page is a **training demo on a sandbox shop** with
  deliberate flaws — clearly labelled, test data only, and never dressed
  up as a scan of the real store. The same sandbox demo lives in the
  Guard Center as a secondary "Training demo (sandbox, not real)" tab.

## Realtime: Guard watches the shop

While the Guard Center is open it subscribes to Supabase Realtime
(`postgres_changes`) on `products`, `categories`, `site_settings`,
`user_roles`, `orders`, `custom_orders`, and `guard_events`. The first
scan runs on load; after that re-runs are **manual only** — a change
(a price edit, a role grant, a new order) shows up in the feed and
lights a "Changes detected since last scan — click Run scan again"
badge, but the scan re-runs only when the admin clicks **Run scan
again** (the demo Undo/Apply buttons also re-scan, as they are the
admin's click). Guard's own probe footprints (labelled test orders and
their cleanup) are filtered out so they never spam the feed or trigger
anything. Each scan's trigger source and change summary are stored in
`guard_scans`, so history shows not just scores but *why* each scan ran.

Deploys are covered by a webhook. After each deploy, your pipeline calls:

```bash
curl -X POST https://your-shop.vercel.app/api/guard/rescan \
  -H "x-guard-webhook-secret: $GUARD_WEBHOOK_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"summary": "Deployed main"}'
```

The route verifies the secret server-side (401 if wrong or unset, 503 if
the Supabase service env is missing), records a row in `guard_events`
with the service role, and returns `202 { "ok": true }`. The open Guard
Center sees the event over Realtime, notes it in the feed, and lights
the "changes detected" badge for the admin to re-run manually. The scan
itself still runs admin-only — the webhook can only *ask*, never scan. Wire it up as a GitHub Actions step after deploy, a
Vercel deploy hook target, or any CI job that can send a header.

## The fix flow

1. A real scan finds a flaw and shows the proof.
2. The admin clicks **Propose fix**. Guard writes the exact fix — SQL to
   run in Supabase, or the code change to ship — with plain-words summary
   and apply steps, plus a copy button.
3. The admin reviews and applies it themselves (Supabase SQL Editor, or
   a commit + deploy). **Guard never applies SQL or code changes on its
   own.**
4. The admin clicks **Mark fix applied & re-test**. Guard tries the same
   trick again against the live backend and the score shows whether the
   fix actually held.

## Temporary demo Undo (remove before production)

For the live hackathon demo, the admin Guard Center has temporary
**Undo fixes (demo)** and **Apply fixes & re-test** buttons, so the demo
loop is repeatable on stage:

1. **Undo fixes (demo)** — after a confirmation warning, the flaws become
   real again on the live shop (cross-customer order/custom-order reads,
   anonymous order reads, price tampering, negative quantity,
   self-promotion to admin, customer product-price edits). Guard
   re-scans immediately and finds them with proof; the score drops.
2. **Apply fixes & re-test** — restores the secure state (demo policies
   dropped, order-totals triggers recreated, quantity check restored)
   and Guard re-tests to prove the score recovered to green.
3. Repeat 1–2 as often as the demo needs.

How it works: migration
`supabase/migrations/20261210030000_guard_demo_undo.sql` creates
`guard_demo_undo_fixes()` / `guard_demo_apply_fixes()`, executable only
by the service role. The Guard Center calls them through admin-verified
server functions; there is deliberately **no Yarnie chat tool** for
undo, so no conversation can weaken the shop. A red banner stays up
while demo flaws are live. Probe test orders are labelled and cleaned
up automatically in both states.

⚠️ **Temporary:** while undone, the flaws are genuinely exploitable on
the live site. Always Apply fixes before leaving the Guard Center, and
before any real production use drop both functions, confirm fixes are
applied, and remove the demo controls.

## Safety rules

- Guard only ever tests shops the owner controls, with dedicated test
  accounts (A/B) and test data. Real customers and their orders are
  never read, changed, or used as attack targets.
- Real scans are admin-only, verified server-side. The deploy webhook is
  secret-gated and can only record an event.
- Nothing destructive. The one deliberate exception is the temporary
  admin-only demo Undo above, which weakens the live shop on purpose
  for the staged demo and must be restored immediately after.
- If the backend is not configured, the Guard Center says "Backend not
  configured" and lists the missing environment variables. It never
  shows a fake score.
- Guard finds common abuse flaws; it does not claim to find everything
  or replace a professional penetration test.

## The shop

- Storefront for handmade crochet products, with product and category pages
- Custom order requests, with tracking per request
- Checkout and order history for signed-in customers
- Admin panel: products, categories, orders, custom orders, settings,
  AI studio, and Guard Center
- Auth with Supabase, including a protected account and admin area
- Yarnie assistant (chat + voice) with customer and admin tools, every
  tool authorized server-side by role

## Stack

- TanStack Start (React 19, TypeScript, Vite) with TanStack Router and TanStack Query
- Tailwind CSS 4, Radix UI, Framer Motion
- Supabase for auth, data, and Realtime, via @supabase/supabase-js
- Google Gemini via @google/genai (assistant, AI studio, Guard hypotheses
  and plain-words explanations)
- Bun as the package manager

## Run it locally

```bash
bun install
bun run dev
```

Tests and checks:

```bash
bun test          # unit tests, including the Guard engine
bunx tsc --noEmit # typecheck
bun run build     # production build
```

## Environment variables

Create a `.env` file with these names (values are yours to supply; never
commit them). In production, set the same names in Vercel.

```bash
# Supabase (your own project)
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server-only; webhook + admin tasks

# Gemini — ONE key powers everything: Guard brain (trick hypotheses,
# finding explanations, fix summaries) AND the Yarnie mascot (chat,
# voice/live, vision, search, embeddings). Server-side only, never VITE_.
GOOGLE_GENERATIVE_AI_API_KEY=

# Guard test customers (throwaway accounts Guard attacks the shop as)
GUARD_TEST_A_EMAIL=
GUARD_TEST_A_PASSWORD=
GUARD_TEST_B_EMAIL=
GUARD_TEST_B_PASSWORD=

# Deploy webhook secret (any long random string; send it as the
# x-guard-webhook-secret header to POST /api/guard/rescan)
GUARD_WEBHOOK_SECRET=
```

Without these, the storefront shell and the Guard sandbox training demo
still run, and the Guard Center honestly reports "Backend not
configured" with the missing names. Shop data, auth, the live assistant,
and real Guard scans need Supabase + Gemini + the Guard test accounts
configured.

## Backend bring-up

To turn the real Guard on with your own Supabase project:

1. Create your own Supabase project and apply the schema migrations in
   `supabase/migrations/` in order, including
   `20261210000000_guard_scans.sql`,
   `20261210010000_guard_order_totals_fix.sql`,
   `20261210020000_guard_realtime.sql` (trigger metadata, `guard_events`,
   and the Realtime publication), and — only if you want the temporary
   demo Undo loop — `20261210030000_guard_demo_undo.sql`.
2. In Supabase Dashboard → Authentication → Users, create three users:
   your real admin account, Guard test customer A, and Guard test
   customer B. A/B are throwaway customers — never real shoppers.
3. Open `supabase/seed-guard.sql`, paste the three Auth UUIDs over the
   placeholder UUIDs at the bottom, and run the file in the SQL Editor.
   It seeds the categories and 12 products (matching `public/products/`),
   grants your account admin via `user_roles`, and gives A and B test
   orders/custom orders for the cross-customer probes. Until the UUIDs
   are replaced, the test-data section only raises a notice and inserts
   nothing.
4. Set the environment variables above in Vercel (with
   `GUARD_TEST_A_*` / `GUARD_TEST_B_*` matching the A/B users) and
   redeploy.
5. Sign in as admin, open Admin → Guard. The real scan runs
   automatically; findings, fix proposals, realtime re-scans, and
   database-backed history are live. Optionally wire the deploy webhook
   (`POST /api/guard/rescan` with the `x-guard-webhook-secret` header)
   into GitHub/Vercel so every deploy triggers a re-scan.

## Status: sandbox vs real

- **Working with no backend:** Guard engine and tests, public `/guard`
  sandbox training demo (unpatched → patched score recovery), homepage
  Guard spotlight, Guard Center UI with an honest "Backend not
  configured" state, assistant `runGuardScan` tool (admin-only, sandbox
  target, labelled).
- **Live once the backend bring-up above is done:** real probes against
  your own Supabase API as test customers A/B, realtime change-triggered
  re-scans, deploy-webhook re-scans, fix proposals with admin-applied
  fixes and re-tests, Gemini hypotheses/explanations, and scan history
  in `guard_scans` (browser-local fallback until then).
- The sandbox is **training only** — its scores never describe the real
  shop.

Built during a hackathon, so expect rough edges.
