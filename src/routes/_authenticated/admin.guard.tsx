import { createFileRoute } from "@tanstack/react-router";
import { History, MessageCircle, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { GuardScanPanel } from "@/components/guard/guard-scan-panel";
import type { GuardScanReport } from "@/lib/guard/types";

export const Route = createFileRoute("/_authenticated/admin/guard")({
  component: GuardCenter,
});

/**
 * Admin Guard Center. v1 scans the sandbox shop and keeps scan history in
 * localStorage; once the shop's own Supabase backend is set up, history
 * moves to the guard_scans table (see supabase/migrations) and the engine
 * target swaps to the real API with test accounts.
 */

interface GuardHistoryEntry {
  startedAt: string;
  mode: "vulnerable" | "fixed";
  score: number;
  passedCount: number;
  failedCount: number;
  summary: string;
}

const HISTORY_KEY = "yarnie-guard-history-v1";
const HISTORY_LIMIT = 12;

function loadHistory(): GuardHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GuardHistoryEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

function GuardCenter() {
  const [history, setHistory] = useState<GuardHistoryEntry[]>([]);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const recordScan = useCallback((report: GuardScanReport) => {
    const entry: GuardHistoryEntry = {
      startedAt: report.startedAt,
      mode: report.mode,
      score: report.score,
      passedCount: report.passedCount,
      failedCount: report.failedCount,
      summary: report.summary,
    };
    setHistory((prev) => {
      const next = [entry, ...prev.filter((h) => h.startedAt !== entry.startedAt)].slice(
        0,
        HISTORY_LIMIT,
      );
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // History is a convenience; a full/blocked storage must not break scans.
      }
      return next;
    });
  }, []);

  function clearHistory() {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-primary">
            <ShieldCheck className="size-4" /> Yarnie Guard
          </p>
          <h2 className="font-display text-4xl uppercase leading-none mt-2">Guard Center</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-xl leading-relaxed">
            Yarnie safely tries cheating tricks on a sandbox copy of the shop
            and reports every weakness with proof and the fix. Test data only —
            real customers and orders are never touched.
          </p>
        </div>
        <p className="inline-flex items-center gap-2 rounded-full bg-secondary/70 ring-1 ring-border px-4 py-2.5 text-xs text-muted-foreground">
          <MessageCircle className="size-3.5 text-primary" />
          Or ask Yarnie: “Run a security check”
        </p>
      </div>

      <GuardScanPanel initialMode="fixed" onComplete={recordScan} />

      <section className="rounded-[2rem] bg-card ring-1 ring-border p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <h3 className="flex items-center gap-2 font-display text-2xl uppercase">
            <History className="size-5 text-primary" /> Scan history
          </h3>
          {history.length > 0 && (
            <button
              type="button"
              onClick={clearHistory}
              className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive transition-colors"
            >
              <Trash2 className="size-3.5" /> Clear
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
            No scans yet in this browser. Run a Guard check above and it will
            be recorded here. History moves to the database once the shop's
            own backend is set up.
          </p>
        ) : (
          <ol className="mt-4 divide-y divide-border">
            {history.map((entry) => (
              <li key={entry.startedAt} className="py-3.5 flex items-center gap-4">
                <span
                  className={`font-display text-3xl leading-none tabular-nums w-14 shrink-0 ${
                    entry.score >= 85
                      ? "text-[oklch(0.5_0.11_150)]"
                      : entry.score >= 60
                        ? "text-[oklch(0.6_0.13_75)]"
                        : "text-destructive"
                  }`}
                >
                  {entry.score}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug">
                    {entry.mode === "fixed" ? "Patched shop" : "Unpatched shop"} —{" "}
                    {entry.passedCount} blocked, {entry.failedCount} flaw
                    {entry.failedCount === 1 ? "" : "s"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {new Date(entry.startedAt).toLocaleString()} · sandbox scan
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
