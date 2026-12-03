// Study of 3/12/2026, part 2: does a crowded long side on Bitcoin (long/short accounts ratio in the top of its last 30 days) announce a
// fall, or only a big move either way; and does a short taken on it win, fees included, in both years. The ratio is read as a percentile
// of the 30 days before (no look-ahead). Shorts on Bitcoin, and on the markets of the data set each with its own breakdown trigger.
// Stop 3 ATR 1H (14) above the entry, target 2 R, out after 48 hours, one position per market at a time, fees 0.1 % per round trip.
// Usage: node crashtr42.js <data dir> > out.json
const fs = require("fs"), path = require("path"), L = require("./lib.js"), DIR = process.argv[2], H = 3600000, FEE = 0.001;
const syms = Object.keys(JSON.parse(fs.readFileSync(path.join(DIR, "index.json"), "utf8")).symbols);
const hourly = m15 => L.aggregate(m15, H).map(k => ({ t: k.t, o: k.o, h: k.h, l: k.l, c: k.c }));
const ema = (a, n) => { const k = 2 / (n + 1), o = []; let e = null; a.forEach(v => { e = e === null ? v : v * k + e * (1 - k); o.push(e) }); return o; };
function atr(h, n) { const o = []; let a = null; h.forEach((k, i) => { const tr = i ? Math.max(k.h - k.l, Math.abs(k.h - h[i - 1].c), Math.abs(k.l - h[i - 1].c)) : k.h - k.l; a = a === null ? tr : (a * (n - 1) + tr) / n; o.push(a) }); return o; }
const B = L.loadSymbol(DIR, "BTCUSDT"), bh = hourly(B.m15), bi = new Map(); bh.forEach((k, i) => bi.set(k.t, i));
const met = new Map(); B.met.forEach(x => { if (x.ls > 0) met.set(x.t, x.ls) });
/* Bitcoin context by hour: ratio percentile over the 30 days before, 7-day return, daily EMA20 */
const ctx = new Map(), ls = bh.map(k => met.has(k.t) ? met.get(k.t) : null);
const dayC = new Map(); bh.forEach(k => dayC.set(Math.floor(k.t / 864e5), k.c)); const dk = [...dayC.keys()].sort((a, b) => a - b), de = ema(dk.map(d => dayC.get(d)), 20), dE = new Map(); dk.forEach((d, i) => dE.set(d, de[i]));
for (let i = 720; i < bh.length; i++) { const v = ls[i]; if (v === null) continue; let c = 0, n = 0; for (let j = i - 720; j < i; j++) if (ls[j] !== null) { n++; if (ls[j] < v) c++ }
  if (n < 300) continue; const e20 = dE.get(Math.floor(bh[i].t / 864e5) - 1);
  ctx.set(bh[i].t, { p: c / n, r7: bh[i].c / bh[i - 168].c - 1, below: e20 ? bh[i].c < e20 : false }); }
/* 1. direction: falls and rises of 5 % within 24 h, and the mean 24-hour return, by band of the percentile */
const bands = [[0, 0.3], [0.3, 0.7], [0.7, 0.9], [0.9, 1.01]];
function dir(from, to) { const o = {}; bands.forEach(b => { ["all", "down7d", "up7d"].forEach(w => { let n = 0, dn = 0, up = 0, s = 0;
  for (let i = 0; i < bh.length - 24; i++) { const t = bh[i].t; if (t < from || t >= to) continue; const x = ctx.get(t); if (!x || x.p < b[0] || x.p >= b[1]) continue;
    if (w === "down7d" && !(x.r7 < 0)) continue; if (w === "up7d" && !(x.r7 >= 0)) continue;
    let lo = Infinity, hi = 0; for (let j = i + 1; j <= i + 24; j++) { lo = Math.min(lo, bh[j].l); hi = Math.max(hi, bh[j].h) }
    n++; if (lo / bh[i].c - 1 <= -0.05) dn++; if (hi / bh[i].c - 1 >= 0.05) up++; s += bh[i + 24].c / bh[i].c - 1; }
  o[b.join("-") + " " + w] = { n, down5: n ? +(dn / n * 100).toFixed(1) : null, up5: n ? +(up / n * 100).toFixed(1) : null, ret24: n ? +(s / n * 100).toFixed(2) : null }; }) }); return o; }
