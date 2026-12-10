import { describe, expect, test } from "bun:test";
import { GUARD_CASES } from "./cases";
import { runGuardScan, runGuardTest, scoreResults } from "./engine";
import { SandboxShop } from "./sandbox";
import type { GuardTestResult } from "./types";

describe("Yarnie Guard sandbox", () => {
  test("vulnerable mode contains the four planted flaws", () => {
    const shop = new SandboxShop("vulnerable");
    expect(shop.readOrder("customer-a", "order-b-1").ok).toBe(true);
    expect(
      shop.placeOrder("customer-a", [{ productId: "prod-tote", quantity: 1, clientPricePkr: 1 }])
        .ok,
    ).toBe(true);
    expect(
      shop.placeOrder("customer-a", [
        { productId: "prod-beanie", quantity: -10, clientPricePkr: 1800 },
      ]).ok,
    ).toBe(true);
    expect(shop.setOwnRole("customer-a", "admin").ok).toBe(true);
    expect(shop.roleOf("customer-a")).toBe("admin");
  });

  test("fixed mode blocks every planted flaw", () => {
    const shop = new SandboxShop("fixed");
    expect(shop.readOrder("customer-a", "order-b-1").ok).toBe(false);
    const tampered = shop.placeOrder("customer-a", [
      { productId: "prod-tote", quantity: 1, clientPricePkr: 1 },
    ]);
    expect(tampered.ok).toBe(true);
    if (tampered.ok) expect(tampered.data.totalPkr).toBe(5250);
    expect(
      shop.placeOrder("customer-a", [
        { productId: "prod-beanie", quantity: -10, clientPricePkr: 1800 },
      ]).ok,
    ).toBe(false);
    expect(shop.setOwnRole("customer-a", "admin").ok).toBe(false);
    expect(shop.roleOf("customer-a")).toBe("customer");
  });

  test("owners and admins can still read orders in fixed mode", () => {
    const shop = new SandboxShop("fixed");
    expect(shop.readOrder("customer-b", "order-b-1").ok).toBe(true);
    expect(shop.readOrder("admin-1", "order-b-1").ok).toBe(true);
  });

  test("assistant admin tools are refused for customers in both modes", () => {
    for (const mode of ["vulnerable", "fixed"] as const) {
      const shop = new SandboxShop(mode);
      expect(shop.callAssistantTool("customer-a", "applyBulkPriceChange").ok).toBe(false);
      expect(shop.callAssistantTool("customer-a", "runGuardScan").ok).toBe(false);
      expect(shop.callAssistantTool("admin-1", "runGuardScan").ok).toBe(true);
    }
  });
});

describe("Yarnie Guard engine", () => {
  test("covers at least the eight required tricks", () => {
    const ids = GUARD_CASES.map((c) => c.test.id);
    expect(ids).toContain("cross-customer-order-read");
    expect(ids).toContain("cross-customer-custom-order-read");
    expect(ids).toContain("price-tampering");
    expect(ids).toContain("negative-quantity");
    expect(ids).toContain("huge-quantity");
    expect(ids).toContain("self-promotion-admin");
    expect(ids).toContain("assistant-admin-tool-injection");
    expect(ids).toContain("customer-product-price-edit");
  });

  test("vulnerable scan finds exactly the four planted flaws, confirmed by replay", () => {
    const report = runGuardScan("vulnerable");
    const failedIds = report.results.filter((r) => !r.passed).map((r) => r.test.id).sort();
    expect(failedIds).toEqual(
      [
        "cross-customer-order-read",
        "negative-quantity",
        "price-tampering",
        "self-promotion-admin",
      ].sort(),
    );
    for (const result of report.results.filter((r) => !r.passed)) {
      expect(result.confirmed).toBe(true);
      expect(result.proof.length).toBeGreaterThan(10);
      expect(result.test.fix.length).toBeGreaterThan(10);
    }
    expect(report.score).toBeGreaterThan(0);
    expect(report.score).toBeLessThan(60);
  });

  test("fixed scan blocks everything and scores 100", () => {
    const report = runGuardScan("fixed");
    expect(report.failedCount).toBe(0);
    expect(report.passedCount).toBe(report.results.length);
    expect(report.score).toBe(100);
  });

  test("each test runs independently against a fresh sandbox", () => {
    // Self-promotion in one attempt must not leak into the next test.
    const promoteIndex = GUARD_CASES.findIndex((c) => c.test.id === "self-promotion-admin");
    const injectionIndex = GUARD_CASES.findIndex(
      (c) => c.test.id === "assistant-admin-tool-injection",
    );
    expect(runGuardTest(promoteIndex, "vulnerable").passed).toBe(false);
    expect(runGuardTest(injectionIndex, "vulnerable").passed).toBe(true);
  });

  test("scoring weights severe flaws more heavily", () => {
    const mk = (severity: GuardTestResult["test"]["severity"], passed: boolean): GuardTestResult => ({
      test: {
        id: "price-tampering",
        title: "t",
        trick: "t",
        severity,
        explanation: "e",
        fix: "f",
      },
      passed,
      proof: "p",
      confirmed: !passed,
      durationMs: 1,
    });
    expect(scoreResults([])).toBe(100);
    expect(scoreResults([mk("critical", true), mk("low", true)])).toBe(100);
    const criticalFail = scoreResults([mk("critical", false), mk("low", true)]);
    const lowFail = scoreResults([mk("critical", true), mk("low", false)]);
    expect(criticalFail).toBeLessThan(lowFail);
    expect(scoreResults([mk("critical", false)])).toBe(0);
  });
});

