/* Robustness page: verdict board, Monte Carlo fan + drawdown histogram, stress bars, walk-forward bars, sensitivity bars. No libraries. */
(() => {
"use strict";
const RB = window.RB, B = RB.bots, $ = s => document.querySelector(s);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const light = () => document.documentElement.getAttribute("data-theme") === "light";
const col = b => light() ? b.colorLight : b.color;
const F = () => css("--f");
function rgba(hex, a) { if (!hex.startsWith("#")) return hex; const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function money(v) { const s = v < 0 ? "−" : ""; v = Math.abs(v); return s + "$" + (v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + "M" : v >= 1e4 ? Math.round(v / 1000) + "k" : Math.round(v).toLocaleString("en-US")); }
function fit(cv) {
  const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
  const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); return [g, r.width, r.height];
}
function logTicks(lo, hi) { const t = []; for (let e = 1; e <= 9; e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= lo && v <= hi) t.push(v); } return t; }
function hatch(g, c) { const p = document.createElement("canvas"); p.width = p.height = 8; const x = p.getContext("2d"); x.strokeStyle = c; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 8); x.lineTo(8, 0); x.stroke(); return g.createPattern(p, "repeat"); }

/* ---------- verdict board ---------- */
function board() {
  $("#vboard").innerHTML = `<div class="bh">Verdict per bot<span>4 tests each</span></div>` + B.filter(b => b.id !== "all").map(b => {
    const v = b.verdict;
    return `<a class="cell" href="#oos-${b.id}"><div class="nm" style="color:${col(b)}">${b.name}</div>
      <span class="grade g-${v.grade.toLowerCase()}">${v.grade}</span>
      <div class="dots">${v.checks.map(([k, ok]) => `<span class="${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${k}</span>`).join("")}</div></a>`;
  }).join("") + `<a class="cell" href="#mc" style="display:block"><div class="nm">All 5 on one account, half risk</div><div class="grade g-strong" style="margin:6px 0 8px">Steadier together</div><div style="color:var(--muted);line-height:1.4;font-size:.95rem">${RB.allText}</div></a>`;
}

