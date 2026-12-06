// Radar Portefeuille (mémo 6, 06/12/2026): builds portefeuille/src/main/assets/index.html from portefeuille/page.html and the starting
// portfolio (tools/portefeuille/lignes.csv: the 150 buy lines of the Excel file; suivi.csv: the value history of 02/12 and 03/12/2026).
// node tools/portefeuille/build.js        writes the page
// node tools/portefeuille/build.js --check fails if the page is not up to date or the import totals are wrong
const fs = require("fs"), path = require("path"), R = path.join(__dirname, "..", "..");
const csv = f => fs.readFileSync(path.join(__dirname, f), "utf8").trim().split(/\r?\n/).map(l => l.split(","));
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
const page = fs.readFileSync(path.join(R, "portefeuille", "page.html"), "utf8");
const data = "var RP_LINES=" + JSON.stringify(L) + ";\nvar RP_HIST=" + JSON.stringify(H) + ";";
const out = page.replace("/*DATA*/", () => data), dst = path.join(R, "portefeuille", "src", "main", "assets", "index.html");
if (process.argv.includes("--check")) {
  if (!fs.existsSync(dst) || fs.readFileSync(dst, "utf8") !== out) { console.error("index.html n'est pas à jour : node tools/portefeuille/build.js"); process.exit(1); }
  console.log("Page à jour · 150 lignes, 14 cryptos, " + cap.toFixed(2) + " $ investis, " + ven.toFixed(2) + " $ de ventes prévues");
} else { fs.writeFileSync(dst, out); console.log("index.html écrit (" + out.length + " caractères)"); }
