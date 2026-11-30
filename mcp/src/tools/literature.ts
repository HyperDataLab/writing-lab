import { z } from "zod";
import { type Registrar, jsonResult, errorResult } from "../types.js";

const OA = "https://api.openalex.org";
const CR = "https://api.crossref.org";
const TIMEOUT_MS = 15_000;
const DOI_RE = /10\.\d{4,9}\/[^\s"<>,;]+[^\s"<>,;.)\]]/i;

type Json = any; // external API payloads

async function getJson(url: string): Promise<Json | null> {
  const u = new URL(url);
  if (u.origin === OA && process.env.OPENALEX_MAILTO) u.searchParams.set("mailto", process.env.OPENALEX_MAILTO);
  const res = await fetch(u, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json", "User-Agent": "writing-lab-mcp/0.1" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${u.host} responded ${res.status} ${res.statusText}`);
  return res.json();
}

export interface Paper {
  id: string;
  doi: string | null;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  citedBy: number;
  openAccessUrl: string | null;
  abstract: string | null;
  citation: string;
  referencesCount?: number;
  topics?: string[];
}

export function reconstructAbstract(inv: Record<string, number[]> | null | undefined, max = 1200): string | null {
  if (!inv) return null;
  const words: string[] = [];
  for (const [w, positions] of Object.entries(inv)) for (const p of positions) words[p] = w;
  const text = words.filter(Boolean).join(" ");
  return text.length > max ? text.slice(0, max).trimEnd() + "…" : text || null;
}

const cleanDoi = (d?: string | null) => (d ? d.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").toLowerCase() : null);

/** Split a display name into {given, family}. */
function splitName(name: string) {
  const parts = name.trim().split(/\s+/);
  const family = parts.pop() ?? "";
  return { given: parts, family };
}
const initials = (given: string[], sep: string) => given.map((g) => g.split("-").map((x) => x[0]?.toUpperCase() + sep).join("-")).join(sep === "." ? " " : "");

type Style = "apa" | "vancouver" | "harvard";

export function formatCitation(p: Omit<Paper, "citation">, style: Style, allAuthors?: string[]): string {
  const names = (allAuthors ?? p.authors).map(splitName);
  const year = p.year ?? "n.d.";
  const doi = p.doi ? `https://doi.org/${p.doi}` : "";
  const volIss = [p.volume, p.issue ? `(${p.issue})` : ""].filter(Boolean).join("");
  if (style === "vancouver") {
    const au = names.slice(0, 6).map((n) => `${n.family} ${initials(n.given, "")}`.trim());
    const list = au.join(", ") + (names.length > 6 ? ", et al" : "");
    const loc = `${year}${p.volume ? `;${p.volume}` : ""}${p.issue ? `(${p.issue})` : ""}${p.pages ? `:${p.pages}` : ""}`;
    return `${list}. ${p.title}. ${p.venue ? p.venue + ". " : ""}${loc}.${p.doi ? ` doi:${p.doi}` : ""}`.replace(/\.\./g, ".");
  }
  const fmt = (n: { given: string[]; family: string }) => `${n.family}, ${initials(n.given, ".")}`.replace(/,\s*$/, "");
  let au: string;
  if (style === "apa") {
    const f = names.map(fmt);
    au = f.length <= 1 ? f.join("") : f.length <= 20 ? `${f.slice(0, -1).join(", ")}, & ${f.at(-1)}` : `${f.slice(0, 19).join(", ")}, ... ${f.at(-1)}`;
    const src = [p.venue, volIss, p.pages].filter(Boolean).join(", ");
    return `${au} (${year}). ${p.title}.${src ? ` ${src}.` : ""}${doi ? ` ${doi}` : ""}`.trim();
  }
  // harvard
  const f = names.map(fmt);
  au = f.length > 3 ? `${f[0]} et al.` : f.length <= 1 ? f.join("") : `${f.slice(0, -1).join(", ")} and ${f.at(-1)}`;
  const src = [p.venue, volIss, p.pages ? `pp. ${p.pages}` : ""].filter(Boolean).join(", ");
  return `${au} (${year}) '${p.title}', ${src ? src + "." : ""}${doi ? ` Available at: ${doi}.` : ""}`.trim();
}

function mapWork(w: Json, full = false): Paper & { _allAuthors: string[] } {
  const all: string[] = (w.authorships ?? []).map((a: Json) => a.author?.display_name).filter(Boolean);
  const b = w.biblio ?? {};
  const pages = b.first_page ? (b.last_page && b.last_page !== b.first_page ? `${b.first_page}-${b.last_page}` : b.first_page) : null;
  const base = {
    id: String(w.id ?? "").replace("https://openalex.org/", ""),
    doi: cleanDoi(w.doi),
    title: w.title ?? w.display_name ?? "",
    authors: all.slice(0, 5),
    year: w.publication_year ?? null,
    venue: w.primary_location?.source?.display_name ?? null,
    volume: b.volume ?? null,
    issue: b.issue ?? null,
    pages,
    citedBy: w.cited_by_count ?? 0,
    openAccessUrl: w.open_access?.oa_url ?? w.best_oa_location?.pdf_url ?? null,
    abstract: reconstructAbstract(w.abstract_inverted_index),
  };
  const paper: Paper & { _allAuthors: string[] } = { ...base, citation: formatCitation(base, "apa", all), _allAuthors: all };
  if (full) {
    paper.referencesCount = w.referenced_works_count ?? (w.referenced_works ?? []).length;
    const topics = (w.topics?.length ? w.topics : w.concepts ?? []).slice(0, 5).map((t: Json) => t.display_name);
    paper.topics = topics;
  }
  return paper;
}
const strip = ({ _allAuthors, ...p }: Paper & { _allAuthors: string[] }): Paper => p;

export async function searchLiterature(a: { query: string; yearFrom?: number; yearTo?: number; limit?: number; openAccessOnly?: boolean }) {
  const filters: string[] = [];
  if (a.yearFrom) filters.push(`from_publication_date:${a.yearFrom}-01-01`);
  if (a.yearTo) filters.push(`to_publication_date:${a.yearTo}-12-31`);
  if (a.openAccessOnly) filters.push("is_oa:true");
  const u = new URL(`${OA}/works`);
  u.searchParams.set("search", a.query);
  u.searchParams.set("per-page", String(Math.min(Math.max(a.limit ?? 10, 1), 25)));
  if (filters.length) u.searchParams.set("filter", filters.join(","));
  const data = await getJson(u.toString());
  return { total: data?.meta?.count ?? 0, results: (data?.results ?? []).map((w: Json) => strip(mapWork(w))) as Paper[] };
}

async function fetchWork(idOrDoi: string) {
  const s = idOrDoi.trim();
  const doi = s.match(DOI_RE)?.[0];
  let key: string;
  if (doi) key = `doi:${doi}`;
  else if (/^(https?:\/\/openalex\.org\/)?W\d+$/i.test(s)) key = s.replace(/^https?:\/\/openalex\.org\//i, "").toUpperCase();
  else throw new Error(`Not a DOI or OpenAlex work id: ${s}`);
  const w = await getJson(`${OA}/works/${encodeURI(key)}`);
  if (!w) throw new Error(`No OpenAlex record for ${s}`);
  return mapWork(w, true);
}

export async function getPaper(idOrDoi: string): Promise<Paper> {
  return strip(await fetchWork(idOrDoi));
}

// ---- verify_reference ----
const tokens = (s: string) => new Set(s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/<[^>]+>/g, " ").split(/[^a-z0-9]+/).filter((t) => t.length > 1));
export function jaccard(a: string, b: string) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}
/** Token-containment of a title within free text (the reference string contains extra tokens). */
function titleInText(title: string, text: string) {
  const T = tokens(title), X = tokens(text);
  if (!T.size) return 0;
  let hit = 0;
  for (const t of T) if (X.has(t)) hit++;
  return hit / T.size;
}

interface Candidate { doi: string | null; title: string; year: number | null; firstAuthorFamily: string | null; authors: string[]; venue: string | null; source: "openalex" | "crossref" }

function fromCrossref(it: Json): Candidate {
  const au = (it.author ?? []).map((a: Json) => [a.given, a.family].filter(Boolean).join(" ") || a.name).filter(Boolean);
  const dp = it.issued?.["date-parts"]?.[0]?.[0] ?? it.published?.["date-parts"]?.[0]?.[0] ?? null;
  return { doi: cleanDoi(it.DOI), title: (it.title ?? [""])[0], year: dp, firstAuthorFamily: it.author?.[0]?.family ?? null, authors: au.slice(0, 5), venue: (it["container-title"] ?? [])[0] ?? null, source: "crossref" };
}

function checks(ref: string, c: Candidate, givenTitle?: string) {
  const sim = givenTitle ? jaccard(givenTitle, c.title) : titleInText(c.title, ref);
  const years = ref.match(/\b(19|20)\d{2}\b/g)?.map(Number) ?? [];
  const yearMatch = c.year == null || !years.length ? null : years.includes(c.year);
  const fam = c.firstAuthorFamily ?? (c.authors[0] ? splitName(c.authors[0]).family : null);
  const famNorm = fam?.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const refNorm = ref.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const firstAuthorMatch = famNorm ? refNorm.includes(famNorm) : null;
  return { titleSimilarity: Math.round(sim * 100) / 100, yearMatch, firstAuthorMatch };
}

export async function verifyReference(reference: string, doiIn?: string) {
  const doi = (doiIn ? cleanDoi(doiIn) : null) ?? reference.match(DOI_RE)?.[0]?.toLowerCase() ?? null;
  const notes: string[] = [];
  let candidates: Candidate[] = [];
  if (doi) {
    const w = await getJson(`${OA}/works/doi:${doi}`).catch(() => null);
    if (w) {
      const p = mapWork(w);
      candidates = [{ doi: p.doi, title: p.title, year: p.year, firstAuthorFamily: p._allAuthors[0] ? splitName(p._allAuthors[0]).family : null, authors: p.authors, venue: p.venue, source: "openalex" }];
    } else {
      const cr = await getJson(`${CR}/works/${encodeURIComponent(doi)}`).catch(() => null);
      if (cr?.message) candidates = [fromCrossref(cr.message)];
    }
    if (!candidates.length) notes.push(`DOI ${doi} did not resolve in OpenAlex or Crossref; falling back to bibliographic search.`);
  }
  if (!candidates.length) {
    const u = new URL(`${CR}/works`);
    u.searchParams.set("query.bibliographic", reference.slice(0, 500));
    u.searchParams.set("rows", "3");
    const data = await getJson(u.toString());
    candidates = (data?.message?.items ?? []).map(fromCrossref);
  }
  if (!candidates.length) {
    return { status: "not_found" as const, reference, doi, matched: null, fieldChecks: null, alternatives: [], notes: [...notes, "No matching record found in OpenAlex/Crossref. This does not prove the reference is fabricated; check the source manually."] };
  }
  const scored = candidates.map((c) => ({ c, f: checks(reference, c) })).map((x) => ({ ...x, score: x.f.titleSimilarity + (x.f.yearMatch ? 0.2 : 0) + (x.f.firstAuthorMatch ? 0.2 : 0) }));
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const ok = best.f.titleSimilarity >= 0.8 && best.f.yearMatch !== false && best.f.firstAuthorMatch !== false;
  const weak = best.f.titleSimilarity < 0.4 && !doi;
  const status = ok ? "verified" : weak ? "not_found" : "mismatch";
  if (status !== "verified") notes.push("Automated checks only; a mismatch or miss may come from formatting, translation or indexing gaps. Verify manually.");
  return { status, reference, doi, matched: best.c, fieldChecks: best.f, alternatives: scored.slice(1).map((x) => ({ ...x.c, fieldChecks: x.f })), notes };
}

export const register: Registrar = (server) => {
  server.registerTool(
    "search_literature",
    {
      title: "Search scholarly literature",
      description: "Search OpenAlex for papers. Returns compact records with APA citation, abstract (truncated) and open-access link.",
      inputSchema: {
        query: z.string().min(2).describe("Search terms"),
        yearFrom: z.number().int().optional(),
        yearTo: z.number().int().optional(),
        limit: z.number().int().min(1).max(25).optional().describe("Default 10, max 25"),
        openAccessOnly: z.boolean().optional(),
      },
    },
    async (args) => {
      try { return jsonResult(await searchLiterature(args)); } catch (e) { return errorResult(e); }
    },
  );

  server.registerTool(
    "get_paper",
    {
      title: "Get paper details",
      description: "Fetch a full OpenAlex record by DOI or OpenAlex id (W...), including reference count and top topics.",
      inputSchema: { idOrDoi: z.string().min(3) },
    },
    async ({ idOrDoi }) => {
      try { return jsonResult(await getPaper(idOrDoi)); } catch (e) { return errorResult(e); }
    },
  );

  server.registerTool(
    "verify_reference",
    {
      title: "Verify a reference",
      description: "Check a free-text reference against OpenAlex/Crossref (by DOI if present, else bibliographic search). Reports field checks (title similarity, year, first author); never declares a reference fake.",
      inputSchema: { reference: z.string().min(5).describe("Free-text citation"), doi: z.string().optional() },
    },
    async ({ reference, doi }) => {
      try { return jsonResult(await verifyReference(reference, doi)); } catch (e) { return errorResult(e); }
    },
  );

  server.registerTool(
    "format_citation",
    {
      title: "Format a citation",
      description: "Build an APA, Vancouver or Harvard reference string from OpenAlex metadata for a DOI or OpenAlex id.",
      inputSchema: { idOrDoi: z.string().min(3), style: z.enum(["apa", "vancouver", "harvard"]) },
    },
    async ({ idOrDoi, style }) => {
      try {
        const w = await fetchWork(idOrDoi);
        return jsonResult({ style, citation: formatCitation(w, style, w._allAuthors), id: w.id, doi: w.doi });
      } catch (e) { return errorResult(e); }
    },
  );
};
