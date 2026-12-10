import { createFileRoute } from "@tanstack/react-router";
import { GraduationCap, History, MessageCircle, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { GuardScanPanel } from "@/components/guard/guard-scan-panel";
import { RealGuardPanel } from "@/components/guard/real-guard-panel";
import { supabase } from "@/integrations/supabase/client";
import type { GuardScanReport } from "@/lib/guard/types";

export const Route = createFileRoute("/_authenticated/admin/guard")({
  component: GuardCenter,
});

/**
 * Admin Guard Center.
 *
 * The real scan is primary: it attacks the shop's own live backend with
 * test accounts, auto-runs on load, and re-runs whenever Supabase
 * Realtime reports a shop change or a deploy webhook lands. History
 * comes from the guard_scans table (admin RLS); when the backend/table
 * is unavailable it falls back to this browser's localStorage, labelled
 * as such. The sandbox panel stays as a clearly-labelled training demo.
 */

interface GuardHistoryEntry {
  startedAt: string;
  score: number;
  passedCount: number;
  failedCount: number;
  summary: string;
  target: "sandbox" | "live";
  triggerSource: string;
  changeSummary?: string;
}

const HISTORY_KEY = "yarnie-guard-history-v2";
const HISTORY_LIMIT = 12;

function loadLocalHistory(): GuardHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GuardHistoryEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

function saveLocalHistory(entries: GuardHistoryEntry[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, HISTORY_LIMIT)));
  } catch {
    // History is a convenience; a full/blocked storage must not break scans.
  }
}

interface GuardScanRow {
  created_at: string;
  target: string;
  score: number;
  passed_count: number;
  failed_count: number;
  summary: string;
  trigger_source: string | null;
  change_summary: string | null;
}

/**
 * Latest scans from guard_scans. The generated Database types do not
 * include the Guard tables yet, so the query goes through a narrow cast.
 * Returns null when the backend/table is unavailable (caller falls back
 * to localStorage).
 */
async function loadDbHistory(): Promise<GuardHistoryEntry[] | null> {
  try {
    const db = supabase as unknown as {
      from: (table: string) => {
        select: (columns: string) => {
          order: (
            column: string,
            opts: { ascending: boolean },
          ) => {
            limit: (count: number) => Promise<{
              data: GuardScanRow[] | null;
              error: unknown;
            }>;
          };
        };
      };
    };
    const { data, error } = await db
      .from("guard_scans")
      .select(
        "created_at, target, score, passed_count, failed_count, summary, trigger_source, change_summary",
      )
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT);
    if (error || !data) return null;
    return data.map((row) => ({
      startedAt: row.created_at,
      score: row.score,
      passedCount: row.passed_count,
      failedCount: row.failed_count,
      summary: row.summary,
      target: row.target === "live" ? "live" : "sandbox",
      triggerSource: row.trigger_source ?? "manual",
      changeSummary: row.change_summary ?? undefined,
    }));
  } catch {
    return null;
  }
}

function GuardCenter() {
  const [tab, setTab] = useState<"real" | "training">("real");
  const [history, setHistory] = useState<GuardHistoryEntry[]>([]);
  const [historySource, setHistorySource] = useState<"database" | "browser">("browser");

  const refreshHistory = useCallback(async () => {
    const dbHistory = await loadDbHistory();
    if (dbHistory !== null) {
      setHistory(dbHistory);
      setHistorySource("database");
    } else {
      setHistory(loadLocalHistory());
      setHistorySource("browser");
    }
  }, []);

  useEffect(() => {
    setHistory(loadLocalHistory());
    void refreshHistory();
  }, [refreshHistory]);

  const recordScan = useCallback((report: GuardScanReport) => {
    const entry: GuardHistoryEntry = {
      startedAt: report.startedAt,
      score: report.score,
      passedCount: report.passedCount,
      failedCount: report.failedCount,
      summary: report.summary,
      target: report.target,
      triggerSource: report.triggerSource ?? "manual",
      changeSummary: report.changeSummary,
    };
    const local = [
      entry,
      ...loadLocalHistory().filter((h) => h.startedAt !== entry.startedAt),
    ].slice(0, HISTORY_LIMIT);
    saveLocalHistory(local);
    void (async () => {
      const dbHistory = await loadDbHistory();
      if (dbHistory !== null && dbHistory.length > 0) {
        setHistory(dbHistory);
        setHistorySource("database");
      } else {
        setHistory(local);
        setHistorySource("browser");
      }
    })();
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
            Yarnie safely tries cheating tricks on your real shop as test
            customers and reports every weakness with proof and the proposed
            fix. She re-scans automatically when the shop changes or a deploy
            lands. Guard proposes fixes — you approve and apply them; she
            never changes the shop herself.
          </p>
        </div>
        <p className="inline-flex items-center gap-2 rounded-full bg-secondary/70 ring-1 ring-border px-4 py-2.5 text-xs text-muted-foreground">
          <MessageCircle className="size-3.5 text-primary" />
          Or ask Yarnie: “Run a security check”
        </p>
      </div>

      <div
        className="inline-flex rounded-full ring-1 ring-border bg-card p-1"
        role="tablist"
        aria-label="Guard scan type"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "real"}
          onClick={() => setTab("real")}
          className={`inline-flex items-center gap-2 min-h-11 px-4 rounded-full font-mono text-[10px] uppercase tracking-widest transition-all ${
            tab === "real" ? "bg-foreground text-background" : "hover:text-primary"
          }`}
        >
          <ShieldCheck className="size-3.5" /> Real scan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "training"}
          onClick={() => setTab("training")}
          className={`inline-flex items-center gap-2 min-h-11 px-4 rounded-full font-mono text-[10px] uppercase tracking-widest transition-all ${
            tab === "training" ? "bg-foreground text-background" : "hover:text-primary"
          }`}
        >
          <GraduationCap className="size-3.5" /> Training demo (sandbox, not real)
        </button>
      </div>

      <div className={tab === "real" ? "" : "hidden"}>
        <RealGuardPanel onScanComplete={recordScan} />
      </div>

      <div className={tab === "training" ? "space-y-3" : "hidden"}>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          Training demo (sandbox, not real): a pretend shop with deliberate
          flaws so you can see how Guard finds, proves, and re-tests a fix
          without touching your live store. Scores here say nothing about
          your real shop — that is what the real scan is for.
        </p>
        <GuardScanPanel initialMode="fixed" />
      </div>

      <section className="rounded-[2rem] bg-card ring-1 ring-border p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="flex items-center gap-2 font-display text-2xl uppercase">
            <History className="size-5 text-primary" /> Scan history
          </h3>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              {historySource === "database"
                ? "From the database"
                : "This browser only — database history unavailable"}
            </span>
            {history.length > 0 && historySource === "browser" && (
              <button
                type="button"
                onClick={clearHistory}
                className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive transition-colors"
              >
                <Trash2 className="size-3.5" /> Clear
              </button>
            )}
          </div>
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
            No scans recorded yet. The real scan runs automatically when this
            page loads and whenever the shop changes — results will land here.
          </p>
        ) : (
          <ol className="mt-4 divide-y divide-border">
            {history.map((entry) => (
              <li
                key={`${entry.startedAt}-${entry.triggerSource}`}
                className="py-3.5 flex items-center gap-4"
              >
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
                    {entry.passedCount} blocked, {entry.failedCount} flaw
                    {entry.failedCount === 1 ? "" : "s"}
                    {entry.changeSummary ? ` — ${entry.changeSummary}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {new Date(entry.startedAt).toLocaleString()} · {entry.target} target ·
                    trigger: {entry.triggerSource}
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
