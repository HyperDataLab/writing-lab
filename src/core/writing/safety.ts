// Meaning-preservation helpers shared by the web app and the MCP tools. Pure: no DOM, IO, time or randomness.
//
// Rules in short (see the per-section comments for details):
//  * Facts = numbers (with sign, comparator and unit attached) + citations (author-year pairs or [n]).
//    Facts are compared as multisets of normalised keys, so moving a number to a different unit,
//    comparator, sign or position in the multiset is a change.
//  * Citations are extracted first and removed from the text, so their years are not bare numbers.
//  * Markers are classified (negation / modal-hedge / lexical-hedge / booster, English + Vietnamese)
//    and compared per class, in both directions.

export type MeaningMarkerClass = "negation" | "modal-hedge" | "lexical-hedge" | "booster";
export type MarkerClasses = Record<MeaningMarkerClass, string[]>;
export type FactKind = "number" | "citation";
export type Fact = { kind: FactKind; key: string; display: string; index: number };

export type MeaningCheck = {
  passed: boolean;
  /** Source facts (numbers and citations) not found in the revision, as display strings. */
  missingEvidence: string[];
  /** All markers found, lower-cased, in text order. */
  markersBefore: string[];
  markersAfter: string[];
  missingNumbers: string[];
  addedNumbers: string[];
  missingCitations: string[];
  addedCitations: string[];
  markerClassesBefore: MarkerClasses;
  markerClassesAfter: MarkerClasses;
  /** Negation count went up (e.g. "did not improve" appeared). */
  addedNegation: boolean;
  /** Negation count went down. */
  lostNegation: boolean;
  /** Hedges (modal + lexical) went from >0 to 0. */
  hedgeLost: boolean;
  /** More booster words than before. */
  boosterAdded: boolean;
  /** Human-readable reasons the marker check failed. */
  markerIssues: string[];
};

// ---------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------

const WORD_CHAR = new RegExp("[\\p{L}\\p{N}]", "u");
function isWordChar(ch: string): boolean { return ch !== "" && WORD_CHAR.test(ch); }

/** Lower-case, strip diacritics (đ -> d). Used for citation surname keys only. */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

function forEachMatch(re: RegExp, text: string, cb: (m: RegExpExecArray) => void): void {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0] === "") { re.lastIndex++; continue; }
    cb(m);
  }
}

function blankSpans(text: string, spans: Array<[number, number]>): string {
  if (!spans.length) return text;
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  let out = "";
  let pos = 0;
  for (const [s, e] of sorted) {
    if (s < pos) continue;
    out += text.slice(pos, s) + " ".repeat(e - s);
    pos = e;
  }
  return out + text.slice(pos);
}

