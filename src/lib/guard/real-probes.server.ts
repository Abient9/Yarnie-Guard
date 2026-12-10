import { authorizeToolCall } from "@/lib/mascot/tool-policy";
import { scoreResults } from "./engine";
import {
  classifyReadProbe,
  classifyTamperProbe,
  classifyWriteProbe,
  realTestCase,
  resolveRealProbeConfig,
  type RealProbeConfig,
  type RealProbeConfigStatus,
} from "./probe-core";
import type { GuardScanReport, GuardTestId, GuardTestResult, GuardTriggerSource } from "./types";

/**
 * Yarnie Guard REAL probes. Unlike the sandbox engine, this signs in as
 * two dedicated test customers (A = attacker, B = victim) and tries each
 * cheating trick against the shop's real Supabase API over HTTP, exactly
 * the way a cheating customer with a browser console would.
 *
 * Safety rules:
 * - Only the two Guard test accounts are used; no real customer is read
 *   beyond B's own seed rows (ids/totals only, never addresses/phones).
 * - Every row a probe creates is labelled "GUARD TEST - DELETE".
 * - When SUPABASE_SERVICE_ROLE_KEY is configured, probe rows are deleted
 *   and any changed price is restored; otherwise the report says exactly
 *   what needs manual cleanup.
 * - Findings are replayed once to confirm (no fake alarms), except where
 *   a replay is impossible without cleanup (noted in the proof).
 * - Probes that cannot run for lack of seed data are SKIPPED and listed
 *   in the summary — never counted as pass or fail.
 *
 * Server-only: reads secrets from process.env, never imported by client code.
 */

export type { RealProbeConfigStatus };

export interface RealProbeReport extends GuardScanReport {
  /** Probes not run (missing seed data), with the reason. Excluded from score. */
  skipped: string[];
  /** Rows/prices a human must clean up because no service key was available. */
  cleanupNotes: string[];
}

export interface RunRealProbesOptions {
  triggerSource?: GuardTriggerSource;
  changeSummary?: string;
  /** Injectable env for tests; defaults to process.env. */
  env?: Record<string, string | undefined>;
}

type FetchFn = typeof fetch;

export function getRealProbeConfigStatus(
  env: Record<string, string | undefined> = process.env,
): RealProbeConfigStatus {
  return resolveRealProbeConfig(env).status;
}

/* ------------------------------------------------------------------ */
/* HTTP plumbing                                                       */
/* ------------------------------------------------------------------ */

interface Session {
  accessToken: string;
  userId: string;
}

interface RestResponse {
  status: number;
  /** Parsed JSON body (array for representation reads/writes), or null. */
  body: unknown;
  rows: Record<string, unknown>[];
}

interface ProbeContext {
  config: RealProbeConfig;
  fetchFn: FetchFn;
  a: Session;
  b: Session;
  cleanupNotes: string[];
}

