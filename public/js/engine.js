// @ts-check
// Callout match engine. Pure logic with an injected clock and random source, shared by
// the room server (duo matches) and the browser (solo practice). No DOM, no network.

/** Zone names: short, with distinct first sounds, so they are easy to shout in a noisy hall. */
export const ZONE_NAMES = [
  "Sky", "Nest", "Tower", "Long", "Mid", "Short", "Pit", "Ramp", "Gate",
  "Vault", "Dock", "Bridge", "Yard", "Cave", "Lab", "Hut",
];

/**
 * The five phases of a 90-second match. Each one adds a twist.
 * @type {{name: string, cols: number, rows: number, life: number, friendly: boolean, multiplier: number, tip: string}[]}
 */
export const PHASES = [
  { name: "Warm-up", cols: 3, rows: 3, life: 3500, friendly: false, multiplier: 1, tip: "Caller: shout the zone name. Striker: tap it." },
  { name: "Rotate", cols: 3, rows: 3, life: 2800, friendly: false, multiplier: 1, tip: "Faster now. Keep calls short." },
  { name: "Expand", cols: 4, rows: 3, life: 2800, friendly: false, multiplier: 1.5, tip: "Twelve zones. New names on the map." },
  { name: "Friendly fire", cols: 4, rows: 3, life: 2400, friendly: true, multiplier: 1.5, tip: "Caller sees a teammate. Don't let the Striker hit it." },
  { name: "Overtime", cols: 4, rows: 4, life: 2000, friendly: true, multiplier: 2, tip: "Sixteen zones, double points." },
];

export const MATCH_MS = 90000;
export const PHASE_MS = MATCH_MS / PHASES.length;
export const GAP_MS = 350; // pause between targets, so a tap is never counted twice
export const MAX_COMBO = 8;

/**
 * Ranks by score, shown on the result card. Tuned for people, not bots: a duo that needs
 * about 1.5 s from call to tap scores around 20,000; a sharp duo at 1 s, around 35,000.
 */
export const RANKS = [
  [0, "Radio Silent"],
  [8000, "Comms Online"],
  [18000, "In Sync"],
  [30000, "Shotcaller"],
  [45000, "Clutch Duo"],
];

export function zonesFor(phase) {
  return ZONE_NAMES.slice(0, phase.cols * phase.rows);
}

export function rankFor(score) {
  let name = RANKS[0][1];
  for (const [min, label] of RANKS) if (score >= min) name = label;
  return name;
}

/**
 * Create a match. Call start(now), then tick(now) often, and strike(zone, now) on taps.
 * @param {{random?: () => number}} [opts]
 */