/* ---------- Monte Carlo ---------- */
let cur = "all";
function mcPick() {
  $("#mcpick").innerHTML = B.map(b => `<button type="button" data-id="${b.id}" aria-pressed="${b.id === cur}"><span class="dot" style="background:${col(b)}"></span><span class="nm" style="color:${col(b)}">${b.id === "all" ? "All 5, half risk" : b.name}</span></button>`).join("");
  document.querySelectorAll("#mcpick button").forEach(x => x.onclick = () => { cur = x.dataset.id; mcPick(); mcDraw(); });
}
function mcDraw() {
  const b = B.find(x => x.id === cur), m = b.mc, T = (v, l, c = "") => `<div><b class="${c}">${v}</b><span>${l}</span></div>`;
  $("#mct1").innerHTML = T(money(m.end[0]), "Unlucky run (1 in 20 ends below)") + T(money(m.end[2]), "Typical run") +
    T(m.dd_boot[4].toFixed(0) + "%", "Bad-luck worst drop (1 in 20 runs)", m.dd_boot[4] > 28.6 ? "dn" : "") +
    T(m.p_dd28 < .05 ? "0%" : m.p_dd28.toFixed(1) + "%", "Runs that lost $200 of $700 at some point", m.p_dd28 > 5 ? "dn" : "");
  $("#mcnote").innerHTML = `${m.trades.toLocaleString()} trades in 2026. Runs ending below $700: <b>${m.p_loss.toFixed(1)}%</b>. Longest losing streak in the unlucky 1 in 20 runs: <b>${Math.round(m.streak[4])}</b> trades. With every win 25% smaller, the bad-luck drop is <b>${m.dd_weak[4].toFixed(0)}%</b>. End balances far above $100k are compounding the broker's largest lot would stop.`;
  fan(b); ddHist(b);
}
function fan(b) {
  const [g, w, h] = fit($("#mcfan")); g.clearRect(0, 0, w, h);
  const m = b.mc, K = m.fan.p50.length, pl = 64, pr = 16, pt = 10, pb = 28, W = w - pl - pr, H = h - pt - pb;
  const all = [...m.fan.p5, ...m.fan.p95, m.actual_end, 700], lo = Math.log10(Math.min(...all) * .9), hi = Math.log10(Math.max(...all) * 1.1);
  const X = k => pl + k / (K - 1) * W, Y = v => pt + H - (Math.log10(Math.max(v, 1)) - lo) / (hi - lo) * H, c = col(b);
  g.font = `500 12px ${F()}`; g.fillStyle = css("--dim"); g.textAlign = "right"; g.lineWidth = 1;
  logTicks(10 ** lo, 10 ** hi).forEach(v => { const y = Y(v); g.strokeStyle = css("--grid"); g.beginPath(); g.moveTo(pl, y); g.lineTo(w - pr, y); g.stroke(); g.fillText(money(v), pl - 8, y + 4); });
  g.textAlign = "center"; ["Start", "", "Middle of the year", "", "End"].forEach((t, i) => t && g.fillText(t, pl + i / 4 * W, h - 8));
  const band = (a, z, fill) => { g.beginPath(); a.forEach((v, k) => g[k ? "lineTo" : "moveTo"](X(k), Y(v))); for (let k = K - 1; k >= 0; k--) g.lineTo(X(k), Y(z[k])); g.closePath(); g.fillStyle = fill; g.fill(); };
  band(m.fan.p95, m.fan.p5, rgba(c, light() ? .14 : .16)); band(m.fan.p75, m.fan.p25, rgba(c, light() ? .26 : .30));
  g.lineWidth = 1; g.strokeStyle = rgba(c, .22); m.examples.forEach(p => { g.beginPath(); p.forEach((v, k) => g[k ? "lineTo" : "moveTo"](X(k), Y(v))); g.stroke(); });
  g.lineWidth = 3; g.strokeStyle = c; if (!light()) { g.shadowColor = c; g.shadowBlur = 8; }
  g.beginPath(); m.fan.p50.forEach((v, k) => g[k ? "lineTo" : "moveTo"](X(k), Y(v))); g.stroke(); g.shadowBlur = 0;
  g.setLineDash([6, 5]); g.lineWidth = 1.6; g.strokeStyle = css("--ink"); g.beginPath(); g.moveTo(X(0), Y(700)); g.lineTo(X(K - 1), Y(m.actual_end)); g.stroke(); g.setLineDash([]);
  g.fillStyle = css("--ink"); g.beginPath(); g.arc(X(K - 1), Y(m.actual_end), 3.5, 0, 7); g.fill();
  g.font = `600 13px ${F()}`; g.textAlign = "right"; g.fillText("2026: " + money(m.actual_end), X(K - 1) - 8, Y(m.actual_end) - 8);
  g.fillStyle = c; g.fillText("1 in 20 below " + money(m.end[0]), X(K - 1) - 8, Y(m.fan.p5[K - 1]) + 16);
}
function ddHist(b) {
  const [g, w, h] = fit($("#mcdd")); g.clearRect(0, 0, w, h);
  const [cnt, edges] = b.mc.hist_dd, pl = 40, pr = 14, pt = 16, pb = 30, W = w - pl - pr, H = h - pt - pb, xmax = Math.max(40, edges[edges.length - 1]);
  const X = v => pl + v / xmax * W, mx = Math.max(...cnt), c = col(b);
  g.font = `500 12px ${F()}`; g.fillStyle = css("--dim"); g.textAlign = "center";
  for (let v = 0; v <= xmax; v += 10) { g.strokeStyle = css("--grid"); g.beginPath(); g.moveTo(X(v), pt); g.lineTo(X(v), pt + H); g.stroke(); g.fillText(v + "%", X(v), h - 10); }
  cnt.forEach((n, i) => { const x0 = X(edges[i]) + 1, x1 = X(edges[i + 1]) - 1, y = pt + H - n / mx * H; g.fillStyle = edges[i] >= 28.6 ? rgba(css("--bad"), .85) : rgba(c, .8); g.fillRect(x0, y, Math.max(1, x1 - x0), pt + H - y); });
  const xb = X(28.6); g.setLineDash([5, 4]); g.strokeStyle = css("--bad"); g.lineWidth = 1.6; g.beginPath(); g.moveTo(xb, pt); g.lineTo(xb, pt + H); g.stroke(); g.setLineDash([]);
  const p50 = b.mc.dd_boot[2], p95 = b.mc.dd_boot[4]; g.fillStyle = css("--ink"); g.font = `600 12.5px ${F()}`; g.textAlign = "left";
  g.fillText(`typical ${p50.toFixed(0)}%  ·  bad luck ${p95.toFixed(0)}%`, pl + 6, pt + 2);
}

