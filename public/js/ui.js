// @ts-check
// Small DOM helpers shared by the screen, caller and solo pages.

export const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter(Boolean));
  return n;
}

/**
 * Draw the zone grid. Rebuilds only when the layout changes, so taps stay responsive.
 * @param {HTMLElement} box
 * @param {{zones: string[], cols: number}} layout
 * @param {{onTap?: (zone: string) => void, target?: string | null, friendly?: string | null}} opts
 */
export function drawGrid(box, layout, opts = {}) {
  const key = `${layout.cols}:${layout.zones.join(",")}:${opts.onTap ? "tap" : "view"}`;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.className = "grid";
    box.style.gridTemplateColumns = `repeat(${layout.cols}, minmax(0, 1fr))`;
    box.replaceChildren(...layout.zones.map(z => opts.onTap
      ? el("button", { class: "zone", "data-zone": z, type: "button", onpointerdown: (/** @type {Event} */ e) => { e.preventDefault(); opts.onTap?.(z); } }, z)
      : el("div", { class: "zone", "data-zone": z }, z)));
  }
  for (const node of box.children) {
    const z = /** @type {HTMLElement} */ (node).dataset.zone;
    node.classList.toggle("target", z === opts.target);
    node.classList.toggle("friendly", z === opts.friendly);
  }
}

/** Briefly colour a zone after a tap. */
export function flash(box, zone, kind) {
  const node = box.querySelector(`[data-zone="${zone}"]`);
  if (!node) return;
  const cls = kind === "hit" ? "flash-hit" : "flash-miss";
  node.classList.add(cls);
  setTimeout(() => node.classList.remove(cls), 260);
}

/** Show the dashed outline on the zone the Striker should have hit. */
export function reveal(box, zone) {
  const node = box.querySelector(`[data-zone="${zone}"]`);
  if (!node) return;
  node.classList.add("reveal");
  setTimeout(() => node.classList.remove("reveal"), 500);
}

export function toast(text, color) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = text;
  t.style.color = color || "";
  t.classList.add("show");
  clearTimeout(/** @type {any} */ (t).timer);
  /** @type {any} */ (t).timer = setTimeout(() => t.classList.remove("show"), 650);
}

/** Feedback for the last event, shown once per event. */
export function feedback(box, last, seen) {
  if (!last || last.at === seen.at) return seen;
  blip(last.kind);
  if (last.kind === "hit") { flash(box, last.zone, "hit"); toast(`+${last.points}`, "var(--ok)"); }
  if (last.kind === "miss") { flash(box, last.zone, "miss"); reveal(box, last.target); toast("Miss", "var(--enemy)"); }
  if (last.kind === "friendly") { flash(box, last.zone, "miss"); toast("Friendly fire −150", "var(--comms)"); }
  if (last.kind === "expired") { reveal(box, last.zone); toast("Too slow", "var(--muted)"); }
  return last;
}

/** The result card and leaderboard. */
export function resultCard(box, r, team, board = []) {
  const fmt = n => (n == null ? "—" : n.toLocaleString("en"));
  box.replaceChildren(
    el("div", { class: "card", id: "result-card" },
      el("div", { class: "muted", text: `CALLOUT · ${team}` }),
      el("div", { class: "rank", text: r.rank }),
      el("div", { class: "score", text: fmt(r.score) }),
      el("div", { class: "kv" },
        el("div", {}, el("small", { text: "Hits" }), el("strong", { text: fmt(r.hits) })),
        el("div", {}, el("small", { text: "Accuracy" }), el("strong", { text: `${r.accuracy}%` })),
        el("div", {}, el("small", { text: "Best combo" }), el("strong", { text: `x${r.bestCombo}` })),
        el("div", {}, el("small", { text: "Call → hit" }), el("strong", { text: r.avgCallMs == null ? "—" : `${(r.avgCallMs / 1000).toFixed(2)} s` })),
        el("div", {}, el("small", { text: "Too slow" }), el("strong", { text: fmt(r.expired) })),
        el("div", {}, el("small", { text: "Friendly fire" }), el("strong", { text: fmt(r.friendlyHits) })))),
    board.length ? el("div", { class: "panel" },
      el("h2", { text: "Today's top duos" }),
      el("ol", { class: "board" }, ...board.slice(0, 10).map(e => el("li", { class: e.team === team && e.score === r.score ? "me" : "" }, el("span", { text: e.team }), el("span", { text: e.score.toLocaleString("en") }))))) : el("div"));
}

// ---- sound: short synthesized blips (no audio files), switched on by a click ----
let audio = null;
export function enableSound() {
  try { audio = audio || new AudioContext(); audio.resume?.(); } catch { audio = null; }
}
export function blip(kind) {
  if (!audio) return;
  const tones = { hit: [880, 1320, 0.09], miss: [220, 160, 0.16], friendly: [330, 200, 0.22], expired: [440, 300, 0.12], start: [660, 990, 0.18] };
  const [f1, f2, len] = tones[kind] || tones.hit;
  const t = audio.currentTime;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = kind === "hit" || kind === "start" ? "triangle" : "sawtooth";
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}
