/* Bot Lab: 3D stacked equity curves, one-account Monte Carlo, months table, bot cards. No libraries. */
(() => {
"use strict";
const L = window.LAB, B = L.bots, START = L.start, ND = L.days.length;
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const $ = s => document.querySelector(s);
const st = { sel: new Set(B.map(b => b.id)), mode: "bots", scale: "log", spin: true, weak: false, sim: null, grow: 0 };

/* ---------- helpers ---------- */
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const light = () => document.documentElement.getAttribute("data-theme") === "light";
const col = b => light() ? b.colorLight : b.color;
function money(v) {
  if (v >= 1e6) return "$" + (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + "M";
  return "$" + Math.round(v).toLocaleString("en-US");
}
const pct = (v, d = 0) => (v > 0 ? "+" : "") + v.toFixed(d) + "%";
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function fit(cv) {
  const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
  const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); return [g, r.width, r.height];
}
const selBots = () => B.filter(b => st.sel.has(b.id));
const riskScale = () => (st.sel.size >= 4 ? 0.5 : 1);

/* ---------- one account: replay in the real order ---------- */
function mergedTrades() {
  const s = riskScale(), out = [];
  selBots().forEach((b, k) => b.tr.forEach(([d, r]) => out.push([d, k, r * s])));
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return out.map(([d, , r]) => [d, r > 0 && st.weak ? r * 0.75 : r]);
}
function replay() {
  const tr = mergedTrades(); let bal = START, peak = START, dd = 0, i = 0;
  const day = new Float64Array(ND);
  for (let d = 0; d < ND; d++) {
    while (i < tr.length && tr[i][0] === d) { bal *= 1 + tr[i][1]; if (bal > peak) peak = bal; dd = Math.min(dd, bal / peak - 1); i++; }
    day[d] = bal;
  }
  const mon = []; let prev = START;
  for (let m = 0; m < 12; m++) {
    let last = prev; L.days.forEach((ds, d) => { if (+ds.slice(5, 7) === m + 1) last = day[d]; });
    mon.push((last / prev - 1) * 100); prev = last;
  }
  return { day, mon, dd: -dd * 100, end: bal, n: tr.length };
}

/* ---------- Monte Carlo ---------- */
function monteCarlo(runs = 400, K = 140) {
  const tr = mergedTrades(), n = tr.length; if (!n) return null;
  const r = Float64Array.from(tr, t => t[1]), dayAt = tr.map(t => t[0]);
  const cp = Array.from({ length: K }, (_, k) => Math.floor(k * (n - 1) / (K - 1)));
  const paths = [], ends = new Float64Array(runs), dds = new Float64Array(runs);
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let j = 0; j < runs; j++) {
    let bal = START, peak = START, dd = 0, c = 0; const p = new Float64Array(K);
    for (let i = 0; i < n; i++) {
      bal *= 1 + r[(rnd() * n) | 0]; if (bal > peak) peak = bal; const x = bal / peak - 1; if (x < dd) dd = x;
      if (i === cp[c]) { p[c] = bal; c++; }
    }
    paths.push(p); ends[j] = bal; dds[j] = -dd * 100;
  }
  const q = (arr, f) => { const s = Array.from(arr).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
  const band = { p10: [], p50: [], p90: [] };
  for (let k = 0; k < K; k++) { const col = paths.map(p => p[k]); band.p10.push(q(col, .1)); band.p50.push(q(col, .5)); band.p90.push(q(col, .9)); }
  const order = paths.map((p, j) => [ends[j], j]).sort((a, b) => a[0] - b[0]);
  const pick = Array.from({ length: 48 }, (_, k) => paths[order[Math.floor(runs * (.05 + .9 * k / 47))][1]]);
  return { band, pick, cpDay: cp.map(i => dayAt[i]), endMed: q(ends, .5), endP10: q(ends, .1), endP90: q(ends, .9),
           ddMed: q(dds, .5), ddBad: q(dds, .9), n, runs };
}

/* ---------- 3D renderer ---------- */
const c3 = $("#c3d"), stage = c3.parentElement;
const cam = { yaw: -0.34, pitch: 0.36, zoom: 1, drag: null, t0: performance.now() };
function series3d() {
  if (st.mode === "mc" && st.sim) {
    const s = st.sim, X = s.cpDay.map(d => d / (ND - 1));
    const thin = s.pick.map((p, k) => ({ xs: X, v: Array.from(p), color: css("--yellow"), alpha: .25, w: 1.1, fill: false, label: k === s.pick.length - 1 ? "Good luck (1 in 20)" : k === 0 ? "Bad luck (1 in 20)" : "" }));
    const med = { xs: X, v: s.band.p50, color: light() ? "#06121F" : "#FFFFFF", alpha: 1, w: 3, fill: true, label: "Median " + money(s.endMed), bold: true };
    const z = thin.map((_, k) => ({ ...thin[k], z: (.5 - k / (thin.length - 1)) * 2.6 }));
    return z.concat([{ ...med, z: 0.02 }]);
  }
  const bs = selBots(), xs = L.days.map((_, d) => d / (ND - 1));
  return bs.map((b, k) => ({ xs, v: b.curve, color: col(b), alpha: 1, w: 2.4, fill: true, label: b.name + "  " + money(b.end),
                             z: bs.length === 1 ? 0 : (k / (bs.length - 1) - .5) * Math.min(3.2, .8 * (bs.length - 1)) }));
}
function yMap(series) {
  let hi = START; series.forEach(s => s.v.forEach(v => { if (v > hi) hi = v; }));
  if (st.scale === "log") { const a = Math.log10(START * .92), b = Math.log10(hi * 1.08); return [v => (Math.log10(Math.max(v, 1)) - a) / (b - a), hi, true]; }
  return [v => v / (hi * 1.05), hi, false];
}
function ticks(hi, log) {
  if (log) { const t = []; for (let e = 2; e <= 9; e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= START && v <= hi * 1.08) t.push(v); } return [START, ...t.filter(v => v > START * 1.25)]; }
  const step = 10 ** Math.floor(Math.log10(hi / 4)); const m = [1, 2, 5, 10].find(m => hi / (m * step) <= 6) * step;
  return Array.from({ length: Math.floor(hi / m) + 1 }, (_, i) => i * m);
}
function draw3d(now) {
  const [g, w, h] = fit(c3);
  g.clearRect(0, 0, w, h);
  const ser = series3d();
  if (!ser.length) { g.fillStyle = css("--muted"); g.font = `500 18px ${css("--f")}`; g.textAlign = "center"; g.fillText("Tick at least one bot", w / 2, h / 2); return; }
  if (st.spin && !cam.drag) cam.yaw = cam.baseYaw + .32 * Math.sin((now - cam.t0) / 4200);
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const f = Math.min(w * .66, h * 1.45) * cam.zoom, D = 5.2, XW = 1.9, YH = 1.6;
  const P = (x, y, z) => { // x 0..1 time, y 0..1 value, z depth
    const X = (x - .5) * 2 * XW, Y = y * YH - .55, x1 = X * cy - z * sy, z1 = X * sy + z * cy;
    const y2 = Y * cp - z1 * sp, z2 = Y * sp + z1 * cp, s = f / (D + z2);
    return [w * .47 + x1 * s, h * .60 - y2 * s, z2];
  };
  const [ym, hi, log] = yMap(ser);
  const zs = ser.map(s => s.z), zmin = Math.min(...zs, -.4) - .35, zmax = Math.max(...zs, .4) + .35;
  // floor grid
  g.lineWidth = 1; g.strokeStyle = css("--grid") || "#1A222B";
  for (let m = 0; m <= 12; m++) { const x = m / 12; const a = P(x, 0, zmin), b = P(x, 0, zmax); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  for (let k = 0; k <= 8; k++) { const z = zmin + (zmax - zmin) * k / 8; const a = P(0, 0, z), b = P(1, 0, z); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  // back wall with value lines
  const back = P(.5, 0, zmin)[2] > P(.5, 0, zmax)[2] ? zmin : zmax, front = back === zmin ? zmax : zmin;
  g.font = `500 12px ${css("--f")}`; g.fillStyle = css("--dim"); g.textAlign = "right";
  ticks(hi, log).filter(v => !log || v === START || /^10*$/.test(String(v))).forEach(v => {
    const y = ym(v); if (y < 0 || y > 1.02) return;
    const a = P(0, y, back), b = P(1, y, back); g.strokeStyle = css("--hair"); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    const lp = P(0, y, back); g.fillText(money(v), lp[0] - 8, lp[1] + 4);
  });
  g.textAlign = "center";
  MONTHS.forEach((m, i) => { const p = P((i + .5) / 12, 0, front); g.fillText(m, p[0], p[1] + (front === zmax ? 18 : -8)); });
  // layers, far first
  const prog = Math.min(1, st.grow), labs = [];
  ser.map(s => ({ s, d: P(.5, .3, s.z)[2] })).sort((a, b) => b.d - a.d).forEach(({ s }) => {
    const n = s.v.length, step = Math.max(1, Math.floor(n / 240)), last = Math.max(1, Math.floor((n - 1) * prog));
    const pts = []; for (let i = 0; i <= last; i += step) pts.push(P(s.xs[i], ym(s.v[i]), s.z)); pts.push(P(s.xs[last], ym(s.v[last]), s.z));
    if (s.fill) {
      const f0 = P(s.xs[0], 0, s.z), f1 = P(s.xs[last], 0, s.z);
      let top = Infinity, bot = -Infinity; pts.forEach(p => { top = Math.min(top, p[1]); bot = Math.max(bot, p[1]); }); bot = Math.max(bot, f0[1], f1[1]);
      const gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, rgba(s.color, light() ? .30 : .38)); gr.addColorStop(1, rgba(s.color, .02));
      g.beginPath(); g.moveTo(f0[0], f0[1]); pts.forEach(p => g.lineTo(p[0], p[1])); g.lineTo(f1[0], f1[1]); g.closePath(); g.fillStyle = gr; g.fill();
      g.strokeStyle = rgba(s.color, .35); g.lineWidth = 1; g.beginPath(); g.moveTo(f0[0], f0[1]); g.lineTo(f1[0], f1[1]); g.stroke();
    }
    g.lineJoin = "round"; g.lineWidth = s.w; g.strokeStyle = rgba(s.color, s.alpha);
    if (!light() && s.fill) { g.shadowColor = s.color; g.shadowBlur = 10; }
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.shadowBlur = 0;
    if (s.label && prog > .97) {
      const e = pts[pts.length - 1]; g.fillStyle = s.color; g.beginPath(); g.arc(e[0], e[1], s.fill ? 3.6 : 2, 0, 7); g.fill();
      labs.push({ x: e[0], y: e[1], ly: e[1], s });
    }
  });
  labs.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labs.length; i++) if (labs[i].ly - labs[i - 1].ly < 18) labs[i].ly = labs[i - 1].ly + 18;
  labs.forEach(l => {
    g.font = `${l.s.bold ? 700 : 600} 13.5px ${css("--f")}`; g.textAlign = "left"; g.fillStyle = l.s.color;
    if (Math.abs(l.ly - l.y) > 2) { g.strokeStyle = rgba(l.s.color, .5); g.lineWidth = 1; g.beginPath(); g.moveTo(l.x + 4, l.y); g.lineTo(l.x + 12, l.ly); g.stroke(); }
    g.fillText(l.s.label, l.x + 14, l.ly + 4);
  });
}
function loop(now) { if (st.grow < 1) st.grow += .022; draw3d(now); requestAnimationFrame(loop); }
cam.baseYaw = cam.yaw;
stage.addEventListener("pointerdown", e => { cam.drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch }; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", e => {
  if (!cam.drag) return;
  cam.yaw = cam.drag.yaw + (e.clientX - cam.drag.x) / 260;
  cam.pitch = Math.max(.08, Math.min(1.25, cam.drag.pitch + (e.clientY - cam.drag.y) / 300));
});
const endDrag = () => { if (cam.drag) { cam.baseYaw = cam.yaw; cam.t0 = performance.now(); cam.drag = null; } };
stage.addEventListener("pointerup", endDrag); stage.addEventListener("pointercancel", endDrag);
stage.addEventListener("wheel", e => { e.preventDefault(); cam.zoom = Math.max(.55, Math.min(2.2, cam.zoom * (e.deltaY > 0 ? .93 : 1.07))); }, { passive: false });

