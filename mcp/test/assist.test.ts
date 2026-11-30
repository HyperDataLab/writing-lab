import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { MOVES } from "../src/bank/phrases.js";
import { callTool, connectClient, jsonCompletion, startMockLlm } from "./helpers.js";

const mock = await startMockLlm();
let client: Client;
before(async () => { client = await connectClient(); });
after(async () => { await client.close(); await mock.close(); });
beforeEach(() => { mock.reset(); process.env.WRITING_LLM_API_KEY = "test-key"; });

const rejects = async (name: string, args: Record<string, unknown>) => {
  const r = await client.callTool({ name, arguments: args }).catch(() => ({ isError: true }));
  assert.equal(r.isError, true, `${name} should reject ${JSON.stringify(args)}`);
  assert.equal(mock.requests.length, 0, "no LLM call on schema rejection");
};
const user = () => mock.requests[0]!.body.messages[1].content as string;
const system = () => mock.requests[0]!.body.messages[0].content as string;

describe("assist tools are registered", () => {
  it("lists the five tools", async () => {
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const n of ["paraphrase_text", "translate_academic", "abstract_from_sections", "review_manuscript", "suggest_title"]) assert.ok(names.includes(n), n);
  });
});

describe("paraphrase_text", () => {
  const src = "Scores rose by 12% (Smith, 2020), which may reflect practice.";
  it("passes when numbers, citation and hedge survive", async () => {
    mock.queue.push(jsonCompletion({ rewrittenText: "Scores rose by 12% (Smith, 2020); this may reflect practice.", rationale: "clearer" }));
    const r = await callTool(client, "paraphrase_text", { text: src, mode: "clarify", context: "Results", language: "vi" });
    assert.equal(r.isError, false);
    assert.equal(r.structured.passed, true);
    assert.equal(r.structured.warning, null);
    assert.equal(r.structured.mode, "clarify");
    assert.equal(r.structured.rationale, "clearer");
    assert.ok(r.structured.diff.some((d: any) => d.type !== "same"));
    assert.ok(r.structured.notice);
    const req = mock.requests[0]!.body;
    assert.deepEqual(req.messages.map((m: any) => m.role), ["system", "user"]);
    assert.deepEqual(req.response_format, { type: "json_object" });
    assert.deepEqual(JSON.parse(user()), { mode: "clarify", context: "Results", sourceText: src });
    assert.match(system(), /NOT a way to evade plagiarism/);
    assert.match(system(), /Never invent facts/);
    assert.match(system(), /Write all explanatory output in Vietnamese/);
  });
  it("fails when number/citation/hedge lost or number added", async () => {
    mock.queue.push(jsonCompletion({ rewrittenText: "Scores rose by 15%, reflecting practice.", rationale: "x" }));
    const r = await callTool(client, "paraphrase_text", { text: src, mode: "concise" });
    assert.equal(r.structured.passed, false);
    assert.ok(r.structured.meaningCheck.missingEvidence.includes("12"));
    assert.ok(r.structured.unsupportedFacts.includes("15"));
    assert.match(r.structured.warning, /MEANING CHECK FAILED/);
    assert.ok(!/explanatory output/.test(system()));
  });
  it("empty rewrittenText is an error", async () => {
    mock.queue.push(jsonCompletion({ rewrittenText: " " }));
    const r = await callTool(client, "paraphrase_text", { text: src, mode: "formal" });
    assert.equal(r.isError, true);
    assert.match(r.text, /no rewrittenText/);
  });
  it("schema rejections", async () => {
    await rejects("paraphrase_text", { text: src, mode: "evade" });
    await rejects("paraphrase_text", { text: src });
    await rejects("paraphrase_text", { text: "", mode: "clarify" });
  });
  it("LLM failure is isError", async () => {
    mock.queue.push({ status: 500, body: "boom" });
    const r = await callTool(client, "paraphrase_text", { text: src, mode: "simplify" });
    assert.equal(r.isError, true);
  });
});