/* ---------- stress ---------- */
const SK = [["base", "Typical run", 1], ["skip 20% of trades", "Skip 20% of trades", .72], ["every win 25% smaller", "Wins 25% smaller", .5], ["best 5% of trades removed", "Best 5% removed", .3]];
function stress() {
  $("#stresslegend").innerHTML = SK.map(([, l, a]) => `<span><i class="sq" style="background:${rgba(light() ? "#1565C8" : "#A9CFF5", a)}"></i>${l}</span>`).join("");
  const [g, w, h] = fit($("#stressc")); g.clearRect(0, 0, w, h);
  const rows = B, pl = 190, pr = 70, pt = 8, pb = 28, W = w - pl - pr, H = h - pt - pb, rh = H / rows.length, bh = (rh - 14) / SK.length;
  let mx = 0; rows.forEach(b => SK.forEach(([k]) => mx = Math.max(mx, k === "base" ? b.mc.end[2] : b.mc.stress[k])));
  const lo = Math.log10(300), hi = Math.log10(mx * 1.3), X = v => pl + (Math.log10(Math.max(v, 300)) - lo) / (hi - lo) * W;
  g.font = `500 12px ${F()}`; g.textAlign = "center"; g.fillStyle = css("--dim");
  logTicks(300, mx * 1.3).forEach(v => { if (!/^[15]/.test(String(v))) return; g.strokeStyle = css("--grid"); g.beginPath(); g.moveTo(X(v), pt); g.lineTo(X(v), pt + H); g.stroke(); g.fillText(money(v), X(v), h - 8); });
  const x7 = X(700); g.setLineDash([5, 4]); g.strokeStyle = css("--bad"); g.beginPath(); g.moveTo(x7, pt); g.lineTo(x7, pt + H); g.stroke(); g.setLineDash([]);
  g.fillStyle = css("--bad"); g.fillText("$700 start", x7, pt + H + 0 - 2 + 0);
  rows.forEach((b, i) => {
    const y0 = pt + i * rh + 7, c = col(b);
    g.font = `600 14px ${F()}`; g.textAlign = "right"; g.fillStyle = c; g.fillText(b.id === "all" ? "All 5, half risk" : b.name, pl - 14, y0 + rh / 2 - 4);
    SK.forEach(([k, , a], j) => {
      const v = k === "base" ? b.mc.end[2] : b.mc.stress[k], y = y0 + j * bh;
      g.fillStyle = rgba(c.startsWith("#") ? c : "#FFFFFF", a); g.fillRect(pl, y, Math.max(2, X(v) - pl), bh - 2);
      g.font = `500 11.5px ${F()}`; g.textAlign = "left"; g.fillStyle = v < 700 ? css("--bad") : css("--muted"); g.fillText(money(v), X(v) + 6, y + bh - 4);
    });
  });
}

