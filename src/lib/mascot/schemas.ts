import { z } from "zod";

export const FactSourceSchema = z.enum([
  "admin_text",
  "admin_voice",
  "image_observation",
  "web_suggestion",
]);
export type FactSource = z.infer<typeof FactSourceSchema>;

export const DraftFactSchema = z.object({
  field: z.string().min(1),
  value: z.string(),
  source: FactSourceSchema,
  confirmed: z.boolean(),
});
export type DraftFact = z.infer<typeof DraftFactSchema>;

export const DraftVariantSchema = z.object({
  size: z.string().nullable(),
  color: z.string().nullable(),
  stock: z.number().int().nonnegative(),
  priceAdjustmentPkr: z.number().finite(),
});
export type DraftVariant = z.infer<typeof DraftVariantSchema>;

export const DraftSeoSchema = z.object({
  title: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  imageAltById: z.record(z.string(), z.string()),
});
export type DraftSeo = z.infer<typeof DraftSeoSchema>;

export const DraftSourceSchema = z.object({
  url: z.string().url(),
  title: z.string(),
  researchedAt: z.string(),
});
export type DraftSource = z.infer<typeof DraftSourceSchema>;

export const DraftStatusSchema = z.enum([
  "grouping_review",
  "interviewing",
  "ready_for_review",
  "approved",
  "published",
]);
export type DraftStatus = z.infer<typeof DraftStatusSchema>;

export const ProductDraftSchema = z.object({
  id: z.string().min(1),
  batchId: z.string().min(1),
  revision: z.number().int().positive(),
  imageIds: z.array(z.string().min(1)),
  name: z.string().nullable(),
  slug: z.string().nullable().optional(),
  description: z.string().nullable(),
  pricePkr: z.number().finite().positive().nullable(),
  stock: z.number().int().nonnegative().nullable(),
  primaryCategoryId: z.string().nullable(),
  secondaryCategoryIds: z.array(z.string()),
  variants: z.array(DraftVariantSchema),
  facts: z.array(DraftFactSchema),
  missingFields: z.array(z.string()),
  seo: DraftSeoSchema,
  sources: z.array(DraftSourceSchema),
  status: DraftStatusSchema,
});
export type ProductDraft = z.infer<typeof ProductDraftSchema>;

export interface BatchUploadBudget {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  concurrency: number;
}

export const DEFAULT_BATCH_BUDGET: BatchUploadBudget = {
  maxFiles: 30,
  maxFileBytes: 10 * 1024 * 1024,
  maxTotalBytes: 80 * 1024 * 1024,
  concurrency: 2,
};

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/**
 * Computes which required business fields are still missing on a draft.
 * Unknown nullable fields are never auto-converted to 0 or default values.
 */
export function computeMissingFields(draft: ProductDraft): string[] {
  const missing: string[] = [];
  if (!draft.name || !draft.name.trim()) missing.push("name");
  if (draft.pricePkr === null || !Number.isFinite(draft.pricePkr) || draft.pricePkr <= 0) {
    missing.push("pricePkr");
  }
  if (draft.stock === null || !Number.isInteger(draft.stock) || draft.stock < 0) {
    missing.push("stock");
  }
  if (!draft.primaryCategoryId) missing.push("primaryCategoryId");
  if (draft.imageIds.length === 0) missing.push("imageIds");
  return missing;
}

/**
 * Validates whether a draft is ready to publish.
 * Returns blocking validation errors; empty array means publishable.
 */
export function validateDraftForPublish(
  draft: ProductDraft,
  options: {
    validCategoryIds: Set<string>;
    existingSlugs: Set<string>;
    confirmedAssetIds: Set<string>;
  },
): string[] {
  const errors: string[] = [];
  const missing = computeMissingFields(draft);
  if (missing.length > 0) {
    errors.push(`Missing required fields: ${missing.join(", ")}`);
  }
  if (draft.primaryCategoryId && !options.validCategoryIds.has(draft.primaryCategoryId)) {
    errors.push("Invalid primary category ID");
  }
  for (const secId of draft.secondaryCategoryIds) {
    if (!options.validCategoryIds.has(secId)) {
      errors.push(`Invalid secondary category ID: ${secId}`);
    }
  }
  if (draft.slug && options.existingSlugs.has(draft.slug)) {
    errors.push(`Duplicate slug: ${draft.slug}`);
  }
  for (const imgId of draft.imageIds) {
    if (!options.confirmedAssetIds.has(imgId)) {
      errors.push(`Unconfirmed image rights for asset: ${imgId}`);
    }
  }
  return errors;
}

/**
 * Applies an admin answer to a draft, advancing revision so stale approvals are invalidated.
 * Never invents unknown fields like material/care unless explicitly provided.
 */
export function applyInterviewAnswer(
  draft: ProductDraft,
  answer: {
    name?: string;
    description?: string;
    pricePkr?: number;
    stock?: number;
    material?: string;
    source: "admin_text" | "admin_voice";
  },
): ProductDraft {
  const nextFacts = [...draft.facts];
  const upsertFact = (field: string, value: string) => {
    const idx = nextFacts.findIndex((f) => f.field === field);
    const entry: DraftFact = { field, value, source: answer.source, confirmed: true };
    if (idx >= 0) nextFacts[idx] = entry;
    else nextFacts.push(entry);
  };

  if (answer.name !== undefined) upsertFact("name", answer.name);
  if (answer.description !== undefined) upsertFact("description", answer.description);
  if (answer.pricePkr !== undefined) upsertFact("pricePkr", String(answer.pricePkr));
  if (answer.stock !== undefined) upsertFact("stock", String(answer.stock));
  if (answer.material !== undefined) upsertFact("material", answer.material);

  const updated: ProductDraft = {
    ...draft,
    revision: draft.revision + 1,
    name: answer.name ?? draft.name,
    description: answer.description ?? draft.description,
    pricePkr: answer.pricePkr ?? draft.pricePkr,
    stock: answer.stock ?? draft.stock,
    facts: nextFacts,
    status: draft.status === "approved" ? "ready_for_review" : draft.status,
  };
  updated.missingFields = computeMissingFields(updated);
  return updated;
}

/**
 * Deduplicates category IDs for a product while preserving primary + secondary mapping.
 */
export function buildUniqueCategoryLinks(
  productId: string,
  primaryCategoryId: string | null,
  secondaryCategoryIds: string[],
): Array<{ product_id: string; category_id: string; is_primary: boolean }> {
  const seen = new Set<string>();
  const links: Array<{ product_id: string; category_id: string; is_primary: boolean }> = [];

  if (primaryCategoryId) {
    seen.add(primaryCategoryId);
    links.push({ product_id: productId, category_id: primaryCategoryId, is_primary: true });
  }
  for (const catId of secondaryCategoryIds) {
    if (!seen.has(catId)) {
      seen.add(catId);
      links.push({ product_id: productId, category_id: catId, is_primary: false });
    }
  }
  return links;
}
