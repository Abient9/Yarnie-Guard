import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

export interface SavedMascotHistoryRow {
  id: string;
  speaker: "user" | "yarnie" | "system";
  text: string;
  metadata: Record<string, Json | undefined>;
  created_at: string;
}

export const loadMascotHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SavedMascotHistoryRow[]> => {
    const { data, error } = await context.supabase
      .from("ai_chat_messages")
      .select("id, role_context, speaker, text, metadata, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true })
      .limit(80);

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []).map((row) => ({
      id: row.id,
      speaker: row.speaker as "user" | "yarnie" | "system",
      text: row.text,
      metadata: ((row.metadata as Record<string, Json | undefined> | null) ?? {}),
      created_at: row.created_at,
    }));
  });

const SaveMessageSchema = z.object({
  roleContext: z.enum(["customer", "admin"]).default("customer"),
  speaker: z.enum(["user", "yarnie", "system"]),
  text: z.string().min(1).max(8000),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const saveMascotMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SaveMessageSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("ai_chat_messages")
      .insert({
        user_id: context.userId,
        role_context: data.roleContext,
        speaker: data.speaker,
        text: data.text,
        metadata: (data.metadata ?? {}) as NonNullable<Json>,
      })
      .select("id, created_at")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return row;
  });

export const clearMascotHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("ai_chat_messages")
      .delete()
      .eq("user_id", context.userId);

    if (error) {
      throw new Error(error.message);
    }

    return { cleared: true };
  });
