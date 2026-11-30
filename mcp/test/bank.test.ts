import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { HEDGING_LEVELS, MOVES, PHRASES, SECTIONS } from "../src/bank/phrases.js";
import { callTool, connectClient } from "./helpers.js";

let client: Client;
before(async () => { client = await connectClient(); });
after(() => client.close());

describe("server surface", () => {
  it("registers all tools", async () => {
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const n of ["evaluate_paragraph", "revise_paragraph", "draft_paragraph", "outline_section", "check_meaning", "find_phrases", "list_moves", "search_literature", "get_paper", "verify_reference", "format_citation"]) assert.ok(names.includes(n), `missing tool ${n}`);
  });
  it("every tool has a description and input schema", async () => {
    for (const t of (await client.listTools()).tools) { assert.ok(t.description, t.name); assert.equal(t.inputSchema.type, "object"); }
  });
});

describe("check_meaning (offline)", () => {
  it("passes for identical text", async () => {
    const r = await callTool(client, "check_meaning", { original: "Scores rose by 12% (Smith, 2020), which may reflect practice.", revised: "Scores rose by 12% (Smith, 2020), which may reflect practice." });
    assert.equal(r.structured.passed, true);
    assert.deepEqual(r.structured.unsupportedFacts, []);
    assert.ok(r.structured.diff.every((d: any) => d.type === "same"));
  });
  it("fails on lost/added numbers and lost hedge", async () => {
    const r = await callTool(client, "check_meaning", { original: "Scores rose by 12% (Smith, 2020), which may reflect practice.", revised: "Scores rose by 15%, reflecting practice." });
    assert.equal(r.structured.passed, false);
    assert.ok(r.structured.meaningCheck.missingEvidence.includes("12"));
    assert.ok(r.structured.meaningCheck.missingEvidence.includes("(Smith, 2020)"));
    assert.ok(r.structured.unsupportedFacts.includes("15"));
    assert.deepEqual(r.structured.meaningCheck.markersBefore, ["may"]);
    assert.deepEqual(r.structured.meaningCheck.markersAfter, []);
  });
  it("fails when negation is dropped", async () => {
    const r = await callTool(client, "check_meaning", { original: "The drug did not work.", revised: "The drug worked." });
    assert.equal(r.structured.passed, false);
  });
  it("fails on added negation, unit change, and citation author swap", async () => {
    const neg = await callTool(client, "check_meaning", { original: "The drug improved scores.", revised: "The drug did not improve scores." });
    assert.equal(neg.structured.passed, false);
    assert.equal(neg.structured.meaningCheck.addedNegation, true);
    const unit = await callTool(client, "check_meaning", { original: "Dose was 20mg (Smith & Jones, 2020).", revised: "Dose was 25mg (Smith & Jones, 2020)." });
    assert.equal(unit.structured.passed, false);
    const swap = await callTool(client, "check_meaning", { original: "Large (Smith & Jones, 2020).", revised: "Large (Jones & Smith, 2020)." });
    assert.equal(swap.structured.passed, false);
    const ok = await callTool(client, "check_meaning", { original: "Large (Nguyen và cộng sự, 2020), suggests a link.", revised: "Nguyen et al. (2020) indicates a link, large." });
    assert.equal(ok.structured.passed, true);
  });
  it("hedge marker comparison is case-insensitive", async () => {
    const r = await callTool(client, "check_meaning", { original: "It May work.", revised: "It may work." });
    assert.equal(r.structured.passed, true);
  });
});