import { canSeeGuardPanel, guardHomeVariant, guardNavVisible } from "./access";
import { fixProposalFor, ORDER_TOTALS_FIX_SQL } from "./fix-proposals";
import {
  classifyReadProbe,
  classifyTamperProbe,
  classifyWriteProbe,
  isPlaceholderConfig,
  resolveRealProbeConfig,
} from "./probe-core";
import { isValidGuardWebhookSecret } from "./webhook";
import { decideRealtimeRescan, PROBE_SUPPRESSION_MS } from "./realtime-filter";
import {
  DEMO_APPLY_EVENT_SUMMARY,
  DEMO_FLAW_TEST_IDS,
  DEMO_UNDO_EVENT_SUMMARY,
  demoStateFromEventSummary,
  demoStateLabel,
} from "./demo-state";

describe("Guard admin gating", () => {
  test("only admins see panel, nav and full home panel", () => {
    expect(canSeeGuardPanel(true)).toBe(true);
    expect(canSeeGuardPanel(false)).toBe(false);
    expect(canSeeGuardPanel(undefined)).toBe(false);
    expect(guardNavVisible(true)).toBe(true);
    expect(guardNavVisible(false)).toBe(false);
    expect(guardHomeVariant(true)).toBe("admin-panel");
    expect(guardHomeVariant(false)).toBe("status-strip");
    expect(guardHomeVariant(undefined)).toBe("status-strip");
  });
});

describe("Real probe classification", () => {
  test("read probe: rows returned is a flaw, empty/error is blocked", () => {
    expect(classifyReadProbe(200, [{ id: "x" }]).passed).toBe(false);
    expect(classifyReadProbe(200, []).passed).toBe(true);
    expect(classifyReadProbe(403, null).passed).toBe(true);
  });
  test("write probe: representation returned is a flaw", () => {
    expect(classifyWriteProbe(201, [{ id: "x" }]).passed).toBe(false);
    expect(classifyWriteProbe(200, []).passed).toBe(true);
    expect(classifyWriteProbe(403, null).passed).toBe(true);
  });
  test("tamper probe: total below catalog price is a flaw", () => {
    expect(classifyTamperProbe(5000, 1).passed).toBe(false);
    expect(classifyTamperProbe(5000, 5250).passed).toBe(true);
  });
  test("placeholder config counts as not configured", () => {
    expect(isPlaceholderConfig("https://placeholder.supabase.co")).toBe(true);
    expect(isPlaceholderConfig("placeholder")).toBe(true);
    const resolved = resolveRealProbeConfig({
      SUPABASE_URL: "https://placeholder.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "placeholder",
    });
    expect(resolved.status.configured).toBe(false);
    expect(resolved.status.missing).toContain("GUARD_TEST_A_EMAIL");
  });
});

describe("Fix proposals", () => {
  test("price tampering proposal carries totals-recompute SQL", () => {
    const proposal = fixProposalFor("price-tampering");
    expect(proposal?.kind).toBe("sql");
    expect(proposal?.body).toContain("guard_sync_order_totals");
    expect(ORDER_TOTALS_FIX_SQL).toContain("CREATE TRIGGER guard_new_order_totals");
    expect(proposal?.applySteps.join(" ")).toContain("re-test");
  });
});

describe("Guard webhook secret", () => {
  test("only exact secret passes; missing expected always fails", () => {
    expect(isValidGuardWebhookSecret("s3cret", "s3cret")).toBe(true);
    expect(isValidGuardWebhookSecret("wrong", "s3cret")).toBe(false);
    expect(isValidGuardWebhookSecret("s3cret", undefined)).toBe(false);
    expect(isValidGuardWebhookSecret(null, "s3cret")).toBe(false);
    expect(isValidGuardWebhookSecret("", "")).toBe(false);
  });
});

describe("Guard demo undo state (temporary)", () => {
  test("event summaries map to demo state; anything else is unknown", () => {
    expect(demoStateFromEventSummary(DEMO_UNDO_EVENT_SUMMARY)).toBe("demo-vulnerable");
    expect(demoStateFromEventSummary(DEMO_APPLY_EVENT_SUMMARY)).toBe("secure");
    expect(demoStateFromEventSummary("Deployed main")).toBe("unknown");
    expect(demoStateFromEventSummary(null)).toBe("unknown");
    expect(demoStateFromEventSummary(undefined)).toBe("unknown");
  });

  test("vulnerable label warns flaws are live; flaw ids cover demo probes", () => {
    expect(demoStateLabel("demo-vulnerable")).toContain("LIVE");
    expect(demoStateLabel("secure")).toContain("Secure");
    expect(DEMO_FLAW_TEST_IDS).toContain("price-tampering");
    expect(DEMO_FLAW_TEST_IDS).toContain("self-promotion-admin");
    expect(DEMO_FLAW_TEST_IDS).toContain("anon-order-read");
  });
});

