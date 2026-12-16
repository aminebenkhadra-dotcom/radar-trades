/* ---------- Radar Spot · ton fichier Excel « Dashboard Portefeuille CRPT » (16/12/2026) ----------
   Le fichier est la référence : à chaque nouvelle version, l'appli reprend ses lignes d'achat (quantités, prix, paliers, prix de vente),
   le suivi du portefeuille, la balance cash (stablecoins par plateforme, non transféré, priorité BTC, renforts autorisés) et les ordres
   en attente. Les états du plan de sortie (atteint, SL posé, vendu) sont gardés ligne par ligne. Le fichier est lié une fois : l'appli le
   relit à chaque ouverture et à chaque contrôle en arrière-plan, et ne l'importe que s'il a changé. Lecture seule : rien n'est écrit dedans */
(function(){
"use strict";
/* ---------- lecture d'un .xlsx : zip (DecompressionStream) puis XML ---------- */
function u16(b,o){return b[o]|b[o+1]<<8}
function u32(b,o){return(b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24)>>>0}
function inflate(raw){
  if(typeof DecompressionStream!=="function")return Promise.reject(new Error("decompression"));
  var s=new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(s).arrayBuffer().then(function(a){return new Uint8Array(a)})}
function unzip(b){
  var e=-1;for(var i=b.length-22;i>=Math.max(0,b.length-65557);i--){if(u32(b,i)===0x06054b50){e=i;break}}
  if(e<0)return Promise.reject(new Error("zip"));
  var n=u16(b,e+10),p=u32(b,e+16),files={},jobs=[],dec=new TextDecoder();
  for(var k=0;k<n;k++){
    if(u32(b,p)!==0x02014b50)return Promise.reject(new Error("zip"));
    var meth=u16(b,p+10),cs=u32(b,p+20),nl=u16(b,p+28),xl=u16(b,p+30),cl=u16(b,p+32),lo=u32(b,p+42),name=dec.decode(b.subarray(p+46,p+46+nl));
    p+=46+nl+xl+cl;
    if(!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name))continue;
    var d0=lo+30+u16(b,lo+26)+u16(b,lo+28),raw=b.subarray(d0,d0+cs);
    (function(name,meth,raw){jobs.push((meth===0?Promise.resolve(raw):inflate(raw)).then(function(x){files[name]=dec.decode(x)}))})(name,meth,raw)}
  return Promise.all(jobs).then(function(){return files})}
function xml(t){return new DOMParser().parseFromString(t,"application/xml")}
function colN(c){var n=0;for(var i=0;i<c.length;i++)n=n*26+c.charCodeAt(i)-64;return n}
function readBook(u8){
  return unzip(u8).then(function(f){
    if(!f["xl/workbook.xml"])throw new Error("xlsx");
    var ss=[];if(f["xl/sharedStrings.xml"]){var si=xml(f["xl/sharedStrings.xml"]).getElementsByTagName("si");for(var i=0;i<si.length;i++)ss.push(si[i].textContent)}
    var rel={},R=xml(f["xl/_rels/workbook.xml.rels"]||"<r/>").getElementsByTagName("Relationship");
    for(i=0;i<R.length;i++)rel[R[i].getAttribute("Id")]=R[i].getAttribute("Target").replace(/^\/?(xl\/)?/,"xl/");
    var sh=xml(f["xl/workbook.xml"]).getElementsByTagName("sheet"),book={};
    for(i=0;i<sh.length;i++){var id=sh[i].getAttribute("r:id")||sh[i].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id"),t=f[rel[id]];
      if(!t)continue;var cells={},C=xml(t).getElementsByTagName("c");
      for(var j=0;j<C.length;j++){var c=C[j],r=c.getAttribute("r"),ty=c.getAttribute("t"),v=c.getElementsByTagName("v")[0],val=null;
        if(ty==="inlineStr"){var is=c.getElementsByTagName("is")[0];val=is?is.textContent:null}
        else if(v){val=v.textContent;if(ty==="s")val=ss[+val];else if(ty==="b")val=val==="1";else if(ty!=="str"&&ty!=="e"&&val!==""&&isFinite(+val))val=+val;else if(ty==="e")val=null}
        var m=/^([A-Z]+)(\d+)$/.exec(r||"");if(m&&val!==null&&val!=="")cells[r]=val}
      book[sh[i].getAttribute("name").trim()]=cells}
    return book})}
/* ---------- ce que le fichier contient ---------- */
function str(v){return v==null?"":String(v).trim()}
function iso(v){if(typeof v==="number"&&v>20000&&v<80000){var d=new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5);return d.toISOString().slice(0,10)}
  var m=/^(\d{2})\/(\d{2})\/(\d{4})/.exec(str(v));return m?m[3]+"-"+m[2]+"-"+m[1]:(/^\d{4}-\d{2}-\d{2}/.test(str(v))?str(v).slice(0,10):"")}
