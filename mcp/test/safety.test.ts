import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyMarkers, compareMeaning, compareNumbers, diffWords, extractCitations, extractNumbers, unsupportedFacts } from "@/core/writing/safety";

const fails = (a: string, b: string) => assert.equal(compareMeaning(a, b).passed, false, `expected fail: "${a}" -> "${b}"`);
const passes = (a: string, b: string) => { const r = compareMeaning(a, b); assert.equal(r.passed, true, `expected pass: "${a}" -> "${b}" ${JSON.stringify(r.missingEvidence)} ${JSON.stringify(r.markerIssues)}`); };

describe("numbers with units, signs, comparators", () => {
  it("detects glued unit/suffix changes", () => {
    fails("Give 20mg daily.", "Give 25mg daily.");
    fails("Hold for 30s.", "Hold for 90s.");
    fails("On the 5th day.", "On the 6th day.");
    fails("See Smith 2020a.", "See Smith 2020b.");
    assert.deepEqual(unsupportedFacts("Give 25mg daily.", "Give 20mg daily."), ["25mg"]);
  });
  it("detects sign, comparator and unit changes", () => {
    fails("Change -0.5 kg, p < 0.05", "Change 0.5 %, p > 0.05");
    fails("Change was -0.5 kg", "Change was 0.5 kg");
    fails("p < 0.05", "p > 0.05");
    fails("p < 0.05", "p = 0.05");
    fails("It rose 12%", "It rose 12 mg");
    fails("Lasted 30 days", "Lasted 30 weeks");
    passes("It rose −0.5 kg", "It rose -0.5 kg");
  });
  it("normalises equivalent spellings", () => {
    passes("p = .03 and 12 percent and 5 minutes", "p=0.03 and 12% and 5 min");
    passes("p <= 0.01", "p ≤ 0.01");
    passes("over 5 years", "over a 5-year period");
    passes("n = 40", "n=40");
    assert.deepEqual(unsupportedFacts("1,234 cases", "1234 cases"), []);
  });
  it("treats 1,234 as one token and COVID-19 hyphen as no sign", () => {
    assert.deepEqual(unsupportedFacts("We saw 1,234 cases", "We saw 1 cases"), ["1234"]);
    passes("COVID-19 cases", "COVID-19 cases");
    passes("a 5-10 range", "a 5-10 range");
  });
});

describe("multiset comparison", () => {
  it("catches numbers moving between roles", () => {
    fails("45% of 120 in group 3", "3% of 45 in group 120");
    assert.ok(unsupportedFacts("3% of 45 in group 120", "45% of 120 in group 3").length > 0);
  });
  it("catches dropped duplicates but not added ones", () => {
    fails("12 men and 12 women", "12 people");
    const r = compareMeaning("12 people", "12 men and 12 women");
    assert.equal(r.passed, true);
    assert.deepEqual(r.addedNumbers, ["12"]);
  });
});

describe("locale-aware numbers", () => {
  it("parses en and vi conventions", () => {
    assert.deepEqual(extractNumbers("1,234.5 and .05", "en"), [1234.5, 0.05]);
    assert.deepEqual(extractNumbers("1.234,5 và 0,05", "vi"), [1234.5, 0.05]);
    assert.deepEqual(extractNumbers("10 000 and 1 234 567", "en"), [10000, 1234567]);
    assert.deepEqual(extractNumbers("10 000 và 3,5", "vi"), [10000, 3.5]);
    assert.deepEqual(extractNumbers("1.234", "en"), [1.234]);
    assert.deepEqual(extractNumbers("1.234", "vi"), [1234]);
    assert.deepEqual(extractNumbers("temperature -3.5 degrees", "en"), [-3.5]);
  });
  it("maps small number words and multipliers", () => {
    assert.deepEqual(extractNumbers("two groups, half of ten", "en"), [2, 0.5, 10]);
    assert.deepEqual(extractNumbers("hai nhóm, một nửa", "vi"), [2, 0.5]);
    assert.deepEqual(extractNumbers("5 triệu và hai trăm", "vi"), [5000000, 200]);
    assert.deepEqual(extractNumbers("5 million and two hundred", "en"), [5000000, 200]);
  });
  it("skips citation years", () => {
    assert.deepEqual(extractNumbers("Smith (2020) found 15 cases [3].", "en"), [15]);
  });
  it("compareNumbers matches across locales", () => {
    const ok = compareNumbers("The sample had 1,234 people, 0.05 level, two groups.", "en", "Mẫu có 1.234 người, mức 0,05, hai nhóm.", "vi");
    assert.deepEqual(ok, { missing: [], added: [] });
    const bad = compareNumbers("Mức 0,05 với 1.234 người", "vi", "Level 0.5 with 1,234 people", "en");
    assert.deepEqual(bad, { missing: [0.05], added: [0.5] });
    assert.deepEqual(compareNumbers("three groups and 40 adults", "en", "ba nhóm và 40 người lớn", "vi"), { missing: [], added: [] });
    assert.deepEqual(compareNumbers("three groups", "en", "hai nhóm", "vi"), { missing: [3], added: [2] });
  });
  it("does not false-fail on idiomatic soft numbers", () => {
    assert.deepEqual(compareNumbers("Some studies found 15 cases.", "en", "Một số nghiên cứu cho thấy 15 ca.", "vi"), { missing: [], added: [] });
    assert.deepEqual(compareNumbers("In 2020 there were 15 cases.", "en", "Năm 2020 có 15 ca.", "vi"), { missing: [], added: [] });
  });
});

