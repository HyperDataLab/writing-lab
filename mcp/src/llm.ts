/** OpenAI-compatible chat client (9router by default), shared by all LLM-backed tools. */
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function llmConfig() {
  return {
    baseUrl: (process.env.WRITING_LLM_BASE_URL ?? "https://9router.dcloud.io.vn/v1").replace(/\/$/, ""),
    apiKey: process.env.WRITING_LLM_API_KEY ?? "",
    model: process.env.WRITING_LLM_MODEL ?? "cx/gpt-6-luna",
  };
}

export async function askJson<T>(messages: ChatMessage[], opts: { temperature?: number } = {}): Promise<{ data: T; model: string }> {
  const { baseUrl, apiKey, model } = llmConfig();
  if (!apiKey) throw new Error("WRITING_LLM_API_KEY is not set.");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, stream: false, temperature: opts.temperature ?? 0.2, response_format: { type: "json_object" }, messages }),
  });
  if (!response.ok) throw new Error(`LLM request failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Model returned no text content.");
  const jsonText = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return { data: JSON.parse(jsonText) as T, model }; }
  catch { throw new Error("Model did not return valid JSON."); }
}