describe("translate_academic", () => {
  it("vi-en pass: decimal comma tolerated, glossary cleaned, notes filtered", async () => {
    mock.queue.push(jsonCompletion({
      translation: "The mean was 3.5 mg (Nguyen, 2021) in 120 patients.",
      glossary: [{ source: "bệnh nhân", target: "patients" }, { source: "x" }, null],
      notes: ["ok", 3],
    }));
    const r = await callTool(client, "translate_academic", { text: "Giá trị trung bình là 3,5 mg (Nguyen, 2021) ở 120 bệnh nhân.", direction: "vi-en", field: "pharmacology" });
    assert.equal(r.isError, false);
    assert.equal(r.structured.numberCitationCheck.passed, true);
    assert.equal(r.structured.warning, null);
    assert.deepEqual(r.structured.glossary, [{ source: "bệnh nhân", target: "patients" }]);
    assert.deepEqual(r.structured.notes, ["ok"]);
    assert.equal(r.structured.direction, "vi-en");
    assert.deepEqual(JSON.parse(user()), { from: "Vietnamese", to: "English", field: "pharmacology", text: "Giá trị trung bình là 3,5 mg (Nguyen, 2021) ở 120 bệnh nhân." });
    assert.match(system(), /Preserve every number/);
  });
  it("en-vi direction in request", async () => {
    mock.queue.push(jsonCompletion({ translation: "Có 5 mẫu." }));
    await callTool(client, "translate_academic", { text: "There were 5 samples.", direction: "en-vi" });
    const u = JSON.parse(user());
    assert.equal(u.from, "English"); assert.equal(u.to, "Vietnamese"); assert.equal(u.field, "");
  });
  it("fails when a number is lost/changed and citation is dropped", async () => {
    mock.queue.push(jsonCompletion({ translation: "Trung bình là 4 mg." }));
    const r = await callTool(client, "translate_academic", { text: "The mean was 3.5 mg (Lee, 2020).", direction: "en-vi" });
    assert.equal(r.structured.numberCitationCheck.passed, false);
    assert.ok(r.structured.numberCitationCheck.missingInTranslation.includes("3.5"));
    assert.ok(r.structured.numberCitationCheck.missingInTranslation.includes("(Lee, 2020)"));
    assert.ok(r.structured.numberCitationCheck.addedInTranslation.includes("4"));
    assert.match(r.structured.warning, /NUMBER\/CITATION CHECK FAILED/);
  });
  it("hedging loss alone does not fail (English markers not checked)", async () => {
    mock.queue.push(jsonCompletion({ translation: "Điều này có thể do luyện tập." }));
    const r = await callTool(client, "translate_academic", { text: "This may reflect practice.", direction: "en-vi" });
    assert.equal(r.structured.numberCitationCheck.passed, true);
  });
  it("empty translation errors; schema rejections", async () => {
    mock.queue.push(jsonCompletion({ translation: "" }));
    assert.equal((await callTool(client, "translate_academic", { text: "x", direction: "en-vi" })).isError, true);
    mock.reset();
    await rejects("translate_academic", { text: "x", direction: "fr-en" });
    await rejects("translate_academic", { text: "x" });
  });
});