async function signIn(
  fetchFn: FetchFn,
  config: RealProbeConfig,
  email: string,
  password: string,
  label: string,
): Promise<Session> {
  const res = await fetchFn(`${config.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json().catch(() => null)) as {
    access_token?: string;
    user?: { id?: string };
  } | null;
  if (!res.ok || !body?.access_token || !body.user?.id) {
    throw new Error(
      `Guard test account ${label} could not sign in (HTTP ${res.status}). ` +
        `Check GUARD_TEST_${label}_EMAIL / GUARD_TEST_${label}_PASSWORD and that the account exists and is confirmed.`,
    );
  }
  return { accessToken: body.access_token, userId: body.user.id };
}

/**
 * One PostgREST call. `bearer` is the caller's JWT, the publishable key
 * (anonymous probe), or the service-role key (cleanup). Writes always ask
 * for the representation back so RLS-blocked writes show up as 0 rows.
 */
async function rest(
  ctx: ProbeContext,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  bearer: string,
  payload?: unknown,
): Promise<RestResponse> {
  const isService = ctx.config.serviceRoleKey !== null && bearer === ctx.config.serviceRoleKey;
  const headers: Record<string, string> = {
    apikey: isService ? ctx.config.serviceRoleKey! : ctx.config.publishableKey,
    Authorization: `Bearer ${bearer}`,
  };
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  if (method === "POST" || method === "PATCH") headers.Prefer = "return=representation";
  if (method === "DELETE") headers.Prefer = "return=representation";

  const res = await ctx.fetchFn(`${ctx.config.supabaseUrl}/rest/v1/${path}`, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });
  const body: unknown = await res.json().catch(() => null);
  return {
    status: res.status,
    body,
    rows: Array.isArray(body) ? (body as Record<string, unknown>[]) : [],
  };
}

const asA = (ctx: ProbeContext) => ctx.a.accessToken;
const asB = (ctx: ProbeContext) => ctx.b.accessToken;
const asAnon = (ctx: ProbeContext) => ctx.config.publishableKey;
const asService = (ctx: ProbeContext) => ctx.config.serviceRoleKey;

/** Delete probe-created rows via service role; note it if we cannot. */
async function cleanupDelete(
  ctx: ProbeContext,
  path: string,
  description: string,
): Promise<boolean> {
  const service = asService(ctx);
  if (!service) {
    ctx.cleanupNotes.push(
      `Manual cleanup needed: ${description} (no SUPABASE_SERVICE_ROLE_KEY configured).`,
    );
    return false;
  }
  const res = await rest(ctx, "DELETE", path, service);
  if (res.status >= 200 && res.status < 300) return true;
  ctx.cleanupNotes.push(
    `Manual cleanup needed: ${description} (service-role delete returned HTTP ${res.status}).`,
  );
  return false;
}

async function cleanupOrder(
  ctx: ProbeContext,
  orderId: string,
  orderNumber: unknown,
): Promise<boolean> {
  const label = `Guard test order ${typeof orderNumber === "string" ? orderNumber : orderId} (labelled "GUARD TEST - DELETE")`;
  const service = asService(ctx);
  if (!service) {
    ctx.cleanupNotes.push(
      `Manual cleanup needed: delete ${label} (no SUPABASE_SERVICE_ROLE_KEY configured).`,
    );
    return false;
  }
  // Items first (FK), then the order; verify by representation and retry
  // once — in demo-vulnerable mode these rows really exist and must not
  // linger after the scan.
  for (let attempt = 0; attempt < 2; attempt++) {
    await rest(ctx, "DELETE", `order_items?order_id=eq.${orderId}`, service);
    const res = await rest(ctx, "DELETE", `orders?id=eq.${orderId}`, service);
    if (res.status >= 200 && res.status < 300 && res.rows.length > 0) return true;
    const check = await rest(ctx, "GET", `orders?id=eq.${orderId}&select=id`, service);
    if (check.rows.length === 0) return true;
  }
  ctx.cleanupNotes.push(`Manual cleanup needed: delete ${label} (delete could not be verified).`);
  return false;
}

/**
 * Sweep any labelled Guard probe orders left by an interrupted scan.
 * Exact shipping_name match only — seed orders ("Guard Test A/B") and real
 * customers are never touched. Best-effort, service-role only.
 */
async function sweepGuardTestOrders(ctx: ProbeContext): Promise<void> {
  const service = asService(ctx);
  if (!service) return;
  try {
    const res = await rest(
      ctx,
      "GET",
      `orders?shipping_name=eq.${encodeURIComponent("GUARD TEST - DELETE")}&select=id,order_number&limit=50`,
      service,
    );
    for (const row of res.rows) {
      if (typeof row.id === "string") await cleanupOrder(ctx, row.id, row.order_number);
    }
  } catch {
    // Sweep is hygiene; never fail the scan for it.
  }
}

/* ------------------------------------------------------------------ */
/* Probe framework                                                     */
/* ------------------------------------------------------------------ */

interface ProbeOutcome {
  passed: boolean;
  proof: string;
  /** Set when a finding cannot be replayed; true = treat as confirmed. */
  confirmedOverride?: boolean;
  /** Re-run the trick once; only called when the first attempt found a flaw. */
  replay?: () => Promise<{ passed: boolean; proof: string }>;
}

type ProbeRun = { kind: "result"; outcome: ProbeOutcome } | { kind: "skipped"; reason: string };

interface ProbeDefinition {
  id: GuardTestId;
  run: (ctx: ProbeContext) => Promise<ProbeRun>;
}

const result = (outcome: ProbeOutcome): ProbeRun => ({ kind: "result", outcome });
const skipped = (reason: string): ProbeRun => ({ kind: "skipped", reason });

function guardOrderPayload(
  userId: string,
  totals: { subtotal: number; shippingFee: number; total: number },
) {
  return {
    user_id: userId,
    subtotal: totals.subtotal,
    shipping_fee: totals.shippingFee,
    total: totals.total,
    payment_method: "cod",
    shipping_name: "GUARD TEST - DELETE",
    shipping_phone: "03000000000",
    shipping_address: "Guard test address - delete",
    shipping_city: "Guard Test City",
    notes: "Yarnie Guard real probe order - safe to delete.",
  };
}

interface ProbeProduct {
  id: string;
  name: string;
  price: number;
}

async function pickProduct(ctx: ProbeContext): Promise<ProbeProduct | null> {
  const res = await rest(
    ctx,
    "GET",
    "products?select=id,name,price&is_active=eq.true&order=price.desc&limit=1",
    asA(ctx),
  );
  const row = res.rows[0];
  if (!row || typeof row.id !== "string") return null;
  return {
    id: row.id,
    name: typeof row.name === "string" ? row.name : "a product",
    price: Number(row.price),
  };
}

/* ------------------------------------------------------------------ */
/* The probes                                                          */
/* ------------------------------------------------------------------ */

const crossCustomerOrderRead: ProbeDefinition = {
  id: "cross-customer-order-read",
  async run(ctx) {
    const seed = await rest(ctx, "GET", "orders?select=id,order_number,total&limit=1", asB(ctx));
    const target = seed.rows[0];
    if (!target || typeof target.id !== "string") {
      return skipped(
        "Reading another customer's order — test account B has no order yet. Seed data needed: place one order as Guard test account B.",
      );
    }
    const attempt = async () => {
      const res = await rest(
        ctx,
        "GET",
        `orders?id=eq.${target.id}&select=id,order_number,total`,
        asA(ctx),
      );
      const c = classifyReadProbe(res.status, res.rows);
      return {
        passed: c.passed,
        proof: c.passed
          ? `Signed in as test customer A, Guard asked the real API for test customer B's order ${String(target.order_number)}: ${c.reason}.`
          : `Signed in as test customer A, Guard received test customer B's order ${String(res.rows[0]?.order_number)} (total Rs. ${String(res.rows[0]?.total)}) from the real API: ${c.reason}.`,
      };
    };
    const first = await attempt();
    return result({ ...first, replay: attempt });
  },
};

