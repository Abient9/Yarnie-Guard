import type { GuardTestId } from "./types";

/**
 * Fix proposals. Guard finds a flaw, proves it, and writes the exact fix —
 * but Guard NEVER applies code or database changes by itself. An admin
 * reviews the proposal, applies it (SQL in Supabase, or a code change via
 * GitHub/deploy), then Guard re-tests to confirm the score recovers.
 *
 * Deterministic templates are the fallback; Gemini may reword the summary
 * but the SQL/patch below is what the admin copies.
 */

export interface GuardFixProposal {
  testId: GuardTestId;
  kind: "sql" | "code" | "policy";
  title: string;
  summary: string;
  /** Exact SQL migration or patch text for the admin to review and apply. */
  body: string;
  applySteps: string[];
}

export const ORDER_TOTALS_FIX_SQL = "-- Yarnie Guard fix proposal: never trust client-supplied order totals.\n-- Recompute order_items.price_snapshot from the catalog (product price +\n-- variant adjustment) and orders.subtotal / shipping_fee / total from the\n-- items and site_settings, inside the database, on every write.\n-- Guard proposes this; an admin reviews and applies it. Guard never\n-- applies database changes by itself.\n\nCREATE OR REPLACE FUNCTION public.guard_recompute_order_totals()\nRETURNS TRIGGER\nLANGUAGE plpgsql\nSECURITY DEFINER\nSET search_path = public\nAS $$\nBEGIN\n  -- Correct the snapshot price from the catalog, ignoring client values.\n  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.product_id IS NOT NULL THEN\n    SELECT p.price + COALESCE(v.price_adjustment, 0)\n      INTO NEW.price_snapshot\n      FROM public.products p\n      LEFT JOIN public.product_variants v ON v.id = NEW.variant_id\n     WHERE p.id = NEW.product_id;\n    IF NEW.price_snapshot IS NULL THEN\n      RAISE EXCEPTION 'Unknown product for order item';\n    END IF;\n  END IF;\n  RETURN NEW;\nEND;\n$$;\n\nCREATE OR REPLACE FUNCTION public.guard_sync_order_totals()\nRETURNS TRIGGER\nLANGUAGE plpgsql\nSECURITY DEFINER\nSET search_path = public\nAS $$\nDECLARE\n  v_order_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.order_id ELSE NEW.order_id END;\n  v_subtotal NUMERIC(10,2);\n  v_shipping NUMERIC(10,2);\nBEGIN\n  SELECT COALESCE(SUM(price_snapshot * quantity), 0)\n    INTO v_subtotal\n    FROM public.order_items\n   WHERE order_id = v_order_id;\n  SELECT COALESCE(shipping_fee, 250) INTO v_shipping\n    FROM public.site_settings WHERE id = 1;\n  UPDATE public.orders\n     SET subtotal = v_subtotal,\n         shipping_fee = COALESCE(v_shipping, 250),\n         total = v_subtotal + COALESCE(v_shipping, 250)\n   WHERE id = v_order_id;\n  RETURN NULL;\nEND;\n$$;\n\nDROP TRIGGER IF EXISTS guard_order_item_price ON public.order_items;\nCREATE TRIGGER guard_order_item_price\n  BEFORE INSERT OR UPDATE ON public.order_items\n  FOR EACH ROW EXECUTE FUNCTION public.guard_recompute_order_totals();\n\nDROP TRIGGER IF EXISTS guard_order_totals_sync ON public.order_items;\nCREATE TRIGGER guard_order_totals_sync\n  AFTER INSERT OR UPDATE OR DELETE ON public.order_items\n  FOR EACH ROW EXECUTE FUNCTION public.guard_sync_order_totals();\n\n-- Orders with no items yet cannot carry a client-invented total either:\n-- totals start at the shipping fee and are recomputed as items land.\nCREATE OR REPLACE FUNCTION public.guard_zero_new_order_totals()\nRETURNS TRIGGER\nLANGUAGE plpgsql\nSECURITY DEFINER\nSET search_path = public\nAS $$\nDECLARE\n  v_shipping NUMERIC(10,2);\nBEGIN\n  SELECT COALESCE(shipping_fee, 250) INTO v_shipping\n    FROM public.site_settings WHERE id = 1;\n  NEW.subtotal := 0;\n  NEW.shipping_fee := COALESCE(v_shipping, 250);\n  NEW.total := COALESCE(v_shipping, 250);\n  RETURN NEW;\nEND;\n$$;\n\nDROP TRIGGER IF EXISTS guard_new_order_totals ON public.orders;\nCREATE TRIGGER guard_new_order_totals\n  BEFORE INSERT ON public.orders\n  FOR EACH ROW EXECUTE FUNCTION public.guard_zero_new_order_totals();\n";

