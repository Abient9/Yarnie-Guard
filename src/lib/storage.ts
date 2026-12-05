import { supabase } from "@/integrations/supabase/client";

const SUPABASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof process !== "undefined" && process.env?.SUPABASE_URL) ||
  "";

/**
 * Get public URL for a file in the product-images bucket.
 * Handles both full URLs (returned as-is) and storage paths.
 */
export function productImageUrl(pathOrUrl: string | null | undefined): string {
  if (!pathOrUrl) return "";
  if (pathOrUrl.startsWith("http") || pathOrUrl.startsWith("/")) return pathOrUrl;
  return `${SUPABASE_URL}/storage/v1/object/public/product-images/${pathOrUrl}`;
}

export async function uploadProductImage(file: File): Promise<string> {
  const ext = file.name.split(".").pop() || "jpg";
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from("product-images")
    .upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) throw error;
  return path;
}

export async function uploadCustomOrderRef(userId: string, file: File): Promise<string> {
  const ext = file.name.split(".").pop() || "jpg";
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from("custom-order-refs")
    .upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) throw error;
  return path;
}

export async function customOrderRefUrl(path: string): Promise<string> {
  const { data } = await supabase.storage
    .from("custom-order-refs")
    .createSignedUrl(path, 60 * 60);
  return data?.signedUrl || "";
}