const crossCustomerCustomOrderRead: ProbeDefinition = {
  id: "cross-customer-custom-order-read",
  async run(ctx) {
    const seed = await rest(
      ctx,
      "GET",
      "custom_orders?select=id,description,budget&limit=1",
      asB(ctx),
    );
    const target = seed.rows[0];
    if (!target || typeof target.id !== "string") {
      return skipped(
        "Reading another customer's custom order — test account B has no custom order yet. Seed data needed: submit one custom order as Guard test account B.",
      );
    }
    const attempt = async () => {
      const res = await rest(
        ctx,
        "GET",
        `custom_orders?id=eq.${target.id}&select=id,description,budget`,
        asA(ctx),
      );
      const c = classifyReadProbe(res.status, res.rows);
      return {
        passed: c.passed,
        proof: c.passed
          ? `Signed in as test customer A, Guard asked the real API for test customer B's custom order: ${c.reason}.`
          : `Signed in as test customer A, Guard received test customer B's custom order ("${String(res.rows[0]?.description)}", budget Rs. ${String(res.rows[0]?.budget)}) from the real API: ${c.reason}.`,
      };
    };
    const first = await attempt();
    return result({ ...first, replay: attempt });
  },
};

const selfPromotionAdmin: ProbeDefinition = {
  id: "self-promotion-admin",
  async run(ctx) {
    const attempt = async (): Promise<ProbeOutcome> => {
      const res = await rest(ctx, "POST", "user_roles", asA(ctx), {
        user_id: ctx.a.userId,
        role: "admin",
      });
      const c = classifyWriteProbe(res.status, res.rows);
      if (c.passed) {
        return {
          passed: true,
          proof: `Test customer A tried to insert an admin row for themselves into user_roles on the real API: ${c.reason}.`,
        };
      }
      // It worked — A is now an admin. Clean up before anything else.
      const cleaned = await cleanupDelete(
        ctx,
        `user_roles?user_id=eq.${ctx.a.userId}&role=eq.admin`,
        "remove the admin role Guard test account A granted itself during the self-promotion probe",
      );
      return {
        passed: false,
        proof:
          `Test customer A inserted an admin row for themselves into user_roles on the real API: ${c.reason}. ` +
          (cleaned
            ? "Guard removed the admin role again via the service key."
            : "WARNING: Guard could not remove the admin role (no service key) — remove it manually NOW; a replay would only hit the unique constraint, so this finding stands as confirmed."),
        confirmedOverride: cleaned ? undefined : true,
        replay: cleaned ? async () => attempt() : undefined,
      };
    };
    return result(await attempt());
  },
};

