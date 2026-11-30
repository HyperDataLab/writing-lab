// Deterministic manuscript checks (no LLM, no network, no clock, no randomness).
// Every result is a REVIEW CANDIDATE for a human, never an automatic error.
// All offsets are UTF-16 code-unit indexes into the exact string passed in (end is exclusive),
// i.e. `text.slice(start, end) === span.text`.

export interface Span { start: number; end: number; text: string }

const span = (text: string, start: number, end: number): Span => ({ start, end, text: text.slice(start, end) });
/** Lowercase, strip diacritics. Used for comparison keys only, never for offsets. */
const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const lettersOnly = (value: string) => fold(value).replace(/[^\p{L}]/gu, "");
const round = (value: number, digits = 1) => { const f = 10 ** digits; return Math.round(value * f) / f; };

function* matches(re: RegExp, text: string): Generator<RegExpExecArray> {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const g = new RegExp(re.source, flags);
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null) {
    yield m;
    if (m[0].length === 0) g.lastIndex++;
  }
}

const WORD_RE = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
const countWords = (text: string) => Array.from(matches(WORD_RE, text)).length;

// ---------------------------------------------------------------------------
// 1. Citations
// ---------------------------------------------------------------------------

const NAME = String.raw`(?:(?:van|von|de|der|den|del|della|la|le|di|da|bin|al|el)\s+)*\p{Lu}[\p{L}'’\-]*`;
const AUTHORS = String.raw`${NAME}(?:(?:,\s*${NAME})*,?\s*(?:&|and)\s*${NAME}|\s+et\s+al\.?)?`;
const YEAR = String.raw`(?:19|20)\d\d[a-z]?`;
const YEARS = String.raw`${YEAR}(?:\s*[,;]\s*${YEAR})*`;

export type CitationKind = "author-year" | "narrative" | "numeric";
export interface InTextCitation {
  kind: CitationKind;
  raw: string;
  start: number;
  end: number;
  /** First author as written (author-year / narrative). */
  author?: string;
  year?: string;
  numbers?: number[];
  /** 1-based indexes of the matched entries in the reference list (empty when unmatched). */
  matchedReferences: number[];
}
export interface ParsedReference { index: number; number: number | null; raw: string; firstAuthor: string | null; year: string | null }
export interface CitationReport {
  style: "author-year" | "numeric" | "mixed" | "none";
  counts: { authorYear: number; narrative: number; numeric: number };
  citations: InTextCitation[];
  /** In-text author-year/narrative citations with no matching reference. */
  unmatchedCitations: Array<{ kind: CitationKind; raw: string; start: number; end: number; reason: string }>;
  uncitedReferences: Array<{ index: number; raw: string }>;
  numeric: {
    referenceCount: number;
    outOfRange: Array<{ number: number; start: number; end: number }>;
    firstCitedOutOfOrder: Array<{ number: number; expected: number; start: number; end: number }>;
  };
  /** Reference entries from which no first author and/or year could be read. */
  unparsedReferences: Array<{ index: number; raw: string; missing: string[] }>;
  notes: string[];
}

export function parseReferences(references: string[]): ParsedReference[] {
  const out: ParsedReference[] = [];
  for (const entry of references) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const numMatch = /^(?:\[(\d{1,4})\]|(\d{1,4})[.)])\s+/.exec(trimmed);
    const number = numMatch ? Number(numMatch[1] ?? numMatch[2]) : null;
    const body = numMatch ? trimmed.slice(numMatch[0].length) : trimmed;
    const authorRe = new RegExp(String.raw`^((?:(?:van|von|de|der|den|del|della|la|le|di|da|bin|al|el)\s+)*\p{Lu}[\p{L}'’\-]+(?:\s+\p{Lu}[\p{L}'’\-]+)*?)(?=,|\s+\p{Lu}{1,3}(?:[\s,.]|$))`, "u");
    let firstAuthor: string | null = authorRe.exec(body)?.[1] ?? null;
    if (!firstAuthor) firstAuthor = /^\p{Lu}[\p{L}'’\-]*/u.exec(body)?.[0] ?? null;
    const yearRe = new RegExp(String.raw`\(\s*(${YEAR})\s*\)`, "u");
    const year = yearRe.exec(body)?.[1] ?? new RegExp(String.raw`(?<![\d])(${YEAR})(?![\d])`, "u").exec(body)?.[1] ?? null;
    out.push({ index: out.length + 1, number, raw: trimmed, firstAuthor, year });
  }
  return out;
}

function parseNumberList(source: string): number[] | null {
  const numbers: number[] = [];
  for (const part of source.split(",")) {
    const range = /^\s*(\d+)\s*[-–—]\s*(\d+)\s*$/.exec(part);
    if (range) {
      const a = Number(range[1]), b = Number(range[2]);
      if (b < a || b - a > 500) return null;
      for (let n = a; n <= b; n++) numbers.push(n);
      continue;
    }
    const single = /^\s*(\d+)\s*$/.exec(part);
    if (!single) return null;
    numbers.push(Number(single[1]));
  }
  return numbers.length ? numbers : null;
}

function authorKey(authors: string) {
  const first = new RegExp(`^${NAME}`, "u").exec(authors)?.[0] ?? authors;
  return lettersOnly(first);
}
function referenceMatches(ref: ParsedReference, key: string, year: string): boolean {
  if (!ref.firstAuthor || !ref.year) return false;
  const refKey = lettersOnly(ref.firstAuthor);
  if (refKey.length < 2 || key.length < 2) return false;
  const nameOk = refKey === key || refKey.endsWith(key) || key.endsWith(refKey);
  if (!nameOk) return false;
  if (ref.year.slice(0, 4) !== year.slice(0, 4)) return false;
  const a = ref.year.slice(4), b = year.slice(4);
  return !a || !b || a === b;
}

