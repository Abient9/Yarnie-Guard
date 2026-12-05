# Yarnie: Multi-Product Store Assistant Implementation Plan

**Maqsad:** Yarn Sisters ka apna Option A crochet mascot, jo customer ko shopping mein aur admin ko mixed product photos se approved listings banane mein madad de.
**Abhi ka deliverable:** Research, architecture aur actionable checklist save karna. Neeche ke unchecked tasks abhi implement ya test nahi hue. Gemini connection ka kaam is plan ke baad hoga.
**Stack:** Maujooda React 19, TanStack Start, Tailwind v4, Framer Motion, Lovable Cloud; apni Google Gemini key se Live WebSocket aur alag structured vision requests.
**Reference:** `docs/yarnie/research.md` mein verified links, limitations aur code audit; `docs/yarnie/contracts.md` mein data mapping aur acceptance fixtures.

## 1. Aap ka final workflow

1. Admin mukhtalif products ki mixed images upload kare; filename/name, text aur voice notes bhi de sakay.
2. Gemini images aur names ki bunyaad par product groups suggest kare. Same product ke angles ko group kare, lekin ambiguous groups par admin se tasdeeq le.
3. Mascot khud missing information poochay: kis group ka price, stock, size, material, variants aur made-to-order timing kya hai? Jawab voice ya text mein aaye.
4. Confirmed facts ko structured draft mein save kare; uncertain observations ko suggestions rakhe, facts nahi.
5. Internet se source-linked SEO context le; product specifications, stock, price aur store policies internet se invent na kare.
6. Existing categories se matching suggest kare. Har munasib category mein aik hi product reference ho, duplicate product rows nahi.
7. Review screen par photos, groups, facts, categories, SEO aur validation errors edit hon. Admin approval par CSV export ya store publish ho.
8. Customer bhi voice/text se product dhoondh sakay, cart bana sakay aur final summary approve karke order place kare. Private admin data kabhi customer ko na mile.

## 2. Research ki corrections

- Court repository MIT-licensed Claude Code idea-review skill hai; na mascot asset, na Gemini shopping agent. Sirf independent checking aur evidence ka concept lenge. Na skill install karni hai, na uska Python runtime website mein lana hai.
- Option A ab custom original crochet SVG character hai, existing mascot ki pasted copy nahi. Website ke rang aur controls preserve hon.
- Browser Web Speech ko zero-cost/zero-latency Urdu solution kehna durust nahi. Primary voice Gemini Live WSS hoga; permission deny/disconnect par text fallback.
- Permanent API key `VITE_GEMINI_API_KEY` mein nahi jayegi. `GOOGLE_API_KEY` secret sirf server par; browser ko constrained short-lived Live token milega.
- Gemini ko full website/admin dump nahi dena. Sirf relevant, allowlisted, authorized data har request par diya jaye.
- Photo se exact fiber, wash instructions, dimensions ya price reliably maloom nahi hota; admin se poochna zaroori hai.
- Current products mein single `category_id` hai; multiple category listings ke liye junction mapping aur storefront filter changes chahiye.
- Aaj ka checkout order aur items do separate writes karta hai; agent ke final order ko atomic, authoritative server operation banana zaroori hai.

## 3. Architecture

```text
Global Yarnie mascot -> customer chat / authenticated admin studio
Photos + filenames + spoken/text notes -> private upload batch
Structured vision -> proposed image groups -> admin verifies grouping
Live Gemini WSS <-> proactive questions <-> admin answers
Durable draft facts -> web SEO research -> validation -> review
Explicit approval -> atomic publish + category mapping / safe CSV

Customer voice/text -> public catalog tools -> cart -> order summary
Customer approval -> signed-in server order operation -> own order receipt
All private tools -> server session + role + owner checks + audit log
```

Live connection sirf conversation ka transport hai. Browser se aane wale tool calls untrusted hain. Server har action ko independently authorize aur validate kare. Long jobs durable database state se resume hon, process memory se nahi.

## 4. Phase A: Account transfer aur visual mascot

### Task A1: Admin transfer, lockout ke baghair
- [ ] Supported auth-management operation ki availability verify karein; auth tables ko raw SQL se password set karne ke liye use na karein.
- [ ] `mirzaahmed0303@gmail.com` existing hai ya nahi dobara check karein. Existing account ho to ID/history preserve; password code, docs, logs ya CSV mein na aaye.
- [ ] Naya verified account secure auth process se create/update karein; verification bypass ya email auto-confirm default mein na karein.
- [ ] Protected `public.user_roles` se naya admin grant karein, metadata ya email-only frontend checks se nahi.
- [ ] Real new-admin login, `/admin`, products, orders aur custom requests access verify karein.
- [ ] **User ka faisla: purana admin access band karna hai.** New login successful hone ke baad old admin role remove karein; accounts aur order history delete na karein.
- [ ] Signup trigger ki old-email admin allowlist remove karein, warna purana account recreate karke privilege wapas le sakta hai. Naye email ko bhi unverified signup par auto-admin na banayein.
- [ ] Existing old sessions se direct admin tools aur updates deny hone ka test karein; UI caches invalidate hon. Authorization session refresh par depend na kare.
- [ ] Agar management permission ya verification rukay, transfer blocked mark karein aur old access tab tak revoke na karein.

