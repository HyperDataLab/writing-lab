import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/** Each tool module exports `register(server)` and adds its tools/resources/prompts. */
export type Registrar = (server: McpServer) => void;

export function jsonResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }], structuredContent: (value !== null && typeof value === "object" && !Array.isArray(value) ? value : { result: value }) as Record<string, unknown> };
}
export function errorResult(error: unknown) {
  return { isError: true, content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }] };
}
