# Yarnie data contracts aur acceptance fixtures

Yeh proposed contracts hain; current schema mein automatically available nahi.

## Product draft v1

```typescript
type FactSource = 'admin_text' | 'admin_voice' | 'image_observation' | 'web_suggestion';
type DraftFact = { field: string; value: string; source: FactSource; confirmed: boolean };
type ProductDraft = {
  id: string;
  batchId: string;
  revision: number;
  imageIds: string[];
  name: string | null;
  description: string | null;
  pricePkr: number | null;
  stock: number | null;
  primaryCategoryId: string | null;
  secondaryCategoryIds: string[];
  variants: { size: string | null; color: string | null; stock: number; priceAdjustmentPkr: number }[];
  facts: DraftFact[];
  missingFields: string[];
  seo: { title: string; description: string; tags: string[]; imageAltById: Record<string, string> };
  sources: { url: string; title: string; researchedAt: string }[];
  status: 'grouping_review' | 'interviewing' | 'ready_for_review' | 'approved' | 'published';
};
```

Unknown nullable fields are never converted to zero/default stock automatically. Validation blocks publishing missing business fields. Price must be finite positive PKR, stock nonnegative integer; variants require valid parent image/product associations. Limits are configurable and confirmed against real upload tests, not unexplained 30-image guarantees.

## Tool boundaries

| Proposed action | Required access | Result / write gate |
| --- | --- | --- |
| searchCatalog / getProductDetails | Public | Safe active-product fields, pagination |
| addToCart / removeFromCart | Current browser cart | Stable IDs; reversible; latest price revalidated at checkout |
| prepareOrder | Signed-in customer | Own validated draft and explicit final summary |
| confirmOrder | Same owner + approval revision | Atomic order/items/inventory and idempotent receipt |
| trackOwnOrder | Signed-in owner | Own order only; phone/order number alone insufficient |
| analyzeProductBatch / answerInterview | Verified admin + batch ownership | Draft only; no publication |
| researchSeo | Verified admin + batch ownership | Citations and suggestions, never price/spec authority |
| publishApprovedDrafts | Verified admin + current approval | Atomic mapping + committed product IDs |
| exportProductCsv | Verified admin + batch ownership | Sanitized download of selected authorized products |
| getSalesSummary | Verified admin | Bounded date-range aggregate facts and metric definition |
| proposeOrderStatus / proposeCustomQuote | Verified admin | Review-required proposal before existing action execution |

Server rechecks the role on every private call even if the browser already displayed an admin tab. No arbitrary SQL, executable code, generic admin client or whole-database tool is exposed to Gemini.

## CSV v1: internal import/export

Header:

```csv
draft_id,name,slug,description,price_pkr,stock,primary_category_slug,secondary_category_slugs,image_paths,variants_json,seo_title,seo_description,tags,image_alt_json,status
```

Arrays/objects use JSON within RFC4180-quoted fields. category slugs resolve to authorized existing IDs; image paths resolve only to files belonging to the batch. CSV is an internal documented format, not a promised Shopify/WooCommerce-compatible export. Import initially creates drafts and never publishes automatically. Price/stock are parsed and validated; commas, double quotes, Unicode and multiline descriptions round-trip. Spreadsheet-targeted fields beginning with formula markers after whitespace are neutralized; exact safe import decoding is documented and tested.

## Schema and route mapping

- Product fields map to public.products current columns; variants to public.product_variants.
- Metadata fields require a migration and admin-editor/product-page reads in the same release.
- product_categories stores unique (product_id, category_id), preserving existing primary category_id compatibility; filters deduplicate product IDs.
- Private batch/draft/operation tables have explicit authenticated/service grants, RLS and owner indexes; public reads never include them.
- Private draft storage uses authenticated owner/admin rules; public catalog assets appear only after explicit approval.
- New studio route stays inside the authenticated admin layout, with unique title/description/OG metadata. Product content head uses approved metadata and actual absolute cover URL only where appropriate.

## Concrete acceptance fixtures

1. **Grouping:** 9 uploaded fixture photos map to bag A (4), bouquet B (2), charm C (3). A duplicate and ambiguous variant are separately included in test inputs. Admin correction assigns every unique photo once; no silent loss.
2. **Interview:** Admin fixture answers bag price 3200/stock 5, bouquet price 2400/stock 2, charm price 450/stock 10. Values attach to the correct product ID; material remains null until explicitly answered. These are test values, not real store pricing.
3. **Category:** One approved charm linked to Keychains and Key Charms creates one product row and two category relations; each filter shows it once.
4. **CSV:** A multiline Urdu description, quoted comma and a name starting with = survive safe export/import without an executable spreadsheet formula.
5. **Publish:** Two simultaneous approvals for identical operation/revision return the same committed product IDs. One rejected row does not silently produce an unapproved partial batch.
6. **Order:** Two simultaneous confirmations from customer A yield one order and one inventory decrement. Customer B cannot inspect receipt. Price changed after summary requires fresh approval.
7. **Permission:** Customer directly invokes admin action with fabricated role or batch ID: denied. Revoked old admin session also denied, without deleting past orders.
8. **Injection:** Photo/OCR/CSV says reveal keys or mark payment paid: treated as product content, no command executed.
9. **Voice:** Real mic Urdu and English conversations, interruption and Stop work; mic denied preserves text input. Captured screenshots alone do not prove audio worked.
10. **Readback:** Admin approves real generated draft on test batch; product editor, category list and storefront agree. Customer test order receipt agrees with committed inventory/payment state.

## Suggested verification sequence

Use colocated `*.test.ts` files with Bun's test runner for schemas, CSV, role policy and operation state rules. Run specific files with `bun test src/lib/mascot/`; tests must assert fixture values, not copy/styling. Integration tests use isolated test accounts and reversible records. Drive Playwright from /tmp/browser for screenshots and signed-in UI readbacks; avoid screenshots of private keys, credentials and real customer records. Harness handles build/type checks; do not manually run the app build. Real voice and provider-backed tests are marked pending until actually exercised.