/** OpenAI-compatible chat client (9router by default), shared by all LLM-backed tools. Never write to stdout here. */
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function llmConfig() {
  return {
    baseUrl: (process.env.WRITING_LLM_BASE_URL ?? "https://9router.dcloud.io.vn/v1").replace(/\/$/, ""),
    apiKey: process.env.WRITING_LLM_API_KEY ?? "",
    model: process.env.WRITING_LLM_MODEL ?? "cx/gpt-6-luna",
  };
}

class TruncatedError extends Error {}

/** Accepts a plain JSON completion or an SSE stream (9router may stream even with stream:false). */
function extractContent(raw: string): { content: string; truncated: boolean } {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    const body = JSON.parse(trimmed) as { choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }> };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("Model returned no text content.");
    return { content, truncated: body.choices?.[0]?.finish_reason === "length" };
  }
  let content = "";
  let truncated = false;
  for (const line of trimmed.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const event = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: unknown }; message?: { content?: unknown }; finish_reason?: unknown }> };
      const piece = event.choices?.[0]?.delta?.content ?? event.choices?.[0]?.message?.content;
      if (typeof piece === "string") content += piece;
      if (event.choices?.[0]?.finish_reason === "length") truncated = true;
    } catch { /* skip malformed event */ }
  }
  if (!content) throw new Error("Model returned an empty stream.");
  return { content, truncated };
}

function parseJson<T>(content: string): T {
  const jsonText = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const value: unknown = JSON.parse(jsonText);
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("Model JSON must be an object, not " + (Array.isArray(value) ? "an array" : value === null ? "null" : typeof value) + ".");
  return value as T;
}

const BACKOFF_MS = [500, 1500];
const MAX_RETRY_AFTER_MS = 5000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** WRITING_LLM_BACKOFF_SCALE=0 disables waiting (tests). */
const backoffScale = () => { const n = Number(process.env.WRITING_LLM_BACKOFF_SCALE ?? "1"); return Number.isFinite(n) && n >= 0 ? n : 1; };

function retryDelay(response: Response, attempt: number): number {
  const header = Number(response.headers.get("retry-after"));
  const base = Number.isFinite(header) && header > 0 ? Math.min(header * 1000, MAX_RETRY_AFTER_MS) : BACKOFF_MS[attempt] ?? 1500;
  return Math.min(base, MAX_RETRY_AFTER_MS) * backoffScale();
}

/** POST with small backoff on 429/5xx (2 retries). Other non-OK statuses fail immediately. */
async function post(url: string, init: Omit<RequestInit, "signal">): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
    if (response.ok) return response;
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= BACKOFF_MS.length) throw new Error(`LLM request failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
    await response.text().catch(() => "");
    await sleep(retryDelay(response, attempt));
  }
}

export async function askJson<T>(messages: ChatMessage[], opts: { temperature?: number; maxTokens?: number } = {}): Promise<{ data: T; model: string }> {
  const { baseUrl, apiKey, model } = llmConfig();
  if (!apiKey) throw new Error("WRITING_LLM_API_KEY is not set. Configure it in the MCP client's env (9router key).");
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await post(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, stream: false, temperature: opts.temperature ?? 0.2, max_tokens: opts.maxTokens ?? 4096, response_format: { type: "json_object" }, messages }),
    });
    try {
      const { content, truncated } = extractContent(await response.text());
      if (truncated) throw new TruncatedError("LLM response truncated (finish_reason \"length\"): the output hit the token limit. Use a shorter input or a smaller request.");
      return { data: parseJson<T>(content), model };
    } catch (error) {
      if (error instanceof TruncatedError) throw error;
      lastError = error;
    }
  }
  throw new Error(`Model did not return valid JSON (${lastError instanceof Error ? lastError.message : String(lastError)}).`);
}