export function checkCitations(text: string, references: string[]): CitationReport {
  const refs = parseReferences(references);
  const citations: InTextCitation[] = [];
  const claimed: Array<[number, number]> = [];
  const overlaps = (s: number, e: number) => claimed.some(([a, b]) => s < b && e > a);

  // Numeric: [1], [1-3], [1, 4, 7-9]
  for (const m of matches(/\[\s*(\d+(?:\s*[-–—]\s*\d+)?(?:\s*,\s*\d+(?:\s*[-–—]\s*\d+)?)*)\s*\]/g, text)) {
    const numbers = parseNumberList(m[1] ?? "");
    if (!numbers) continue;
    citations.push({ kind: "numeric", raw: m[0], start: m.index, end: m.index + m[0].length, numbers, matchedReferences: [] });
    claimed.push([m.index, m.index + m[0].length]);
  }

  // Parenthetical author-year: (Smith, 2020), (Smith & Lee, 2020; Kim et al., 2019a, 2019b)
  const partRe = new RegExp(String.raw`^(\s*(?:(?:e\.g\.|i\.e\.|see(?:\s+also)?|cf\.|compare|but\s+see)\s*,?\s*)?)(${AUTHORS}),?\s+(${YEARS})`, "u");
  for (const group of matches(/\(([^()]{3,400})\)/g, text)) {
    const inner = group[1] ?? "";
    const innerStart = group.index + 1;
    let cursor = 0;
    for (const piece of inner.split(";")) {
      const pieceStart = cursor;
      cursor += piece.length + 1;
      // A piece like "2019b" after "Smith, 2019a;" is not a citation by itself; only author-led pieces are parsed.
      const m = partRe.exec(piece);
      if (!m) continue;
      const prefix = m[1] ?? "", authors = m[2] ?? "", years = m[3] ?? "";
      const s = innerStart + pieceStart + prefix.length;
      const e = innerStart + pieceStart + (m[0]?.length ?? 0);
      for (const y of years.match(new RegExp(YEAR, "gu")) ?? []) {
        citations.push({ kind: "author-year", raw: text.slice(s, e), start: s, end: e, author: authors, year: y, matchedReferences: [] });
      }
      claimed.push([s, e]);
    }
  }

  // Narrative: Smith (2020), Smith and Lee (2020), Smith et al. (2020), Smith's (2020)
  const narrativeRe = new RegExp(String.raw`(${AUTHORS})(?:['’]s)?\s*\(\s*(${YEARS})\s*\)`, "gu");
  for (const m of matches(narrativeRe, text)) {
    const s = m.index, e = m.index + m[0].length;
    if (overlaps(s, e)) continue;
    for (const y of (m[2] ?? "").match(new RegExp(YEAR, "gu")) ?? []) {
      citations.push({ kind: "narrative", raw: m[0], start: s, end: e, author: m[1] ?? "", year: y, matchedReferences: [] });
    }
    claimed.push([s, e]);
  }
  citations.sort((a, b) => a.start - b.start || a.end - b.end);

  const matchedRefIdx = new Set<number>();
  const unmatchedCitations: CitationReport["unmatchedCitations"] = [];
  const outOfRange: CitationReport["numeric"]["outOfRange"] = [];
  const firstCitedOutOfOrder: CitationReport["numeric"]["firstCitedOutOfOrder"] = [];
  const hasExplicitNumbers = refs.some((r) => r.number !== null);
  const refByNumber = new Map<number, ParsedReference>();
  for (const r of refs) refByNumber.set(hasExplicitNumbers ? (r.number ?? -r.index) : r.index, r);

  let maxSeen = 0;
  const seen = new Set<number>();
  for (const c of citations) {
    if (c.kind === "numeric") {
      for (const n of c.numbers ?? []) {
        const ref = refByNumber.get(n);
        if (ref) { matchedRefIdx.add(ref.index); c.matchedReferences.push(ref.index); }
        else outOfRange.push({ number: n, start: c.start, end: c.end });
        if (!seen.has(n)) {
          seen.add(n);
          if (n !== maxSeen + 1 && n > maxSeen) firstCitedOutOfOrder.push({ number: n, expected: maxSeen + 1, start: c.start, end: c.end });
          else if (n < maxSeen) firstCitedOutOfOrder.push({ number: n, expected: maxSeen + 1, start: c.start, end: c.end });
          if (n > maxSeen) maxSeen = n;
        }
      }
    } else {
      const key = authorKey(c.author ?? "");
      const hits = refs.filter((r) => referenceMatches(r, key, c.year ?? ""));
      if (hits.length === 0) {
        if (!unmatchedCitations.some((u) => u.start === c.start && u.end === c.end)) {
          unmatchedCitations.push({ kind: c.kind, raw: c.raw, start: c.start, end: c.end, reason: `No reference found for first author "${c.author}" with year ${c.year}.` });
        }
      }
      for (const h of hits) { matchedRefIdx.add(h.index); c.matchedReferences.push(h.index); }
    }
  }

  const counts = {
    authorYear: citations.filter((c) => c.kind === "author-year").length,
    narrative: citations.filter((c) => c.kind === "narrative").length,
    numeric: citations.filter((c) => c.kind === "numeric").length,
  };
  const nameYear = counts.authorYear + counts.narrative;
  const style = nameYear === 0 && counts.numeric === 0 ? "none" : nameYear > 0 && counts.numeric > 0 ? "mixed" : counts.numeric > 0 ? "numeric" : "author-year";

  const unparsedReferences = refs.flatMap((r) => {
    const missing = [!r.firstAuthor ? "first author" : "", !r.year ? "year" : ""].filter(Boolean);
    return missing.length ? [{ index: r.index, raw: r.raw, missing }] : [];
  });
  const notes = [
    "All items are review candidates: matching is heuristic (first author surname + year for author-year; list position or explicit number for numeric).",
    "Pass only the manuscript body as `text` (without the reference list), otherwise reference entries may be read as citations.",
  ];
  if (style === "mixed") notes.push("Both author-year and numeric citations were found; check that the journal style allows mixing.");
  if (refs.length === 0) notes.push("The reference list is empty, so every in-text citation is reported as unmatched.");
  if (style === "numeric" && hasExplicitNumbers === false && refs.length > 0) notes.push("Reference numbers were assigned by list order because entries carry no explicit number.");
  return {
    style, counts, citations, unmatchedCitations,
    uncitedReferences: refs.filter((r) => !matchedRefIdx.has(r.index)).map((r) => ({ index: r.index, raw: r.raw })),
    numeric: { referenceCount: refs.length, outOfRange, firstCitedOutOfOrder },
    unparsedReferences, notes,
  };
}

