import { test } from "node:test";
import assert from "node:assert/strict";
import { keyboardKeysForGrid } from "../public/js/keyboard.js";

test("the 3×3 map keeps number keys in reading order", () => {
  assert.deepEqual(keyboardKeysForGrid(3, 3), ["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
});

test("Q, W and E label the extra column in a 4×3 map", () => {
  assert.deepEqual(keyboardKeysForGrid(4, 3), ["1", "2", "3", "Q", "4", "5", "6", "W", "7", "8", "9", "E"]);
});

test("Q through U label the remaining cells in a 4×4 map in reading order", () => {
  assert.deepEqual(keyboardKeysForGrid(4, 4), ["1", "2", "3", "Q", "4", "5", "6", "W", "7", "8", "9", "E", "R", "T", "Y", "U"]);
});

test("a fourth row maps the remaining cells after the top-left 3×3", () => {
  assert.deepEqual(keyboardKeysForGrid(3, 4), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Q", "W", "E"]);
});