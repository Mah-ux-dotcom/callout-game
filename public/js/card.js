// @ts-check
// Draws the result card as a PNG the duo can keep or share.

export function cardCanvas(r, team) {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1080;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  const grad = g.createLinearGradient(0, 0, 1080, 1080);
  grad.addColorStop(0, "#1c2350");
  grad.addColorStop(1, "#0d1020");
  g.fillStyle = grad;
  g.fillRect(0, 0, 1080, 1080);
  g.strokeStyle = "#f5b83d";
  g.lineWidth = 12;
  g.strokeRect(36, 36, 1008, 1008);
  g.fillStyle = "#ff4d5e";
  g.beginPath(); g.arc(110, 120, 16, 0, Math.PI * 2); g.fill();
  g.font = "900 54px system-ui, sans-serif";
  g.fillStyle = "#eef1ff"; g.fillText("CALL", 145, 140);
  g.fillStyle = "#3aa7ff"; g.fillText("OUT", 145 + g.measureText("CALL").width, 140);
  g.fillStyle = "#9aa3c7"; g.font = "600 40px system-ui, sans-serif";
  g.fillText(team, 90, 250);
  g.fillStyle = "#f5b83d"; g.font = "900 96px system-ui, sans-serif";
  g.fillText(r.rank, 90, 380);
  g.fillStyle = "#eef1ff"; g.font = "900 190px system-ui, sans-serif";
  g.fillText(r.score.toLocaleString("en"), 84, 580);
  const stats = [
    ["Accuracy", `${r.accuracy}%`],
    ["Best combo", `x${r.bestCombo}`],
    ["Call → hit", r.avgCallMs == null ? "—" : `${(r.avgCallMs / 1000).toFixed(2)} s`],
    ["Hits", String(r.hits)],
  ];
  stats.forEach(([k, v], i) => {
    const x = 90 + (i % 2) * 470, y = 690 + Math.floor(i / 2) * 150;
    g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(x, y, 430, 120);
    g.fillStyle = "#9aa3c7"; g.font = "600 30px system-ui, sans-serif"; g.fillText(k, x + 24, y + 44);
    g.fillStyle = "#eef1ff"; g.font = "800 48px system-ui, sans-serif"; g.fillText(v, x + 24, y + 100);
  });
  return c;
}

export function saveCard(r, team) {
  const a = document.createElement("a");
  a.href = cardCanvas(r, team).toDataURL("image/png");
  a.download = `callout-${team.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "duo"}-${r.score}.png`;
  a.click();
}