/* ---------- Monte Carlo fan (2D) ---------- */
const fan = $("#fan"); let fanAnim = 1, fanHover = null;
function drawFan() {
  const [g, w, h] = fit(fan); g.clearRect(0, 0, w, h);
  const s = st.sim; $("#fanempty").hidden = !!s; if (!s) return;
  const act = st.act, padL = 66, padR = 18, padT = 10, padB = 30, W = w - padL - padR, H = h - padT - padB;
  let hi = START; s.band.p90.forEach(v => hi = Math.max(hi, v)); act.day.forEach(v => hi = Math.max(hi, v));
  const a = Math.log10(START * .9), b = Math.log10(hi * 1.1);
  const X = d => padL + d / (ND - 1) * W, Y = v => padT + H - (Math.log10(Math.max(v, 1)) - a) / (b - a) * H;
  g.font = `500 12px ${css("--f")}`; g.fillStyle = css("--dim"); g.textAlign = "right"; g.lineWidth = 1;
  ticks(hi, true).forEach(v => { const y = Y(v); g.strokeStyle = css("--grid"); g.beginPath(); g.moveTo(padL, y); g.lineTo(w - padR, y); g.stroke(); g.fillText(money(v), padL - 8, y + 4); });
  g.textAlign = "center"; MONTHS.forEach((m, i) => g.fillText(m, padL + (i + .5) / 12 * W, h - 8));
  const K = s.cpDay.length, upto = Math.max(2, Math.floor(K * Math.min(1, fanAnim)));
  // band
  g.beginPath(); for (let k = 0; k < upto; k++) g[k ? "lineTo" : "moveTo"](X(s.cpDay[k]), Y(s.band.p90[k]));
  for (let k = upto - 1; k >= 0; k--) g.lineTo(X(s.cpDay[k]), Y(s.band.p10[k])); g.closePath(); g.fillStyle = rgba(css("--band"), light() ? .9 : .75); g.fill();
  // thin runs
  g.lineWidth = 1; g.strokeStyle = rgba(css("--yellow"), .16);
  s.pick.forEach(p => { g.beginPath(); for (let k = 0; k < upto; k++) g[k ? "lineTo" : "moveTo"](X(s.cpDay[k]), Y(p[k])); g.stroke(); });
  // as it happened
  g.setLineDash([6, 5]); g.lineWidth = 1.6; g.strokeStyle = css("--ink"); g.beginPath();
  const lastDay = s.cpDay[upto - 1]; for (let d = 0; d <= lastDay; d++) g[d ? "lineTo" : "moveTo"](X(d), Y(act.day[d])); g.stroke(); g.setLineDash([]);
  // median
  g.lineWidth = 3; g.strokeStyle = css("--yellow"); if (!light()) { g.shadowColor = css("--yellow"); g.shadowBlur = 8; }
  g.beginPath(); for (let k = 0; k < upto; k++) g[k ? "lineTo" : "moveTo"](X(s.cpDay[k]), Y(s.band.p50[k])); g.stroke(); g.shadowBlur = 0;
  if (fanHover != null && fanAnim >= 1) {
    let k = 0; for (let i = 0; i < K; i++) if (Math.abs(X(s.cpDay[i]) - fanHover) < Math.abs(X(s.cpDay[k]) - fanHover)) k = i;
    const x = X(s.cpDay[k]); g.strokeStyle = css("--line"); g.lineWidth = 1; g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + H); g.stroke();
    const tip = [L.days[s.cpDay[k]], "Median " + money(s.band.p50[k]), "8 in 10 between " + money(s.band.p10[k]) + " and " + money(s.band.p90[k])];
    g.font = `500 13px ${css("--f")}`; const tw = Math.max(...tip.map(t => g.measureText(t).width)) + 22, tx = Math.min(x + 12, w - tw - 4);
    g.fillStyle = css("--card"); g.strokeStyle = css("--line"); g.fillRect(tx, padT + 6, tw, 66); g.strokeRect(tx, padT + 6, tw, 66);
    g.fillStyle = css("--ink"); g.textAlign = "left"; tip.forEach((t, i) => g.fillText(t, tx + 11, padT + 26 + i * 19));
  }
}
fan.addEventListener("mousemove", e => { fanHover = e.clientX - fan.getBoundingClientRect().left; drawFan(); });
fan.addEventListener("mouseleave", () => { fanHover = null; drawFan(); });

