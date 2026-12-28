import { test } from "node:test";
import assert from "node:assert/strict";
import { createMatch, PHASES, MATCH_MS, PHASE_MS, zonesFor, rankFor, ZONE_NAMES } from "../public/js/engine.js";

const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test("zone names are unique and enough for the largest map", () => {
  assert.equal(new Set(ZONE_NAMES).size, ZONE_NAMES.length);
  const most = Math.max(...PHASES.map(p => p.cols * p.rows));
  assert.ok(ZONE_NAMES.length >= most);
  assert.equal(PHASES.length, 5);
});

test("a quick correct strike scores more than a slow one, and builds a combo", () => {
  const m = createMatch({ random: seeded() });
  m.start(0); m.tick(1200);
  const t1 = m.state.target.zone;
  const fast = m.strike(t1, 1300);
  assert.equal(fast.kind, "hit");
  m.tick(1300 + 400);
  const t2 = m.state.target.zone;
  const born = m.state.target.born;
  const slow = m.strike(t2, born + 3000);
  assert.equal(slow.kind, "hit");
  assert.equal(m.state.combo, 2);
  // combo multiplier applies, but the slow hit's speed bonus is smaller
  assert.ok(fast.points > 200 && slow.points < fast.points * 1.25 + 1);
});

test("a wrong zone costs points and resets the combo; the target stays", () => {
  const m = createMatch({ random: seeded(3) });
  m.start(0); m.tick(1200);
  m.strike(m.state.target.zone, 1250);
  m.tick(1700);
  const target = m.state.target.zone;
  const wrong = zonesFor(PHASES[0]).find(z => z !== target);
  const before = m.state.score;
  const r = m.strike(wrong, 1800);
  assert.equal(r.kind, "miss");
  assert.equal(m.state.combo, 0);
  assert.equal(m.state.score, before - 25);
  assert.equal(m.state.target.zone, target);
});

test("targets expire and are counted", () => {
  const m = createMatch({ random: seeded(5) });
  m.start(0); m.tick(1200);
  m.tick(1200 + PHASES[0].life + 1);
  assert.equal(m.state.expired, 1);
  assert.equal(m.state.last.kind, "expired");
});

test("phases advance on time, the map grows and the match ends at 90 s", () => {
  const m = createMatch({ random: seeded(9) });
  m.start(0);
  for (let t = 0; t < MATCH_MS; t += 50) m.tick(t);
  assert.equal(m.state.phaseIndex, 4);
  assert.equal(m.view("screen", MATCH_MS - 100).zones.length, 16);
  m.tick(MATCH_MS);
  assert.equal(m.state.status, "over");
  assert.equal(m.strike("Sky", MATCH_MS + 10).kind, "ignored");
});

test("friendly fire appears from phase 4 and costs 150", () => {
  const m = createMatch({ random: seeded(11) });
  m.start(0);
  let t = 0;
  for (; t < PHASE_MS * 3 + 2000; t += 50) m.tick(t);
  assert.ok(m.state.friendly, "phase 4 should have a teammate");
  assert.notEqual(m.state.friendly, m.state.target.zone);
  m.state.score = 500;
  const r = m.strike(m.state.friendly, t);
  assert.equal(r.kind, "friendly");
  assert.equal(m.state.score, 350);
});

test("the Striker's view never contains the target or the teammate", () => {
  const m = createMatch({ random: seeded(13) });
  m.start(0);
  for (let t = 0; t < MATCH_MS; t += 97) {
    m.tick(t);
    const screen = m.view("screen", t);
    assert.ok(!("target" in screen) && !("friendly" in screen));
    if (m.state.target) {
      const caller = m.view("caller", t);
      assert.equal(caller.target.zone, m.state.target.zone);
    }
  }
});

test("taps on zones not on the current map are ignored", () => {
  const m = createMatch({ random: seeded(2) });
  m.start(0); m.tick(1200);
  assert.equal(m.strike("Hut", 1300).kind, "ignored"); // Hut only exists in overtime
  assert.equal(m.strike("Nonsense", 1300).kind, "ignored");
});

test("results and ranks", () => {
  const m = createMatch({ random: seeded(4) });
  m.start(0); m.tick(1200);
  m.strike(m.state.target.zone, 1300);
  const r = m.results();
  assert.equal(r.hits, 1);
  assert.equal(r.accuracy, 100);
  assert.equal(r.avgCallMs, 100);
  assert.equal(rankFor(0), "Radio Silent");
  assert.equal(rankFor(12500), "Comms Online");
  assert.equal(rankFor(31000), "Shotcaller");
  assert.equal(rankFor(50000), "Clutch Duo");
});

test("a human-speed duo lands mid-table, not at the top rank", () => {
  for (const callMs of [1000, 1500]) {
    const m = createMatch({ random: seeded(21) });
    m.start(0);
    for (let t = 0; t <= MATCH_MS; t += 20) {
      m.tick(t);
      if (m.state.target && t - m.state.target.born >= callMs) m.strike(m.state.target.zone, t);
    }
    const r = m.results();
    if (callMs === 1500) assert.ok(r.score > 10000 && r.score < 30000, `1.5 s duo scored ${r.score}`);
    if (callMs === 1000) assert.ok(r.score > 25000 && r.score < 45000, `1 s duo scored ${r.score}`);
  }
});
