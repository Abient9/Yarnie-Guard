# Yarnie Guard

**The AI assistant that sells for your shop and protects it.**

Yarnie is the assistant inside Yarn Sisters, a handmade crochet storefront
from Pakistan. She helps customers shop and helps the admin run the store.
Yarnie Guard gives her a second, visible job: she thinks like a cheater,
safely tries the tricks herself, and reports every weakness in simple words
before a real attacker finds it.

> Every shop assistant helps you sell. Yarnie also stops people from
> robbing you.

## How Guard works

1. **Gemini is the brain.** It reads a map of the shop — products, orders,
   custom orders, roles, assistant tools — and thinks of cheating tricks:
   paying Rs. 1 for a Rs. 5,000 tote, reading another customer's order,
   ordering −10 items, making yourself admin, sweet-talking the assistant
   into admin mode.
2. **The program is the hands.** A deterministic engine safely attempts
   each trick as a test customer. Every flaw found is replayed once to
   confirm it is real, so there are no fake alarms.
3. **You get proof and the fix.** Findings come with severity, what
   actually happened, why it matters in simple words, and the exact fix.
   Patch, re-test, and watch the 0–100 score recover.

Where to see it:

- **Homepage** — Guard score panel in the hero and a Guard section.
- **`/guard`** — public live demo. The unpatched sandbox shop has four
  deliberate flaws; run the check, apply fixes, re-test, score recovers.
- **Admin → Guard** — Guard Center with scan history.
- **Yarnie chat** — admin can say “Run a security check”. Customers who
  ask are politely refused; that refusal is enforced server-side and is
  itself one of the tests.

## Safety rules

- Guard only ever tests shops the owner controls, with test accounts and
  test data. The public demo runs entirely on an in-memory sandbox copy.
- Real scans are admin-only, verified server-side from the signed-in
  user's role — never from anything the client or the conversation claims.
- Nothing destructive, no real customer data, no weakening the live shop
  for a demo. Planted flaws exist only in sandbox mode.
- Guard finds common abuse flaws; it does not claim to find everything or
  replace a professional penetration test.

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
- Supabase for auth and data, via @supabase/supabase-js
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
commit them):

```bash
# Supabase (your own project)
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Gemini (server-side only; GOOGLE_API_KEY is accepted as a fallback name)
GOOGLE_GENERATIVE_AI_API_KEY=
```

Without these, the storefront shell and the Guard sandbox demo still run:
Guard falls back to its built-in trick list and written explanations when
no Gemini key is configured, and activates Gemini-generated hypotheses and
explanations automatically once the key is present. Shop data, auth, and
the live assistant need Supabase + Gemini configured.

## Status: sandbox vs real

- **Working now, no backend needed:** Guard engine and tests, public
  `/guard` demo (unpatched → patched score recovery), homepage Guard
  spotlight, admin Guard Center UI with browser-local scan history,
  assistant `runGuardScan` tool (admin-only, sandbox target, labelled).
- **Ready to activate with `.env`:** Gemini hypothesis generation and
  plain-words finding explanations, the full assistant, shop/auth flows.
- **Next with the shop's own Supabase:** apply
  `supabase/migrations/20261210000000_guard_scans.sql` for database scan
  history, seed products and test accounts, then point the Guard engine
  at the real API. The engine interface is built for that swap.

Built during a hackathon, so expect rough edges.
