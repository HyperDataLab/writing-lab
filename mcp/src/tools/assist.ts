import { z } from "zod";
import { compareMeaning, diffWords, unsupportedFacts } from "@/core/writing/safety";
import { MOVES, SECTIONS } from "../bank/phrases.js";
import { askJson } from "../llm.js";
import { errorResult, jsonResult, type Registrar } from "../types.js";

// Shared guardrail appended to every system prompt in this file.
const NO_INVENTION = "Never invent facts, numbers, statistics, names, citations or references. Use only what the supplied text contains. Return a JSON object only.";

const PARAPHRASE_SYSTEM = `You are a careful academic-editing assistant that rewrites a passage for clarity or register. This is a language-editing tool for the author's own text: it is NOT a way to evade plagiarism checks or AI-text detectors, and you must not attempt to disguise the origin of the text or of any source. Preserve every claim, number, citation, negation, hedge, modality and level of certainty; do not add or remove information. Keep technical terms unless asked to simplify. ${NO_INVENTION} Return JSON: {"rewrittenText": string, "rationale": string}.`;
const TRANSLATE_SYSTEM = `You are an academic translator (Vietnamese and English). Translate faithfully and in natural academic register. Preserve every number (with its unit), percentage, statistic, citation (e.g. (Smith, 2020), [3]), proper name and the strength of hedging or certainty (may, suggests, clearly...). Do not summarise, add or omit content. Keep citations in their original form. ${NO_INVENTION} Return JSON: {"translation": string, "glossary": [{"source": string, "target": string}], "notes": string[]}. glossary lists key domain terms (5-15) as source-language/target-language pairs; notes lists any ambiguity you had to resolve.`;
const ABSTRACT_SYSTEM = `You write abstracts for scientific papers strictly from the supplied section texts. Every sentence must be supported by the sources; copy numbers, statistics and citations exactly as they appear. Do not add background, interpretation or claims that are not in the sources. If a part cannot be written from the sources, leave it as an empty string and name it in "missing". Keep the hedging strength of the source. Avoid citations unless essential. ${NO_INVENTION}`;
const REVIEW_SYSTEM = `You are a rigorous but fair peer reviewer. You critique; you NEVER rewrite, correct or supply replacement wording for the text. Every issue must quote an exact, contiguous, verbatim excerpt from the manuscript text (copy-paste, no ellipses, no paraphrase) that the issue is about. Describe fixes only as a direction (e.g. "report the effect size"), never as rewritten sentences. Do not claim facts about the field or cite literature that is not in the text. ${NO_INVENTION}`;
const TITLE_SYSTEM = `You propose titles for a scientific paper using only the supplied abstract/summary. Do not introduce any concept, number, method or finding that is absent from it, and do not overstate certainty. ${NO_INVENTION}`;

const str = (value: unknown) => (typeof value === "string" ? value : "");
const strList = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const wordCount = (text: string) => (text.trim().match(/\S+/g) ?? []).length;
const norm = (text: string) => text.replace(/\s+/g, " ").trim();
const langNote = (language?: "en" | "vi") => (language === "vi" ? " Write all explanatory output in Vietnamese." : language === "en" ? " Write all explanatory output in English." : "");
/** Treat "3,5" (vi decimal) and "3.5" alike so the number check works across languages. */
const unifyDecimals = (text: string) => text.replace(/(\d),(\d)/g, "$1.$2");

/** Locate a verbatim quote (whitespace-insensitive, then case-insensitive). Returns start index in `text` or -1. */
function locateQuote(text: string, quote: string): number {
  const q = quote.trim();
  if (!q) return -1;
  const direct = text.indexOf(q);
  if (direct >= 0) return direct;
  const pattern = q.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  return text.search(new RegExp(pattern, "i"));
}

const SECTION_SOURCE_KEYS = ["introduction", "methods", "results", "discussion", "conclusion"] as const;