/* ---------- walk-forward ---------- */
function oos() {
  $("#oosgrid").innerHTML = B.filter(b => b.id !== "all").map(b => `<article class="rb-card" id="oos-${b.id}"><div class="top1"><h3 style="color:${col(b)}">${b.name}</h3><span class="tag">${b.oosTag}</span></div>
    <div class="cv"><canvas data-oos="${b.id}"></canvas></div><ul>${b.oosNotes.map(n => `<li>${n}</li>`).join("")}</ul></article>`).join("") +
    `<article class="rb-card"><div class="top1"><h3>${RB.wf.title}</h3><span class="tag">${RB.wf.tag}</span></div><div class="cv"><canvas id="wfc"></canvas></div><ul>${RB.wf.notes.map(n => `<li>${n}</li>`).join("")}</ul></article>`;
  document.querySelectorAll("[data-oos]").forEach(cv => oosBars(cv, B.find(b => b.id === cv.dataset.oos)));
  wfBars();
}
function oosBars(cv, b) {
  const [g, w, h] = fit(cv); g.clearRect(0, 0, w, h);
  const P = b.oos, pl = 36, pr = 8, pt = 30, pb = 44, W = w - pl - pr, H = h - pt - pb, mx = Math.max(2.5, ...P.map(p => p.pf)) * 1.12, c = col(b);
  const Y = v => pt + H - v / mx * H, bw = Math.min(64, W / P.length * .62);
  g.font = `500 12px ${F()}`; g.fillStyle = css("--dim"); g.textAlign = "right";
  for (let v = 0; v <= mx; v += mx > 4 ? 1 : .5) { g.strokeStyle = css("--grid"); g.beginPath(); g.moveTo(pl, Y(v)); g.lineTo(w - pr, Y(v)); g.stroke(); g.fillText(v.toFixed(v % 1 ? 1 : 0), pl - 6, Y(v) + 4); }
  g.setLineDash([5, 4]); g.strokeStyle = css("--bad"); g.lineWidth = 1.4; g.beginPath(); g.moveTo(pl, Y(1)); g.lineTo(w - pr, Y(1)); g.stroke(); g.setLineDash([]);
  g.fillStyle = css("--bad"); g.textAlign = "right"; g.fillText("- - - PF 1 = break-even", w - pr - 2, 12);
  P.forEach((p, i) => {
    const x = pl + (i + .5) / P.length * W - bw / 2, y = Y(p.pf);
    g.fillStyle = p.type === "in" ? hatch(g, rgba(c, .9)) : rgba(c, p.pf < 1 ? .35 : .85); g.fillRect(x, y, bw, Y(0) - y);
    if (p.type === "in") { g.strokeStyle = rgba(c, .9); g.lineWidth = 1; g.strokeRect(x + .5, y + .5, bw - 1, Y(0) - y - 1); }
    g.fillStyle = css("--ink"); g.font = `600 13px ${F()}`; g.textAlign = "center"; g.fillText(p.pf.toFixed(2), x + bw / 2, y - 6);
    g.font = `500 12px ${F()}`; g.fillStyle = css("--muted"); g.fillText(p.p, x + bw / 2, h - 26); g.fillStyle = css("--dim"); g.fillText(p.sub || "", x + bw / 2, h - 10);
  });
}
function wfBars() {
  const cv = $("#wfc"); if (!cv) return; const [g, w, h] = fit(cv); g.clearRect(0, 0, w, h);
  const P = RB.wf.years, pl = 40, pr = 8, pt = 22, pb = 30, W = w - pl - pr, H = h - pt - pb;
  const mx = Math.max(...P.flatMap(p => [p.a, p.b])) * 1.15, mn = Math.min(0, ...P.flatMap(p => [p.a, p.b])) * 1.15, Y = v => pt + (mx - v) / (mx - mn) * H, bw = W / P.length * .32;
  const ca = light() ? "#7C3AED" : "#C49BFF", cb = css("--muted");
  g.font = `500 12px ${F()}`; g.fillStyle = css("--dim"); g.textAlign = "right";
  for (let v = Math.ceil(mn / 20) * 20; v <= mx; v += 20) { g.strokeStyle = v === 0 ? css("--line") : css("--grid"); g.beginPath(); g.moveTo(pl, Y(v)); g.lineTo(w - pr, Y(v)); g.stroke(); g.fillText(v + "R", pl - 6, Y(v) + 4); }
  P.forEach((p, i) => {
    const xc = pl + (i + .5) / P.length * W;
    [[p.a, ca, -1], [p.b, cb, 1]].forEach(([v, c, s]) => { const x = xc + (s < 0 ? -bw - 1 : 1), y0 = Y(0), y = Y(v); g.fillStyle = rgba(c.startsWith("#") ? c : "#8899AA", v < 0 ? .45 : .9); g.fillRect(x, Math.min(y, y0), bw, Math.abs(y - y0)); });
    g.fillStyle = css("--muted"); g.textAlign = "center"; g.fillText(p.y, xc, h - 10);
  });
  g.textAlign = "left"; g.font = `600 12.5px ${F()}`; g.fillStyle = ca; g.fillText("■ " + RB.wf.la, pl + 4, 12); g.fillStyle = css("--muted"); g.fillText("■ " + RB.wf.lb, pl + 4 + g.measureText("■ " + RB.wf.la).width + 18, 12);
}

