import { describe, expect, test } from "bun:test";
import {
  applyInterviewAnswer,
  buildUniqueCategoryLinks,
  computeMissingFields,
  validateDraftForPublish,
  type ProductDraft,
} from "./schemas";
import {
  exportProductsCsv,
  importProductsCsv,
  neutralizeCsvCell,
  type CsvProductRow,
} from "./csv";
import { authorizeToolCall, PrepareOrderInputSchema } from "./tool-policy";
import { romanizeToLatin } from "./romanize";
import { exportLoraTrainingJsonl } from "./lora-export";

function makeDraft(overrides: Partial<ProductDraft> = {}): ProductDraft {
  return {
    id: "draft-1",
    batchId: "batch-1",
    revision: 1,
    imageIds: ["img-1"],
    name: null,
    slug: "crochet-bag-a",
    description: null,
    pricePkr: null,
    stock: null,
    primaryCategoryId: "cat-bags",
    secondaryCategoryIds: [],
    variants: [],
    facts: [],
    missingFields: ["name", "pricePkr", "stock"],
    seo: { title: "", description: "", tags: [], imageAltById: {} },
    sources: [],
    status: "interviewing",
    ...overrides,
  };
}

describe("Yarnie schemas & interview fixture", () => {
  test("unknown nullable fields are never auto-zeroed and block publish", () => {
    const draft = makeDraft({ name: "Crochet Bag A" });
    expect(computeMissingFields(draft)).toEqual(["pricePkr", "stock"]);

    const errors = validateDraftForPublish(draft, {
      validCategoryIds: new Set(["cat-bags"]),
      existingSlugs: new Set(),
      confirmedAssetIds: new Set(["img-1"]),
    });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toContain("pricePkr");
  });

  test("interview fixture attaches 3 price/stock answers to correct drafts without inventing material", () => {
    const bag = applyInterviewAnswer(makeDraft({ id: "bag-a", name: "Bag A" }), {
      pricePkr: 3200,
      stock: 5,
      source: "admin_voice",
    });
    const bouquet = applyInterviewAnswer(makeDraft({ id: "bouquet-b", name: "Bouquet B" }), {
      pricePkr: 2400,
      stock: 2,
      source: "admin_text",
    });
    const charm = applyInterviewAnswer(makeDraft({ id: "charm-c", name: "Charm C" }), {
      pricePkr: 450,
      stock: 10,
      source: "admin_voice",
    });

    expect(bag.pricePkr).toBe(3200);
    expect(bag.stock).toBe(5);
    expect(bag.revision).toBe(2);
    expect(bouquet.pricePkr).toBe(2400);
    expect(bouquet.stock).toBe(2);
    expect(charm.pricePkr).toBe(450);
    expect(charm.stock).toBe(10);

    // Material remains uninvented unless explicitly answered
    expect(bag.facts.find((f) => f.field === "material")).toBeUndefined();
    expect(bag.missingFields).toEqual([]);
  });

  test("editing an approved draft advances revision and invalidates approval", () => {
    const approved = makeDraft({
      name: "Bag A",
      pricePkr: 3200,
      stock: 5,
      status: "approved",
      revision: 3,
    });
    const edited = applyInterviewAnswer(approved, { pricePkr: 3500, source: "admin_text" });
    expect(edited.revision).toBe(4);
    expect(edited.status).toBe("ready_for_review");
  });

  test("multi-category junction deduplicates primary and secondary links", () => {
    const links = buildUniqueCategoryLinks("prod-charm-1", "cat-keychains", [
      "cat-key-charms",
      "cat-keychains", // duplicate of primary should be deduplicated
      "cat-key-charms", // duplicate secondary
    ]);
    expect(links).toEqual([
      { product_id: "prod-charm-1", category_id: "cat-keychains", is_primary: true },
      { product_id: "prod-charm-1", category_id: "cat-key-charms", is_primary: false },
    ]);
  });
});

