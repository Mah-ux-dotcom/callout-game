// @ts-check
// The big screen: the Striker's view. It never receives the target's position.
import qrcode from "./vendor/qrcode.mjs";
import { $, el, drawGrid, feedback, resultCard, enableSound, isSoundEnabled, setSoundEnabled, blip, phaseBanner, tick } from "./ui.js";
import { saveCard } from "./card.js";
import { keyboardKeysForGrid } from "./keyboard.js";
import { PHASES, MAX_COMBO, ZONE_NAMES } from "./engine.js";

const params = new URLSearchParams(location.search);
const kiosk = params.has("kiosk");
let room = (params.get("room") || "").toUpperCase();
let state = /** @type {any} */ ({});
let seen = {};
let resultsShownAt = 0;
let kioskSent = false;
let shownPhase = -1;
let lastTick = -1;

async function post(path, data) {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  return r.json().catch(() => ({}));
}

async function ensureRoom() {
  if (room) return;
  const r = await post("/api/rooms", {});
  room = r.room;
  const u = new URL(location.href);
  u.searchParams.set("room", room);
  history.replaceState(null, "", u);
}

function joinUrl() {
  return new URL(`caller.html?room=${room}`, location.href).href;
}

function drawQr() {
  const qr = qrcode(0, "M");
  qr.addData(joinUrl());
  qr.make();
  $("#qr").innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  $("#code").textContent = room;
  $("#join-url").textContent = new URL("caller.html", location.href).href.replace(/^https?:\/\//, "");
}

function show(id) {
  for (const s of ["lobby", "countdown", "play", "over"]) $(`#${s}`).classList.toggle("hide", s !== id);
}

function render() {
  $("#room-line").textContent = `Match ${room} · Callers connected: ${state.callers ?? 0}`;
  if (state.phase === "lobby") {
    show("lobby");
    const ready = state.callers > 0;
    const btn = /** @type {HTMLButtonElement} */ ($("#start"));
    btn.disabled = !ready;
    btn.textContent = ready ? "Start match" : "Waiting for Caller…";
    const top = (state.leaderboard || []).slice(0, 5);
    const key = top.map(e => e.team + e.score).join("|");
    if ($("#lobby-board").dataset.key !== key) {
      $("#lobby-board").dataset.key = key;
      $("#lobby-board").replaceChildren(...(top.length ? [el("h2", { text: "Today's top duos" }), el("ol", { class: "board" }, ...top.map(e => el("li", {}, el("span", { text: e.team }), el("span", { text: e.score.toLocaleString("en") }))))] : []));
    }
    $("#caller-line").textContent = ready ? "Caller connected. Striker: press Start." : "Caller: scan the QR code with your phone, or open the link and type the code.";
  } else if (state.phase === "countdown") {
    show("countdown");
    $("#count").textContent = String(state.countdown || "GO");
  } else if (state.phase === "playing" && state.game) {
    show("play");
    const g = state.game;
    $("#time").textContent = String(g.timeLeft);
    $("#phase-num").textContent = `Phase ${g.phase.index + 1}/${PHASES.length}${g.phase.multiplier > 1 ? ` · x${g.phase.multiplier} points` : ""}`;
    $("#phase-name").textContent = g.phase.name;
    $("#phase-tip").textContent = g.phase.tip;
    $("#combo").textContent = `x${g.combo}`;
    $("#combo-bar").style.width = `${(g.combo / MAX_COMBO) * 100}%`;
    $(".stat.time").classList.toggle("hurry", g.timeLeft <= 10);
    if (g.timeLeft <= 5 && g.timeLeft !== lastTick && g.timeLeft > 0) { lastTick = g.timeLeft; tick(); }
    if (g.phase.index !== shownPhase) { shownPhase = g.phase.index; phaseBanner(g.phase.index, PHASES.length, g.phase.name, g.phase.tip); if (g.phase.index > 0) blip("start"); }
    $("#score").textContent = g.score.toLocaleString("en");
    const grid = $("#grid");
    drawGrid(grid, { zones: g.zones, cols: g.phase.cols }, { onTap: strike, keyboardKeys: keyboardKeysForGrid(g.phase.cols, g.phase.rows) });
    seen = feedback(grid, g.last, seen);
  } else if (state.phase === "results" && state.results) {
    show("over");
    if (!resultsShownAt) {
      resultsShownAt = Date.now();
      resultCard($("#results"), state.results, state.team, state.leaderboard);
    }
    if (kiosk) {
      const left = 30 - Math.floor((Date.now() - resultsShownAt) / 1000);
      $("#kiosk-line").textContent = `Next duo in ${Math.max(0, left)} s`;
      if (left <= 0 && !kioskSent) { kioskSent = true; post("/api/lobby", { room }); }
    }
  }
  if (state.phase !== "results") { resultsShownAt = 0; kioskSent = false; }
  if (state.phase !== "playing") { shownPhase = -1; lastTick = -1; }
}

function strike(zone) {
  post("/api/strike", { room, zone });
}

function connect() {
  const es = new EventSource(`/api/events?room=${room}&role=screen`);
  es.onmessage = e => { state = JSON.parse(e.data); render(); };
  es.onerror = () => { $("#room-line").textContent = `Match ${room} · reconnecting…`; };
}

// Let each corner label activate its zone without stealing keystrokes from the team-name field.
document.addEventListener("keydown", e => {
  if (state.phase !== "playing" || !state.game || e.repeat || e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toUpperCase();
  if (!/^[1-9QWERTYU]$/.test(key)) return;
  const index = keyboardKeysForGrid(state.game.phase.cols, state.game.phase.rows).indexOf(key);
  const zone = state.game.zones[index];
  if (zone) strike(zone);
});

$("#start").addEventListener("click", () => { enableSound(); blip("start"); post("/api/start", { room, team: /** @type {HTMLInputElement} */ ($("#team")).value }); });
$("#again").addEventListener("click", () => post("/api/lobby", { room }));
$("#save-card").addEventListener("click", () => state.results && saveCard(state.results, state.team));
const soundToggle = /** @type {HTMLButtonElement} */ ($("#sound-toggle"));
function renderSoundToggle() {
  const enabled = isSoundEnabled();
  soundToggle.textContent = `Sound: ${enabled ? "On" : "Off"}`;
  soundToggle.setAttribute("aria-pressed", String(enabled));
}
renderSoundToggle();
soundToggle.addEventListener("click", () => {
  const enabled = !isSoundEnabled();
  setSoundEnabled(enabled);
  if (enabled) enableSound();
  renderSoundToggle();
});
const CONTRAST_KEY = "callout-high-contrast";
let highContrastEnabled = false;
try { highContrastEnabled = localStorage.getItem(CONTRAST_KEY) === "true"; } catch {}
const contrastToggle = /** @type {HTMLButtonElement} */ ($("#contrast-toggle"));
function renderContrastToggle() {
  document.body.classList.toggle("high-contrast", highContrastEnabled);
  contrastToggle.textContent = `High contrast: ${highContrastEnabled ? "On" : "Off"}`;
  contrastToggle.setAttribute("aria-pressed", String(highContrastEnabled));
}
renderContrastToggle();
contrastToggle.addEventListener("click", () => {
  highContrastEnabled = !highContrastEnabled;
  try { localStorage.setItem(CONTRAST_KEY, String(highContrastEnabled)); } catch {}
  renderContrastToggle();
});

// Lobby attract loop: shows how a round works, so people walking past get it at a glance.
const DEMO = ZONE_NAMES.slice(0, 9);
let demoStep = 0;
function attract() {
  const box = $("#attract");
  if (!box || $("#lobby").classList.contains("hide")) return;
  if (!box.children.length) box.replaceChildren(...DEMO.map(z => el("span", { text: z })));
  const zone = DEMO[(demoStep * 4 + 2) % DEMO.length];
  const phase = demoStep % 2;
  for (const n of box.children) { n.classList.toggle("on", phase === 0 && n.textContent === zone); n.classList.toggle("hit", phase === 1 && n.textContent === zone); }
  $("#attract-caption").textContent = phase === 0 ? `Caller's phone shows the enemy in ${zone}. Caller shouts: "${zone.toUpperCase()}!"` : `Striker hits ${zone}. +250, combo x2.`;
  if (phase === 1) demoStep += 1; else demoStep += 1;
}
setInterval(attract, 1300);

await ensureRoom();
drawQr();
connect();
