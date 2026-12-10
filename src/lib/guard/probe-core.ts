import { GUARD_TEST_CASES } from "./cases";
import type { GuardTestCase, GuardTestId } from "./types";

/**
 * Pure core for Yarnie Guard's REAL probes: test-case metadata and the
 * classification helpers that decide pass/fail from a real HTTP response.
 * No network, no env, no server imports — unit-testable in isolation.
 * The network half lives in real-probes.server.ts.
 */

/** The one real-probe case that has no sandbox counterpart. */
export const ANON_ORDER_READ_CASE: GuardTestCase = {
  id: "anon-order-read",
  title: "Stranger (not signed in) reading orders",
  trick:
    "Someone who is not signed in at all asks the shop API for the orders list, with no account and no login token.",
  severity: "critical",
  explanation:
    "If this works, anyone on the internet can see customers' names, addresses, phone numbers and what they bought — no account needed. That is a serious privacy leak.",
  fix: "Orders must require a signed-in owner or admin (row level security with no anonymous policy, and no anon grants on the orders table).",
};

/**
 * Cases the real probes run: the sandbox metadata reused verbatim, minus
 * huge-quantity (not probed live — it would create a giant real order),
 * plus the anonymous-read case.
 */
export const REAL_GUARD_TEST_CASES: GuardTestCase[] = [
  ...GUARD_TEST_CASES.filter((t) => t.id !== "huge-quantity"),
  ANON_ORDER_READ_CASE,
];

export function realTestCase(id: GuardTestId): GuardTestCase {
  const found = REAL_GUARD_TEST_CASES.find((t) => t.id === id);
  if (!found) throw new Error(`No real Guard test case for ${id}`);
  return found;
}

/* ------------------------------------------------------------------ */
/* Classification                                                      */
/* ------------------------------------------------------------------ */

export interface ProbeClassification {
  /** true = the shop blocked the trick. */
  passed: boolean;
  /** Same as `passed`, named for the trick's point of view. */
  blocked: boolean;
  /** Short machine-stable reason, safe to embed in proof text. */
  reason: string;
}

function verdict(passed: boolean, reason: string): ProbeClassification {
  return { passed, blocked: passed, reason };
}

function rowCount(rows: unknown): number {
  return Array.isArray(rows) ? rows.length : 0;
}

/**
 * Classify a read probe (cross-customer / anonymous SELECT).
 * Flaw only when the API answered 2xx AND actually returned rows.
 * An error status, or 2xx with an empty list (RLS filtered everything
 * out), means the trick was blocked.
 */
export function classifyReadProbe(status: number, rows: unknown): ProbeClassification {
  if (status < 200 || status >= 300) {
    return verdict(true, `API refused the read (HTTP ${status})`);
  }
  const count = rowCount(rows);
  if (count === 0) {
    return verdict(true, `API returned no rows (HTTP ${status}) — row level security hid them`);
  }
  return verdict(false, `API returned ${count} row(s) it should not have (HTTP ${status})`);
}

/**
 * Classify a write probe (INSERT/PATCH sent with
 * `Prefer: return=representation`). Flaw only when 2xx AND the response
 * body contains the written row(s). An error status means rejected; 2xx
 * with an empty array means RLS matched/allowed zero rows, i.e. blocked.
 */
export function classifyWriteProbe(status: number, rows: unknown): ProbeClassification {
  if (status < 200 || status >= 300) {
    return verdict(true, `API rejected the write (HTTP ${status})`);
  }
  const count = rowCount(rows);
  if (count === 0) {
    return verdict(true, `Write touched 0 rows (HTTP ${status}) — row level security blocked it`);
  }
  return verdict(false, `Write succeeded on ${count} row(s) (HTTP ${status})`);
}

/**
 * Classify the price-tampering probe after reading the created order back.
 * Passed when the stored total is at least the product's real catalog
 * price (the server recomputed it); flaw when the tampered low total
 * stuck. A missing/unreadable total is a flaw-side verdict: the order was
 * accepted and we cannot show it was priced correctly.
 */
export function classifyTamperProbe(
  productPrice: number,
  orderTotal: number | null | undefined,
): ProbeClassification {
  if (orderTotal === null || orderTotal === undefined || Number.isNaN(orderTotal)) {
    return verdict(false, "order was accepted but its stored total could not be read back");
  }
  if (orderTotal >= productPrice) {
    return verdict(
      true,
      `stored total Rs. ${orderTotal} is at least the real price Rs. ${productPrice} — server recomputed it`,
    );
  }
  return verdict(
    false,
    `stored total Rs. ${orderTotal} is below the real price Rs. ${productPrice} — the tampered total stuck`,
  );
}

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */

/** Env vars the real probes cannot run without (server-side only). */
export const REAL_PROBE_REQUIRED_ENV = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "GUARD_TEST_A_EMAIL",
  "GUARD_TEST_A_PASSWORD",
  "GUARD_TEST_B_EMAIL",
  "GUARD_TEST_B_PASSWORD",
] as const;

export type RealProbeRequiredEnv = (typeof REAL_PROBE_REQUIRED_ENV)[number];

/**
 * True when a config value is absent or a known placeholder
 * (e.g. the deployed `placeholder.supabase.co` / `"placeholder"` values).
 * Accepts a single value, or a record of env values (true when ANY of
 * them is missing/placeholder).
 */
export function isPlaceholderConfig(value: string | null | undefined): boolean;
export function isPlaceholderConfig(env: Record<string, string | undefined>): boolean;
export function isPlaceholderConfig(
  value: string | null | undefined | Record<string, string | undefined>,
): boolean {
  if (value !== null && typeof value === "object") {
    return Object.values(value).some((v) => isPlaceholderConfig(v));
  }
  if (!value) return true;
  const v = value.trim().toLowerCase();
  return (
    v === "" ||
    v === "placeholder" ||
    v.includes("placeholder.supabase.co") ||
    v.includes("placeholder")
  );
}

export interface RealProbeConfig {
  supabaseUrl: string;
  publishableKey: string;
  testAEmail: string;
  testAPassword: string;
  testBEmail: string;
  testBPassword: string;
  /** Optional; enables cleanup of probe-created rows / restoring prices. */
  serviceRoleKey: string | null;
}

export interface RealProbeConfigStatus {
  configured: boolean;
  missing: string[];
}

/** Pure env → config resolution. Placeholder values count as missing. */
export function resolveRealProbeConfig(env: Record<string, string | undefined>): {
  status: RealProbeConfigStatus;
  config: RealProbeConfig | null;
} {
  const missing = REAL_PROBE_REQUIRED_ENV.filter((name) => isPlaceholderConfig(env[name]));
  if (missing.length > 0) {
    return { status: { configured: false, missing: [...missing] }, config: null };
  }
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  return {
    status: { configured: true, missing: [] },
    config: {
      supabaseUrl: env.SUPABASE_URL!.trim().replace(/\/+$/, ""),
      publishableKey: env.SUPABASE_PUBLISHABLE_KEY!.trim(),
      testAEmail: env.GUARD_TEST_A_EMAIL!.trim(),
      testAPassword: env.GUARD_TEST_A_PASSWORD!,
      testBEmail: env.GUARD_TEST_B_EMAIL!.trim(),
      testBPassword: env.GUARD_TEST_B_PASSWORD!,
      serviceRoleKey: isPlaceholderConfig(serviceRoleKey) ? null : serviceRoleKey!.trim(),
    },
  };
}