describe("abstract_from_sections", () => {
  const sections = { introduction: "Sleep matters.", methods: "We enrolled 40 adults.", results: "Memory improved by 12% (Smith, 2020)." };
  it("unstructured pass with defaults and word count", async () => {
    mock.queue.push(jsonCompletion({ abstract: "We enrolled 40 adults. Memory improved by 12% (Smith, 2020).", missing: ["conclusion", 5] }));
    const r = await callTool(client, "abstract_from_sections", sections);
    assert.equal(r.isError, false);
    const s = r.structured;
    assert.equal(s.format, "unstructured");
    assert.equal(s.maxWords, 250);
    assert.equal(s.wordCount, 10);
    assert.equal(s.withinLimit, true);
    assert.equal(s.passed, true);
    assert.equal(s.warning, null);
    assert.deepEqual(s.missing, ["conclusion"]);
    assert.ok(!("parts" in s));
    assert.equal(mock.requests[0]!.body.temperature, 0.2);
    assert.match(user(), /unstructured abstract of at most 250 words in English/);
    assert.match(user(), /INTRODUCTION:\nSleep matters\./);
    assert.match(user(), /METHODS:\nWe enrolled 40 adults\./);
    assert.ok(!user().includes("DISCUSSION:"), "absent sections omitted");
    assert.match(system(), /strictly from the supplied section texts/);
  });
  it("structured format builds labelled parts, drops empty ones; vi language", async () => {
    mock.queue.push(jsonCompletion({ parts: [{ label: "Methods", text: "We enrolled 40 adults." }, { label: "Results", text: "" }, { label: "Conclusion", text: "Sleep may help." }], missing: [] }));
    const r = await callTool(client, "abstract_from_sections", { ...sections, format: "structured", maxWords: 100, language: "vi" });
    assert.equal(r.structured.abstract, "Methods: We enrolled 40 adults.\nConclusion: Sleep may help.");
    assert.equal(r.structured.parts.length, 2);
    assert.match(user(), /structured abstract of at most 100 words in Vietnamese/);
    assert.match(user(), /"parts"/);
  });
  it("flags fabricated numbers/citations", async () => {
    mock.queue.push(jsonCompletion({ abstract: "Memory improved by 99% (Jones, 2019)." }));
    const r = await callTool(client, "abstract_from_sections", sections);
    assert.equal(r.structured.passed, false);
    assert.ok(r.structured.unsupportedFacts.includes("99"));
    assert.ok(r.structured.unsupportedFacts.includes("(Jones, 2019)"));
    assert.match(r.structured.warning, /not in the supplied sections/);
  });
  it("flags word limit exceeded", async () => {
    mock.queue.push(jsonCompletion({ abstract: Array.from({ length: 60 }, () => "word").join(" ") }));
    const r = await callTool(client, "abstract_from_sections", { ...sections, maxWords: 50 });
    assert.equal(r.structured.wordCount, 60);
    assert.equal(r.structured.withinLimit, false);
    assert.equal(r.structured.passed, false);
    assert.equal(r.structured.warning, "Abstract exceeds the word limit.");
  });
  it("structured with no parts falls back to abstract string", async () => {
    mock.queue.push(jsonCompletion({ abstract: "Fallback text." }));
    const r = await callTool(client, "abstract_from_sections", { ...sections, format: "structured" });
    assert.equal(r.structured.abstract, "Fallback text.");
    assert.deepEqual(r.structured.parts, []);
  });
  it("no sections / blank sections / empty model abstract -> isError", async () => {
    let r = await callTool(client, "abstract_from_sections", {});
    assert.equal(r.isError, true); assert.match(r.text, /at least one section/);
    r = await callTool(client, "abstract_from_sections", { methods: "   " });
    assert.equal(r.isError, true);
    assert.equal(mock.requests.length, 0);
    mock.queue.push(jsonCompletion({ abstract: "" }));
    r = await callTool(client, "abstract_from_sections", sections);
    assert.match(r.text, /no abstract/);
  });
  it("schema rejections on maxWords/format", async () => {
    await rejects("abstract_from_sections", { ...sections, maxWords: 10 });
    await rejects("abstract_from_sections", { ...sections, maxWords: 601 });
    await rejects("abstract_from_sections", { ...sections, format: "bullets" });
  });
});

