import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Server entry point for a real Guard scan. Admin-only: the caller's role
 * is verified server-side from user_roles, never from anything the client
 * claims. The public demo on /guard runs the same engine against sandbox
 * data in the browser and never touches this function.
 *
 * v1 scans the sandbox shop. When Smith's own Supabase backend is set up,
 * the engine target swaps to the real API with test accounts; this
 * function's auth and response shape stay the same.
 */

const GuardScanInputSchema = z.object({
  mode: z.enum(["vulnerable", "fixed"]).default("fixed"),
});

export const runAdminGuardScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GuardScanInputSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { data: adminRole } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();

    if (!adminRole) {
      throw new Error("Forbidden: Guard scans are admin-only.");
    }

    const [{ runGuardScan }, { generateGuardHypotheses, explainGuardFindings }] =
      await Promise.all([import("./engine"), import("./guard.server")]);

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