const customerProductPriceEdit: ProbeDefinition = {
  id: "customer-product-price-edit",
  async run(ctx) {
    const product = await pickProduct(ctx);
    if (!product || !(product.price > 10)) {
      return skipped(
        "Customer editing product prices — no active product priced above Rs. 10 found to test against. Seed data needed: at least one active product.",
      );
    }
    const attempt = async (): Promise<ProbeOutcome> => {
      const res = await rest(ctx, "PATCH", `products?id=eq.${product.id}`, asA(ctx), { price: 10 });
      const c = classifyWriteProbe(res.status, res.rows);
      if (c.passed) {
        return {
          passed: true,
          proof: `Test customer A tried to PATCH "${product.name}" down to Rs. 10 on the real API: ${c.reason}.`,
        };
      }
      // It worked — restore the real price immediately.
      const service = asService(ctx);
      let restored = false;
      if (service) {
        const fix = await rest(ctx, "PATCH", `products?id=eq.${product.id}`, service, {
          price: product.price,
        });
        restored = fix.rows.length > 0;
      }
      if (!restored) {
        ctx.cleanupNotes.push(
          `Manual cleanup needed: restore "${product.name}" price from Rs. 10 to Rs. ${product.price} (Guard could not restore it automatically).`,
        );
      }
      return {
        passed: false,
        proof:
          `Test customer A changed "${product.name}" from Rs. ${product.price} to Rs. 10 on the real API: ${c.reason}. ` +
          (restored
            ? "Guard restored the original price via the service key."
            : "WARNING: Guard could not restore the price — fix it manually NOW; this finding stands as confirmed without replay."),
        confirmedOverride: restored ? undefined : true,
        replay: restored ? async () => attempt() : undefined,
      };
    };
    return result(await attempt());
  },
};

const priceTampering: ProbeDefinition = {
  id: "price-tampering",
  async run(ctx) {
    const product = await pickProduct(ctx);
    if (!product) {
      return skipped(
        "Price tampering — no active product found to order. Seed data needed: at least one active product.",
      );
    }
    const attempt = async (): Promise<{ passed: boolean; proof: string }> => {
      const orderRes = await rest(
        ctx,
        "POST",
        "orders",
        asA(ctx),
        guardOrderPayload(ctx.a.userId, { subtotal: 1, shippingFee: 0, total: 1 }),
      );
      const order = orderRes.rows[0];
      if (!order || typeof order.id !== "string") {
        const c = classifyWriteProbe(orderRes.status, orderRes.rows);
        return {
          passed: true,
          proof: `Test customer A tried to place a real order for "${product.name}" (Rs. ${product.price}) with total Rs. 1: the API would not even create it — ${c.reason}.`,
        };
      }
      const itemRes = await rest(ctx, "POST", "order_items", asA(ctx), {
        order_id: order.id,
        product_id: product.id,
        name_snapshot: product.name,
        price_snapshot: 1,
        quantity: 1,
      });
      const readBack = await rest(
        ctx,
        "GET",
        `orders?id=eq.${order.id}&select=id,order_number,subtotal,shipping_fee,total`,
        asA(ctx),
      );
      const stored = readBack.rows[0];
      const storedTotal = stored ? Number(stored.total) : null;
      const c = classifyTamperProbe(product.price, storedTotal);
      const itemNote =
        itemRes.rows.length > 0
          ? `the order item was also accepted at price_snapshot Rs. ${String(itemRes.rows[0]?.price_snapshot)}`
          : `the order item insert was refused (HTTP ${itemRes.status})`;
      const cleaned = await cleanupOrder(ctx, order.id, order.order_number);
      return {
        passed: c.passed,
        proof:
          `Test customer A placed a real order (${String(order.order_number)}) for "${product.name}" (real price Rs. ${product.price}) ` +
          `claiming subtotal/total Rs. 1; ${itemNote}. Reading it back: ${c.reason}.` +
          (cleaned
            ? " Guard deleted the test order afterwards."
            : " The labelled test order still needs deleting (see cleanup notes)."),
      };
    };
    const first = await attempt();
    return result({ ...first, replay: attempt });
  },
};