/* ---------- tiles, months, cards, board ---------- */
function tiles() {
  const s = st.sim, a = st.act, t1 = $("#t1"), t2 = $("#t2"), wait = !s;
  const T = (v, l, c = "") => `<div><b class="${c}">${v}</b><span>${l}</span></div>`;
  t1.classList.toggle("wait", wait); t2.classList.toggle("wait", wait);
  t1.innerHTML = s ? T(money(s.endMed), "Median end balance, from $700") + T(money(s.endP10), "1 in 10 runs ended below this") +
    T(s.ddMed.toFixed(0) + "%", "Typical worst drop") + T(s.ddBad.toFixed(0) + "%", "Bad-luck worst drop (1 in 10 runs)", s.ddBad > 28 ? "dn" : "")
    : T("–", "Median end balance") + T("–", "1 in 10 runs ended below") + T("–", "Typical worst drop") + T("–", "Bad-luck worst drop");
  const up = a.mon.filter(m => m > 1).length, worst = Math.min(...a.mon), weeks = 51;
  t2.innerHTML = s ? T(up + " / 12", "Months above +1% in 2026 as it happened") + T(pct(worst), "Worst month in 2026", worst < 0 ? "dn" : "up") +
    T((a.n / weeks).toFixed(0), "Trades a week, all ticked bots") + T(riskScale() === .5 ? "Half" : "Full", riskScale() === .5 ? "Risk on every bot (4+ bots ticked)" : "Risk on every bot (3 or fewer ticked)")
    : T("–", "Months in profit") + T("–", "Worst month") + T("–", "Trades a week") + T("–", "Risk on every bot");
}
function riskLine() {
  const n = st.sel.size;
  $("#riskline").innerHTML = n === 0 ? "Tick at least one bot." : n >= 4 ? `<b>${n} bots ticked: every bot runs at half its risk.</b>` : `${n} bot${n > 1 ? "s" : ""} ticked: full risk. Tick 4 or more and risk is halved.`;
}
function months() {
  const a = st.act, sum = arr => (arr.reduce((p, m) => p * (1 + m / 100), 1) - 1) * 100;
  const cell = (v, off) => { const c = v > 1 ? "p" : v < 0 ? "n" : "z"; return `<td class="${c}${v <= 1 ? " flat" : ""}${off ? " off" : ""}">${pct(v, 1)}</td>`; };
  let h = `<thead><tr><th>2026</th>${B.map(b => `<th class="${st.sel.has(b.id) ? "" : "off"}" style="color:${col(b)}">${b.name}</th>`).join("")}<th class="all">One account</th></tr></thead><tbody>`;
  MONTHS.forEach((m, i) => { h += `<tr><td>${m}</td>${B.map(b => cell(b.monthly[i], !st.sel.has(b.id))).join("")}${cell(a.mon[i]).replace("<td class=\"", "<td class=\"all ")}</tr>`; });
  h += `</tbody><tfoot><tr><td>Months above +1%</td>${B.map(b => `<td class="${st.sel.has(b.id) ? "" : "off"}">${b.monthly.filter(v => v > 1).length} / 12</td>`).join("")}<td class="all">${st.sel.size ? a.mon.filter(v => v > 1).length + " / 12" : "–"}</td></tr>`;
  h += `<tr><td>Whole year</td>${B.map(b => `<td class="${st.sel.has(b.id) ? "" : "off"}">${pct(sum(b.monthly))}</td>`).join("")}<td class="all">${st.sel.size ? pct(sum(a.mon)) : "–"}</td></tr></tfoot>`;
  $("#mtab").innerHTML = h;
}
function spark(cv, b, tall) {
  const [g, w, h] = fit(cv); g.clearRect(0, 0, w, h);
  const v = b.curve, lo = Math.log10(START * .95), hi = Math.log10(Math.max(...v) * 1.03);
  const X = i => i / (v.length - 1) * w, Y = x => h - 2 - (Math.log10(x) - lo) / (hi - lo) * (h - 4);
  g.beginPath(); v.forEach((x, i) => g[i ? "lineTo" : "moveTo"](X(i), Y(x)));
  if (tall) { g.save(); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, rgba(col(b), .28)); gr.addColorStop(1, rgba(col(b), 0)); g.fillStyle = gr; g.fill(); g.restore();
    g.beginPath(); v.forEach((x, i) => g[i ? "lineTo" : "moveTo"](X(i), Y(x))); }
  g.strokeStyle = col(b); g.lineWidth = tall ? 2 : 1.6; g.stroke();
}
function cards() {
  $("#cards").innerHTML = B.map(b => `<article class="card" id="card-${b.id}">
    <div class="top1"><h3 style="color:${col(b)}">${b.name}</h3><span class="ch">${b.chart}</span></div>
    <div class="big">${money(b.end)}<small>from $700 · ${pct((b.end / START - 1) * 100)}</small></div>
    <canvas data-spark="${b.id}"></canvas>
    <dl><div><dt>Worst drop</dt><dd>${b.dd.toFixed(1)}%</dd></div><div><dt>PF</dt><dd>${b.pf.toFixed(2)}</dd></div><div><dt>Trades</dt><dd>${b.trades.toLocaleString()}</dd></div><div><dt>Wins</dt><dd>${b.win.toFixed(0)}%</dd></div><div><dt>Months up</dt><dd>${b.monthsUp} / 12</dd></div></dl>
    <div class="rk">Setting: ${b.risk}</div>
    <div class="links2"><a href="${b.report}" target="_blank" rel="noopener">MT5 report</a><a href="${b.graph}" target="_blank" rel="noopener">Balance graph</a></div></article>`).join("") +
    `<a class="card tog" href="#sim"><h3>All five together</h3><div class="big" id="cardmc">…</div><p>Median of 400 runs on one $700 account, every bot at half its risk. Press Simulate to try your own mix, or switch on “Live is weaker”.</p><span class="btn btn-a" style="justify-self:start">Run them together</span></a>`;
  document.querySelectorAll("[data-spark]").forEach(cv => spark(cv, B.find(b => b.id === cv.dataset.spark), true));
}
function board() {
  $("#board").innerHTML = `<div class="bh">Five bots on $700<span>2026 backtests</span></div>` + B.map(b => `<a class="cell" href="#card-${b.id}">
    <div><div class="nm" style="color:${col(b)}">${b.name}</div><div class="sub">${b.chart.split(" · ")[0]}</div></div><canvas class="spark" data-bspark="${b.id}"></canvas>
    <div class="ys"><span>End <b class="end">${money(b.end)}</b></span><span>Drop <b>${b.dd.toFixed(0)}%</b></span></div></a>`).join("") +
    `<a class="cell tot" href="#sim"><div><div class="nm">All five on one account</div><div class="sub">half risk, 400 runs</div><div class="big2" id="boardmc">…</div></div></a>` +
    `<div class="bf">Each bot alone, lots growing with the balance. <a href="#sim">Run them together</a></div>`;
  document.querySelectorAll("[data-bspark]").forEach(cv => spark(cv, B.find(b => b.id === cv.dataset.bspark), false));
}
function picks() {
  $("#pick").innerHTML = B.map(b => `<button type="button" data-id="${b.id}" aria-pressed="${st.sel.has(b.id)}"><span class="dot" style="background:${col(b)}"></span><span class="nm" style="color:${col(b)}">${b.name}</span><span class="rk">${b.risk.replace(" risk", "")}</span></button>`).join("") +
    `<button type="button" class="all" id="allbtn">${st.sel.size === B.length ? "Clear all" : "Select all 5"}</button>`;
  document.querySelectorAll("#pick [data-id]").forEach(btn => btn.onclick = () => { const id = btn.dataset.id; st.sel.has(id) ? st.sel.delete(id) : st.sel.add(id); changed(); });
  $("#allbtn").onclick = () => { st.sel = st.sel.size === B.length ? new Set() : new Set(B.map(b => b.id)); changed(); };
}
function note3d() {
  $("#note3d").textContent = st.mode === "mc"
    ? (st.sim ? `Runs of the ticked bots on one $700 account, from bad luck to good luck (front to back; the luckiest and unluckiest 1 in 20 are left out). The white line is the median run.` : "Press Simulate below first.")
    : "Each layer is one bot alone on $700. Log scale shows growth in the same way for small and big balances; switch to Dollars to see real sizes.";
}

