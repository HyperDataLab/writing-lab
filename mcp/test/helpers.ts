import http from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";

export type MockReply = { status?: number; body?: string; contentType?: string };
export type RecordedRequest = { method?: string; url?: string; headers: http.IncomingHttpHeaders; body: any };

/** OpenAI-compatible chat completion body whose message content is `content`. */
export const completion = (content: string): MockReply => ({ body: JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }) });
/** Completion whose content is the JSON serialisation of `value`. */
export const jsonCompletion = (value: unknown): MockReply => completion(JSON.stringify(value));

export interface MockLlm { baseUrl: string; requests: RecordedRequest[]; queue: MockReply[]; reset(): void; close(): Promise<void> }

/** Local mock of an OpenAI-compatible server. Replies are taken from `queue` in order (last one repeats). Also points the env vars at it. */
export async function startMockLlm(): Promise<MockLlm> {
  const requests: RecordedRequest[] = [];
  const queue: MockReply[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      let body: any = raw;
      try { body = JSON.parse(raw); } catch { /* keep raw */ }
      requests.push({ method: req.method, url: req.url, headers: req.headers, body });
      const reply = (queue.length > 1 ? queue.shift() : queue[0]) ?? { status: 500, body: "mock queue empty" };
      res.writeHead(reply.status ?? 200, { "Content-Type": reply.contentType ?? "application/json" });
      res.end(reply.body ?? "");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  process.env.WRITING_LLM_BASE_URL = baseUrl;
  process.env.WRITING_LLM_API_KEY = "test-key";
  process.env.WRITING_LLM_MODEL = "mock-model";
  return {
    baseUrl, requests, queue,
    reset() { requests.length = 0; queue.length = 0; },
    close: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

export async function connectClient() {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return client;
}

export async function callTool(client: Client, name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  return { isError: result.isError === true, structured: result.structuredContent as any, text: (result.content as Array<{ text?: string }>)?.[0]?.text ?? "" };
}

/** Run a fetch-hitting test body; skip on network/API failure. */
export function isNetworkIssue(error: unknown) {
  const msg = error instanceof Error ? `${error.name} ${error.message} ${String((error as any).cause ?? "")}` : String(error);
  return /fetch failed|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|timeout|aborted|responded (4\d\d|5\d\d)/i.test(msg);
}
