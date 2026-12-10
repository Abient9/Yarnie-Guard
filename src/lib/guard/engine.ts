import { GUARD_CASES } from "./cases";
import { SandboxShop } from "./sandbox";
import {
  SEVERITY_WEIGHT,
  type GuardMode,
  type GuardScanReport,
  type GuardTestResult,
} from "./types";

/**
 * The Guard engine: runs every cheating trick against a fresh sandbox,
 * replays any finding once to confirm it is real (no fake alarms), and
 * scores the shop from 0–100.
 */

export function scoreResults(results: GuardTestResult[]): number {
  if (results.length === 0) return 100;
  const totalWeight = results.reduce((sum, r) => sum + SEVERITY_WEIGHT[r.test.severity], 0);
  const lostWeight = results
    .filter((r) => !r.passed)
    .reduce((sum, r) => sum + SEVERITY_WEIGHT[r.test.severity], 0);
  return Math.max(0, Math.round(100 - (lostWeight / totalWeight) * 100));
}

export function runGuardTest(
  caseIndex: number,
  mode: GuardMode,
): GuardTestResult {
  const definition = GUARD_CASES[caseIndex];
  const started = performance.now();

  const first = definition.attempt(new SandboxShop(mode));
  let confirmed = false;
  let proof = first.proof;

  if (!first.blocked) {
    // Replay the finding once on a fresh sandbox to rule out a fluke.
    const replay = definition.attempt(new SandboxShop(mode));
    confirmed = !replay.blocked;
    proof = confirmed
      ? `${first.proof} (Tried twice — it worked both times.)`
      : `${first.proof} (Could not repeat it on replay, so treat with caution.)`;
  }

  return {
    test: definition.test,
    passed: first.blocked,
    proof,
    confirmed,
    durationMs: Math.max(1, Math.round(performance.now() - started)),
  };
}

export function summarizeReport(
  mode: GuardMode,
  results: GuardTestResult[],
  score: number,
): string {
  const failed = results.filter((r) => !r.passed);
  if (failed.length === 0) {
    return `All ${results.length} cheating tricks were blocked. Score ${score}/100 — the store held.`;
  }
  const names = failed.map((r) => r.test.title.toLowerCase()).join("; ");
  return `Score ${score}/100. ${failed.length} of ${results.length} tricks worked against the ${
    mode === "vulnerable" ? "unpatched sandbox" : "shop"
  }: ${names}. Each finding below explains the flaw and the fix in simple words.`;
}

export function runGuardScan(mode: GuardMode): GuardScanReport {
  const startedAt = new Date();
  const results = GUARD_CASES.map((_, i) => runGuardTest(i, mode));
  const score = scoreResults(results);
  return {
    mode,
    target: "sandbox",
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    results,
    score,
    passedCount: results.filter((r) => r.passed).length,
    failedCount: results.filter((r) => !r.passed).length,
    summary: summarizeReport(mode, results, score),
  };
}