/* ---------- sensitivity ---------- */
function sens() {
  $("#sensgrid").innerHTML = B.filter(b => b.id !== "all").map(b => `<article class="rb-card"><div class="top1"><h3 style="color:${col(b)}">${b.name}</h3><span class="tag">${b.sens.tag}</span></div>
    <div class="cv" style="height:${40 + b.sens.rows.length * 25}px"><canvas data-sens="${b.id}"></canvas></div><p class="say">${b.sens.say}</p></article>`).join("") + `<article class="rb-card"><div class="top1"><h3>What the setting tests say</h3><span class="tag">${RB.tested} new MT5 runs</span></div><ul>${RB.sensSum.map(s => `<li>${s}</li>`).join("")}</ul></article>`;
  document.querySelectorAll("[data-sens]").forEach(cv => sensBars(cv, B.find(b => b.id === cv.dataset.sens)));
}
function sensBars(cv, b) {
  const [g, w, h] = fit(cv); g.clearRect(0, 0, w, h);
  const S = b.sens, R = S.rows, pl = 190, pr = 92, pt = 6, pb = 24, W = w - pl - pr, rh = (h - pt - pb) / R.length, c = col(b);
  const vals = R.map(r => r.v), mx = Math.max(S.base, ...vals) * 1.08, mn = Math.min(0, ...vals) * 1.1, X = v => pl + (v - mn) / (mx - mn) * W;
  g.font = `500 11.5px ${F()}`; g.fillStyle = css("--dim"); g.textAlign = "center"; g.strokeStyle = css("--grid");
  const step = 10 ** Math.floor(Math.log10((mx - mn) / 3)); const st = [1, 2, 5, 10].find(m => (mx - mn) / (m * step) <= 5) * step;
  for (let v = Math.ceil(mn / st) * st; v <= mx; v += st) { g.beginPath(); g.moveTo(X(v), pt); g.lineTo(X(v), h - pb); g.stroke(); g.fillText(S.unit === "R" ? v + "R" : money(v), X(v), h - 6); }
  R.forEach((r, i) => {
    const y = pt + i * rh + 3, x0 = X(0), x = X(r.v);
    g.fillStyle = r.v < 0 ? rgba(css("--bad"), .8) : rgba(c, r.base ? 1 : .62); g.fillRect(Math.min(x0, x), y, Math.max(2, Math.abs(x - x0)), rh - 6);
    g.font = `${r.base ? 700 : 500} 12.5px ${F()}`; g.textAlign = "right"; g.fillStyle = r.base ? css("--ink") : css("--muted"); g.fillText(r.l, pl - 10, y + rh / 2 + 1);
    g.textAlign = "left"; g.fillStyle = css("--ink"); g.font = `500 12px ${F()}`; g.fillText((S.unit === "R" ? r.v.toFixed(0) + "R" : money(r.v)) + (r.pf ? "  PF " + r.pf.toFixed(2) : ""), Math.max(x, x0) + 6, y + rh / 2 + 1);
  });
  const xb = X(S.base); g.setLineDash([4, 4]); g.strokeStyle = css("--ink"); g.lineWidth = 1; g.beginPath(); g.moveTo(xb, pt); g.lineTo(xb, h - pb); g.stroke(); g.setLineDash([]);
}

/* ---------- theme + init ---------- */
function all() { board(); mcPick(); mcDraw(); stress(); oos(); sens(); }
document.querySelectorAll(".theme button").forEach(b => b.onclick = () => {
  const l = b.dataset.set === "light"; l ? document.documentElement.setAttribute("data-theme", "light") : document.documentElement.removeAttribute("data-theme");
  try { localStorage.setItem("theme", l ? "light" : "dark"); } catch (e) {}
  document.querySelectorAll(".theme button").forEach(x => x.setAttribute("aria-pressed", x === b)); all();
});
if (location.hash.includes("light")) document.querySelector('.theme button[data-set="light"]').click();
if (light()) document.querySelectorAll(".theme button").forEach(x => x.setAttribute("aria-pressed", x.dataset.set === "light"));
let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { mcDraw(); stress(); document.querySelectorAll("[data-oos]").forEach(cv => oosBars(cv, B.find(b => b.id === cv.dataset.oos))); wfBars(); document.querySelectorAll("[data-sens]").forEach(cv => sensBars(cv, B.find(b => b.id === cv.dataset.sens))); }, 120); });
all();
})();
