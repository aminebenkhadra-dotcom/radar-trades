// « Réglage Ultime » study of 3/12/2026 (« un seul réglage qui m'aide pendant les baisses et les hausses »): the trades of several réglages
// replayed on the same markets, put together as one réglage would play them: one open trade per crypto at a time (the first signal wins,
// the others on that crypto are skipped until it is closed), optionally at most K trades open at once. A combination counts only if it
// beats Radar alone in both years (A 2024-25, B 2025-26).
// Usage: node ult42.js <root with <period>-<src>/v42-*.json> > out.json
const fs = require("fs"), path = require("path"), root = process.argv[2];
const load = d => { const p = path.join(root, d); if (!fs.existsSync(p)) return null; let a = [];
  fs.readdirSync(p).filter(f => /^v42-\d+\.json$/.test(f)).forEach(f => a.push(...JSON.parse(fs.readFileSync(path.join(p, f), "utf8")).trades)); return a; };
function play(lists, K) { let all = []; lists.forEach(([src, a]) => a.forEach(t => all.push(Object.assign({ src }, t))));
  all.sort((a, b) => a.t - b.t); const open = [], out = [];
  all.forEach(t => { for (let i = open.length - 1; i >= 0; i--) if (open[i].x <= t.t) open.splice(i, 1);
    if (open.some(o => o.sym === t.sym)) return; if (K && open.length >= K) return; open.push(t); out.push(t); });
  return out; }
function st(a, days) { let w = 0, s = 0, run = 0, worst = 0, pk = 0, dd = 0, mx = 0; const ev = [];
  a.forEach(t => { if (t.r > 0) { w++; run = 0 } else { run++; worst = Math.max(worst, run) } s += t.r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s); ev.push([t.t, 1], [t.x, -1]); });
  ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]); let c = 0; ev.forEach(e => { c += e[1]; mx = Math.max(mx, c) });
  const wk = {}; a.forEach(t => { const k = Math.floor(t.t / 6048e5); wk[k] = (wk[k] || 0) + 1 });
  const nW = Math.max(1, Math.round(days / 7)), empty = Math.max(0, nW - Object.keys(wk).length);
  const by = {}; a.forEach(t => { by[t.src] = by[t.src] || { n: 0, tot: 0 }; by[t.src].n++; by[t.src].tot += t.r });
  Object.values(by).forEach(v => v.tot = +v.tot.toFixed(1));
  return { n: a.length, perWeek: +(a.length / (days / 7)).toFixed(1), emptyWeeks: empty, win: a.length ? +(w / a.length * 100).toFixed(1) : 0, tot: +s.toFixed(1), dd: +dd.toFixed(1), streak: worst, maxOpen: mx,
    L: +a.filter(t => t.dir > 0).reduce((x, t) => x + t.r, 0).toFixed(1), S: +a.filter(t => t.dir < 0).reduce((x, t) => x + t.r, 0).toFixed(1), by }; }
const SP = process.env.SP ? JSON.parse(process.env.SP) : { A: ["2024-09-01", "2025-10-01"], B: ["2025-10-01", "2026-10-01"], C: ["2026-10-01", "2026-12-01"] };
const COMBOS = process.env.COMBOS ? JSON.parse(process.env.COMBOS) : [["radar"], ["radar0"], ["emaS"], ["emaL"], ["sr"], ["radar", "emaS"], ["radar", "emaL"], ["radar", "sr"], ["radar", "emaL", "sr"], ["radar0", "emaL"], ["radar", "emaL", "K8"], ["radar", "emaS", "sr"], ["radar", "K8"], ["radar0", "K8"], ["radar0", "emaL", "K8"], ["radar", "K12"], ["radar0", "emaL", "K12"], ["radar", "emaL", "K12"], ["radar0", "emaL", "K20"], ["radar", "K20"]];
const res = {};
Object.keys(SP).forEach(P => { const days = (Date.parse(SP[P][1]) - Date.parse(SP[P][0])) / 864e5; res[P] = {};
  COMBOS.forEach(c => { const K = c.filter(x => /^K\d+$/.test(x)).map(x => +x.slice(1))[0] || 0, srcs = c.filter(x => !/^K/.test(x)), lists = srcs.map(s => [s, load(P + "-" + s)]);
    if (lists.some(l => !l[1])) return; const tr = play(lists, K), r = st(tr, days);
    if (P === "D") { const d3 = tr.filter(t => t.t >= Date.parse("2026-12-02T00:00:00Z")); r.dec2_3 = { n: d3.length, tot: +d3.reduce((x, t) => x + t.r, 0).toFixed(1), list: d3.map(t => new Date(t.t).toISOString().slice(5, 16) + " " + t.sym + " " + (t.dir > 0 ? "L" : "S") + " " + t.src + " " + t.r.toFixed(2)) }; }
    res[P][c.join("+")] = r; }); });
console.log(JSON.stringify(res, null, 1));