/* ---------- actions ---------- */
function changed() {
  st.sim = null; fanAnim = 1; st.act = replay(); st.grow = 0;
  if (st.mode === "mc") setMode("bots");
  picks(); riskLine(); tiles(); months(); drawFan(); note3d();
}
function simulate() {
  if (!st.sel.size) return;
  const btn = $("#run"); btn.disabled = true; btn.querySelector("span").textContent = "Running 400 runs…";
  setTimeout(() => {
    st.act = replay(); st.sim = monteCarlo(); fanAnim = 0; tiles(); months(); note3d();
    const anim = () => { fanAnim += .03; drawFan(); if (fanAnim < 1) requestAnimationFrame(anim); };
    anim(); btn.disabled = false; btn.querySelector("span").textContent = "Simulate again";
  }, 30);
}
function seg(id, key, cb) {
  const el = $(id); el.querySelectorAll("button").forEach(b => b.onclick = () => { el.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); cb(b.dataset.v); });
}
function setMode(v) {
  st.mode = v; $("#mode").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.v === v));
  if (v === "mc" && !st.sim) simulate();
  st.grow = 0; note3d();
}
seg("#mode", "mode", v => setMode(v));
seg("#scale", "scale", v => { st.scale = v; st.grow = .6; });
seg("#spin", "spin", v => { st.spin = v === "on"; cam.baseYaw = cam.yaw; cam.t0 = performance.now(); });
$("#run").onclick = simulate;
$("#weak").onchange = e => { st.weak = e.target.checked; const had = !!st.sim; st.sim = null; st.act = replay(); tiles(); months(); drawFan(); if (had) simulate(); };
document.querySelectorAll(".theme button").forEach(b => b.onclick = () => {
  const l = b.dataset.set === "light"; l ? document.documentElement.setAttribute("data-theme", "light") : document.documentElement.removeAttribute("data-theme");
  try { localStorage.setItem("theme", l ? "light" : "dark"); } catch (e) {}
  document.querySelectorAll(".theme button").forEach(x => x.setAttribute("aria-pressed", x === b));
  board(); picks(); cards(); months(); drawFan(); boardMC();
});
if (light()) document.querySelectorAll(".theme button").forEach(x => x.setAttribute("aria-pressed", x.dataset.set === "light"));
function boardMC() {
  const keep = st.sel; st.sel = new Set(B.map(b => b.id)); const r = monteCarlo(400); st.sel = keep;
  const c = $("#cardmc"); if (c) c.innerHTML = `${money(r.endMed)}<small>median · worst drop ${r.ddMed.toFixed(0)}%</small>`;
  const el = $("#boardmc"); if (el) el.innerHTML = `${money(r.endMed)}<div class="sub" style="font-size:.95rem;letter-spacing:0">median end · worst drop ${r.ddMed.toFixed(0)}%</div>`;
}
new ResizeObserver(() => { drawFan(); document.querySelectorAll("[data-spark]").forEach(cv => spark(cv, B.find(b => b.id === cv.dataset.spark), true)); }).observe(document.body);

st.act = replay(); board(); picks(); riskLine(); tiles(); months(); cards(); note3d(); drawFan();
setTimeout(boardMC, 50);
requestAnimationFrame(loop);
const still = location.hash.includes("still");
if (location.hash.includes("light")) document.querySelector('.theme button[data-set="light"]').click();
if (still) { st.grow = 1; cam.baseYaw = cam.yaw; st.spin = false; }
if (location.hash.includes("autosim")) { simulate(); if (still) setTimeout(() => { fanAnim = 1; drawFan(); if (location.hash.includes("mc")) { setMode("mc"); st.grow = 1; } }, 200); }
})();