describe("find_phrases / list_moves", () => {
  it("bank data is internally consistent", () => {
    assert.ok(PHRASES.length > 0);
    const ids = new Set(PHRASES.map((p) => p.id));
    assert.equal(ids.size, PHRASES.length, "phrase ids unique");
    for (const p of PHRASES) {
      assert.ok(SECTIONS.includes(p.section), p.id);
      assert.ok(HEDGING_LEVELS.includes(p.hedgingLevel), p.id);
      assert.ok(MOVES.some((m) => m.section === p.section && m.move === p.move), `${p.id} has no matching move`);
    }
  });
  it("filters by section and respects limit", async () => {
    const r = await callTool(client, "find_phrases", { section: "introduction", limit: 3 });
    assert.ok(r.structured.returned <= 3);
    assert.equal(r.structured.total, PHRASES.filter((p) => p.section === "introduction").length);
    assert.ok(r.structured.phrases.every((p: any) => p.section === "introduction"));
  });
  it("default limit is 15", async () => {
    const r = await callTool(client, "find_phrases", {});
    assert.equal(r.structured.returned, Math.min(15, PHRASES.length));
    assert.equal(r.structured.total, PHRASES.length);
  });
  it("filters by move and hedgingLevel", async () => {
    const m = MOVES[0]!;
    const r = await callTool(client, "find_phrases", { section: m.section, move: m.move, limit: 200 });
    assert.ok(r.structured.phrases.every((p: any) => p.move === m.move && p.section === m.section));
    const h = await callTool(client, "find_phrases", { hedgingLevel: "high", limit: 200 });
    assert.ok(h.structured.phrases.every((p: any) => p.hedgingLevel === "high"));
  });
  it("keyword query matches and ranks; nonsense query returns none", async () => {
    const some = PHRASES.find((p) => p.function.split(/\s+/)[0]);
    const word = some!.function.split(/\s+/)[0]!.toLowerCase();
    const r = await callTool(client, "find_phrases", { query: word, limit: 200 });
    assert.ok(r.structured.total >= 1);
    const none = await callTool(client, "find_phrases", { query: "zzzqqxxnonexistent" });
    assert.equal(none.structured.total, 0);
    assert.deepEqual(none.structured.phrases, []);
  });
  it("rejects invalid section", async () => {
    const r = await client.callTool({ name: "find_phrases", arguments: { section: "nope" } }).catch(() => ({ isError: true }));
    assert.equal(r.isError, true);
  });
  it("list_moves lists all and per-section with counts", async () => {
    const all = await callTool(client, "list_moves", {});
    assert.equal(all.structured.moves.length, MOVES.length);
    const intro = await callTool(client, "list_moves", { section: "introduction" });
    assert.ok(intro.structured.moves.length > 0);
    for (const m of intro.structured.moves) {
      assert.equal(m.section, "introduction");
      assert.equal(m.count, PHRASES.filter((p) => p.section === "introduction" && p.move === m.move).length);
    }
    assert.ok(intro.structured.moves.some((m: any) => m.move === "establish_niche"));
  });
});

describe("resources and prompts", () => {
  it("lists static resource and per-section resources", async () => {
    const uris = (await client.listResources()).resources.map((r) => r.uri);
    assert.ok(uris.includes("writing-bank://sections"));
    for (const s of SECTIONS) assert.ok(uris.includes(`writing-bank://section/${s}`), s);
  });
  it("reads sections summary", async () => {
    const res = await client.readResource({ uri: "writing-bank://sections" });
    const body = JSON.parse((res.contents[0] as { text: string }).text);
    assert.equal(body.length, SECTIONS.length);
    assert.equal(body[0].uri, `writing-bank://section/${body[0].section}`);
  });
  it("reads one section; unknown section errors", async () => {
    const res = await client.readResource({ uri: "writing-bank://section/methods" });
    const body = JSON.parse((res.contents[0] as { text: string }).text);
    assert.equal(body.section, "methods");
    assert.ok(body.phrases.every((p: any) => p.section === "methods"));
    await assert.rejects(client.readResource({ uri: "writing-bank://section/bogus" }), /Unknown section/);
  });
  it("lists prompts and renders them", async () => {
    const names = (await client.listPrompts()).prompts.map((p) => p.name).sort();
    assert.deepEqual(names, ["write_discussion", "write_introduction"]);
    const intro = await client.getPrompt({ name: "write_introduction", arguments: { topic: "TOPIC_X", gap: "GAP_Y", contribution: "CONTRIB_Z" } });
    const text = (intro.messages[0]!.content as { text: string }).text;
    for (const s of ["TOPIC_X", "GAP_Y", "CONTRIB_Z", "outline_section", "verify_reference"]) assert.ok(text.includes(s), s);
    const disc = await client.getPrompt({ name: "write_discussion", arguments: { mainFinding: "F1", priorWork: "P1", limitations: "L1" } });
    const dt = (disc.messages[0]!.content as { text: string }).text;
    for (const s of ["F1", "P1", "L1", 'section: "discussion"']) assert.ok(dt.includes(s), s);
  });
});
