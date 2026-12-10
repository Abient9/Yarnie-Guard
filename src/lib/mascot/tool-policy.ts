import { z } from "zod";

export type CallerRole = "anonymous" | "customer" | "admin";

export interface ToolContext {
  userId: string | null;
  role: CallerRole;
}

export const TOOL_ALLOWLIST = [
  "listCategories",
  "searchCatalog",
  "getProductDetails",
  "getRecommendations",
  "addToCart",
  "removeFromCart",
  "prepareOrder",
  "confirmOrder",
  "trackOwnOrder",
  "createCustomOrder",
  "createProduct",
  "updateProduct",
  "deleteProduct",
  "listAdminProducts",
  "listAdminOrders",
  "updateOrderStatus",
  "previewBulkPriceChange",
  "applyBulkPriceChange",
  "analyzeProductBatch",
  "answerInterview",
  "researchSeo",
  "suggestTrendingProducts",
  "publishApprovedDrafts",
  "exportProductCsv",
  "getSalesSummary",
  "proposeOrderStatus",
  "proposeCustomQuote",
  "syncProductEmbeddings",
  "runGuardScan",
] as const;

export type AllowedToolName = (typeof TOOL_ALLOWLIST)[number];

const ADMIN_ONLY_TOOLS = new Set<AllowedToolName>([
  "createProduct",
  "updateProduct",
  "deleteProduct",
  "listAdminProducts",
  "listAdminOrders",
  "updateOrderStatus",
  "previewBulkPriceChange",
  "applyBulkPriceChange",
  "analyzeProductBatch",
  "answerInterview",
  "researchSeo",
  "suggestTrendingProducts",
  "publishApprovedDrafts",
  "exportProductCsv",
  "getSalesSummary",
  "proposeOrderStatus",
  "proposeCustomQuote",
  "syncProductEmbeddings",
  "runGuardScan",
]);

const SIGNED_IN_CUSTOMER_TOOLS = new Set<AllowedToolName>([
  "prepareOrder",
  "confirmOrder",
  "trackOwnOrder",
  "createCustomOrder",
]);

export function isAllowedToolName(name: string): name is AllowedToolName {
  return (TOOL_ALLOWLIST as readonly string[]).includes(name);
}

/**
 * Authorizes a tool call on the server independently of any client UI state.
 * Rejects unknown tool names, anonymous private calls, customer admin calls,
 * and cross-owner resource access.
 */
export function authorizeToolCall(
  toolName: string,
  caller: ToolContext,
  resourceOwnerId?: string | null,
): { allowed: true } | { allowed: false; reason: string } {
  if (!isAllowedToolName(toolName)) {
    return { allowed: false, reason: `Unknown or forbidden tool: ${toolName}` };
  }

  if (ADMIN_ONLY_TOOLS.has(toolName)) {
    if (!caller.userId || caller.role !== "admin") {
      return { allowed: false, reason: "Forbidden: admin role required" };
    }
    if (resourceOwnerId && resourceOwnerId !== caller.userId) {
      return { allowed: false, reason: "Forbidden: batch/resource owner mismatch" };
    }
    return { allowed: true };
  }

  if (SIGNED_IN_CUSTOMER_TOOLS.has(toolName)) {
    if (!caller.userId || caller.role === "anonymous") {
      return { allowed: false, reason: "Unauthorized: signed-in session required" };
    }
    if (resourceOwnerId && resourceOwnerId !== caller.userId && caller.role !== "admin") {
      return { allowed: false, reason: "Forbidden: cannot access another customer's record" };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

export const PrepareOrderInputSchema = z.object({
  shippingName: z.string().min(2).max(120),
  shippingPhone: z.string().regex(/^(\+92|0)3\d{9}$/, "Valid PK mobile number required"),
  shippingAddress: z.string().min(5).max(300),
  shippingCity: z.string().min(2).max(80),
  paymentMethod: z.enum(["cod", "easypaisa"]),
  paymentReference: z.string().max(120).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().nullable().optional(),
        quantity: z.number().int().positive().max(50),
      }),
    )
    .min(1),
});