/** Items of `a` not matched by an item of `b`, comparing keys as multisets (counts). */
function multisetExcess(a: Fact[], b: Fact[]): Fact[] {
  const counts = new Map<string, number>();
  for (const f of b) counts.set(f.key, (counts.get(f.key) ?? 0) + 1);
  const out: Fact[] = [];
  for (const f of a) {
    const left = counts.get(f.key) ?? 0;
    if (left > 0) counts.set(f.key, left - 1);
    else out.push(f);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Citations
// ---------------------------------------------------------------------------------------------

const PARTICLES = "[Vv]an|[Vv]on|[Dd]e|[Dd]er|[Dd]en|[Dd]a|[Dd]i|[Dd]el|[Dd]ella|[Ll]e|[Ll]a|[Dd]u|[Bb]in|[Aa]l|[Ee]l|[Dd]os|[Dd]as|[Tt]en|[Tt]er";
const SUR = `(?:(?:${PARTICLES})\\s+)*\\p{Lu}\\p{L}*(?:[-'’]\\p{L}+)*`;
const YEAR = "(?:1[5-9]\\d{2}|20\\d{2})(?!\\d)(?:[a-z](?!\\p{L}))?";
const ET_AL = "\\s+et\\s+al\\.?|\\s+và\\s+cộng\\s+sự|\\s+và\\s+cs\\.?|\\s+cùng\\s+cộng\\s+sự";
const AUTHOR_TAIL = `(?:(?:\\s*,\\s*${SUR})*,?\\s+(?:and|&|và)\\s+${SUR}|${ET_AL})`;

const SEGMENT_RE = new RegExp(`^[^\\p{Lu}\\d;()]{0,40}?(${SUR})[^\\d;()]{0,100}?(${YEAR})`, "u");
const GROUP_RE = new RegExp("[(\\[]([^()\\[\\]]{0,400})[)\\]]", "g");
const NARRATIVE_PAREN_RE = new RegExp(`(${SUR})(?:${AUTHOR_TAIL})?\\s*\\(\\s*(${YEAR})[^()]*\\)`, "gu");
const NARRATIVE_PLAIN_RE = new RegExp(`(${SUR})(?:${AUTHOR_TAIL})\\s*,?\\s*(${YEAR})`, "gu");
const NUMERIC_CITATION_RE = /\[\s*(\d+(?:\s*[-–−,;]\s*\d+)*)\s*\]/g;

// Capitalised words that precede a year but are not author names.
const NOT_AUTHORS = new Set(["table", "figure", "fig", "figs", "section", "chapter", "appendix", "eq", "equation", "study", "group", "phase", "wave", "trial", "results", "model", "version", "volume", "vol", "since", "in", "from", "during", "by", "until", "after", "before", "circa", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]);

function surnameKey(raw: string): string {
  return fold(raw.replace(/['’]s$/i, "")).replace(/[^a-z0-9-]/g, "");
}
function cleanSurname(raw: string): string { return raw.replace(/['’]s$/i, "").replace(/\s+/g, " "); }

function authorYearFact(rawSurname: string, year: string, index: number): Fact | null {
  const key = surnameKey(rawSurname);
  if (!key || NOT_AUTHORS.has(key)) return null;
  const y = year.toLowerCase();
  return { kind: "citation", key: `cite:${key}|${y}`, display: `(${cleanSurname(rawSurname)}, ${year})`, index };
}

function parseSegment(seg: string): { surname: string; year: string } | null {
  const m = SEGMENT_RE.exec(seg);
  if (!m) return null;
  return { surname: m[1] ?? "", year: m[2] ?? "" };
}

function expandNumericCitation(inner: string): number[] {
  const out: number[] = [];
  for (const part of inner.split(/[,;]/)) {
    const range = /^\s*(\d+)\s*[-–−]\s*(\d+)\s*$/.exec(part);
    if (range) {
      const lo = Number(range[1]);
      const hi = Number(range[2]);
      if (hi >= lo && hi - lo <= 200) for (let n = lo; n <= hi; n++) out.push(n);
      else { out.push(lo); out.push(hi); }
    } else if (/^\s*\d+\s*$/.test(part)) out.push(Number(part));
  }
  return out;
}

/** Extract citations and return the text with citation spans blanked out (same length). */
function scanCitations(text: string): { citations: Fact[]; rest: string } {
  const citations: Fact[] = [];
  let work = text;

  // 1. Numeric: [1], [1-3], [1,4]
  let spans: Array<[number, number]> = [];
  forEachMatch(NUMERIC_CITATION_RE, work, (m) => {
    for (const n of expandNumericCitation(m[1] ?? "")) citations.push({ kind: "citation", key: `cite:[${n}]`, display: `[${n}]`, index: m.index });
    spans.push([m.index, m.index + m[0].length]);
  });
  work = blankSpans(work, spans);

  // 2. Parenthetical groups, possibly ";"-separated: (Smith & Jones, 2020; van Dijk, 2019, p. 5)
  spans = [];
  forEachMatch(GROUP_RE, work, (m) => {
    const segments = (m[1] ?? "").split(";").filter((s) => s.trim() !== "");
    const found: Fact[] = [];
    for (const seg of segments) {
      const parsed = parseSegment(seg);
      const fact = parsed ? authorYearFact(parsed.surname, parsed.year, m.index) : null;
      if (!fact) return;
      found.push(fact);
    }
    if (!found.length) return;
    citations.push(...found);
    spans.push([m.index, m.index + m[0].length]);
  });
  work = blankSpans(work, spans);

  // 3. Narrative: Smith (2020), Smith et al. (2020), Nguyen và cộng sự (2020), Smith and Jones (2020)
  //    and without parentheses when a co-author marker is present: Smith et al., 2020
  for (const re of [NARRATIVE_PAREN_RE, NARRATIVE_PLAIN_RE]) {
    spans = [];
    forEachMatch(re, work, (m) => {
      const fact = authorYearFact(m[1] ?? "", m[2] ?? "", m.index);
      if (!fact) return;
      citations.push(fact);
      spans.push([m.index, m.index + m[0].length]);
    });
    work = blankSpans(work, spans);
  }
  return { citations, rest: work };
}

/** Citations only, as facts with normalised keys (first surname folded + year with suffix, or [n]). */
export function extractCitations(text: string): Fact[] {
  return scanCitations(text.normalize("NFC")).citations.sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------------------------------------
// Numbers (en convention for fact tokens: "," thousands, "." decimal)
// ---------------------------------------------------------------------------------------------

const NUMBER_RE = /(?:([<>≤≥±]=?|=)\s*)?([-−])?(\d{1,3}(?:[,  ]\d{3})+(?:\.\d+)?(?!\d)|\d+(?:\.\d+)?|\.\d+)/g;
const GLUED_UNIT_RE = /^(%|[°º][CFKcfk]?|[A-Za-zµμ]+(?:\/[A-Za-zµμ]+)?[²³]?)/;
const SPACED_UNIT_RE = new RegExp(
  "^[ \\u00A0-]?(%|percent(?!\\p{L})|per\\s?cent(?!\\p{L})|[°º][CFK]?|(?:µg|ug|mcg|mg|kg|g|ml|dl|l|mm|cm|km|m|ms|seconds?|secs?|s|minutes?|mins?|hours?|hrs?|h|days?|d|weeks?|wks?|months?|years?|yrs?|y|hz|khz|mhz|ghz|mmhg|mmol|mol|db|kb|mb|gb|tb|bpm|fold)(?![\\p{L}\\p{N}]))",
  "iu",
);
const UNIT_ALIASES: Record<string, string> = {
  percent: "%", "per cent": "%", percentage: "%",
  sec: "s", secs: "s", second: "s", seconds: "s",
  mins: "min", minute: "min", minutes: "min",
  hr: "h", hrs: "h", hour: "h", hours: "h",
  day: "d", days: "d", week: "wk", weeks: "wk", wks: "wk",
  month: "mo", months: "mo", year: "y", years: "y", yr: "y", yrs: "y",
  ug: "µg", mcg: "µg", "μg": "µg",
};
const COMPARATORS: Record<string, string> = { "<=": "≤", ">=": "≥", "=": "", "==": "", "±=": "±" };

function normaliseUnit(raw: string): string {
  const lower = raw.toLowerCase().replace(/μ/g, "µ").replace(/º/g, "°").replace(/\s+/g, " ");
  return UNIT_ALIASES[lower] ?? lower;
}

function scanNumbers(text: string): Fact[] {
  const out: Fact[] = [];
  forEachMatch(NUMBER_RE, text, (m) => {
    const rawCmp = m[1] ?? "";
    let sign = m[2] ?? "";
    let core = m[3] ?? "";
    const coreStart = m.index + m[0].length - core.length;
    if (core.startsWith(".")) {
      const beforeDot = text.charAt(coreStart - 1);
      if (/\d/.test(beforeDot)) return; // part of 1.2.3
      if (isWordChar(beforeDot)) core = core.slice(1); // "Fig.3" -> 3
    }
    if (sign && !rawCmp && isWordChar(text.charAt(m.index - 1))) sign = ""; // "COVID-19": hyphen, not a sign
    if (core.startsWith(".")) core = `0${core}`;
    core = core.replace(/[,  ]/g, "");
    const cmp = rawCmp in COMPARATORS ? (COMPARATORS[rawCmp] ?? "") : rawCmp;
    const rest = text.slice(m.index + m[0].length);
    const glued = GLUED_UNIT_RE.exec(rest);
    const spaced = glued ? null : SPACED_UNIT_RE.exec(rest);
    const unit = normaliseUnit(((glued ?? spaced)?.[1]) ?? "");
    const signNorm = sign ? "-" : "";
    out.push({
      kind: "number",
      key: `num:${cmp}${signNorm}${core}${unit}`,
      display: `${cmp}${signNorm}${core}${unit && unit !== "%" ? unit : ""}`,
      index: m.index,
    });
  });
  return out;
}

/** Numbers (with sign/comparator/unit) and citations, in text order. Citation years are not counted as numbers. */
export function extractFacts(text: string): Fact[] {
  const { citations, rest } = scanCitations(text.normalize("NFC"));
  return [...citations, ...scanNumbers(rest)].sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------------------------------------
// Markers
// ---------------------------------------------------------------------------------------------

type MarkerRule = { re: RegExp; cls: MeaningMarkerClass; guard?: (text: string, end: number) => boolean };
function rule(cls: MeaningMarkerClass, source: string, guard?: MarkerRule["guard"]): MarkerRule {
  return { re: new RegExp(source, "giu"), cls, guard };
}

// Order matters: earlier rules claim their span first, so "without doubt" is a booster, not a negation.
const MARKER_RULES: MarkerRule[] = [
  rule("booster", "(?:without|beyond)\\s+(?:a\\s+|any\\s+)?doubt|không\\s+thể\\s+phủ\\s+nhận|chắc\\s+chắn|rõ\\s+ràng|hiển\\s+nhiên|luôn\\s+luôn|tuyệt\\s+đối|khẳng\\s+định|chứng\\s+minh"),
  rule("booster", "clearly|definitely|certainly|undoubtedly|undeniably|unquestionably|unambiguously|obviously|always|invariably|inevitably|conclusively|strongly|must|prov(?:es?|ed|en|ing)|demonstrat(?:es?|ed|ing)|confirm(?:s|ed|ing)?"),
  rule("negation", "fail(?:s|ed|ing)?\\s+to|không|chưa|chẳng|chả"),
  rule("negation", "cannot|\\p{L}+n['’]t"),
  rule("negation", "no", (text, end) => !/^\.?\s*\d/.test(text.slice(end))), // "No. 5" is a number label
  rule("negation", "not|never|without|neither|none|nothing|nobody|unable|lack(?:s|ed|ing)?"),
  rule("negation", "nor"),
  rule("modal-hedge", "có\\s+thể|có\\s+khả\\s+năng|nhiều\\s+khả\\s+năng|may|might|could"),
  rule("lexical-hedge", "tend(?:s|ed|ing)?\\s+to|có\\s+lẽ|dường\\s+như|hình\\s+như|có\\s+vẻ|cho\\s+thấy|gợi\\s+ý|gợi\\s+mở|xu\\s+hướng|phần\\s+nào|possibly|possible|perhaps|probably|probable|likely|unlikely|seem(?:s|ed|ing|ingly)?|appear(?:s|ed|ing)?|apparently|suggest(?:s|ed|ing)?|indicat(?:es?|ed|ing)|presumably|potentially|arguably|conceivably|plausibly|somewhat|to\\s+some\\s+extent"),
];

function emptyClasses(): MarkerClasses {
  return { negation: [], "modal-hedge": [], "lexical-hedge": [], booster: [] };
}

/** Classify meaning markers (en + vi) in text. Matches are lower-cased and listed in text order. */
export function classifyMarkers(text: string): { all: string[]; classes: MarkerClasses } {
  const src = text.normalize("NFC");
  const claimed = new Uint8Array(src.length);
  const found: Array<{ index: number; text: string; cls: MeaningMarkerClass }> = [];
  const hasNeither = /(?:^|[^\p{L}\p{N}])neither(?![\p{L}\p{N}])/iu.test(src);
  for (const r of MARKER_RULES) {
    r.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = r.re.exec(src))) {
      const start = m.index;
      const end = start + m[0].length;
      const bounded = !isWordChar(src.charAt(start - 1)) && !isWordChar(src.charAt(end));
      let overlap = false;
      for (let i = start; i < end; i++) if (claimed[i]) { overlap = true; break; }
      if (!bounded) { r.re.lastIndex = start + 1; continue; }
      if (overlap) continue;
      if (r.guard && !r.guard(src, end)) continue;
      if (m[0].toLowerCase() === "nor" && hasNeither) continue; // "neither ... nor" is one negation
      claimed.fill(1, start, end);
      found.push({ index: start, text: m[0].toLowerCase().replace(/\s+/g, " "), cls: r.cls });
    }
  }
  found.sort((a, b) => a.index - b.index);
  const classes = emptyClasses();
  for (const f of found) classes[f.cls].push(f.text);
  return { all: found.map((f) => f.text), classes };
}

// ---------------------------------------------------------------------------------------------
// Public checks
// ---------------------------------------------------------------------------------------------

/** Facts (numbers, citations) in `text` that the evidence does not contain (multiset comparison). */
/** Facts of `text` whose value never occurs in `evidence`. Repeating a sourced number is not a fabrication, so this is set-based. */
export function unsupportedFacts(text: string, evidence: string): string[] {
  const known = new Set(extractFacts(evidence).map((f) => f.key));
  const seen = new Set<string>();
  return extractFacts(text)
    .filter((f) => !known.has(f.key) && !seen.has(f.key) && Boolean(seen.add(f.key)))
    .map((f) => f.display);
}

/**
 * Meaning-preservation check. Fails when:
 *  - a source number/citation is missing from the revision (multiset; unit, comparator and sign are part of the number), or
 *  - the negation count changes (either direction), or
 *  - hedges (modal + lexical) drop from >0 to 0, or
 *  - the revision has more booster words than the source.
 * Swapping synonyms inside a class (suggests -> indicates, may -> might, không -> chưa) never fails.
 * Added numbers/citations are reported (addedNumbers, addedCitations) but do not fail on their own.
 */
export function compareMeaning(source: string, revision: string): MeaningCheck {
  const sourceFacts = extractFacts(source);
  const revisionFacts = extractFacts(revision);
  const missing = multisetExcess(sourceFacts, revisionFacts);
  const added = multisetExcess(revisionFacts, sourceFacts);
  const before = classifyMarkers(source);
  const after = classifyMarkers(revision);

  const negBefore = before.classes.negation.length;
  const negAfter = after.classes.negation.length;
  const hedgeBefore = before.classes["modal-hedge"].length + before.classes["lexical-hedge"].length;
  const hedgeAfter = after.classes["modal-hedge"].length + after.classes["lexical-hedge"].length;
  const addedNegation = negAfter > negBefore;
  const lostNegation = negAfter < negBefore;
  const hedgeLost = hedgeBefore > 0 && hedgeAfter === 0;
  const boosterAdded = after.classes.booster.length > before.classes.booster.length;
  const markerIssues: string[] = [];
  if (addedNegation) markerIssues.push(`negation added (${negBefore} -> ${negAfter})`);
  if (lostNegation) markerIssues.push(`negation lost (${negBefore} -> ${negAfter})`);
  if (hedgeLost) markerIssues.push("all hedges removed");
  if (boosterAdded) markerIssues.push("booster added");

  const byKind = (facts: Fact[], kind: FactKind) => facts.filter((f) => f.kind === kind).map((f) => f.display);
  return {
    passed: missing.length === 0 && markerIssues.length === 0,
    missingEvidence: missing.map((f) => f.display),
    markersBefore: before.all,
    markersAfter: after.all,
    missingNumbers: byKind(missing, "number"),
    addedNumbers: byKind(added, "number"),
    missingCitations: byKind(missing, "citation"),
    addedCitations: byKind(added, "citation"),
    markerClassesBefore: before.classes,
    markerClassesAfter: after.classes,
    addedNegation,
    lostNegation,
    hedgeLost,
    boosterAdded,
    markerIssues,
  };
}

// ---------------------------------------------------------------------------------------------
// Locale-aware numbers (for translation checks)
// ---------------------------------------------------------------------------------------------

export type NumberLocale = "en" | "vi";
type NumToken = { value: number; soft: boolean };

const EN_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, halves: 0.5 };
const VI_WORDS: Record<string, number> = { "một": 1, hai: 2, ba: 3, "bốn": 4, "năm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9, "mười": 10, "nửa": 0.5 };
const EN_MULTIPLIERS: Record<string, number> = { hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 };
const VI_MULTIPLIERS: Record<string, number> = { "trăm": 100, "nghìn": 1000, "ngàn": 1000, "triệu": 1e6, "tỷ": 1e9, "tỉ": 1e9, "mươi": 10 };
// "năm" also means "year"; skip it right after these words or right before a digit.
const VI_NAM_PREV_BLOCK = new Set(["mỗi", "hàng", "trong", "qua", "cuối", "đầu", "nhiều", "những", "các", "vài", "mấy", "từ", "vào", "hết"]);

const TOKEN_RE = new RegExp("(\\d+(?:[.,\\u00A0\\u202F ]\\d+)*)|([.,]\\d+)|(\\p{L}+)", "gu");

function parseNumberRun(run: string, locale: NumberLocale): number[] {
  const thousands = locale === "vi" ? "." : ",";
  const decimal = locale === "vi" ? "," : ".";
  const esc = (c: string) => `\\${c}`;
  // Space / NBSP thousands: "10 000", "1 234,5". Merge groups only when the head is 1-3 digits and tails are exactly 3.
  const groups = run.split(/[   ]/);
  const merged: string[] = [];
  for (const g of groups) {
    const prev = merged[merged.length - 1];
    if (prev !== undefined && /^\d{1,3}(?: \d{3})*$/.test(prev) && /^\d{3}(?:[.,]\d+)?$/.test(g)) merged[merged.length - 1] = `${prev} ${g}`;
    else merged.push(g);
  }
  const out: number[] = [];
  const thousandsRe = new RegExp(`^\\d{1,3}(?:${esc(thousands)}\\d{3})+(?:${esc(decimal)}\\d+)?$`);
  for (const part of merged) {
    const compact = part.replace(/ /g, "");
    if (/^\d+$/.test(compact)) out.push(Number(compact));
    else if (thousandsRe.test(compact)) out.push(Number(compact.split(thousands).join("").replace(decimal, ".")));
    else if (new RegExp(`^\\d+${esc(decimal)}\\d+$`).test(compact)) out.push(Number(compact.replace(decimal, ".")));
    else if (locale === "vi" && /^\d+\.\d{1,2}$/.test(compact)) out.push(Number(compact)); // vi text often uses "0.05"
    else for (const piece of compact.split(/[.,]/)) if (piece !== "") out.push(Number(piece));
  }
  return out;
}

function scanLocaleNumbers(text: string, locale: NumberLocale, skipCitations: boolean): NumToken[] {
  const src0 = text.normalize("NFC");
  const src = skipCitations ? scanCitations(src0).rest : src0;
  const words = locale === "vi" ? VI_WORDS : EN_WORDS;
  const multipliers = locale === "vi" ? VI_MULTIPLIERS : EN_MULTIPLIERS;
  const tokens: NumToken[] = [];
  let lastEnd = -1;
  let lastWasNumber = false;
  let lastWasMultiplied = false;
  let prevWord = "";
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  const nextWord = (from: number): string => {
    const nm = /^[^\p{L}\p{N}]*(\p{L}+)/u.exec(src.slice(from));
    return nm ? (nm[1] ?? "").toLowerCase() : "";
  };
  while ((m = TOKEN_RE.exec(src))) {
    const start = m.index;
    const end = start + m[0].length;
    const adjacent = lastEnd >= 0 && /^\s*$/.test(src.slice(lastEnd, start));
    if (m[2] !== undefined && isWordChar(src.charAt(start - 1))) continue;
    if (m[1] !== undefined || m[2] !== undefined) {
      let run = m[1] ?? m[2] ?? "";
      let values: number[];
      if (m[2] !== undefined) {
        const decimalChar = run.charAt(0);
        if (decimalChar === (locale === "vi" ? "," : ".") || (locale === "vi" && decimalChar === ".")) values = [Number(`0.${run.slice(1)}`)];
        else { values = [Number(run.slice(1))]; }
      } else {
        // trailing separators/spaces are not matched by the pattern, so run is clean
        run = run.trim();
        values = parseNumberRun(run, locale);
      }
      const negative = m[1] !== undefined && /^[-−]$/.test(src.charAt(start - 1)) && !isWordChar(src.charAt(start - 2));
      values.forEach((v, i) => tokens.push({ value: negative && i === 0 ? -v : v, soft: false }));
      lastWasNumber = values.length > 0;
      lastWasMultiplied = false;
      prevWord = "";
    } else {
      const word = (m[3] ?? "").toLowerCase();
      const mult = multipliers[word];
      const last = tokens[tokens.length - 1];
      if (mult !== undefined && last && lastWasNumber && adjacent && !lastWasMultiplied && (word !== "mươi" || (last.value >= 2 && last.value <= 9))) {
        last.value = Math.round(last.value * mult * 1e9) / 1e9;
        lastWasMultiplied = true;
      } else if (mult !== undefined && word !== "mươi") {
        tokens.push({ value: mult, soft: true });
        lastWasNumber = true;
        lastWasMultiplied = true;
      } else if (words[word] !== undefined) {
        const next = nextWord(end);
        const skip = locale === "vi" && ((word === "năm" && (VI_NAM_PREV_BLOCK.has(prevWord) || /^\s*\d/.test(src.slice(end)))) || (word === "một" && next === "nửa"));
        if (!skip) { tokens.push({ value: words[word] ?? 0, soft: true }); lastWasNumber = true; lastWasMultiplied = false; }
        else lastWasNumber = false;
      } else lastWasNumber = false;
      prevWord = word;
    }
    lastEnd = end;
  }
  return tokens;
}

/**
 * Numeric values in text under a locale convention. en: "," thousands, "." decimal; vi: "." thousands,
 * "," decimal (a vi "0.05"/"1.5" with 1-2 decimals is read as a decimal point). ".05" = 0.05; "10 000" = 10000;
 * leading minus gives negatives. Small number words (en one..ten, half; vi một..mười, nửa) and multipliers
 * (hundred/thousand/million, trăm/nghìn/triệu) are mapped too. Citations are skipped by default so their years
 * are not counted.
 */
export function extractNumbers(text: string, locale: NumberLocale, options: { skipCitations?: boolean } = {}): number[] {
  return scanLocaleNumbers(text, locale, options.skipCitations ?? true).map((t) => t.value);
}

/**
 * Compare numbers across (possibly different) locales, by value, as multisets.
 * `missing` = in source but not output; `added` = in output but not source.
 * Word-derived numbers are "soft": they cancel digits on the other side, but an unmatched soft value is only
 * reported when the other side also has something unmatched (so idioms like "một số"/"one of" do not false-fail).
 */
export function compareNumbers(source: string, srcLocale: NumberLocale, output: string, outLocale: NumberLocale): { missing: number[]; added: number[] } {
  const a = scanLocaleNumbers(source, srcLocale, true);
  const b = scanLocaleNumbers(output, outLocale, true);
  const cancel = (xs: NumToken[], ys: NumToken[], xSoft: boolean | null, ySoft: boolean | null) => {
    for (const x of [...xs]) {
      if (xSoft !== null && x.soft !== xSoft) continue;
      const i = ys.findIndex((y) => y.value === x.value && (ySoft === null || y.soft === ySoft));
      if (i >= 0) { ys.splice(i, 1); xs.splice(xs.indexOf(x), 1); }
    }
  };
  cancel(a, b, false, false);
  cancel(a, b, true, false); // soft source vs hard output
  cancel(b, a, true, false); // soft output vs hard source
  cancel(a, b, true, true);
  const sortNum = (xs: number[]) => xs.sort((p, q) => p - q);
  const missing = a.filter((t) => !t.soft || b.length > 0).map((t) => t.value);
  const added = b.filter((t) => !t.soft || a.length > 0).map((t) => t.value);
  return { missing: sortNum(missing), added: sortNum(added) };
}

// ---------------------------------------------------------------------------------------------
// Word diff
// ---------------------------------------------------------------------------------------------

export type DiffPart = { value: string; type: "same" | "added" | "removed" };
/** LCS matrix cell budget; above it, diffWords trims the common prefix/suffix and emits one coarse block. */
export const DIFF_CELL_LIMIT = 2_500_000;

export function diffWords(before: string, after: string): DiffPart[] {
  const left = before.split(/(\s+)/);
  const right = after.split(/(\s+)/);
  if ((left.length + 1) * (right.length + 1) <= DIFF_CELL_LIMIT) return lcsDiff(left, right);

  let head = 0;
  while (head < left.length && head < right.length && left[head] === right[head]) head++;
  let tail = 0;
  while (tail < left.length - head && tail < right.length - head && left[left.length - 1 - tail] === right[right.length - 1 - tail]) tail++;
  const lm = left.slice(head, left.length - tail);
  const rm = right.slice(head, right.length - tail);
  const result: DiffPart[] = [];
  if (head) result.push({ value: left.slice(0, head).join(""), type: "same" });
  if ((lm.length + 1) * (rm.length + 1) <= DIFF_CELL_LIMIT) result.push(...lcsDiff(lm, rm));
  else {
    if (lm.length) result.push({ value: lm.join(""), type: "removed" });
    if (rm.length) result.push({ value: rm.join(""), type: "added" });
  }
  if (tail) result.push({ value: left.slice(left.length - tail).join(""), type: "same" });
  return result;
}

function lcsDiff(left: string[], right: string[]): DiffPart[] {
  const width = right.length + 1;
  const lcs = new Int32Array((left.length + 1) * width);
  for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) {
    lcs[i * width + j] = left[i] === right[j]
      ? (lcs[(i + 1) * width + j + 1] ?? 0) + 1
      : Math.max(lcs[(i + 1) * width + j] ?? 0, lcs[i * width + j + 1] ?? 0);
  }
  const result: DiffPart[] = [];
  let i = 0, j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) { result.push({ value: left[i] ?? "", type: "same" }); i++; j++; }
    else if ((lcs[(i + 1) * width + j] ?? 0) >= (lcs[i * width + j + 1] ?? 0)) { result.push({ value: left[i] ?? "", type: "removed" }); i++; }
    else { result.push({ value: right[j] ?? "", type: "added" }); j++; }
  }
  while (i < left.length) { result.push({ value: left[i] ?? "", type: "removed" }); i++; }
  while (j < right.length) { result.push({ value: right[j] ?? "", type: "added" }); j++; }
  return result;
}
