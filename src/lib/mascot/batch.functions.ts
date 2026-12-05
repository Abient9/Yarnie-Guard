import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { authorizeToolCall } from "./tool-policy";
import { buildUniqueCategoryLinks, validateDraftForPublish, type ProductDraft } from "./schemas";

async function assertAdminRole(supabase: any, userId: string, toolName: string, ownerId?: string) {
  const { data: adminRole } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  const role = adminRole ? "admin" : "customer";
  const authz = authorizeToolCall(toolName, { userId, role }, ownerId);
  if (!authz.allowed) {
    throw new Error(authz.reason);
  }
}

const AnalyzeImagesInput = z.object({
  assets: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        filename: z.string().min(1).max(160),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        base64Data: z.string().min(1).max(8_000_000),
      }),
    )
    .min(1)
    .max(12),
  adminNotes: z.string().max(1000).optional(),
});

export const analyzeMascotImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AnalyzeImagesInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdminRole(context.supabase, context.userId, "analyzeProductBatch");
    const { groupBatchAssetsWithGemini } = await import("./batch.server");
    const groups = await groupBatchAssetsWithGemini({
      assets: data.assets,
      adminNotes: data.adminNotes,
    });
    return { groups };
  });

const ResearchSeoInput = z.object({
  productName: z.string().min(1).max(160),
  categoryName: z.string().max(120).nullable().optional(),
});

export const researchDraftSeo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ResearchSeoInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdminRole(context.supabase, context.userId, "researchSeo");
    const { researchProductSeoOnServer } = await import("./live.server");
    return researchProductSeoOnServer({
      productName: data.productName,
      categoryName: data.categoryName,
    });
  });

const PublishDraftInput = z.object({
  idempotencyKey: z.string().min(8).max(120),
  draft: z.object({
    id: z.string().min(1),
    batchId: z.string().min(1),
    revision: z.number().int().positive(),
    imageIds: z.array(z.string().min(1)).min(1),
    name: z.string().min(1),
    slug: z.string().min(1),
    description: z.string().nullable(),
    pricePkr: z.number().finite().positive(),
    stock: z.number().int().nonnegative(),
    primaryCategoryId: z.string().uuid(),
    secondaryCategoryIds: z.array(z.string().uuid()).default([]),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    seoTags: z.array(z.string()).default([]),
    publicImagePaths: z.array(z.string()).min(1),
    confirmedAssetIds: z.array(z.string()).min(1),
  }),
});

export const publishApprovedDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => PublishDraftInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdminRole(supabase, userId, "publishApprovedDrafts", userId);

    // Check idempotency receipt first
    const { data: existingOp } = await supabase
      .from("ai_operations")
      .select("status, result")
      .eq("owner_id", userId)
      .eq("operation_type", "publish_draft")
      .eq("idempotency_key", data.idempotencyKey)
      .maybeSingle();

    if (existingOp?.status === "committed" && existingOp.result) {
      return existingOp.result;
    }

    const { data: categories } = await supabase.from("categories").select("id");
    const validCategoryIds = new Set((categories ?? []).map((c: { id: string }) => c.id));

    const { data: slugMatch } = await supabase
      .from("products")
      .select("slug")
      .eq("slug", data.draft.slug)
      .maybeSingle();

    const draftForValidation: ProductDraft = {
      id: data.draft.id,
      batchId: data.draft.batchId,
      revision: data.draft.revision,
      imageIds: data.draft.imageIds,
      name: data.draft.name,
      slug: data.draft.slug,
      description: data.draft.description,
      pricePkr: data.draft.pricePkr,
      stock: data.draft.stock,
      primaryCategoryId: data.draft.primaryCategoryId,
      secondaryCategoryIds: data.draft.secondaryCategoryIds,
      variants: [],
      facts: [],
      missingFields: [],
      seo: {
        title: data.draft.seoTitle ?? "",
        description: data.draft.seoDescription ?? "",
        tags: data.draft.seoTags,
        imageAltById: {},
      },
      sources: [],
      status: "approved",
    };

    const errors = validateDraftForPublish(draftForValidation, {
      validCategoryIds,
      existingSlugs: new Set(slugMatch ? [slugMatch.slug] : []),
      confirmedAssetIds: new Set(data.draft.confirmedAssetIds),
    });

    if (errors.length > 0) {
      throw new Error(`Publish blocked: ${errors.join("; ")}`);
    }

    const { data: product, error: prodErr } = await supabase
      .from("products")
      .insert({
        name: data.draft.name,
        slug: data.draft.slug,
        description: data.draft.description,
        price: data.draft.pricePkr,
        stock: data.draft.stock,
        category_id: data.draft.primaryCategoryId,
        images: data.draft.publicImagePaths,
        seo_title: data.draft.seoTitle ?? null,
        seo_description: data.draft.seoDescription ?? null,
        seo_tags: data.draft.seoTags,
        is_active: true,
      })
      .select("id, slug, name")
      .single();

    if (prodErr || !product) {
      throw new Error(prodErr?.message || "Failed to insert product");
    }

    const links = buildUniqueCategoryLinks(
      product.id,
      data.draft.primaryCategoryId,
      data.draft.secondaryCategoryIds,
    );
    if (links.length > 0) {
      const { error: linkErr } = await supabase.from("product_categories").insert(links);
      if (linkErr) throw new Error(linkErr.message);
    }

    const receipt = { productId: product.id, slug: product.slug, name: product.name };
    await supabase.from("ai_operations").upsert(
      {
        owner_id: userId,
        operation_type: "publish_draft",
        idempotency_key: data.idempotencyKey,
        input_revision: data.draft.revision,
        status: "committed",
        result: receipt,
      },
      { onConflict: "owner_id,operation_type,idempotency_key" },
    );

    return receipt;
  });
