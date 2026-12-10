import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Undo2,
  Wrench,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { demoStateLabel, type GuardDemoState } from "@/lib/guard/demo-state";
import { decideRealtimeRescan, PROBE_SUPPRESSION_MS } from "@/lib/guard/realtime-filter";
import { fixProposalFor, type GuardFixProposal } from "@/lib/guard/fix-proposals";
import {
  demoApplyFixes,
  demoUndoFixes,
  getGuardDemoState,
  proposeGuardFix,
  runRealGuardScan,
} from "@/lib/guard/guard.functions";
import {
  SEVERITY_LABEL,
  type GuardHypothesis,
  type GuardScanReport,
  type GuardTestId,
  type GuardTestResult,
  type GuardTriggerSource,
} from "@/lib/guard/types";
import { ScoreRing } from "./score-ring";

/**
 * The real Guard scan — the primary panel of the admin Guard Center.
 *
 * Unlike the sandbox training demo, this attacks the shop's own live
 * Supabase backend with dedicated test accounts (server-side, admin-only).
 * It runs once on load. After that, re-runs are MANUAL only: Supabase
 * Realtime changes (or a deploy webhook in guard_events) only add to the
 * change feed and light a "changes detected" badge — the scan re-runs
 * only when the admin clicks "Run scan again" (or the demo Undo/Apply
 * buttons). Guard's own probe footprints are filtered out of the feed.
 *
 * When the backend is not configured yet it says so plainly and lists the
 * missing environment variables — no fake score, no fake results.
 *
 * Fix flow: Guard proposes the exact SQL/code fix, the admin reviews and
 * applies it themselves, then Guard re-tests. Guard never applies fixes
 * itself.
 */

const WATCHED_TABLES = [
  "products",
  "categories",
  "site_settings",
  "user_roles",
  "orders",
  "custom_orders",
  "guard_events",
] as const;

const SEVERITY_CHIP: Record<string, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-[oklch(0.68_0.15_45)] text-white",
  medium: "bg-[oklch(0.78_0.12_80)] text-[oklch(0.35_0.06_60)]",
  low: "bg-secondary text-secondary-foreground",
};

interface FeedEntry {
  id: number;
  text: string;
  at: string;
}

interface ProposalState {
  loading: boolean;
  proposal: GuardFixProposal | null;
  source: string | null;
  error: string | null;
  copied: boolean;
}

function explanationFor(explanations: unknown, testId: GuardTestId): string | null {
  if (explanations && typeof explanations === "object" && !Array.isArray(explanations)) {
    const value = (explanations as Record<string, unknown>)[testId];
    if (typeof value === "string" && value.trim().length > 0) return value;
  }
  return null;
}

