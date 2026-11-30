import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAbbreviations, checkCitations, checkConsistency, countSyllables, scanClaimStrength, splitSentences, textStatistics } from "../../src/core/writing/analysis";

const slice = (text: string, s: { start: number; end: number }) => text.slice(s.start, s.end);

test("citations: author-year matching, missing and uncited", () => {
  const text = "Prior work (Smith & Lee, 2020; Müller et al., 2019) agrees. Kim (2018) disagrees, and (Nguyen, 2021) is missing.";
  const refs = ["Smith, J., & Lee, K. (2020). Title. Journal.", "Muller, A., Braun, B. (2019). Other. Journal.", "Kim, S. (2018). Third.", "Zed, Q. (2001). Never cited."];
  const r = checkCitations(text, refs);
  assert.equal(r.style, "author-year");
  assert.equal(r.counts.authorYear, 3);
  assert.equal(r.counts.narrative, 1);
  assert.deepEqual(r.unmatchedCitations.map((u) => u.raw), ["Nguyen, 2021"]);
  assert.deepEqual(r.uncitedReferences.map((u) => u.index), [4]);
  const bad = r.unmatchedCitations[0]!;
  assert.equal(text.slice(bad.start, bad.end), "Nguyen, 2021");
});

test("citations: year suffix and wrong year", () => {
  const r = checkCitations("See (Smith, 2020a) and (Smith, 2019).", ["Smith, J. (2020a). X.", "Smith, J. (2020b). Y."]);
  assert.equal(r.unmatchedCitations.length, 1);
  assert.match(r.unmatchedCitations[0]!.raw, /2019/);
  assert.deepEqual(r.uncitedReferences.map((u) => u.index), [2]);
});

test("citations: numeric range, out of range, order", () => {
  const text = "A [1]. B [3]. C [1-2]. D [7].";
  const r = checkCitations(text, ["[1] a", "[2] b", "[3] c"]);
  assert.equal(r.style, "numeric");
  assert.deepEqual(r.numeric.outOfRange.map((o) => o.number), [7]);
  assert.deepEqual(r.numeric.firstCitedOutOfOrder.map((o) => o.number), [3, 2, 7]);
  assert.deepEqual(r.numeric.firstCitedOutOfOrder.map((o) => o.expected).slice(0, 1), [2]);
  assert.equal(r.uncitedReferences.length, 0);
});

test("citations: numeric uncited and list parse", () => {
  const r = checkCitations("x [1, 3]", ["first", "second", "third"]);
  assert.deepEqual(r.uncitedReferences.map((u) => u.index), [2]);
});

test("abbreviations: before-definition, never defined, duplicate, rare", () => {
  const text = "We use CNN here. A convolutional neural network (CNN) is used. The Support Vector Machine (SVM) works; SVM again, SVM again. The Support Vector Machine (SVM) once more. Also GPT and DNA. A Rare Term (RT) appears once.";
  const r = checkAbbreviations(text);
  assert.equal(r.usedBeforeDefined[0]?.abbr, "CNN");
  assert.equal(slice(text, r.usedBeforeDefined[0]!.firstUse), "CNN");
  assert.deepEqual(r.neverDefined.map((n) => n.abbr), ["GPT"]);
  assert.deepEqual(r.definedMultipleTimes.map((n) => n.abbr), ["SVM"]);
  assert.ok(r.definedButRarelyUsed.some((n) => n.abbr === "RT"));
  assert.ok(!r.neverDefined.some((n) => n.abbr === "DNA"));
});

test("abbreviations: plural and heading ignored", () => {
  const r = checkAbbreviations("INTRODUCTION OF TERMS\nConvolutional neural networks (CNNs) work. Many CNNs exist, and CNNs help.");
  assert.equal(r.neverDefined.length, 0);
  assert.equal(r.abbreviations.find((a) => a.abbr === "CNN")?.useCount, 2);
});

test("text statistics", () => {
  const text = "The cat sat on the mat. Smith et al. (2020) showed that results were obtained by us. See Fig. 2 for details.\n\nNew paragraph here.";
  const s = textStatistics(text);
  assert.equal(s.paragraphs, 2);
  assert.equal(s.sentences, 4);
  assert.equal(s.passiveCandidates.length, 1);
  assert.equal(slice(text, s.passiveCandidates[0]!), "were obtained");
  assert.ok(s.readability.fleschReadingEase! > 50);
  assert.ok(s.lexicalDensity! > 0 && s.lexicalDensity! < 1);
  const long = textStatistics(Array(40).fill("word").join(" ") + ". Short one.");
  assert.equal(long.longSentences.length, 1);
  assert.equal(long.longSentences[0]!.start, 0);
  assert.equal(textStatistics("").sentences, 0);
  assert.equal(textStatistics("").readability.fleschReadingEase, null);
});

test("sentence splitting protects abbreviations", () => {
  const t = "We cite e.g. Smith et al. (2020) and J. Doe. Next sentence starts here.";
  assert.equal(splitSentences(t).length, 2);
  assert.equal(countSyllables("table"), 2);
  assert.equal(countSyllables("walked"), 1);
});

test("claim strength", () => {
  const text = "This clearly proves the effect. It may be small. Results demonstrate that it always holds, perhaps. In May 2020 it was fine.";
  const r = scanClaimStrength(text);
  assert.deepEqual(r.boosters.map((b) => b.term.toLowerCase()), ["clearly", "proves", "demonstrate that", "always"]);
  assert.deepEqual(r.hedges.map((b) => b.term.toLowerCase()), ["may", "perhaps"]);
  for (const b of [...r.boosters, ...r.hedges]) assert.equal(slice(text, b), b.term);
  assert.equal(r.hedgeToBoosterRatio, 0.5);
  assert.ok(r.boosters[0]!.suggestions.length > 0);
  assert.equal(scanClaimStrength("Nothing here.").hedgeToBoosterRatio, null);
});

test("consistency: spelling, numbers, terms", () => {
  const text = "The color of the colour chart was analyzed and then analysed. We organize and organise it.\nGrowth was 10% and 12 %, or 5 percent. Values 0.5 and 0,7 appear; 1,000 and 20000 too.\nUse e-mail and email. Machine learning is useful; later, Machine Learning is again used.";
  const r = checkConsistency(text);
  const kinds = r.findings.map((f) => f.kind);
  for (const k of ["us-uk-variant", "ize-ise", "percent-style", "decimal-separator", "thousands-separator", "hyphenation", "capitalisation"]) assert.ok(kinds.includes(k), `missing ${k}`);
  for (const f of r.findings) for (const v of f.variants) for (const o of v.occurrences) assert.equal(text.slice(o.start, o.end), o.text);
  assert.deepEqual(checkConsistency("A clean text with 10% and 0.5.").findings, []);
});
