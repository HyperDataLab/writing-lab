import { after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { askJson, llmConfig } from "../src/llm.js";
import { completion, jsonCompletion, startMockLlm } from "./helpers.js";

process.env.WRITING_LLM_BACKOFF_SCALE = "0";
const mock = await startMockLlm();
after(() => mock.close());
beforeEach(() => { mock.reset(); process.env.WRITING_LLM_API_KEY = "test-key"; });
const msgs = [{ role: "system" as const, content: "sys" }, { role: "user" as const, content: "hi" }];

describe("llm client", () => {
  it("llmConfig reads env and strips trailing slash", () => {
    process.env.WRITING_LLM_BASE_URL = mock.baseUrl + "/";
    assert.equal(llmConfig().baseUrl, mock.baseUrl);
    assert.equal(llmConfig().model, "mock-model");
    process.env.WRITING_LLM_BASE_URL = mock.baseUrl;
  });

  it("plain JSON completion + request body shape", async () => {
    mock.queue.push(jsonCompletion({ ok: true }));
    const { data, model } = await askJson<{ ok: boolean }>(msgs, { temperature: 0.7 });
    assert.deepEqual(data, { ok: true });
    assert.equal(model, "mock-model");
    assert.equal(mock.requests.length, 1);
    const r = mock.requests[0]!;
    assert.equal(r.method, "POST");
    assert.equal(r.url, "/v1/chat/completions");
    assert.equal(r.headers.authorization, "Bearer test-key");
    assert.equal(r.body.model, "mock-model");
    assert.equal(r.body.stream, false);
    assert.equal(r.body.temperature, 0.7);
    assert.deepEqual(r.body.response_format, { type: "json_object" });
    assert.deepEqual(r.body.messages.map((m: any) => m.role), ["system", "user"]);
  });

  it("default temperature is 0.2", async () => {
    mock.queue.push(jsonCompletion({}));
    await askJson(msgs);
    assert.equal(mock.requests[0]!.body.temperature, 0.2);
  });

  it("parses an SSE stream", async () => {
    const sse = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: '{"a":' } }] })}`, "",
      `data: ${JSON.stringify({ choices: [{ delta: { content: "1}" } }] })}`, "",
      "data: not-json", "", "data: [DONE]", "",
    ].join("\n");
    mock.queue.push({ body: sse, contentType: "text/event-stream" });
    assert.deepEqual((await askJson(msgs)).data, { a: 1 });
  });

  it("empty SSE stream is an error after retry", async () => {
    mock.queue.push({ body: "data: [DONE]\n", contentType: "text/event-stream" });
    await assert.rejects(askJson(msgs), /did not return valid JSON.*empty stream/);
    assert.equal(mock.requests.length, 2);
  });

  it("strips ```json fences", async () => {
    mock.queue.push(completion('```json\n{"x": 2}\n```'));
    assert.deepEqual((await askJson(msgs)).data, { x: 2 });
  });

  it("strips bare ``` fences", async () => {
    mock.queue.push(completion('```\n{"x": 3}\n```'));
    assert.deepEqual((await askJson(msgs)).data, { x: 3 });
  });

  it("retries once on invalid JSON then succeeds", async () => {
    mock.queue.push(completion("not json at all"), jsonCompletion({ good: 1 }));
    assert.deepEqual((await askJson(msgs)).data, { good: 1 });
    assert.equal(mock.requests.length, 2);
  });

  it("fails after two invalid JSON replies", async () => {
    mock.queue.push(completion("nope"));
    await assert.rejects(askJson(msgs), /Model did not return valid JSON/);
    assert.equal(mock.requests.length, 2);
  });

  it("errors when response has no text content", async () => {
    mock.queue.push({ body: JSON.stringify({ choices: [{ message: {} }] }) });
    await assert.rejects(askJson(msgs), /no text content/);
  });

  it("non-200 fails immediately without retry", async () => {
    mock.queue.push({ status: 401, body: "bad key" });
    await assert.rejects(askJson(msgs), /LLM request failed: 401 bad key/);
    assert.equal(mock.requests.length, 1);
  });

  it("4xx other than 429 is not retried (covered above); 5xx and 429 are retried", async () => {
    mock.queue.push({ status: 503, body: "busy" }, { status: 429, body: "slow" }, jsonCompletion({ ok: 1 }));
    assert.deepEqual((await askJson(msgs)).data, { ok: 1 });
    assert.equal(mock.requests.length, 3);
  });

  it("persistent 5xx fails after 2 retries (3 requests)", async () => {
    mock.queue.push({ status: 500, body: "boom" });
    await assert.rejects(askJson(msgs), /LLM request failed: 500 boom/);
    assert.equal(mock.requests.length, 3);
  });

  it("sends max_tokens (default 4096, overridable)", async () => {
    mock.queue.push(jsonCompletion({}));
    await askJson(msgs);
    assert.equal(mock.requests[0]!.body.max_tokens, 4096);
    await askJson(msgs, { maxTokens: 512 });
    assert.equal(mock.requests[1]!.body.max_tokens, 512);
  });

  it("finish_reason length gives a truncation error without retry", async () => {
    mock.queue.push({ body: JSON.stringify({ choices: [{ message: { content: '{"a":' }, finish_reason: "length" }] }) });
    await assert.rejects(askJson(msgs), /response truncated/);
    assert.equal(mock.requests.length, 1);
  });

  it("truncation is also detected in SSE streams", async () => {
    const sse = [`data: ${JSON.stringify({ choices: [{ delta: { content: '{"a":' }, finish_reason: "length" }] })}`, "", "data: [DONE]", ""].join("\n");
    mock.queue.push({ body: sse, contentType: "text/event-stream" });
    await assert.rejects(askJson(msgs), /response truncated/);
  });

  it("non-object JSON (array, string, null) is rejected", async () => {
    for (const content of ["[1,2]", '"text"', "null", "42"]) {
      mock.reset();
      mock.queue.push(completion(content));
      await assert.rejects(askJson(msgs), /must be an object/, content);
    }
  });

  it("missing key errors before any request", async () => {
    process.env.WRITING_LLM_API_KEY = "";
    await assert.rejects(askJson(msgs), /WRITING_LLM_API_KEY is not set/);
    assert.equal(mock.requests.length, 0);
  });
});