/* 2. shorts */
const mk = {}; syms.forEach(s => { const D = s === "BTCUSDT" ? B : L.loadSymbol(DIR, s); if (!D.m15.length) return; const h = hourly(D.m15); mk[s] = { h, a: atr(h, 14) }; });
const UP = process.env.SIDE === "up";
/* env SIDE=up: longs, mirrored (crowd short = ratio in the bottom of its 30 days, breakout over the 24-hour high, above the daily EMA20) */
const V = UP ? {
  ls10: x => x.p <= 0.1, ls10brk: (x, b) => x.p <= 0.1 && b, ls20brk: (x, b) => x.p <= 0.2 && b, ls10ema: x => x.p <= 0.1 && !x.below,
  ls10r7: x => x.p <= 0.1 && x.r7 > 0, ls10brkema: (x, b) => x.p <= 0.1 && b && !x.below, brkOnly: (x, b) => b, brkEma: (x, b) => b && !x.below } : {
  ls90: x => x.p >= 0.9, ls90brk: (x, b) => x.p >= 0.9 && b, ls80brk: (x, b) => x.p >= 0.8 && b, ls90ema: x => x.p >= 0.9 && x.below,
  ls90r7: x => x.p >= 0.9 && x.r7 < 0, ls90brkema: (x, b) => x.p >= 0.9 && b && x.below, brkOnly: (x, b) => b, brkEma: (x, b) => b && x.below };
function play(sym, rule) { const { h, a } = mk[sym], tr = []; let busy = -1;
  for (let i = 25; i < h.length - 1; i++) { if (i <= busy) continue; const x = ctx.get(h[i].t); if (!x) continue;
    let lo24 = Infinity, hi24 = 0; for (let j = i - 24; j < i; j++) { lo24 = Math.min(lo24, h[j].l); hi24 = Math.max(hi24, h[j].h) } const brk = UP ? h[i].c > hi24 : h[i].c < lo24;
    if (!rule(x, brk)) continue;
    const e = h[i].c, R = 3 * a[i], d = UP ? 1 : -1; if (!(R > e * 0.002) || !(R < e * 0.5)) continue; const sl = e - d * R, tp = e + 2 * d * R; let r = null, j;
    for (j = i + 1; j < Math.min(h.length, i + 49); j++) { if (UP ? h[j].l <= sl : h[j].h >= sl) { r = -Math.abs((UP ? Math.min(h[j].o, sl) : Math.max(h[j].o, sl)) - e) / R; break } if (UP ? h[j].h >= tp : h[j].l <= tp) { r = 2; break } }
    if (r === null) { j = Math.min(h.length - 1, i + 48); r = d * (h[j].c - e) / R }
    r -= FEE * e / R; tr.push({ t: h[i].t, x: h[j].t, sym, r }); busy = j; }
  return tr; }
function st(a) { let w = 0, s = 0, run = 0, worst = 0, pk = 0, dd = 0; a.forEach(t => { if (t.r > 0) { w++; run = 0 } else { run++; worst = Math.max(worst, run) } s += t.r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s) });
  const mo = {}; a.forEach(t => { const m = new Date(t.t).toISOString().slice(0, 7); mo[m] = +((mo[m] || 0) + t.r).toFixed(1) });
  return { n: a.length, win: a.length ? +(w / a.length * 100).toFixed(1) : 0, avg: a.length ? +(s / a.length).toFixed(3) : 0, tot: +s.toFixed(1), dd: +dd.toFixed(1), streak: worst, months: mo }; }
function capped(all, K) { all.sort((p, q) => p.t - q.t); const open = [], out = []; all.forEach(t => { for (let i = open.length - 1; i >= 0; i--) if (open[i].x <= t.t) open.splice(i, 1); if (open.length >= K) return; open.push(t); out.push(t) }); return out; }
const PER = { A: [Date.parse("2024-09-01"), Date.parse("2025-10-01")], B: [Date.parse("2025-10-01"), Date.parse("2026-10-01")], C: [Date.parse("2026-10-01"), Date.parse("2026-12-01")] };
const out = { markets: Object.keys(mk).length, periods: {} };
const trades = {}; Object.keys(V).forEach(v => { trades[v] = {}; Object.keys(mk).forEach(s => trades[v][s] = play(s, V[v])) });
Object.keys(PER).forEach(P => { const [f, t] = PER[P]; if (!bh.some(k => k.t >= f && k.t < t)) return; const o = { dir: dir(f, t), btc: {}, all5: {} };
  Object.keys(V).forEach(v => { const inP = a => a.filter(x => x.t >= f && x.t < t);
    o.btc[v] = st(inP(trades[v].BTCUSDT || []));
    o.all5[v] = st(capped(inP(Object.values(trades[v]).flat()), 5)); });
  out.periods[P] = o; });
console.log(JSON.stringify(out));
