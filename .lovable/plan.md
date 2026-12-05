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

Verified sources aur detailed audit `docs/yarnie/research.md` mein hain. Court reference idea-review skill hai, mascot nahi; character original hoga. Permanent key server-only hogi. Product facts admin confirm karega, internet nahi. Multi-category mapping aur atomic checkout ke liye existing schema/flow changes required hain; full admin-data dump ya perfect clustering ka wada nahi.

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

## 4. Phased implementation TODOs

Har task ke exact files, smaller steps aur safety checks `docs/yarnie/deep-checklist.md` mein hain. Data interfaces aur acceptance fixtures `docs/yarnie/contracts.md` mein hain.

### Phase A: Account transfer aur visual mascot
- [ ] Supported auth management se naya account create/update; password kisi file mein save nahi.
- [ ] Verified account ko public.user_roles mein admin grant; metadata ya unverified email se automatic privilege nahi.
- [ ] New-admin real login aur products/orders/custom requests access verify.
- [ ] User ke faislay ke mutabiq phir old admin role aur historical email allowlist remove; account/history preserve.
- [ ] Old active session se admin action deny test; management access blocked ho to transfer clearly pending.
- [ ] Original yarn-buddy SVG avatar, blink/bob/tap animations existing Framer Motion se.
- [ ] One lazy global instance; auth/admin included, route changes par conversation reset nahi.
- [ ] Minimize/reopen, focus/Escape, reduced motion, mobile nav/keyboard safe spacing; no auto microphone.
- [ ] Gemini absent ho to truthful visual-only state; no fake responses or actions.

### Phase B: Gemini Live connection aur security
- [ ] Own Google connection/secret check; GOOGLE_API_KEY only server, no VITE_ exposure or committed key.
- [ ] Current Google SDK/types/model surfaces verify; Live voice, structured vision aur Search separate where needed.
- [ ] Authenticated server single-session ephemeral token issue kare, model/config constraints aur no-store response.
- [ ] Direct Gemini WSS, consented PCM capture/playback; Stop releases microphone, queue and socket.
- [ ] Transcript, interruption, listening/thinking/speaking/reconnect states; mic deny/offline par text fallback.
- [ ] Server tool dispatcher validates name/arguments/role/owner; browser tool call authority nahi.
- [ ] Signout/role change par context and private transcripts clear; fresh session.
- [ ] Durable quota/idempotency state, usage controls, bounded tools; unknown write outcome no auto replay.
- [ ] Real Urdu/English voice plus Safari/Chrome devices verify; screenshots are not audio proof.

### Phase C: Mixed product photos aur interview
- [ ] Private owner-scoped batches/assets/drafts/operations tables and storage with GRANT/RLS/indexes.
- [ ] Validated files, configurable count/byte budget, concurrency 2 uploads, progress and recoverable failures.
- [ ] Filename/photo/text evidence se structured grouping; duplicates and ambiguous variants flagged.
- [ ] Split/merge/reassign UI; every photo once assigned or explicitly ignored, no accidental loss.
- [ ] Agent proactively asks product-linked missing price/stock/size/material/category questions.
- [ ] Bulk shared answers with exceptions; source and confirmation status per fact; no invented material/care.
- [ ] Versioned autosave and pause/resume; late answers cannot overwrite newer draft.
- [ ] Upload/OCR/CSV/web text treated as untrusted content; no arbitrary commands or private URL fetching.

### Phase D: SEO, category sync, CSV aur publishing
- [ ] Existing category IDs suggested; primary and secondary mappings, new category approval mandatory.
- [ ] Unique product_categories junction preserves category_id compatibility; filters/counts/editor update together.
- [ ] Bounded Google Search grounding, source links/date/required attribution; no copied competitor claims.
- [ ] SEO metadata/tags/alt generation; migrate fields and use in editor/product leaf head and live Product JSON-LD.
- [ ] Unknown required facts, invalid categories, unapproved image rights, duplicate slug or grouping conflicts block publish.
- [ ] Review revision approval -> asset copy -> transactional products/variants/category write with committed receipt.
- [ ] Same operation key returns same result on repeated publish; no partial/unapproved batch.
- [ ] Safe UTF-8 RFC4180 CSV import/export, JSON arrays, formula neutralization; internal format, no universal compatibility promise.
- [ ] Read back each approved product in editor, all selected categories and public product page.

### Phase E: Customer ordering aur admin operations
- [ ] Safe public active catalog search/detail tools; no full database/context dump.
- [ ] Reversible cart actions with stable IDs; hidden/private fields never exposed.
- [ ] Signed-in prepareOrder with validated PK shipping, live totals/stock/payment rules and visual summary.
- [ ] Explicit revision approval -> owner-bound confirmOrder with atomic order/items/inventory and idempotent receipt.
- [ ] Standard checkout uses the same authoritative operation; price or stock changed means fresh approval.
- [ ] Own-order tracking only; order number/phone are not sufficient identity. AI cannot mark payment paid.
- [ ] Admin-only listing drafts/edits, stock review, quote/status proposals, CSV and date-range aggregate sales.
- [ ] Price/stock/publication/status changes require approval; destructive delete/refund/bulk actions excluded initially.
- [ ] Revenue/stock facts separated from suggestions; metric/timezone definition shown, no customer-record dump.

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