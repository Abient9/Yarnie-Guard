import { createFileRoute } from "@tanstack/react-router";
import { isValidGuardWebhookSecret } from "@/lib/guard/webhook";

/**
 * Deploy webhook for Yarnie Guard: POST /api/guard/rescan
 *
 * GitHub / Vercel (or any deploy pipeline) calls this after a deploy with
 * the header `x-guard-webhook-secret: <GUARD_WEBHOOK_SECRET>`. The route
 * only records a row in guard_events (via the Supabase service role); the
 * admin Guard Center listens to guard_events over Supabase Realtime and
 * runs the real scan when the event lands. The scan itself never runs
 * from an unauthenticated webhook — it stays admin-only.
 *
 * The secret is compared server-side and never echoed back.
 */
export const Route = createFileRoute("/api/guard/rescan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const provided = request.headers.get("x-guard-webhook-secret");
        if (!isValidGuardWebhookSecret(provided, process.env.GUARD_WEBHOOK_SECRET)) {
          return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
        }

        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!supabaseUrl || !serviceRoleKey) {
          return Response.json(
            { ok: false, error: "backend not configured" },
            { status: 503 },
          );
        }

        // Optional JSON body: { "summary": "Deployed abc123" }.
        let summary = "Deploy webhook received";
        try {
          const body: unknown = await request.json();
          if (
            body !== null &&
            typeof body === "object" &&
            "summary" in body &&
            typeof (body as { summary: unknown }).summary === "string" &&
            (body as { summary: string }).summary.trim().length > 0
          ) {
            summary = (body as { summary: string }).summary.trim().slice(0, 500);
          }
        } catch {
          // No/invalid JSON body is fine — the event still counts.
        }

        const insert = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/guard_events`, {
          method: "POST",
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({ source: "webhook", summary }),
        });

        if (!insert.ok) {
          return Response.json(
            { ok: false, error: "failed to record guard event" },
            { status: 502 },
          );
        }

        return Response.json({ ok: true }, { status: 202 });
      },
    },
  },
});
