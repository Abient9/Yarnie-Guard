/**
 * The ONE Gemini API key for the whole app.
 *
 * Set GOOGLE_GENERATIVE_AI_API_KEY in Vercel (Production + Preview) and it
 * powers everything Gemini: Guard's brain (cheating-trick hypotheses,
 * finding explanations, fix summaries), the Yarnie mascot chat, voice/live
 * ephemeral tokens, vision/batch grouping, search grounding and embeddings.
 *
 * GOOGLE_API_KEY is accepted only as a legacy fallback name. The key is
 * read server-side only and is never sent to the browser — live voice gets
 * a short-lived ephemeral token issued with this key instead.
 */

export const GEMINI_KEY_ENV_NAME = "GOOGLE_GENERATIVE_AI_API_KEY";

type EnvLike = Record<string, string | undefined>;

/** Resolve the single Gemini key from env, or null when not configured. */
export function resolveGeminiKey(env: EnvLike = process.env): string | null {
  const key = env.GOOGLE_GENERATIVE_AI_API_KEY || env.GOOGLE_API_KEY;
  return key && key.trim() ? key.trim() : null;
}

export function isGeminiKeyConfigured(env: EnvLike = process.env): boolean {
  return resolveGeminiKey(env) !== null;
}

/** Resolve the key or throw a clear, actionable configuration error. */
export function requireGeminiKey(env: EnvLike = process.env): string {
  const key = resolveGeminiKey(env);
  if (!key) {
    throw new Error(
      `${GEMINI_KEY_ENV_NAME} is not configured on the server. ` +
        `Set it in Vercel environment variables (Production + Preview) and redeploy.`,
    );
  }
  return key;
}
