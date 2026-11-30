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
