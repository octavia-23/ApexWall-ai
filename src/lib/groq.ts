import Groq from "groq-sdk";

let cachedClient: Groq | null = null;
let cachedApiKey: string | null = null;

function getGroqClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY || "";
  if (!apiKey || apiKey === "dummy-key-for-init") {
    throw new Error("GROQ_API_KEY is not configured in environment variables.");
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new Groq({ apiKey });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY || "dummy-key-for-init",
});

function extractJSON(text: string): any {
  // Strip markdown fences if present
  let clean = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // Try direct parse
  try {
    return JSON.parse(clean);
  } catch {
    // Locate the first { and the last }
    const firstBrace = clean.indexOf("{");
    const lastBrace = clean.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const candidate = clean.slice(firstBrace, lastBrace + 1);
      return JSON.parse(candidate);
    }
    throw new Error("Could not find valid JSON object in model response.");
  }
}

export const DEFAULT_GROQ_MODELS = [
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
] as const;

export async function callGroqWithFallback(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  maxTokens: number = 2000,
  temperature: number = 0.5
) {
  const client = getGroqClient();

  let lastErr: any = null;

  for (const model of DEFAULT_GROQ_MODELS) {
    try {
      const completion = await client.chat.completions.create({
        model,
        max_tokens: maxTokens,
        temperature,
        response_format: { type: "json_object" },
        messages,
      });

      const rawText = completion.choices[0]?.message?.content?.trim() || "";
      return extractJSON(rawText);
    } catch (err: any) {
      console.warn(`Model ${model} error: ${err.message}. Trying next fallback...`);
      lastErr = err;

      // If rate limited or context overflow, attempt once with tighter token window
      if (err?.status === 413 || err?.status === 429) {
        try {
          const retryCompletion = await client.chat.completions.create({
            model,
            max_tokens: Math.min(maxTokens, 1200),
            temperature,
            response_format: { type: "json_object" },
            messages,
          });
          const rawText = retryCompletion.choices[0]?.message?.content?.trim() || "";
          return extractJSON(rawText);
        } catch {
          // Continue to next model
        }
      }
    }
  }

  throw lastErr || new Error("Failed to get valid response from AI models.");
}

export async function callGroqChatText(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  maxTokens: number = 1800,
  temperature: number = 0.6
): Promise<string> {
  const client = getGroqClient();

  let lastErr: any = null;

  for (const model of DEFAULT_GROQ_MODELS) {
    try {
      const completion = await client.chat.completions.create({
        model,
        max_tokens: maxTokens,
        temperature,
        messages,
      });

      const rawText = completion.choices[0]?.message?.content?.trim() || "";
      if (rawText) {
        return rawText;
      }
    } catch (err: any) {
      console.warn(`Chat model ${model} error: ${err.message}. Trying next fallback...`);
      lastErr = err;

      if (err?.status === 413 || err?.status === 429) {
        try {
          const retryCompletion = await client.chat.completions.create({
            model,
            max_tokens: Math.min(maxTokens, 1000),
            temperature,
            messages,
          });
          const rawText = retryCompletion.choices[0]?.message?.content?.trim() || "";
          if (rawText) return rawText;
        } catch {
          // Continue to next
        }
      }
    }
  }

  throw lastErr || new Error("Failed to get response from AI chat models.");
}
