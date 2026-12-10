import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { GuardHypothesis, GuardScanReport, GuardTriggerSource } from "./types";

/**
 * Server entry points for Yarnie Guard. Admin-only: the caller's role is
 * verified server-side from user_roles, never from anything the client
 * claims. The public demo on /guard runs the sandbox engine in the
 * browser and never touches these functions.
 *
 * - runRealGuardScan: the real thing — signs in as Guard test accounts
 *   A/B and tries cheating tricks against the live Supabase API. When the
 *   backend/test accounts are not configured it says so plainly and
 *   returns NO report; sandbox results are never dressed up as real.
 * - runAdminGuardScan: the sandbox training scan (labelled as such),
 *   kept for demos/training against planted-flaw data.
 * - proposeGuardFix: Guard writes the exact fix for a finding; an admin
 *   reviews and applies it. Guard never applies fixes itself.
 */

type SupabaseContext = {
  supabase: {
    from: (table: string) => {
      select: (cols: string) => {
        eq: (
          col: string,
          val: string,
        ) => {
          eq: (col: string, val: string) => { maybeSingle: () => PromiseLike<{ data: unknown }> };
        };
      };
      insert: (row: Record<string, unknown>) => PromiseLike<{ error: unknown }>;
    };
  };
  userId: string;
};

async function requireAdmin(context: SupabaseContext): Promise<void> {
  const { data: adminRole } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!adminRole) {
    throw new Error("Forbidden: Guard is admin-only.");
  }
}

/* ------------------------------------------------------------------ */
/* Sandbox training scan (NOT the real shop)                           */
/* ------------------------------------------------------------------ */

const GuardScanInputSchema = z.object({
  mode: z.enum(["vulnerable", "fixed"]).default("fixed"),
});

/**
 * Training/demo scan against the sandbox shop with planted flaws.
 * Clearly a sandbox: target is "sandbox" and it never touches the
 * real API, real customers, or real orders.
 */
export const runAdminGuardScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GuardScanInputSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    await requireAdmin(context as unknown as SupabaseContext);

    const [{ runGuardScan }, { generateGuardHypotheses, explainGuardFindings }] = await Promise.all(
      [import("./engine"), import("./guard.server")],
    );

    const report = runGuardScan(data.mode);
    const [hypotheses, explanations] = await Promise.all([
      generateGuardHypotheses(),
      explainGuardFindings(report),
    ]);

    return {
      report,
      hypotheses: hypotheses.hypotheses,
      hypothesisSource: hypotheses.source,
      explanations,
    };
  });

/* ------------------------------------------------------------------ */
/* Real scan against the live API                                      */
/* ------------------------------------------------------------------ */

const RealGuardScanInputSchema = z.object({
  triggerSource: z.enum(["manual", "realtime", "manual-demo", "webhook"]).default("manual"),
  changeSummary: z.string().max(300).optional(),
});

export interface RealGuardScanResponse {
  configured: boolean;
  /** Env vars still missing/placeholder when not configured. */
  missing: string[];
  report: GuardScanReport | null;
  hypotheses: GuardHypothesis[];
  hypothesisSource: "gemini" | "built-in";
  explanations: Record<string, string>;
}

/**
 * Persist a real scan to guard_scans (admin RLS). Best-effort: the
 * trigger_source/change_summary columns may not exist until the latest
 * migration is applied, so on failure retry without them, and never let
 * a history-write failure fail the scan itself.
 */
async function persistRealScan(
  context: SupabaseContext,
  report: GuardScanReport,
  hypotheses: GuardHypothesis[],
  hypothesisSource: "gemini" | "built-in",
  triggerSource: GuardTriggerSource,
  changeSummary?: string,
): Promise<void> {
  const baseRow: Record<string, unknown> = {
    run_by: context.userId,
    target: "live",
    mode: report.mode,
    score: report.score,
    passed_count: report.passedCount,
    failed_count: report.failedCount,
    summary: report.summary,
    results: report.results,
    hypotheses,
    hypothesis_source: hypothesisSource,
  };
  try {
    const { error } = await context.supabase.from("guard_scans").insert({
      ...baseRow,
      trigger_source: triggerSource,
      change_summary: changeSummary ?? null,
    });
    if (!error) return;
    // Columns may not exist yet — retry with the original schema.
    await context.supabase.from("guard_scans").insert(baseRow);
  } catch {
    // History is best-effort; the scan result still stands.
  }
}

export const runRealGuardScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => RealGuardScanInputSchema.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<RealGuardScanResponse> => {
    const ctx = context as unknown as SupabaseContext;
    await requireAdmin(ctx);

    const [{ getRealProbeConfigStatus, runRealProbes }, guardServer] = await Promise.all([
      import("./real-probes.server"),
      import("./guard.server"),
    ]);

    const status = getRealProbeConfigStatus();
    if (!status.configured) {
      // No fake results: without the real backend + test accounts there
      // is nothing honest to report.
      return {
        configured: false,
        missing: status.missing,
        report: null,
        hypotheses: [],
        hypothesisSource: "built-in",
        explanations: {},
      };
    }

    const report = await runRealProbes(fetch, {
      triggerSource: data.triggerSource,
      changeSummary: data.changeSummary,
    });
    const [hypotheses, explanations] = await Promise.all([
      guardServer.generateGuardHypotheses(),
      guardServer.explainGuardFindings(report),
    ]);

    await persistRealScan(
      ctx,
      report,
      hypotheses.hypotheses,
      hypotheses.source,
      data.triggerSource,
      data.changeSummary,
    );

    return {
      configured: true,
      missing: [],
      report,
      hypotheses: hypotheses.hypotheses,
      hypothesisSource: hypotheses.source,
      explanations,
    };
  });

