/**
 * TEMPORARY DEMO ONLY — pure labelling for the Guard "Undo fixes" demo loop.
 *
 * The admin Guard Center can deliberately reintroduce real flaws
 * (guard_demo_undo_fixes) so the live demo can find them, then restore the
 * secure state (guard_demo_apply_fixes). This module only decides how that
 * state is described; the database functions do the work, server-side,
 * admin-only. Remove with the demo feature before production.
 */

export type GuardDemoState = "secure" | "demo-vulnerable" | "unknown";

export const DEMO_UNDO_EVENT_SUMMARY = "Demo undo: flaws reintroduced (temporary demo)";
export const DEMO_APPLY_EVENT_SUMMARY = "Demo fixes applied: secure state restored";

/** Derive demo state from the latest guard_events summary, if any. */
export function demoStateFromEventSummary(summary: string | null | undefined): GuardDemoState {
  if (!summary) return "unknown";
  if (summary === DEMO_UNDO_EVENT_SUMMARY) return "demo-vulnerable";
  if (summary === DEMO_APPLY_EVENT_SUMMARY) return "secure";
  return "unknown";
}

/**
 * Findings from a real scan also prove the demo-vulnerable state: the
 * demo flaws map to these probe ids. Used as a fallback signal when the
 * event history is unavailable.
 */
export const DEMO_FLAW_TEST_IDS = [
  "cross-customer-order-read",
  "cross-customer-custom-order-read",
  "price-tampering",
  "negative-quantity",
  "self-promotion-admin",
  "customer-product-price-edit",
  "anon-order-read",
] as const;

export function demoStateLabel(state: GuardDemoState): string {
  switch (state) {
    case "demo-vulnerable":
      return "Demo flaws are LIVE on the real shop — restore fixes before leaving this page.";
    case "secure":
      return "Secure state: demo fixes are applied.";
    default:
      return "Demo state unknown — run a scan or apply fixes to be sure.";
  }
}
