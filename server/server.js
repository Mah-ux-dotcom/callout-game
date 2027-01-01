// @ts-check
// Callout room server. Zero dependencies: Node's http module, Server-Sent Events for
// state, and small JSON POSTs for actions. The match runs here, so the big screen never
// receives the target: only the Caller's phone does.
import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createMatch } from "../public/js/engine.js";

const ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const DATA = process.env.CALLOUT_DATA || fileURLToPath(new URL("../data/", import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ"; // no I, L, O
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8" };

/** @type {Map<string, Room>} */
const rooms = new Map();
/** @type {{team: string, score: number, rank: string, accuracy: number, bestCombo: number, at: string}[]} */
let board = [];

/**
 * @typedef {{code: string, match: ReturnType<typeof createMatch> | null, phase: string,
 *   team: string, clients: Set<{res: http.ServerResponse, role: "caller" | "screen"}>,
 *   countdownAt: number, results: any, touched: number, lastStrike: number}} Room
 */

export function newCode(random = Math.random) {
  let code = "";
  do {
    code = Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join("");
  } while (rooms.has(code));
  return code;
}

export function cleanTeam(name) {
  return String(name || "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 18) || "Duo";
}

function createRoom() {
  const room = /** @type {Room} */ ({ code: newCode(), match: null, phase: "lobby", team: "Duo", clients: new Set(), countdownAt: 0, results: null, touched: Date.now(), lastStrike: 0 });
  rooms.set(room.code, room);
  return room;
}

function callerCount(room) {
  let n = 0;
  for (const c of room.clients) if (c.role === "caller") n++;
  return n;
}

/** Today's best duos (UTC day), so each day at the booth starts with a fresh board. */
export function todaysBoard(list, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  return list.filter(e => String(e.at).slice(0, 10) === day).slice(0, 10);
}

function snapshot(room, role, now) {
  const base = { room: room.code, phase: room.phase, team: room.team, callers: callerCount(room), leaderboard: todaysBoard(board, now) };
  if (room.phase === "countdown") return { ...base, countdown: Math.max(0, Math.ceil((room.countdownAt - now) / 1000)) };
  if (room.phase === "playing" && room.match) return { ...base, game: room.match.view(role, now) };
  if (room.phase === "results") return { ...base, results: room.results };
  return base;
}

function send(client, data) {
  client.res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function broadcast(room, now = Date.now()) {
  for (const c of room.clients) send(c, snapshot(room, c.role, now));
}

async function saveBoard() {
  try {
    await mkdir(DATA, { recursive: true });
    await writeFile(join(DATA, "leaderboard.json"), JSON.stringify(board, null, 2));
  } catch (err) {
    console.error("could not save leaderboard", err);
  }
}

export function addToBoard(list, entry) {
  return [...list, entry].sort((a, b) => b.score - a.score).slice(0, 50);
}

function finish(room, now) {
  room.results = room.match ? room.match.results() : null;
  room.phase = "results";
  if (room.results) {
    board = addToBoard(board, { team: room.team, score: room.results.score, rank: room.results.rank, accuracy: room.results.accuracy, bestCombo: room.results.bestCombo, at: new Date(now).toISOString() });
    room.results.place = todaysBoard(board, now).findIndex(e => e.team === room.team && e.score === room.results.score) + 1;
    saveBoard();
  }
}

// One loop drives every room, 20 times a second.
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase === "countdown" && now >= room.countdownAt) {
      room.match = createMatch();
      room.match.start(now);
      room.phase = "playing";
    }
    if (room.phase === "playing" && room.match) {
      room.match.tick(now);
      if (room.match.state.status === "over") finish(room, now);
    }
    // Live phases update 20 times a second; the lobby and results once a second.
    const live = room.phase === "countdown" || room.phase === "playing";
    if (room.clients.size && (live || now - (room.lastSent || 0) >= 1000)) { broadcast(room, now); room.lastSent = now; }
    // Forget empty rooms after 30 minutes.
    if (!room.clients.size && now - room.touched > 30 * 60 * 1000) rooms.delete(room.code);
  }
}, 50).unref?.();

async function body(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2000) throw new Error("too large");
  }
  return raw ? JSON.parse(raw) : {};
}

function json(res, status, data) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
}

async function api(req, res, url) {
  const now = Date.now();
  if (req.method === "GET" && url.pathname === "/api/events") {
    const room = rooms.get(String(url.searchParams.get("room") || "").toUpperCase());
    if (!room) return json(res, 404, { error: "No match with that code. Check the code on the big screen." });
    const role = url.searchParams.get("role") === "caller" ? "caller" : "screen";
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" });
    res.write("retry: 1500\n\n");
    const client = { res, role: /** @type {"caller"|"screen"} */ (role) };
    room.clients.add(client);
    room.touched = now;
    send(client, snapshot(room, client.role, now));
    req.on("close", () => { room.clients.delete(client); room.touched = Date.now(); });
    return;
  }
  if (req.method !== "POST") return json(res, 405, { error: "POST only" });
  const data = await body(req).catch(() => null);
  if (!data) return json(res, 400, { error: "Bad request" });
  if (url.pathname === "/api/rooms") {
    const room = createRoom();
    return json(res, 201, { room: room.code });
  }
  const room = rooms.get(String(data.room || "").toUpperCase());
  if (!room) return json(res, 404, { error: "No match with that code." });
  room.touched = now;
  if (url.pathname === "/api/start") {
    if (room.phase === "countdown" || room.phase === "playing") return json(res, 409, { error: "A match is already running." });
    room.team = cleanTeam(data.team);
    room.phase = "countdown";
    room.countdownAt = now + 3000;
    room.results = null;
    broadcast(room, now);
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/api/strike") {
    if (room.phase !== "playing" || !room.match) return json(res, 409, { error: "No match running." });
    // A tap faster than 60 ms after the last one is a double tap, not a second strike.
    if (now - room.lastStrike < 60) return json(res, 429, { error: "Too fast" });
    room.lastStrike = now;
    const result = room.match.strike(String(data.zone || ""), now);
    broadcast(room, now);
    return json(res, 200, result);
  }
  if (url.pathname === "/api/lobby") {
    if (room.phase === "playing") return json(res, 409, { error: "A match is running." });
    room.phase = "lobby";
    room.match = null;
    broadcast(room, now);
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: "Unknown endpoint" });
}

async function serveFile(res, pathname) {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, "");
  if (clean.includes("..")) return json(res, 400, { error: "Bad path" });
  let file = join(ROOT, clean || "index.html");
  if (!extname(file)) file += ".html";
  if (!file.startsWith(ROOT) || !existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain" });
    return res.end("Not found");
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
  res.end(await readFile(file));
}

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://local");
    if (url.pathname === "/healthz") return json(res, 200, { ok: true, rooms: rooms.size });
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    return await serveFile(res, url.pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: "Server error" });
  }
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { board = JSON.parse(await readFile(join(DATA, "leaderboard.json"), "utf8")); } catch { board = []; }
  server.listen(PORT, () => console.log(`Callout running on http://localhost:${PORT}`));
}
