import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CallerRole } from "./tool-policy";

// Simple per-user in-memory rate limiter for token issuance (10 requests / 5 min)
const tokenRateMap = new Map<string, number[]>();

function checkTokenRateLimit(userId: string): boolean {
  const now = Date.now();
  const windowMs = 5 * 60_000;
  const recent = (tokenRateMap.get(userId) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= 10) return false;
  recent.push(now);
  tokenRateMap.set(userId, recent);
  return true;
}

async function resolveUserRole(
  supabase: any,
  userId: string,
): Promise<Exclude<CallerRole, "anonymous">> {
  const { data: adminRole } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return adminRole ? "admin" : "customer";
}

export const getMascotAvailability = createServerFn({ method: "GET" }).handler(async () => {
  const { isGeminiConfiguredOnServer } = await import("./live.server");
  return {
    liveAvailable: isGeminiConfiguredOnServer(),
  };
});

export const getAdminDailyBrief = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await resolveUserRole(context.supabase, context.userId);
    if (role !== "admin") {
      return { isAdmin: false as const };
    }

    const { executeAuthorizedTool } = await import("./tool-executor.server");
    const summary = (await executeAuthorizedTool({
      supabase: context.supabase,
      userId: context.userId,
      role,
      toolName: "getSalesSummary",
      args: { days: 1 },
    })) as {
      todayCount: number;
      todayRevenuePkr: number;
      pendingOrdersCount: number;
      pendingCustomOrdersCount: number;
    };

    return {
      isAdmin: true as const,
      todayCount: summary.todayCount,
      todayRevenuePkr: summary.todayRevenuePkr,
      pendingOrdersCount: summary.pendingOrdersCount,
      pendingCustomOrdersCount: summary.pendingCustomOrdersCount,
    };
  });

export const requestLiveSessionToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    if (!checkTokenRateLimit(userId)) {
      throw new Error(
        "Rate limit exceeded. Please wait a few minutes before starting another voice session.",
      );
    }

    const role = await resolveUserRole(supabase, userId);
    const { issueLiveEphemeralToken } = await import("./live.server");
    return issueLiveEphemeralToken({ role });
  });

const TextTurnSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        speaker: z.enum(["user", "yarnie"]),
        text: z.string().max(2000),
      }),
    )
    .max(12)
    .optional(),
});

export const sendMascotTextMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TextTurnSchema.parse(input))
  .handler(async ({ data, context }) => {
    const role = await resolveUserRole(context.supabase, context.userId);
    const { runMascotTextTurn } = await import("./live.server");
    const { executeAuthorizedTool } = await import("./tool-executor.server");

    return runMascotTextTurn({
      message: data.message,
      role,
      history: data.history,
      onToolCall: (toolName, args) =>
        executeAuthorizedTool({
          supabase: context.supabase,
          userId: context.userId,
          role,
          toolName,
          args,
        }),
    });
  });

const DispatchToolSchema = z.object({
  toolName: z.string().min(1).max(64),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const dispatchMascotTool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => DispatchToolSchema.parse(input))
  .handler(async ({ data, context }) => {
    const role = await resolveUserRole(context.supabase, context.userId);
    const { executeAuthorizedTool } = await import("./tool-executor.server");
    return executeAuthorizedTool({
      supabase: context.supabase,
      userId: context.userId,
      role,
      toolName: data.toolName,
      args: data.args,
    });
  });
