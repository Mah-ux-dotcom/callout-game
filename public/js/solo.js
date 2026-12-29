// @ts-check
// Solo practice: the same engine runs in the browser and a synthetic voice is the Caller.
import { createMatch, PHASES } from "./engine.js";
import { $, drawGrid, feedback, resultCard, enableSound } from "./ui.js";
import { saveCard } from "./card.js";

let match = createMatch();
let seen = {};
let spoken = "";
let timer = 0;
const BEST_KEY = "callout.solo.best";

function bestScore() {
  try { return Number(localStorage.getItem(BEST_KEY) || 0); } catch { return 0; }
}
function setBest(n) {
  try { localStorage.setItem(BEST_KEY, String(n)); } catch { /* storage blocked */ }
}

function say(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.25;
  speechSynthesis.speak(u);
}

function show(id) {
  for (const s of ["intro", "play", "over"]) $(`#${s}`).classList.toggle("hide", s !== id);
}

function frame() {
  const now = performance.now();
  match.tick(now);
  const v = match.view("caller", now);
  if (v.status === "over") return finish();
  $("#time").textContent = String(v.timeLeft);
  $("#phase-num").textContent = `Phase ${v.phase.index + 1}/${PHASES.length}${v.phase.multiplier > 1 ? ` · x${v.phase.multiplier}` : ""}`;
  $("#phase-name").textContent = v.phase.name;
  $("#combo").textContent = `x${v.combo}`;
  $("#score").textContent = v.score.toLocaleString("en");
  const textCue = /** @type {HTMLInputElement} */ ($("#text-cue")).checked;
  const t = v.target?.zone || "";
  if (t && t !== spoken) {
    spoken = t;
    say(v.friendly ? `${t}. Not ${v.friendly}.` : t);
  }
  if (!t) spoken = "";
  $("#cue").textContent = textCue && t ? `Call: ${t}${v.friendly ? ` (teammate in ${v.friendly})` : ""}` : v.phase.tip;
  const grid = $("#grid");
  drawGrid(grid, { zones: v.zones, cols: v.phase.cols }, { onTap: z => match.strike(z, performance.now()) });
  seen = feedback(grid, v.last, seen);
  timer = requestAnimationFrame(frame);
}

function start() {
  enableSound();
  match = createMatch();
  seen = {};
  spoken = "";
  show("play");
  say("Ready");
  match.start(performance.now());
  timer = requestAnimationFrame(frame);
}

function finish() {
  cancelAnimationFrame(timer);
  const r = match.results();
  if (r.score > bestScore()) setBest(r.score);
  show("over");
  resultCard($("#results"), r, "Solo", []);
  $("#save-card").onclick = () => saveCard(r, "Solo");
}

$("#go").addEventListener("click", start);
$("#again").addEventListener("click", start);
document.addEventListener("keydown", e => {
  const v = match.view("screen", performance.now());
  if (v.status !== "playing") return;
  const i = "1234567890qwerty".indexOf(e.key.toLowerCase());
  if (i >= 0 && i < v.zones.length) match.strike(v.zones[i], performance.now());
});
const best = bestScore();
$("#best").textContent = best ? `Your best on this device: ${best.toLocaleString("en")}` : "";
