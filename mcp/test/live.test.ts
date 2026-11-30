/** Live tests: skip (never fail) when the network/API is unreachable; LLM tests need WRITING_LLM_API_KEY. */
import { after, before, describe, it, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { callTool, connectClient, isNetworkIssue } from "./helpers.js";

// Capture the real key (if any) before anything else could touch env; never set OPENALEX_MAILTO.
const REAL_KEY = process.env.WRITING_LLM_API_KEY;
delete process.env.OPENALEX_MAILTO;

let client: Client;
before(async () => { client = await connectClient(); });
after(() => client.close());

/** Run `body`; on network/API trouble mark the test skipped instead of failing. */
async function live(t: TestContext, name: string, args: Record<string, unknown>, body: (r: Awaited<ReturnType<typeof callTool>>) => void) {
  const r = await callTool(client, name, args);
  if (r.isError && isNetworkIssue(new Error(r.text))) return t.skip(`network/API unavailable: ${r.text.slice(0, 120)}`);
  body(r);
}

describe("live OpenAlex / Crossref", { timeout: 60_000 }, () => {
  it("search_literature", async (t) => {
    await live(t, "search_literature", { query: "deep learning neural networks", limit: 3 }, (r) => {
      assert.equal(r.isError, false, r.text);
      assert.ok(r.structured.total > 0);
      assert.ok(r.structured.results.length > 0 && r.structured.results.length <= 3);
      assert.ok(r.structured.results[0].title);
      assert.ok(r.structured.results[0].citation);
    });
  });
  it("get_paper by DOI", async (t) => {
    await live(t, "get_paper", { idOrDoi: "10.1038/nature14539" }, (r) => {
      assert.equal(r.isError, false, r.text);
      assert.equal(r.structured.doi, "10.1038/nature14539");
      assert.match(r.structured.title, /deep learning/i);
      assert.equal(r.structured.year, 2015);
      assert.ok(r.structured.authors.some((a: string) => /LeCun/.test(a)));
    });
  });
  it("verify_reference verifies a real reference", async (t) => {
    await live(t, "verify_reference", { reference: "LeCun Y, Bengio Y, Hinton G. Deep learning. Nature. 2015;521:436-444.", doi: "10.1038/nature14539" }, (r) => {
      assert.equal(r.isError, false, r.text);
      assert.equal(r.structured.status, "verified");
    });
  });
  it("verify_reference flags a fabricated title", async (t) => {
    await live(t, "verify_reference", { reference: "Zzyzx Q. Quantum banana thermodynamics of imaginary llamas. J Nonexistent Stud. 2031;1:1-2." }, (r) => {
      assert.equal(r.isError, false, r.text);
      assert.notEqual(r.structured.status, "verified");
    });
  });
  it("format_citation live", async (t) => {
    await live(t, "format_citation", { idOrDoi: "10.1038/nature14539", style: "apa" }, (r) => {
      assert.equal(r.isError, false, r.text);
      assert.match(r.structured.citation, /LeCun/);
    });
  });
});

describe("live LLM", { timeout: 120_000, skip: REAL_KEY ? false : "WRITING_LLM_API_KEY not set" }, () => {
  it("check key restored and evaluate_paragraph returns a valid evaluation", async (t) => {
    process.env.WRITING_LLM_API_KEY = REAL_KEY;
    const r = await callTool(client, "evaluate_paragraph", { text: "Sleep deprivation impairs memory consolidation (Smith, 2020). However, effects vary by age." });
    if (r.isError && isNetworkIssue(new Error(r.text))) return t.skip(r.text.slice(0, 120));
    assert.equal(r.isError, false, r.text);
    assert.equal(r.structured.format, "writing-lab-evaluation");
    assert.equal(r.structured.dimensionScores.length, 5);
  });
  it("revise_paragraph returns revisedText and meaning check", async (t) => {
    const r = await callTool(client, "revise_paragraph", { text: "The results was good (Lee, 2019), and it may help 40 patients." });
    if (r.isError && isNetworkIssue(new Error(r.text))) return t.skip(r.text.slice(0, 120));
    assert.equal(r.isError, false, r.text);
    assert.ok(r.structured.revisedText);
    assert.equal(typeof r.structured.meaningCheck.passed, "boolean");
  });
});