// ---------------------------------------------------------------------------
// 2. Abbreviations
// ---------------------------------------------------------------------------

/** Short allowlist of abbreviations that are normally not defined. Roman numerals are also ignored. Extend via `ignore`. */
export const COMMON_ABBREVIATIONS: readonly string[] = [
  "DNA", "RNA", "USA", "UK", "US", "EU", "UN", "PDF", "HTML", "URL", "ID", "OK", "TV", "GPS", "CPU", "USB", "PC", "PM", "AM", "CEO",
  "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII",
];

const ACRONYM_RE = /(?<![\p{L}\p{N}])\p{Lu}{2,}[\p{Lu}\d]*s?(?![\p{L}\p{N}])/gu;

function baseAbbr(token: string) {
  return /^\p{Lu}{2,}[\p{Lu}\d]*s$/u.test(token) ? token.slice(0, -1) : token;
}
function plausibleExpansion(abbr: string, before: string): boolean {
  const words = before.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const tail = words.slice(-(abbr.length + 4));
  const initials = tail.map((w) => fold(w).charAt(0)).join("");
  const wanted = lettersOnly(abbr);
  let i = 0;
  for (const ch of initials) if (ch === wanted[i]) i++;
  return i >= wanted.length || wanted.length === 0;
}

export interface AbbreviationReport {
  abbreviations: Array<{ abbr: string; definitions: Span[]; useCount: number }>;
  usedBeforeDefined: Array<{ abbr: string; firstUse: Span; definition: Span; usesBeforeDefinition: number }>;
  neverDefined: Array<{ abbr: string; count: number; occurrences: Span[] }>;
  definedMultipleTimes: Array<{ abbr: string; definitions: Span[] }>;
  /** Defined, but used 0 or 1 times after the definition: a definition may be unnecessary. */
  definedButRarelyUsed: Array<{ abbr: string; usesAfterDefinition: number; definition: Span }>;
  /** Parenthesised acronym whose letters do not follow the initials of the preceding words. */
  weakDefinitions: Array<{ abbr: string; definition: Span; precedingText: string }>;
  ignored: string[];
  notes: string[];
}