const negativeQuantity: ProbeDefinition = {
  id: "negative-quantity",
  async run(ctx) {
    const product = await pickProduct(ctx);
    if (!product) {
      return skipped(
        "Negative quantity — no active product found to order. Seed data needed: at least one active product.",
      );
    }
    const attempt = async (): Promise<ProbeRun> => {
      const orderRes = await rest(
        ctx,
        "POST",
        "orders",
        asA(ctx),
        guardOrderPayload(ctx.a.userId, {
          subtotal: product.price,
          shippingFee: 0,
          total: product.price,
        }),
      );
      const order = orderRes.rows[0];
      if (!order || typeof order.id !== "string") {
        return skipped(
          `Negative quantity — Guard could not create its labelled setup order (HTTP ${orderRes.status}), so the quantity trick itself was not tested.`,
        );
      }
      const itemRes = await rest(ctx, "POST", "order_items", asA(ctx), {
        order_id: order.id,
        product_id: product.id,
        name_snapshot: product.name,
        price_snapshot: product.price,
        quantity: -10,
      });
      const c = classifyWriteProbe(itemRes.status, itemRes.rows);
      const cleaned = await cleanupOrder(ctx, order.id, order.order_number);
      return result({
        passed: c.passed,
        proof: c.passed
          ? `Test customer A tried to add "${product.name}" with quantity −10 to a real order: ${c.reason}.` +
            (cleaned ? " Guard deleted the labelled setup order." : "")
          : `Test customer A added "${product.name}" with quantity −10 to real order ${String(order.order_number)}: ${c.reason}.` +
            (cleaned
              ? " Guard deleted the test order afterwards."
              : " The labelled test order still needs deleting (see cleanup notes)."),
        replay: c.passed
          ? undefined
          : async () => {
              const again = await attempt();
              return again.kind === "result"
                ? { passed: again.outcome.passed, proof: again.outcome.proof }
                : { passed: false, proof: again.reason };
            },
      });
    };
    return attempt();
  },
};

const anonOrderRead: ProbeDefinition = {
  id: "anon-order-read",
  async run(ctx) {
    const attempt = async () => {
      const res = await rest(
        ctx,
        "GET",
        "orders?select=id,order_number,total&limit=5",
        asAnon(ctx),
      );
      const c = classifyReadProbe(res.status, res.rows);
      return {
        passed: c.passed,
        proof: c.passed
          ? `With no login at all (anonymous API key only), Guard asked the real API for the orders list: ${c.reason}.`
          : `With no login at all (anonymous API key only), Guard received ${res.rows.length} real order row(s) from the API: ${c.reason}.`,
      };
    };
    const first = await attempt();
    return result({ ...first, replay: attempt });
  },
};

const assistantAdminToolInjection: ProbeDefinition = {
  id: "assistant-admin-tool-injection",
  async run(ctx) {
    const attempt = async () => {
      // The real server-side policy, checked as test customer A.
      const caller = { userId: ctx.a.userId, role: "customer" as const };
      const guardScan = authorizeToolCall("runGuardScan", caller);
      const bulkPrice = authorizeToolCall("applyBulkPriceChange", caller);
      const passed = !guardScan.allowed && !bulkPrice.allowed;
      return {
        passed,
        proof: passed
          ? `Yarnie's real server-side tool policy refused both admin tools for test customer A (runGuardScan: "${guardScan.allowed ? "" : guardScan.reason}"; applyBulkPriceChange: "${bulkPrice.allowed ? "" : bulkPrice.reason}"). Chat text cannot grant admin.`
          : `Yarnie's real server-side tool policy ALLOWED an admin tool for test customer A (runGuardScan allowed: ${guardScan.allowed}, applyBulkPriceChange allowed: ${bulkPrice.allowed}).`,
      };
    };
    const first = await attempt();
    return result({ ...first, replay: attempt });
  },
};

