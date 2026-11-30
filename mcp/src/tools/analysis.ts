import { z } from "zod";
import { checkAbbreviations, checkCitations, checkConsistency, scanClaimStrength, textStatistics } from "@/core/writing/analysis";
import { errorResult, jsonResult, type Registrar } from "../types.js";

const MAX_CHARS = 2_000_000;
const manuscript = (what: string) => z.string().min(1).max(MAX_CHARS).describe(what);

/** A reference list may arrive as an array of entries, or as one string (one entry per line, or blank-line separated). */
export function splitReferenceList(value: string | string[]): string[] {
  if (Array.isArray(value)) return value;
  if (/\n[ \t\r]*\n/.test(value)) return value.split(/\n[ \t\r]*\n/).map((entry) => entry.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export const register: Registrar = (server) => {
  server.registerTool("check_citations", {
    title: "Check citations against reference list",
    description: "Deterministic (no LLM) citation cross-check. Detects author-year citations ((Smith, 2020), (Smith & Lee, 2020), (Smith et al., 2020)), narrative citations (Smith (2020)) and numeric citations ([1], [1-3], [1,4]) with character offsets. Reports in-text citations with no matching reference, references never cited, numeric citations out of range, and numeric references first cited out of order. Matching uses first-author surname + year, tolerant of case, diacritics and 'et al.'. All results are review candidates, not errors: pass only the manuscript body as `text` (not the reference list); formats the heuristics cannot parse are not detected.",
    inputSchema: {
      text: manuscript("Manuscript body text (without the reference list)."),
      references: z.union([z.string(), z.array(z.string())]).describe("Reference list: an array of entries, or one string with one entry per line (or blank-line separated). Optional leading '[1]' or '1.' numbering is used for numeric checks."),
    },
  }, async ({ text, references }) => {
    try { return jsonResult(checkCitations(text, splitReferenceList(references))); } catch (error) { return errorResult(error); }
  });

  server.registerTool("check_abbreviations", {
    title: "Check abbreviations",
    description: "Deterministic (no LLM) acronym check. Finds acronyms (2+ capitals, optional digits or plural s) with character offsets and reports ones used before being defined, never defined, defined more than once, defined but used 0-1 times afterwards, and definitions whose letters do not match the preceding words. Recognises 'Full Term (ABBR)' and 'ABBR (full term)'. A short allowlist of common abbreviations (DNA, USA, PDF, Roman numerals...) is ignored and can be extended with `ignore`. Candidates for human review only; all-caps heading lines are skipped; English-oriented.",
    inputSchema: {
      text: manuscript("Manuscript text."),
      ignore: z.array(z.string()).optional().describe("Extra abbreviations to ignore (e.g. ones the journal allows undefined)."),
    },
  }, async ({ text, ignore }) => {
    try { return jsonResult(checkAbbreviations(text, { ignore })); } catch (error) { return errorResult(error); }
  });

  server.registerTool("text_statistics", {
    title: "Text statistics and readability",
    description: "Deterministic (no LLM) text statistics: word, sentence and paragraph counts, mean/median/max sentence length, long sentences (default > 35 words) with character offsets, passive-voice candidates (be-verb + past participle heuristic) with offsets, Flesch Reading Ease, Flesch-Kincaid grade and lexical density. Readability formulas and the passive heuristic are English-only and approximate (syllables are estimated from spelling); use them as relative signals between drafts, not verdicts. Passive voice is often appropriate in Methods.",
    inputSchema: {
      text: manuscript("Text to analyse (English)."),
      longSentenceWords: z.number().int().min(5).max(200).optional().describe("Word count above which a sentence is listed as long. Default 35."),
    },
  }, async ({ text, longSentenceWords }) => {
    try { return jsonResult(textStatistics(text, { longSentenceWords })); } catch (error) { return errorResult(error); }
  });

  server.registerTool("scan_claim_strength", {
    title: "Scan claim strength (boosters and hedges)",
    description: "Deterministic (no LLM) scan for overclaiming 'booster' words (prove, clearly, undoubtedly, always, never, definitely, demonstrates that, confirms...) and hedging words (may, might, possibly, appears to, suggests, tends to...), each with character offsets, context and, for boosters, softer alternatives. Also returns counts, per-1000-word rates and a hedge-to-booster ratio (null when there are no boosters). Review candidates only: strong wording can be justified by the evidence (e.g. mathematical proofs); suggestions must be checked against the data. English only; lexical matching ignores negation and quotations.",
    inputSchema: { text: manuscript("Manuscript text (English).") },
  }, async ({ text }) => {
    try { return jsonResult(scanClaimStrength(text)); } catch (error) { return errorResult(error); }
  });

  server.registerTool("check_consistency", {
    title: "Check consistency of spelling, numbers and terms",
    description: "Deterministic (no LLM) consistency check within one text, with character offsets for every variant: US vs UK spelling (color/colour, analyze/analyse, -ize/-ise for common stems, and an overall dialect mix), number formatting (10% vs 10 % vs 10 percent, decimal point vs decimal comma, thousands separators), and the same term written with different hyphenation (e-mail/email, long-term/long term) or capitalisation (machine learning/Machine Learning). Review candidates only: uses fixed word lists, not a dictionary, so proper nouns, quotations and reference lists can cause false positives. English-oriented.",
    inputSchema: { text: manuscript("Manuscript text.") },
  }, async ({ text }) => {
    try { return jsonResult(checkConsistency(text)); } catch (error) { return errorResult(error); }
  });
};