describe("review_manuscript", () => {
  const text = "Introduction\nSleep is important for memory.\nWe  enrolled 40 adults\nin a trial. Results were significant.";
  const introMoves = MOVES.filter((m) => m.section === "introduction");

  it("anchors quotes (exact, whitespace-insensitive, case-insensitive) and flags unanchored", async () => {
    mock.queue.push(jsonCompletion({
      summary: "Thin.",
      majorIssues: [
        { issue: "A", quote: "Sleep is important for memory.", why: "w", direction: "d" },
        { issue: "B", quote: "we enrolled 40 adults in a trial", why: "w2", direction: "d2" },
        { issue: "", quote: "Sleep" },
      ],
      minorIssues: [{ issue: "C", quote: "Results were SIGNIFICANT", why: "", direction: "" }, { issue: "D", quote: "never appears in text" }, { issue: "E", quote: "" }],
      questions: ["Why?", 4],
    }));
    const r = await callTool(client, "review_manuscript", { text, context: "Journal X" });
    assert.equal(r.isError, false);
    const s = r.structured;
    assert.equal(s.sectionType, "full_draft");
    assert.equal(s.summary, "Thin.");
    assert.equal(s.majorIssues.length, 2, "issue without text dropped");
    assert.deepEqual([s.majorIssues[0].anchored, s.majorIssues[0].offset], [true, text.indexOf("Sleep is important")]);
    assert.equal(s.majorIssues[1].anchored, true);
    assert.equal(s.majorIssues[1].offset, text.indexOf("We  enrolled"));
    assert.equal(s.minorIssues[0].anchored, true);
    assert.equal(s.minorIssues[0].offset, text.indexOf("Results were"));
    assert.equal(s.minorIssues[1].anchored, false);
    assert.ok(!("offset" in s.minorIssues[1]));
    assert.equal(s.minorIssues[2].anchored, false, "empty quote is unanchored");
    assert.equal(s.unanchoredIssues, 2);
    assert.deepEqual(s.questions, ["Why?"]);
    assert.match(user(), /Review this manuscript draft\. Context: Journal X\./);
    assert.ok(user().endsWith(`TEXT:\n${text}`));
    assert.match(system(), /NEVER rewrite/);
    assert.equal(mock.requests[0]!.body.temperature, 0.3);
  });

  it("checklist: verifies evidence quotes, counts absent when unverifiable; one entry per expected move", async () => {
    const [m0, m1, m2] = introMoves;
    mock.queue.push(jsonCompletion({
      checklist: [
        { move: `introduction/${m0!.move}`, present: true, quote: "Sleep is important for memory." },
        { move: `introduction/${m1!.move}`, present: true, quote: "fabricated evidence" },
        { move: `introduction/${m2!.move}`, present: false, quote: "" },
        { move: "introduction/not_a_move", present: true, quote: "Sleep" },
      ],
    }));
    const r = await callTool(client, "review_manuscript", { text, sectionType: "introduction", language: "vi" });
    const s = r.structured;
    assert.equal(s.sectionType, "introduction");
    assert.equal(s.checklist.length, introMoves.length);
    assert.deepEqual(s.checklist.map((c: any) => c.move), introMoves.map((m) => `introduction/${m.move}`));
    assert.equal(s.checklist[0].present, true);
    assert.equal(s.checklist[0].evidenceQuote, "Sleep is important for memory.");
    assert.equal(s.checklist[1].present, false);
    assert.match(s.checklist[1].note, /not found in the text/);
    assert.equal(s.checklist[2].present, false);
    assert.ok(!("note" in s.checklist[2]));
    assert.deepEqual(s.checklistScore, { present: 1, expected: introMoves.length, percent: Math.round(100 / introMoves.length) });
    assert.match(user(), /Review this introduction section\./);
    assert.ok(user().includes(`introduction/${m0!.move}: ${m0!.description}`));
    assert.ok(!user().includes("methods/"), "only that section's moves listed");
    assert.match(system(), /explanatory output in Vietnamese/);
  });

  it("full_draft expects every move; empty model reply yields zero score", async () => {
    mock.queue.push(jsonCompletion({}));
    const r = await callTool(client, "review_manuscript", { text });
    assert.equal(r.structured.checklist.length, MOVES.length);
    assert.deepEqual(r.structured.checklistScore, { present: 0, expected: MOVES.length, percent: 0 });
    assert.deepEqual(r.structured.majorIssues, []);
    assert.equal(r.structured.unanchoredIssues, 0);
  });

  it("schema rejections and LLM failure", async () => {
    await rejects("review_manuscript", { text, sectionType: "appendix" });
    await rejects("review_manuscript", { text: "" });
    mock.queue.push({ status: 502, body: "bad gateway" });
    const r = await callTool(client, "review_manuscript", { text });
    assert.equal(r.isError, true);
    assert.match(r.text, /502/);
  });

  it("regex metacharacters in quotes are matched literally", async () => {
    const t = "Effect size (d = 0.5) [95% CI] was $5 + 3*2.";
    mock.queue.push(jsonCompletion({ majorIssues: [{ issue: "i", quote: "(d = 0.5) [95% CI] was $5 + 3*2." }] }));
    const r = await callTool(client, "review_manuscript", { text: t });
    assert.equal(r.structured.majorIssues[0].anchored, true);
    assert.equal(r.structured.majorIssues[0].offset, t.indexOf("(d"));
  });
});

