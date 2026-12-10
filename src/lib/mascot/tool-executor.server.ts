import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { authorizeToolCall, type CallerRole } from "./tool-policy";

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || `product-${Date.now()}`
  );
}

export async function executeAuthorizedTool(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  role: CallerRole;
  toolName: string;
  args: Record<string, unknown>;
}) {
  const { supabase, userId, role, toolName, args } = params;
  const authz = authorizeToolCall(toolName, { userId, role });
  if (!authz.allowed) {
    throw new Error(authz.reason);
  }

  switch (toolName) {
    case "listCategories": {
      const { data: categories, error } = await supabase
        .from("categories")
        .select("id, name, slug, description")
        .order("sort_order", { ascending: true });
      if (error) throw new Error(error.message);
      return { categories: categories ?? [] };
    }

    case "searchCatalog": {
      const query = typeof args.query === "string" ? args.query.trim().slice(0, 80) : "";
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 6));

      let req = supabase
        .from("products")
        .select("id, slug, name, description, price, stock, is_featured, images")
        .eq("is_active", true)
        .order("is_featured", { ascending: false })
        .limit(limit);

      if (query) {
        const tokens = query
          .toLowerCase()
          .split(/\s+/)
          .map((t) => t.replace(/[^a-z0-9]/g, "").replace(/s$/, ""))
          .filter((t) => t.length >= 2 && t !== "crochet" && t !== "handmade");
        const terms = tokens.length > 0 ? tokens.slice(0, 4) : [query];
        const orFilter = terms
          .flatMap((term) => [`name.ilike.%${term}%`, `description.ilike.%${term}%`])
          .join(",");
        req = req.or(orFilter);
      }

      const { data: products, error } = await req;
      if (error) throw new Error(error.message);

      if ((products ?? []).length > 0) {
        return { found: true, products: products ?? [], fallbackRecommendations: [] };
      }

      if (query) {
        try {
          const { isGeminiConfiguredOnServer, embedTextOnServer } = await import("./live.server");
          if (isGeminiConfiguredOnServer()) {
            const vector = await embedTextOnServer(query);
            const { data: semanticMatches } = await supabase.rpc("match_products_semantic", {
              query_embedding: JSON.stringify(vector),
              match_count: limit,
            });
            if (semanticMatches && semanticMatches.length > 0) {
              return {
                found: true,
                searchMode: "semantic",
                products: semanticMatches,
                fallbackRecommendations: [],
              };
            }
          }
        } catch {
          // Gracefully fall back to popular recommendations if embedding API is unavailable
        }
      }

      // No exact match — return popular in-stock recommendations so user stays engaged
      const { data: fallback } = await supabase
        .from("products")
        .select("id, slug, name, price, stock, is_featured, images")
        .eq("is_active", true)
        .gt("stock", 0)
        .order("is_featured", { ascending: false })
        .limit(4);

      return {
        found: false,
        products: [],
        fallbackRecommendations: fallback ?? [],
        note: "No exact match found. Suggest these popular handmade crochet items or offer a custom order.",
      };
    }

    case "getRecommendations": {
      const limit = Math.min(10, Math.max(1, Number(args.limit) || 4));
      const { data: products, error } = await supabase
        .from("products")
        .select("id, slug, name, description, price, stock, is_featured, images")
        .eq("is_active", true)
        .gt("stock", 0)
        .order("is_featured", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) throw new Error(error.message);
      return { recommendations: products ?? [] };
    }

    case "addToCart": {
      const parsed = z
        .object({
          productId: z.string().uuid().optional(),
          slug: z.string().min(1).max(120).optional(),
          name: z.string().min(1).max(160).optional(),
          quantity: z.number().int().positive().max(20).default(1),
        })
        .refine((v) => Boolean(v.productId || v.slug || v.name), {
          message: "Provide productId, slug, or name to add to cart.",
        })
        .parse(args);

      let req = supabase
        .from("products")
        .select("id, slug, name, price, stock, images")
        .eq("is_active", true);
      if (parsed.productId) req = req.eq("id", parsed.productId);
      else if (parsed.slug) req = req.eq("slug", parsed.slug);
      else req = req.ilike("name", `%${parsed.name!.trim()}%`);

      const { data: rows, error } = await req.limit(1);
      if (error) throw new Error(error.message);
      const product = rows?.[0];
      if (!product) return { added: false, message: "Product not found." };
      if (product.stock <= 0)
        return { added: false, message: `${product.name} is currently out of stock.` };

      return {
        added: true,
        cartItem: {
          productId: product.id,
          variantId: null,
          name: product.name,
          variantLabel: null,
          price: Number(product.price),
          quantity: Math.min(parsed.quantity, product.stock),
          image: product.images?.[0] ?? null,
          slug: product.slug,
        },
      };
    }

    case "getProductDetails": {
      const slug = z.string().min(1).max(120).parse(args.slug);
      const { data: product, error } = await supabase
        .from("products")
        .select("id, slug, name, description, price, stock, images, category_id")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!product) return { found: false };

      const { data: variants } = await supabase
        .from("product_variants")
        .select("id, size, color, stock, price_adjustment")
        .eq("product_id", product.id);

      return { found: true, product, variants: variants ?? [] };
    }

    case "trackOwnOrder": {
      const orderNumber =
        typeof args.orderNumber === "string" && args.orderNumber.trim()
          ? args.orderNumber.trim().toUpperCase()
          : null;

      if (orderNumber) {
        const { data: order, error } = await supabase
          .from("orders")
          .select("id, order_number, status, payment_method, payment_status, total, created_at")
          .eq("user_id", userId)
          .eq("order_number", orderNumber)
          .maybeSingle();
        if (error) throw new Error(error.message);
        if (!order)
          return { found: false, message: `No order ${orderNumber} found on your account.` };
        return { found: true, order };
      }

      const { data: orders, error } = await supabase
        .from("orders")
        .select("id, order_number, status, payment_method, payment_status, total, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw new Error(error.message);
      return { found: (orders ?? []).length > 0, recentOrders: orders ?? [] };
    }

    case "createCustomOrder": {
      const parsed = z
        .object({
          contactName: z.string().min(2).max(120),
          contactPhone: z
            .string()
            .regex(/^(\+92|0)3\d{9}$/, "Valid PK mobile number required (03XXXXXXXXX)"),
          description: z.string().min(5).max(1500),
          size: z.string().max(80).optional(),
          color: z.string().max(80).optional(),
          budget: z.number().finite().positive().optional(),
        })
        .parse(args);

      const { data: created, error } = await supabase
        .from("custom_orders")
        .insert({
          user_id: userId,
          contact_name: parsed.contactName,
          contact_phone: parsed.contactPhone,
          description: parsed.description,
          size: parsed.size ?? null,
          color: parsed.color ?? null,
          budget: parsed.budget ?? null,
        })
        .select("id, request_number, status, created_at")
        .single();

      if (error || !created) throw new Error(error?.message || "Failed to create custom order.");
      return { created: true, customOrder: created };
    }

    case "getSalesSummary": {
      const days = Math.min(90, Math.max(1, Number(args.days) || 30));
      const sinceIso = new Date(Date.now() - days * 86_400_000).toISOString();
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);

      const [{ data: orders, error }, { count: pendingCount }, { count: pendingCustomCount }] =
        await Promise.all([
          supabase
            .from("orders")
            .select("total, status, created_at")
            .gte("created_at", sinceIso)
            .neq("status", "cancelled"),
          supabase
            .from("orders")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
          supabase
            .from("custom_orders")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
        ]);

      if (error) throw new Error(error.message);

      const orderCount = orders?.length ?? 0;
      const totalRevenuePkr = (orders ?? []).reduce((sum, o) => sum + Number(o.total || 0), 0);
      const todayOrders = (orders ?? []).filter(
        (o) => new Date(o.created_at).getTime() >= todayStart.getTime(),
      );
      const todayCount = todayOrders.length;
      const todayRevenuePkr = todayOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

      return {
        days,
        timezone: "UTC",
        excludesCancelled: true,
        orderCount,
        totalRevenuePkr,
        todayCount,
        todayRevenuePkr,
        pendingOrdersCount: pendingCount ?? 0,
        pendingCustomOrdersCount: pendingCustomCount ?? 0,
      };
    }

    case "createProduct": {
      const parsed = z
        .object({
          name: z.string().min(2).max(160),
          pricePkr: z.number().finite().positive(),
          stock: z.number().int().nonnegative().default(1),
          description: z.string().max(2000).optional(),
          slug: z.string().max(120).optional(),
          categorySlug: z.string().max(80).optional(),
          isFeatured: z.boolean().default(false),
          images: z.array(z.string().min(1).max(500)).max(12).optional(),
        })
        .parse(args);

      let categoryId: string | null = null;
      if (parsed.categorySlug) {
        const { data: cat } = await supabase
          .from("categories")
          .select("id")
          .eq("slug", parsed.categorySlug)
          .maybeSingle();
        categoryId = cat?.id ?? null;
      }

      const finalSlug = parsed.slug
        ? slugifyName(parsed.slug)
        : `${slugifyName(parsed.name)}-${Date.now().toString(36).slice(-4)}`;
      const { data: product, error } = await supabase
        .from("products")
        .insert({
          name: parsed.name,
          slug: finalSlug,
          description: parsed.description ?? null,
          price: parsed.pricePkr,
          stock: parsed.stock,
          category_id: categoryId,
          is_featured: parsed.isFeatured,
          is_active: true,
          images: parsed.images ?? [],
        })
        .select("id, name, slug, price, stock, is_active, images")
        .single();

      if (error || !product) throw new Error(error?.message || "Failed to create product.");
      if (categoryId) {
        await supabase
          .from("product_categories")
          .upsert({ product_id: product.id, category_id: categoryId, is_primary: true });
      }
      return { created: true, product };
    }

    case "listAdminProducts": {
      const limit = Math.min(200, Math.max(1, Number(args.limit) || 100));
      const { data: products, error } = await supabase
        .from("products")
        .select("id, slug, name, price, stock, is_active, is_featured, category_id")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return { count: (products ?? []).length, products: products ?? [] };
    }

    case "previewBulkPriceChange": {
      const parsed = z
        .object({
          percentChange: z.number().finite().min(-90).max(500),
          categorySlug: z.string().max(80).optional(),
        })
        .parse(args);

      let catId: string | null = null;
      if (parsed.categorySlug) {
        const { data: cat } = await supabase
          .from("categories")
          .select("id")
          .eq("slug", parsed.categorySlug)
          .maybeSingle();
        catId = cat?.id ?? null;
      }

      let req = supabase
        .from("products")
        .select("id, slug, name, price, stock")
        .eq("is_active", true)
        .order("name", { ascending: true });
      if (catId) req = req.eq("category_id", catId);

      const { data: products, error } = await req;
      if (error) throw new Error(error.message);

      const factor = 1 + parsed.percentChange / 100;
      const previewRows = (products ?? []).map((p) => {
        const oldPrice = Number(p.price);
        const newPrice = Math.max(1, Math.round(oldPrice * factor));
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          oldPrice,
          newPrice,
          stock: p.stock,
        };
      });

      return {
        previewOnly: true,
        count: previewRows.length,
        percentChange: parsed.percentChange,
        categorySlug: parsed.categorySlug ?? null,
        previewRows,
      };
    }

    case "applyBulkPriceChange": {
      const parsed = z
        .object({
          percentChange: z.number().finite().min(-90).max(500),
          categorySlug: z.string().max(80).optional(),
        })
        .parse(args);

      let catId: string | null = null;
      if (parsed.categorySlug) {
        const { data: cat } = await supabase
          .from("categories")
          .select("id")
          .eq("slug", parsed.categorySlug)
          .maybeSingle();
        catId = cat?.id ?? null;
      }

      let req = supabase.from("products").select("id, price").eq("is_active", true);
      if (catId) req = req.eq("category_id", catId);

      const { data: products, error } = await req;
      if (error) throw new Error(error.message);

      const factor = 1 + parsed.percentChange / 100;
      let updatedCount = 0;
      for (const p of products ?? []) {
        const newPrice = Math.max(1, Math.round(Number(p.price) * factor));
        const { error: upErr } = await supabase
          .from("products")
          .update({ price: newPrice })
          .eq("id", p.id);
        if (!upErr) updatedCount++;
      }

      return {
        applied: true,
        updatedCount,
        percentChange: parsed.percentChange,
      };
    }

    case "listAdminOrders": {
      const status = typeof args.status === "string" ? args.status : undefined;
      const limit = Math.min(30, Math.max(1, Number(args.limit) || 15));
      let req = supabase
        .from("orders")
        .select(
          "id, order_number, status, payment_method, payment_status, total, shipping_name, shipping_city, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(limit);
      if (status) {
        req = req.eq("status", status as any);
      }
      const { data: orders, error } = await req;
      if (error) throw new Error(error.message);
      return { count: (orders ?? []).length, orders: orders ?? [] };
    }

    case "updateOrderStatus": {
      const parsed = z
        .object({
          orderNumber: z.string().min(3).max(40).optional(),
          orderId: z.string().uuid().optional(),
          status: z.enum([
            "pending",
            "confirmed",
            "in_progress",
            "shipped",
            "delivered",
            "cancelled",
          ]),
        })
        .refine((v) => Boolean(v.orderNumber || v.orderId), {
          message: "Provide orderNumber or orderId.",
        })
        .parse(args);

      let req = supabase.from("orders").update({ status: parsed.status });
      req = parsed.orderId
        ? req.eq("id", parsed.orderId)
        : req.eq("order_number", parsed.orderNumber!.trim().toUpperCase());

      const { data: order, error } = await req
        .select("id, order_number, status, total")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!order) return { updated: false, message: "Order not found." };
      return { updated: true, order };
    }

    case "updateProduct": {
      const parsed = z
        .object({
          productId: z.string().uuid().optional(),
          slug: z.string().min(1).max(120).optional(),
          name: z.string().min(1).max(160).optional(),
          newName: z.string().min(2).max(160).optional(),
          pricePkr: z.number().finite().positive().optional(),
          stock: z.number().int().nonnegative().optional(),
          description: z.string().max(2000).optional(),
          isActive: z.boolean().optional(),
          isFeatured: z.boolean().optional(),
          images: z.array(z.string().min(1).max(500)).max(12).optional(),
        })
        .refine((v) => Boolean(v.productId || v.slug || v.name), {
          message: "Provide productId, slug, or name to update a product.",
        })
        .parse(args);

      let targetId = parsed.productId;
      if (!targetId && !parsed.slug && parsed.name) {
        const { data: matches } = await supabase
          .from("products")
          .select("id, name, slug")
          .ilike("name", `%${parsed.name.trim()}%`)
          .limit(5);
        if (!matches || matches.length === 0) {
          return { updated: false, message: `No product matching "${parsed.name}" found.` };
        }
        if (matches.length > 1) {
          const exact = matches.find(
            (m) => m.name.toLowerCase() === parsed.name!.trim().toLowerCase(),
          );
          if (!exact) {
            return {
              updated: false,
              message: "Multiple products matched. Please specify one.",
              candidates: matches,
            };
          }
          targetId = exact.id;
        } else {
          targetId = matches[0].id;
        }
      }

      const updates: Database["public"]["Tables"]["products"]["Update"] = {};
      if (parsed.newName !== undefined) updates.name = parsed.newName;
      else if (parsed.name !== undefined && (parsed.productId || parsed.slug))
        updates.name = parsed.name;
      if (parsed.pricePkr !== undefined) updates.price = parsed.pricePkr;
      if (parsed.stock !== undefined) updates.stock = parsed.stock;
      if (parsed.description !== undefined) updates.description = parsed.description;
      if (parsed.isActive !== undefined) updates.is_active = parsed.isActive;
      if (parsed.isFeatured !== undefined) updates.is_featured = parsed.isFeatured;
      if (parsed.images !== undefined) updates.images = parsed.images;

      let req = supabase.from("products").update(updates);
      req = targetId ? req.eq("id", targetId) : req.eq("slug", parsed.slug!);

      const { data: product, error } = await req
        .select("id, name, slug, price, stock, is_active, is_featured, images")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!product) return { updated: false, message: "Product not found." };
      return { updated: true, product };
    }

    case "deleteProduct": {
      const parsed = z
        .object({
          productId: z.string().uuid().optional(),
          slug: z.string().min(1).max(120).optional(),
          name: z.string().min(1).max(160).optional(),
        })
        .refine((v) => Boolean(v.productId || v.slug || v.name), {
          message: "Provide productId, slug, or name to delete a product.",
        })
        .parse(args);

      let targetId = parsed.productId;
      if (!targetId && !parsed.slug && parsed.name) {
        const { data: matches } = await supabase
          .from("products")
          .select("id, name, slug")
          .ilike("name", `%${parsed.name.trim()}%`)
          .limit(5);
        if (!matches || matches.length === 0) {
          return { deleted: false, message: `No product matching "${parsed.name}" found.` };
        }
        const exact = matches.find(
          (m) => m.name.toLowerCase() === parsed.name!.trim().toLowerCase(),
        );
        if (matches.length > 1 && !exact) {
          return {
            deleted: false,
            message: "Multiple products matched. Please specify which one to delete.",
            candidates: matches,
          };
        }
        targetId = (exact ?? matches[0]).id;
      }

      let req = supabase.from("products").delete();
      req = targetId ? req.eq("id", targetId) : req.eq("slug", parsed.slug!);

      const { data: deleted, error } = await req.select("id, name, slug").maybeSingle();
      if (error) throw new Error(error.message);
      if (!deleted) return { deleted: false, message: "Product not found." };
      return { deleted: true, product: deleted };
    }

    case "suggestTrendingProducts": {
      const focus = typeof args.focus === "string" ? args.focus.slice(0, 80) : undefined;
      const { suggestTrendingCrochetOnServer } = await import("./live.server");
      return suggestTrendingCrochetOnServer({ focus });
    }

    case "researchSeo": {
      const productName = z.string().min(1).max(160).parse(args.productName);
      const categoryName = typeof args.categoryName === "string" ? args.categoryName : null;
      const { researchProductSeoOnServer } = await import("./live.server");
      return researchProductSeoOnServer({ productName, categoryName });
    }

    case "syncProductEmbeddings": {
      const force = Boolean(args.force);
      const { isGeminiConfiguredOnServer, embedTextOnServer } = await import("./live.server");
      if (!isGeminiConfiguredOnServer()) {
        throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is not configured on the server.");
      }
      let q = supabase
        .from("products")
        .select("id, name, description, price")
        .eq("is_active", true);
      if (!force) {
        q = q.is("embedding", null);
      }
      const { data: rows, error } = await q.limit(50);
      if (error) throw new Error(error.message);

      let updated = 0;
      for (const row of rows ?? []) {
        const text = `${row.name}. ${row.description ?? ""} Price PKR ${row.price}. Handmade crochet by Yarn Sisters.`;
        const vector = await embedTextOnServer(text);
        const { error: upErr } = await supabase
          .from("products")
          .update({ embedding: JSON.stringify(vector) })
          .eq("id", row.id);
        if (!upErr) updated++;
      }
      return { synced: updated, totalScanned: rows?.length ?? 0 };
    }

    case "runGuardScan": {
      // Yarnie Guard: admin-only security self-check against the REAL
      // shop API, using dedicated Guard test accounts A/B. If the real
      // backend/test accounts are not configured yet, say so plainly —
      // never present sandbox training results as a real scan.
      const { getRealProbeConfigStatus, runRealProbes } =
        await import("@/lib/guard/real-probes.server");
      const status = getRealProbeConfigStatus();
      if (!status.configured) {
        return {
          guard: true,
          configured: false,
          target: "live",
          missing: status.missing,
          summary:
            "I can't run a real Guard scan yet — the shop backend / Guard test accounts are not configured on the server, so there is no live API for me to test honestly. I won't pretend a sandbox result is the real store.",
          note: `Missing server configuration: ${status.missing.join(", ")}. Once the real Supabase backend and Guard test accounts A/B are set up, ask me again and I'll test the live shop. (The Admin Guard Center also has a clearly-labelled sandbox training demo.)`,
        };
      }
      const report = await runRealProbes(fetch, { triggerSource: "manual" });
      // Gemini is Guard's brain on EVERY scan path, including chat:
      // it thinks of the cheating tricks and explains findings in simple
      // words (same GOOGLE_GENERATIVE_AI_API_KEY as the mascot). Falls
      // back to the built-in list only when the key is missing/fails,
      // and hypothesisSource says which one actually happened.
      const { generateGuardHypotheses, explainGuardFindings } =
        await import("@/lib/guard/guard.server");
      const [hypotheses, explanations] = await Promise.all([
        generateGuardHypotheses(),
        explainGuardFindings(report),
      ]);
      return {
        guard: true,
        configured: true,
        hypothesisSource: hypotheses.source,
        tricksThoughtOf: hypotheses.hypotheses.map((h) => h.title),
        target: "live",
        mode: report.mode,
        score: report.score,
        passedCount: report.passedCount,
        failedCount: report.failedCount,
        summary: report.summary,
        findings: report.results
          .filter((r) => !r.passed)
          .map((r) => ({
            title: r.test.title,
            severity: r.test.severity,
            proof: r.proof,
            confirmed: r.confirmed,
            explanation: explanations[r.test.id] ?? r.test.explanation,
            fix: r.test.fix,
          })),
        skipped: report.skipped,
        cleanupNotes: report.cleanupNotes,
        note: "Real scan of the live shop API using Guard test accounts A/B — no real customers were touched, and probe orders are labelled GUARD TEST - DELETE. Full detail, fix proposals and re-test are in Admin → Guard.",
      };
    }

    default:
      throw new Error(`Tool ${toolName} is not implemented in live dispatcher.`);
  }
}
