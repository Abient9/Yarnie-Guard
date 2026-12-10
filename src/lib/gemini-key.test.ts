import { describe, expect, test } from "bun:test";
import { isGeminiKeyConfigured, requireGeminiKey, resolveGeminiKey } from "./gemini-key.server";

describe("single Gemini key (GOOGLE_GENERATIVE_AI_API_KEY)", () => {
  test("primary name wins over legacy fallback", () => {
    expect(
      resolveGeminiKey({ GOOGLE_GENERATIVE_AI_API_KEY: " primary ", GOOGLE_API_KEY: "legacy" }),
    ).toBe("primary");
  });

  test("legacy GOOGLE_API_KEY still accepted as fallback", () => {
    expect(resolveGeminiKey({ GOOGLE_API_KEY: "legacy" })).toBe("legacy");
  });

  test("missing or blank key resolves to null / not configured", () => {
    expect(resolveGeminiKey({})).toBeNull();
    expect(resolveGeminiKey({ GOOGLE_GENERATIVE_AI_API_KEY: "   " })).toBeNull();
    expect(isGeminiKeyConfigured({})).toBe(false);
    expect(isGeminiKeyConfigured({ GOOGLE_GENERATIVE_AI_API_KEY: "x" })).toBe(true);
  });

  test("requireGeminiKey names the one env var to set", () => {
    expect(() => requireGeminiKey({})).toThrow("GOOGLE_GENERATIVE_AI_API_KEY");
    expect(requireGeminiKey({ GOOGLE_GENERATIVE_AI_API_KEY: "x" })).toBe("x");
  });
});
