/* ---------- Radar Spot · les outils du comité (18/12/2026) ----------
   1. Paliers du comité : les ordres et alertes BTC / ETH décidés le 17/12 (et l'alerte TAO), la distance au prix, une notification quand un palier est touché.
   2. Break-even : une notification dès qu'une crypto en perte (PORTAL, SEI, CELO, ARB, ALT au départ) revient à son prix moyen, pour sortir sans perte.
   3. Achats du mois : chaque achat du mois avec son gain ou sa perte au prix du jour, crypto par crypto.
   4. Concentration : une alerte quand une crypto dépasse le plafond (25 % de la valeur du portefeuille).
   5. Préparation de séance : le résumé pour le prochain comité (1er janvier 2027), à copier ou enregistrer.
   Lecture seule des prix publics Binance Spot, jamais d'ordre. Les contrôles tournent avec ceux du plan de sortie, toutes les 30 minutes */
(function(){
"use strict";
var BE0=["PORTAL","SEI","CELO","ARB","ALT"];
function lv(sym,p,q,k,dir,note){return{id:sym+"-"+k+"-"+p,sym:sym,px:p,q:q,k:k,dir:dir,note:note,hit:null}}
function pal0(){return[
  lv("BTC",43000,0.01,"ordre","down","plan BTC, palier 1"),lv("BTC",40800,0.01,"ordre","down","plan BTC, palier 2"),lv("BTC",38500,0.01,"ordre","down","plan BTC, palier 3"),
  lv("BTC",36000,0,"alerte","down","plan BTC, alerte 1"),lv("BTC",34000,0,"alerte","down","plan BTC, alerte 2"),lv("BTC",30000,0,"alerte","down","plan BTC, alerte 3"),
  lv("ETH",1370,0.2,"ordre","down","plan ETH, palier 1"),lv("ETH",1260,0.2,"ordre","down","plan ETH, palier 2"),
  lv("ETH",1160,0,"alerte","down","plan ETH, alerte 1"),lv("ETH",1020,0,"alerte","down","plan ETH, alerte 2"),lv("ETH",900,0,"alerte","down","plan ETH, alerte 3"),
  lv("TAO",209,0,"alerte","up","jumelage D : vente de 3,3 TAO")]}
function todo0(){return[
  {t:"Classement cœur / à surveiller / à sortir : non validé le 17/12",ok:false},
  {t:"Sorties de PORTAL, SEI, CELO, ARB, ALT : seulement à break-even, jamais à perte",ok:false},
  {t:"Aller-retour PORTAL (0,0165 $ / 0,0130 $) en attente",ok:false},
  {t:"TAO, jumelage D : alerte à 209 $, vente de 3,3 TAO (2 à 145 $, 0,3 à 1 $, 1 à 400 $)",ok:false},
  {t:"Renforts seulement sur BTC et SOL ; réduire le nombre d'altcoins",ok:false}]}
/* the committee data, created once; the 1 400 $ lost on a delisted NFT coin join the 9 700 $ in the break-even goal (Amine, 18/12/2026) */
function cm(){load();if(D.cm&&D.cm.v===1)return D.cm;
  return mut(function(d){var c=d.cm||{};c.v=1;c.pal=c.pal||pal0();c.be=c.be||{};BE0.forEach(function(s){if(!c.be[s])c.be[s]={on:true,st:"wait"}});
    c.cap=c.cap||25;c.conc=c.conc||{};c.last=c.last||{};c.px=c.px||{};c.seance=c.seance||{next:"2027-01-01",ref:"2026-12-17",todo:todo0()};
    if(!c.fut2){if(+d.set.fut===9700)d.set.fut=11100;c.fut2=1}d.cm=c;return c})}
function price(s){var p=D.px[s];if(isFinite(p))return p;p=D.cm&&D.cm.px[s];return isFinite(p)?p:NaN}
function pctS(v,d){return isFinite(v)?(v>0?"+":v<0?"−":"")+fr(Math.abs(v),d==null?1:d)+" %":"–"}

/* ---------- prix : les cryptos du portefeuille et celles des paliers (ETH n'est pas forcément dans le portefeuille) ---------- */
function palSyms(){var c=cm(),o=[];c.pal.forEach(function(l){if(o.indexOf(l.sym)<0)o.push(l.sym)});return o}
function readPx(){var all=SYMS.concat(palSyms().filter(function(s){return SYMS.indexOf(s)<0}));
  return getJ("/api/v3/ticker/price?symbols="+encodeURIComponent(JSON.stringify(all.map(function(s){return s+"USDT"})))).catch(function(){return getJ("/api/v3/ticker/price")}).then(function(a){
    var m={};(Array.isArray(a)?a:[]).forEach(function(x){if(x&&x.symbol)m[x.symbol]=+x.price});
    mut(function(d){all.forEach(function(s){var p=m[s+"USDT"];if(!(p>0))return;if(SYMS.indexOf(s)>=0)d.px[s]=p;d.cm.px[s]=p});d.cm.pxAt=Date.now()});return true})}

/* ---------- les contrôles : paliers sur les bougies (une mèche compte), break-even et concentration au prix du moment ---------- */
function shares(){var t=0,r=[];SYMS.forEach(function(s){var x=coinStats(s);if(x.q>0&&x.val>0){t+=x.val;r.push({s:s,v:x.val})}});r.forEach(function(x){x.w=t?x.v/t*100:0});r.sort(function(a,b){return b.w-a.w});return{tot:t,rows:r}}
function beRows(){var c=cm();return Object.keys(c.be).filter(function(s){return c.be[s].on}).map(function(s){var x=coinStats(s),p=price(s);
  return{s:s,q:x.q,avg:x.avg,p:p,cost:x.cost,dist:x.avg&&isFinite(p)?(x.avg/p-1)*100:null,st:c.be[s].st,hit:c.be[s].hit}}).filter(function(r){return r.q>0})}
function checkAll(now){now=now||Date.now();cm();var syms=palSyms().filter(function(s){return D.cm.pal.some(function(l){return l.sym===s&&!l.hit})}),got={};
  return Promise.all(syms.map(function(s){return candles(s+"USDT",D.cm.last[s]||now-15*6e4,now).then(function(k){got[s]=k}).catch(function(){})})).then(function(){return readPx().catch(function(){})}).then(function(){
    var ev=[];mut(function(d){var c=d.cm;
      Object.keys(got).forEach(function(s){var k=got[s];if(!k.length)return;c.px[s]=k[k.length-1].c;
        c.pal.forEach(function(l){if(l.sym!==s||l.hit)return;for(var i=0;i<k.length;i++){if(l.dir==="up"?k[i].h>=l.px:k[i].l<=l.px){l.hit={t:k[i].t,px:l.dir==="up"?k[i].h:k[i].l};ev.push({k:"pal",l:l});break}}});c.last[s]=now});
      Object.keys(c.be).forEach(function(s){var b=c.be[s];if(!b.on)return;var x=coinStats(s),p=isFinite(d.px[s])?d.px[s]:c.px[s];if(!(x.q>0)||!x.avg||!isFinite(p))return;
        if(b.st!=="hit"&&p>=x.avg){b.st="hit";b.hit={t:now,px:p};ev.push({k:"be",s:s,x:x,p:p})}else if(b.st==="hit"&&p<x.avg*0.97){b.st="wait";b.hit=null}else if(b.st!=="hit")b.st="wait"});
      var sh=shares();sh.rows.forEach(function(r){var on=c.conc[r.s];if(!on&&r.w>c.cap){c.conc[r.s]={t:now,w:r.w};ev.push({k:"conc",r:r})}else if(on&&r.w<c.cap-1)delete c.conc[r.s];else if(on)on.w=r.w});
      Object.keys(c.conc).forEach(function(s){if(!sh.rows.some(function(r){return r.s===s}))delete c.conc[s]});c.at=now});
    say(ev);return ev})}
function say(ev){ev.forEach(function(e){var t,x,g;
  if(e.k==="pal"){var l=e.l;t=l.sym+" a touché "+px(l.px);g="cmpal"+l.id;
    x=l.k==="ordre"?"Ordre du comité : "+qty(l.q)+" "+l.sym+" à "+px(l.px)+" ("+l.note+"). Vérifie qu'il est passé.":l.dir==="up"?"Alerte du comité ("+l.note+"). Exécute la décision prévue.":"Alerte du comité ("+l.note+"), pas d'ordre posé : décision à prendre."}
  else if(e.k==="be"){t=e.s+" revenu à son prix moyen";g="cmbe"+e.s;x="Prix "+px(e.p)+" ≥ prix moyen "+pru(e.x.avg)+" : tu peux sortir sans perte ("+qty(e.x.q)+" "+e.s+" ≈ "+usd(e.x.q*e.p,0)+")."}
  else{t="Concentration : "+e.r.s+" à "+fr(e.r.w,1)+" %";g="cmconc"+e.r.s;x=e.r.s+" dépasse le plafond de "+fr(D.cm.cap,0)+" % du portefeuille ("+usd(e.r.v,0)+"). À voir au comité."}
  try{if(NATIVE)Android.notify(t,x,g)}catch(err){}})}

/* ---------- 1. paliers du comité ---------- */
var palEdit=false;
function vPal(){var c=cm(),s='<div class="sub">Ordres et alertes décidés au comité du 17/12/2026. Notification quand le prix touche un palier (mèche comprise), contrôle toutes les 30 minutes.</div>';
  palSyms().forEach(function(sym){var p=price(sym),L=c.pal.filter(function(l){return l.sym===sym}).sort(function(a,b){return b.px-a.px});
    s+='<div class="card"><div class="row" style="display:flex;justify-content:space-between"><b>'+esc(sym)+'</b><span>'+(isFinite(p)?px(p):"prix à lire")+"</span></div><table><tbody>"
      +L.map(function(l){var d=isFinite(p)?(l.px/p-1)*100:null,near=d!==null&&Math.abs(d)<=3;
        return'<tr data-lv="'+esc(l.id)+'"><td><b>'+px(l.px)+'</b> <span class="sub">'+(l.k==="ordre"?"ordre "+qty(l.q)+" "+esc(sym):"alerte")+(l.dir==="up"?" · hausse":"")+'</span><br><span class="sub">'+esc(l.note||"")+"</span></td>"
          +'<td style="text-align:right" class="'+(l.hit?"pos":near?"warn":"")+'">'+(l.hit?"touché<br>"+hm(l.hit.t):d===null?"–":pctS(d))+"</td><td>"+(l.hit?'<button type="button" class="st" data-lvre="'+esc(l.id)+'">Réarmer</button>':"")+(palEdit?'<button type="button" class="st" data-lvdel="'+esc(l.id)+'">Suppr.</button>':"")+"</td></tr>"}).join("")+"</tbody></table></div>"});
  s+='<form id="cm-fpal" class="card"><b>Ajouter un palier</b><div class="two"><div class="f"><label>Crypto</label><input id="cm-ps" placeholder="BTC"></div><div class="f"><label>Prix ($)</label><input id="cm-pp" inputmode="decimal"></div></div>'
    +'<div class="two"><div class="f"><label>Quantité (0 = alerte)</label><input id="cm-pq" inputmode="decimal" value="0"></div><div class="f"><label>Sens</label><select id="cm-pd"><option value="down">baisse (achat)</option><option value="up">hausse (vente)</option></select></div></div>'
    +'<div class="f"><label>Note</label><input id="cm-pn" placeholder="décision du comité"></div><button type="submit" class="btn ghost">Ajouter</button></form>';
  s+='<div class="two"><button type="button" class="btn" id="cm-chk">Contrôler maintenant</button><button type="button" class="btn ghost" id="cm-ped">'+(palEdit?"Terminer":"Modifier")+"</button></div>";
  s+='<div class="sub" style="text-align:center">'+(c.at?"Dernier contrôle "+hm(c.at):"Pas encore contrôlé")+". Les ordres restent à poser toi-même sur Binance.</div>";return s}

/* ---------- 2. break-even ---------- */
function vBe(){var c=cm(),R=beRows().sort(function(a,b){return(a.dist==null?1e9:a.dist)-(b.dist==null?1e9:b.dist)});
  var s='<div class="sub">Notification dès qu\'une crypto revient à son prix moyen : tu peux en sortir sans perte (règle du comité : jamais vendre à perte).</div><div class="card"><table><thead><tr><th>Crypto</th><th>Prix moyen</th><th>Prix</th><th>Hausse à faire</th></tr></thead><tbody>'
    +R.map(function(r){return"<tr><td><b>"+esc(r.s)+'</b><br><span class="sub">'+qty(r.q)+"</span></td><td>"+pru(r.avg)+"</td><td>"+px(r.p)+'</td><td class="'+(r.st==="hit"?"pos":"neg")+'">'+(r.st==="hit"?"atteint":r.dist===null?"–":pctS(r.dist))+"</td></tr>"}).join("")+"</tbody></table></div>";
  var others=SYMS.filter(function(x){return coinStats(x).q>0});
  s+='<div class="card"><b>Cryptos suivies</b><div class="sub">Touche pour ajouter ou retirer.</div><div>'+others.map(function(x){var on=c.be[x]&&c.be[x].on;return'<button type="button" class="st '+(on?"hit":"")+'" data-cmbe="'+esc(x)+'">'+esc(x)+"</button>"}).join(" ")+"</div></div>";
  var t=totals();s+='<div class="hbox">Objectif de break-even du portefeuille : '+usd(t.goal,0)+" (capital investi "+usd(t.cap,0)+" + pertes passées "+usd(+D.set.fut||0,0)+" : 9 700 $ + 1 400 $ de la crypto NFT délistée).</div>";return s}

/* ---------- 3. achats du mois ---------- */
var mo="";
function months(){var m=[];D.lines.forEach(function(l){var k=(l.date||"").slice(0,7);if(l.orig!=="earn"&&/^\d{4}-\d{2}$/.test(k)&&m.indexOf(k)<0)m.push(k)});return m.sort().reverse()}
function moName(k){var n=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];return n[+k.slice(5)-1]+" "+k.slice(0,4)}
function monthData(k){var L=D.lines.filter(function(l){return l.orig!=="earn"&&(l.date||"").slice(0,7)===k}),by={},inv=0,val=0;
  L.forEach(function(l){var p=price(l.sym),c=l.buy*l.qty+(l.fee||0),v=l.st==="sold"&&l.sold?l.sold.px*l.qty:isFinite(p)?p*l.qty:NaN;inv+=c;if(isFinite(v))val+=v;
    var b=by[l.sym]=by[l.sym]||{s:l.sym,c:0,v:0,q:0,L:[]};b.c+=c;b.q+=l.qty;if(isFinite(v))b.v+=v;b.L.push({l:l,c:c,v:v,p:p})});
  var R=Object.keys(by).map(function(s){var b=by[s];b.pct=b.c?(b.v/b.c-1)*100:0;return b}).sort(function(a,b){return b.pct-a.pct});return{k:k,inv:inv,val:val,rows:R,n:L.length}}
function vMois(){var M=months(),now=today().slice(0,7);if(!mo)mo=M.indexOf(now)>=0?now:M[0]||now;var z=monthData(mo),g=z.val-z.inv;
  var s='<div class="seg" role="group">'+M.slice(0,4).map(function(k){return'<button type="button" data-cmmo="'+k+'" aria-pressed="'+(k===mo)+'">'+moName(k).replace(/ \d+$/,"")+"</button>"}).join("")+"</div>";
  s+='<section class="hero"><div class="lbl">Achats de '+moName(mo)+'</div><div class="big '+(g>=0?"pos":"neg")+'">'+sgnU(g,0)+'</div><div class="row"><span>'+z.n+" achat"+(z.n>1?"s":"")+" · investi <b>"+usd(z.inv,0)+"</b></span><span>valeur <b>"+usd(z.val,0)+'</b></span><span class="'+(g>=0?"pos":"neg")+'">'+pctS(z.inv?g/z.inv*100:0)+"</span></div></section>";
  s+=z.rows.length?z.rows.map(function(b){return'<details class="grp"><summary><span><b>'+esc(b.s)+'</b> <span class="'+(b.pct>=0?"pos":"neg")+'">'+pctS(b.pct)+'</span></span><span class="sub">'+usd(b.c,0)+" → "+usd(b.v,0)+'</span></summary><div class="body"><table><tbody>'
      +b.L.map(function(x){var pc=isFinite(x.v)?(x.v/x.c-1)*100:NaN;return"<tr><td>"+dfr(x.l.date)+"</td><td>"+qty(x.l.qty)+" à "+px(x.l.buy)+"</td><td>"+(x.l.st==="sold"?"vendu":px(x.p))+'</td><td class="'+(pc>=0?"pos":"neg")+'">'+(isFinite(x.v)?sgnU(x.v-x.c,0)+" · "+pctS(pc):"–")+"</td></tr>"}).join("")+"</tbody></table></div></details>"}).join("")
    :'<div class="empty">Aucun achat daté ce mois-ci.</div>';
  return s+'<div class="sub">Gain ou perte au prix du jour (au prix de vente pour une ligne vendue). Les achats saisis dans l\'appli ou ajoutés au fichier Excel apparaissent ici.</div>'}

/* ---------- 4. concentration ---------- */
function vConc(){var c=cm(),sh=shares(),cap=c.cap;
  var s='<div class="sub">Part de chaque crypto dans la valeur du portefeuille ('+usd(sh.tot,0)+"). Trait jaune : le plafond de "+fr(cap,0)+" %. Notification quand une crypto le dépasse.</div>";
  s+='<div class="card">'+sh.rows.map(function(r){var over=r.w>cap;var mx=Math.max(cap*1.2,sh.rows.length?sh.rows[0].w:0);return'<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+esc(r.s)+'</b><span class="'+(over?"neg":"")+'">'+fr(r.w,1)+" % · "+usd(r.v,0)+'</span></div><div style="position:relative;height:8px;border-radius:4px;background:rgba(255,255,255,.08);margin-top:4px"><i style="position:absolute;left:0;top:0;bottom:0;border-radius:4px;width:'+(r.w/mx*100).toFixed(1)+'%;background:'+(over?"var(--neg)":"var(--blue)")+'"></i><i style="position:absolute;top:-3px;bottom:-3px;width:2px;left:'+(cap/mx*100).toFixed(1)+'%;background:var(--acc)"></i></div></div>'}).join("")+"</div>";
  var o=sh.rows.filter(function(r){return r.w>cap});if(o.length)s+='<div class="hbox">'+o.map(function(r){return esc(r.s)+" : "+fr(r.w,1)+" % (au-dessus de "+fr(cap,0)+" %, "+usd(r.v-sh.tot*cap/100,0)+" de trop)"}).join("<br>")+"</div>";
  s+='<form id="cm-fcap"><div class="f"><label>Plafond par crypto (%)</label><input id="cm-cap" inputmode="decimal" value="'+fr(cap,0)+'"></div><button type="submit" class="btn ghost">Enregistrer</button></form>';return s}

/* ---------- 5. préparation de séance ---------- */
function histAt(d){var h=D.hist.filter(function(x){return x.d<=d});return h.length?h[h.length-1]:null}
function seanceData(){var c=cm(),t=totals(),S=c.seance,ref=histAt(S.ref),co=SYMS.map(coinStats).filter(function(x){return x.q>0&&x.pct!==null}).sort(function(a,b){return b.pct-a.pct});
  var m=monthData(today().slice(0,7)),sh=shares(),be=beRows(),pal=c.pal.slice().map(function(l){var p=price(l.sym);return{l:l,d:isFinite(p)?(l.px/p-1)*100:null}});
  var days=Math.ceil((Date.parse(S.next+"T00:00:00")-Date.now())/864e5);
  return{c:c,t:t,S:S,ref:ref,top:co.slice(0,3),flop:co.slice(-3).reverse(),m:m,over:sh.rows.filter(function(r){return r.w>c.cap}),sh:sh,be:be,pal:pal,days:days}}
function seanceText(){var z=seanceData(),t=z.t,L=[];
  L.push("PRÉPARATION DU COMITÉ DU "+dfr(z.S.next)+" (préparé le "+hm(Date.now())+")");
  L.push("");L.push("1. Portefeuille");
  L.push("- Valeur : "+usd(t.val,0)+" · investi "+usd(t.cap,0)+" · "+sgnU(t.pnl,0)+" ("+pctS(t.pct)+")");
  if(z.ref)L.push("- Depuis la séance du "+dfr(z.S.ref)+" ("+usd(z.ref.tot,0)+") : "+sgnU(t.val-z.ref.tot,0)+" ("+pctS(z.ref.tot?(t.val/z.ref.tot-1)*100:0)+")");
  L.push("- Break-even : "+fr((t.cash+t.val)/t.goal*100,0)+" % de l'objectif ("+usd(t.goal,0)+", dont "+usd(+D.set.fut||0,0)+" de pertes passées)");
  L.push("");L.push("2. Gagnants et perdants (depuis l'achat)");
  z.top.forEach(function(x){L.push("+ "+x.sym+" "+pctS(x.pct)+" ("+sgnU(x.pnl,0)+")")});z.flop.forEach(function(x){L.push("- "+x.sym+" "+pctS(x.pct)+" ("+sgnU(x.pnl,0)+")")});
  L.push("");L.push("3. Achats de "+moName(z.m.k)+" : "+usd(z.m.inv,0)+" investis → "+usd(z.m.val,0)+" ("+pctS(z.m.inv?(z.m.val/z.m.inv-1)*100:0)+")");
  z.m.rows.forEach(function(b){L.push("  "+b.s+" "+pctS(b.pct))});
  L.push("");L.push("4. Concentration (plafond "+fr(z.c.cap,0)+" %)");
  if(z.over.length)z.over.forEach(function(r){L.push("- "+r.s+" à "+fr(r.w,1)+" % ("+usd(r.v,0)+")")});else L.push("- aucune crypto au-dessus du plafond");
  L.push("- 3 premières : "+z.sh.rows.slice(0,3).map(function(r){return r.s+" "+fr(r.w,1)+" %"}).join(", "));
  L.push("");L.push("5. Paliers du comité");
  z.pal.forEach(function(p){L.push("- "+p.l.sym+" "+px(p.l.px)+" ("+(p.l.k==="ordre"?"ordre "+qty(p.l.q):"alerte")+") : "+(p.l.hit?"TOUCHÉ le "+hm(p.l.hit.t):p.d===null?"prix à lire":pctS(p.d)))});
  L.push("");L.push("6. Sorties à break-even");
  z.be.forEach(function(r){L.push("- "+r.s+" : prix moyen "+pru(r.avg)+", prix "+px(r.p)+(r.st==="hit"?" → ATTEINT":" → encore "+pctS(r.dist)))});
  L.push("");L.push("7. Décisions en suspens");
  z.S.todo.forEach(function(x){L.push((x.ok?"[x] ":"[ ] ")+x.t)});
  return L.join("\n")}
function vSeance(){var z=seanceData(),t=z.t,S=z.S;
  var s='<section class="hero"><div class="lbl">Comité du '+dfr(S.next)+'</div><div class="big">'+(z.days>0?"J−"+z.days:z.days===0?"Aujourd'hui":"passé")+'</div><div class="row"><span>Valeur <b>'+usd(t.val,0)+'</b></span><span class="'+(t.pnl>=0?"pos":"neg")+'">'+sgnU(t.pnl,0)+" · "+pctS(t.pct)+"</span>"
    +(z.ref?'<span class="sub">depuis le '+dfr(S.ref)+" : "+sgnU(t.val-z.ref.tot,0)+"</span>":"")+"</div></section>";
  var li=function(x){return'<div class="tx-it"><span>'+esc(x.sym)+'</span><b class="'+(x.pct>=0?"pos":"neg")+'">'+pctS(x.pct)+" · "+sgnU(x.pnl,0)+"</b></div>"};
  s+='<div class="card"><b>Gagnants</b>'+z.top.map(li).join("")+'<b>Perdants</b>'+z.flop.map(li).join("")+"</div>";
  s+='<div class="card"><b>Achats de '+moName(z.m.k)+"</b> "+usd(z.m.inv,0)+" → "+usd(z.m.val,0)+'<div class="sub">'+z.m.rows.map(function(b){return esc(b.s)+" "+pctS(b.pct)}).join(" · ")+"</div></div>";
  s+='<div class="card"><b>Concentration</b><div class="sub">'+(z.over.length?z.over.map(function(r){return esc(r.s)+" "+fr(r.w,1)+" %"}).join(", ")+" au-dessus de "+fr(z.c.cap,0)+" %":"aucune crypto au-dessus de "+fr(z.c.cap,0)+" %")+"</div></div>";
  var hit=z.pal.filter(function(p){return p.l.hit});s+='<div class="card"><b>Paliers</b><div class="sub">'+(hit.length?hit.map(function(p){return esc(p.l.sym)+" "+px(p.l.px)+" touché"}).join(", "):"aucun palier touché")+"</div></div>";
  s+='<div class="card"><b>Break-even</b><div class="sub">Hausse à faire pour revenir au prix moyen : '+z.be.map(function(r){return esc(r.s)+(r.st==="hit"?" atteint":" "+pctS(r.dist))}).join(" · ")+"</div></div>";
  s+='<div class="card"><b>Décisions en suspens</b>'+S.todo.map(function(x,i){return'<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06)"><input type="checkbox" style="width:20px;height:20px;flex:none;margin:2px 0" data-cmtd="'+i+'"'+(x.ok?" checked":"")+'><span style="flex:1;text-align:left'+(x.ok?';text-decoration:line-through;opacity:.6':"")+'">'+esc(x.t)+'</span><button type="button" class="st" style="flex:none" data-cmtdx="'+i+'">×</button></div>'}).join("")
    +'<form id="cm-ftd" style="display:flex;gap:8px;margin-top:8px"><input id="cm-td" placeholder="Ajouter un point" style="flex:1;min-width:0"><button type="submit" class="btn small">+</button></form></div>';
  s+='<div class="two"><div class="f"><label>Prochaine séance</label><input type="date" id="cm-nx" value="'+esc(S.next)+'"></div><div class="f"><label>Séance précédente</label><input type="date" id="cm-rf" value="'+esc(S.ref)+'"></div></div>';
  s+='<div class="two"><button type="button" class="btn" id="cm-cp">Copier le résumé</button><button type="button" class="btn ghost" id="cm-sv">Enregistrer (.txt)</button></div>';
  s+='<details class="grp"><summary><span><b>Aperçu du résumé</b></span></summary><div class="body"><pre style="white-space:pre-wrap;font-size:12px">'+esc(seanceText())+"</pre></div></details>";return s}

/* ---------- accueil : la section Comité et ses signaux ---------- */
ICON.pal='<path d="M4 6h16M4 12h10M4 18h6"/><circle cx="18" cy="16" r="3"/>';ICON.cmbe='<path d="M3 17l5-5 4 3 8-8"/><path d="M3 12h18" stroke-dasharray="2 2"/>';
ICON.mois='<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>';ICON.conc='<circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.5 6"/>';ICON.seance='<path d="M5 4h14v16H5z"/><path d="M9 8h6M9 12h6M9 16h3"/>';
function home(){var c=cm(),sh=shares(),over=sh.rows.filter(function(r){return r.w>c.cap}),hit=c.pal.filter(function(l){return l.hit}),be=beRows().filter(function(r){return r.st==="hit"}),z=seanceData(),s="";
  if(hit.length)s+='<div class="hbox ok" data-go="pal">Palier touché : '+hit.map(function(l){return esc(l.sym)+" "+px(l.px)}).join(", ")+"</div>";
  if(be.length)s+='<div class="hbox ok" data-go="cmbe">Retour au prix moyen : '+be.map(function(r){return esc(r.s)}).join(", ")+" (sortie sans perte possible)</div>";
  if(over.length)s+='<div class="hbox" data-go="conc">Concentration : '+over.map(function(r){return esc(r.s)+" "+fr(r.w,1)+" %"}).join(", ")+" (plafond "+fr(c.cap,0)+" %)</div>";
  var near=c.pal.filter(function(l){return!l.hit&&l.k==="ordre"}).map(function(l){var p=price(l.sym);return{l:l,d:isFinite(p)?(p/l.px-1)*100:1e9}}).sort(function(a,b){return a.d-b.d})[0];
  var bn=beRows().filter(function(r){return r.st!=="hit"&&r.dist!==null}).sort(function(a,b){return a.dist-b.dist})[0],m=monthData(today().slice(0,7));
  s+='<h2 class="secth">Comité</h2><div class="tiles mkt">'+[["pal","Paliers du comité",near&&near.d<1e9?near.l.sym+" "+px(near.l.px)+" à "+fr(near.d,1)+" %":c.pal.length+" paliers"],
    ["cmbe","Break-even",bn?bn.s+" à "+pctS(bn.dist)+" du prix moyen":be.length+" atteint(s)"],["mois","Achats du mois",m.n+" achat(s) · "+pctS(m.inv?(m.val/m.inv-1)*100:0)],
    ["conc","Concentration",sh.rows.length?sh.rows[0].s+" "+fr(sh.rows[0].w,0)+" % (plafond "+fr(c.cap,0)+" %)":"–"],["seance","Préparer la séance","comité du "+dfr(c.seance.next).slice(0,5)+(z.days>0?" · J−"+z.days:"")]]
    .map(function(x){return'<button type="button" class="tile" data-go="'+x[0]+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+ICON[x[0]]+"</svg><b>"+x[1]+"</b><span>"+esc(x[2])+"</span></button>"}).join("")+"</div>";
  return s}

/* ---------- événements ---------- */
function copy(t){if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(t).catch(function(){return fb(t)});return Promise.resolve(fb(t))
  function fb(x){var a=document.createElement("textarea");a.value=x;document.body.appendChild(a);a.select();try{document.execCommand("copy")}catch(e){}a.remove()}}
document.addEventListener("click",function(e){var t=e.target;if(!t.closest)return;var b;
  if((b=t.closest("[data-lvre]"))){var id=b.dataset.lvre;mut(function(d){d.cm.pal.forEach(function(l){if(l.id===id){l.hit=null;d.cm.last[l.sym]=Date.now()}})});render();return}
  if((b=t.closest("[data-lvdel]"))){var id2=b.dataset.lvdel;mut(function(d){d.cm.pal=d.cm.pal.filter(function(l){return l.id!==id2})});render();return}
  if(t.closest("#cm-ped")){palEdit=!palEdit;render();return}
  if(t.closest("#cm-chk")){toast("Contrôle…");checkAll().then(function(ev){toast(ev.length?ev.length+" signal(s) envoyé(s)":"Rien de touché.");render()},function(){toast("Prix non lus : vérifie la connexion.")});return}
  if((b=t.closest("[data-cmbe]"))){var sy=b.dataset.cmbe;mut(function(d){var x=d.cm.be[sy];if(x)x.on=!x.on;else d.cm.be[sy]={on:true,st:"wait"}});render();return}
  if((b=t.closest("[data-cmmo]"))){mo=b.dataset.cmmo;render();return}
  if((b=t.closest("[data-cmtdx]"))){var i=+b.dataset.cmtdx;mut(function(d){d.cm.seance.todo.splice(i,1)});render();return}
  if(t.closest("#cm-cp")){copy(seanceText()).then(function(){toast("Résumé copié : colle-le dans la Salle du comité.")});return}
  if(t.closest("#cm-sv")){saveAs("seance-"+cm().seance.next+".txt",new TextEncoder().encode(seanceText()),"text/plain");return}});
document.addEventListener("change",function(e){var t=e.target;
  if(t.dataset&&t.dataset.cmtd!==undefined){var i=+t.dataset.cmtd;mut(function(d){d.cm.seance.todo[i].ok=t.checked});render();return}
  if(t.id==="cm-nx"||t.id==="cm-rf"){var v=t.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return;mut(function(d){d.cm.seance[t.id==="cm-nx"?"next":"ref"]=v});render()}});
document.addEventListener("submit",function(e){var f=e.target;if(!/^cm-f/.test(f.id))return;e.preventDefault();e.stopImmediatePropagation();
  if(f.id==="cm-fpal"){var sy=$("cm-ps").value.trim().toUpperCase().replace(/USDT$/,""),p=num($("cm-pp").value),q=num($("cm-pq").value)||0,dir=$("cm-pd").value;
    if(!/^[A-Z0-9]{2,12}$/.test(sy)||!(p>0)){toast("Crypto et prix nécessaires.");return}
    mut(function(d){var l=lv(sy,p,q,q>0?"ordre":"alerte",dir,$("cm-pn").value.trim()||"ajouté le "+dfr(today()));l.id+="-"+Date.now();d.cm.pal.push(l);d.cm.last[sy]=Date.now()});toast("Palier ajouté : "+sy+" "+px(p));readPx().then(render,render)}
  else if(f.id==="cm-fcap"){var c=num($("cm-cap").value);if(!(c>0&&c<100)){toast("Plafond entre 1 et 99 %.");return}mut(function(d){d.cm.cap=c;d.cm.conc={}});toast("Plafond : "+fr(c,0)+" %");render()}
  else if(f.id==="cm-ftd"){var x=$("cm-td").value.trim();if(!x)return;mut(function(d){d.cm.seance.todo.push({t:x,ok:false})});render()}},true);

/* ---------- branchements ---------- */
if(window.MK){MK.views.pal=vPal;MK.views.cmbe=vBe;MK.views.mois=vMois;MK.views.conc=vConc;MK.views.seance=vSeance;
  MK.titles.pal="Paliers du comité";MK.titles.cmbe="Break-even";MK.titles.mois="Achats du mois";MK.titles.conc="Concentration";MK.titles.seance="Préparer la séance";
  var af=MK.after;MK.after=function(v){af(v);if(/^(pal|cmbe|seance)$/.test(v)&&(!D.cm.pxAt||Date.now()-D.cm.pxAt>5*6e4))readPx().then(function(){if(view===v)render()},function(){})}}
/* the background check: the committee first, then the file and the exit plan */
var bg1=window.bgScan;
window.bgScan=function(){checkAll().then(function(){bg1()},function(){bg1()})};
window.CM={home:home,check:checkAll,text:seanceText,shares:shares,month:monthData,be:beRows,data:cm};
cm();
if(!BG&&view==="home")render();
})();
