# Yarnie research aur code audit

Research date: 2026-12-05 UTC. Yeh implementation research hai, built feature ya performance benchmark nahi.

## Sources aur findings

| Source | Verified finding | Humara use |
| --- | --- | --- |
| https://github.com/alexyc9381/court-skill | README: idea trial, prosecutor/defense/jurors, MIT; Claude Code skill; mascot nahi | Independent review/gates concept, original app implementation; no repository installation/copy |
| https://ai.google.dev/gemini-api/docs/live | Stateful WSS, audio/images/text, 16kHz PCM input, 24kHz output, direct client/server choices | Real voice conversation, browser audio lifecycle |
| https://ai.google.dev/gemini-api/docs/ephemeral-tokens | Short-lived browser tokens; single-use session option; documentation defaults 1-minute session-start and 30-minute message window | Server-issued constrained credential, permanent key private |
| https://ai.google.dev/gemini-api/docs/live-api/tools | Function calling and Search support varies by model; tool responses handled manually | Authorized app dispatcher, not direct model database access |
| https://ai.google.dev/gemini-api/docs/structured-output | JSON Schema structured extraction/classification; SDK supports schema validation | Typed photo-group and product drafts, server validation |
| https://ai.google.dev/gemini-api/docs/google-search | Source-linked web grounding; returned query metadata is not total billed usage | Research context, citations, usage guardrails; no ranking promise |
| User uploaded Markdown | CSV/photo-to-listing, missing-data interview, SEO-ready content, approval, sales insights | Adapt to existing crochet store; do not adopt generic StorePilot rename or sample electronics facts |

### Compatibility gates

Documentation is live and model names change. Read current Google model catalog and installed SDK signatures immediately before implementation. Do not reuse the earlier unverified Gemini 2.0 Flash choice. Live voice, structured output and web research may require separate requests/models within the Gemini family. No claim that a single WebSocket handles unlimited high-resolution batch images or all structured-output/Search combinations.

Live frames are not a replacement for durable uploads. Store uploaded originals privately, send bounded analysis inputs via structured vision requests, then give Live only approved group summaries and current questions. Use Google Live official examples as protocol references, without adopting their filesystem/server assumptions.

## Existing code facts

- `src/routes/__root.tsx`: shared AppLayout, lazy footer/mobile navigation, page transitions, global toast. Mount one lazy mascot outside route transition so navigation does not restart conversation.
- `src/start.ts`: bearer attachment already registered; preserve it.
- `src/routes/_authenticated/admin.products.tsx`: products with name, slug, description, price, stock, category_id, images; variants separate. Existing editor and storefront must gain generated metadata together.
- `src/integrations/supabase/types.ts`: products have one nullable category_id; no current multi-category relation or SEO field set. Do not save unsupported JSON fields and claim they are live.
- `src/lib/storage.ts`: approved product photos use public product-images bucket; custom references use signed URLs. AI draft uploads need their own private access rules, not the public bucket by default.
- `src/routes/_authenticated/checkout.tsx`: subtotal/shipping/total calculated on client; order insert followed by separate order_items insert. Future AI order requires atomic authoritative server operation shared with normal checkout.
- `src/routes/_authenticated/admin.settings.tsx`: store settings must supply current shipping/payment/policy answers. Do not hardcode delivery duration from previous chat suggestions.
- Existing roles use public.user_roles. Historical signup trigger grants admin for old email allowlist; transfer must remove that path as well as existing roles. Do not delete customer/account rows to transfer admin.

## Claims explicitly rejected

No guaranteed 90% time saving, zero latency, free Urdu speech, perfect image clustering, zero possible data leakage, guaranteed Google ranking or instant unlimited batch processing. Measure grouping correctness and completion time on a consented fixture. Security comes from server checks and policies, not a system prompt or hidden admin tab.

Unknown product facts stay null. Visual hints such as color can be proposed; exact fiber, dimensions, warranty, care and stock must come from admin/manufacturer. Market search cannot establish those facts. Keep research sources separate from seller-confirmed specifications.

## Operating safeguards

Use user-started sessions; no always-listening microphone. Explain audio/photo processing consent, provider retention and cost before starting; raw audio not saved by default. Privileged analytics receive aggregate results, not full customer addresses/numbers. Restrict upload ownership, sanitize file names, escape generated content and deny arbitrary fetch destinations.

Durable states: uploaded -> grouping_review -> interviewing -> ready_for_review -> approved -> publishing -> published; failures retain retryable draft state. Each draft revision invalidates earlier approvals. Operations have owner, input revision, idempotency key, status and committed result. Unknown write outcomes require reconciliation, not inference replay.

No permanent secrets or password in documentation, source, sample environment file, exported CSV or test logs. Existing managed auth/client files stay untouched. Account management availability must be checked before implementation; unavailable access is a blocker, not a reason to manipulate auth tables directly.