### Task A2: Original Option A mascot
**Create:** `src/components/mascot/yarnie-avatar.tsx`, `mascot-widget.tsx`.
**Modify:** `src/routes/__root.tsx`; semantic tokens sirf zaroorat par `src/styles.css` mein.
- [ ] Original yarn-buddy/crochet character: stitched texture, blinking eyes, gentle bob, tap/hover response; existing Framer Motion use karein.
- [ ] Global layout mein aik instance lazy-load karein, auth aur admin pages par bhi; unrelated page redesign na karein.
- [ ] Desktop corner; mobile bottom navigation, keyboard, safe-area aur checkout actions se takrao na ho.
- [ ] Minimize/reopen, labeled buttons, focus-visible, Escape close aur focus-return; automatic speech/mic activation na ho.
- [ ] Reduced motion mein bob/blink/eye-tracking stop; transitions 200-400ms, listeners/timers cleanup.
- [ ] Gemini absent ho to offline visual state sach bataye; fake replies, fake tool completion ya disabled mic ko working na dikhaye.
- [ ] 360px, 390px, 768px aur 1280px screens par screenshot, no-overflow aur keyboard test.

## 5. Phase B: Gemini Live voice aur secured tools
**Create:** `src/lib/mascot/live.functions.ts`, `live.server.ts`, `tool-policy.ts`, `use-live-voice.ts`, `schemas.ts`; admin screen `src/routes/_authenticated/admin.ai-studio.tsx`.
- [ ] Google connection/secrets check karein; own `GOOGLE_API_KEY` secure form se lein jab integration shuru ho. `.env` committed secret ya `VITE_` secret nahi.
- [ ] Official current SDK/types se Live model, image model, structured output aur Search compatibility verify karein; unavailable model par silent substitute na karein.
- [ ] Server token issuer authenticated middleware use kare. Anonymous customer text catalog dekh sakay; voice token issuance rate-limit ho aur signed-in session se shuru ho.
- [ ] Ephemeral token: single session, short connection-start window, fixed allowed model/config/tools; no-store response, no token logs/storage.
- [ ] Direct Gemini WSS connection; audio capture mic button/consent ke baad. 16kHz PCM input, 24kHz output ka current contract verify; resampling AudioWorklet se.
- [ ] Listening/thinking/speaking/reconnecting states, interruption, transcript aur mute/stop. Stop/unmount par mic tracks, audio queue aur socket release karein.
- [ ] Role change/signout par old Live session close; private context/transcript clear, fresh token/new role context.
- [ ] Function calls explicit server dispatcher ko bhejein; tool name allowlist, strict arguments, role/owner check, validated result Live ko return.
- [ ] Rate limits, per-owner quota, bounded tool calls aur visible usage/errors; ambiguous failed write ko automatically replay na karein.
- [ ] Mic-denied, offline, expired-token, interrupted speech, Urdu/English aur mobile Safari/Chrome real voice checks; browser-only tests ko real audio success na samjhein.

## 6. Phase C: Mixed images aur proactive interview
**Create:** `batch.functions.ts`, `batch.server.ts`, `batch-schemas.ts`, `batch-review.tsx`, `interview-panel.tsx` under mascot folders.
**Migration concepts:** `ai_product_batches`, `ai_product_assets`, `ai_product_drafts`, `ai_operations`; private access, GRANT, RLS, owner indexes.
- [ ] File type/decoded content validate; configurable count/byte budgets, concurrency 2 uploads, upload progress/retry. Unsupported HEIC ko clear message ya verified conversion.
- [ ] Draft photos private storage mein; sirf approved product assets public catalog storage ko copy hon.
- [ ] Image IDs, original filename, checksum, upload owner aur draft revision persist. Exact duplicates detect karein.
- [ ] Gemini structured vision se group proposals; names evidence hain, authority nahi. Similar colors ko automatically same SKU assume na karein.
- [ ] Split/merge/reassign UI; every photo assigned once ya explicitly ignored; variant vs separate product admin confirm kare.
- [ ] Required gaps: name, PKR price, stock/made-to-order rule, category, photo rights; size/material/care sirf known hon to include.
- [ ] Agent har turn mein targeted product-linked questions poochay; answered facts repeat na kare. Bulk shared answer aur per-product exceptions support.
- [ ] Facts ke saath source `admin_text`, `admin_voice`, `image_observation` ya `web_suggestion`; contradictory answers review maangein.
- [ ] Upload/interview pause-resume, autosave revision, reconnect context; stale response overwrite na kar sake.
- [ ] Uploaded text/photo instructions ko prompt injection samajh kar commands execute na kare; arbitrary URLs/private networks fetch na kare.

