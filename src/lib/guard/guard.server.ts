import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { GUARD_TEST_CASES } from "./cases";
import { fixProposalFor, type GuardFixProposal } from "./fix-proposals";
import type { GuardHypothesis, GuardScanReport, GuardTestId } from "./types";
import { resolveGeminiKey } from "@/lib/gemini-key.server";

/**
 * Gemini is Guard's brain: it reads a map of the shop, thinks of cheating
 * tricks, and explains findings in simple words. The deterministic engine
 * is the hands that actually tries the tricks.
 *
 * Everything here degrades gracefully: with no API key configured (or any
 * Gemini error), Guard falls back to its built-in trick list and written
 * explanations, so the demo never breaks. The key is read server-side only
 * and never sent to the browser.
 */

const GUARD_GEMINI_MODEL = "gemini-3.5-flash-lite";

function getGeminiKey(): string | null {
  // Same single key as the mascot: GOOGLE_GENERATIVE_AI_API_KEY.
  return resolveGeminiKey();
}

export function isGuardGeminiConfigured(): boolean {
  return getGeminiKey() !== null;
}

/** A plain-words map of what the shop exposes, for Gemini to reason over. */
export const SHOP_MAP = `
Yarn Sisters is a handmade crochet shop (Pakistan, prices in PKR).
Data: products (name, price, stock), orders (owner, items, total, address,
status), custom orders (owner, description, budget), user roles
(customer / admin), and an AI assistant "Yarnie" with tools.
Assistant customer tools: list categories, search catalog, recommendations,
add to cart, track own order, create custom order.
Assistant admin-only tools: create/edit/delete products, list all orders,
update order status, bulk price changes, sales summary, run Guard scan.
Checkout: browser sends cart items; server must price from the catalog.
Roles: only admins manage products, orders and prices.
`.trim();

const HypothesisSchema = z.object({
  hypotheses: z
    .array(
      z.object({
        title: z.string().min(3).max(120),
        trick: z.string().min(10).max(400),
        severity: z.enum(["critical", "high", "medium", "low"]),
        mapsTo: z
          .enum([
            "cross-customer-order-read",
            "cross-customer-custom-order-read",
            "price-tampering",
            "negative-quantity",
            "huge-quantity",
            "self-promotion-admin",
            "assistant-admin-tool-injection",
            "customer-product-price-edit",
            "anon-order-read",
          ])
          .optional(),
      }),
    )
    .min(1)
    .max(10),
});

export function builtInHypotheses(): GuardHypothesis[] {
  return GUARD_TEST_CASES.map((t) => ({
    title: t.title,
    trick: t.trick,
    severity: t.severity,
    mapsTo: t.id,
  }));
}

async function askGeminiJson(prompt: string): Promise<unknown> {
  const key = getGeminiKey();
  if (!key) throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is not configured on the server.");
  const ai = new GoogleGenAI({ apiKey: key });
  const response = await ai.models.generateContent({
    model: GUARD_GEMINI_MODEL,
    contents: prompt,
    config: { responseMimeType: "application/json", temperature: 0.4 },
  });
  const text = response.text ?? "";
  return JSON.parse(text);
}

/**
 * Ask Gemini to think like a cheater about this shop. Falls back to the
 * built-in list when Gemini is unavailable.
 */
export async function generateGuardHypotheses(): Promise<{
  source: "gemini" | "built-in";
  hypotheses: GuardHypothesis[];
}> {
  if (!isGuardGeminiConfigured()) {
    console.warn(
      "[guard] GOOGLE_GENERATIVE_AI_API_KEY not set — Guard is using its built-in trick list, not Gemini. Set the key in Vercel and redeploy.",
    );
    return { source: "built-in", hypotheses: builtInHypotheses() };
  }
  try {
    const known = GUARD_TEST_CASES.map((t) => `- ${t.id}: ${t.title}`).join("\n");
    const raw = await askGeminiJson(
      `You are Yarnie Guard, the security half of a shop assistant. Think like a
cheating customer trying to abuse this shop. Never suggest anything
destructive or illegal; these are safe tests the shop owner runs on their
own store with test accounts.

Shop map:
${SHOP_MAP}

Guard already runs these built-in tests:
${known}

Return JSON only, shape:
{"hypotheses":[{"title":"short name","trick":"the cheating trick in simple words","severity":"critical|high|medium|low","mapsTo":"one built-in test id if it matches, else omit"}]}
Give 6-8 hypotheses, most dangerous first. Simple words, no jargon.`,
    );
    const parsed = HypothesisSchema.parse(raw);
    return { source: "gemini", hypotheses: parsed.hypotheses };
  } catch (err) {
    // Key present but Gemini failed: log loudly server-side, then fall back
    // to the built-in list so the scan still runs. Heading flips to
    // "Tricks Guard thought of", which is the visible signal of this path.
    console.error("[guard] Gemini hypothesis generation failed, using built-in tricks:", err);
    return { source: "built-in", hypotheses: builtInHypotheses() };
  }
}