describe("citations", () => {
  const keys = (t: string) => extractCitations(t).map((c) => c.key);
  it("treats parenthetical and narrative forms as equal", () => {
    passes("Effects were large (Smith, 2020).", "Smith (2020) reported large effects.");
    passes("Large effects (Smith, 2020).", "Large effects (Smith 2020).");
  });
  it("handles et al., Vietnamese and multi-author forms", () => {
    passes("Large (Nguyen và cộng sự, 2020).", "Large (Nguyen et al., 2020).");
    passes("Large (Nguyễn et al., 2020).", "Large (Nguyen và cs., 2020).");
    passes("Large (Smith & Jones, 2020).", "Smith and Jones (2020) found large effects.");
    assert.deepEqual(keys("(van Dijk, 2019)"), keys("(Van Dijk, 2019)"));
    assert.deepEqual(keys("(Smith, 2020, p. 5)"), ["cite:smith|2020"]);
    assert.deepEqual(keys("(Smith, 2020; Jones, 2019a)"), ["cite:smith|2020", "cite:jones|2019a"]);
    assert.deepEqual(keys("Smith, Jones and Lee (2020)"), ["cite:smith|2020"]);
  });
  it("detects author swaps and year changes", () => {
    fails("Large (Smith & Jones, 2020).", "Large (Jones & Smith, 2020).");
    fails("Large (Smith, 2020).", "Large (Brown, 2020).");
    fails("Large (Smith, 2020).", "Large (Smith, 2021).");
    fails("Large (Smith, 2020a).", "Large (Smith, 2020b).");
    fails("Large (Smith, 2020; Jones, 2019).", "Large (Smith, 2020).");
  });
  it("handles numeric citations", () => {
    assert.deepEqual(keys("see [1-3] and [1,4]"), ["cite:[1]", "cite:[2]", "cite:[3]", "cite:[1]", "cite:[4]"]);
    fails("Proven [1,4].", "Proven [1,5].");
  });
  it("does not count citation years as bare numbers", () => {
    const r = compareMeaning("Large (Smith, 2020) in 12 trials.", "Smith (2020) saw large effects in 12 trials.");
    assert.equal(r.passed, true);
    assert.deepEqual(r.missingNumbers, []);
    assert.deepEqual(r.addedNumbers, []);
    assert.deepEqual(compareMeaning("(Smith, 2020)", "Smith (2020)").missingCitations, []);
  });
  it("reports legacy display strings", () => {
    assert.deepEqual(unsupportedFacts("Memory improved by 99% (Jones, 2019).", "Sleep helps."), ["99", "(Jones, 2019)"]);
    assert.ok(compareMeaning("Rose by 12% (Smith, 2020).", "Rose.").missingEvidence.includes("(Smith, 2020)"));
  });
  it("does not treat Table/Figure as an author", () => {
    assert.deepEqual(keys("(Table 2, 2020)"), []);
  });
});

