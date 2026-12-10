/**
 * Pure filter deciding whether a Supabase Realtime change should trigger
 * a Guard re-scan.
 *
 * Why this exists: the real probes create and delete labelled test orders
 * ("GUARD TEST - DELETE") on the live shop. Those INSERT/DELETE events
 * used to trigger another scan, whose probes created more test orders —
 * an endless rescan loop. Guard must never react to its own footprints:
 *
 * 1. Rows carrying Guard test markers are always ignored.
 * 2. DELETE payloads may carry only the row id (default replica
 *    identity), so the label check alone is not enough: while a scan is
 *    running and for a short window after it finishes, order-table
 *    events are assumed to be probe cleanup and ignored.
 * 3. Identifiable probe writes on config tables (product price forced
 *    to Rs. 10 then restored; test account self-promoting to admin then
 *    being cleaned up) are ignored during that same window, otherwise
 *    the demo-vulnerable state would loop through products/user_roles.
 * 4. Everything else — real product/category/settings/role edits, real
 *    customer orders outside the window, deploy webhooks — rescans.
 */

export interface GuardRealtimeEvent {
  table: string;
  eventType: string;
  newRow?: Record<string, unknown> | null;
  oldRow?: Record<string, unknown> | null;
}

export interface GuardRealtimeContext {
  now: number;
  scanRunning: boolean;
  /** Epoch ms until which order-table events are treated as probe cleanup. */
  suppressOrderEventsUntil: number;
  /** Epoch ms of the last demo Undo/Apply click (0 if none). */
  demoActionAt: number;
  /** Product ids whose price a probe forced to Rs. 10 this scan cycle. */
  probeProductIds: ReadonlySet<string>;
  /** user_roles row ids a probe created by self-promoting this cycle. */
  probeRoleRowIds: ReadonlySet<string>;
}

export interface GuardRealtimeDecision {
  rescan: boolean;
  reason: string;
  /** Set when this event identifies a probe-touched product to remember. */
  rememberProbeProductId?: string;
  /** Set when this event identifies a probe-created role row to remember. */
  rememberProbeRoleRowId?: string;
}

export const PROBE_SUPPRESSION_MS = 15_000;

const ORDER_TABLES = new Set(["orders", "custom_orders", "order_items"]);

function isGuardTestRow(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (row.shipping_name === "GUARD TEST - DELETE") return true;
  const notes = typeof row.notes === "string" ? row.notes : "";
  if (notes.includes("Yarnie Guard real probe") || notes.startsWith("guard-seed-test-order")) {
    return true;
  }
  const description = typeof row.description === "string" ? row.description : "";
  if (
    description.startsWith("guard-seed-test-custom-order") ||
    description.includes("GUARD TEST - DELETE")
  ) {
    return true;
  }
  const contactName = typeof row.contact_name === "string" ? row.contact_name : "";
  return contactName === "GUARD TEST - DELETE";
}

function rowId(row: Record<string, unknown> | null | undefined): string | null {
  return row && typeof row.id === "string" ? row.id : null;
}

export function decideRealtimeRescan(
  event: GuardRealtimeEvent,
  ctx: GuardRealtimeContext,
): GuardRealtimeDecision {
  const inSuppressionWindow = ctx.scanRunning || ctx.now < ctx.suppressOrderEventsUntil;
  const { table, eventType, newRow, oldRow } = event;

  // Deploy webhooks (and demo events) land in guard_events. Our own demo
  // Undo/Apply already triggers a scan directly — don't double-queue.
  if (table === "guard_events") {
    const summary = typeof newRow?.summary === "string" ? newRow.summary : "";
    if (summary.startsWith("Demo ") && ctx.now - ctx.demoActionAt < PROBE_SUPPRESSION_MS) {
      return { rescan: false, reason: "own demo event — scan already triggered" };
    }
    return { rescan: true, reason: "guard_events webhook" };
  }

  // Guard's own labelled test rows never trigger a scan, whenever seen.
  if (isGuardTestRow(newRow) || isGuardTestRow(oldRow)) {
    return { rescan: false, reason: "Guard test order ignored" };
  }

  // Probe price-edit: price forced to Rs. 10, then restored. Both writes
  // are Guard's footprints, not shop config changes.
  if (table === "products" && eventType === "UPDATE" && inSuppressionWindow) {
    const id = rowId(newRow) ?? rowId(oldRow);
    if (newRow?.price === 10 && id) {
      return {
        rescan: false,
        reason: "Guard probe price edit ignored",
        rememberProbeProductId: id,
      };
    }
    if (id && ctx.probeProductIds.has(id)) {
      return { rescan: false, reason: "Guard probe price restore ignored" };
    }
  }

  // Probe self-promotion: test account inserts an admin role row, Guard
  // deletes it again. The DELETE payload may carry only the row id, so
  // remember the id from the INSERT.
  if (table === "user_roles" && inSuppressionWindow) {
    if (eventType === "INSERT" && newRow?.role === "admin") {
      const id = rowId(newRow);
      return {
        rescan: false,
        reason: "Guard probe self-promotion ignored",
        rememberProbeRoleRowId: id ?? undefined,
      };
    }
    if (eventType === "DELETE") {
      const id = rowId(oldRow);
      if (id && ctx.probeRoleRowIds.has(id)) {
        return { rescan: false, reason: "Guard probe role cleanup ignored" };
      }
    }
  }

  // Unlabelled order-table events during/just after a scan are probe
  // cleanup (DELETE payloads often carry only the id). Real config
  // changes still rescan inside this window.
  if (ORDER_TABLES.has(table) && inSuppressionWindow) {
    return { rescan: false, reason: "order change during scan suppression window ignored" };
  }

  return { rescan: true, reason: `${table} ${eventType.toLowerCase()}` };
}