/* ------------------------------------------------------------------ */
/* Fix proposals (Guard proposes, admin applies)                       */
/* ------------------------------------------------------------------ */

const ProposeGuardFixInputSchema = z.object({
  testId: z.enum([
    "cross-customer-order-read",
    "cross-customer-custom-order-read",
    "price-tampering",
    "negative-quantity",
    "huge-quantity",
    "self-promotion-admin",
    "assistant-admin-tool-injection",
    "customer-product-price-edit",
    "anon-order-read",
  ]),
  proof: z.string().max(2000).optional(),
});

export const proposeGuardFix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ProposeGuardFixInputSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    await requireAdmin(context as unknown as SupabaseContext);
    const { proposeGuardFixWithGemini } = await import("./guard.server");
    return proposeGuardFixWithGemini(data.testId, data.proof);
  });

/* ------------------------------------------------------------------ */
/* TEMPORARY DEMO ONLY — Undo fixes / Apply fixes                      */
/*                                                                     */
/* For the live hackathon demo the admin can deliberately reintroduce  */
/* real flaws (guard_demo_undo_fixes) so Guard finds them on stage,    */
/* then restore the secure state (guard_demo_apply_fixes). Both RPCs   */
/* are service-role-only in Postgres; here they are additionally       */
/* gated by the same server-side admin check as every Guard function.  */
/* Deliberately NOT exposed as a Yarnie chat tool — button only, so    */
/* no conversation can talk the assistant into weakening the shop.     */
/* Remove this section (and the migration functions) before production.*/
/* ------------------------------------------------------------------ */

export interface GuardDemoActionResponse {
  ok: boolean;
  state: "secure" | "demo-vulnerable" | "unknown";
  message: string;
}

type ServiceClient = {
  rpc: (
    fn: string,
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
  from: (table: string) => {
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: unknown }>;
    select: (cols: string) => {
      in: (
        col: string,
        vals: string[],
      ) => {
        order: (
          col: string,
          opts: { ascending: boolean },
        ) => {
          limit: (n: number) => PromiseLike<{
            data: { summary?: string }[] | null;
            error: unknown;
          }>;
        };
      };
    };
  };
};

async function getServiceClient(): Promise<ServiceClient> {
  const { isPlaceholderConfig } = await import("./probe-core");
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((name) =>
    isPlaceholderConfig(process.env[name]),
  );
  if (missing.length > 0) {
    throw new Error(
      `Demo undo is not configured: missing ${missing.join(", ")}. ` +
        "Set the real Supabase service env in Vercel, apply migration " +
        "20261210030000_guard_demo_undo.sql, then try again.",
    );
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as ServiceClient;
}

async function runDemoRpc(
  rpcName: "guard_demo_undo_fixes" | "guard_demo_apply_fixes",
  eventSummary: string,
  successMessage: string,
): Promise<GuardDemoActionResponse> {
  const service = await getServiceClient();
  const { error } = await service.rpc(rpcName);
  if (error) {
    throw new Error(
      `Demo action failed (${rpcName}): ${error.message ?? "unknown error"}. ` +
        "Has migration 20261210030000_guard_demo_undo.sql been applied to this Supabase project?",
    );
  }
  // Best-effort audit/event row; also wakes other admin tabs via Realtime.
  try {
    await service.from("guard_events").insert({ source: "manual", summary: eventSummary });
  } catch {
    // Event history must not fail the demo action itself.
  }
  return {
    ok: true,
    state: rpcName === "guard_demo_undo_fixes" ? "demo-vulnerable" : "secure",
    message: successMessage,
  };
}

export const demoUndoFixes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GuardDemoActionResponse> => {
    await requireAdmin(context as unknown as SupabaseContext);
    const { DEMO_UNDO_EVENT_SUMMARY } = await import("./demo-state");
    return runDemoRpc(
      "guard_demo_undo_fixes",
      DEMO_UNDO_EVENT_SUMMARY,
      "Demo undo done: the flaws are real again on the live shop. Run the scan to show Guard finding them, then Apply fixes & re-test.",
    );
  });

export const demoApplyFixes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GuardDemoActionResponse> => {
    await requireAdmin(context as unknown as SupabaseContext);
    const { DEMO_APPLY_EVENT_SUMMARY } = await import("./demo-state");
    return runDemoRpc(
      "guard_demo_apply_fixes",
      DEMO_APPLY_EVENT_SUMMARY,
      "Fixes applied: secure state restored. Re-testing to prove the score recovered.",
    );
  });

/** Latest demo state from guard_events, for the warning banner on load. */
export const getGuardDemoState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GuardDemoActionResponse> => {
    await requireAdmin(context as unknown as SupabaseContext);
    const { DEMO_APPLY_EVENT_SUMMARY, DEMO_UNDO_EVENT_SUMMARY, demoStateFromEventSummary } =
      await import("./demo-state");
    try {
      const service = await getServiceClient();
      const { data, error } = await service
        .from("guard_events")
        .select("summary")
        .in("summary", [DEMO_UNDO_EVENT_SUMMARY, DEMO_APPLY_EVENT_SUMMARY])
        .order("created_at", { ascending: false })
        .limit(1);
      if (error || !data || data.length === 0) {
        return { ok: true, state: "unknown", message: "No demo action recorded yet." };
      }
      const state = demoStateFromEventSummary(data[0]?.summary);
      return { ok: true, state, message: data[0]?.summary ?? "" };
    } catch {
      return { ok: true, state: "unknown", message: "Demo state could not be read." };
    }
  });