export function RealGuardPanel({
  onScanComplete,
}: {
  onScanComplete?: (report: GuardScanReport) => void;
}) {
  const reduce = useReducedMotion();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [report, setReport] = useState<GuardScanReport | null>(null);
  const [hypotheses, setHypotheses] = useState<GuardHypothesis[]>([]);
  const [hypothesisSource, setHypothesisSource] = useState<string | null>(null);
  const [explanations, setExplanations] = useState<unknown>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feed, setFeed] = useState<FeedEntry[]>([]);
  const [changesSinceScan, setChangesSinceScan] = useState(false);
  const [proposals, setProposals] = useState<Partial<Record<GuardTestId, ProposalState>>>({});
  // TEMPORARY DEMO ONLY: Undo fixes / Apply fixes state.
  const [demoState, setDemoState] = useState<GuardDemoState>("unknown");
  const [demoBusy, setDemoBusy] = useState<"undo" | "apply" | null>(null);
  const [demoMessage, setDemoMessage] = useState<string | null>(null);
  const [undoConfirmOpen, setUndoConfirmOpen] = useState(false);
  const demoActionAtRef = useRef(0);

  const runningRef = useRef(false);
  const pendingRef = useRef<{ triggerSource: GuardTriggerSource; changeSummary?: string } | null>(
    null,
  );
  // Probe-artifact suppression: order-table events while a scan runs and
  // for PROBE_SUPPRESSION_MS after it finishes are Guard's own test-order
  // cleanup, not shop changes — reacting to them loops forever.
  const suppressOrderEventsUntilRef = useRef(0);
  const probeProductIdsRef = useRef<Set<string>>(new Set());
  const probeRoleRowIdsRef = useRef<Set<string>>(new Set());
  const feedIdRef = useRef(0);
  const startedRef = useRef(false);
  const onScanCompleteRef = useRef(onScanComplete);
  onScanCompleteRef.current = onScanComplete;

  const pushFeed = useCallback((text: string) => {
    feedIdRef.current += 1;
    const entry: FeedEntry = {
      id: feedIdRef.current,
      text,
      at: new Date().toLocaleTimeString(),
    };
    setFeed((prev) => [entry, ...prev].slice(0, 8));
  }, []);

  const runScan = useCallback(
    async (triggerSource: GuardTriggerSource, changeSummary?: string) => {
      if (runningRef.current) {
        // One pending re-scan max; the newest reason wins.
        pendingRef.current = { triggerSource, changeSummary };
        return;
      }
      runningRef.current = true;
      setChangesSinceScan(false);
      probeProductIdsRef.current = new Set();
      probeRoleRowIdsRef.current = new Set();
      setRunning(true);
      setError(null);
      try {
        const result = await runRealGuardScan({
          data: { triggerSource, changeSummary: changeSummary?.slice(0, 300) },
        });
        setConfigured(result.configured);
        setMissing(result.missing ?? []);
        if (result.configured && result.report) {
          setReport(result.report);
          setHypotheses(result.hypotheses ?? []);
          setHypothesisSource(result.hypothesisSource ?? null);
          setExplanations(result.explanations ?? null);
          onScanCompleteRef.current?.(result.report);
        } else if (!result.configured) {
          setReport(null);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "The real scan could not run. Check the backend configuration and try again.",
        );
      } finally {
        runningRef.current = false;
        // Probe cleanup events can arrive just after the scan returns;
        // keep ignoring order-table changes for a short window so the
        // scan cannot schedule its own successor.
        suppressOrderEventsUntilRef.current = Date.now() + PROBE_SUPPRESSION_MS;
        setRunning(false);
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending) {
          void runScan(pending.triggerSource, pending.changeSummary);
        }
      }
    },
    [],
  );

  // Auto-run once on load.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void runScan("manual");
    // TEMPORARY DEMO ONLY: restore the demo warning banner after reload.
    void getGuardDemoState()
      .then((result) => setDemoState(result.state))
      .catch(() => setDemoState("unknown"));
  }, [runScan]);

  // TEMPORARY DEMO ONLY: Undo reintroduces real flaws for the live demo;
  // Apply restores the secure state. Either way Guard re-scans at once so
  // the score change is the proof. Button-only by design — Yarnie chat
  // has no tool for this.
  async function runDemoAction(kind: "undo" | "apply") {
    setDemoBusy(kind);
    setDemoMessage(null);
    setError(null);
    try {
      const result = kind === "undo" ? await demoUndoFixes() : await demoApplyFixes();
      demoActionAtRef.current = Date.now();
      setDemoState(result.state);
      setDemoMessage(result.message);
      pushFeed(
        kind === "undo"
          ? "Demo undo: flaws reintroduced — rescanning"
          : "Demo fixes applied — re-testing",
      );
      await runScan(
        "manual",
        kind === "undo" ? "Demo undo: flaws reintroduced" : "Demo fixes applied — re-test",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The demo action could not run. Try again.",
      );
    } finally {
      setDemoBusy(null);
    }
  }

  // Realtime: changes to the watched shop tables (or a deploy-webhook row
  // in guard_events) are noted in the feed and light the badge — they
  // NEVER auto-run a scan. Re-runs happen only on the admin's click.
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      const channelName = `guard-center:${Math.random().toString(36).slice(2)}:${Date.now()}`;
      channel = supabase.channel(channelName);
      for (const table of WATCHED_TABLES) {
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table },
          (payload: {
            eventType: string;
            table: string;
            new?: Record<string, unknown> | null;
            old?: Record<string, unknown> | null;
          }) => {
            // Never react to Guard's own probe footprints (labelled test
            // orders, cleanup deletes, price-edit/restore, self-promotion)
            // — that is what made rescans loop forever. Ignored events
            // also stay out of the change feed.
            const decision = decideRealtimeRescan(
              {
                table: payload.table,
                eventType: payload.eventType,
                newRow: payload.new ?? null,
                oldRow: payload.old ?? null,
              },
              {
                now: Date.now(),
                scanRunning: runningRef.current,
                suppressOrderEventsUntil: suppressOrderEventsUntilRef.current,
                demoActionAt: demoActionAtRef.current,
                probeProductIds: probeProductIdsRef.current,
                probeRoleRowIds: probeRoleRowIdsRef.current,
              },
            );
            if (decision.rememberProbeProductId) {
              probeProductIdsRef.current.add(decision.rememberProbeProductId);
            }
            if (decision.rememberProbeRoleRowId) {
              probeRoleRowIdsRef.current.add(decision.rememberProbeRoleRowId);
            }
            if (!decision.rescan) return;
            const time = new Date().toLocaleTimeString();
            const summary =
              payload.table === "guard_events" &&
              typeof payload.new?.summary === "string" &&
              payload.new.summary
                ? payload.new.summary
                : `${payload.table} ${payload.eventType.toLowerCase()}`;
            pushFeed(
              `Change detected: ${summary} ${time} — click Run scan again to re-check`,
            );
            setChangesSinceScan(true);
          },
        );
      }
      channel.subscribe();
    } catch {
      // Supabase env not configured yet — the panel already shows the
      // "Backend not configured" state; realtime simply stays off.
      channel = null;
    }
    return () => {
      if (channel) void supabase.removeChannel(channel);
    };
  }, [pushFeed, runScan]);

  async function proposeFix(testId: GuardTestId) {
    setProposals((prev) => ({
      ...prev,
      [testId]: { loading: true, proposal: null, source: null, error: null, copied: false },
    }));
    try {
      const result = await proposeGuardFix({ data: { testId } });
      const proposal = result.proposal ?? fixProposalFor(testId);
      setProposals((prev) => ({
        ...prev,
        [testId]: {
          loading: false,
          proposal,
          source: result.source ?? null,
          error: proposal ? null : "No fix proposal is available for this finding yet.",
          copied: false,
        },
      }));
    } catch {
      const proposal = fixProposalFor(testId);
      setProposals((prev) => ({
        ...prev,
        [testId]: {
          loading: false,
          proposal,
          source: proposal ? "built-in" : null,
          error: proposal
            ? null
            : "The fix proposal could not be loaded. Try again in a moment.",
          copied: false,
        },
      }));
    }
  }

  async function copyProposal(testId: GuardTestId, body: string) {
    try {
      await navigator.clipboard.writeText(body);
      setProposals((prev) => {
        const current = prev[testId];
        return current ? { ...prev, [testId]: { ...current, copied: true } } : prev;
      });
      setTimeout(() => {
        setProposals((prev) => {
          const current = prev[testId];
          return current ? { ...prev, [testId]: { ...current, copied: false } } : prev;
        });
      }, 2000);
    } catch {
      // Clipboard blocked — the body stays visible and selectable below.
    }
  }

  const findings = report?.results.filter((r) => !r.passed) ?? [];

  return (
    <div className="rounded-[2rem] bg-card ring-1 ring-border shadow-tactile overflow-hidden">
      {/* Header / controls */}
      <div className="flex flex-col gap-5 p-6 sm:p-8 border-b border-border bg-secondary/40">
        <div className="flex flex-wrap items-center gap-5">
          {configured && report ? (
            <ScoreRing score={report.score} size={128} label="Real Guard score" />
          ) : (
            <div
              className="relative inline-grid place-items-center shrink-0 rounded-full ring-1 ring-border bg-background"
              style={{ width: 128, height: 128 }}
              role="img"
              aria-label={
                configured === false
                  ? "Backend not configured — no score yet"
                  : "Real scan running"
              }
            >
              {configured === false ? (
                <ShieldOff className="size-10 text-muted-foreground" />
              ) : (
                <Loader2 className="size-10 text-primary animate-spin" />
              )}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-primary">
              <ShieldCheck className="size-3.5" />
              Real scan — your live shop, test accounts only
            </p>
            <h3 className="font-display text-3xl sm:text-4xl uppercase leading-none mt-2">
              {configured === false
                ? "Backend not configured"
                : running
                  ? "Yarnie is trying cheating tricks on the real shop…"
                  : report
                    ? report.failedCount === 0
                      ? "The real store held. Every trick blocked."
                      : `${report.failedCount} flaw${report.failedCount === 1 ? "" : "s"} found on the real shop.`
                    : "Watch Yarnie guard the real store"}
            </h3>
            <p className="text-sm text-muted-foreground mt-2 max-w-xl leading-relaxed">
              {configured === false
                ? "Guard cannot attack the real shop until its own Supabase backend and test accounts are set up. Nothing below is a real result — set the missing variables, then run the scan again."
                : report && !running
                  ? report.summary
                  : "Guard signs in as dedicated test customers and safely tries each trick against your live backend. Findings are replayed before they are reported, and Guard never touches real customer data."}
            </p>
            {report && (
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mt-3">
                Target: {report.target}
                {report.triggerSource ? ` · Trigger: ${report.triggerSource}` : ""}
                {report.changeSummary ? ` · ${report.changeSummary}` : ""} ·{" "}
                {new Date(report.finishedAt).toLocaleTimeString()}
              </p>
            )}
          </div>
        </div>

        {configured === false && missing.length > 0 && (
          <div className="rounded-3xl bg-destructive/[0.05] ring-1 ring-destructive/20 p-5">
            <p className="font-mono text-[10px] uppercase tracking-widest text-destructive">
              Missing environment variables
            </p>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {missing.map((name) => (
                <li
                  key={name}
                  className="rounded-full bg-background ring-1 ring-border px-3 py-1.5 font-mono text-[11px]"
                >
                  {name}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
              Add them in Vercel (and your local .env), redeploy, then run the
              real scan. The training demo below still works meanwhile — it is
              a sandbox, not your real shop.
            </p>
          </div>
        )}

        {error && (
          <p className="rounded-3xl bg-destructive/[0.05] ring-1 ring-destructive/20 px-5 py-4 text-sm text-destructive leading-relaxed">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void runScan("manual")}
            disabled={running}
            className="group inline-flex items-center gap-2 min-h-11 bg-primary text-primary-foreground rounded-full px-6 font-mono text-xs uppercase tracking-widest hover:-translate-y-0.5 hover:shadow-tactile active:translate-y-0 transition-all disabled:opacity-60 disabled:hover:translate-y-0"
          >
            {running ? (
              <Loader2 className="size-4 animate-spin" />
            ) : report ? (
              <RotateCcw className="size-4 transition-transform group-hover:-rotate-180 duration-500" />
            ) : (
              <Play className="size-4" />
            )}
            {running ? "Scanning…" : report ? "Run scan again" : "Run real scan"}
          </button>
          <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <Radio className="size-3.5 text-primary" />
            {running
              ? "Scanning the real shop with test accounts…"
              : "Watching for shop changes — the scan re-runs only when you click Run scan again."}
          </p>
        </div>

        {changesSinceScan && !running && (
          <p
            role="status"
            className="inline-flex items-center gap-2 rounded-full bg-[oklch(0.78_0.12_80)]/25 ring-1 ring-[oklch(0.68_0.15_45)]/40 px-4 py-2 text-sm font-medium"
          >
            <Radio className="size-4 text-[oklch(0.55_0.15_45)]" />
            Changes detected since last scan — click Run scan again
          </p>
        )}

        <AnimatePresence initial={false}>
          {feed.length > 0 && (
            <motion.ul
              initial={reduce ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden space-y-1.5"
              aria-live="polite"
            >
              {feed.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground"
                >
                  <Radio className="size-3 text-primary shrink-0" />
                  {entry.text}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>

        {/* TEMPORARY DEMO ONLY — Undo fixes / Apply fixes loop.
            Admin-only (whole panel is), button-only (no chat tool).
            Remove before production. */}
        <div className="rounded-3xl ring-1 ring-destructive/30 bg-destructive/[0.04] p-5">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-destructive">
            <Undo2 className="size-3.5" /> Temporary demo controls
          </p>
          <p className="text-sm leading-relaxed mt-2 max-w-2xl">
            For the live demo only: <strong>Undo fixes</strong> makes the
            flaws real again on this shop so Guard can find them on stage,
            then <strong>Apply fixes &amp; re-test</strong> restores the
            secure state and proves the score recovered. Repeat as often as
            the demo needs.
          </p>
          {demoState === "demo-vulnerable" && (
            <p
              role="alert"
              className="mt-3 rounded-2xl bg-destructive text-destructive-foreground px-4 py-3 text-sm font-medium leading-relaxed"
            >
              ⚠ {demoStateLabel(demoState)}
            </p>
          )}
          {demoMessage && (
            <p className="mt-3 text-sm leading-relaxed" aria-live="polite">
              {demoMessage}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setUndoConfirmOpen(true)}
              disabled={demoBusy !== null || running}
              className="inline-flex items-center gap-2 min-h-11 bg-destructive text-destructive-foreground rounded-full px-6 font-mono text-xs uppercase tracking-widest hover:-translate-y-0.5 hover:shadow-tactile active:translate-y-0 transition-all disabled:opacity-60 disabled:hover:translate-y-0"
            >
              {demoBusy === "undo" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Undo2 className="size-4" />
              )}
              {demoBusy === "undo" ? "Undoing…" : "Undo fixes (demo)"}
            </button>
            <button
              type="button"
              onClick={() => void runDemoAction("apply")}
              disabled={demoBusy !== null || running}
              className="inline-flex items-center gap-2 min-h-11 bg-[oklch(0.62_0.11_150)] text-white rounded-full px-6 font-mono text-xs uppercase tracking-widest hover:-translate-y-0.5 hover:shadow-tactile active:translate-y-0 transition-all disabled:opacity-60 disabled:hover:translate-y-0"
            >
              {demoBusy === "apply" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Wrench className="size-4" />
              )}
              {demoBusy === "apply" ? "Applying…" : "Apply fixes & re-test"}
            </button>
          </div>

          <AlertDialog open={undoConfirmOpen} onOpenChange={setUndoConfirmOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Undo fixes for the demo?</AlertDialogTitle>
                <AlertDialogDescription>
                  This makes the flaws REAL on the live shop — customers could
                  read each other&apos;s orders, pay tampered prices, or make
                  themselves admin — until you press Apply fixes &amp;
                  re-test. Only do this during the demo, and restore fixes
                  before leaving this page.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setUndoConfirmOpen(false);
                    void runDemoAction("undo");
                  }}
                >
                  Undo fixes — flaws go live
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* Live results feed */}
      {configured !== false && (
        <ol className="divide-y divide-border" aria-live="polite">
          {running && !report && (
            <li className="px-6 sm:px-8 py-6 flex items-center gap-3.5 text-sm text-muted-foreground">
              <Loader2 className="size-5 text-primary animate-spin shrink-0" />
              Trying each trick as a test customer…
            </li>
          )}
          {report?.results.map((result, i) => (
            <motion.li
              key={result.test.id}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: i * 0.05 }}
              className="px-6 sm:px-8 py-4 flex items-start gap-3.5 min-h-[4.25rem]"
            >
              <span className="mt-0.5 shrink-0">
                {result.passed ? (
                  <CheckCircle2 className="size-5 text-[oklch(0.62_0.11_150)]" />
                ) : (
                  <XCircle className="size-5 text-destructive" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug">
                  {result.test.title}
                  {!result.passed && (
                    <span
                      className={`ml-2 align-middle inline-flex rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-widest ${SEVERITY_CHIP[result.test.severity]}`}
                    >
                      {SEVERITY_LABEL[result.test.severity]}
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                  {result.proof}
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-widest shrink-0 pt-1 tabular-nums">
                {result.passed ? (
                  <span className="text-[oklch(0.5_0.11_150)]">Blocked</span>
                ) : (
                  <span className="text-destructive">Flaw found</span>
                )}
              </span>
            </motion.li>
          ))}
        </ol>
      )}

      {/* Findings + fix proposals */}
      <AnimatePresence>
        {configured && report && findings.length > 0 && (
          <motion.div
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            className="border-t border-border bg-destructive/[0.04] p-6 sm:p-8"
          >
            <h4 className="flex items-center gap-2 font-display text-2xl uppercase">
              <ShieldAlert className="size-5 text-destructive" />
              What Yarnie found on the real shop
            </h4>
            <p className="text-sm text-muted-foreground mt-2 max-w-2xl leading-relaxed">
              Guard proposes the exact fix for each flaw, but Guard never
              applies fixes itself. You review the proposal, apply the SQL or
              code change, then Guard re-tests to prove the score recovered.
            </p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {findings.map((result, i) => (
                <RealFindingCard
                  key={result.test.id}
                  result={result}
                  index={i}
                  explanation={explanationFor(explanations, result.test.id)}
                  proposalState={proposals[result.test.id]}
                  scanning={running}
                  onPropose={() => void proposeFix(result.test.id)}
                  onCopy={(body) => void copyProposal(result.test.id, body)}
                  onRetest={() =>
                    void runScan("manual", `Fix applied for: ${result.test.title} — re-test`)
                  }
                />
              ))}
            </div>
          </motion.div>
        )}
        {configured && report && findings.length === 0 && !running && (
          <motion.div
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            className="border-t border-border bg-[oklch(0.62_0.11_150)]/[0.07] p-6 sm:p-8 flex items-start gap-3"
          >
            <ShieldCheck className="size-6 text-[oklch(0.5_0.11_150)] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-display text-2xl uppercase leading-none">
                Nothing to fix on the real shop
              </h4>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed max-w-2xl">
                Every trick Guard tried as a test customer was blocked by your
                live backend. Guard keeps watching for changes — when one is
                detected, click Run scan again to re-check.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hypotheses */}
      {configured && report && hypotheses.length > 0 && (
        <div className="border-t border-border p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-widest text-primary">
            Tricks {hypothesisSource === "gemini" ? "Gemini" : "Guard"} thought of
          </p>
          <ul className="mt-3 space-y-2">
            {hypotheses.map((hypothesis, i) => (
              <li key={`${hypothesis.title}-${i}`} className="text-sm leading-relaxed">
                <span className="font-medium">{hypothesis.title}</span>
                <span className="text-muted-foreground"> — {hypothesis.trick}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function RealFindingCard({
  result,
  index,
  explanation,
  proposalState,
  scanning,
  onPropose,
  onCopy,
  onRetest,
}: {
  result: GuardTestResult;
  index: number;
  explanation: string | null;
  proposalState?: ProposalState;
  scanning: boolean;
  onPropose: () => void;
  onCopy: (body: string) => void;
  onRetest: () => void;
}) {
  const reduce = useReducedMotion();
  const { test } = result;
  const proposal = proposalState?.proposal ?? null;
  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1], delay: index * 0.07 }}
      className="rounded-3xl bg-card ring-1 ring-border p-5 hover:shadow-tactile hover:-translate-y-0.5 transition-all"
    >
      <div className="flex items-start justify-between gap-3">
        <h5 className="font-display text-xl uppercase leading-tight">{test.title}</h5>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[9px] uppercase tracking-widest ${SEVERITY_CHIP[test.severity]}`}
        >
          {SEVERITY_LABEL[test.severity]}
        </span>
      </div>
      <p className="text-sm leading-relaxed mt-2.5">{explanation ?? test.explanation}</p>
      <p className="text-xs text-muted-foreground leading-relaxed mt-3 rounded-2xl bg-secondary/60 px-3.5 py-2.5">
        <span className="font-mono uppercase tracking-widest text-[9px] block mb-1">Proof</span>
        {result.proof}
        {result.confirmed ? " (replayed and confirmed)" : ""}
      </p>
      <p className="text-xs leading-relaxed mt-3 flex gap-2">
        <Wrench className="size-3.5 text-primary shrink-0 mt-0.5" />
        <span>
          <span className="font-medium">Fix: </span>
          {test.fix}
        </span>
      </p>

      {!proposal && (
        <button
          type="button"
          onClick={onPropose}
          disabled={proposalState?.loading}
          className="mt-4 inline-flex items-center gap-2 min-h-11 bg-foreground text-background rounded-full px-5 font-mono text-[10px] uppercase tracking-widest hover:-translate-y-0.5 hover:shadow-tactile active:translate-y-0 transition-all disabled:opacity-60"
        >
          {proposalState?.loading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Wrench className="size-3.5" />
          )}
          {proposalState?.loading ? "Writing the fix…" : "Propose fix"}
        </button>
      )}
      {proposalState?.error && (
        <p className="text-xs text-destructive mt-3 leading-relaxed">{proposalState.error}</p>
      )}

      {proposal && (
        <div className="mt-4 rounded-2xl ring-1 ring-border bg-secondary/40 p-4">
          <p className="font-mono text-[9px] uppercase tracking-widest text-primary">
            Proposed fix · {proposal.kind}
            {proposalState?.source ? ` · ${proposalState.source}` : ""}
          </p>
          <h6 className="font-display text-lg uppercase leading-tight mt-1.5">{proposal.title}</h6>
          <p className="text-sm leading-relaxed mt-1.5">{proposal.summary}</p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-2">
            Guard never applies fixes itself — you approve and apply this,
            then Guard re-tests.
          </p>

          <div className="mt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                {proposal.kind === "sql" ? "SQL to run" : "Change to apply"}
              </span>
              <button
                type="button"
                onClick={() => onCopy(proposal.body)}
                className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
              >
                {proposalState?.copied ? (
                  <Check className="size-3.5 text-[oklch(0.5_0.11_150)]" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {proposalState?.copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="mt-1 max-h-64 overflow-auto rounded-2xl bg-background ring-1 ring-border p-3.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words">
              {proposal.body}
            </pre>
          </div>

          <ol className="mt-3 space-y-1.5">
            {proposal.applySteps.map((step, i) => (
              <li key={i} className="flex gap-2 text-xs leading-relaxed">
                <span className="font-mono text-primary shrink-0">{i + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={onRetest}
            disabled={scanning}
            className="mt-4 inline-flex items-center gap-2 min-h-11 bg-[oklch(0.62_0.11_150)] text-white rounded-full px-5 font-mono text-[10px] uppercase tracking-widest hover:-translate-y-0.5 hover:shadow-tactile active:translate-y-0 transition-all disabled:opacity-60"
          >
            {scanning ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RotateCcw className="size-3.5" />
            )}
            Mark fix applied &amp; re-test
          </button>
        </div>
      )}
    </motion.article>
  );
}
