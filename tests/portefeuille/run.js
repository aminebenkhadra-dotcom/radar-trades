// Tests of Radar Portefeuille (mémo 6): the real page in Chromium, Binance answers and the phone bridge simulated (no network, no phone).
// Usage: NODE_PATH=<folder holding playwright> node tests/portefeuille/run.js
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const HTML = fs.readFileSync(path.join(__dirname, "../../portefeuille/src/main/assets/index.html"), "utf8");
const EXE = process.env.CHROMIUM || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
/* prices of the day (close to the file of 03/12/2026) */
const PX = { TAO: 180, AVAX: 13, SOL: 65.73, LINK: 12, RENDER: 1.6, SEI: 0.11, INJ: 6.3, ONDO: 0.29, ETHFI: 0.55, ARB: 0.21, CELO: 0.23, FET: 0.2, PORTAL: 0.021, ALT: 0.011 };
let pass = 0, fail = 0;
async function test(name, fn) {
  const out = [];
  try { await fn((c, m) => out.push([!!c, m])); } catch (e) { out.push([false, "exception: " + (e && e.stack || e)]); }
  const ok = out.every(x => x[0]); ok ? pass++ : fail++;
  console.log((ok ? "PASS " : "FAIL ") + name); out.forEach(x => console.log("     " + (x[0] ? "ok   " : "FAIL ") + x[1]));
}
const BRIDGE = `window.__N=[];window.Android={notify:function(t,x,g){window.__N.push({t:t,x:x,g:g})},watching:function(){return true},startWatch:function(){},stopWatch:function(){},lastCheck:function(){return""},done:function(){},
  saveFile:function(n,b,m){window.__F={n:n,b:b,m:m};setTimeout(function(){window.rpSaved&&window.rpSaved(true)},10)},openFile:function(){}};`;