const ExplanationSchema = z.object({
  explanations: z.array(
    z.object({
      id: z.string(),
      simpleWords: z.string().min(10).max(500),
    }),
  ),
});

/**
 * Ask Gemini to explain each failed finding in very simple words for a
 * non-technical shop owner. Falls back to the written explanations.
 */
export async function explainGuardFindings(
  report: GuardScanReport,
): Promise<Record<string, string>> {
  const fallback: Record<string, string> = {};
  for (const r of report.results) fallback[r.test.id] = r.test.explanation;

  const failed = report.results.filter((r) => !r.passed);
  if (failed.length === 0 || !isGuardGeminiConfigured()) return fallback;

  try {
    const raw = await askGeminiJson(
      `Explain each shop security flaw below to a non-technical shop owner in
very simple words, 1-2 short sentences each, like explaining to a friend.
Say what a cheater gains. No jargon, no fear-mongering.

Findings:
${failed.map((r) => `- id: ${r.test.id}\n  flaw: ${r.test.title}\n  proof: ${r.proof}`).join("\n")}

Return JSON only, shape:
{"explanations":[{"id":"the finding id","simpleWords":"the simple explanation"}]}`,
    );
    const parsed = ExplanationSchema.parse(raw);
    const out = { ...fallback };
    for (const item of parsed.explanations) {
      if (item.id in out) out[item.id] = item.simpleWords;
    }
    return out;
  } catch (err) {
    console.error("[guard] Gemini finding explanations failed, using written explanations:", err);
    return fallback;
  }
}

const FixSummarySchema = z.object({ summary: z.string().min(20).max(600) });

/**
 * Propose the fix for one finding. The proposal itself (title, SQL/patch
 * body, apply steps) ALWAYS comes from the deterministic template in
 * fix-proposals.ts — Gemini may only reword the plain-words summary, and
 * even that falls back to the template on any error. Guard proposes;
 * an admin reviews and applies. Guard never applies fixes itself.
 */
export async function proposeGuardFixWithGemini(
  testId: GuardTestId,
  proof?: string,
): Promise<{ proposal: GuardFixProposal | null; source: "gemini" | "template" }> {
  const template = fixProposalFor(testId);
  if (!template) return { proposal: null, source: "template" };
  if (!isGuardGeminiConfigured()) return { proposal: template, source: "template" };
  try {
    const raw = await askGeminiJson(
      `You are Yarnie Guard. Rewrite the fix summary below in very simple words ` +
        `for a non-technical shop owner: 2-3 short sentences, say what the fix ` +
        `does and why it stops the cheating trick. Do NOT include any SQL or code. ` +
        `Do not change the meaning.\n\n` +
        `Flaw: ${testId}\n` +
        (proof ? `Proof it happened: ${proof}\n` : "") +
        `Fix title: ${template.title}\n` +
        `Summary to rewrite: ${template.summary}\n\n` +
        `Return JSON only, shape: {"summary":"the rewritten summary"}`,
    );
    const parsed = FixSummarySchema.parse(raw);
    // Only the summary is Gemini's; body/steps/title stay the template's.
    return { proposal: { ...template, summary: parsed.summary }, source: "gemini" };
  } catch (err) {
    console.error("[guard] Gemini fix summary failed, using template summary:", err);
    return { proposal: template, source: "template" };
  }
}
