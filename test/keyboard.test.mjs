import { test } from "node:test";
import assert from "node:assert/strict";
import { keyboardKeysForGrid } from "../public/js/keyboard.js";
import { PHASES } from "../public/js/engine.js";

test("keys 1-9 cover the top-left 3×3, and Q-U reach every other zone in reading order", () => {
  assert.deepEqual(keyboardKeysForGrid(3, 3), ["1","2","3","4","5","6","7","8","9"]);
  assert.deepEqual(keyboardKeysForGrid(4, 3), ["1","2","3","Q","4","5","6","W","7","8","9","E"]);
  assert.deepEqual(keyboardKeysForGrid(4, 4), ["1","2","3","Q","4","5","6","W","7","8","9","E","R","T","Y","U"]);
});

test("in every phase, each zone has exactly one key and no key repeats", () => {
  for (const p of PHASES) {
    const keys = keyboardKeysForGrid(p.cols, p.rows);
    assert.equal(keys.length, p.cols * p.rows, p.name);
    assert.ok(keys.every(Boolean), `${p.name}: a zone has no key`);
    assert.equal(new Set(keys).size, keys.length, `${p.name}: a key repeats`);
  }
});