function sheet(book,name){var k=Object.keys(book).filter(function(n){return n.toLowerCase().indexOf(name)===0})[0];return k?book[k]:null}
function rows(c){var m=0;Object.keys(c).forEach(function(k){var r=+k.replace(/^[A-Z]+/,"");if(r>m)m=r});return m}
function parse(book){
  var C=sheet(book,"composition");if(!C)throw new Error("Feuille « Composition Portefeuille » introuvable");
  var g=function(col,r){return C[col+r]},n=rows(C),blocks=[],roles={},cur=null,gap=+g("L",176)||0.1;
  for(var r=2;r<=n;r++){
    var name=str(g("C",r)).toUpperCase(),lbl=str(g("K",r));
    if(/^TOTAL$/i.test(lbl))break;
    if(name&&/^[A-Z0-9]{2,12}$/.test(name)){cur={sym:name,role:lbl,m:[+g("M",r)||0,+g("N",r)||0,+g("O",r)||0],s:[+g("S",r)||0,+g("T",r)||0,+g("U",r)||0],rows:[]};blocks.push(cur);roles[name]=lbl;continue}
    if(!cur)continue;
    var buy=+g("D",r),q=+g("F",r);if(!(buy>0)||!(q>0))continue;
    var b=g("B",r),earn=/earn/i.test(str(b)),tl=lbl.replace(/\s+/g," "),pn=/^P[123]$/i.test(tl);
    cur.rows.push({row:r,sym:cur.sym,date:earn?"":iso(b),orig:earn?"earn":"achat",buy:buy,qty:q,tier:pn?+tl.slice(1):/100/.test(tl)?1:0,tierLbl:pn?"":tl,sell:+g("J",r)||0})}
  var lines=[];
  blocks.forEach(function(k){var q=0,c=0;k.rows.forEach(function(l){q+=l.qty;c+=l.buy*l.qty});var avg=q?c/q:0;
    var rule=[k.s[0]||Math.max(k.m[0],avg),k.s[1]||(k.m[1]?Math.max(k.m[1],avg*(1+gap)):0),k.s[2]||(k.m[2]?Math.max(k.m[2],avg*(1+gap)):0)];
    k.rows.forEach(function(l){if(!(l.sell>0)&&l.tier)l.sell=rule[l.tier-1]||rule[0];lines.push(l)})});
  if(!lines.length)throw new Error("Aucune ligne d'achat lue dans « Composition Portefeuille »");
  /* the value history */
  var hist=[],S=sheet(book,"suivi du portefeuille");
  if(S){var hr=0,ns=rows(S);for(r=1;r<=ns;r++){if(str(S["A"+r])==="Date"){hr=r;break}}
    if(hr){var cols=[];for(var c=9;c<=40;c++){var L=colL(c),h=str(S[L+hr]).toUpperCase();if(h)cols.push([L,h])}
      for(r=hr+1;r<=ns;r++){var d=iso(S["A"+r]);if(!d||!(+S["B"+r]>0))continue;var by={};cols.forEach(function(x){if(isFinite(+S[x[0]+r])&&S[x[0]+r]!=null)by[x[1]]=Math.round(+S[x[0]+r]*100)/100});
        var row={d:d,tot:Math.round(+S["B"+r]*100)/100,cap:Math.round((+S["C"+r]||0)*100)/100,by:by,src:"fichier"},i=hist.findIndex(function(x){return x.d===d});if(i>=0)hist[i]=row;else hist.push(row)}}}
  /* the cash balance */
  var B=sheet(book,"balance cash"),bal=null;
  if(B){bal={st:[],pend:0,btc:410,allow:{},at:Date.now()};var nb=rows(B);
    for(r=6;r<=nb;r++){var a=str(B["A"+r]);if(!a||/^total/i.test(a))break;bal.st.push({p:a,c:str(B["B"+r]),f:+B["C"+r]||0,l:+B["D"+r]||0})}
    for(r=1;r<=nb;r++){var a2=str(B["A"+r]);
      if(/pas encore transf/i.test(a2))bal.pend=+B["E"+r]||+B["C"+r]||0;
      if(/montant btc propos/i.test(a2))bal.btc=+B["B"+r]||0;
      var sy=a2.toUpperCase();if(roles[sy]!==undefined&&/^(oui|non)$/i.test(str(B["K"+r])))bal.allow[sy]=/^oui$/i.test(str(B["K"+r]))}}
  /* the limit orders */
  var O=sheet(book,"ordres en attente"),orders=[];
  if(O){var no=rows(O),oh=0;for(r=1;r<=no;r++){if(str(O["A"+r])==="Date"){oh=r;break}}
    if(oh)for(r=oh+1;r<=no;r++){var sym=str(O["B"+r]).toUpperCase(),oq=+O["C"+r],op=+O["D"+r];if(!sym||!(oq>0)||!(op>0))continue;
      orders.push({d:iso(O["A"+r]),sym:sym,q:oq,px:op,st:str(O["H"+r])||"En attente",sell:+O["K"+r]||null})}}
  return{lines:lines,roles:roles,hist:hist,bal:bal,orders:orders}}