export const register: Registrar = (server) => {
  server.registerTool("paraphrase_text", {
    title: "Paraphrase for clarity or register",
    description: "Rewrite the author's own passage for clarity, concision, formality or simpler wording while preserving claims, numbers, citations, negation and hedging. Always runs the meaning check and unsupported-fact check and returns passed/warning plus a word diff. NOT intended to evade plagiarism detection or AI-text detectors, and it will not hide the origin of copied text: use it for language editing of your own writing, and cite sources properly.",
    inputSchema: {
      text: z.string().min(1).describe("The passage to rewrite."),
      mode: z.enum(["clarify", "concise", "formal", "simplify"]).describe("clarify: remove ambiguity; concise: cut wordiness; formal: academic register; simplify: plainer wording for a wider audience."),
      context: z.string().optional().describe("Optional context (section, discipline, audience)."),
      language: z.enum(["en", "vi"]).optional().describe("Language of the explanatory rationale (the passage keeps its own language)."),
    },
  }, async ({ text, mode, context, language }) => {
    try {
      const { data, model } = await askJson<{ rewrittenText?: unknown; rationale?: unknown }>([
        { role: "system", content: PARAPHRASE_SYSTEM + langNote(language) },
        { role: "user", content: JSON.stringify({ mode, context: context ?? "", sourceText: text }) },
      ]);
      const rewrittenText = str(data.rewrittenText);
      if (!rewrittenText.trim()) throw new Error("Model returned no rewrittenText.");
      const meaningCheck = compareMeaning(text, rewrittenText);
      const added = unsupportedFacts(rewrittenText, text);
      const passed = meaningCheck.passed && added.length === 0;
      return jsonResult({
        mode, rewrittenText, rationale: str(data.rationale), meaningCheck, unsupportedFacts: added, passed,
        warning: passed ? null : "MEANING CHECK FAILED: numbers/citations were dropped or added, or hedging/negation markers were lost. Review before using.",
        notice: "Language editing of your own text only; not for evading plagiarism or AI-detection. Cite your sources.",
        diff: diffWords(text, rewrittenText), model,
      });
    } catch (error) { return errorResult(error); }
  });

  server.registerTool("translate_academic", {
    title: "Translate academic text (vi/en)",
    description: "Translate academic text between Vietnamese and English, preserving numbers, units, citations and hedging strength. Verifies that every number and citation of the source survives in the translation (and that none are added; decimal comma/point differences are tolerated) and returns a glossary of key term pairs. Check numberCitationCheck.passed before using the result.",
    inputSchema: {
      text: z.string().min(1).describe("The text to translate."),
      direction: z.enum(["vi-en", "en-vi"]).describe("vi-en: Vietnamese to English; en-vi: English to Vietnamese."),
      field: z.string().optional().describe("Optional discipline, used to choose terminology."),
    },
  }, async ({ text, direction, field }) => {
    try {
      const [from, to] = direction === "vi-en" ? ["Vietnamese", "English"] : ["English", "Vietnamese"];
      const { data, model } = await askJson<{ translation?: unknown; glossary?: unknown; notes?: unknown }>([
        { role: "system", content: TRANSLATE_SYSTEM },
        { role: "user", content: JSON.stringify({ from, to, field: field ?? "", text }) },
      ]);
      const translation = str(data.translation);
      if (!translation.trim()) throw new Error("Model returned no translation.");
      const glossary = Array.isArray(data.glossary)
        ? data.glossary.flatMap((g: { source?: unknown; target?: unknown }) => (str(g?.source) && str(g?.target) ? [{ source: str(g.source), target: str(g.target) }] : []))
        : [];
      const src = unifyDecimals(text), out = unifyDecimals(translation);
      // Only numbers/citations are checked: hedging markers are English words and would misfire across languages.
      const missing = compareMeaning(src, out).missingEvidence;
      const added = unsupportedFacts(out, src);
      const passed = missing.length === 0 && added.length === 0;
      return jsonResult({
        direction, translation, glossary, notes: strList(data.notes),
        numberCitationCheck: { passed, missingInTranslation: missing, addedInTranslation: added },
        warning: passed ? null : "NUMBER/CITATION CHECK FAILED: some numbers or citations were lost, changed or added. Compare with the source before using.",
        model,
      });
    } catch (error) { return errorResult(error); }
  });

  server.registerTool("abstract_from_sections", {
    title: "Build abstract from sections",
    description: "Build a structured (Background/Objective/Methods/Results/Conclusion) or unstructured abstract strictly from the section texts you supply, within a word limit. Reports the word count and flags any number or citation in the abstract that is not present in the sources (unsupportedFacts); lists parts that could not be written for lack of source material. Does not invent background or findings.",
    inputSchema: {
      introduction: z.string().optional().describe("Introduction text (or its aim/gap)."),
      methods: z.string().optional().describe("Methods text."),
      results: z.string().optional().describe("Results text."),
      discussion: z.string().optional().describe("Discussion text."),
      conclusion: z.string().optional().describe("Conclusion text."),
      format: z.enum(["structured", "unstructured"]).optional().default("unstructured"),
      maxWords: z.number().int().min(50).max(600).optional().default(250).describe("Word limit for the abstract (default 250)."),
      language: z.enum(["en", "vi"]).optional().describe("Abstract language (default en)."),
    },
  }, async (args) => {
    try {
      const sources = SECTION_SOURCE_KEYS.flatMap((key) => (args[key]?.trim() ? [[key, args[key] as string] as const] : []));
      if (sources.length === 0) throw new Error("Provide at least one section text.");
      const format = args.format ?? "unstructured", maxWords = args.maxWords ?? 250, language = args.language ?? "en";
      const sourceText = sources.map(([k, v]) => `${k.toUpperCase()}:\n${v}`).join("\n\n");
      const shape = format === "structured"
        ? `{"parts": [{"label": "Background"|"Objective"|"Methods"|"Results"|"Conclusion", "text": string}], "missing": string[]}`
        : `{"abstract": string, "missing": string[]}`;
      const { data, model } = await askJson<{ abstract?: unknown; parts?: unknown; missing?: unknown }>([
        { role: "system", content: ABSTRACT_SYSTEM },
        { role: "user", content: `Write a ${format} abstract of at most ${maxWords} words in ${language === "vi" ? "Vietnamese" : "English"}. Return JSON: ${shape}.\n\nSources:\n${sourceText}` },
      ], { temperature: 0.2 });
      const parts = Array.isArray(data.parts)
        ? data.parts.flatMap((p: { label?: unknown; text?: unknown }) => (str(p?.label) && str(p?.text).trim() ? [{ label: str(p.label), text: str(p.text).trim() }] : []))
        : [];
      const abstract = format === "structured" && parts.length ? parts.map((p) => `${p.label}: ${p.text}`).join("\n") : str(data.abstract).trim();
      if (!abstract) throw new Error("Model returned no abstract.");
      const added = unsupportedFacts(abstract, sourceText);
      const words = wordCount(abstract);
      const passed = added.length === 0 && words <= maxWords;
      return jsonResult({
        format, abstract, ...(format === "structured" ? { parts } : {}), wordCount: words, maxWords, withinLimit: words <= maxWords,
        missing: strList(data.missing), unsupportedFacts: added, passed,
        warning: added.length ? "Numbers/citations in the abstract are not in the supplied sections (possible fabrication). Remove or verify them." : words > maxWords ? "Abstract exceeds the word limit." : null,
        model,
      });
    } catch (error) { return errorResult(error); }
  });

  server.registerTool("review_manuscript", {
    title: "Reviewer-style critique",
    description: "Peer-review style critique of one section or a whole draft: major and minor issues, each tied to an exact quote that is verified to exist in the text (unverifiable ones are returned with anchored:false), questions a reviewer would ask, and a checklist score against the moves the writing bank expects for that section. It critiques only and never rewrites the text.",
    inputSchema: {
      text: z.string().min(1).describe("The section or full draft to review."),
      sectionType: z.enum([...SECTIONS, "full_draft"]).optional().default("full_draft").describe("Section under review (default full_draft)."),
      context: z.string().optional().describe("Optional context, e.g. target journal, study type."),
      language: z.enum(["en", "vi"]).optional().describe("Language of the review comments (default en)."),
    },
  }, async ({ text, sectionType, context, language }) => {
    try {
      const kind = sectionType ?? "full_draft";
      const expected = MOVES.filter((m) => kind === "full_draft" || m.section === kind);
      const expectedList = expected.map((m) => `${m.section}/${m.move}: ${m.description}`).join("\n");
      const prompt = `Review this ${kind === "full_draft" ? "manuscript draft" : `${kind} section`}.${context ? ` Context: ${context}.` : ""}
Return JSON: {"summary": string, "majorIssues": [{"issue": string, "quote": string, "why": string, "direction": string}], "minorIssues": [same shape], "questions": string[], "checklist": [{"move": "<section>/<move> exactly as listed", "present": boolean, "quote": string}]}.
"quote" must be copied verbatim from the text (use "" only when a checklist move is absent). "direction" says what kind of change is needed, never replacement wording. Major issues: threats to validity, unsupported claims, missing essentials. Minor: clarity, consistency, presentation.
Expected moves (one checklist entry for each):
${expectedList}

TEXT:
${text}`;
      const { data, model } = await askJson<Record<string, unknown>>([{ role: "system", content: REVIEW_SYSTEM + langNote(language) }, { role: "user", content: prompt }], { temperature: 0.3 });
      const anchorIssues = (value: unknown) => (Array.isArray(value) ? value : []).flatMap((raw: Record<string, unknown>) => {
        const issue = str(raw?.issue);
        if (!issue) return [];
        const quote = str(raw?.quote);
        const index = locateQuote(text, quote);
        return [{ issue, why: str(raw?.why), direction: str(raw?.direction), quote, anchored: index >= 0, ...(index >= 0 ? { offset: index } : {}) }];
      });
      const majorIssues = anchorIssues(data.majorIssues), minorIssues = anchorIssues(data.minorIssues);
      const reported = new Map<string, { present: boolean; quote: string }>();
      for (const raw of Array.isArray(data.checklist) ? data.checklist as Array<Record<string, unknown>> : []) {
        reported.set(str(raw?.move), { present: raw?.present === true, quote: str(raw?.quote) });
      }
      const checklist = expected.map((m) => {
        const key = `${m.section}/${m.move}`;
        const r = reported.get(key);
        const verified = !!r?.present && locateQuote(text, r.quote) >= 0;
        return { move: key, description: m.description, present: verified, evidenceQuote: verified ? r?.quote ?? "" : "", ...(r?.present && !verified ? { note: "Model claimed this move but its evidence quote was not found in the text; counted as absent." } : {}) };
      });
      const presentCount = checklist.filter((c) => c.present).length;
      return jsonResult({
        sectionType: kind, summary: str(data.summary), majorIssues, minorIssues, questions: strList(data.questions), checklist,
        checklistScore: { present: presentCount, expected: checklist.length, percent: checklist.length ? Math.round((presentCount / checklist.length) * 100) : 0 },
        unanchoredIssues: [...majorIssues, ...minorIssues].filter((i) => !i.anchored).length,
        notice: "Critique only; no text was rewritten. Treat unanchored issues with caution.",
        model,
      });
    } catch (error) { return errorResult(error); }
  });

  server.registerTool("suggest_title", {
    title: "Suggest paper titles",
    description: "Suggest 3-5 title options from an abstract or summary, each with its type (descriptive, declarative or question), word count and keywords. Titles use only concepts present in the supplied text; any number in a title that is absent from the source is flagged, and keywords not found in the source are marked.",
    inputSchema: {
      abstract: z.string().min(1).describe("Abstract or summary of the paper."),
      count: z.number().int().min(3).max(5).optional().default(4).describe("How many options (3-5)."),
      language: z.enum(["en", "vi"]).optional().describe("Title language (default en)."),
      maxWords: z.number().int().min(5).max(40).optional().describe("Optional maximum words per title."),
    },
  }, async ({ abstract, count, language, maxWords }) => {
    try {
      const n = count ?? 4;
      const { data, model } = await askJson<{ titles?: unknown }>([
        { role: "system", content: TITLE_SYSTEM },
        { role: "user", content: `Propose ${n} different titles in ${language === "vi" ? "Vietnamese" : "English"}${maxWords ? `, each at most ${maxWords} words` : ""}. Mix the types: "descriptive" (names topic and design), "declarative" (states the main finding), "question". Return JSON: {"titles": [{"title": string, "type": "descriptive"|"declarative"|"question", "keywords": string[]}]}.\n\nABSTRACT:\n${abstract}` },
      ], { temperature: 0.5 });
      const types = ["descriptive", "declarative", "question"] as const;
      const haystack = abstract.toLowerCase();
      const titles = (Array.isArray(data.titles) ? data.titles : []).flatMap((raw: Record<string, unknown>) => {
        const title = str(raw?.title).trim();
        if (!title) return [];
        const type = types.find((t) => t === raw?.type) ?? (title.trim().endsWith("?") ? "question" : "descriptive");
        const keywords = strList(raw?.keywords).map((k) => ({ keyword: k, inSource: haystack.includes(k.toLowerCase()) }));
        const added = unsupportedFacts(title, abstract);
        return [{ title, type, wordCount: wordCount(title), keywords, unsupportedFacts: added, ...(maxWords && wordCount(title) > maxWords ? { warning: "Exceeds maxWords." } : {}) }];
      }).slice(0, n);
      if (titles.length === 0) throw new Error("Model returned no titles.");
      return jsonResult({ titles, model });
    } catch (error) { return errorResult(error); }
  });
};