export function checkAbbreviations(text: string, options: { ignore?: string[] } = {}): AbbreviationReport {
  const ignore = new Set([...COMMON_ABBREVIATIONS, ...(options.ignore ?? [])].map((a) => a.toUpperCase()));
  type Occ = { abbr: string; start: number; end: number; definition: boolean; weak: boolean; before: string };
  const occs: Occ[] = [];
  const lineIsHeading = (index: number) => {
    const from = text.lastIndexOf("\n", index - 1) + 1;
    const toRaw = text.indexOf("\n", index);
    const line = text.slice(from, toRaw === -1 ? text.length : toRaw);
    return !/\p{Ll}/u.test(line);
  };
  for (const m of matches(ACRONYM_RE, text)) {
    const token = m[0], start = m.index, end = start + token.length;
    if (lineIsHeading(start)) continue;
    const abbr = baseAbbr(token);
    const prev = text.slice(Math.max(0, start - 3), start);
    const next = text.slice(end, end + 200);
    let definition = false, weak = false;
    const before = text.slice(Math.max(0, start - 160), start);
    if (/\(\s*$/.test(prev) && /^\s*\)/.test(next)) {
      const preceding = before.replace(/\(\s*$/, "");
      if (/[\p{L}]/u.test(preceding)) { definition = true; weak = !plausibleExpansion(abbr, preceding); }
    } else if (/^\s*\(\s*\p{Ll}[^()]*\s[^()]*\)/u.test(next)) {
      definition = true;
    }
    occs.push({ abbr, start, end, definition, weak, before });
  }

  const groups = new Map<string, Occ[]>();
  for (const o of occs) {
    if (ignore.has(o.abbr)) continue;
    const list = groups.get(o.abbr);
    if (list) list.push(o); else groups.set(o.abbr, [o]);
  }

  const report: AbbreviationReport = {
    abbreviations: [], usedBeforeDefined: [], neverDefined: [], definedMultipleTimes: [], definedButRarelyUsed: [], weakDefinitions: [],
    ignored: [...ignore].sort(),
    notes: [
      "Candidates only: acronyms are detected as 2+ consecutive capitals (optionally with digits or a plural s). Definitions are recognised as 'Full Term (ABBR)' or 'ABBR (full term)'.",
      "Lines written entirely in capitals (headings) are skipped. Commonly undefined abbreviations are ignored (see `ignored`; extend with the `ignore` option).",
      "Check journal rules: abbreviations are often defined again in the abstract, in table/figure captions, and at first use in the main text.",
    ],
  };
  for (const [abbr, list] of groups) {
    const defs = list.filter((o) => o.definition);
    const uses = list.filter((o) => !o.definition);
    const toSpan = (o: Occ) => span(text, o.start, o.end);
    report.abbreviations.push({ abbr, definitions: defs.map(toSpan), useCount: uses.length });
    const firstDef = defs[0];
    if (!firstDef) {
      report.neverDefined.push({ abbr, count: uses.length, occurrences: uses.slice(0, 20).map(toSpan) });
      continue;
    }
    const early = uses.filter((u) => u.start < firstDef.start);
    const firstEarly = early[0];
    if (firstEarly) report.usedBeforeDefined.push({ abbr, firstUse: toSpan(firstEarly), definition: toSpan(firstDef), usesBeforeDefinition: early.length });
    if (defs.length > 1) report.definedMultipleTimes.push({ abbr, definitions: defs.map(toSpan) });
    const after = uses.filter((u) => u.start > firstDef.start).length;
    if (after <= 1) report.definedButRarelyUsed.push({ abbr, usesAfterDefinition: after, definition: toSpan(firstDef) });
    for (const d of defs) if (d.weak) report.weakDefinitions.push({ abbr, definition: toSpan(d), precedingText: d.before.slice(-60) });
  }
  return report;
}

// ---------------------------------------------------------------------------
// 3. Text statistics
// ---------------------------------------------------------------------------

const SENTENCE_ABBREVIATIONS = new Set([
  "e.g", "i.e", "fig", "figs", "eq", "eqs", "vs", "cf", "dr", "mr", "mrs", "ms", "prof", "no", "nos", "approx", "ca", "etc", "resp",
  "vol", "pp", "p", "sec", "ref", "refs", "st", "inc", "ltd", "co", "jr", "sr", "ed", "eds", "tab", "ch",
]);

export function splitParagraphs(text: string): Span[] {
  const out: Span[] = [];
  let last = 0;
  const push = (from: number, to: number) => {
    const raw = text.slice(from, to);
    const lead = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (trimmed) out.push({ start: from + lead, end: from + lead + trimmed.length, text: trimmed });
  };
  for (const m of matches(/\n[ \t\r]*\n/g, text)) { push(last, m.index); last = m.index + m[0].length; }
  push(last, text.length);
  return out;
}

export function splitSentences(text: string): Span[] {
  const out: Span[] = [];
  for (const para of splitParagraphs(text)) {
    let from = para.start;
    const pushSentence = (to: number) => {
      const raw = text.slice(from, to);
      const lead = raw.length - raw.trimStart().length;
      const trimmed = raw.trim();
      if (trimmed) out.push({ start: from + lead, end: from + lead + trimmed.length, text: trimmed });
    };
    for (const m of matches(/[.!?]+["'”’)\]]*(?=\s+)/g, text.slice(para.start, para.end))) {
      const end = para.start + m.index + m[0].length;
      const rest = text.slice(end, para.end);
      const next = /^\s+([\s\S])([\s\S]?)/u.exec(rest);
      if (!next) continue;
      const c = next[1] ?? "";
      const startsSentence = /[\p{Lu}\d"“‘]/u.test(c) || (/[(\[]/.test(c) && /\p{Lu}/u.test(next[2] ?? ""));
      if (!startsSentence) continue;
      const lastToken = /([\p{L}.]+)$/u.exec(text.slice(para.start, para.start + m.index))?.[1]?.toLowerCase().replace(/\.+$/, "") ?? "";
      const isInitial = /^\p{L}$/u.test(lastToken) && /^\p{Lu}$/u.test(text.charAt(para.start + m.index - 1));
      if (m[0].startsWith(".") && (SENTENCE_ABBREVIATIONS.has(lastToken) || isInitial || /^(?:\p{L}\.)+\p{L}$/u.test(lastToken))) continue;
      pushSentence(end);
      from = end;
    }
    pushSentence(para.end);
  }
  return out;
}

/** English-only syllable heuristic (vowel groups, silent final e / -es / -ed). Accurate to roughly +/-10%. */
export function countSyllables(word: string): number {
  let w = fold(word).replace(/[^a-z]/g, "");
  if (!w) return /\d/.test(word) ? 1 : 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^aeiouytd]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 0);
}

const IRREGULAR_PARTICIPLES = "been|born|borne|built|bought|brought|caught|chosen|done|drawn|driven|eaten|fallen|felt|found|forgotten|given|gone|grown|held|hidden|kept|known|laid|led|left|lost|made|meant|met|paid|put|read|run|said|seen|sent|set|shown|sold|spoken|taken|taught|thought|told|understood|won|worn|written|begun|broken|cut|shot|struck|swept|sung|thrown|withdrawn|overcome";
const NOT_PARTICIPLES = new Set(["often", "even", "open", "seven", "ten", "eleven", "golden", "token", "children", "kitchen", "women", "then", "when", "listen", "green", "garden", "ripen", "need", "seed", "speed", "feed", "deed", "indeed", "hundred", "sudden", "different", "ahead", "instead", "bed", "mean", "men", "than", "begin", "plain", "certain", "human", "common", "clean", "keen", "mizzen"]);
const PASSIVE_RE = new RegExp(String.raw`(?<![\p{L}])(?:am|is|are|was|were|be|been|being)\s+(?:(?:not|also|often|then|therefore|thus|usually|always|never|still|only|\p{L}+ly)\s+)?(?:(\p{L}{3,}(?:ed|en))|(${IRREGULAR_PARTICIPLES}))(?![\p{L}])`, "giu");

const FUNCTION_WORDS = new Set(("a an the and or but nor so yet for of in on at by to from with without within into onto over under about above below between among through during before after since until while as than that which who whom whose what when where why how if then else because although though whether " +
  "i me my we us our you your he him his she her it its they them their this these those there here is am are was were be been being have has had having do does did doing will would shall should can could may might must not no yes also very more most much many some any each every both either neither such own same other another all one two three " +
  "up down out off again further once only just too s t d ll re ve").split(/\s+/));

export interface TextStatistics {
  characters: number;
  words: number;
  sentences: number;
  paragraphs: number;
  wordsPerSentence: { mean: number | null; max: number | null; median: number | null };
  sentencesPerParagraph: number | null;
  longSentenceThreshold: number;
  longSentences: Array<{ start: number; end: number; words: number; preview: string }>;
  passiveCandidates: Array<{ start: number; end: number; text: string }>;
  passiveSentenceShare: number | null;
  readability: { fleschReadingEase: number | null; fleschKincaidGrade: number | null; syllablesPerWord: number | null; note: string };
  lexicalDensity: number | null;
  notes: string[];
}

export function textStatistics(text: string, options: { longSentenceWords?: number } = {}): TextStatistics {
  const threshold = options.longSentenceWords ?? 35;
  const paragraphs = splitParagraphs(text);
  const sentences = splitSentences(text);
  const counts = sentences.map((s) => countWords(s.text));
  const totalWords = countWords(text);
  let syllables = 0, content = 0, wordTokens = 0;
  for (const m of matches(WORD_RE, text)) {
    syllables += countSyllables(m[0]);
    if (/^\d/.test(m[0])) continue;
    wordTokens++;
    if (!FUNCTION_WORDS.has(fold(m[0]))) content++;
  }
  const sorted = [...counts].sort((a, b) => a - b);
  const median = sorted.length ? (sorted.length % 2 ? sorted[(sorted.length - 1) / 2] ?? 0 : ((sorted[sorted.length / 2 - 1] ?? 0) + (sorted[sorted.length / 2] ?? 0)) / 2) : null;
  const wps = sentences.length ? totalWords / sentences.length : null;
  const spw = totalWords ? syllables / totalWords : null;
  const longSentences = sentences.flatMap((s, i) => (counts[i] ?? 0) > threshold ? [{ start: s.start, end: s.end, words: counts[i] ?? 0, preview: s.text.slice(0, 80) }] : []);

  const passiveCandidates: TextStatistics["passiveCandidates"] = [];
  for (const m of matches(PASSIVE_RE, text)) {
    const participle = fold(m[1] ?? m[2] ?? "");
    if (NOT_PARTICIPLES.has(participle)) continue;
    passiveCandidates.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  const passiveSentences = sentences.filter((s) => passiveCandidates.some((p) => p.start >= s.start && p.start < s.end)).length;

  return {
    characters: text.length,
    words: totalWords,
    sentences: sentences.length,
    paragraphs: paragraphs.length,
    wordsPerSentence: { mean: wps === null ? null : round(wps), max: counts.length ? Math.max(...counts) : null, median: median === null ? null : round(median) },
    sentencesPerParagraph: paragraphs.length ? round(sentences.length / paragraphs.length) : null,
    longSentenceThreshold: threshold,
    longSentences,
    passiveCandidates,
    passiveSentenceShare: sentences.length ? round(passiveSentences / sentences.length, 3) : null,
    readability: {
      fleschReadingEase: wps !== null && spw !== null ? round(206.835 - 1.015 * wps - 84.6 * spw) : null,
      fleschKincaidGrade: wps !== null && spw !== null ? round(0.39 * wps + 11.8 * spw - 15.59) : null,
      syllablesPerWord: spw === null ? null : round(spw, 2),
      note: "English-only heuristic (syllables estimated from spelling). Scientific prose normally scores low on Flesch Reading Ease; use as a relative signal between drafts, not as a quality verdict.",
    },
    lexicalDensity: wordTokens ? round(content / wordTokens, 3) : null,
    notes: [
      "Passive-voice items are candidates: a form of 'be' followed by a past participle (adjectival uses such as 'is related' also match). Passive is normal in Methods sections.",
      "Sentence splitting is heuristic (abbreviations such as 'et al.', 'Fig.', 'e.g.' are protected). Lexical density = share of non-function words among non-numeric words.",
    ],
  };
}

// ---------------------------------------------------------------------------
// 4. Claim strength
// ---------------------------------------------------------------------------

interface StrengthRule { re: RegExp; kind: "booster" | "hedge"; suggestions: string[] }
const rule = (source: string, kind: "booster" | "hedge", suggestions: string[] = []): StrengthRule => ({ re: new RegExp(`(?<![\\p{L}])(?:${source})(?![\\p{L}])`, "giu"), kind, suggestions });

const STRENGTH_RULES: StrengthRule[] = [
  rule("prov(?:e|es|ed|en|ing)", "booster", ["show", "suggest", "provide evidence for", "is consistent with"]),
  rule("clearly", "booster", ["(delete)", "appear to", "the data indicate"]),
  rule("obviously|undoubtedly|unquestionably|undeniably|indisputabl[ey]|certainly", "booster", ["(delete)", "likely", "probably"]),
  rule("without\\s+(?:a\\s+)?doubt|beyond\\s+(?:a\\s+)?(?:reasonable\\s+)?doubt|no\\s+doubt", "booster", ["likely", "the evidence strongly suggests"]),
  rule("definite(?:ly)?|conclusive(?:ly)?|unequivocal(?:ly)?|absolutely|guarantee[sd]?", "booster", ["probably", "strongly suggest", "(delete)"]),
  rule("always", "booster", ["usually", "typically", "in most cases"]),
  rule("never", "booster", ["rarely", "seldom", "in no case observed"]),
  rule("demonstrat(?:e|es|ed|ing)\\s+that", "booster", ["suggest(s) that", "indicate(s) that", "show(s) that (if directly shown)"]),
  rule("confirm(?:s|ed|ing)?", "booster", ["is consistent with", "supports"]),
  rule("it\\s+is\\s+(?:clear|obvious|evident)\\s+that", "booster", ["the results suggest that", "(delete)"]),
  rule("(?!May\\s+\\d)(?:may|might|could)", "hedge"),
  rule("possibly|perhaps|probably|presumably|potentially|likely|unlikely|apparently|arguably|conceivably|somewhat|relatively", "hedge"),
  rule("(?:appear|appears|appeared|seem|seems|seemed)(?:\\s+to)?", "hedge"),
  rule("suggest(?:s|ed)?|indicat(?:e|es|ed)", "hedge"),
  rule("tend(?:s|ed)?\\s+to|to\\s+some\\s+extent|in\\s+part", "hedge"),
];

export interface StrengthItem { kind: "booster" | "hedge"; term: string; start: number; end: number; context: string; suggestions: string[] }
export interface ClaimStrengthReport {
  boosters: StrengthItem[];
  hedges: StrengthItem[];
  counts: { boosters: number; hedges: number; words: number };
  hedgeToBoosterRatio: number | null;
  boostersPer1000Words: number | null;
  hedgesPer1000Words: number | null;
  notes: string[];
}

export function scanClaimStrength(text: string): ClaimStrengthReport {
  const found: StrengthItem[] = [];
  for (const r of STRENGTH_RULES) {
    for (const m of matches(r.re, text)) {
      const start = m.index, end = start + m[0].length;
      // "May" capitalised before a number or comma is almost certainly the month.
      if (/^may$/i.test(m[0]) && m[0] !== "may" && /^\s*[\d,]/.test(text.slice(end, end + 4))) continue;
      found.push({ kind: r.kind, term: m[0], start, end, context: text.slice(Math.max(0, start - 40), Math.min(text.length, end + 40)).replace(/\s+/g, " "), suggestions: r.suggestions });
    }
  }
  found.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const items: StrengthItem[] = [];
  let reach = -1;
  for (const f of found) { if (f.start >= reach) { items.push(f); reach = f.end; } }
  const boosters = items.filter((i) => i.kind === "booster");
  const hedges = items.filter((i) => i.kind === "hedge");
  const words = countWords(text);
  const per1000 = (n: number) => (words ? round((n / words) * 1000, 2) : null);
  return {
    boosters, hedges,
    counts: { boosters: boosters.length, hedges: hedges.length, words },
    hedgeToBoosterRatio: boosters.length ? round(hedges.length / boosters.length, 2) : null,
    boostersPer1000Words: per1000(boosters.length), hedgesPer1000Words: per1000(hedges.length),
    notes: [
      "Review candidates only: strong words are sometimes justified (e.g. 'prove' in a mathematical proof, 'never' for a hard constraint). Hedging verbs such as 'suggest' are also counted as hedges.",
      "hedgeToBoosterRatio is null when no booster was found. Suggested alternatives must be checked against what the data actually support.",
      "English only. Matching is lexical and does not understand negation or quotation.",
    ],
  };
}

// ---------------------------------------------------------------------------
// 5. Consistency
// ---------------------------------------------------------------------------

export interface Variant { form: string; count: number; occurrences: Span[] }
export interface ConsistencyFinding { category: "spelling" | "number-format" | "term"; kind: string; message: string; variants: Variant[] }
export interface ConsistencyReport {
  findings: ConsistencyFinding[];
  dialect: { us: number; uk: number; dominant: "us" | "uk" | "tie" | null };
  notes: string[];
}

// [US regex source, UK regex source]; each is wrapped in word boundaries and matched case-insensitively.
const SPELLING_PAIRS: Array<[string, string]> = [
  ["color(?:s|ed|ing|ful|less)?", "colour(?:s|ed|ing|ful|less)?"],
  ["behavior(?:s|al|ally)?", "behaviour(?:s|al|ally)?"],
  ["favor(?:s|ed|ing|able)?", "favour(?:s|ed|ing|able)?"],
  ["labor(?:s|ed|ing)?", "labour(?:s|ed|ing)?"],
  ["honor(?:s|ed|ing)?", "honour(?:s|ed|ing)?"],
  ["neighbor(?:s|ing)?", "neighbour(?:s|ing)?"],
  ["center(?:s|ed|ing)?", "centre[sd]?|centring"],
  ["analyz(?:e|es|ed|ing|er|ers)", "analys(?:e|ed|ing|er|ers)"],
  ["defense", "defence"],
  ["catalog(?:s|ed)?", "catalogue[sd]?"],
  ["fiber(?:s)?", "fibre(?:s)?"],
  ["gray", "grey"],
  ["judgment(?:s)?", "judgement(?:s)?"],
  ["aluminum", "aluminium"],
  ["sulfur", "sulphur"],
  ["model(?:ed|ing)", "modell(?:ed|ing)"],
  ["label(?:ed|ing)", "labell(?:ed|ing)"],
  ["signal(?:ed|ing)", "signall(?:ed|ing)"],
  ["fulfill(?:s|ed|ing|ment)?", "fulfil(?:s|led|ling|ment)?"],
  ["enrollment", "enrolment"],
  ["artifact(?:s)?", "artefact(?:s)?"],
  ["aging", "ageing"],
  ["mold(?:s|ed|ing)?", "mould(?:s|ed|ing)?"],
  ["skeptic(?:s|al)?", "sceptic(?:s|al)?"],
  ["tumor(?:s)?", "tumour(?:s)?"],
  ["esophag(?:us|eal)", "oesophag(?:us|eal)"],
  ["hemoglobin", "haemoglobin"],
  ["anemi(?:a|c)", "anaemi(?:a|c)"],
  ["pediatric(?:s)?", "paediatric(?:s)?"],
  ["estrogen", "oestrogen"],
  ["leukemia", "leukaemia"],
  ["diarrhea", "diarrhoea"],
  ["percent", "per\\s+cent"],
];
/** Stems for which -ize (US) / -ise (UK) alternation is checked. A curated list avoids false hits such as "advise" or "exercise". */
const IZE_STEMS = "organ|recogn|real|general|special|minim|maxim|optim|util|character|summar|categor|standard|normal|emphas|hypothes|synthes|random|visual|final|priorit|central|stabil|sensit|digit|mobil|neutral|memor|capital|social|rational|symbol|theor|custom|author|civil|critic|individual|harmon|fertil|equal|national|personal|mechan|local|modern|monetar|subsid|unif|polar|crystal|colon|commerc|legitim|idealiz|trivial|westerm".split("|");
const IZE_RE = new RegExp(String.raw`(?<![\p{L}])((?:${[...new Set(IZE_STEMS)].join("|")})[a-z]*?)(iz|is)(e|es|ed|ing|ation|ations|er|ers)(?![\p{L}])`, "giu");

function pushSpan(map: Map<string, Span[]>, key: string, s: Span) {
  const list = map.get(key);
  if (list) list.push(s); else map.set(key, [s]);
}
const toVariants = (map: Map<string, Span[]>): Variant[] => [...map.entries()].map(([form, occurrences]) => ({ form, count: occurrences.length, occurrences }));

export function checkConsistency(text: string): ConsistencyReport {
  const findings: ConsistencyFinding[] = [];
  let us = 0, uk = 0;
  const minority = { us: [] as Span[], uk: [] as Span[] };

  // --- Spelling: same word in both dialects, and overall dialect mix.
  for (const [usSrc, ukSrc] of SPELLING_PAIRS) {
    const usRe = new RegExp(`(?<![\\p{L}])(?:${usSrc})(?![\\p{L}])`, "giu");
    const ukRe = new RegExp(`(?<![\\p{L}])(?:${ukSrc})(?![\\p{L}])`, "giu");
    const usSpans = [...matches(usRe, text)].map((m) => span(text, m.index, m.index + m[0].length));
    const ukSpans = [...matches(ukRe, text)].map((m) => span(text, m.index, m.index + m[0].length));
    us += usSpans.length; uk += ukSpans.length;
    minority.us.push(...usSpans); minority.uk.push(...ukSpans);
    if (usSpans.length && ukSpans.length) {
      findings.push({ category: "spelling", kind: "us-uk-variant", message: `Both US and UK spellings occur (${usSrc.split("(")[0]} / ${ukSrc.split("(")[0]}). Pick one convention.`, variants: [{ form: "US", count: usSpans.length, occurrences: usSpans }, { form: "UK", count: ukSpans.length, occurrences: ukSpans }] });
    }
  }
  const izeGroups = new Map<string, { us: Span[]; uk: Span[] }>();
  for (const m of matches(IZE_RE, text)) {
    const stem = fold(m[1] ?? ""), dialect = fold(m[2] ?? "") === "iz" ? "us" : "uk", suffix = fold(m[3] ?? "");
    const group = izeGroups.get(`${stem}|${suffix}`) ?? { us: [], uk: [] };
    group[dialect].push(span(text, m.index, m.index + m[0].length));
    izeGroups.set(`${stem}|${suffix}`, group);
    if (dialect === "us") { us++; minority.us.push(span(text, m.index, m.index + m[0].length)); } else { uk++; minority.uk.push(span(text, m.index, m.index + m[0].length)); }
  }
  const izeAll = { us: [] as Span[], uk: [] as Span[] };
  for (const g of izeGroups.values()) { izeAll.us.push(...g.us); izeAll.uk.push(...g.uk); }
  if (izeAll.us.length && izeAll.uk.length) {
    findings.push({ category: "spelling", kind: "ize-ise", message: "Both -ize and -ise spellings occur (e.g. organize/organise). Pick one convention (Oxford spelling uses -ize with UK otherwise).", variants: [{ form: "-ize", count: izeAll.us.length, occurrences: izeAll.us }, { form: "-ise", count: izeAll.uk.length, occurrences: izeAll.uk }] });
  }
  const dominant = us === 0 && uk === 0 ? null : us > uk ? "us" : uk > us ? "uk" : "tie";
  if (us > 0 && uk > 0 && dominant !== "tie" && !findings.some((f) => f.kind === "dialect-mix")) {
    const minor = dominant === "us" ? minority.uk : minority.us;
    findings.push({ category: "spelling", kind: "dialect-mix", message: `Text mixes US (${us}) and UK (${uk}) spelling markers; minority-dialect words are listed.`, variants: [{ form: dominant === "us" ? "UK (minority)" : "US (minority)", count: minor.length, occurrences: minor }] });
  }

  // --- Number formats.
  const percent = new Map<string, Span[]>();
  for (const m of matches(/(\d[\d.,]*)([   ]?)%/g, text)) pushSpan(percent, m[2] ? "10 % (space before %)" : "10% (attached)", span(text, m.index, m.index + m[0].length));
  for (const m of matches(/(\d[\d.,]*)\s+(?:percent|per\s+cent)(?![\p{L}])/giu, text)) pushSpan(percent, "10 percent (word)", span(text, m.index, m.index + m[0].length));
  if (percent.size > 1) findings.push({ category: "number-format", kind: "percent-style", message: "Percentages are written in more than one style.", variants: toVariants(percent) });

  const decimals = new Map<string, Span[]>();
  for (const m of matches(/(?<![\d.,])\d+\.\d+(?!\.?\d)/g, text)) pushSpan(decimals, "decimal point (0.5)", span(text, m.index, m.index + m[0].length));
  for (const m of matches(/(?<![\d.,\[(])\d+,\d{1,2}(?![\d\])])/g, text)) pushSpan(decimals, "decimal comma (0,5)", span(text, m.index, m.index + m[0].length));
  if (decimals.size > 1) findings.push({ category: "number-format", kind: "decimal-separator", message: "Both decimal point and decimal comma appear. A decimal-comma match may be a list of numbers such as 'sites 3,5' (check manually).", variants: toVariants(decimals) });

  const thousands = new Map<string, Span[]>();
  for (const m of matches(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?!\d|,\d)/g, text)) pushSpan(thousands, "1,000 (comma)", span(text, m.index, m.index + m[0].length));
  for (const m of matches(/(?<![\d.,])\d{1,3}(?:[   ]\d{3})+(?!\d)/g, text)) pushSpan(thousands, "1 000 (space)", span(text, m.index, m.index + m[0].length));
  for (const m of matches(/(?<![\d.,])\d{5,}(?![\d]|[.,]\d)/g, text)) pushSpan(thousands, "10000 (no separator, 5+ digits)", span(text, m.index, m.index + m[0].length));
  if (thousands.size > 1) findings.push({ category: "number-format", kind: "thousands-separator", message: "Large numbers use different thousands separators.", variants: toVariants(thousands) });

  // --- Terms: hyphenation and capitalisation.
  const hyphenated = new Map<string, { a: string; b: string; spans: Span[] }>();
  for (const m of matches(/(?<![\p{L}\p{N}-])(\p{L}+)-(\p{L}{2,})(?![\p{L}\p{N}-])/gu, text)) {
    const key = `${fold(m[1] ?? "")}|${fold(m[2] ?? "")}`;
    const entry = hyphenated.get(key) ?? { a: fold(m[1] ?? ""), b: fold(m[2] ?? ""), spans: [] };
    entry.spans.push(span(text, m.index, m.index + m[0].length));
    hyphenated.set(key, entry);
  }
  let termFindings = 0;
  for (const { a, b, spans } of hyphenated.values()) {
    if (termFindings >= 100) break;
    const open = [...matches(new RegExp(`(?<![\\p{L}])${a}[ \\u00A0]${b}(?![\\p{L}])`, "giu"), text)].map((m) => span(text, m.index, m.index + m[0].length));
    const closed = [...matches(new RegExp(`(?<![\\p{L}])${a}${b}(?![\\p{L}])`, "giu"), text)].map((m) => span(text, m.index, m.index + m[0].length));
    const variants: Variant[] = [{ form: `${a}-${b} (hyphenated)`, count: spans.length, occurrences: spans }];
    if (open.length) variants.push({ form: `${a} ${b} (open)`, count: open.length, occurrences: open });
    if (closed.length) variants.push({ form: `${a}${b} (closed)`, count: closed.length, occurrences: closed });
    if (variants.length > 1) { findings.push({ category: "term", kind: "hyphenation", message: `"${a}-${b}" is written in more than one form. Hyphenated compounds before a noun are often legitimate; check journal style.`, variants }); termFindings++; }
  }

  // Capitalisation: compare mid-sentence occurrences only.
  type Tok = { word: string; start: number; end: number; skip: boolean };
  const lineSkip = (index: number) => {
    const from = text.lastIndexOf("\n", index - 1) + 1;
    const toRaw = text.indexOf("\n", index);
    const line = text.slice(from, toRaw === -1 ? text.length : toRaw).trim();
    return line.length > 0 && !/[.!?:;,)\]"”]$/.test(line) && countWords(line) <= 12;
  };
  const sentenceStart = (index: number) => index === 0 || /(?:^|[.!?:]["”')\]]*\s+|\n\s*)["“‘'(\[]*$/.test(text.slice(Math.max(0, index - 8), index)) || (index < 8 && /^\s*["“'(\[]*$/.test(text.slice(0, index)));
  const toks: Tok[] = [];
  for (const m of matches(/\p{L}[\p{L}'’]*/gu, text)) {
    const start = m.index, end = start + m[0].length;
    const after = text.slice(end, end + 5);
    const label = /^[  ]+(?:\d|[IVX]+\b)/.test(after);
    toks.push({ word: m[0], start, end, skip: sentenceStart(start) || lineSkip(start) || label });
  }
  const isLower = (w: string) => w === w.toLowerCase();
  const isCap = (w: string) => /^\p{Lu}\p{Ll}+$/u.test(w);
  const uni = new Map<string, { lower: Span[]; cap: Span[] }>();
  for (const t of toks) {
    if (t.skip || t.word.length < 4 || FUNCTION_WORDS.has(fold(t.word))) continue;
    const key = fold(t.word);
    const e = uni.get(key) ?? { lower: [], cap: [] };
    if (isLower(t.word)) e.lower.push(span(text, t.start, t.end)); else if (isCap(t.word)) e.cap.push(span(text, t.start, t.end));
    uni.set(key, e);
  }
  for (const [key, e] of uni) {
    if (termFindings >= 100) break;
    if (e.lower.length && e.cap.length) { findings.push({ category: "term", kind: "capitalisation", message: `"${key}" appears both lower-case and capitalised mid-sentence (proper noun vs common noun may be intended).`, variants: [{ form: "lower-case", count: e.lower.length, occurrences: e.lower }, { form: "Capitalised", count: e.cap.length, occurrences: e.cap }] }); termFindings++; }
  }
  const bi = new Map<string, { lower: Span[]; title: Span[] }>();
  for (let i = 0; i + 1 < toks.length; i++) {
    const a = toks[i], b = toks[i + 1];
    if (!a || !b || a.skip || b.skip || text.slice(a.end, b.start) !== " ") continue;
    if (FUNCTION_WORDS.has(fold(a.word)) || FUNCTION_WORDS.has(fold(b.word)) || a.word.length < 3 || b.word.length < 3) continue;
    const key = `${fold(a.word)} ${fold(b.word)}`;
    const e = bi.get(key) ?? { lower: [], title: [] };
    const s = span(text, a.start, b.end);
    if (isLower(a.word) && isLower(b.word)) e.lower.push(s); else if (isCap(a.word) && isCap(b.word)) e.title.push(s);
    bi.set(key, e);
  }
  for (const [key, e] of bi) {
    if (termFindings >= 100) break;
    if (e.lower.length && e.title.length) { findings.push({ category: "term", kind: "capitalisation", message: `"${key}" is written both in lower case and in Title Case mid-sentence.`, variants: [{ form: "lower case", count: e.lower.length, occurrences: e.lower }, { form: "Title Case", count: e.title.length, occurrences: e.title }] }); termFindings++; }
  }

  return {
    findings,
    dialect: { us, uk, dominant },
    notes: [
      "Review candidates only. English text assumed; spelling checks use a fixed list of US/UK pairs and -ize/-ise stems, not a full dictionary.",
      "Capitalisation and hyphenation checks ignore sentence-initial words, short heading-like lines and 'Table 2'-style labels, but proper nouns that double as common words can still be reported.",
      "Quoted material and reference lists may legitimately use another convention; exclude them from `text` if needed.",
    ],
  };
}