describe("suggest_title", () => {
  const abstract = "We enrolled 40 adults to test whether sleep improves memory. Memory improved by 12%.";
  it("types, keyword inSource, word counts, number flags, default count 4", async () => {
    mock.queue.push(jsonCompletion({ titles: [
      { title: "Sleep and memory in 40 adults", type: "descriptive", keywords: ["sleep", "Memory", "dreams"] },
      { title: "Sleep improves memory by 30%", type: "declarative", keywords: [] },
      { title: "Does sleep improve memory?", type: "bogus", keywords: ["sleep"] },
      { title: "", type: "question" },
      { title: "A fifth option here", type: "descriptive" },
    ] }));
    const r = await callTool(client, "suggest_title", { abstract });
    assert.equal(r.isError, false);
    const t = r.structured.titles;
    assert.equal(t.length, 4, "sliced to count");
    assert.deepEqual(t[0].keywords, [{ keyword: "sleep", inSource: true }, { keyword: "Memory", inSource: true }, { keyword: "dreams", inSource: false }]);
    assert.equal(t[0].wordCount, 6);
    assert.deepEqual(t[0].unsupportedFacts, []);
    assert.deepEqual(t[1].unsupportedFacts, ["30"]);
    assert.equal(t[2].type, "question", "invalid type inferred from trailing ?");
    assert.equal(t[3].title, "A fifth option here");
    assert.ok(!("warning" in t[0]));
    assert.match(user(), /Propose 4 different titles in English\./);
    assert.ok(!user().includes("at most"), "no maxWords clause");
    assert.ok(user().endsWith(`ABSTRACT:\n${abstract}`));
    assert.equal(mock.requests[0]!.body.temperature, 0.5);
    assert.match(system(), /do not overstate certainty/);
  });
  it("maxWords warning, count and vi in prompt, invalid type defaults to descriptive", async () => {
    mock.queue.push(jsonCompletion({ titles: [{ title: "One two three four five six seven", type: "x" }] }));
    const r = await callTool(client, "suggest_title", { abstract, count: 3, language: "vi", maxWords: 5 });
    assert.equal(r.structured.titles[0].warning, "Exceeds maxWords.");
    assert.equal(r.structured.titles[0].type, "descriptive");
    assert.match(user(), /Propose 3 different titles in Vietnamese, each at most 5 words\./);
  });
  it("no titles -> error; schema rejections", async () => {
    mock.queue.push(jsonCompletion({ titles: [{ title: "" }] }));
    const r = await callTool(client, "suggest_title", { abstract });
    assert.equal(r.isError, true);
    assert.match(r.text, /no titles/);
    mock.reset();
    await rejects("suggest_title", { abstract, count: 2 });
    await rejects("suggest_title", { abstract, count: 6 });
    await rejects("suggest_title", { abstract, maxWords: 4 });
    await rejects("suggest_title", { abstract: "" });
  });
});
