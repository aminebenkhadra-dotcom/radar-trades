// Radar Spot (15/12/2026): builds spot/src/main/assets/index.html from spot/page.html, the market part (spot/marche.js and spot/marche.css,
// taken from Radar Trades without anything about futures) and the starting portfolio of Radar Portefeuille (tools/portefeuille/lignes.csv:
// the 150 buy lines of the Excel file; suivi.csv: the value history of 02/12 and 03/12/2026).
// node tools/spot/build.js        writes the page
// node tools/spot/build.js --check fails if the page is not up to date or the import totals are wrong
const fs = require("fs"), path = require("path"), R = path.join(__dirname, "..", "..");
const csv = f => fs.readFileSync(path.join(__dirname, "..", "portefeuille", f), "utf8").trim().split(/\r?\n/).map(l => l.split(","));
const L = csv("lignes.csv").slice(1).map(c => [+c[0], c[1], c[3], c[4], +c[5], +c[6], +c[7].slice(1), +c[8]]);
const S = csv("suivi.csv"), hd = S[0], syms = hd.slice(1, -2).map(h => h.replace("valeur_", ""));
const H = S.slice(1).map(c => { const by = {}; syms.forEach((s, i) => by[s] = +c[i + 1]); return { d: c[0], tot: +c[c.length - 2], cap: +c[c.length - 1], by }; });
/* the checks of mémo 6 */
const cap = L.reduce((s, l) => s + l[4] * l[5], 0), ven = L.reduce((s, l) => s + l[7] * l[5], 0), n = new Set(L.map(l => l[1])).size;
const bad = [];
if (L.length !== 150) bad.push("150 lignes attendues, " + L.length);
if (n !== 14) bad.push("14 cryptos attendues, " + n);
if (Math.abs(cap - 37553.57) > 0.01) bad.push("capital investi " + cap.toFixed(2) + " au lieu de 37 553,57");
if (Math.abs(ven - 52841) > 1) bad.push("ventes prévues " + ven.toFixed(2) + " au lieu de 52 841");
if (Math.abs(H[H.length - 1].tot - 10628.43) > 0.01) bad.push("valeur au 03/12 " + H[H.length - 1].tot);
if (bad.length) { console.error("Import : " + bad.join(" ; ")); process.exit(1); }
const page = fs.readFileSync(path.join(R, "spot", "page.html"), "utf8");
/* the Excel file of 16/12/2026 read by spot/excel.js (tools/spot/fichier.json: lines, roles and history only; the cash and the orders come from the linked file, since this repository is public) */
const F = JSON.parse(fs.readFileSync(path.join(__dirname, "fichier.json"), "utf8")), fq = {}; F.lines.forEach(l => fq[l.sym] = (fq[l.sym] || 0) + l.qty);
if (Math.abs(fq.TAO - 17.3) > 1e-9 || Object.keys(fq).length !== 15) bad.push("fichier.json : TAO " + fq.TAO + ", " + Object.keys(fq).length + " cryptos");
if (bad.length) { console.error("Import : " + bad.join(" ; ")); process.exit(1); }
const data = "var RP_LINES=" + JSON.stringify(L) + ";\nvar RP_HIST=" + JSON.stringify(H) + ";\nvar RS_SEED=" + JSON.stringify({ v: 1, name: "Dashboard_Portefeuille_CRPT.xlsx (16/12/2026)", mod: Date.UTC(2026, 11, 16), x: F }) + ";";
const xjs = fs.readFileSync(path.join(R, "spot", "excel.js"), "utf8"), mjs = fs.readFileSync(path.join(R, "spot", "marche.js"), "utf8"), mcss = fs.readFileSync(path.join(R, "spot", "marche.css"), "utf8"), cjs = fs.readFileSync(path.join(R, "spot", "comite.js"), "utf8");
/* nothing about futures may reach the page: no futures host, no leverage, no liquidation, no funding */
const banned = /fapi|futures\/data|levier|leverage|liquidation|funding|positionRisk/i, hit = (page + mjs + mcss + xjs + cjs).split("\n").filter(l => banned.test(l) && !/no futures host|nothing about futures|NOISE=|trading à levier|aucun levier|ni levier|Aucun futures|pas de levier|sans rien de ce qui touche|de levier, de shorts|leveraged tokens/i.test(l));
if (hit.length) { console.error("Futures dans la page : " + hit.map(l => l.trim().slice(0, 120)).join(" | ")); process.exit(1); }
const out = page.replace("/*DATA*/", () => data).replace("/*MARCHE*/", () => mjs).replace("/*MARCHE_CSS*/", () => mcss).replace("/*EXCEL*/", () => xjs).replace("/*COMITE*/", () => cjs), dst = path.join(R, "spot", "src", "main", "assets", "index.html");
if (process.argv.includes("--check")) {
  if (!fs.existsSync(dst) || fs.readFileSync(dst, "utf8") !== out) { console.error("index.html n'est pas à jour : node tools/spot/build.js"); process.exit(1); }
  console.log("Page à jour · 150 lignes, 14 cryptos, " + cap.toFixed(2) + " $ investis, " + ven.toFixed(2) + " $ de ventes prévues");
} else { fs.writeFileSync(dst, out); console.log("index.html écrit (" + out.length + " caractères)"); }