function colL(n){var s="";while(n>0){var m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-m-1)/26}return s}

/* ---------- import : le fichier remplace les lignes, les états du plan de sortie sont gardés ---------- */
function key(l){return l.sym+"|"+(+l.buy).toPrecision(8)+"|"+(+l.qty).toPrecision(8)}
function near(a,b){return a.sym===b.sym&&Math.abs(a.qty-b.qty)<=Math.max(1e-9,b.qty*1e-6)&&Math.abs(a.buy-b.buy)<=b.buy*0.01}
function apply(x,meta){
  var rep={};
  mut(function(d){
    var before={};d.lines.forEach(function(l){if(l.st!=="sold")before[l.sym]=(before[l.sym]||0)+l.qty});
    var old=d.lines.slice(),used={},out=[];
    function take(f){for(var i=0;i<old.length;i++){if(!used[i]&&old[i].st!=="sold"&&f(old[i])){used[i]=1;return old[i]}}return null}
    x.lines.forEach(function(n){
      var o=take(function(l){return key(l)===key(n)})||take(function(l){return near(l,n)&&(!n.date||!l.date||l.date===n.date)});
      var l={id:o?o.id:"X"+(d.seq++),sym:n.sym,line:n.row,date:n.date||(o&&o.date)||"",orig:n.orig,buy:n.buy,qty:n.qty,tier:n.tier,tierLbl:n.tierLbl,sell:n.sell,fee:o&&o.fee||0,st:n.sell>0?"armed":"hold"};
      if(o&&n.sell>0&&o.st!=="hold"){["st","hit","sl","slHit","off"].forEach(function(k){if(o[k]!==undefined)l[k]=o[k]});
        /* a new sell price re-arms a line that had only reached the old one */
        if(o.st==="hit"&&Math.abs(o.sell-n.sell)>n.sell*1e-6){l.st="armed";l.hit=null}}
      out.push(l)});
    /* sold lines stay as history; purchases typed in the app that the file does not have yet are kept and shown */
    var waiting=[];
    old.forEach(function(l,i){if(used[i])return;if(l.st==="sold")out.push(l);else if(/^N/.test(l.id)&&l.orig==="achat"){l.pending=1;out.push(l);waiting.push(l)}});
    d.lines=out;
    x.hist.forEach(function(h){if(!d.hist.some(function(y){return y.d===h.d}))d.hist.push(h)});d.hist.sort(function(a,b){return a.d<b.d?-1:1});
    if(x.bal)d.bal=x.bal;if(x.bal||!d.orders)d.orders=x.orders;d.roles=x.roles;
    var after={};d.lines.forEach(function(l){if(l.st!=="sold")after[l.sym]=(after[l.sym]||0)+l.qty});
    var ch=[];Object.keys(after).concat(Object.keys(before)).forEach(function(s){if(ch.some(function(c){return c.s===s}))return;var a=after[s]||0,b=before[s]||0;if(Math.abs(a-b)>1e-9)ch.push({s:s,b:b,a:a})});
    d.file={name:meta.name||"",mod:meta.mod||0,hash:meta.hash,at:Date.now(),lines:x.lines.length,changes:ch,waiting:waiting.length};
    rep=d.file});
  return rep}
