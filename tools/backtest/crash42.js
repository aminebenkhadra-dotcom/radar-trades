// Study of 3/12/2026 (« une application qui pourrait anticiper ce genre de mouvement à la baisse »): which signals, known at the close of
// an hour, came before a fall of Bitcoin in the next 24 hours (low 5 % or 8 % under that close). Every signal is read hour by hour on the
// candles, funding and positioning (open interest, long/short ratios, taker ratio) of Binance Futures, Bitcoin and the 60 markets.
// For each signal: the rate of falls in each tenth of its values against the usual rate (lift), and the number of distinct falls
// (episodes, 24 h apart) caught by its riskiest tenth. Used to choose which signals to keep: they must work in both years.
// Usage: node crash42.js <data dir> > out.json
const fs = require("fs"), path = require("path"), L = require("./lib.js"), DIR = process.argv[2], H = 3600000;
const syms = Object.keys(JSON.parse(fs.readFileSync(path.join(DIR, "index.json"), "utf8")).symbols);
function hourly(m15) { return L.aggregate(m15, H).map(k => ({ t: k.t, o: k.o, h: k.h, l: k.l, c: k.c, q: k.q, b: k.b })); }
const ema = (a, n) => { const k = 2 / (n + 1), o = []; let e = null; a.forEach(v => { e = e === null ? v : v * k + e * (1 - k); o.push(e) }); return o; };
const B = L.loadSymbol(DIR, "BTCUSDT"), bh = hourly(B.m15), T = new Map(); bh.forEach((k, i) => T.set(k.t, i));
const n = bh.length, cl = bh.map(k => k.c);
/* other markets: close above or below their hourly EMA200, funding and open interest by hour */
const alts = [];
syms.filter(s => s !== "BTCUSDT").forEach(s => { const D = L.loadSymbol(DIR, s); if (!D.m15.length) return; const h = hourly(D.m15), e = ema(h.map(k => k.c), 200), m = new Map();
  h.forEach((k, i) => m.set(k.t, { up: i >= 200 ? (k.c > e[i] ? 1 : 0) : null, r24: i >= 24 ? k.c / h[i - 24].c - 1 : null }));
  const met = new Map(); D.met.forEach(x => met.set(x.t, x)); alts.push({ s, m, met, fund: D.fund }); });
