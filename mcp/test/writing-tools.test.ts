import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { callTool, connectClient, completion, jsonCompletion, startMockLlm } from "./helpers.js";

const mock = await startMockLlm();
let client: Client;
before(async () => { client = await connectClient(); });
after(async () => { await client.close(); await mock.close(); });
beforeEach(() => { mock.reset(); process.env.WRITING_LLM_API_KEY = "test-key"; });

const PARA = "The treatment improved scores by 12% (Smith, 2020). It may reflect practice effects. The the results were good.";

describe("evaluate_paragraph", () => {
  it("normalizes model output, anchors issues, sends context", async () => {
    mock.queue.push(jsonCompletion({
      dimensions: [
        { id: "sentence_structure", score: 3, confidence: 0.8, applicable: true, rationale: "ok" },
        { id: "flow_coherence", score: 4, confidence: 0.9, applicable: true, rationale: "ok" },
        { id: "precision", score: 2, confidence: 0.7, applicable: true, rationale: "ok" },
        { id: "conciseness", score: 3, confidence: 0.7, applicable: true, rationale: "ok" },
        { id: "academic_style", score: 3, confidence: 0.7, applicable: true, rationale: "ok" },
      ],
      confidence: 0.8, coverage: 0.9, contextLimited: false,
      issues: [
        { type: "repetition", severity: "high", quote: "The the", rationale: "dup word", suggestion: "The", confidence: 0.9 },
        { type: "ghost", severity: "low", quote: "NOT IN TEXT", rationale: "x", suggestion: "y", confidence: 0.5 },
      ],
    }));
    const r = await callTool(client, "evaluate_paragraph", { text: PARA, context: "Results, journal X" });
    assert.equal(r.isError, false);
    const ev = r.structured;
    assert.equal(ev.format, "writing-lab-evaluation");
    assert.equal(ev.model, "mock-model");
    assert.equal(ev.sourceText, PARA);
    assert.equal(ev.dimensionScores.length, 5);
    assert.equal(ev.dimensionScores[0].score, 75);
    assert.equal(ev.overallScore, Math.round((75 + 100 + 50 + 75 + 75) / 5));
    assert.equal(ev.issues.length, 1, "unanchorable quote must be dropped");
    assert.equal(ev.issues[0].start, PARA.indexOf("The the"));
    assert.equal(ev.issues[0].end, PARA.indexOf("The the") + 7);
    assert.equal(ev.issues[0].status, "candidate");
    assert.match(ev.sourceHash, /^[0-9a-f]{64}$/);
    const req = mock.requests[0]!.body;
    assert.equal(req.model, "mock-model");
    assert.deepEqual(req.response_format, { type: "json_object" });
    assert.deepEqual(req.messages.map((m: any) => m.role), ["system", "user"]);
    assert.match(req.messages[1].content, /Context \(do not evaluate/);
    assert.match(req.messages[1].content, /Results, journal X/);
    assert.ok(req.messages[1].content.includes(PARA));
  });

  it("overallScore is null when too few dimensions assessable", async () => {
    mock.queue.push(jsonCompletion({ dimensions: [{ id: "precision", score: 3, applicable: true }], coverage: 0.9, issues: [] }));
    const r = await callTool(client, "evaluate_paragraph", { text: PARA });
    assert.equal(r.structured.overallScore, null);
    assert.ok(!mock.requests[0]!.body.messages[1].content.includes("Context (do not evaluate"));
  });

  it("reports LLM failure as isError", async () => {
    mock.queue.push({ status: 500, body: "boom" });
    const r = await callTool(client, "evaluate_paragraph", { text: PARA });
    assert.equal(r.isError, true);
    assert.match(r.text, /LLM request failed: 500/);
  });

  it("missing API key is isError", async () => {
    process.env.WRITING_LLM_API_KEY = "";
    const r = await callTool(client, "evaluate_paragraph", { text: PARA });
    assert.equal(r.isError, true);
    assert.match(r.text, /WRITING_LLM_API_KEY/);
  });
});

describe("revise_paragraph", () => {
  const original = "Scores rose by 12% (Smith, 2020), which may reflect practice.";

  it("meaning check passes", async () => {
    mock.queue.push(jsonCompletion({ revisedText: "Scores rose by 12% (Smith, 2020), which may reflect practice effects.", rationale: "clarity" }));
    const r = await callTool(client, "revise_paragraph", { text: original, issues: ["vague"], instruction: "be precise" });
    assert.equal(r.isError, false);
    assert.equal(r.structured.passed, true);
    assert.equal(r.structured.warning, null);
    assert.equal(r.structured.meaningCheck.passed, true);
    assert.deepEqual(r.structured.unsupportedFacts, []);
    assert.equal(r.structured.rationale, "clarity");
    assert.equal(r.structured.model, "mock-model");
    assert.ok(r.structured.diff.some((d: any) => d.type === "added"));
    const req = mock.requests[0]!.body;
    assert.deepEqual(req.messages.map((m: any) => m.role), ["system", "user"]);
    assert.deepEqual(JSON.parse(req.messages[1].content), { sourceText: original, selectedIssues: ["vague"], instruction: "be precise" });
  });

  it("meaning check fails (lost number, citation, hedge; added number)", async () => {
    mock.queue.push(jsonCompletion({ revisedText: "Scores rose by 15%, reflecting practice.", rationale: "shorter" }));
    const r = await callTool(client, "revise_paragraph", { text: original });
    assert.equal(r.structured.passed, false);
    assert.equal(r.structured.meaningCheck.passed, false);
    assert.ok(r.structured.meaningCheck.missingEvidence.includes("12"));
    assert.ok(r.structured.meaningCheck.missingEvidence.includes("(Smith, 2020)"));
    assert.ok(r.structured.unsupportedFacts.includes("15"));
    assert.match(r.structured.warning, /MEANING CHECK FAILED/);
    const req = mock.requests[0]!.body;
    assert.deepEqual(JSON.parse(req.messages[1].content).selectedIssues, []);
  });

  it("empty revisedText is an error", async () => {
    mock.queue.push(jsonCompletion({ revisedText: "  ", rationale: "x" }));
    const r = await callTool(client, "revise_paragraph", { text: original });
    assert.equal(r.isError, true);
    assert.match(r.text, /no revisedText/);
  });
});

describe("draft_paragraph", () => {
  const evidence = "Mean score rose from 40 to 52 (Smith, 2020). Effects were not significant in controls.";

  it("maps claims to evidence quotes and flags unsupported facts", async () => {
    mock.queue.push(jsonCompletion({
      paragraph: "Scores rose from 40 to 52 (Smith, 2020) and by 99% overall.",
      claims: [
        { statement: "Scores rose", evidenceQuote: "Mean score rose from 40 to 52 (Smith, 2020)." },
        { statement: "Overall 99%", evidenceQuote: "A fabricated quote" },
        { statement: "No quote", evidenceQuote: "" },
        { evidenceQuote: "orphan" },
      ],
      unsupportedClaims: ["Overall 99%", 7],
    }));
    const r = await callTool(client, "draft_paragraph", { claim: "Scores rose", evidence, sectionType: "results" });
    assert.equal(r.isError, false);
    const s = r.structured;
    assert.deepEqual(s.claims.map((c: any) => c.quoteFoundInEvidence), [true, false, false]);
    assert.equal(s.claims.length, 3);
    assert.deepEqual(s.unsupportedClaims, ["Overall 99%"]);
    assert.deepEqual(s.unsupportedFacts, ["99"]);
    assert.equal(s.model, "mock-model");
    const req = mock.requests[0]!.body;
    assert.deepEqual(JSON.parse(req.messages[1].content), { claim: "Scores rose", evidence, audience: "Academic readers", purpose: "Results paragraph" });
    assert.ok(!req.messages[0].content.includes("Vietnamese"));
  });

  it("language=vi adds Vietnamese instruction; default purpose", async () => {
    mock.queue.push(jsonCompletion({ paragraph: "Điểm tăng 40.", claims: [], unsupportedClaims: [] }));
    const r = await callTool(client, "draft_paragraph", { claim: "c", evidence: "40", language: "vi", sectionType: "discussion" });
    assert.equal(r.isError, false);
    const req = mock.requests[0]!.body;
    assert.match(req.messages[0].content, /Vietnamese/);
    assert.equal(JSON.parse(req.messages[1].content).purpose, "Discussion paragraph");
    assert.deepEqual(r.structured.claims, []);
  });

  it("missing paragraph is an error", async () => {
    mock.queue.push(jsonCompletion({ claims: [] }));
    const r = await callTool(client, "draft_paragraph", { claim: "c", evidence: "e" });
    assert.equal(r.isError, true);
    assert.match(r.text, /no paragraph/);
  });
});

describe("outline_section", () => {
  it("returns model outline merged with sectionType/topic/model and CARS prompt", async () => {
    mock.queue.push(completion('```json\n' + JSON.stringify({ moves: [{ move: "establish_territory", purpose: "p", keyPoints: ["k"], citationsNeeded: ["[CITATION NEEDED] prior work"], suggestedWords: 100 }], gaps: ["g"], sectionType: "WRONG" }) + "\n```"));
    const r = await callTool(client, "outline_section", { topic: "Sleep and memory", sectionType: "introduction", notes: "n1", targetWords: 300 });
    assert.equal(r.isError, false);
    assert.equal(r.structured.sectionType, "introduction", "tool overrides model sectionType");
    assert.equal(r.structured.topic, "Sleep and memory");
    assert.equal(r.structured.model, "mock-model");
    assert.equal(r.structured.moves[0].move, "establish_territory");
    assert.deepEqual(r.structured.gaps, ["g"]);
    const req = mock.requests[0]!.body;
    assert.equal(req.temperature, 0.3);
    assert.deepEqual(req.messages.map((m: any) => m.role), ["system", "user"]);
    const u = req.messages[1].content as string;
    assert.match(u, /CARS model/);
    assert.match(u, /about 300 words/);
    assert.match(u, /Topic: Sleep and memory/);
    assert.match(u, /Notes:\nn1/);
  });

  it("no notes -> (none); no targetWords -> no distribution sentence", async () => {
    mock.queue.push(jsonCompletion({ moves: [] }));
    await callTool(client, "outline_section", { topic: "T", sectionType: "methods" });
    const u = mock.requests[0]!.body.messages[1].content as string;
    assert.match(u, /Notes:\n\(none\)/);
    assert.ok(!u.includes("Distribute about"));
  });

  it("rejects invalid sectionType at schema level", async () => {
    const r = await client.callTool({ name: "outline_section", arguments: { topic: "T", sectionType: "bogus" } }).catch((e) => ({ isError: true, e }));
    assert.equal(r.isError, true);
    assert.equal(mock.requests.length, 0);
  });
});