function hashOf(u8){return crc32(u8)+":"+u8.length}
function fromB64(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function importBytes(u8,meta,force){
  meta=meta||{};var h=hashOf(u8);load();
  if(!force&&D.file&&D.file.hash===h)return Promise.resolve(null);
  meta.hash=h;
  return readBook(u8).then(parse).then(function(x){var r=apply(x,meta);load();SYMS=[];D.lines.forEach(function(l){if(SYMS.indexOf(l.sym)<0)SYMS.push(l.sym)});return r})}
function changesText(r){if(!r)return"";var c=r.changes||[];
  return c.length?c.slice(0,6).map(function(x){return x.s+" "+qty(x.b)+" → "+qty(x.a)}).join(" · ")+(c.length>6?" …":""):"aucune quantité changée"}
var syncing=null;
/* the linked file, read again: imported only when it changed */
window.rsSync=function(quiet){
  if(syncing)return syncing;
  if(!(window.Android&&typeof Android.linkedFile==="function"&&Android.hasLinked&&Android.hasLinked()))return Promise.resolve(null);
  var j;try{j=JSON.parse(Android.linkedFile())}catch(e){j=null}
  if(!j||!j.ok){mut(function(d){d.fileErr=Date.now()});return Promise.resolve(null)}
  syncing=importBytes(fromB64(j.b64),{name:j.name,mod:j.mod},false).then(function(r){syncing=null;
    if(r){if(!quiet&&!BG){toast("Fichier Excel importé : "+changesText(r));render()}else if(BG&&r.changes&&r.changes.length){try{Android.notify("Radar Spot · fichier Excel","Portefeuille mis à jour : "+changesText(r),"rsfile")}catch(e){}}}
    return r},function(e){syncing=null;if(!quiet)toast("Fichier non lu : "+(e&&e.message||"format inconnu"));return null});
  return syncing};
window.rsLinked=function(ok){if(!ok){toast("Aucun fichier lié.");return}toast("Fichier lié : lecture…");
  load();if(D.file)mut(function(d){d.file.hash=""});window.rsSync(false).then(function(r){if(!r)render()})};
window.rsOpened=function(){var b="";try{b=Android.openedFile()}catch(e){}if(!b)return;
  importBytes(fromB64(b),{name:"fichier ouvert"},true).then(function(r){toast("Fichier Excel importé : "+changesText(r));stack=[];view="home";render()},function(e){toast("Fichier non lu : "+(e&&e.message||"format inconnu"))})};
/* the background check reads the file first */
var bg0=window.bgScan;
window.bgScan=function(){var p=window.rsSync(true);(p&&p.then?p:Promise.resolve()).then(function(){bg0()},function(){bg0()})};
window.RS={importBytes:importBytes,readBook:readBook,parse:parse,changesText:changesText};

/* ---------- Balance cash Krypton : le capital investi en crypto face aux stablecoins, et la répartition du cash libre selon le comité ---------- */
function newBal(){return{st:[{p:"Binance",c:"USDT",f:0,l:0},{p:"OKX",c:"USDT",f:0,l:0}],pend:0,btc:410,allow:{}}}
function balData(){load();var b=D.bal||newBal();
  var free=0,lock=0;b.st.forEach(function(x){free+=+x.f||0;lock+=+x.l||0});var B=free+lock;
  var rows=SYMS.map(function(s){var x=coinStats(s);return{s:s,role:(D.roles||{})[s]||"",cap:x.cost,val:x.val||0,ok:b.allow[s]===true}}).filter(function(r){return r.cap>0});
  var A=rows.reduce(function(z,r){return z+r.cap},0),V=rows.reduce(function(z,r){return z+r.val},0);
  var btc=rows.filter(function(r){return r.s==="BTC"})[0],btcVal=btc?btc.val:0,cap20=Math.max(0,0.2*(V+free)-btcVal),btcKeep=btc&&btc.ok?Math.max(0,Math.min(+b.btc||0,cap20,free)):0;
  var oui=rows.filter(function(r){return r.ok&&r.s!=="BTC"}),capOui=oui.reduce(function(z,r){return z+r.cap},0);
  rows.forEach(function(r){r.w=A?r.cap/A:0;r.pro=A?free*r.cap/A:0;r.inv=r.s==="BTC"?btcKeep:r.ok&&capOui?(free-btcKeep)*r.cap/capOui:0;r.part=free?r.inv/free:0;r.pl=r.cap?r.val/r.cap-1:0});
  return{b:b,free:free,lock:lock,B:B,A:A,V:V,rows:rows,cap20:cap20,btcKeep:btcKeep,pend:+b.pend||0}}
function pc(v,d){return isFinite(v)?fr(v*100,d==null?1:d)+" %":"–"}
function xx(v){return isFinite(v)&&v>0?fr(v,2)+"x":"–"}
function vBal(){var z=balData(),b=z.b,s="";
  if(b.seed||!D.bal)s+='<div class="hbox">Tes montants en stablecoins viennent de ton fichier Excel : lie-le dans Réglages (ou saisis-les plus bas).</div>';
  s+='<section class="hero"><div class="lbl">Cash en stablecoins</div><div class="big">'+usd(z.B,0)+'</div><div class="row"><span>libre <b>'+usd(z.free,0)+"</b></span><span>dans des ordres <b>"+usd(z.lock,0)+"</b></span>"+(z.pend?'<span class="sub">+ '+usd(z.pend,0)+" pas encore transférés</span>":"")+"</div>"
    +'<div class="gauge"><i class="v" style="width:'+(z.A+z.B?z.A/(z.A+z.B)*100:0).toFixed(1)+'%"></i><i class="c" style="width:'+(z.A+z.B?z.B/(z.A+z.B)*100:0).toFixed(1)+'%"></i></div>'
    +'<div class="leg"><span><i style="background:var(--blue)"></i>Capital crypto '+usd(z.A,0)+'</span><span><i style="background:var(--pos)"></i>Cash '+usd(z.B,0)+"</span></div></section>";
  s+='<div class="kpis"><div><b>'+pc(z.B/(z.A+z.B))+"</b><span>cash dans le total engagé</span></div><div><b>"+xx(z.B/z.A)+"</b><span>cash / capital</span></div><div><b>"+pc(z.B/(z.V+z.B))+"</b><span>cash dans la valeur du jour</span></div></div>";
  s+='<div class="kpis"><div><b>'+usd(z.A+z.B,0)+"</b><span>total engagé</span></div><div><b>"+usd(z.V,0)+"</b><span>valeur des cryptos</span></div><div><b>"+xx((z.B+z.pend)/z.A)+"</b><span>cash total / capital</span></div></div>";
  s+='<h3 style="margin:16px 2px 4px;font-size:16px">Répartition du cash libre ('+usd(z.free,0)+')</h3><div class="sub">Règles du comité : BTC d\'abord ('+usd(+b.btc||0,0)+" proposés, plafond de 20 % du portefeuille : encore "+usd(z.cap20,0)+" possibles), puis le reste au prorata du capital des cryptos « Oui ». Touche Oui ou Non pour changer.</div>";
  s+='<div class="card"><div class="scroll"><table><thead><tr><th>Crypto</th><th>Capital</th><th>Poids</th><th>Valeur</th><th>Renfort</th><th>Comité</th><th>Part</th></tr></thead><tbody>'
    +z.rows.slice().sort(function(a,c){return c.inv-a.inv||c.cap-a.cap}).map(function(r){return"<tr><td><b>"+esc(r.s)+'</b><br><span class="sub">'+esc(r.role)+"</span></td><td>"+usd(r.cap,0)+"</td><td>"+pc(r.w,0)+'</td><td class="'+(r.pl>=0?"pos":"neg")+'">'+usd(r.val,0)+'</td><td><button type="button" class="st '+(r.ok?"hit":"")+'" data-allow="'+esc(r.s)+'">'+(r.ok?"Oui":"Non")+"</button></td><td><b>"+(r.inv?usd(r.inv,0):"–")+"</b></td><td>"+(r.inv?pc(r.part,0):"–")+"</td></tr>"}).join("")
    +"</tbody></table></div></div>";
  s+='<details class="grp"><summary><span><b>Cash face à chaque crypto</b></span><span class="sub">ratios</span></summary><div class="body"><div class="scroll"><table><thead><tr><th>Crypto</th><th>Cash / capital</th><th>Capital / cash</th><th>Cash / valeur</th><th>Au prorata</th></tr></thead><tbody>'
    +z.rows.map(function(r){return"<tr><td>"+esc(r.s)+"</td><td>"+xx(z.B/r.cap)+"</td><td>"+xx(r.cap/z.B)+"</td><td>"+xx(r.val?z.B/r.val:NaN)+"</td><td>"+usd(r.pro,0)+"</td></tr>"}).join("")
    +'</tbody></table></div><div class="sub">0,50x : ton cash vaut la moitié de ce que tu as mis dans la crypto ; 2,00x : deux fois plus. « Au prorata » : le cash libre réparti sur toutes les cryptos selon leur capital.</div></div></details>';
  s+='<h3 style="margin:16px 2px 4px;font-size:16px">Stablecoins par plateforme</h3><form id="fbal">'+b.st.map(function(x,i){return'<div class="ln" style="display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:8px;align-items:center"><span><b>'+esc(x.p)+"</b> "+esc(x.c)+'</span><input style="width:100%;min-width:0;box-sizing:border-box" data-bf="'+i+'" inputmode="decimal" value="'+fr(x.f,2).replace(/\s/g,"")+'" aria-label="Libre"><input style="width:100%;min-width:0;box-sizing:border-box" data-bl="'+i+'" inputmode="decimal" value="'+fr(x.l,2).replace(/\s/g,"")+'" aria-label="Dans des ordres"></div>'}).join("")
    +'<div class="sub" style="text-align:right">libre · dans des ordres</div><div class="two"><div class="f"><label>Pas encore transféré ($)</label><input id="bal-pend" inputmode="decimal" value="'+fr(z.pend,2).replace(/\s/g,"")+'"></div><div class="f"><label>BTC proposé par le comité ($)</label><input id="bal-btc" inputmode="decimal" value="'+fr(+b.btc||0,2).replace(/\s/g,"")+'"></div></div>'
    +'<button type="submit" class="btn ghost">Enregistrer les soldes</button></form>';
  var O=(D.orders||[]).filter(function(o){return/attente/i.test(o.st)});
  if(O.length)s+='<h3 style="margin:16px 2px 4px;font-size:16px">Ordres d\'achat en attente</h3><div class="card">'+O.map(function(o){var p=D.px[o.sym],dd=isFinite(p)?(p/o.px-1)*100:null;return'<div class="tx-it"><span class="ic buy">A</span><span>'+qty(o.q)+" "+esc(o.sym)+" à "+px(o.px)+'<br><span class="sub">'+dfr(o.d)+(dd!==null?" · prix du jour "+(dd>=0?fr(dd,1)+" % au-dessus":"sous l'ordre"):"")+"</span></span><b>"+usd(o.q*o.px)+"</b></div>"}).join("")+"</div>";
  s+='<div class="sub">'+(D.file&&D.file.at?"Chiffres repris de ton fichier Excel (feuille Balance cash Krypton) le "+hm(D.file.at)+". Tes modifications ici restent jusqu'à la prochaine version du fichier.":"Saisis tes soldes, ou lie ton fichier Excel dans les Réglages.")+" Ce n'est pas un conseil financier.</div>";
  return s}
document.addEventListener("click",function(e){var t=e.target;if(!t.closest)return;var b;
  if((b=t.closest("[data-allow]"))){var sy=b.dataset.allow;mut(function(d){d.bal=d.bal||newBal();d.bal.allow[sy]=!d.bal.allow[sy]});render();return}
  if(t.closest("#x-link")){if(window.Android&&Android.pickExcel)Android.pickExcel();else $("x-file").click();return}
  if(t.closest("#x-sync")){load();if(D.file)mut(function(d){d.file.hash=""});var p=window.rsSync(false);if(p&&p.then)p.then(function(r){if(!r)toast("Fichier relu : rien de nouveau.")});return}
  if(t.closest("#x-unlink")){try{Android.unlink()}catch(x){}toast("Fichier délié : l'appli garde les dernières données.");render();return}});
document.addEventListener("change",function(e){var t=e.target;if(t.id==="x-file"&&t.files&&t.files[0]){var f=t.files[0];f.arrayBuffer().then(function(a){return importBytes(new Uint8Array(a),{name:f.name,mod:f.lastModified},true)}).then(function(r){toast("Fichier Excel importé : "+changesText(r));render()},function(x){toast("Fichier non lu : "+(x&&x.message||"format inconnu"))})}});
document.addEventListener("submit",function(e){if(e.target.id!=="fbal")return;e.preventDefault();e.stopImmediatePropagation();
  mut(function(d){d.bal=d.bal||newBal();d.bal.st.forEach(function(x,i){var f=num(document.querySelector('[data-bf="'+i+'"]').value),l=num(document.querySelector('[data-bl="'+i+'"]').value);if(f>=0)x.f=f;if(l>=0)x.l=l});
    var pd=num($("bal-pend").value),bt=num($("bal-btc").value);if(pd>=0)d.bal.pend=pd;if(bt>=0)d.bal.btc=bt});toast("Soldes enregistrés.");render()},true);
/* the card of the settings */
window.rsFileCard=function(){var f=D.file,lk=window.Android&&Android.hasLinked&&Android.hasLinked();
  return'<div class="card"><b>Ton fichier Excel</b><div class="sub">'+(lk?"Lié"+(f&&f.name?" : "+esc(f.name):"")+". L'appli le relit à chaque ouverture et à chaque contrôle en arrière-plan, et reprend tout dès qu'il change.":"Lie ton fichier « Dashboard Portefeuille CRPT » (sur le téléphone ou dans Google Drive) : l'appli reprendra toute seule chaque nouvelle version. Tu peux aussi l'ouvrir avec Radar Spot depuis Drive, Gmail ou tes fichiers.")
    +(f&&f.at?"<br>Dernier import : "+hm(f.at)+" · "+f.lines+" lignes · "+esc(changesText(f))+(f.waiting?" · "+f.waiting+" achat(s) saisi(s) dans l'appli pas encore dans le fichier":""):"")+"</div>"
    +'<button type="button" class="btn small" id="x-link">'+(lk?"Changer de fichier":"Lier mon fichier Excel")+"</button>"+(lk?'<button type="button" class="btn small ghost" id="x-sync">Relire maintenant</button><button type="button" class="btn small ghost" id="x-unlink">Délier</button>':"")
    +'<input type="file" id="x-file" accept=".xlsx" hidden></div>'};
if(window.MK){MK.views.bal=vBal;MK.titles.bal="Balance cash"}
window.RS.bal=balData;
/* the file as it was when this version was built (16/12/2026): applied once, so the app starts from the real quantities even before a file is linked */
if(window.RS_SEED&&!window.RS_TEST_NOSEED){load();if(!D.file||D.file.seed<RS_SEED.v){var sr=apply(RS_SEED.x,{name:RS_SEED.name,mod:RS_SEED.mod,hash:"seed"});mut(function(d){d.file.seed=RS_SEED.v});load();SYMS=[];D.lines.forEach(function(l){if(SYMS.indexOf(l.sym)<0)SYMS.push(l.sym)});}}
if(!BG&&view==="home")render();
})();
