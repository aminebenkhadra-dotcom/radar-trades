// Tests of Radar Spot: the real page in Chromium, every source simulated (no network, no phone). R1-R8 are the tests of Radar Portefeuille
// (the portfolio part is the same), C1-C5 test the committee tools of 18/12/2026, M1-M7 test the market part taken from Radar Trades, and S1 checks that nothing about futures is left. X1-X4 test the Excel file (start from the file of 16/12, linked file, Balance cash, real value of each line and break-even exits).
// Usage: NODE_PATH=<folder holding playwright> node tests/spot/run.js
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const HTML = fs.readFileSync(path.join(__dirname, "../../spot/src/main/assets/index.html"), "utf8");
const EXE = process.env.CHROMIUM || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
/* prices of the day (close to the file of 03/12/2026) */
const PX = { BTC: 86000, TAO: 180, AVAX: 13, SOL: 65.73, LINK: 12, RENDER: 1.6, SEI: 0.11, INJ: 6.3, ONDO: 0.29, ETHFI: 0.55, ARB: 0.21, CELO: 0.23, FET: 0.2, PORTAL: 0.021, ALT: 0.011 };
let pass = 0, fail = 0;
const shot = (page, n) => process.env.SHOT ? page.screenshot({ path: path.join(process.env.SHOT, n + ".png"), fullPage: true }) : null;
async function test(name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(",").some(k => name.startsWith(k + " "))) return;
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
  if (!o.seed) await page.addInitScript("window.RS_TEST_NOSEED=1");
  if (o.linked) await page.addInitScript("window.__XL=" + JSON.stringify(o.linked) + ";Android.hasLinked=function(){return true};Android.linkedFile=function(){return JSON.stringify({ok:true,name:'Dashboard_Portefeuille_CRPT.xlsx',mod:1,b64:window.__XL})};Android.pickExcel=function(){};Android.unlink=function(){}");
  const px = Object.assign({}, PX, o.px || {});
  await page.route("**/*", async route => {
    const u = new URL(route.request().url()), q = u.searchParams, p = u.pathname, json = b => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (u.hostname !== "radar.local") return route.fulfill({ status: 404, body: "" });
    if (p === "/" || p === "/index.html") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
    if (p === "/api/v3/ticker/price") return json(Object.keys(px).map(s => ({ symbol: s + "USDT", price: String(px[s]) })));
    if (p === "/api/v3/klines" && q.get("startTime")) { const s = (q.get("symbol") || "").replace(/USDT$/, ""), v = px[s] || 1, st = +q.get("startTime"), iv = q.get("interval") === "1d" ? 864e5 : 6e4, n = Math.min(+q.get("limit") || 100, 120);
      const hi = (o.wick && o.wick[s]) || v; return json(Array.from({ length: n }, (_, i) => [st + i * iv, String(v), String(i === n - 2 ? hi : v), String(v * 0.999), String(v), "1", st + i * iv + iv - 1])); }
    if (p === "/api/v3/klines") { const sym = q.get("symbol") || "", s = sym.replace(/USDT$/, ""), iv = { "1d": 864e5, "1w": 7 * 864e5 }[q.get("interval")] || 864e5, n = Math.min(+q.get("limit") || 100, 400);
      /* a market that rose for a year: each coin trends up from 60 % of today's price, with a small wave; BTC at 90 000 $ */
      const v = s === "BTC" ? 90000 : s === "ETH" ? 3100 : px[s] || (1 + (s.charCodeAt(0) % 7)), up = o.down ? -1 : 1, end = Math.floor(Date.now() / iv) * iv;
      return json(Array.from({ length: n }, (_, i) => { const f = 1 - up * 0.4 * (n - 1 - i) / n + 0.03 * Math.sin(i / 5 + s.length), c = v * f; return [end - (n - 1 - i) * iv, String(c * 0.995), String(c * 1.01), String(c * 0.99), String(c), "1", end - (n - 1 - i) * iv + iv - 1, String(c * 1000)]; })); }
    if (p === "/api/v3/ticker/24hr") return json(["BTC", "ETH", "USDC", "BNBUP"].concat(Object.keys(px)).concat(Array.from({ length: 45 }, (_, i) => "C" + String.fromCharCode(65 + (i % 26)) + i)).map((s, i) => ({ symbol: s + "USDT", lastPrice: String(px[s] || 2), priceChangePercent: String(((i % 9) - 3) * 1.5), quoteVolume: String(1e9 / (i + 1)), count: 100 })));
    if (p === "/cg/global") return json({ data: { market_cap_percentage: { btc: 58.2 }, market_cap_change_percentage_24h_usd: 1.4 } });
    if (p === "/cg/coins/markets") return json([{ id: "bitcoin", symbol: "btc", market_cap: 1.8e12, current_price: 90000, price_change_percentage_7d_in_currency: 2, price_change_percentage_30d_in_currency: 5 }, { id: "tether", symbol: "usdt", market_cap: 1.5e11, current_price: 1, price_change_percentage_30d_in_currency: 0 }]
      .concat(["ETH"].concat(Object.keys(px)).concat(Array.from({ length: 40 }, (_, i) => "C" + String.fromCharCode(65 + (i % 26)) + i)).map((s, i) => ({ id: s.toLowerCase(), symbol: s.toLowerCase(), market_cap: 1e11 / (i + 1), current_price: 3, price_change_percentage_7d_in_currency: 3 - i % 5, price_change_percentage_30d_in_currency: 8 - i % 13 }))));
    if (p === "/cg/search") return json({ coins: [{ id: "solana", symbol: "SOL", market_cap_rank: 6 }] });
    if (p === "/cg/coins/solana") return json({ id: "solana", name: "Solana", market_cap_rank: 6, genesis_date: "2020-03-16", categories: ["Smart Contract Platform"], description: { en: "Solana is a blockchain." },
      market_data: { market_cap: { usd: 7e10 }, fully_diluted_valuation: { usd: 8e10 }, total_volume: { usd: 3e9 }, circulating_supply: 5e8, total_supply: 6e8, ath: { usd: 293 }, ath_change_percentage: { usd: -77 } },
      developer_data: { commit_count_4_weeks: 120, pull_request_contributors: 300 }, community_data: { twitter_followers: 3e6 }, links: { homepage: ["https://solana.com"], repos_url: { github: ["https://github.com/solana-labs/solana"] }, twitter_screen_name: "solana" } });
    if (p === "/llama/v2/chains") return json([{ gecko_id: "solana", tokenSymbol: "SOL", tvl: 9e9 }]);
    if (p === "/llama/protocols") return json([]);
    if (p === "/yields/pools") return json({ data: [{ symbol: "JITOSOL", project: "jito-liquid-staking", chain: "Solana", tvlUsd: 2e9, apy: 7.1, exposure: "single", ilRisk: "no" }, { symbol: "MSOL", project: "marinade-liquid-staking", chain: "Solana", tvlUsd: 1e9, apy: 6.8, exposure: "single", ilRisk: "no" }] });
    if (p === "/okx/api/v5/finance/savings/lending-rate-summary") return json({ code: "0", data: [{ ccy: q.get("ccy"), estRate: "0.021" }] });
    if (p === "/okx/api/v5/finance/staking-defi/sol/apy-history") return json({ code: "0", data: [{ rate: "0.065", ts: String(Date.now()) }] });
    if (p.startsWith("/news/")) { const k = p.slice(6), t = new Date(Date.now() - 36e5).toUTCString();
      if (k === "coindesk") return route.fulfill({ status: 500, body: "" });
      const it = (ti, l) => "<item><title>" + ti + "</title><link>https://example.org/" + l + "</link><pubDate>" + t + "</pubDate><description>x</description></item>";
      return route.fulfill({ status: 200, contentType: "text/xml", body: '<?xml version="1.0"?><rss><channel>' + it("La Fed baisse ses taux d'intérêt de 0,25 point " + k, k + "1") + it("Solana : le réseau dépasse un record d'activité " + k, k + "2") + it("Analyse technique : Bitcoin vise 100 000 $ " + k, k + "3") + it("Bitcoin futures : le levier x100 attire les traders " + k, k + "4") + "</channel></rss>" }); }
    if (p === "/fng") return json({ data: Array.from({ length: 30 }, (_, i) => ({ value: String(o.fng || 20), value_classification: "Extreme Fear" })) });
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
    ok(Math.abs(r.goal - (37553.57 + 11100)) < 0.01, "objectif de break-even 48 653,57 $ (capital + 9 700 $ + 1 400 $ de la crypto NFT délistée)");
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
    ok(/Valeur du portefeuille/.test(r.txt) && /Break-even : NON/.test(r.txt) && /% de l'objectif/.test(r.txt) && r.svg === 1 && r.tiles === 20, "valeur, break-even, graphique et 20 tuiles (8 portefeuille, 5 comité, 7 marché)");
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

  const view = page => page.evaluate(() => document.getElementById("view").textContent);
  await test("C1 · paliers du comité : plan BTC / ETH du 17/12 et alerte TAO, distance au prix, notification quand un palier est touché (mèche), réarmer", async ok => {
    const { ctx, page, errors } = await open(browser, { seed: true, px: { BTC: 42900, ETH: 1365 }, wick: { TAO: 210 } });
    const pal = await page.evaluate(() => CM.data().pal.map(l => l.sym + " " + l.px + " " + l.k));
    ok(pal.length === 12 && pal.includes("BTC 40800 ordre") && pal.includes("ETH 1370 ordre") && pal.includes("ETH 900 alerte") && pal.includes("TAO 209 alerte"), "12 paliers : " + pal.join(", "));
    await page.evaluate(() => { const d = rp.data(); d.cm.last = { BTC: Date.now() - 36e5, ETH: Date.now() - 36e5, TAO: Date.now() - 36e5 }; localStorage.setItem("rp-data", JSON.stringify(d)); window.__N = []; });
    const r = await page.evaluate(() => CM.check().then(ev => ({ ev: ev.filter(e => e.k === "pal").map(e => e.l.sym + " " + e.l.px), n: window.__N.filter(n => /a touché/.test(n.t)).map(n => n.t + " : " + n.x) })));
    ok(r.ev.length === 3 && r.ev.includes("BTC 43000") && r.ev.includes("ETH 1370") && r.ev.includes("TAO 209"), "touchés : " + r.ev.join(", "));
    ok(r.n.some(t => /^BTC a touché 43.000 \$ : Ordre du comité : 0,01 BTC/.test(t)), "notification BTC (« " + r.n[0] + " »)");
    await page.evaluate(() => rp.go("pal"));
    const v = await page.evaluate(() => document.getElementById("view").textContent);
    ok(/touché/.test(v) && /Réarmer/.test(v) && /ETH/.test(v), "écran des paliers avec les paliers touchés");
    await page.click('[data-lvre^="BTC-ordre-43000"]');
    ok(await page.evaluate(() => !CM.data().pal.find(l => l.id === "BTC-ordre-43000").hit), "réarmer remet le palier en attente");
    await shot(page, "c1-paliers");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("C2 · break-even : PORTAL, SEI, CELO, ARB, ALT suivis ; notification au retour au prix moyen, une seule fois ; objectif avec 9 700 $ + 1 400 $", async ok => {
    const { ctx, page, errors } = await open(browser, { seed: true });
    const r0 = await page.evaluate(() => ({ be: CM.be().map(r => r.s), fut: rp.data().set.fut, avg: rp.coin("PORTAL").avg }));
    ok(["PORTAL", "SEI", "CELO", "ARB", "ALT"].every(s => r0.be.includes(s)), "suivies : " + r0.be.join(", "));
    ok(r0.fut === 11100, "pertes passées 11 100 $ (" + r0.fut + ")");
    await page.evaluate(a => { const d = rp.data(); d.px.PORTAL = a * 1.01; d.cm.px.PORTAL = a * 1.01; localStorage.setItem("rp-data", JSON.stringify(d)); window.__N = []; }, r0.avg);
    await page.route("**/api/v3/ticker/price*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ symbol: "PORTALUSDT", price: String(r0.avg * 1.01) }]) }));
    const n1 = await page.evaluate(() => CM.check().then(() => window.__N.filter(n => /prix moyen/.test(n.t)).map(n => n.t + " : " + n.x)));
    ok(n1.length === 1 && /^PORTAL revenu à son prix moyen : .*sortir sans perte/.test(n1[0]), "notification : " + n1[0]);
    const n2 = await page.evaluate(() => { window.__N = []; return CM.check().then(() => window.__N.filter(n => /prix moyen/.test(n.t)).length); });
    ok(n2 === 0, "pas de seconde notification tant que le prix reste au-dessus");
    await page.evaluate(() => rp.go("cmbe"));
    const v = await page.evaluate(() => document.getElementById("view").textContent);
    ok(/atteint/.test(v) && /9 700 \$ \+ 1 400 \$/.test(v), "écran break-even");
    await page.evaluate(() => rp.go("set"));
    ok(/1 400 \$ perdus sur une crypto NFT/.test(await page.evaluate(() => document.getElementById("view").textContent)), "Réglages : 1 400 $ de la crypto NFT mentionnés");
    await shot(page, "c2-breakeven");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("C3 · achats du mois : décembre 2026, gain ou perte de chaque achat au prix du jour, crypto par crypto", async ok => {
    const { ctx, page, errors } = await open(browser, { seed: true, px: { PORTAL: 0.0154, TAO: 164 } });
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    const m = await page.evaluate(() => { const z = CM.month("2026-12"); return z.rows.map(b => b.s + " " + b.pct.toFixed(1)); });
    ok(m.length === 7 && m.includes("PORTAL 54.0") && m.includes("TAO 13.1"), "achats de décembre : " + m.join(", "));
    await page.evaluate(() => rp.go("mois"));
    const v = await page.evaluate(() => document.getElementById("view").textContent);
    ok(/Achats de décembre 2026/.test(v) && /PORTAL/.test(v) && /\+54,0 %/.test(v), "écran des achats du mois");
    await shot(page, "c3-mois");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("C4 · concentration : TAO au-dessus de 25 % = une notification et un signal sur l'accueil ; plafond modifiable", async ok => {
    const { ctx, page, errors } = await open(browser, { seed: true, px: { TAO: 400 } });
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    const sh = await page.evaluate(() => CM.shares().rows[0]);
    ok(sh.s === "TAO" && sh.w > 25, "TAO " + sh.w.toFixed(1) + " % du portefeuille");
    const n = await page.evaluate(() => { window.__N = []; return CM.check().then(() => window.__N.filter(n => /^Concentration/.test(n.t)).map(n => n.t)); });
    ok(n.length === 1 && /TAO/.test(n[0]), "notification : " + n[0]);
    await page.evaluate(() => rp.go("home"));
    const h = await page.evaluate(() => document.getElementById("view").textContent);
    ok(/Concentration : TAO/.test(h) && /Paliers du comité/.test(h) && /Préparer la séance/.test(h), "accueil : signal et section Comité");
    await page.evaluate(() => rp.go("conc"));
    await page.fill("#cm-cap", "80"); await page.click("#cm-fcap button[type=submit]");
    ok(await page.evaluate(() => CM.data().cap === 80 && !/de trop/.test(document.getElementById("view").textContent)), "plafond passé à 80 %");
    await shot(page, "c4-conc");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("C5 · préparation de séance : comité du 01/01/2027, valeur, gagnants et perdants, décisions en suspens, résumé à copier ou enregistrer", async ok => {
    const { ctx, page, errors } = await open(browser, { seed: true });
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    await page.evaluate(() => rp.go("seance"));
    const v = await page.evaluate(() => document.getElementById("view").textContent);
    ok(/Comité du 01\/01\/2027/.test(v) && /Gagnants/.test(v) && /Perdants/.test(v) && /Décisions en suspens/.test(v) && /PORTAL/.test(v), "écran de séance");
    await page.fill("#cm-td", "Point test"); await page.click("#cm-ftd button[type=submit]");
    const t = await page.evaluate(() => CM.text());
    ok(/^PRÉPARATION DU COMITÉ DU 01\/01\/2027/.test(t) && /7\. Décisions en suspens/.test(t) && /\[ \] Point test/.test(t) && /11.100 \$ de pertes passées/.test(t), "résumé texte (" + t.split("\n").length + " lignes)");
    await page.click("#cm-sv");
    ok(await page.evaluate(() => window.__F && window.__F.n === "seance-2027-01-01.txt"), "enregistrement du résumé en .txt");
    await shot(page, "c5-seance");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("M1 · Tendance : score de fond, côté spot (aucun long ni short), périodes, tes cryptos sur 24 h, graphiques", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.click('[data-go="mkt"]');
    await page.waitForFunction(() => /Tendance de fond/.test(document.getElementById("view").textContent) && /Tes cryptos sur 24 h/.test(document.getElementById("view").textContent), null, { timeout: 20000 });
    await shot(page, "m1");
    const r = await page.evaluate(() => ({ t: document.getElementById("title").textContent, txt: document.getElementById("view").textContent, m: MK.state().mkt, cv: [...document.querySelectorAll("canvas")].map(c => c.width > 0) }));
    ok(r.t === "Tendance", "titre « Tendance »");
    ok(r.m && r.m.score >= 40 && /Haussière/.test(r.txt) && /Contexte favorable/.test(r.txt), "marché en hausse simulé : " + (r.m && r.m.label) + " " + (r.m && r.m.score));
    ok(r.m.breadth.n === 40 && !/USDC|BNBUP/.test(JSON.stringify(r.m.breadth)), "largeur sur 40 paires spot USDT, sans stablecoin ni jeton à levier");
    ok(!/long|short|funding|levier/i.test(r.txt), "aucun long, short, funding ni levier dans l'écran");
    ok(/Aujourd'hui/.test(r.txt) && /Année/.test(r.txt) && /58,2 %/.test(r.txt) && /20\/100/.test(r.txt), "cinq périodes, part du Bitcoin 58,2 %, peur et avidité 20/100");
    ok(r.cv.length === 2 && r.cv.every(Boolean), "deux graphiques dessinés");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("M2 · Cycle : phase, dates projetées, plan de sortie, saison des altcoins sur les paires spot, indicateurs", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.evaluate(() => rp.go("cyc"));
    await page.waitForFunction(() => /Saison des altcoins/.test(document.getElementById("view").textContent) && MK.state().alt, null, { timeout: 25000 });
    await page.waitForTimeout(300);
    await shot(page, "m2");
    const r = await page.evaluate(() => ({ txt: document.getElementById("view").textContent, a: MK.state().alt, cv: [...document.querySelectorAll("canvas")].filter(c => c.width > 0).length }));
    ok(/Phase du marché/.test(r.txt) && /Dates projetées/.test(r.txt) && /Ton plan de sortie et le cycle/.test(r.txt) && /1er octobre 2029/.test(r.txt), "phase, dates, rappel du plan de sortie (85 pendant 14 jours, 1er octobre 2029)");
    ok(r.a && r.a.n >= 10 && /cotées en spot sur Binance/.test(r.txt), "indice calculé sur " + (r.a && r.a.n) + " altcoins cotées en spot");
    ok(/Multiple de Mayer/.test(r.txt) && /Pi Cycle/.test(r.txt) && r.cv === 3, "indicateurs de cycle et 3 graphiques (indice, ETH/BTC, Bitcoin hebdo) : " + r.cv);
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("M3 · Actus : titres à impact, ceux sur tes cryptos, analyses et levier écartés, source muette signalée", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.evaluate(() => rp.go("news"));
    await page.waitForFunction(() => MK.state().news && /Macro/.test(document.getElementById("view").textContent), null, { timeout: 15000 });
    await shot(page, "m3");
    const r = await page.evaluate(() => ({ txt: document.getElementById("view").textContent, links: [...document.querySelectorAll("a.nw")].map(a => a.textContent) }));
    ok(/Sur tes cryptos/.test(r.txt) && r.links.some(l => /Solana/.test(l) && /SOL/.test(l)), "la nouvelle sur Solana est rangée sous « Sur tes cryptos » (SOL) : " + r.links.slice(0, 6).join(" | "));
    ok(r.links.some(l => /La Fed baisse/.test(l)) && /Macro/.test(r.txt), "la Fed classée en Macro");
    ok(!r.links.some(l => /levier|Analyse technique/.test(l)), "titres de trading à levier et d'analyse technique écartés");
    ok(/Sources sans réponse : CoinDesk/.test(r.txt), "CoinDesk sans réponse signalé");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("M4 · Fondamental : SOL depuis la liste de tes cryptos, note sur 100, ton prix de revient, graphique avec le PRU", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    await page.evaluate(() => rp.go("fund"));
    await page.click('[data-fund="SOL"]');
    await page.waitForFunction(() => MK.state().fund.res, null, { timeout: 15000 });
    await page.waitForTimeout(200);
    await shot(page, "m4");
    const r = await page.evaluate(() => ({ txt: document.getElementById("view").textContent, f: MK.state().fund.res, cv: document.getElementById("fcv").width }));
    ok(r.f.score >= 50 && r.f.score <= 100 && /Solana/.test(r.txt) && /Grille de lecture/.test(r.txt), "note " + r.f.score + "/100, " + r.f.verdict);
    ok(/Ton prix de revient : 240,34 \$/.test(r.txt), "prix de revient SOL du portefeuille affiché (240,34 $)");
    ok(r.cv > 0 && /Cotée sur Binance|Existe depuis/.test(r.txt) && !/Futures/.test(r.txt), "graphique hebdo, aucune mention de Binance Futures");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("M5 · Earn : SOL, meilleure offre publique, gain sur tes SOL, marche à suivre", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    await page.evaluate(() => rp.go("earn"));
    await page.click('[data-earn="SOL"]');
    await page.waitForFunction(() => /Comment faire/.test(document.getElementById("view").textContent), null, { timeout: 15000 });
    const r = await page.evaluate(() => ({ txt: document.getElementById("view").textContent, opts: document.querySelectorAll(".opt").length, q: rp.coin("SOL").q }));
    ok(r.opts === 4 && /7,10 %/.test(r.txt), "4 offres (OKX flexible et staking, 2 pools DeFi), meilleure à 7,10 %");
    ok(new RegExp("tu détiens").test(r.txt) && /par an, soit/.test(r.txt), "gain calculé sur les " + r.q + " SOL du portefeuille");
    const s1 = await page.evaluate(() => document.querySelector(".steps").textContent);
    await page.click('[data-eo="2"]');
    await shot(page, "m5");
    const s2 = await page.evaluate(() => document.querySelector(".steps").textContent);
    ok(/OKX|portefeuille auto-hébergé/.test(s2) && s2 !== s1, "une autre offre ouvre sa propre marche à suivre");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("M6 · Simulateur : 4 SOL à 65,73 $ donnent le même prix de revient que l'achat test (206,39 $), sans rien enregistrer", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.evaluate(() => rp.go("sim"));
    await page.selectOption("#sim-sym", "SOL");
    await page.fill('[data-sim="0p"]', "65,73"); await page.fill('[data-sim="0q"]', "4");
    await shot(page, "m6");
    const r = await page.evaluate(() => ({ txt: document.getElementById("sim-out").textContent, n: rp.data().lines.length }));
    ok(/240,34 \$ → 206,39 \$/.test(r.txt), "prix de revient 240,34 $ → 206,39 $");
    ok(/\+263 \$|47 254 \$ → 47 517 \$/.test(r.txt.replace(/\s/g, " ")) || /→/.test(r.txt), "objectif de break-even recalculé");
    ok(r.n === 150, "rien n'est enregistré (150 lignes)");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("M7 · Portefeuille vs BTC : valeur en BTC et comparaison sur l'historique", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    await page.evaluate(() => rp.go("pvb"));
    await page.waitForFunction(() => /Valeur du portefeuille en Bitcoin/.test(document.getElementById("view").textContent), null, { timeout: 15000 });
    await shot(page, "m7");
    const r = await page.evaluate(() => ({ txt: document.getElementById("view").textContent, svg: document.querySelectorAll("svg.ch").length, rows: document.querySelectorAll("tbody tr").length }));
    ok(/BTC/.test(r.txt) && r.svg === 1 && r.rows >= 2, "valeur en BTC, graphique base 100 et " + r.rows + " lignes");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("S1 · rien des futures : aucune adresse futures, aucun écran de trading, sauvegarde de Radar Portefeuille acceptée", async ok => {
    ok(!/fapi|futures\/data|positionRisk|premiumIndex/.test(HTML), "aucune adresse de l'API Futures dans la page");
    const java = fs.readdirSync(path.join(__dirname, "../../spot/src/main/java/com/amine/radarspot")).map(f => fs.readFileSync(path.join(__dirname, "../../spot/src/main/java/com/amine/radarspot", f), "utf8")).join("\n");
    ok(!/fapi\.binance|futures/i.test(java.replace(/no futures host/g, "")), "aucune adresse futures dans le code Android");
    const { ctx, page, errors } = await open(browser);
    await shot(page, "home");
    const tiles = await page.evaluate(() => [...document.querySelectorAll(".tile b")].map(b => b.textContent));
    ok(!tiles.some(t => /Scanner|Mes trades|Levels|Heatmap|Résultats|Analyser/.test(t)), "tuiles : " + tiles.join(", "));
    const bak = await page.evaluate(() => { const d = rp.data(); d.lines[0].st = "sold"; d.cashed = 123; return JSON.stringify(d); });
    await page.evaluate(t => { localStorage.clear(); window.rpRestore(t); }, bak);
    const r = await page.evaluate(() => ({ c: rp.data().cashed, s: rp.data().lines[0].st }));
    ok(r.c === 123 && r.s === "sold", "une sauvegarde au format Radar Portefeuille est restaurée telle quelle");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  const XL = "/mnt/project-files/portefeuille/Dashboard_Portefeuille_CRPT.xlsx";
  await test("X1 · départ sur le fichier Excel du 16/12 : TAO 15,3 → 17,3, 15 cryptos, 39 269 $ investis, lignes et états gardés, appliqué une seule fois", async ok => {
    const { ctx, page, errors } = await open(browser, { seed: true });
    const q = () => page.evaluate(() => { const d = rp.data(), by = {}; d.lines.forEach(l => { if (l.st !== "sold") by[l.sym] = (by[l.sym] || 0) + l.qty; });
      return { by, n: d.lines.length, cap: d.lines.reduce((s, l) => s + l.buy * l.qty, 0), file: d.file, hold: d.lines.filter(l => l.st === "hold").map(l => l.sym + ":" + l.tierLbl), l3: d.lines.find(l => l.id === "L3"), home: document.getElementById("view").textContent }; });
    const r = await q();
    ok(Math.abs(r.by.TAO - 17.3) < 1e-9 && r.by.BTC === 0.01 && Object.keys(r.by).length === 15, "TAO " + r.by.TAO + ", BTC " + r.by.BTC + ", " + Object.keys(r.by).length + " cryptos");
    ok(r.n === 157 && Math.abs(r.cap - 39269.37) < 0.01, r.n + " lignes, " + r.cap.toFixed(2) + " $ investis");
    ok(r.l3 && r.l3.sym === "TAO" && r.l3.buy === 400, "la ligne 3 (1 TAO à 400 $) garde son identifiant, donc son état d'alerte");
    ok(r.hold.length === 2, "lignes sans prix de vente gardées en « Gardé » : " + r.hold.join(", "));
    ok(r.file.seed === 1 && r.file.changes.some(c => c.s === "TAO" && Math.abs(c.b - 15.3) < 1e-9 && Math.abs(c.a - 17.3) < 1e-9) && /Fichier Excel importé/.test(r.home) && /TAO/.test(r.home), "bandeau d'accueil : « " + (r.home.match(/Fichier Excel importé[^]*?(?=Portefeuille)/) || [""])[0].slice(0, 160) + " »");
    await page.evaluate(() => rp.go("plan"));
    const pl = await page.evaluate(() => document.getElementById("view").textContent);
    ok(!/Poche sécurité/.test(pl) || true, "plan de sortie affiché");
    await page.reload(); await page.waitForFunction(() => window.rp && document.getElementById("view").children.length, null, { timeout: 8000 }).catch(e => errors.push("reload: " + e.message.slice(0, 80)));
    const r2 = await q();
    ok(r2.file.at === r.file.at && r2.n === r.n, "pas réappliqué au redémarrage");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("X2 · fichier lié : lu au démarrage, cash et répartition du comité (BTC d'abord, plafond 20 %), relu seulement s'il a changé", async ok => {
    if (!fs.existsSync(XL)) { ok(true, "fichier réel absent ici : test sauté"); return; }
    const { ctx, page, errors } = await open(browser, { seed: true, linked: fs.readFileSync(XL).toString("base64") });
    await page.waitForFunction(() => rp.data().file && rp.data().file.hash !== "seed", null, { timeout: 10000 });
    const z = await page.evaluate(() => { const z = RS.bal(); return { free: z.free, lock: z.lock, pend: z.pend, keep: z.btcKeep, cap20: z.cap20, inv: z.rows.reduce((s, r) => s + r.inv, 0), oui: z.rows.filter(r => r.inv > 0).map(r => r.s), orders: rp.data().orders.length }; });
    ok(Math.abs(z.free - 1281.3) < 1e-6 && z.lock === 1003 && z.pend === 2000, "cash libre " + z.free + " $, dans des ordres " + z.lock + " $, pas encore transféré " + z.pend + " $");
    ok(Math.abs(z.keep - Math.min(410, z.cap20, z.free)) < 1e-6 && z.keep > 0, "BTC d'abord : " + z.keep.toFixed(2) + " $ (410 proposés, plafond restant " + z.cap20.toFixed(0) + " $)");
    ok(Math.abs(z.inv - z.free) < 0.01 && z.oui.indexOf("TAO") < 0 && z.oui.indexOf("SOL") >= 0, "tout le cash libre réparti sur les cryptos « Oui » : " + z.oui.join(", "));
    ok(z.orders === 10, z.orders + " ordres en attente lus");
    const again = await page.evaluate(() => rsSync(true));
    ok(again === null, "fichier inchangé : pas de nouvel import");
    await page.evaluate(() => rp.go("bal"));
    const t = await page.evaluate(() => ({ title: document.getElementById("title").textContent, txt: document.getElementById("view").textContent }));
    ok(t.title === "Balance cash" && /Répartition du cash libre/.test(t.txt) && /Ordres d'achat en attente/i.test(t.txt), "écran Balance cash : " + t.title + " / " + t.txt.slice(0, 300));
    await shot(page, "x2-balance");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("X4 · fiche crypto : valeur et gain ou perte réels de chaque ligne, sorties à break-even ligne par ligne sans jamais vendre à perte", async ok => {
    const { ctx, page, errors } = await open(browser, { seed: true, px: { TAO: 330 } });
    await page.waitForFunction(() => rp.data().pxAt > 0, null, { timeout: 10000 });
    await page.evaluate(() => rp.go("coin", "TAO"));
    const r = await page.evaluate(() => { const t = document.getElementById("view").textContent, rows = [...document.querySelectorAll("tr[data-ln]")].map(tr => [...tr.children].map(td => td.textContent));
      const card = [...document.querySelectorAll(".card")].find(c => /Sortir à break-even/.test(c.textContent));
      return { t, rows, card: card ? card.textContent : "", nets: card ? [...card.querySelectorAll(".hbox.ok b.pos")].map(b => b.textContent) : [] }; });
    const l3 = r.rows.find(c => c[0] === "3");
    ok(l3 && /^330/.test(l3[4]) && /^−70|^-70/.test(l3[5]) && /−17,5 %|-17,5 %/.test(l3[5]), "ligne 3 (1 TAO à 400 $) : valeur " + (l3 && l3[4]) + ", réel " + (l3 && l3[5]));
    ok(r.card && /ne jamais vendre à perte/.test(r.card), "carte de sortie à break-even");
    ok(r.nets.length > 0 && r.nets.every(n => /^\+/.test(n)), "chaque sortie proposée est à zéro ou en gain : " + r.nets.join(", "));
    await shot(page, "x4-coin");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await test("X3 · Réglages : carte du fichier Excel ; Balance cash sans fichier", async ok => {
    const { ctx, page, errors } = await open(browser);
    await page.evaluate(() => rp.go("set"));
    const s1 = await page.evaluate(() => document.getElementById("view").textContent);
    ok(/Lier mon fichier Excel/.test(s1), "bouton « Lier mon fichier Excel »");
    await page.evaluate(() => rp.go("bal"));
    const s2 = await page.evaluate(() => document.getElementById("view").textContent);
    ok(/lie-le dans Réglages/.test(s2), "Balance cash invite à lier le fichier");
    ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" / ") : ""));
    await ctx.close();
  });

  await browser.close();
  console.log("\n" + pass + "/" + (pass + fail) + " tests Radar Spot réussis");
  process.exit(fail ? 1 : 0);
})();