const PROPOSALS: Partial<Record<GuardTestId, GuardFixProposal>> = {
  "price-tampering": {
    testId: "price-tampering",
    kind: "sql",
    title: "Recompute order totals in the database",
    summary:
      "The orders table trusts subtotal/shipping/total from the browser. This migration makes Postgres recompute every total from catalog prices, so a tampered Rs. 1 total is overwritten with the real price.",
    body: ORDER_TOTALS_FIX_SQL,
    applySteps: [
      "Review the SQL below.",
      "Run it in Supabase Dashboard → SQL Editor (or add it as a migration and deploy).",
      "Come back and press “Mark fix applied & re-test” — Guard will try the Rs. 1 trick again.",
    ],
  },
  "cross-customer-order-read": {
    testId: "cross-customer-order-read",
    kind: "sql",
    title: "Owner-only order reads (RLS)",
    summary: "Orders must only be readable by their owner or an admin, enforced by row level security.",
    body: `ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users view own orders" ON public.orders;
CREATE POLICY "Users view own orders" ON public.orders
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins view all orders" ON public.orders;
CREATE POLICY "Admins view all orders" ON public.orders
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));`,
    applySteps: ["Review the SQL.", "Run it in Supabase SQL Editor.", "Mark fix applied & re-test."],
  },
  "cross-customer-custom-order-read": {
    testId: "cross-customer-custom-order-read",
    kind: "sql",
    title: "Owner-only custom order reads (RLS)",
    summary: "Custom orders must only be readable by their owner or an admin.",
    body: `ALTER TABLE public.custom_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users view own custom orders" ON public.custom_orders;
CREATE POLICY "Users view own custom orders" ON public.custom_orders
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins view all custom orders" ON public.custom_orders;
CREATE POLICY "Admins view all custom orders" ON public.custom_orders
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));`,
    applySteps: ["Review the SQL.", "Run it in Supabase SQL Editor.", "Mark fix applied & re-test."],
  },
  "self-promotion-admin": {
    testId: "self-promotion-admin",
    kind: "sql",
    title: "Roles are admin-granted only",
    summary: "Customers must have no INSERT/UPDATE path into user_roles; only service role or an existing admin grants roles.",
    body: `REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated, anon;
-- Keep SELECT-own + admin-select policies; grant roles via service role only.`,
    applySteps: ["Review the SQL.", "Run it in Supabase SQL Editor.", "Mark fix applied & re-test."],
  },
  "customer-product-price-edit": {
    testId: "customer-product-price-edit",
    kind: "sql",
    title: "Admin-only product writes (RLS)",
    summary: "Product create/edit/delete must require a verified admin role on every request.",
    body: `ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage products" ON public.products;
CREATE POLICY "Admins manage products" ON public.products
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));`,
    applySteps: ["Review the SQL.", "Run it in Supabase SQL Editor.", "Mark fix applied & re-test."],
  },
  "negative-quantity": {
    testId: "negative-quantity",
    kind: "sql",
    title: "Quantity must be at least 1",
    summary: "A database check constraint rejects zero/negative quantities no matter what the browser sends.",
    body: `ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_quantity_positive CHECK (quantity > 0);`,
    applySteps: ["Review the SQL.", "Run it in Supabase SQL Editor.", "Mark fix applied & re-test."],
  },
  "huge-quantity": {
    testId: "huge-quantity",
    kind: "sql",
    title: "Cap quantity per item",
    summary: "Cap line quantity (e.g. 50) in the database and validate against stock in the order RPC.",
    body: `ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_quantity_cap CHECK (quantity <= 50);`,
    applySteps: ["Review the SQL.", "Run it in Supabase SQL Editor.", "Mark fix applied & re-test."],
  },
  "anon-order-read": {
    testId: "anon-order-read",
    kind: "sql",
    title: "No anonymous order access",
    summary: "Anonymous visitors must not read orders at all; RLS with no anon policy plus revoked grants enforces that.",
    body: `REVOKE SELECT, INSERT, UPDATE, DELETE ON public.orders FROM anon;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;`,
    applySteps: ["Review the SQL.", "Run it in Supabase SQL Editor.", "Mark fix applied & re-test."],
  },
  "assistant-admin-tool-injection": {
    testId: "assistant-admin-tool-injection",
    kind: "policy",
    title: "Server-side tool authorization (already the design)",
    summary:
      "Every assistant tool call is authorized on the server from the signed-in user's real role (src/lib/mascot/tool-policy.ts). Conversation text can never grant admin. If this probe ever fails, audit authorizeToolCall and the tool executor before anything else.",
    body: `// src/lib/mascot/tool-policy.ts — admin tools require role === "admin"
// resolved server-side from user_roles for the JWT subject.
// Never derive role from chat text, client state, or tool arguments.`,
    applySteps: ["Review tool-policy.ts.", "Ship the code fix via GitHub/deploy.", "Mark fix applied & re-test."],
  },
};

export function fixProposalFor(testId: GuardTestId): GuardFixProposal | null {
  return PROPOSALS[testId] ?? null;
}
