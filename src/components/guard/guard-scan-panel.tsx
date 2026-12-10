import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { GUARD_TEST_CASES } from "@/lib/guard/cases";
import { runGuardScan, scoreResults } from "@/lib/guard/engine";
import {
  SEVERITY_LABEL,
  type GuardMode,
  type GuardScanReport,
  type GuardTestResult,
} from "@/lib/guard/types";
import { ScoreRing } from "./score-ring";

/**
 * The live Guard scan experience, shared by the public /guard demo and the
 * admin Guard Center. Tricks are tried one by one in a feed, the score
 * ring reacts as results land, and every flaw gets a finding card with
 * proof and the fix in simple words.
 *
 * Everything runs against the sandbox shop — test data only, nothing real
 * is touched, and findings are replayed once before being reported.
 */

const SEVERITY_CHIP: Record<string, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-[oklch(0.68_0.15_45)] text-white",
  medium: "bg-[oklch(0.78_0.12_80)] text-[oklch(0.35_0.06_60)]",
  low: "bg-secondary text-secondary-foreground",
};

export function GuardScanPanel({
  initialMode = "vulnerable",
  onComplete,
  compact = false,
}: {
  initialMode?: GuardMode;
  onComplete?: (report: GuardScanReport) => void;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<GuardMode>(initialMode);
  const [report, setReport] = useState<GuardScanReport | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedFor = useRef<string | null>(null);

  const total = GUARD_TEST_CASES.length;
  const done = report !== null && revealed >= total && !running;
  const visibleResults = useMemo(
    () => (report ? report.results.slice(0, revealed) : []),
    [report, revealed],
  );
  const liveScore = visibleResults.length ? scoreResults(visibleResults) : 100;
  const findings = visibleResults.filter((r) => !r.passed);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  useEffect(() => {
    if (done && report && completedFor.current !== report.startedAt) {
      completedFor.current = report.startedAt;
      onComplete?.(report);
    }
  }, [done, report, onComplete]);

  function run(nextMode: GuardMode) {
    if (timer.current) clearInterval(timer.current);
    const fresh = runGuardScan(nextMode);
    setMode(nextMode);
    setReport(fresh);
    if (reduce) {
      setRevealed(total);
      setRunning(false);
      return;
    }
    setRevealed(0);
    setRunning(true);
    let count = 0;
    timer.current = setInterval(() => {
      count += 1;
      setRevealed(count);
      if (count >= total) {
        if (timer.current) clearInterval(timer.current);
        setRunning(false);
      }
    }, 520);
  }

  return (
    <div className="rounded-[2rem] bg-card ring-1 ring-border shadow-tactile overflow-hidden">
      {/* Controls */}
      <div className="flex flex-col gap-5 p-6 sm:p-8 border-b border-border bg-secondary/40">
        <div className="flex flex-wrap items-center gap-5">
          <ScoreRing score={report ? liveScore : 100} size={compact ? 104 : 128} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-primary">
              <ShieldCheck className="size-3.5" />
              Safe sandbox demo — test data only
            </p>
            <h3 className="font-display text-3xl sm:text-4xl uppercase leading-none mt-2">
              {running
                ? "Yarnie is trying cheating tricks…"
                : done
                  ? report!.failedCount === 0
                    ? "The store held. Every trick blocked."
                    : `${report!.failedCount} flaw${report!.failedCount === 1 ? "" : "s"} found. Here's the proof.`
                  : "Watch Yarnie guard the store"}
            </h3>
            <p className="text-sm text-muted-foreground mt-2 max-w-xl leading-relaxed">
              {done
                ? report!.summary
                : "Yarnie thinks like a cheater and safely tries each trick on a sandbox copy of the shop. Findings are tried twice before she reports them, so there are no fake alarms."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex rounded-full ring-1 ring-border bg-background p-1"
            role="group"
            aria-label="Sandbox mode"
          >
            {(
              [
                { value: "vulnerable", label: "Unpatched shop" },
                { value: "fixed", label: "Patched shop" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => run(option.value)}
                aria-pressed={mode === option.value}
                className={`min-h-11 px-4 rounded-full font-mono text-[10px] uppercase tracking-widest transition-all ${
                  mode === option.value
                    ? "bg-foreground text-background"
                    : "hover:text-primary"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => run(mode)}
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
            {running ? "Scanning…" : report ? "Re-test" : "Run Guard check"}
          </button>

          {done && mode === "vulnerable" && report!.failedCount > 0 && (
            <motion.button
              type="button"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => run("fixed")}
              className="inline-flex items-center gap-2 min-h-11 bg-[oklch(0.62_0.11_150)] text-white rounded-full px-6 font-mono text-xs uppercase tracking-widest hover:-translate-y-0.5 hover:shadow-tactile active:translate-y-0 transition-all"
            >
              <Wrench className="size-4" /> Apply fixes &amp; re-test
            </motion.button>
          )}
        </div>
      </div>

      {/* Live feed */}
      <ol className="divide-y divide-border" aria-live="polite">
        {GUARD_TEST_CASES.map((test, i) => {
          const result = visibleResults[i];
          const isRunning = running && i === revealed;
          return (
            <li key={test.id} className="px-6 sm:px-8 py-4 flex items-start gap-3.5 min-h-[4.25rem]">
              <span className="mt-0.5 shrink-0">
                {result ? (
                  result.passed ? (
                    <CheckCircle2 className="size-5 text-[oklch(0.62_0.11_150)]" />
                  ) : (
                    <XCircle className="size-5 text-destructive" />
                  )
                ) : isRunning ? (
                  <Loader2 className="size-5 text-primary animate-spin" />
                ) : (
                  <span className="block size-5 rounded-full ring-1 ring-border" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-medium leading-snug ${
                    result || isRunning ? "" : "text-muted-foreground/70"
                  }`}
                >
                  {test.title}
                  {result && !result.passed && (
                    <span
                      className={`ml-2 align-middle inline-flex rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-widest ${SEVERITY_CHIP[test.severity]}`}
                    >
                      {SEVERITY_LABEL[test.severity]}
                    </span>
                  )}
                </p>
                <AnimatePresence initial={false}>
                  {(isRunning || result) && (
                    <motion.p
                      key="detail"
                      initial={reduce ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden text-xs text-muted-foreground leading-relaxed"
                    >
                      <span className="block pt-1">
                        {isRunning ? `Trying: ${test.trick}` : result!.proof}
                      </span>
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-widest shrink-0 pt-1 tabular-nums">
                {result ? (
                  result.passed ? (
                    <span className="text-[oklch(0.5_0.11_150)]">Blocked</span>
                  ) : (
                    <span className="text-destructive">Flaw found</span>
                  )
                ) : isRunning ? (
                  <span className="text-primary">Trying…</span>
                ) : (
                  <span className="text-muted-foreground/60">Queued</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Findings */}
      <AnimatePresence>
        {done && findings.length > 0 && (
          <motion.div
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            className="border-t border-border bg-destructive/[0.04] p-6 sm:p-8"
          >
            <h4 className="flex items-center gap-2 font-display text-2xl uppercase">
              <ShieldAlert className="size-5 text-destructive" />
              What Yarnie found
            </h4>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {findings.map((result, i) => (
                <FindingCard key={result.test.id} result={result} index={i} />
              ))}
            </div>
          </motion.div>
        )}
        {done && findings.length === 0 && (
          <motion.div
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            className="border-t border-border bg-[oklch(0.62_0.11_150)]/[0.07] p-6 sm:p-8 flex items-start gap-3"
          >
            <ShieldCheck className="size-6 text-[oklch(0.5_0.11_150)] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-display text-2xl uppercase leading-none">
                Nothing to fix here
              </h4>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed max-w-2xl">
                Price tampering, negative quantities, other customers' orders,
                self-made admins, and sweet-talking the assistant — every trick
                was blocked on the server, where it counts.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FindingCard({ result, index }: { result: GuardTestResult; index: number }) {
  const reduce = useReducedMotion();
  const { test } = result;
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
      <p className="text-sm leading-relaxed mt-2.5">{test.explanation}</p>
      <p className="text-xs text-muted-foreground leading-relaxed mt-3 rounded-2xl bg-secondary/60 px-3.5 py-2.5">
        <span className="font-mono uppercase tracking-widest text-[9px] block mb-1">Proof</span>
        {result.proof}
      </p>
      <p className="text-xs leading-relaxed mt-3 flex gap-2">
        <Wrench className="size-3.5 text-primary shrink-0 mt-0.5" />
        <span>
          <span className="font-medium">Fix: </span>
          {test.fix}
        </span>
      </p>
    </motion.article>
  );
}