export function createMatch(opts = {}) {
  const random = opts.random || Math.random;
  const s = {
    status: "ready", // ready | playing | over
    startedAt: 0,
    phaseIndex: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    hits: 0,
    misses: 0, // wrong zone taps
    expired: 0,
    friendlyHits: 0,
    reactionTotal: 0,
    target: /** @type {null | {zone: string, born: number, life: number}} */ (null),
    friendly: /** @type {null | string} */ (null),
    nextAt: 0,
    last: /** @type {null | {kind: string, zone: string, points: number, at: number, target?: string}} */ (null),
    heat: /** @type {Record<string, number>} */ ({}),
  };

  const pick = (zones, avoid) => {
    const pool = zones.filter(z => !avoid.includes(z));
    return pool[Math.floor(random() * pool.length) % pool.length];
  };

  function phase() { return PHASES[s.phaseIndex]; }

  function spawn(now) {
    const p = phase();
    const zones = zonesFor(p);
    const zone = pick(zones, s.target ? [s.target.zone] : []);
    s.target = { zone, born: now, life: p.life };
    s.friendly = p.friendly ? pick(zones, [zone]) : null;
  }

  function start(now) {
    s.status = "playing";
    s.startedAt = now;
    s.phaseIndex = 0;
    s.nextAt = now + 1200; // a beat before the first target
    s.target = null;
  }

  function tick(now) {
    if (s.status !== "playing") return s;
    const elapsed = now - s.startedAt;
    if (elapsed >= MATCH_MS) {
      s.status = "over";
      s.target = null;
      s.friendly = null;
      return s;
    }
    const pi = Math.min(PHASES.length - 1, Math.floor(elapsed / PHASE_MS));
    if (pi !== s.phaseIndex) {
      s.phaseIndex = pi;
      s.target = null; // the map changes: clear the board
      s.friendly = null;
      s.nextAt = now + 900;
    }
    if (s.target && now - s.target.born >= s.target.life) {
      s.expired += 1;
      s.combo = 0;
      s.last = { kind: "expired", zone: s.target.zone, points: 0, at: now };
      s.target = null;
      s.friendly = null;
      s.nextAt = now + GAP_MS;
    }
    if (!s.target && now >= s.nextAt) spawn(now);
    return s;
  }

  /** The Striker tapped a zone. Returns what happened. */
  function strike(zone, now) {
    if (s.status !== "playing") return { kind: "ignored", points: 0 };
    if (!zonesFor(phase()).includes(zone)) return { kind: "ignored", points: 0 };
    s.heat[zone] = (s.heat[zone] || 0) + 1;
    if (!s.target) return { kind: "ignored", points: 0 };
    const p = phase();
    if (zone === s.friendly) {
      s.friendlyHits += 1;
      s.combo = 0;
      s.score = Math.max(0, s.score - 150);
      s.last = { kind: "friendly", zone, points: -150, at: now, target: s.target.zone };
      s.friendly = null;
      return s.last;
    }
    if (zone !== s.target.zone) {
      s.misses += 1;
      s.combo = 0;
      s.score = Math.max(0, s.score - 25);
      s.last = { kind: "miss", zone, points: -25, at: now, target: s.target.zone };
      return s.last;
    }
    const reaction = now - s.target.born;
    const speed = Math.max(0, 1 - reaction / s.target.life); // 1 = instant
    s.combo = Math.min(MAX_COMBO, s.combo + 1);
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    const points = Math.round((100 + 150 * speed) * (1 + 0.25 * (s.combo - 1)) * p.multiplier);
    s.score += points;
    s.hits += 1;
    s.reactionTotal += reaction;
    s.last = { kind: "hit", zone, points, at: now };
    s.target = null;
    s.friendly = null;
    s.nextAt = now + GAP_MS;
    return s.last;
  }

  /**
   * What a player may see. The Striker's screen never gets the target or the teammate:
   * only the Caller's radar does, so the duo has to talk.
   * @param {"caller" | "screen"} role
   * @param {number} now
   */
  function view(role, now) {
    const p = phase();
    const elapsed = s.status === "playing" ? now - s.startedAt : s.status === "over" ? MATCH_MS : 0;
    const base = {
      status: s.status,
      phase: { index: s.phaseIndex, name: p.name, tip: p.tip, cols: p.cols, rows: p.rows, multiplier: p.multiplier },
      zones: zonesFor(p),
      timeLeft: Math.max(0, Math.ceil((MATCH_MS - elapsed) / 1000)),
      score: s.score,
      combo: s.combo,
      last: s.last,
    };
    if (role === "caller" && s.target) {
      return { ...base, target: { zone: s.target.zone, left: Math.max(0, s.target.life - (now - s.target.born)), life: s.target.life }, friendly: s.friendly };
    }
    return base;
  }

  function results() {
    const taps = s.hits + s.misses + s.friendlyHits;
    return {
      score: s.score,
      rank: rankFor(s.score),
      hits: s.hits,
      misses: s.misses,
      expired: s.expired,
      friendlyHits: s.friendlyHits,
      accuracy: taps ? Math.round((s.hits / taps) * 100) : 0,
      bestCombo: s.bestCombo,
      avgCallMs: s.hits ? Math.round(s.reactionTotal / s.hits) : null,
      heat: { ...s.heat },
    };
  }

  return { start, tick, strike, view, results, state: s };
}