const bmet = new Map(); B.met.forEach(x => bmet.set(x.t, x));
/* last funding at or before t (t only grows: a pointer per series) */
const fundAt = (F, t) => { let i = F._i || 0; while (i + 1 < F.length && F[i + 1][0] <= t) i++; F._i = i; return F.length && F[i][0] <= t ? F[i][1] : null; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, med = a => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
/* daily EMA20 of Bitcoin from the hourly closes (daily closes) */
const dayC = new Map(); bh.forEach(k => dayC.set(Math.floor(k.t / 864e5), k.c)); const dk = [...dayC.keys()].sort((a, b) => a - b), de = ema(dk.map(d => dayC.get(d)), 20), dE = new Map(); dk.forEach((d, i) => dE.set(d, de[i]));
const rv = i => { let s = 0, c = 0; for (let j = i - 23; j <= i; j++) if (j > 0) { const r = Math.log(cl[j] / cl[j - 1]); s += r * r; c++ } return c ? Math.sqrt(s / c) : null; };
const rvs = []; for (let i = 0; i < n; i++) rvs.push(rv(i));
/* hour i: everything known at its close; the target looks at hours i+1 .. i+24 */
const rows = [];
for (let i = 24 * 31; i < n - 24; i++) {
  const t = bh[i].t, c = cl[i]; let lo = Infinity, hi = 0; for (let j = i + 1; j <= i + 24; j++) { lo = Math.min(lo, bh[j].l); hi = Math.max(hi, bh[j].h) }
  /* env SIDE=up: the same study for the rises (a rise of 5 % counts as dd −5 %) */
  const dd = process.env.SIDE === "up" ? -(hi / c - 1) : lo / c - 1, f = {};
  f.ret24 = c / cl[i - 24] - 1; f.ret72 = c / cl[i - 72] - 1; f.ret7d = c / cl[i - 168] - 1;
  let lo7 = Infinity, hi7 = 0; for (let j = i - 168; j <= i; j++) { lo7 = Math.min(lo7, bh[j].l); hi7 = Math.max(hi7, bh[j].h) } f.offLow7 = c / lo7 - 1; f.offHigh7 = c / hi7 - 1;
  const past = rvs.slice(i - 720, i).filter(v => v !== null); f.volRatio = rvs[i] && past.length ? rvs[i] / med(past) : null;
  const de0 = dE.get(Math.floor(t / 864e5) - 1); f.vsEma20d = de0 ? c / de0 - 1 : null;
  const fb = fundAt(B.fund, t); f.fundBtc = fb; const fb3 = B.fund.filter(x => x[0] <= t && x[0] > t - 3 * 864e5).map(x => x[1]); f.fundBtc3d = mean(fb3);
  const m0 = bmet.get(t), m24 = bmet.get(t - 24 * H), m72 = bmet.get(t - 72 * H);
  f.oi24 = m0 && m24 && m24.oi ? m0.oi / m24.oi - 1 : null; f.oi72 = m0 && m72 && m72.oi ? m0.oi / m72.oi - 1 : null;
  f.oiVsPrice24 = f.oi24 !== null ? f.oi24 - f.ret24 : null;
  f.lsBtc = m0 ? m0.ls : null; f.topBtc = m0 ? m0.top : null;
  const tk = []; for (let j = 0; j < 24; j++) { const x = bmet.get(t - j * H); if (x && isFinite(x.taker)) tk.push(x.taker) } f.taker24 = mean(tk);
  const ups = [], ar = [], af = [], aoi = [], als = []; alts.forEach(a => { const x = a.m.get(t); if (x && x.up !== null) ups.push(x.up); if (x && x.r24 !== null) ar.push(x.r24);
    const fu = fundAt(a.fund, t); if (fu !== null) af.push(fu); const q = a.met.get(t), q24 = a.met.get(t - 24 * H); if (q && q24 && q24.oi) aoi.push(q.oi / q24.oi - 1); if (q && isFinite(q.ls)) als.push(q.ls); });
  f.breadthUp = ups.length > 20 ? mean(ups) : null; f.altRet24 = med(ar); f.altFund = med(af); f.altOi24 = med(aoi); f.altLs = med(als);
  rows.push({ t, dd, f });
}
const KEYS = Object.keys(rows[0].f);
/* the falls as episodes: a fall counts once per 24 hours */
function episodes(rs, thr) { const ep = []; let last = -Infinity; rs.forEach(r => { if (r.dd <= -thr && r.t - last > 24 * H) { ep.push(r.t); last = r.t } }); return ep; }
const PER = { A: [Date.parse("2024-09-01"), Date.parse("2025-10-01")], B: [Date.parse("2025-10-01"), Date.parse("2026-10-01")], C: [Date.parse("2026-10-01"), Date.parse("2026-12-01")] };
const out = { made: new Date().toISOString(), hours: rows.length, periods: {} };
Object.keys(PER).forEach(P => { const rs = rows.filter(r => r.t >= PER[P][0] && r.t < PER[P][1]); if (!rs.length) return;
  const o = { hours: rs.length, base5: +(rs.filter(r => r.dd <= -0.05).length / rs.length * 100).toFixed(2), base8: +(rs.filter(r => r.dd <= -0.08).length / rs.length * 100).toFixed(2),
    ep5: episodes(rs, 0.05).length, ep8: episodes(rs, 0.08).length, sig: {} };
  KEYS.forEach(k => { const v = rs.filter(r => r.f[k] !== null && isFinite(r.f[k])); if (v.length < rs.length * 0.5) { o.sig[k] = { cover: +(v.length / rs.length).toFixed(2) }; return; }
    const s = v.slice().sort((a, b) => a.f[k] - b.f[k]), dec = [];
    for (let d = 0; d < 10; d++) { const g = s.slice(Math.floor(d * s.length / 10), Math.floor((d + 1) * s.length / 10)), r5 = g.filter(r => r.dd <= -0.05).length / g.length * 100;
      dec.push({ lo: +g[0].f[k].toPrecision(3), r5: +r5.toFixed(2), r8: +(g.filter(r => r.dd <= -0.08).length / g.length * 100).toFixed(2) }); }
    const top = s.slice(Math.floor(s.length * 0.9)), bot = s.slice(0, Math.floor(s.length * 0.1)), ep = episodes(rs, 0.05);
    const caught = g => { const set = new Set(g.map(r => r.t)); return ep.filter(e => { for (let h = 0; h <= 24; h++) if (set.has(e - h * H)) return true; return false }).length; };
    o.sig[k] = { cover: +(v.length / rs.length).toFixed(2), dec: dec.map(d => d.r5), r8: dec.map(d => d.r8), cuts: dec.map(d => d.lo),
      liftHigh: +((top.filter(r => r.dd <= -0.05).length / top.length * 100) / o.base5).toFixed(2), liftLow: +((bot.filter(r => r.dd <= -0.05).length / bot.length * 100) / o.base5).toFixed(2),
      epHigh: caught(top), epLow: caught(bot) }; });
  /* the 15 biggest falls: what the signals said 24 hours and 1 hour before */
  const big = []; let last = -Infinity; rs.slice().sort((a, b) => a.dd - b.dd).forEach(r => { if (big.length < 15 && big.every(b => Math.abs(b.t - r.t) > 48 * H)) big.push(r) });
  o.big = big.map(r => { const b24 = rows.find(x => x.t === r.t - 23 * H) || r; return { at: new Date(r.t).toISOString().slice(0, 13), dd: +(r.dd * 100).toFixed(1),
    before: Object.fromEntries(KEYS.map(k => [k, b24.f[k] === null ? null : +(+b24.f[k]).toPrecision(3)])) }; });
  out.periods[P] = o; });
console.log(JSON.stringify(out));
