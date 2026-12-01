import "server-only";

import OpenAI from "openai";

let client: OpenAI | null = null;
let keySuffix = "";

export class AIConfigError extends Error {}

export function getOpenAI() {
  // Tolerate keys pasted with surrounding whitespace, newlines or quotes.
  const apiKey = (process.env.OPENAI_API_KEY ?? "").trim().replace(/^['"]|['"]$/g, "").trim();
  if (!apiKey) {
    throw new AIConfigError("The AI assistant isn't configured. Add OPENAI_API_KEY to your server environment.");
  }
  if (!client) {
    client = new OpenAI({ apiKey });
    keySuffix = apiKey.slice(-4);
  }
  return client;
}

export function getModel() {
  return (process.env.OPENAI_MODEL ?? "").trim() || "gpt-5-mini";
}

/** Map SDK errors to messages that are safe and helpful to show users. */
export function describeAIError(err: unknown): { message: string; status: number } {
  if (err instanceof AIConfigError) return { message: err.message, status: 503 };
  if (err instanceof OpenAI.APIError) {
    if (err.status === 401) {
      // OpenAI's own message masks the key, so it is safe and far more useful to show.
      const detail = (err.error as { message?: string } | undefined)?.message ?? err.message;
      // Only the last 4 characters are shown, so it can be matched against the key list on platform.openai.com.
      return {
        message: `OpenAI rejected the API key ending “…${keySuffix}”: ${detail.replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-…")}`,
        status: 502,
      };
    }
    if (err.status === 429) return { message: "The AI service is rate limited or out of credit. Try again shortly.", status: 429 };
    if (err.status === 404) return { message: `The model "${getModel()}" isn't available for this API key. Set OPENAI_MODEL.`, status: 502 };
    return { message: "The AI service returned an error. Please try again.", status: 502 };
  }
  return { message: "Something went wrong while talking to the AI service.", status: 500 };
}

// Best-effort per-instance rate limit (protects the API key from abuse).
const buckets = new Map<string, { count: number; reset: number }>();
export function rateLimit(userId: string, limit = 30, windowMs = 60_000) {
  const now = Date.now();
  const bucket = buckets.get(userId);
  if (!bucket || bucket.reset < now) {
    buckets.set(userId, { count: 1, reset: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count++;
  return true;
}