async function open(browser, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, colorScheme: "dark", timezoneId: "Africa/Casablanca" });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e && e.stack || e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  await page.addInitScript(BRIDGE);
  const px = Object.assign({}, PX, o.px || {});
  await page.route("**/*", async route => {
    const u = new URL(route.request().url()), q = u.searchParams, p = u.pathname, json = b => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (u.hostname !== "radar.local") return route.fulfill({ status: 404, body: "" });
    if (p === "/" || p === "/index.html") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
    if (p === "/api/v3/ticker/price") return json(Object.keys(px).map(s => ({ symbol: s + "USDT", price: String(px[s]) })));
    if (p === "/api/v3/klines") { const s = (q.get("symbol") || "").replace(/USDT$/, ""), v = px[s] || 1, st = +q.get("startTime") || Date.now() - 120 * 864e5, iv = q.get("interval") === "1d" ? 864e5 : 6e4, n = Math.min(+q.get("limit") || 100, 120);
      const hi = (o.wick && o.wick[s]) || v; return json(Array.from({ length: n }, (_, i) => [st + i * iv, String(v), String(i === n - 2 ? hi : v), String(v * 0.999), String(v), "1", st + i * iv + iv - 1])); }
    if (p === "/fng") return json({ data: [{ value: "20" }] });
    if (p === "/fx") return json({ rates: { MAD: 9.95 } });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto("https://radar.local/");
  await page.waitForFunction(() => window.rp && document.getElementById("view").children.length, null, { timeout: 15000 });
  return { ctx, page, errors };
}
(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(EXE) ? EXE : undefined });

  await test("R1 · import du fichier Excel : 14 cryptos, 150 lignes, 37 553,57 $ investis, 52 841 $ de ventes prévues, historique du 02/12 et du 03/12", async ok => {
    const { ctx, page, errors } = await open(browser);
    const r = await page.evaluate(() => { const d = rp.data(), t = rp.totals(); return { n: d.lines.length, s: new Set(d.lines.map(l => l.sym)).size, cap: t.cap, pl: t.planned, h: d.hist.map(h => h.d + ":" + h.tot), l3: d.lines.find(l => l.line === 3), goal: t.goal }; });
    ok(r.n === 150 && r.s === 14, "150 lignes, 14 cryptos");
    ok(Math.abs(r.cap - 37553.57) < 0.01, "capital investi " + r.cap.toFixed(2) + " $");
    ok(Math.round(r.pl) === 52841, "ventes prévues " + r.pl.toFixed(2) + " $");
    ok(r.h[0] === "2026-12-02:11128.15" && r.h[1] === "2026-12-03:10628.43", "historique de départ " + r.h.slice(0, 2).join(", "));
    ok(r.l3.sym === "TAO" && r.l3.buy === 400 && r.l3.qty === 1 && r.l3.sell === 456 && r.l3.tier === 3, "ligne 3 : 1 TAO acheté 400 $, P3 à 456 $");
    ok(Math.abs(r.goal - (37553.57 + 9700)) < 0.01, "objectif de break-even 47 253,57 $ (capital + 9 700 $)");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("R2 · accueil : valeur, gain ou perte, jauge du break-even, graphique, tuiles ; « Mettre à jour les prix » ajoute la ligne du jour", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    await page.click("#upd");
    await page.waitForFunction(() => /Prix mis à jour/.test(document.getElementById("toast").textContent), null, { timeout: 10000 });
    const r = await page.evaluate(() => { const d = rp.data(), t = rp.totals(), td = new Date(); const day = td.getFullYear() + "-" + String(td.getMonth() + 1).padStart(2, "0") + "-" + String(td.getDate()).padStart(2, "0");
      return { day, last: d.hist[d.hist.length - 1], n: d.hist.length, val: t.val, txt: document.getElementById("view").textContent, tiles: document.querySelectorAll(".tile").length, svg: document.querySelectorAll("svg.ch").length }; });
    ok(r.last.d === r.day && r.n === 3 && Math.abs(r.last.tot - r.val) < 0.01, "nouvelle ligne datée du jour (" + r.last.d + ", " + r.last.tot + " $)");
    ok(/Valeur du portefeuille/.test(r.txt) && /Break-even : NON/.test(r.txt) && /% de l'objectif/.test(r.txt) && r.svg === 1 && r.tiles === 7, "valeur, break-even, graphique et 7 tuiles");
    await page.click("#upd"); await page.waitForTimeout(800);
    const n2 = await page.evaluate(() => rp.data().hist.length);
    ok(n2 === 3, "une 2e mise à jour le même jour remplace la ligne (" + n2 + " lignes)");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("R3 · achat test de 4 SOL à 65,73 $ : prix de revient 240,34 → ~206 $, ligne en P1 à 225 $, objectif +262,92 $", async ok => {
    const { ctx, page, errors } = await open(browser);
    const before = await page.evaluate(() => ({ avg: rp.coin("SOL").avg, goal: rp.totals().goal }));
    await page.evaluate(() => rp.go("buy", "SOL"));
    await page.fill("#b-px", "65,73"); await page.fill("#b-q", "4");
    const pv = await page.textContent("#b-prev");
    await page.click("#fbuy button[type=submit]");
    const r = await page.evaluate(() => { const d = rp.data(), n = d.lines[d.lines.length - 1]; return { avg: rp.coin("SOL").avg, goal: rp.totals().goal, n, tx: d.tx[d.tx.length - 1], title: document.getElementById("title").textContent }; });
    ok(Math.abs(before.avg - 240.34) < 0.01 && Math.abs(r.avg - 206.39) < 0.01, "prix de revient SOL " + before.avg.toFixed(2) + " → " + r.avg.toFixed(2) + " $");
    ok(r.n.sym === "SOL" && r.n.tier === 1 && r.n.sell === 225 && r.n.qty === 4 && r.n.buy === 65.73, "nouvelle ligne : 4 SOL à 65,73 $, P1 à 225 $");
    ok(Math.abs(r.goal - before.goal - 262.92) < 0.001, "objectif +" + (r.goal - before.goal).toFixed(2) + " $");
    ok(/240,34 \$ → 206,39 \$/.test(pv) && /\+262,92 \$/.test(pv), "aperçu avant validation : « " + pv + " »");
    ok(r.title === "SOL" && r.tx.type === "buy", "fiche SOL ouverte après l'achat");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("R4 · vente test de la ligne 3 (1 TAO acheté 400 $) à 456 $ : +56 $ réalisés, encaissé +456 $, ligne Vendue ; vente partielle", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.evaluate(() => rp.go("sell", "TAO"));
    await page.fill("#s-px", "456");
    await page.evaluate(() => { document.querySelectorAll("[data-sl]").forEach(c => { if (c.checked) c.click(); }); });
    await page.check('[data-sl="L3"]');
    const pv = await page.textContent("#s-prev");
    await page.click("#fsell button[type=submit]");
    const r = await page.evaluate(() => { const d = rp.data(), l = d.lines.find(x => x.id === "L3"); return { st: l.st, cash: d.cashed, tx: d.tx[d.tx.length - 1] }; });
    ok(r.st === "sold" && r.cash === 456 && Math.abs(r.tx.pnl - 56) < 1e-9, "ligne 3 vendue, +56 $ réalisés, 456 $ encaissés");
    ok(/Gain ou perte réalisé\+56,00 \$/.test(pv), "aperçu : « " + pv + " »");
    /* partial: 0,5 of line 4 (0,6417 TAO) */
    await page.evaluate(() => rp.go("sell", "TAO"));
    await page.fill("#s-px", "456");
    await page.evaluate(() => { document.querySelectorAll("[data-sl]").forEach(c => { if (c.checked) c.click(); }); });
    await page.check('[data-sl="L4"]'); await page.fill("#s-q", "0,5"); await page.click("#fsell button[type=submit]");
    const p = await page.evaluate(() => { const d = rp.data(), a = d.lines.filter(x => x.id === "L4" || x.split === "L4"); return a.map(x => x.st + ":" + +x.qty.toFixed(4)).join(","); });
    ok(p === "sold:0.5,armed:0.1417", "vente partielle : 0,5 vendu, 0,1417 garde son prix de vente (" + p + ")");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("R5 · plan de sortie : 150 alertes, TAO à 456 $ = une seule notification groupée, SL posé puis touché, « Vendu » ouvre la vente remplie", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.evaluate(() => rp.go("plan"));
    const g = await page.evaluate(() => ({ n: document.querySelectorAll(".grp").length, armed: rp.data().lines.filter(l => l.st === "armed").length }));
    ok(g.armed === 150 && g.n > 30, "150 alertes en attente, " + g.n + " groupes par prix de vente");
    const a = await page.evaluate(() => { window.__N = []; rpSim("TAO", 437); window.__N = []; rpSim("TAO", 456); return window.__N.map(n => n.t + " : " + n.x); });
    ok(a.length === 1 && a[0] === "TAO a atteint 456 $ : Pose un SL sur les lignes 3, 4, 5, 6, 7 et 10 (5 TAO) et laisse courir.", "notification : « " + a[0] + " »");
    await page.evaluate(() => { rp.go("plan"); const d = [...document.querySelectorAll(".grp")].find(x => x.dataset.k === "TAO@456"); d.open = true; });
    await page.fill('[data-slv="TAO@456"]', "440"); await page.click('[data-slok="TAO@456"]');
    const s = await page.evaluate(() => rp.data().lines.filter(l => l.sym === "TAO" && l.sell === 456).map(l => l.st).join());
    ok(/^(protected,)+protected$/.test(s), "SL posé sur les 6 lignes à 456 $");
    const sl = await page.evaluate(() => { window.__N = []; rpSim("TAO", 439); return window.__N.map(n => n.t + " : " + n.x); });
    ok(sl.length === 1 && sl[0] === "SL TAO lignes 3, 4, 5, 6, 7 et 10 touché : Vérifie que la vente est passée (SL à 440 $).", "SL touché : « " + sl[0] + " »");
    await page.evaluate(() => { rp.go("plan"); const d = [...document.querySelectorAll(".grp")].find(x => x.dataset.k === "TAO@456"); d.open = true; });
    await page.click('[data-sold="TAO@456"]');
    const f = await page.evaluate(() => ({ title: document.getElementById("title").textContent, px: document.getElementById("s-px").value, q: document.getElementById("s-q").value, n: document.querySelectorAll("[data-sl]:checked").length }));
    ok(f.title === "Ajouter une vente" && f.px === "440" && f.q === "5" && f.n === 6, "vente remplie : 6 lignes, 5 TAO, au SL 440 $");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("R6 · export Excel : s'ouvre, mêmes totaux que l'appli ; sauvegarde et restauration", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    const r = await page.evaluate(() => { const b = rp.xlsx(); return { b: Array.from(b), t: rp.totals() }; });
    const f = path.join(os.tmpdir(), "rp-test.xlsx"); fs.writeFileSync(f, Buffer.from(r.b));
    const py = cp.execFileSync("python3", ["-c", "import openpyxl,sys,json\nwb=openpyxl.load_workbook(sys.argv[1])\nc=wb['Composition'];s=wb['Suivi du portefeuille']\nrows=[r for r in c.iter_rows(values_only=True)]\ntot=[r for r in rows if r and r[2]=='Total'][0]\nprint(json.dumps({'names':wb.sheetnames,'n':sum(1 for r in rows[1:] if r and isinstance(r[0],int)),'inv':tot[7],'cur':tot[8],'suivi':s.max_row}))", f]).toString();
    const x = JSON.parse(py);
    ok(x.names.join() === "Composition,Suivi du portefeuille" && x.n === 150, "fichier ouvert : 2 feuilles, 150 lignes d'achat");
    ok(Math.abs(x.inv - r.t.cap) < 0.02 && Math.abs(x.cur - r.t.val) < 0.02, "totaux identiques : investi " + x.inv + " / " + r.t.cap.toFixed(2) + ", valeur " + x.cur + " / " + r.t.val.toFixed(2));
    await page.evaluate(() => rp.go("set")); await page.click("#g-xlsx");
    const sv = await page.evaluate(() => window.__F && { n: window.__F.n, m: window.__F.m, len: window.__F.b.length });
    ok(sv && /^Portefeuille-\d{4}-\d{2}-\d{2}\.xlsx$/.test(sv.n) && sv.len > 1000, "bouton Exporter : fichier " + (sv && sv.n) + " envoyé au téléphone");
    await page.click("#g-bak");
    const bak = await page.evaluate(() => atob(window.__F.b));
    await page.evaluate(() => { const d = rp.data(); localStorage.setItem("rp-data", JSON.stringify(Object.assign(d, { lines: d.lines.slice(0, 3) }))); });
    await page.evaluate(t => window.rpRestore(t), bak);
    const n = await page.evaluate(() => rp.data().lines.length);
    ok(n === 150, "restauration : " + n + " lignes de retour");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("R7 · écrans : portefeuille (couleurs, tri), fiche crypto, historique, apports en MAD, réglages, retour", async ok => {
    const { ctx, page, errors } = await open(browser, { px: { TAO: 380 } });
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    await page.evaluate(() => rp.go("pf"));
    const p = await page.evaluate(() => ({ n: document.querySelectorAll(".coin").length, tao: document.querySelector('.coin[data-coin="TAO"]').className, first: document.querySelector(".coin").dataset.coin }));
    ok(p.n === 14 && /pos/.test(p.tao), "14 cartes ; TAO en vert (palier P1 373 $ atteint à 380 $)");
    await page.click('[data-sort="next"]');
    const f2 = await page.evaluate(() => document.querySelector(".coin").dataset.coin);
    ok(f2 === "TAO", "tri par prochain palier : TAO en premier");
    await page.click('.coin[data-coin="SOL"]');
    await page.waitForFunction(() => document.querySelectorAll("svg.ch").length === 1, null, { timeout: 8000 });
    const c = await page.evaluate(() => ({ t: document.getElementById("title").textContent, rows: document.querySelectorAll("tbody tr").length }));
    ok(c.t === "SOL" && c.rows === 9, "fiche SOL : 9 lignes et le graphique du prix");
    await page.evaluate(() => rp.go("apport"));
    await page.click("#a-fx"); await page.waitForTimeout(300);
    await page.fill("#a-mad", "10000"); await page.click("#fap button[type=submit]");
    const a = await page.evaluate(() => ({ txt: document.getElementById("view").textContent, tx: rp.data().tx.slice(-1)[0] }));
    ok(Math.abs(a.tx.usd - 10000 / 9.95) < 0.01 && /Reste 50\s000 MAD/.test(a.txt), "apport de 10 000 MAD au taux 9,95 = " + a.tx.usd.toFixed(2) + " $ ; reste 50 000 MAD");
    await page.evaluate(() => rp.go("hist"));
    const h = await page.evaluate(() => ({ items: document.querySelectorAll(".tx-it").length, rows: document.querySelectorAll("tbody tr").length }));
    ok(h.items === 1 && h.rows >= 3, "historique : l'apport et le tableau des mises à jour (" + h.rows + " lignes)");
    await page.evaluate(() => rp.go("set"));
    await page.fill("#g-fut", "9700"); await page.click("#fset button[type=submit]");
    const back = await page.evaluate(() => { const r = []; while (window.goBack()) r.push(document.getElementById("title").textContent); return r; });
    ok(back.length >= 1, "retour jusqu'à l'accueil (" + back.join(" › ") + ")");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("R8 · arrière-plan : contrôle des alertes sur les bougies (mèche), valeur du jour notée une fois, données gardées au redémarrage", async ok => {
    const { ctx, page, errors } = await open(browser, { wick: { RENDER: 7.5 } });
    await page.evaluate(() => { const d = rp.data(); d.last = { RENDER: Date.now() - 3600e3 }; localStorage.setItem("rp-data", JSON.stringify(d)); window.__N = []; });
    const ev = await page.evaluate(() => rp.check({}).then(e => ({ n: e.length, notes: window.__N.map(n => n.t + " : " + n.x) })));
    ok(ev.n === 4 && ev.notes.length === 1 && /^RENDER a atteint 7,09 \$ : Pose un SL sur les lignes 55, 56, 57 et 58/.test(ev.notes[0]), "mèche RENDER à 7,5 $ : P1 7,09 $ touché (« " + ev.notes[0] + " »)");
    await page.reload(); await page.waitForFunction(() => window.rp, null, { timeout: 10000 });
    const kept = await page.evaluate(() => rp.data().lines.filter(l => l.st === "hit").length);
    ok(kept === 4, "après redémarrage, les 4 lignes atteintes sont toujours là");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await browser.close();
  console.log("\n" + pass + "/" + (pass + fail) + " tests Radar Portefeuille réussis");
  process.exit(fail ? 1 : 0);
})();