describe("markers", () => {
  it("fails on added negation", () => {
    const r = compareMeaning("The drug did improve outcomes.", "The drug did not improve outcomes.");
    assert.equal(r.passed, false);
    assert.equal(r.addedNegation, true);
    fails("Scores rose.", "Scores did not rise.");
  });
  it("fails on lost negation, lost hedges and added boosters", () => {
    fails("The drug did not work.", "The drug worked.");
    fails("It may work.", "It works.");
    fails("This suggests a link.", "This is a link.");
    fails("Results are similar.", "Results are clearly similar.");
    assert.equal(compareMeaning("It may work.", "It works.").hedgeLost, true);
    assert.equal(compareMeaning("A is B.", "A is always B.").boosterAdded, true);
  });
  it("allows synonym swaps within a class", () => {
    passes("This suggests a link.", "This indicates a link.");
    passes("It may work.", "It might work.");
    passes("The effect is likely.", "The effect is probably real.");
    passes("The drug did not work.", "The drug failed to work.");
    passes("It does not help.", "It never helps.");
    passes("It May work.", "It may work.");
    passes("It is clearly big.", "It is definitely big.");
    passes("Neither A nor B changed.", "Neither A nor B shifted.");
  });
  it("recognises the extra English markers", () => {
    const m = classifyMarkers("It cannot work, isn't likely, seems odd, tends to fail, probably unlikely; neither nor.").classes;
    assert.ok(m.negation.includes("cannot") && m.negation.includes("isn't") && m.negation.includes("neither"));
    assert.ok(m["lexical-hedge"].includes("likely") && m["lexical-hedge"].includes("seems") && m["lexical-hedge"].includes("tends to") && m["lexical-hedge"].includes("probably") && m["lexical-hedge"].includes("unlikely"));
  });
  it("does not treat 'No. 5' or 'without doubt' as negation", () => {
    assert.equal(classifyMarkers("See No. 5 and no 7.").classes.negation.length, 0);
    const c = classifyMarkers("This is without doubt true.").classes;
    assert.equal(c.negation.length, 0);
    assert.equal(c.booster.length, 1);
    passes("See No. 5 for details.", "See item No. 5 for details.");
  });
  it("handles Vietnamese markers", () => {
    const c = classifyMarkers("Kết quả không cho thấy tác động; có thể do chưa đủ mẫu, có lẽ dường như chắc chắn.").classes;
    assert.deepEqual(c.negation, ["không", "chưa"]);
    assert.ok(c["modal-hedge"].includes("có thể"));
    assert.ok(c["lexical-hedge"].includes("cho thấy") && c["lexical-hedge"].includes("có lẽ") && c["lexical-hedge"].includes("dường như"));
    assert.deepEqual(c.booster, ["chắc chắn"]);
    fails("Thuốc không hiệu quả.", "Thuốc hiệu quả.");
    fails("Thuốc hiệu quả.", "Thuốc không hiệu quả.");
    fails("Điều này có thể đúng.", "Điều này đúng.");
    passes("Điều này có thể đúng.", "Điều này có lẽ đúng.");
    passes("Thuốc không hiệu quả.", "Thuốc chưa hiệu quả.");
  });
  it("keeps legacy marker lists lower-cased in text order", () => {
    const r = compareMeaning("It May work, not always.", "It may work.");
    assert.deepEqual(r.markersBefore, ["may", "not", "always"]);
    assert.deepEqual(r.markersAfter, ["may"]);
    assert.ok(r.markerClassesBefore.negation.length === 1);
  });
});

describe("non-regression: legitimate rewrites pass", () => {
  it("passes identical and reordered rewrites", () => {
    passes("Scores rose by 12% (Smith, 2020), which may reflect practice.", "Scores rose by 12% (Smith, 2020), which may reflect practice.");
    passes("Scores rose by 12% (Smith, 2020), which may reflect practice.", "Smith (2020) found that scores increased by 12%, possibly reflecting practice.");
    passes("In 2020, 45 of 120 patients (37.5%) improved.", "Of 120 patients, 45 (37.5%) improved in 2020.");
  });
});

describe("diffWords", () => {
  it("keeps legacy small-input behaviour", () => {
    const d = diffWords("a b c", "a x c");
    assert.deepEqual(d.map((p) => p.type), ["same", "same", "removed", "added", "same", "same"]);
    assert.ok(diffWords("same text", "same text").every((p) => p.type === "same"));
  });
  it("does not hang on 5,000-word inputs", () => {
    const words = (n: number, skip: number) => Array.from({ length: n }, (_, i) => `w${(i * 7919 + skip) % 977}`).join(" ");
    const before = words(5000, 0);
    const after = `intro ${words(5000, 3)} outro`;
    const start = Date.now();
    const d = diffWords(before, after);
    assert.ok(Date.now() - start < 3000, "diff finished quickly");
    assert.equal(d.filter((p) => p.type !== "added").map((p) => p.value).join(""), before);
    assert.equal(d.filter((p) => p.type !== "removed").map((p) => p.value).join(""), after);
  });
  it("trims prefix/suffix before the coarse block", () => {
    const body = Array.from({ length: 4000 }, (_, i) => `a${i}`).join(" ");
    const other = Array.from({ length: 4000 }, (_, i) => `b${i}`).join(" ");
    const d = diffWords(`start ${body} end`, `start ${other} end`);
    assert.equal(d[0]?.type, "same");
    assert.equal(d[d.length - 1]?.type, "same");
    assert.deepEqual(d.map((p) => p.type), ["same", "removed", "added", "same"]);
  });
});
