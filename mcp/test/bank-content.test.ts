import { test } from "node:test";
import assert from "node:assert/strict";
import { MOVES, PHRASES, SECTIONS, HEDGING_LEVELS } from "../src/bank/phrases.js";

test("phrase ids are unique", () => {
  const ids = PHRASES.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("every phrase move exists in MOVES for its section, and sections are valid", () => {
  for (const p of PHRASES) {
    assert.ok((SECTIONS as readonly string[]).includes(p.section), `bad section ${p.id}`);
    assert.ok(MOVES.some((m) => m.section === p.section && m.move === p.move), `unknown move for ${p.id}`);
    assert.ok((HEDGING_LEVELS as readonly string[]).includes(p.hedgingLevel), `bad hedging ${p.id}`);
  }
});

test("MOVES keys are unique per section and have a Vietnamese note", () => {
  const keys = MOVES.map((m) => `${m.section}/${m.move}`);
  assert.equal(new Set(keys).size, keys.length);
  for (const m of MOVES) assert.ok(m.viNote.length > 0 && m.description.length > 0, keys.join());
});

test("every move has at least 8 templates", () => {
  for (const m of MOVES) {
    const n = PHRASES.filter((p) => p.section === m.section && p.move === m.move).length;
    assert.ok(n >= 8, `${m.section}/${m.move} has only ${n}`);
  }
});

test("placeholders use [square brackets] only", () => {
  for (const p of PHRASES) {
    assert.ok(!/\{[^}]*\}|<[^>]+>|_{3,}|\bXXX\b/.test(p.template), `non-bracket placeholder in ${p.id}: ${p.template}`);
    const opens = (p.template.match(/\[/g) ?? []).length;
    const closes = (p.template.match(/\]/g) ?? []).length;
    assert.equal(opens, closes, `unbalanced brackets in ${p.id}`);
  }
});

test("no duplicate templates", () => {
  const seen = new Map<string, string>();
  for (const p of PHRASES) {
    const key = p.template.trim().toLowerCase();
    assert.ok(!seen.has(key), `${p.id} duplicates ${seen.get(key)}`);
    seen.set(key, p.id);
  }
});

test("bank is large enough", () => {
  assert.ok(PHRASES.length >= 300, `only ${PHRASES.length}`);
});

const HEDGE_WORD = /\b(may|might|could|would|possibly|perhaps|conceivabl\w*|suggest(?:s|ing)?|seems?|appears?|likely|unlikely|tends?)\b/i;
const HEDGE_EXTRA = /\b(can|possible|compatible|consistent with|best of our knowledge)\b/i;
const rank = (level: string) => ["none", "low", "medium", "high"].indexOf(level);

test("hedging convention: a modal/lexical hedge in the template means at least medium", () => {
  // transitions rows are generic hedging patterns that carry their own explanatory note.
  for (const p of PHRASES) {
    if (!HEDGE_WORD.test(p.template)) continue;
    assert.ok(rank(p.hedgingLevel) >= rank("medium"), `${p.id} has a hedge word but is "${p.hedgingLevel}": ${p.template}`);
  }
});

test("hedging convention: a plain statement without any hedge word is not marked medium/high unless it limits scope", () => {
  const SCOPE = /\b(under the conditions|within the limits|preliminary|hypothesis-generating|rather than assumed|do not allow|appears to hold|firm conclusions|verified|limited|open|inconclusive|not been established|unclear|remains)\b/i;
  for (const p of PHRASES) {
    if (HEDGE_WORD.test(p.template) || HEDGE_EXTRA.test(p.template) || SCOPE.test(p.template)) continue;
    assert.ok(rank(p.hedgingLevel) <= rank("low"), `${p.id} is "${p.hedgingLevel}" without a hedge word: ${p.template}`);
  }
});

test("specific hedging levels from the review", () => {
  const level = (frag: string) => { const hits = PHRASES.filter((p) => p.template.includes(frag)); assert.equal(hits.length, 1, frag); return hits[0]!.hedgingLevel; };
  assert.equal(level("may have biased"), "medium");
  assert.equal(level("may not transfer"), "medium");
  assert.equal(level("seems unlikely"), "medium");
  assert.equal(level("possibly because"), "medium");
  assert.equal(level("appears to hold under"), "high");
  assert.equal(level("Within the limits of"), "high");
  assert.equal(level("The analysis reveals that"), "none");
  assert.equal(level("now have good reason to"), "none");
  assert.equal(level("has not been established"), "none");
  assert.equal(level("Authorities should consider"), "low");
  assert.equal(level("Agencies should monitor"), "low");
});

test("no hard-coded counts in templates (use [number])", () => {
  for (const p of PHRASES) assert.ok(!/\b(Two|Three|Four|Five|Six)\s+(themes|researchers|coders|findings|reviewers)\b/.test(p.template), `${p.id}: ${p.template}`);
});

test("literature claims about prevalence/wide use carry a [citation] slot", () => {
  for (const p of PHRASES) {
    if (/widely (used|recognised)|estimated \[figure\]|most studies|few of these findings|has rarely been tested|little attention/i.test(p.template)) {
      assert.match(p.template, /\[citations?\]/, `${p.id} lacks a citation slot: ${p.template}`);
    }
  }
});

test("function labels match their templates and no wording echoes the Academic Phrasebank", () => {
  assert.ok(!PHRASES.some((p) => /post-hoc power/i.test(p.function)), "sensitivity-analysis template must not be labelled post-hoc power");
  const sens = PHRASES.find((p) => /sensitivity analysis/i.test(p.template) && p.section === "methods" && p.move === "statistical_analysis");
  assert.match(sens?.function ?? "", /sensitivity/i);
  assert.ok(!PHRASES.some((p) => /deserves sustained attention/i.test(p.template)));
  const byId = (id: string) => PHRASES.find((p) => p.id === id)!;
  const ret = byId("conclusion.summarise.03"), add = byId("conclusion.contribution.02");
  assert.equal(ret.function, "return to aim");
  assert.equal(add.function, "state significance");
  for (const p of [ret, add]) assert.ok(!/it is now possible to state|growing body of evidence|posed at the outset/i.test(p.template), p.template);
});
