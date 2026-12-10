/**
 * Guard deploy-webhook secret check.
 *
 * Pure and dependency-free so it can be unit-tested and used from the
 * /api/guard/rescan server route. The expected secret comes from the
 * GUARD_WEBHOOK_SECRET environment variable; when it is missing or empty
 * the webhook is disabled and every request is rejected — a deploy hook
 * must never be open by default.
 */
export function isValidGuardWebhookSecret(
  provided: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!expected || expected.length === 0) return false;
  if (!provided || provided.length === 0) return false;

  // Constant-time-ish comparison: always walk the full length of the
  // longer string and accumulate differences instead of returning early
  // on the first mismatch, so timing does not reveal the secret prefix.
  const length = Math.max(provided.length, expected.length);
  let diff = provided.length ^ expected.length;
  for (let i = 0; i < length; i++) {
    const a = i < provided.length ? provided.charCodeAt(i) : 0;
    const b = i < expected.length ? expected.charCodeAt(i) : 0;
    diff |= a ^ b;
  }
  return diff === 0;
}
