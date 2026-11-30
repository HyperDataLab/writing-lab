/** OpenAI-compatible chat client (9router by default), shared by all LLM-backed tools. Never write to stdout here. */
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function llmConfig() {
  return {
    baseUrl: (process.env.WRITING_LLM_BASE_URL ?? "https://9router.dcloud.io.vn/v1").replace(/\/$/, ""),
    apiKey: process.env.WRITING_LLM_API_KEY ?? "",
    model: process.env.WRITING_LLM_MODEL ?? "cx/gpt-6-luna",
  };
}

/** Accepts a plain JSON completion or an SSE stream (9router may stream even with stream:false). */
function extractContent(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    const body = JSON.parse(trimmed) as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("Model returned no text content.");
    return content;
  }
  let content = "";
  for (const line of trimmed.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const event = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: unknown }; message?: { content?: unknown } }> };
      const piece = event.choices?.[0]?.delta?.content ?? event.choices?.[0]?.message?.content;
      if (typeof piece === "string") content += piece;
    } catch { /* skip malformed event */ }
  }
  if (!content) throw new Error("Model returned an empty stream.");
  return content;
}

function parseJson<T>(content: string): T {
  const jsonText = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(jsonText) as T;
}

export async function askJson<T>(messages: ChatMessage[], opts: { temperature?: number } = {}): Promise<{ data: T; model: string }> {
  const { baseUrl, apiKey, model } = llmConfig();
  if (!apiKey) throw new Error("WRITING_LLM_API_KEY is not set. Configure it in the MCP client's env (9router key).");
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(90_000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, stream: false, temperature: opts.temperature ?? 0.2, response_format: { type: "json_object" }, messages }),
    });
    if (!response.ok) throw new Error(`LLM request failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
    try { return { data: parseJson<T>(extractContent(await response.text())), model }; }
    catch (error) { lastError = error; }
  }
  throw new Error(`Model did not return valid JSON (${lastError instanceof Error ? lastError.message : String(lastError)}).`);
}
