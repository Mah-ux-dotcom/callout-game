import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.CALLOUT_DATA = mkdtempSync(join(tmpdir(), "callout-"));
const { server, cleanTeam, addToBoard, todaysBoard } = await import("../server/server.js");
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

const post = (path, body) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));

/** Read SSE messages from a stream until the predicate matches. */
async function until(url, pred, ms = 8000) {
  const ctrl = new AbortController();
  const res = await fetch(base + url, { signal: ctrl.signal });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", seen = [];
  const deadline = Date.now() + ms;
  try {
    while (Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const line = chunk.split("\n").find(l => l.startsWith("data: "));
        if (!line) continue;
        const msg = JSON.parse(line.slice(6));
        seen.push(msg);
        if (pred(msg, seen)) return { msg, seen };
      }
    }
    throw new Error("timed out");
  } finally { ctrl.abort(); }
}

test("team names are cleaned and the leaderboard keeps the best 50", () => {
  assert.equal(cleanTeam("<script>Team</script>"), "scriptTeamscript");
  assert.equal(cleanTeam(""), "Duo");
  assert.equal(cleanTeam("A".repeat(40)).length, 18);
  let b = [];
  for (let i = 0; i < 60; i++) b = addToBoard(b, { team: "t" + i, score: i });
  assert.equal(b.length, 50);
  assert.equal(b[0].score, 59);
  const mixed = [{ team: "old", score: 900, at: "2027-01-11T23:00:00Z" }, { team: "new", score: 100, at: "2027-01-12T09:00:00Z" }];
  assert.deepEqual(todaysBoard(mixed, Date.parse("2027-01-12T12:00:00Z")).map(e => e.team), ["new"]);
});

test("a duo match: the caller sees the target, the screen never does, and a strike scores", async () => {
  const { body } = await post("/api/rooms", {});
  assert.match(body.room, /^[A-HJKMNP-Z]{4}$/);
  const room = body.room;
  assert.equal((await post("/api/start", { room: "ZZZZ" })).status, 404);

  // keep a caller connected, start, and wait for a target on the caller stream
  const callerP = until(`/api/events?room=${room}&role=caller`, m => m.game?.target);
  const screenP = until(`/api/events?room=${room}&role=screen`, (m, seen) => seen.filter(x => x.phase === "playing").length > 30);
  await new Promise(r => setTimeout(r, 100));
  assert.equal((await post("/api/start", { room, team: "Test Duo" })).status, 200);
  assert.equal((await post("/api/start", { room })).status, 409, "cannot start twice");
  const { msg } = await callerP;
  assert.equal(msg.team, "Test Duo");
  const hit = await post("/api/strike", { room, zone: msg.game.target.zone });
  assert.equal(hit.body.kind, "hit");
  const { seen } = await screenP;
  for (const m of seen) assert.ok(!m.game || (!("target" in m.game) && !("friendly" in m.game)), "screen got the target");
  assert.ok(seen.some(m => m.game && m.game.score > 0));
});

test("static files are served and paths cannot escape the public folder", async () => {
  const home = await fetch(base + "/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Callout/);
  assert.equal((await fetch(base + "/caller")).status, 200);
  for (const evil of ["/..%2fserver%2fserver.js", "/%2e%2e/server/server.js", "/js/..%2f..%2fpackage.json"]) {
    const r = await fetch(base + evil);
    assert.notEqual(r.status, 200, evil);
    assert.doesNotMatch(await r.text(), /createServer|"scripts"/);
  }
  assert.equal((await fetch(base + "/nope.html")).status, 404);
  assert.equal((await fetch(base + "/api/events?room=QQQQ&role=caller")).status, 404);
});