describe("CSV v1 safe export/import & formula neutralization", () => {
  test("neutralizes leading formula markers even after whitespace", () => {
    expect(neutralizeCsvCell("=cmd|' /C calc'!A0")).toBe("'=cmd|' /C calc'!A0");
    expect(neutralizeCsvCell("  +1+1")).toBe("'  +1+1");
    expect(neutralizeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(neutralizeCsvCell("Handmade Crochet Bag")).toBe("Handmade Crochet Bag");
  });

  test("round-trips multiline Urdu description, quoted comma, and leading = safely", () => {
    const rows: CsvProductRow[] = [
      {
        draft_id: "d-1",
        name: "=EvilName, Crochet \"Rose\"",
        slug: "crochet-rose",
        description: "ہاتھ سے بنی خوبصورت ٹوکری\nLine 2, with comma",
        price_pkr: 2400,
        stock: 3,
        primary_category_slug: "home-decor",
        secondary_category_slugs: ["accessories"],
        image_paths: ["batch-1/rose-1.jpg"],
        variants_json: [{ size: "M", color: "Pink", stock: 3, priceAdjustmentPkr: 0 }],
        seo_title: "Crochet Rose | Yarn Sisters",
        seo_description: "Handmade crochet rose in Pakistan.",
        tags: ["crochet", "handmade"],
        image_alt_json: { "img-1": "Pink handmade crochet rose" },
        status: "ready_for_review",
      },
    ];

    const csv = exportProductsCsv(rows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    // Exported CSV neutralizes the leading '=' so spreadsheets don't execute it
    expect(csv).toContain("\"'=EvilName, Crochet \"\"Rose\"\"\"");

    const imported = importProductsCsv(csv);
    expect(imported).toHaveLength(1);
    expect(imported[0].name).toBe("=EvilName, Crochet \"Rose\"");
    expect(imported[0].description).toBe("ہاتھ سے بنی خوبصورت ٹوکری\nLine 2, with comma");
    expect(imported[0].price_pkr).toBe(2400);
    expect(imported[0].stock).toBe(3);
    expect(imported[0].secondary_category_slugs).toEqual(["accessories"]);
  });
});

describe("Server tool authorization & injection boundaries", () => {
  test("anonymous and customer are denied all admin tools", () => {
    const anon = { userId: null, role: "anonymous" as const };
    const cust = { userId: "user-a", role: "customer" as const };

    expect(authorizeToolCall("analyzeProductBatch", anon).allowed).toBe(false);
    expect(authorizeToolCall("publishApprovedDrafts", cust).allowed).toBe(false);
    expect(authorizeToolCall("getSalesSummary", cust).allowed).toBe(false);
    expect(authorizeToolCall("createProduct", cust).allowed).toBe(false);
    expect(authorizeToolCall("updateProduct", cust).allowed).toBe(false);
    expect(authorizeToolCall("deleteProduct", cust).allowed).toBe(false);
    expect(authorizeToolCall("createCustomOrder", anon).allowed).toBe(false);
    expect(authorizeToolCall("createCustomOrder", cust).allowed).toBe(true);
    expect(authorizeToolCall("getRecommendations", anon).allowed).toBe(true);
  });

  test("customer A cannot read customer B orders; forged tool names rejected", () => {
    const custA = { userId: "user-a", role: "customer" as const };
    expect(authorizeToolCall("trackOwnOrder", custA, "user-b").allowed).toBe(false);
    expect(authorizeToolCall("trackOwnOrder", custA, "user-a").allowed).toBe(true);
    expect(authorizeToolCall("execSql", { userId: "admin-1", role: "admin" }).allowed).toBe(false);
  });

  test("admin batch ownership is enforced", () => {
    const admin1 = { userId: "admin-1", role: "admin" as const };
    expect(authorizeToolCall("publishApprovedDrafts", admin1, "admin-1").allowed).toBe(true);
    expect(authorizeToolCall("publishApprovedDrafts", admin1, "admin-2").allowed).toBe(false);
  });

  test("order input schema enforces valid PK mobile format", () => {
    const valid = PrepareOrderInputSchema.safeParse({
      shippingName: "Ayesha Khan",
      shippingPhone: "03001234567",
      shippingAddress: "House 12, Street 4, F-8/2",
      shippingCity: "Islamabad",
      paymentMethod: "cod",
      items: [{ productId: "11111111-1111-1111-1111-111111111111", quantity: 1 }],
    });
    expect(valid.success).toBe(true);

    const invalid = PrepareOrderInputSchema.safeParse({
      shippingName: "Ayesha Khan",
      shippingPhone: "12345",
      shippingAddress: "House 12, Street 4",
      shippingCity: "Islamabad",
      paymentMethod: "cod",
      items: [{ productId: "11111111-1111-1111-1111-111111111111", quantity: 1 }],
    });
    expect(invalid.success).toBe(false);
  });

  test("romanizeToLatin converts Urdu and Devanagari ASR text to Roman script", () => {
    const out = romanizeToLatin("السلام علیکم آواز آ رہی ہے");
    expect(out).toBe("Assalam-o-Alaikum awaz aa rahi hai");
    expect(/[\u0600-\u06FF\u0900-\u097F]/.test(out)).toBe(false);

    const mixed = romanizeToLatin("कैसे हैं");
    expect(/[\u0600-\u06FF\u0900-\u097F]/.test(mixed)).toBe(false);
    expect(mixed.length).toBeGreaterThan(0);
  });

  test("exportLoraTrainingJsonl builds valid JSONL chat rows for LoRA/QLoRA fine-tuning", () => {
    const jsonl = exportLoraTrainingJsonl(
      [
        {
          id: "p1",
          name: "Blush Rose Tote",
          slug: "blush-rose-tote",
          description: "Hand-crocheted cotton tote bag.",
          price: 3200,
          stock: 5,
        },
      ],
      [{ id: "c1", name: "Bags", slug: "bags", description: "Handmade crochet bags" }],
    );
    const lines = jsonl.split("\n").filter(Boolean);
    expect(lines.length).toBe(3); // 1 category row + 2 product Q&A rows (EN + Roman Urdu)
    for (const line of lines) {
      const parsed = JSON.parse(line);
      expect(Array.isArray(parsed.messages)).toBe(true);
      expect(parsed.messages[0].role).toBe("system");
      expect(parsed.messages[1].role).toBe("user");
      expect(parsed.messages[2].role).toBe("assistant");
    }
  });
});
