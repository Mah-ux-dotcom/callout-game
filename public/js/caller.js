// @ts-check
// The Caller's phone: the only screen that shows the target.
import { $, drawGrid, feedback, resultCard, phaseBanner } from "./ui.js";

const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase();
let es = /** @type {EventSource | null} */ (null);
let seen = {};
let lastTarget = "";
let shownPhase = -1;

function show(id) {
  for (const s of ["join", "wait", "radar", "done"]) $(`#${s}`).classList.toggle("hide", s !== id);
}

// Keep the phone's screen on during a match: a dimmed radar loses the round.
let wake = null;
async function keepAwake(on) {
  try {
    if (on && !wake && "wakeLock" in navigator) { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); }
    if (!on && wake) { await wake.release(); wake = null; }
  } catch { wake = null; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && $("#radar") && !$("#radar").classList.contains("hide")) keepAwake(true); });

function buzz() {
  try { navigator.vibrate?.(40); } catch { /* not supported */ }
}

function render(state) {
  $("#status").textContent = `Match ${state.room} · Caller`;
  if (state.phase !== "playing") shownPhase = -1;
  if (state.phase === "lobby" || state.phase === "countdown") {
    show("wait");
    $("#wait-line").textContent = state.phase === "countdown" ? `Starting in ${state.countdown}…` : "Waiting for the Striker to press Start…";
  } else if (state.phase === "playing" && state.game) {
    show("radar");
    keepAwake(true);
    const g = state.game;
    $("#time").textContent = String(g.timeLeft);
    $("#phase-num").textContent = `Phase ${g.phase.index + 1}/5`;
    $("#phase-name").textContent = g.phase.name;
    if (g.phase.index !== shownPhase) { shownPhase = g.phase.index; phaseBanner(g.phase.index, 5, g.phase.name, g.phase.index === 3 ? "A teammate appears in blue. Warn your Striker!" : g.phase.tip); }
    $("#score").textContent = g.score.toLocaleString("en");
    const big = $("#big");
    if (g.target) {
      big.textContent = g.target.zone.toUpperCase();
      big.classList.remove("idle");
      $("#life").style.width = `${Math.round((g.target.left / g.target.life) * 100)}%`;
      if (g.target.zone !== lastTarget) { lastTarget = g.target.zone; buzz(); }
    } else {
      big.textContent = "…";
      big.classList.add("idle");
      $("#life").style.width = "0";
      lastTarget = "";
    }
    $("#friendly-line").textContent = g.friendly ? `Teammate in ${g.friendly}. Don't let the Striker hit it.` : "";
    const grid = $("#grid");
    drawGrid(grid, { zones: g.zones, cols: g.phase.cols }, { target: g.target?.zone, friendly: g.friendly });
    seen = feedback(grid, g.last, seen);
  } else if (state.phase === "results" && state.results) {
    show("done");
    keepAwake(false);
    resultCard($("#results"), state.results, state.team, []);
  }
}

function connect() {
  es?.close();
  es = new EventSource(`/api/events?room=${room}&role=caller`);
  let opened = false;
  es.onmessage = e => { opened = true; render(JSON.parse(e.data)); };
  es.onerror = () => {
    if (!opened) {
      es?.close();
      show("join");
      $("#join-error").textContent = `No match with code ${room}. Check the big screen.`;
    } else {
      $("#status").textContent = "Reconnecting…";
    }
  };
}

$("#join-form").addEventListener("submit", e => {
  e.preventDefault();
  room = /** @type {HTMLInputElement} */ ($("#code")).value.trim().toUpperCase();
  if (room.length !== 4) { $("#join-error").textContent = "The code has 4 letters."; return; }
  history.replaceState(null, "", `?room=${room}`);
  connect();
});

if (room) connect(); else show("join");