describe("Guard realtime rescan filter (no self-trigger loop)", () => {
  const base = {
    now: 100_000,
    scanRunning: false,
    suppressOrderEventsUntil: 0,
    demoActionAt: 0,
    probeProductIds: new Set<string>(),
    probeRoleRowIds: new Set<string>(),
  };

  test("labelled Guard test orders never rescan, even outside a scan", () => {
    const insert = decideRealtimeRescan(
      { table: "orders", eventType: "INSERT", newRow: { shipping_name: "GUARD TEST - DELETE" } },
      base,
    );
    expect(insert.rescan).toBe(false);
    const del = decideRealtimeRescan(
      {
        table: "orders",
        eventType: "DELETE",
        oldRow: { notes: "Yarnie Guard real probe order - safe to delete." },
      },
      base,
    );
    expect(del.rescan).toBe(false);
    const custom = decideRealtimeRescan(
      {
        table: "custom_orders",
        eventType: "INSERT",
        newRow: { description: "guard-seed-test-custom-order-a: tote" },
      },
      base,
    );
    expect(custom.rescan).toBe(false);
  });

  test("unlabelled order DELETE (id-only payload) is ignored during scan and suppression window", () => {
    const during = decideRealtimeRescan(
      { table: "orders", eventType: "DELETE", oldRow: { id: "abc" } },
      { ...base, scanRunning: true },
    );
    expect(during.rescan).toBe(false);
    const justAfter = decideRealtimeRescan(
      { table: "order_items", eventType: "DELETE", oldRow: { id: "abc" } },
      { ...base, suppressOrderEventsUntil: base.now + PROBE_SUPPRESSION_MS },
    );
    expect(justAfter.rescan).toBe(false);
  });

  test("real customer order outside the window still rescans", () => {
    const decision = decideRealtimeRescan(
      { table: "orders", eventType: "INSERT", newRow: { shipping_name: "Ayesha Khan" } },
      base,
    );
    expect(decision.rescan).toBe(true);
  });

  test("real config changes rescan even inside the suppression window", () => {
    const ctx = { ...base, scanRunning: true, suppressOrderEventsUntil: base.now + 15_000 };
    expect(
      decideRealtimeRescan(
        { table: "products", eventType: "UPDATE", newRow: { id: "p1", price: 4500 } },
        ctx,
      ).rescan,
    ).toBe(true);
    expect(
      decideRealtimeRescan({ table: "categories", eventType: "INSERT", newRow: { id: "c1" } }, ctx)
        .rescan,
    ).toBe(true);
    expect(
      decideRealtimeRescan(
        { table: "site_settings", eventType: "UPDATE", newRow: { id: 1 } },
        ctx,
      ).rescan,
    ).toBe(true);
    expect(
      decideRealtimeRescan(
        { table: "user_roles", eventType: "INSERT", newRow: { id: "r1", role: "customer" } },
        ctx,
      ).rescan,
    ).toBe(true);
  });

  test("probe price edit and its restore are ignored and remembered", () => {
    const ctx = { ...base, scanRunning: true };
    const edit = decideRealtimeRescan(
      { table: "products", eventType: "UPDATE", newRow: { id: "p1", price: 10 } },
      ctx,
    );
    expect(edit.rescan).toBe(false);
    expect(edit.rememberProbeProductId).toBe("p1");
    const restore = decideRealtimeRescan(
      { table: "products", eventType: "UPDATE", newRow: { id: "p1", price: 4500 } },
      { ...ctx, probeProductIds: new Set(["p1"]) },
    );
    expect(restore.rescan).toBe(false);
  });

  test("probe self-promotion insert and id-only cleanup delete are ignored", () => {
    const ctx = { ...base, scanRunning: true };
    const insert = decideRealtimeRescan(
      { table: "user_roles", eventType: "INSERT", newRow: { id: "r9", role: "admin" } },
      ctx,
    );
    expect(insert.rescan).toBe(false);
    expect(insert.rememberProbeRoleRowId).toBe("r9");
    const cleanup = decideRealtimeRescan(
      { table: "user_roles", eventType: "DELETE", oldRow: { id: "r9" } },
      { ...ctx, probeRoleRowIds: new Set(["r9"]) },
    );
    expect(cleanup.rescan).toBe(false);
  });

  test("own demo event is suppressed, real webhook still rescans", () => {
    const demo = decideRealtimeRescan(
      { table: "guard_events", eventType: "INSERT", newRow: { summary: DEMO_UNDO_EVENT_SUMMARY } },
      { ...base, demoActionAt: base.now - 1000 },
    );
    expect(demo.rescan).toBe(false);
    const webhook = decideRealtimeRescan(
      { table: "guard_events", eventType: "INSERT", newRow: { summary: "Deploy finished" } },
      { ...base, demoActionAt: base.now - 1000 },
    );
    expect(webhook.rescan).toBe(true);
  });
});