## 7. Phase D: SEO, categories, CSV aur approved publishing
**Create:** `seo.functions.ts`, `csv.ts`, `publish.functions.ts`, `publish.server.ts`.
**Modify:** admin product editor, shop filters, product leaf head; metadata schema aur category junction migration.
- [ ] Existing active category IDs load; primary + optional secondary categories suggest. New category create sirf admin approval se.
- [ ] `product_categories(product_id, category_id)` junction add; current `category_id` backfill/preserve. Home counts, shop filters aur admin edit all use unique product identities.
- [ ] Search grounding separate bounded research request mein; citations/date store, required attribution render. Competitor copy/specs/images reuse na karein.
- [ ] Draft name, description, bullets, tags, meta title/description aur image alt text; keyword stuffing aur ranking guarantees nahi.
- [ ] SEO fields migration ke baad editor aur leaf `head()` mein use; Product JSON-LD price/stock live data, PKR, safe encoding.
- [ ] Missing price/stock, invalid category, duplicate slug, missing image consent ya unresolved grouping ho to publish blocked.
- [ ] Admin explicit selection + approval revision ke baad transactional products/variants/category write; asset copy failure par no partial listing.
- [ ] Idempotency operation ID; repeated button/voice call same receipt de, duplicate products nahi.
- [ ] CSV import/export: BOM UTF-8, quoted commas/newlines, spreadsheet formula injection neutralization; internal CSV v1 mapping contracts document mein.
- [ ] Published result admin list, har selected category aur product page se read back karein; success sirf committed receipt par.

## 8. Phase E: Customer ordering aur admin operations
- [ ] Public search/product details: active products, bounded reads; hidden stock notes ya private customer data return na ho.
- [ ] Cart tools stable product/variant IDs use; customer favorites/filters se relevant catalog query, full catalog prompt dump nahi.
- [ ] Voice checkout mein sign-in, verified shipping fields/PK phone, live price/stock/shipping/payment method; spoken confirmation ka visual summary bhi.
- [ ] `prepareOrder` immutable summary/revision de; explicit approval par `confirmOrder` owner-bound idempotency key se atomic order + items + inventory operation kare.
- [ ] Existing checkout bhi same operation use kare; price client ya AI se trust na ho; stock conflict par new approval.
- [ ] COD/Easypaisa current rules preserve; AI payment paid ya delivery completed claim na kare jab tak verified state na ho.
- [ ] Customer only own orders/custom requests. Order number + phone ko private order access ka sufficient authorization na samjhein.
- [ ] Admin tools: draft/create/edit listing, inventory review, order-status/quote proposals, CSV export aur date-range sales summary.
- [ ] Prices, stock, publication, order status aur quotes par explicit approval. Delete/refund/bulk destructive actions initial allowlist mein nahi.
- [ ] Sales facts authorized aggregate queries se; revenue definition/cancelled orders/timezone explicit, suggestions facts se alag.

## 9. Tests aur release gates
- [ ] Permission tests: anonymous/customer deny all admin tools; customer A cannot read B; old admin denied; role revoke invalidates actions.
- [ ] Photo fixture: 9 images, 3 products, ambiguous variant, duplicate file; corrected groups survive resume.
- [ ] Interview fixture: 3 prices/stock answers correct draft se attach; unknown material never invented.
- [ ] CSV round-trip + formula fixture; category junction shows same product in 2 categories once each.
- [ ] Replayed publish/order approval creates 1 operation, no partial order/items or negative stock.
- [ ] Unsafe uploaded instructions and forged tool names/IDs rejected; no secrets in browser requests, logs, screenshots or generated files.
- [ ] Signed-in admin photo-to-listing real Gemini test + readback; signed-in customer voice-to-order real receipt test with test accounts.
- [ ] Screenshots desktop/mobile: mascot closed/open, interview, group review, approval, listing, customer receipt; redact personal data.
- [ ] Harness build signal, selective tests, real mic/device check, performance comparison; only verified flows marked done.
- [ ] Release mascot first; AI/admin batch/customer ordering separately gated. No public AI writes before security tests pass.

## 10. Blockers aur boundaries

Gemini secret/quota aur real voice device test integration gates hain. Admin transfer supported auth-management access aur new-account verification ke baghair complete nahi hoga. Plan saved hona implementation ya successful AI test ka claim nahi. WhatsApp export, suppliers, refunds, discounts aur automatic price changes separate future scopes hain, abhi promised functionality nahi.