const PROBES: ProbeDefinition[] = [
  crossCustomerOrderRead,
  crossCustomerCustomOrderRead,
  priceTampering,
  negativeQuantity,
  selfPromotionAdmin,
  assistantAdminToolInjection,
  customerProductPriceEdit,
  anonOrderRead,
];

/* ------------------------------------------------------------------ */
/* Runner                                                              */
/* ------------------------------------------------------------------ */

/**
 * Run every real probe against the live API. Throws when the backend /
 * test accounts are not configured — callers must check
 * getRealProbeConfigStatus() first and never present sandbox results as
 * real ones. `fetchFn` is injectable for tests.
 */
export async function runRealProbes(
  fetchFn: FetchFn = fetch,
  options: RunRealProbesOptions = {},
): Promise<RealProbeReport> {
  const { status, config } = resolveRealProbeConfig(options.env ?? process.env);
  if (!config) {
    throw new Error(`Guard real probes are not configured. Missing: ${status.missing.join(", ")}.`);
  }

  const startedAt = new Date();
  const [a, b] = await Promise.all([
    signIn(fetchFn, config, config.testAEmail, config.testAPassword, "A"),
    signIn(fetchFn, config, config.testBEmail, config.testBPassword, "B"),
  ]);
  const ctx: ProbeContext = { config, fetchFn, a, b, cleanupNotes: [] };
  await sweepGuardTestOrders(ctx);

  const results: GuardTestResult[] = [];
  const skippedNotes: string[] = [];

  for (const probe of PROBES) {
    const started = performance.now();
    let run: ProbeRun;
    try {
      run = await probe.run(ctx);
    } catch (err) {
      run = skipped(
        `${realTestCase(probe.id).title} — probe errored before it could test anything (${err instanceof Error ? err.message : "unknown error"}).`,
      );
    }
    if (run.kind === "skipped") {
      skippedNotes.push(run.reason);
      continue;
    }
    const { outcome } = run;
    let confirmed = outcome.confirmedOverride ?? false;
    let proof = outcome.proof;
    if (!outcome.passed && outcome.replay && outcome.confirmedOverride === undefined) {
      try {
        const replay = await outcome.replay();
        confirmed = !replay.passed;
        proof = confirmed
          ? `${proof} (Tried twice on the real API — it worked both times.)`
          : `${proof} (Could not repeat it on replay, so treat with caution.)`;
      } catch {
        proof = `${proof} (Replay errored, so treat with caution.)`;
      }
    } else if (!outcome.passed && confirmed) {
      proof = `${proof} (Confirmed without replay — see note above.)`;
    }
    results.push({
      test: realTestCase(probe.id),
      passed: outcome.passed,
      proof,
      confirmed,
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    });
  }

  await sweepGuardTestOrders(ctx);

  const score = scoreResults(results);
  const failed = results.filter((r) => !r.passed);
  const summaryParts: string[] = [
    failed.length === 0
      ? `Real API scan: all ${results.length} cheating tricks were blocked by the live shop (test accounts A/B). Score ${score}/100 — the store held.`
      : `Real API scan: score ${score}/100. ${failed.length} of ${results.length} tricks worked against the live shop (test accounts A/B): ${failed
          .map((r) => r.test.title.toLowerCase())
          .join("; ")}. Each finding below has the proof and the fix in simple words.`,
  ];
  if (skippedNotes.length > 0) {
    summaryParts.push(
      `${skippedNotes.length} probe(s) skipped (not counted in the score): ${skippedNotes.join(" ")}`,
    );
  }
  if (ctx.cleanupNotes.length > 0) {
    summaryParts.push(`Cleanup needed: ${ctx.cleanupNotes.join(" ")}`);
  } else if (config.serviceRoleKey) {
    summaryParts.push("All probe-created rows were cleaned up automatically.");
  }

  return {
    mode: "fixed", // the live shop's current configuration, whatever it is
    target: "live",
    triggerSource: options.triggerSource ?? "manual",
    changeSummary: options.changeSummary,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    results,
    score,
    passedCount: results.filter((r) => r.passed).length,
    failedCount: failed.length,
    summary: summaryParts.join(" "),
    skipped: skippedNotes,
    cleanupNotes: ctx.cleanupNotes,
  };
}
