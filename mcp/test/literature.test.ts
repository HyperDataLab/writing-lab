import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatCitation, getPaper, jaccard, reconstructAbstract, verifyReference, type Paper } from "../src/tools/literature.js";
import { callTool, connectClient } from "./helpers.js";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

type Route = (url: URL) => { status?: number; json?: unknown } | undefined;
function stubFetch(route: Route) {
  const calls: URL[] = [];
  globalThis.fetch = (async (input: any) => {
    const url = new URL(String(input));
    calls.push(url);
    const r = route(url) ?? { status: 404 };
    return new Response(r.json === undefined ? "" : JSON.stringify(r.json), { status: r.status ?? 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

const base: Omit<Paper, "citation"> = {
  id: "W1", doi: "10.1038/nature14539", title: "Deep learning", authors: ["Yann LeCun", "Yoshua Bengio", "Geoffrey E. Hinton"],
  year: 2015, venue: "Nature", volume: "521", issue: "7553", pages: "436-444", citedBy: 1, openAccessUrl: null, abstract: null,
};
const WORK = {
  id: "https://openalex.org/W2919115771", doi: "https://doi.org/10.1038/NATURE14539", title: "Deep learning", publication_year: 2015,
  authorships: base.authors.map((display_name) => ({ author: { display_name } })),
  primary_location: { source: { display_name: "Nature" } }, biblio: { volume: "521", issue: "7553", first_page: "436", last_page: "444" },
  cited_by_count: 100, open_access: { oa_url: "https://example.org/oa.pdf" }, referenced_works_count: 42,
  abstract_inverted_index: { Deep: [0], learning: [1], allows: [2], models: [3] }, topics: [{ display_name: "AI" }],
};

describe("reconstructAbstract", () => {
  it("rebuilds word order from inverted index", () => {
    assert.equal(reconstructAbstract({ world: [1, 3], hello: [0], again: [2] }), "hello world again world");
  });
  it("null/undefined/empty -> null", () => {
    assert.equal(reconstructAbstract(null), null);
    assert.equal(reconstructAbstract(undefined), null);
    assert.equal(reconstructAbstract({}), null);
  });
  it("truncates with ellipsis past max", () => {
    const out = reconstructAbstract({ aaaa: [0], bbbb: [1], cccc: [2] }, 7)!;
    assert.equal(out, "aaaa bb…");
    assert.ok(out.endsWith("…"));
  });
  it("tolerates sparse positions", () => {
    assert.equal(reconstructAbstract({ a: [0], b: [3] }), "a b");
  });
});

describe("formatCitation", () => {
  it("apa", () => assert.equal(formatCitation(base, "apa"), "LeCun, Y., Bengio, Y., & Hinton, G. E. (2015). Deep learning. Nature, 521(7553), 436-444. https://doi.org/10.1038/nature14539"));
  it("vancouver", () => assert.equal(formatCitation(base, "vancouver"), "LeCun Y, Bengio Y, Hinton GE. Deep learning. Nature. 2015;521(7553):436-444. doi:10.1038/nature14539"));
  it("harvard", () => assert.equal(formatCitation(base, "harvard"), "LeCun, Y., Bengio, Y. and Hinton, G. E. (2015) 'Deep learning', Nature, 521(7553), pp. 436-444. Available at: https://doi.org/10.1038/nature14539."));
  it("single author, no year/doi/venue", () => {
    const p = { ...base, authors: ["Ada Lovelace"], year: null, doi: null, venue: null, volume: null, issue: null, pages: null };
    assert.equal(formatCitation(p, "apa"), "Lovelace, A. (n.d.). Deep learning.");
    assert.equal(formatCitation(p, "harvard"), "Lovelace, A. (n.d.) 'Deep learning',");
  });
  it("many authors: vancouver et al after 6, harvard et al. after 3, apa uses allAuthors override", () => {
    const names = Array.from({ length: 8 }, (_, i) => `Given${i} Fam${i}`);
    assert.match(formatCitation(base, "vancouver", names), /^Fam0 G, Fam1 G, Fam2 G, Fam3 G, Fam4 G, Fam5 G, et al\. /);
    assert.match(formatCitation(base, "harvard", names), /^Fam0, G\. et al\. \(2015\)/);
    assert.match(formatCitation(base, "apa", names), /Fam6, G\., & Fam7, G\. \(2015\)/);
  });
});

describe("jaccard", () => {
  it("identical = 1, disjoint = 0, empty = 0, ignores case/accents/tags", () => {
    assert.equal(jaccard("Deep learning", "deep LEARNING"), 1);
    assert.equal(jaccard("alpha beta", "gamma delta"), 0);
    assert.equal(jaccard("", "x yy"), 0);
    assert.equal(jaccard("Café <i>study</i>", "cafe study"), 1);
  });
});

describe("DOI parsing (via getPaper with stubbed fetch)", () => {
  const route: Route = () => ({ json: WORK });
  const cases: Array<[string, string]> = [
    ["10.1038/nature14539", "/works/doi:10.1038/nature14539"],
    ["https://doi.org/10.1038/nature14539", "/works/doi:10.1038/nature14539"],
    ["doi:10.1038/nature14539", "/works/doi:10.1038/nature14539"],
    ["See 10.1038/nature14539.", "/works/doi:10.1038/nature14539"],
    ["(10.1000/abc.def-1)", "/works/doi:10.1000/abc.def-1"],
    ["10.1002/(SICI)1097-4571", "/works/doi:10.1002/(SICI)1097-4571"],
  ];
  for (const [input, path] of cases) {
    it(`extracts DOI from ${JSON.stringify(input)}`, async () => {
      const calls = stubFetch(route);
      await getPaper(input);
      assert.equal(decodeURI(calls[0]!.pathname), path);
    });
  }
  it("accepts OpenAlex ids, normalizing case/prefix", async () => {
    const calls = stubFetch(route);
    await getPaper("https://openalex.org/w2919115771");
    assert.equal(calls[0]!.pathname, "/works/W2919115771");
  });
  it("rejects non-DOI/non-id input without fetching", async () => {
    const calls = stubFetch(route);
    await assert.rejects(getPaper("not a doi"), /Not a DOI or OpenAlex work id/);
    await assert.rejects(getPaper("10.12/short"), /Not a DOI/);
    assert.equal(calls.length, 0);
  });
  it("maps a work, lowercases DOI, builds APA citation", async () => {
    stubFetch(route);
    const p = await getPaper("10.1038/nature14539");
    assert.equal(p.id, "W2919115771");
    assert.equal(p.doi, "10.1038/nature14539");
    assert.equal(p.abstract, "Deep learning allows models");
    assert.equal(p.pages, "436-444");
    assert.equal(p.referencesCount, 42);
    assert.deepEqual(p.topics, ["AI"]);
    assert.equal(p.openAccessUrl, "https://example.org/oa.pdf");
    assert.ok(p.citation.startsWith("LeCun, Y., Bengio, Y., & Hinton, G. E. (2015)."));
    assert.ok(!("_allAuthors" in p));
  });
  it("404 -> no record error; 500 -> upstream error", async () => {
    stubFetch(() => ({ status: 404 }));
    await assert.rejects(getPaper("10.1038/zzz"), /No OpenAlex record/);
    stubFetch(() => ({ status: 500 }));
    await assert.rejects(getPaper("10.1038/zzz"), /responded 500/);
  });
  it("OPENALEX_MAILTO is only appended when set (never set here)", async () => {
    delete process.env.OPENALEX_MAILTO;
    const calls = stubFetch(route);
    await getPaper("10.1038/nature14539");
    assert.equal(calls[0]!.searchParams.has("mailto"), false);
  });
});

describe("format_citation tool (stubbed OpenAlex)", () => {
  it("returns all three styles", async () => {
    stubFetch(() => ({ json: WORK }));
    const client = await connectClient();
    try {
      const vanc = await callTool(client, "format_citation", { idOrDoi: "10.1038/nature14539", style: "vancouver" });
      assert.equal(vanc.structured.citation, "LeCun Y, Bengio Y, Hinton GE. Deep learning. Nature. 2015;521(7553):436-444. doi:10.1038/nature14539");
      assert.equal(vanc.structured.doi, "10.1038/nature14539");
      const apa = await callTool(client, "format_citation", { idOrDoi: "10.1038/nature14539", style: "apa" });
      assert.match(apa.structured.citation, /& Hinton, G\. E\. \(2015\)\. Deep learning\. Nature, 521\(7553\), 436-444\./);
      const har = await callTool(client, "format_citation", { idOrDoi: "10.1038/nature14539", style: "harvard" });
      assert.match(har.structured.citation, /'Deep learning', Nature, 521\(7553\), pp\. 436-444\./);
      const bad = await callTool(client, "format_citation", { idOrDoi: "garbage text", style: "apa" });
      assert.equal(bad.isError, true);
    } finally { await client.close(); }
  });
});

describe("verifyReference (stubbed)", () => {
  const ref = "LeCun Y, Bengio Y, Hinton G. Deep learning. Nature. 2015;521:436-444. doi:10.1038/nature14539";
  it("verified via OpenAlex DOI", async () => {
    stubFetch(() => ({ json: WORK }));
    const r = await verifyReference(ref);
    assert.equal(r.status, "verified");
    assert.equal(r.matched?.source, "openalex");
    assert.equal(r.fieldChecks?.yearMatch, true);
    assert.equal(r.fieldChecks?.firstAuthorMatch, true);
  });
  it("mismatch when year differs", async () => {
    stubFetch(() => ({ json: WORK }));
    const r = await verifyReference(ref.replace("2015", "1999"));
    assert.equal(r.status, "mismatch");
    assert.equal(r.fieldChecks?.yearMatch, false);
  });
  it("falls back to Crossref DOI then to bibliographic search; not_found on empty", async () => {
    const calls = stubFetch((u) => u.origin === "https://api.crossref.org" && u.pathname.startsWith("/works/10.") ? { json: { message: { DOI: "10.1038/NATURE14539", title: ["Deep learning"], issued: { "date-parts": [[2015]] }, author: [{ given: "Yann", family: "LeCun" }], "container-title": ["Nature"] } } } : undefined);
    const r = await verifyReference(ref);
    assert.equal(r.status, "verified");
    assert.equal(r.matched?.source, "crossref");
    assert.ok(calls.some((u) => u.host === "api.openalex.org"));
    stubFetch((u) => u.pathname === "/works" ? { json: { message: { items: [] } } } : undefined);
    const nf = await verifyReference("Nobody N. A paper that does not exist. 1999.");
    assert.equal(nf.status, "not_found");
    assert.equal(nf.matched, null);
  });
});
