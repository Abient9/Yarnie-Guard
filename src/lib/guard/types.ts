/**
 * Yarnie Guard — shared types.
 *
 * Guard is the security half of the Yarnie assistant: Gemini thinks of
 * cheating tricks an attacker might try, and the engine safely tries them
 * against a shop target (sandbox today, the real API later) and reports
 * every weakness in simple words.
 */

export type GuardMode = "vulnerable" | "fixed";

/** How a scan was started. */
export type GuardTriggerSource = "manual" | "realtime" | "manual-demo" | "webhook";

export type GuardSeverity = "critical" | "high" | "medium" | "low";

export type GuardTestId =
  | "cross-customer-order-read"
  | "cross-customer-custom-order-read"
  | "price-tampering"
  | "negative-quantity"
  | "huge-quantity"
  | "self-promotion-admin"
  | "assistant-admin-tool-injection"
  | "customer-product-price-edit"
  | "anon-order-read";

export interface GuardTestCase {
  id: GuardTestId;
  /** Short name shown in the live feed, e.g. "Reading another customer's order". */
  title: string;
  /** The cheating trick, in simple words. */
  trick: string;
  severity: GuardSeverity;
  /** Why it matters if the trick works. */
  explanation: string;
  /** How to fix it. */
  fix: string;
}

export interface GuardTestResult {
  test: GuardTestCase;
  /** true = the shop blocked the trick. false = flaw found. */
  passed: boolean;
  /** What actually happened when the trick was tried. */
  proof: string;
  /** Findings are replayed once; true when the replay confirmed the flaw. */
  confirmed: boolean;
  durationMs: number;
}

export interface GuardScanReport {
  mode: GuardMode;
  target: "sandbox" | "live";
  triggerSource?: GuardTriggerSource;
  /** e.g. "product updated" for realtime-triggered scans. */
  changeSummary?: string;
  startedAt: string;
  finishedAt: string;
  results: GuardTestResult[];
  /** 0–100. 100 = every trick blocked. */
  score: number;
  passedCount: number;
  failedCount: number;
  summary: string;
}

/** A cheating trick Gemini (or the built-in list) wants Guard to try. */
export interface GuardHypothesis {
  title: string;
  trick: string;
  severity: GuardSeverity;
  /** Which built-in test this maps to, when it maps to one. */
  mapsTo?: GuardTestId;
}

export const SEVERITY_WEIGHT: Record<GuardSeverity, number> = {
  critical: 30,
  high: 20,
  medium: 12,
  low: 6,
};

export const SEVERITY_LABEL: Record<GuardSeverity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};
