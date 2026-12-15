/* ---------- Radar Spot · Marché et outils (15/12/2026). Repris de Radar Trades sans rien de ce qui touche aux futures : pas de scanner,
   de levier, de shorts, de funding, de liquidations ni de compte Binance. Données publiques seulement : Binance Spot (prix et bougies),
   CoinGecko, DefiLlama, taux Earn publics d'OKX, cinq flux d'actualités et l'indice peur et avidité ---------- */
(function(){
"use strict";
/* the formats of Radar Trades, kept local: the portfolio's px() and usd() add a dollar sign, these do not */
function fr(v,d){return Number(v).toLocaleString("fr-FR",{minimumFractionDigits:d,maximumFractionDigits:d})}
function px(p){var a=Math.abs(p);return fr(p,a>=1000?1:a>=100?2:a>=1?3:a>=0.01?5:7)}
function sgn(v,d){return(v>=0?"+":"−")+fr(Math.abs(v),d)}
function money(v){return v>=1e9?fr(v/1e9,v>=1e11?0:1)+" Md$":v>=1e6?fr(v/1e6,0)+" M$":fr(v/1e3,0)+" k$"}
function usd0(v){return(Math.abs(v)>=100?fr(v,0):fr(v,2))+" $"}
function q4(v){return fr(v,v>=100?0:v>=1?2:v>=0.01?4:6)}
function hhmm(t){return new Date(t).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})}
function when(ts){var d=new Date(ts);return d.toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"})+" "+hhmm(ts)}
var nul=function(){return null};

/* ---------- indicators ---------- */
function closes(k){var o=new Array(k.length);for(var i=0;i<k.length;i++)o[i]=k[i].c;return o}
function ema(v,n){var k=2/(n+1),e=v[0],o=[e];for(var i=1;i<v.length;i++){e=v[i]*k+e*(1-k);o.push(e)}return o}
function smaS(v,n){var o=[],s=0;for(var i=0;i<v.length;i++){s+=v[i];if(i>=n)s-=v[i-n];o.push(i>=n-1?s/n:null)}return o}
function bias(k){var c=closes(k),e20=ema(c,20),e50=ema(c,50),p=c[c.length-1],a=e20[e20.length-1],b=e50[e50.length-1];
  if(p>b&&a>b)return 1;if(p<b&&a<b)return -1;return 0}

/* ---------- Binance Spot, public data relayed by the app ---------- */
var PAGE={net:"Pas de connexion à Binance. Vérifie ton réseau puis réessaie.",rate:"Les sources limitent les requêtes pour l'instant. Attends une minute avant de réessayer.",
  geo:"Binance refuse l'accès depuis cette connexion (restriction réseau ou pays).",http:"Une source a renvoyé une erreur. Réessaie dans une minute."};
function why(e){return PAGE[e&&e.code]||"La lecture a échoué. Réessaie."}
function wait(ms){return new Promise(function(ok){setTimeout(ok,ms)})}
function get(path,retried){
  return fetch("/api/v3/"+path).then(function(r){
    if(r.status===429||r.status===418)throw{code:"rate"};
    if(r.status===451||r.status===403)throw{code:"geo"};
    if(r.status===502)throw{code:"net"};
    if(!r.ok)throw{code:"http"};
    return r.json()},function(){throw{code:"net"}})
  .catch(function(e){if(e&&e.code==="net"&&!retried)return wait(900).then(function(){return get(path,true)});throw e})}
function klines(sym,interval,limit,min){
  return get("klines?symbol="+encodeURIComponent(sym)+"&interval="+interval+"&limit="+limit).then(function(p){
    if(!Array.isArray(p)||p.length<min)throw{code:"short"};
    return p.map(function(k){return{t:+k[0],o:+k[1],h:+k[2],l:+k[3],c:+k[4],q:+k[7]}})})}
function cg(path){return fetch("/cg/"+path).then(function(r){if(r.status===429)throw{code:"rate"};if(!r.ok)throw{code:"http"};return r.json()})}
function fngGet(){return fetch("/fng").then(function(r){if(!r.ok)throw 0;return r.json()})}
/* run fn over items with n workers; stops on a rate limit or after 12 failures in a row */
function pool(items,n,fn,tick){
  var q=items.slice(),out=[],streak=0,stop=false,done=0;
  function worker(){
    if(stop||!q.length)return Promise.resolve();
    var it=q.shift();
    return fn(it).then(function(r){streak=0;out.push(r)},function(e){
        if(e&&e.code==="short")return;
        streak++;if(streak>=12||(e&&(e.code==="rate"||e.code==="geo")))stop=true})
      .then(function(){done++;if(tick)tick(done,items.length);return worker()})}
  var ws=[];for(var i=0;i<n;i++)ws.push(worker());
  return Promise.all(ws).then(function(){return{out:out,stopped:stop}})}
/* stablecoins, wrapped and staked versions, gold, fiat and leveraged tokens: not cryptos for the market's breadth */
var STABLE={USDT:1,USDC:1,FDUSD:1,BUSD:1,TUSD:1,DAI:1,USDP:1,USD1:1,USDE:1,EUR:1,EURI:1,AEUR:1,TRY:1,BRL:1,ARS:1,PLN:1,ZAR:1,JPY:1,MXN:1,UAH:1,RON:1,COP:1,CZK:1,IDR:1,BFUSD:1,XUSD:1,RLUSD:1,PYUSD:1};
var NOTALT={};("WBTC,WETH,STETH,WSTETH,WBETH,BETH,CBBTC,CBETH,RETH,WEETH,EETH,BNSOL,JITOSOL,MSOL,BTCB,TBTC,SOLVBTC,LBTC,METH,EZETH,RSETH,WBNB,SUSDE,SUSDS,USDE,USDS,USD1,PYUSD,FDUSD,TUSD,USDP,DAI,USDD,USDG,RLUSD,GHO,USDF,FRAX,USDX,USD0,EURC,USDY,USYC,BUIDL,USTB,BFUSD,USDT0,USDTB,XAUT,PAXG,USDC,BUSD").split(",").forEach(function(x){NOTALT[x]=1});
function spotPairs(t24){
  return(Array.isArray(t24)?t24:[]).filter(function(t){var s=String(t.symbol||""),b=s.slice(0,-4);
    return/USDT$/.test(s)&&b&&!STABLE[b]&&!NOTALT[b]&&!/(UP|DOWN|BULL|BEAR)$/.test(b)&&+t.lastPrice>0&&+t.count>0})}

/* ---------- market trend and crypto cycle ----------
   Trend score, -100 to +100: Bitcoin daily trend 30, Bitcoin above its 21-week average 25, Ether daily trend 15,
   share of the 40 most traded spot coins in a daily uptrend minus those in a downtrend 30 */
var MKT=null,mktP=null,mktErr="",mktBusy=false;
try{var mk0=JSON.parse(localStorage.getItem("rs-market")||"null");if(mk0&&mk0.v===1)MKT=mk0}catch(e){}
var HALV=[Date.UTC(2012,10,28),Date.UTC(2016,6,9),Date.UTC(2020,4,11),Date.UTC(2024,3,20)],NEXTH=Date.UTC(2028,3,15),MONTH=30.44*864e5;
function mktLabel(sc){return sc>=40?"Haussière":sc>=15?"Plutôt haussière":sc>-15?"Neutre":sc>-40?"Plutôt baissière":"Baissière"}
function marketState(force){
  if(!force&&MKT&&Date.now()-MKT.at<15*60e3)return Promise.resolve(MKT);
  if(mktP)return mktP;
  mktP=Promise.all([klines("BTCUSDT","1d",400,200),klines("BTCUSDT","1w",400,60),klines("ETHUSDT","1d",400,60).catch(nul),
      get("ticker/24hr").catch(nul),cg("global").catch(nul),fngGet().catch(nul)]).then(function(a){
    var top=spotPairs(a[3]).sort(function(x,y){return(+y.quoteVolume||0)-(+x.quoteVolume||0)}).slice(0,40);
    return pool(top,6,function(t){return klines(t.symbol,"1d",400,60).then(function(k){return{sym:t.symbol,k:k}})}).then(function(p){return mktModel(a,p.out,top)})
  }).then(function(m){MKT=m;mktP=null;mktErr="";try{localStorage.setItem("rs-market",JSON.stringify(m))}catch(e){}return m},
    function(e){mktP=null;mktErr=why(e);throw e});
  return mktP}
function mktModel(a,coins,top){
  var d=a[0],w=a[1],nd=d.length,nw=w.length,price=d[nd-1].c,dc=closes(d),wc=closes(w),m={v:1,at:Date.now(),price:price};
  var e21=ema(wc,21),s50=smaS(wc,50),s200=smaS(wc,200),e21up=e21[nw-1]>e21[Math.max(0,nw-5)];
  m.btcD=bias(d.slice(-90));m.btcW=price>e21[nw-1]?1:-1;m.ethD=a[2]?bias(a[2].slice(-90)):0;
  var ser=[];
  for(var back=89;back>=0;back--){var s=0,n=0;coins.forEach(function(c){var k=c.k,end=k.length-back;if(end<60)return;s+=bias(k.slice(Math.max(0,end-90),end));n++});ser.push(n?s/n:0)}
  var up=0,dn=0;coins.forEach(function(c){var b=bias(c.k.slice(-90));if(b>0)up++;else if(b<0)dn++});
  m.breadth={now:ser[ser.length-1],series:ser,up:up,dn:dn,n:coins.length};
  m.score=Math.round(30*m.btcD+25*m.btcW+15*m.ethD+30*m.breadth.now);
  m.label=mktLabel(m.score);m.side=m.score>=15?1:m.score<=-15?-1:0;
  var ch=function(k,n){var L=k?k.length:0;return L>n?k[L-1].c/k[L-1-n].c*100-100:null},cl=function(v){return Math.max(-1,Math.min(1,v))};
  var span=function(n,bf,ef){var b=ch(d,n),e=ch(a[2],n),u=0,c=0;
    coins.forEach(function(x){var v=ch(x.k,n);if(v===null)return;c++;if(v>0)u++});
    var sc=Math.round(40*cl((b||0)/bf)+20*cl((e||0)/ef)+40*(c?(u/c-0.5)*2:0));
    return{days:n,score:sc,k:sc>=15?1:sc<=-15?-1:0,b:b,e:e,up:u,n:c}};
  m.d1=span(1,2.5,3.5);m.st=span(7,5,7);m.mo=span(30,12,15);m.q=span(90,25,30);m.y=span(365,60,80);
  var e50d=ema(closes(d.slice(-90)),50);m.flip=e50d[e50d.length-1];
  var chg=top.map(function(t){return+t.priceChangePercent}).filter(function(v){return isFinite(v)});
  m.adv=chg.length?chg.filter(function(v){return v>0}).length/chg.length*100:null;
  var g=a[4]&&a[4].data;m.dom=g&&g.market_cap_percentage&&isFinite(+g.market_cap_percentage.btc)?+g.market_cap_percentage.btc:null;
  m.cap24=g&&isFinite(+g.market_cap_change_percentage_24h_usd)?+g.market_cap_change_percentage_24h_usd:null;
  var f=a[5]&&Array.isArray(a[5].data)?a[5].data:[];
  m.fng=f.length?{v:+f[0].value,c:f[0].value_classification,w:f[7]?+f[7].value:null,mo:f[29]?+f[29].value:null}:null;
  var e20=ema(dc,20),e50=ema(dc,50);m.day=[];for(var i=Math.max(0,nd-120);i<nd;i++)m.day.push([d[i].t,dc[i],e20[i],e50[i]]);
  m.week=[];for(i=0;i<nw;i++)m.week.push([w[i].t,wc[i],e21[i],s50[i],s200[i]]);
  var ath=0,athT=0;w.forEach(function(k){if(k.h>ath){ath=k.h;athT=k.t}});d.forEach(function(k){if(k.h>ath){ath=k.h;athT=k.t}});
  var last=HALV[HALV.length-1],s200d=nd>=200?smaS(dc,200)[nd-1]:null,s111=nd>=111?smaS(dc,111)[nd-1]:null,s350=nd>=350?smaS(dc,350)[nd-1]:null;
  var c={ath:ath,athT:athT,dd:(price/ath-1)*100,mo:(Date.now()-last)/MONTH,moAth:(athT-last)/MONTH,e21:e21[nw-1],e21up:e21up,s50:s50[nw-1],s200:s200[nw-1],
    mayer:s200d?price/s200d:null,pi:s111&&s350?s111/(2*s350):null,r200:s200[nw-1]?price/s200[nw-1]:null};
  var bull=price>c.e21&&c.e21up&&c.s50!==null&&price>c.s50,bear=price<c.e21&&!c.e21up&&c.s50!==null&&price<c.s50;
  c.regime=bull?"Bull market":bear?"Bear market":price>c.e21?"Transition haussière":"Transition baissière";
  c.k=bull?"up":bear?"dn":"mid";
  var mo=c.mo;c.phase=mo<6?"Début de cycle, juste après le halving":mo<12?"Hausse d'après-halving":mo<18?"Fenêtre historique des sommets":mo<30?"Phase baissière historique":mo<42?"Zone historique des creux":"Approche du prochain halving";
  m.cyc=c;return m}
function loadMkt(force){
  if(view==="cyc")loadAlt(force);
  if(mktBusy)return;mktBusy=true;paint();
  marketState(force).then(function(){mktBusy=false;paint()},function(){mktBusy=false;paint()})}

/* ---------- altcoin season: the 50 biggest altcoins against Bitcoin over 90 days, Bitcoin's share, ETH/BTC ---------- */
var ALT=null,altP=null,altErr="",altBusy=false;
try{var al0=JSON.parse(localStorage.getItem("rs-alt")||"null");if(al0&&al0.v===1)ALT=al0}catch(e){}
function altState(force){
  if(!force&&ALT&&Date.now()-ALT.at<3*36e5)return Promise.resolve(ALT);
  if(altP)return altP;
  altP=Promise.all([get("ticker/24hr"),cg("coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&price_change_percentage=7d,30d"),
      klines("BTCUSDT","1d",400,200),klines("ETHUSDT","1d",400,200).catch(nul)]).then(function(a){
    var by={},cgl=Array.isArray(a[1])?a[1]:[],coins=[];
    spotPairs(a[0]).forEach(function(t){by[t.symbol.slice(0,-4)]=t.symbol});
    cgl.forEach(function(c){
      var sy=String(c.symbol||"").toUpperCase(),c30=+c.price_change_percentage_30d_in_currency,c7=+c.price_change_percentage_7d_in_currency;
      if(coins.length>=50||sy==="BTC"||STABLE[sy]||NOTALT[sy])return;
      if(Math.abs(+c.current_price-1)<0.03&&Math.abs(c30)<2)return;
      if(Math.abs(c30)<1&&Math.abs(c7)<0.5)return;
      var full=by[sy];
      if(full&&!coins.some(function(x){return x.full===full}))coins.push({sym:sy,full:full})});
    if(coins.length<10)throw{code:"http"};
    return pool(coins,6,function(c){return klines(c.full,"1d",200,100).then(function(k){c.k=k;return c})}).then(function(p){return altModel(a,p.out,cgl)})
  }).then(function(m){ALT=m;altP=null;altErr="";try{localStorage.setItem("rs-alt",JSON.stringify(m))}catch(e){}return m},
    function(e){altP=null;altErr=e&&e.code==="short"?"Historique insuffisant pour calculer l'indice.":why(e);throw e});
  return altP}
function altModel(a,coins,cgl){
  var btc=a[2],nb=btc.length,m={v:1,at:Date.now()},ser=[];
  coins.forEach(function(c){var mp={};c.k.forEach(function(k){mp[k.t]=k.c});c.mp=mp});
  for(var i=Math.max(90,nb-90);i<nb;i++){
    var t=btc[i].t,t0=btc[i-90].t,rb=btc[i].c/btc[i-90].c-1,beat=0,cnt=0;
    coins.forEach(function(c){var x=c.mp[t],x0=c.mp[t0];if(!(x>0&&x0>0))return;cnt++;if(x/x0-1>rb)beat++});
    if(cnt>=10)ser.push([t,beat/cnt*100,cnt,beat])}
  if(!ser.length)throw{code:"short"};
  var last=ser[ser.length-1];m.idx=last[1];m.n=last[2];m.beat=last[3];m.series=ser.map(function(x){return[x[0],Math.round(x[1]*10)/10]});
  var tn=btc[nb-1].t,tp=btc[nb-91].t,rb9=btc[nb-1].c/btc[nb-91].c-1,rel=[];m.btc90=rb9*100;
  coins.forEach(function(c){var x=c.mp[tn],x0=c.mp[tp];if(x>0&&x0>0)rel.push([c.sym,Math.round(((x/x0)/(1+rb9)-1)*1000)/10])});
  rel.sort(function(x,y){return y[1]-x[1]});m.top=rel.slice(0,5);m.flop=rel.slice(-5).reverse();
  var T={n:0,d7:0,d30:0},B={n:0,d7:0,d30:0};
  cgl.forEach(function(c){var mc=+c.market_cap;if(!(mc>0))return;
    function ago(k){var ch=+c["price_change_percentage_"+k+"_in_currency"];return isFinite(ch)&&ch>-99?mc/(1+ch/100):mc}
    var v={n:mc,d7:ago("7d"),d30:ago("30d")};["n","d7","d30"].forEach(function(k){T[k]+=v[k];if(c.id==="bitcoin")B[k]+=v[k]})});
  m.dom=T.n&&B.n?{n:B.n/T.n*100,d7:B.d7/T.d7*100,d30:B.d30/T.d30*100}:null;
  var e=a[3];
  if(e){var et={},eb=[];e.forEach(function(k){et[k.t]=k.c});btc.forEach(function(k){if(et[k.t]>0)eb.push([k.t,et[k.t]/k.c])});
    var v=eb.map(function(x){return x[1]}),sm=smaS(v,50),ne=eb.length,from=Math.max(0,ne-365);
    if(ne>=100)m.eb={now:v[ne-1],ch90:(v[ne-1]/v[ne-91]-1)*100,sma:sm[ne-1],series:eb.slice(from).map(function(x,j){return[x[0],x[1],sm[from+j]]})}}
  return m}
function loadAlt(force){
  if(altBusy||(!force&&ALT&&Date.now()-ALT.at<3*36e5))return;
  altBusy=true;
  altState(force).then(function(){altBusy=false;if(view==="cyc")paint()},function(){altBusy=false;if(view==="cyc")paint()})}
function tfRows(list){var mx=0;list.forEach(function(r){mx=Math.max(mx,Math.abs(r[1]))});
  return list.map(function(r){var c=r[1]>=0?"pos":"neg";return'<div class="tfr"><b>'+esc(r[0])+'</b><span class="'+c+'">'+sgn(r[1],0)+' %</span><i class="'+c+'" style="width:'+(mx?Math.max(3,Math.abs(r[1])/mx*100):3).toFixed(0)+'%"></i></div>'}).join("")}
function mine(){return(typeof SYMS!=="undefined"?SYMS:[]).filter(function(s){return typeof coinStats!=="function"||coinStats(s).q>0})}
function altView(A,m){
  var h='<article class="card tr"><div class="trh"><span class="sym">Saison des altcoins</span><span class="sub" style="margin-left:auto">'+(altBusy?"Chargement…":A?"à "+hhmm(A.at):"")+"</span></div>";
  if(!A)return h+'<div class="sub">'+(altBusy?"Lecture des 50 plus grosses altcoins…":altErr?esc(altErr):"Appuie sur Actualiser.")+"</div></article>";
  var x=A.idx,k=x>=75?"alt":x<=25?"btc":"",s=[],ok=0,mid=0;
  h+='<div class="gbig '+k+'">'+(x>=75?"Saison des altcoins":x<=25?"Saison du Bitcoin":"Pas de saison marquée")+" <span>"+fr(x,0)+"/100</span></div>"
    +'<div class="agauge"><i style="left:'+Math.max(0,Math.min(100,x)).toFixed(1)+'%"></i></div><div class="agl"><span>Bitcoin</span><span style="left:25%">25</span><span style="left:75%">75</span><span>Altcoins</span></div>'
    +'<div class="sub">'+A.beat+" des "+A.n+" plus grosses altcoins font mieux que le Bitcoin sur 90 jours"+(x>25&&x<75?(x>=50?" : les altcoins prennent un léger avantage.":" : le Bitcoin garde l'avantage."):".")+"</div>";
  function sig(st,t){s.push({k:st,t:t});if(st==="ok")ok++;if(st==="mid")mid++}
  sig(x>=75?"ok":x>=50?"mid":"no","Indice à "+fr(x,0)+" : une saison des altcoins commence à 75");
  var D0=A.dom,dn=m&&m.dom!==null&&m.dom!==undefined?m.dom:D0&&D0.n;
  if(D0){var d30=D0.n-D0.d30;sig(d30<=-1?"ok":d30>=1?"no":"mid","Part du Bitcoin"+(dn?" à "+fr(dn,1)+" %":"")+(Math.abs(d30)<0.1?", stable sur 30 jours":", "+(d30<0?"en baisse":"en hausse")+" de "+fr(Math.abs(d30),1)+" point sur 30 jours"))}
  if(A.eb){var e=A.eb,up=e.now>e.sma;sig(up&&e.ch90>0?"ok":up||e.ch90>0?"mid":"no","ETH/BTC "+(e.ch90>=0?"en hausse":"en baisse")+" de "+fr(Math.abs(e.ch90),0)+" % sur 90 jours, "+(up?"au-dessus":"en dessous")+" de sa moyenne 50 jours")}
  var c=m&&m.cyc;if(c)sig(c.k==="up"?"ok":c.k==="dn"?"no":"mid","Bitcoin "+(c.k==="up"?"en bull market":c.k==="dn"?"en bear market":"en transition")+" : les saisons des altcoins de 2018 et 2021 sont venues après une forte hausse du Bitcoin");
  var sc=ok+mid/2,no=s.length-ok-mid,concl=x>=75?"Saison des altcoins en cours. Par le passé, ces phases ont été courtes et se sont terminées brutalement : c'est le moment où ton plan de sortie travaille."
    :ok>=2&&sc>=2.5?"Les conditions d'une saison des altcoins se mettent en place, l'indice ne l'a pas encore confirmée."
    :sc>=1.5?"Signaux partagés : rien ne confirme encore une saison des altcoins."
    :"Pas de saison des altcoins en vue : l'argent reste plutôt sur le Bitcoin.";
  h+='<div class="side">'+concl+'</div><div class="sub">'+[[ok,"favorable","favorables"],[mid,"mitigé","mitigés"],[no,"contraire","contraires"]].filter(function(z){return z[0]}).map(function(z){return z[0]+" "+(z[0]>1?z[2]:z[1])}).join(" · ")+" sur "+s.length+' signaux</div><ul class="why">'+s.map(function(w){return'<li class="'+(w.k==="ok"?"":w.k)+'">'+esc(w.t)+"</li>"}).join("")+"</ul>"
    +'<div><div class="cap">Indice sur 90 jours</div><canvas id="alt-cv" class="mcv" aria-label="Indice de saison des altcoins sur 90 jours"></canvas></div>';
  if(A.top&&A.top.length)h+='<div class="tf"><div><div class="cap">Mieux que BTC, 90 j</div>'+tfRows(A.top)+'</div><div><div class="cap">Moins bien que BTC</div>'+tfRows(A.flop)+"</div></div>";
  if(A.eb)h+='<div><div class="cap">ETH/BTC sur un an · moyenne 50 jours en jaune</div><canvas id="eb-cv" class="mcv" aria-label="Ratio ETH/BTC sur un an"></canvas></div>';
  return h+'<div class="sub">Indice calculé par l\'appli, sur le modèle de l\'« altcoin season index » : part des 50 plus grosses altcoins cotées en spot sur Binance (stablecoins et jetons adossés exclus) qui ont fait mieux que le Bitcoin sur 90 jours. La variation de la part du Bitcoin est estimée à partir des 100 plus grosses cryptos de CoinGecko.</div></article>'}
function dir3(v,a,b){return v>0?'<b class="pos">▲ '+a+"</b>":v<0?'<b class="neg">▼ '+b+"</b>":"<b>– neutre</b>"}
function fngFr(c){return({"Extreme Fear":"Peur extrême","Fear":"Peur","Neutral":"Neutre","Greed":"Avidité","Extreme Greed":"Avidité extrême"})[c]||c}
function mktHead(t){var m=MKT;return'<div class="trh"><span class="sub">'+(mktBusy?"Chargement…":m?"Données de "+when(m.at):"")+'</span><button type="button" class="btn small ghost" data-mk="refresh" style="margin-left:auto">Actualiser</button></div>'
  +(mktErr&&!mktBusy&&m?'<div class="hbox warn">Mise à jour impossible : '+esc(mktErr)+" Données de "+when(m.at)+".</div>":"")}
function vMkt(){var m=MKT;if(!MKT||Date.now()-MKT.at>15*60e3)setTimeout(function(){loadMkt(false)},0);
  if(!m)return mktHead()+'<div class="empty">'+(mktBusy||!mktErr?"Lecture du marché…":esc(mktErr))+"</div>";
  return'<div class="mk">'+mktHead()+trendView(m)+"</div>"}
function vCyc(){var m=MKT;if(!MKT||Date.now()-MKT.at>15*60e3)setTimeout(function(){loadMkt(false)},0);else if(!ALT||Date.now()-ALT.at>3*36e5)setTimeout(function(){loadAlt(false)},0);
  if(!m)return mktHead()+'<div class="empty">'+(mktBusy||!mktErr?"Lecture du marché…":esc(mktErr))+"</div>";
  return'<div class="mk">'+mktHead()+cycView(m)+"</div>"}
/* spot only: the background trend says whether the context helps buying and holding, never which side to trade */
function trendView(m){
  var cls=m.score>=15?"pos":m.score<=-15?"neg":"",b=m.breadth;
  var h='<article class="card tr"><div class="cap">Tendance de fond · 1 à 5 mois</div><div class="gbig '+cls+'">'+m.label+' <span>'+sgn(m.score,0)+"</span></div>"
    +'<div class="gauge"><i style="left:'+((m.score+100)/2).toFixed(1)+'%"></i></div><div class="raill"><span>−100 baissière</span><span>neutre</span><span>haussière +100</span></div>'
    +'<div class="side '+(m.side>0?"up":m.side<0?"dn":"")+'">'+(m.side>0?"Contexte favorable : le marché porte tes cryptos":m.side<0?"Contexte défavorable : pas de précipitation pour renforcer":"Marché sans direction claire")+"</div>"
    +(m.flip&&m.btcD?'<div class="flip">Bitcoin 1J repasse neutre s\'il clôture '+(m.btcD>0?"sous":"au-dessus de")+" <b>≈ "+(m.flip>1000?fr(m.flip,0):px(m.flip))+" $</b> ("+sgn((m.flip/m.price-1)*100,1)+" %), sa moyenne 50 jours</div>":"")
    +'<div class="pil four"><div><span>Bitcoin 1J</span>'+dir3(m.btcD,"haussier","baissier")+"</div><div><span>Bitcoin hebdo</span>"+dir3(m.btcW,"au-dessus","en dessous")+'<small>de sa moyenne 21 semaines</small></div><div><span>Ether 1J</span>'+dir3(m.ethD,"haussier","baissier")
    +'</div><div><span>Largeur</span><b><em class="pos">▲ '+b.up+'</em> · <em class="neg">▼ '+b.dn+"</em></b><small>sur les "+b.n+" plus grosses cryptos, en 1J</small></div></div></article>";
  h+=spansView(m);
  h+='<article class="card tr"><div class="cap">Largeur du marché sur 90 jours : part des cryptos en hausse moins celles en baisse</div><canvas id="mkt-cv" class="mcv" aria-label="Largeur du marché sur 90 jours"></canvas></article>';
  var t=[];
  if(m.fng)t.push('<div><b class="'+(m.fng.v>=60?"pos":m.fng.v<=40?"neg":"")+'">'+m.fng.v+"/100</b><span>"+fngFr(m.fng.c)+'</span><div class="track fgt"><i style="left:'+m.fng.v+'%"></i></div></div>');
  if(m.adv!==null)t.push('<div><b class="'+(m.adv>=55?"pos":m.adv<=45?"neg":"")+'">'+fr(m.adv,0)+" %</b><span>des cryptos en hausse sur 24 h</span></div>");
  if(m.dom!==null)t.push("<div><b>"+fr(m.dom,1)+" %</b><span>part du Bitcoin</span></div>");
  if(m.cap24!==null)t.push('<div><b class="'+(m.cap24>=0?"pos":"neg")+'">'+sgn(m.cap24,1)+" %</b><span>capitalisation 24 h</span></div>");
  if(t.length)h+='<div class="funnel plain" style="grid-template-columns:repeat('+Math.min(2,t.length)+',minmax(0,1fr))">'+t.join("")+"</div>";
  var my=mine();if(my.length)h+=myCoinsMove(my);
  h+='<article class="card tr"><div class="cap">Bitcoin, 120 jours · moyennes 20 jours (jaune) et 50 jours (gris)</div><canvas id="mkt-btc" class="mcv" aria-label="Bitcoin sur 120 jours"></canvas></article>';
  return h+'<div class="sub">Un repère de contexte pour décider quand renforcer ou alléger, pas une prévision : la tendance décrit le marché, elle ne dit pas où il ira.</div>'}
/* the coins of the portfolio over the day and the week, from the prices the market reading already loaded */
var T24=null;
function myCoinsMove(my){
  if(!T24){get("ticker/24hr").then(function(a){T24={};(Array.isArray(a)?a:[]).forEach(function(t){T24[t.symbol]=+t.priceChangePercent});if(view==="mkt")paint()}).catch(function(){T24={}});return""}
  var rows=my.map(function(s){return[s,T24[s+"USDT"]]}).filter(function(r){return isFinite(r[1])}).sort(function(a,b){return b[1]-a[1]});
  if(!rows.length)return"";
  return'<article class="card tr"><div class="cap">Tes cryptos sur 24 h</div><div class="tf one">'+tfRows(rows)+"</div></article>"}
function pc2(v){return v===null||v===undefined?"<b>–</b>":'<b class="'+(v>=0?"pos":"neg")+'">'+(v>=1000?"×"+fr(1+v/100,0):sgn(v,v!==0&&Math.abs(v)<10?1:0)+" %")+"</b>"}
function spansView(m){
  var P=[[m.d1,"Aujourd'hui","24 h"],[m.st,"Semaine","7 j"],[m.mo,"Mois","30 j"],[m.q,"Trimestre","90 j"],[m.y,"Année","365 j"]].filter(function(x){return x[0]&&x[0].b!==undefined});
  if(!P.length)return"";
  var rows=P.map(function(x){var st=x[0],k=st.k>0?"pos":st.k<0?"neg":"";
    return'<div class="spr"><span><b>'+x[1]+"</b><small>"+x[2]+'</small></span><span class="'+k+'">'+(st.k>0?"▲ hausse":st.k<0?"▼ baisse":"– à plat")+"</span>"+pc2(st.b)+pc2(st.e)+"<span>"+st.up+"/"+st.n+"</span></div>"}).join("");
  var sh=m.d1&&m.st?(m.d1.k+m.st.k):0,mix=m.side>0&&sh<0?"Fond haussier mais la journée et la semaine baissent : correction en cours, ou début de cassure."
    :m.side<0&&sh>0?"Fond baissier mais la journée et la semaine montent : rebond en cours, ou début de retournement."
    :m.side&&m.q&&m.q.k===m.side&&m.y&&m.y.k===m.side?"90 jours et l'année vont dans le sens de la tendance de fond.":"";
  return'<article class="card tr"><div class="cap">Le marché sur chaque période</div><div class="spr hd"><span></span><span>Sens</span><span>BTC</span><span>ETH</span><span>Hausse</span></div>'+rows
    +(mix?'<div class="side">'+mix+"</div>":"")+'<div class="sub">« Hausse » : nombre des 40 cryptos les plus échangées en spot sur Binance en hausse sur la période.</div></article>'}
function cycDates(c){
  var H0=HALV[HALV.length-1],at=function(mo){return H0+mo*MONTH},dm=function(t){return new Date(t).toLocaleDateString("fr-FR",{month:"long",year:"numeric"})},now=Date.now();
  var P=[["c-a","Hausse d'après-halving",0,12],["c-t","Fenêtre des sommets",12,18],["c-b","Phase baissière",18,30],["c-l","Zone des creux",30,42],["c-p","Avant le prochain halving",42,(NEXTH-H0)/MONTH]];
  return'<div class="cap" style="margin-top:12px">Dates projetées de chaque phase</div>'+P.map(function(x){var a=at(x[2]),b=x[1]==="Avant le prochain halving"?NEXTH:at(x[3]),st=now>=b?"passée":now>=a?"en cours":"à venir",left=b-now;
    return'<div class="cyd'+(st==="en cours"?" on":st==="passée"?" past":"")+'"><i class="'+x[0]+'"></i><span><b>'+x[1]+"</b><small>"+dm(a)+" → "+dm(b)+"</small></span><span>"+(st==="en cours"?"<b>en cours</b><small>fin projetée dans "+(left>60*864e5?Math.round(left/MONTH)+" mois":Math.max(1,Math.round(left/864e5))+" jours")+"</small>":st)+"</span></div>"}).join("")
    +'<div class="sub">Projection au calendrier des cycles 2016 et 2020 (sommet 17 à 18 mois après le halving, creux environ 12 mois plus tard), à partir du halving du '+new Date(H0).toLocaleDateString("fr-FR")+". Repère historique, pas une prévision.</div>"}
function cycView(m){
  var c=m.cyc,mo=Math.min(47.9,c.mo),day=function(t){return new Date(t).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric"})};
  var calUp=c.mo<18||c.mo>=42,syn=c.k==="up"?(calUp?"Tendance des prix et calendrier du cycle concordent : marché haussier.":"Les prix montent alors que le calendrier historique place cette période en phase de baisse ou de creux : signaux contradictoires, prudence.")
    :c.k==="dn"?(calUp?"Les prix baissent en pleine fenêtre historique de hausse : signaux contradictoires.":"Tendance des prix et calendrier du cycle concordent : marché baissier.")
    :"Signaux mitigés : la tendance des prix hésite autour de ses moyennes longues.";
  var h='<article class="card tr"><div class="cap">Phase du marché</div><div class="gbig '+(c.k==="up"?"pos":c.k==="dn"?"neg":"")+'">'+c.regime+"</div>"
    +'<div class="sub">'+(c.k==="up"?"Bitcoin au-dessus de ses moyennes 21 et 50 semaines, la première en hausse.":c.k==="dn"?"Bitcoin sous ses moyennes 21 et 50 semaines, la première en baisse.":"Signaux partagés entre les moyennes 21 et 50 semaines.")+"</div>"
    +'<div class="cap" style="margin-top:6px">Position dans le cycle de 4 ans : '+fr(c.mo,0)+" mois après le halving d'avril 2024 · "+c.phase+"</div>"+'<div class="side '+(c.k==="up"&&calUp?"up":c.k==="dn"&&!calUp?"dn":"")+'" style="margin-top:2px">'+syn+"</div>"
    +'<div class="cyl"><i style="width:25%" class="c-a"></i><i style="width:12.5%" class="c-t"></i><i style="width:25%" class="c-b"></i><i style="width:25%" class="c-l"></i><i style="width:12.5%" class="c-p"></i>'
    +'<u class="hist" style="left:'+(17.3/48*100)+'%" title="Sommet 2017"></u><u class="hist" style="left:'+(18/48*100)+'%" title="Sommet 2021"></u>'
    +'<u class="hist lo" style="left:'+(29.2/48*100)+'%" title="Creux 2018"></u><u class="hist lo" style="left:'+(30.3/48*100)+'%" title="Creux 2022"></u>'
    +(c.moAth>=0&&c.moAth<48?'<u class="ath" style="left:'+(c.moAth/48*100)+'%"></u>':"")+'<b style="left:'+(mo/48*100).toFixed(1)+'%"></b></div>'
    +'<div class="cyll"><span>halving</span><span>12</span><span>18</span><span>30</span><span>42 mois</span></div>'
    +'<div class="legend2"><span><i class="c-a"></i>hausse</span><span><i class="c-t"></i>sommets</span><span><i class="c-b"></i>baisse</span><span><i class="c-l"></i>creux</span><span><i class="mk"></i>aujourd\'hui</span><span><i class="mk hist"></i>sommets et creux passés</span></div>'
    +cycDates(c)+'</article>';
  /* the committee's exit plan on the same calendar */
  var fg=typeof D!=="undefined"&&D&&D.fng;
  h+='<article class="card tr"><div class="cap">Ton plan de sortie et le cycle</div><div class="sub">Fin de cycle du plan : peur et avidité à 85 ou plus pendant 14 jours'+(fg&&fg.v!==null&&fg.v!==undefined?" (aujourd'hui "+fg.v+"/100"+(fg.run?", "+fg.run+" jour(s) de suite":"")+")":"")+". Date limite : 1er octobre 2029. Le calendrier historique place la fenêtre des sommets entre "+new Date(HALV[3]+12*MONTH).toLocaleDateString("fr-FR",{month:"long",year:"numeric"})+" et "+new Date(HALV[3]+18*MONTH).toLocaleDateString("fr-FR",{month:"long",year:"numeric"})+".</div></article>";
  h+=altView(ALT,m);
  var rows=[];
  function row(label,val,cls,txt){rows.push('<div class="ind"><span>'+label+'</span><b class="'+(cls||"")+'">'+val+'</b><small>'+txt+"</small></div>")}
  row("Record de Bitcoin",px(c.ath)+" $","",day(c.athT)+(c.moAth>=0?", "+fr(c.moAth,0)+" mois après le halving":""));
  row("Recul depuis le record",sgn(c.dd,0)+" %",c.dd<-50?"neg":c.dd>-15?"pos":"","les bear markets de 2018 et 2022 ont reculé de −84\u00a0% et −77\u00a0%");
  if(c.r200)row("Prix ÷ moyenne 200 semaines","×"+fr(c.r200,2),c.r200<1.2?"pos":c.r200>3?"neg":"","les creux de cycle passés se sont formés vers ×1");
  if(c.mayer)row("Multiple de Mayer",fr(c.mayer,2),c.mayer<0.8?"pos":c.mayer>2.4?"neg":"","prix ÷ moyenne 200 jours : sous 0,8 zone de creux, au-dessus de 2,4 surchauffe");
  if(c.pi)row("Indicateur Pi Cycle",fr(c.pi,2),c.pi>=0.95?"neg":"","le croisement à 1 a marqué les sommets de 2013, 2017 et 2021");
  if(m.fng)row("Peur et avidité",m.fng.v+" · "+fngFr(m.fng.c),m.fng.v<=25?"pos":m.fng.v>=75?"neg":"","la peur extrême accompagne souvent les creux, l'avidité extrême les sommets");
  h+='<article class="card tr"><div class="cap">Indicateurs de cycle</div>'+rows.join("")+"</article>";
  h+='<article class="card tr"><div class="cap">Bitcoin en hebdomadaire (échelle log) · moyennes 21 semaines (jaune), 50 semaines (gris), 200 semaines (bleu)</div><canvas id="cyc-cv" class="mcv tall" aria-label="Bitcoin hebdomadaire et ses moyennes longues"></canvas></article>';
  return h+'<div class="sub">Aux deux derniers cycles, le sommet est arrivé 17 à 18 mois après le halving et le creux environ 12 mois plus tard. Ce cycle de 4 ans ne repose que sur trois cycles complets : une régularité historique, pas une règle. Prochain halving estimé vers avril 2028.</div>'}
function tk(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim()}
function prep(id){var cv=$(id);if(!cv||!cv.clientWidth)return null;var W=cv.clientWidth,H=cv.clientHeight,dp=window.devicePixelRatio||1;cv.width=W*dp;cv.height=H*dp;var g=cv.getContext("2d");g.scale(dp,dp);g.clearRect(0,0,W,H);return{g:g,W:W,H:H}}
var MONO="500 10.5px ui-monospace,monospace";
function drawMkt(){
  var m=MKT;if(!m)return;
  var c=prep("mkt-cv");
  if(c){var g=c.g,s=m.breadth.series,n=s.length,AX=44,pw=c.W-AX,y=function(v){return c.H/2-v*(c.H/2-8)},bw=pw/n;
    g.strokeStyle=tk("--line");g.lineWidth=1;g.beginPath();g.moveTo(0,y(0));g.lineTo(pw,y(0));g.stroke();
    s.forEach(function(v,i){g.fillStyle=tk(v>=0?"--pos":"--neg");var y0=y(0),y1=y(v);g.fillRect(i*bw+bw*0.15,Math.min(y0,y1),bw*0.7,Math.max(1,Math.abs(y1-y0)))});
    g.font=MONO;g.fillStyle=tk("--mute");g.textBaseline="middle";
    g.fillText("+100 %",pw+4,y(1)+6);g.fillText("0",pw+4,y(0));g.fillText("−100 %",pw+4,y(-1)-6)}
  c=prep("mkt-btc");
  if(c){var gg=c.g,d=m.day,lo=Infinity,hi=-Infinity;d.forEach(function(r){[r[1],r[2],r[3]].forEach(function(v){if(v<lo)lo=v;if(v>hi)hi=v})});
    var pad=(hi-lo)*0.08||1;lo-=pad;hi+=pad;var AX2=64,pw2=c.W-AX2,yy=function(v){return c.H-6-(v-lo)/(hi-lo)*(c.H-12)},xx=function(i){return i/(d.length-1)*pw2};
    function ln(k,col,lw){gg.strokeStyle=col;gg.lineWidth=lw;gg.beginPath();d.forEach(function(r,i){if(i)gg.lineTo(xx(i),yy(r[k]));else gg.moveTo(xx(i),yy(r[k]))});gg.stroke()}
    ln(3,tk("--mute"),1.2);ln(2,tk("--acc"),1.4);ln(1,tk("--text"),1.8);
    gg.font=MONO;gg.fillStyle=tk("--mute");gg.textBaseline="middle";[lo+pad,(lo+hi)/2,hi-pad].forEach(function(v){gg.fillText(px(v),pw2+6,yy(v))})}
  c=prep("cyc-cv");
  if(c){var g3=c.g,w=m.week,L=Math.log,lo3=Infinity,hi3=-Infinity;w.forEach(function(r){for(var k=1;k<5;k++)if(r[k]){if(r[k]<lo3)lo3=r[k];if(r[k]>hi3)hi3=r[k]}});
    lo3=L(lo3)-0.08;hi3=L(hi3)+0.08;var AX3=64,pw3=c.W-AX3,t0=w[0][0],t1=w[w.length-1][0],y3=function(v){return c.H-6-(L(v)-lo3)/(hi3-lo3)*(c.H-12)},x3=function(t){return(t-t0)/(t1-t0)*pw3};
    HALV.forEach(function(t){if(t<t0)return;var x=x3(t);g3.strokeStyle=tk("--line");g3.setLineDash([3,4]);g3.lineWidth=1;g3.beginPath();g3.moveTo(x,0);g3.lineTo(x,c.H);g3.stroke();g3.setLineDash([]);
      g3.fillStyle=tk("--mute");g3.font="500 9.5px ui-monospace,monospace";g3.textBaseline="top";g3.fillText("halving",x+3,4)});
    function ln3(k,col,lw){g3.strokeStyle=col;g3.lineWidth=lw;g3.beginPath();var on=false;w.forEach(function(r){if(!r[k]){on=false;return}var x=x3(r[0]),y=y3(r[k]);if(on)g3.lineTo(x,y);else{g3.moveTo(x,y);on=true}});g3.stroke()}
    ln3(4,"#6aa7ff",1.4);ln3(3,tk("--mute"),1.2);ln3(2,tk("--acc"),1.4);ln3(1,tk("--text"),1.8);
    g3.font=MONO;g3.fillStyle=tk("--mute");g3.textBaseline="middle";
    [Math.exp(lo3+0.08),Math.exp((lo3+hi3)/2),Math.exp(hi3-0.08)].forEach(function(v){g3.fillText(px(v).replace(/,\d+$/,""),pw3+6,y3(v))});
    g3.textBaseline="alphabetic";g3.fillText(String(new Date(t0).getUTCFullYear()),2,c.H-4);var ty=String(new Date(t1).getUTCFullYear());g3.fillText(ty,pw3-g3.measureText(ty).width-2,c.H-4)}
  var A=ALT;if(!A)return;
  c=prep("alt-cv");
  if(c&&A.series&&A.series.length>1){var g4=c.g,se=A.series,AX4=34,pw4=c.W-AX4,y4=function(v){return c.H-6-v/100*(c.H-12)},x4=function(i){return i/(se.length-1)*pw4};
    g4.fillStyle="rgba(240,185,11,.16)";g4.fillRect(0,y4(25),pw4,y4(0)-y4(25));g4.fillStyle="rgba(106,167,255,.16)";g4.fillRect(0,y4(100),pw4,y4(75)-y4(100));
    g4.strokeStyle=tk("--line");g4.lineWidth=1;g4.setLineDash([3,4]);[25,75].forEach(function(v){g4.beginPath();g4.moveTo(0,y4(v));g4.lineTo(pw4,y4(v));g4.stroke()});g4.setLineDash([]);
    g4.strokeStyle=tk("--text");g4.lineWidth=2;g4.beginPath();se.forEach(function(r,i){if(i)g4.lineTo(x4(i),y4(r[1]));else g4.moveTo(x4(i),y4(r[1]))});g4.stroke();
    var lx=x4(se.length-1),ly=y4(se[se.length-1][1]);g4.fillStyle=tk("--text");g4.beginPath();g4.arc(lx,ly,3.5,0,7);g4.fill();
    g4.font=MONO;g4.fillStyle=tk("--mute");g4.textBaseline="middle";[0,25,75,100].forEach(function(v){g4.fillText(String(v),pw4+6,y4(v))})}
  c=prep("eb-cv");
  if(c&&A.eb&&A.eb.series.length>1){var g5=c.g,es=A.eb.series,lo5=Infinity,hi5=-Infinity;es.forEach(function(r){[r[1],r[2]].forEach(function(v){if(v){if(v<lo5)lo5=v;if(v>hi5)hi5=v}})});
    var pad5=(hi5-lo5)*0.08||hi5*0.01;lo5-=pad5;hi5+=pad5;var AX5=64,pw5=c.W-AX5,y5=function(v){return c.H-6-(v-lo5)/(hi5-lo5)*(c.H-12)},x5=function(i){return i/(es.length-1)*pw5};
    function ln5(k,col,lw){g5.strokeStyle=col;g5.lineWidth=lw;g5.beginPath();var on=false;es.forEach(function(r,i){if(!r[k]){on=false;return}if(on)g5.lineTo(x5(i),y5(r[k]));else{g5.moveTo(x5(i),y5(r[k]));on=true}});g5.stroke()}
    ln5(2,tk("--acc"),1.4);ln5(1,tk("--text"),1.8);
    g5.font=MONO;g5.fillStyle=tk("--mute");g5.textBaseline="middle";[lo5+pad5,(lo5+hi5)/2,hi5-pad5].forEach(function(v){g5.fillText(fr(v,4),pw5+6,y5(v))})}}

/* ---------- actus : les titres récents qui peuvent faire bouger le marché, et ceux qui parlent de tes cryptos ---------- */
var FEEDS=[["cryptoast","Cryptoast","fr"],["jdc","Journal du Coin","fr"],["cointribune","Cointribune","fr"],["cointelegraph","Cointelegraph","en"],["coindesk","CoinDesk","en"]];
var NAMES={BTC:"bitcoin",ETH:"ethereum|ether",SOL:"solana",XRP:"xrp|ripple",BNB:"bnb",ADA:"cardano",DOGE:"dogecoin",AVAX:"avalanche",LINK:"chainlink",DOT:"polkadot",
  TRX:"tron",LTC:"litecoin",SUI:"sui",INJ:"injective",FET:"fetch\\.ai|superintelligence alliance|artificial superintelligence",ONDO:"ondo",NEAR:"near protocol",APT:"aptos",ARB:"arbitrum",OP:"optimism",
  HYPE:"hyperliquid",UNI:"uniswap",AAVE:"aave",TON:"toncoin",PEPE:"pepe",SHIB:"shiba",TAO:"bittensor",RENDER:"render network",SEI:"sei network",ETHFI:"ether\\.fi",CELO:"celo",PORTAL:"portal",ALT:"altlayer"};
var TOPICS=[
  ["Sécurité",3,/hack|pirat|exploit|faille|vol de|volé|stolen|drain|phishing|rug ?pull|unauthorized|compromis/i],
  ["Régulation",3,/\bsec\b|cftc|régul|regul|interdi|\bban\b|bans |lawsuit|procès|plainte|sanction|mica|loi |législat|congress|sénat|senate|justice/i],
  ["Macro",3,/\bfed\b|fomc|powell|taux directeur|taux d'intérêt|interest rate|rate cut|rate hike|baisse des taux|hausse des taux|inflation|\bcpi\b|\bpce\b|\bbce\b|\becb\b|banque du japon|bank of japan|\bboj\b|récession|recession|tarif|tariff|droits de douane|shutdown|treasury yield|rendement obligataire|bond yield|nonfarm|emploi américain|jobs report|chômage|unemployment|dollar index|\bdxy\b|pétrole|oil price/i],
  ["Marché",3,/crash|effondre|krach|plunge|chute de|depeg|dépeg|halving|capitulation|sell-?off/i],
  ["Institutionnels",3,/\betf\b|blackrock|fidelity|strategy|microstrategy|trésorerie|treasury|institutionnel|institutional|nasdaq|banque centrale|central bank/i],
  ["Plateformes",2,/binance|coinbase|kraken|\bokx\b|bybit|mexc|listing|delist|retire de la cote|tether|usdt|usdc|stablecoin/i],
  ["Plateformes",3,/delist|retire de la cote|suspend|gel des retraits|withdrawals? (paused|halted|suspended)|insolv|faillite|bankrupt|depeg|dépeg/i]];
var TOPWHY={"Macro":"Taux, inflation, emploi, dollar : décident de l'appétit pour le risque, donc de la direction de tout le marché.","Régulation":"Décisions des autorités : peuvent faire décrocher ou décoller un jeton ou tout le secteur en quelques heures.",
  "Sécurité":"Piratages et failles : ventes rapides sur le jeton touché, parfois sur tout le secteur.","Marché":"Krachs, ventes en chaîne, décrochages de stablecoins : volatilité immédiate, tes SL du plan de sortie peuvent être touchés.",
  "Institutionnels":"ETF, gros acheteurs, trésoreries : flux d'achat ou de vente sur Bitcoin et Ether.","Plateformes":"Retraits de cote, suspensions, faillites : liquidité qui disparaît sur un jeton ou une plateforme."};
var NOISE=/analyse technique|price prediction|prédiction|objectif de prix|chatgpt|comment acheter|how to buy|sponsor|communiqué|press release|airdrop guide|top \d+ |levier|leverage|futures|perp/i;
var NEWS=null,newsBusy=false,newsAt=0;
function txt(node,tag){var e=node.getElementsByTagName(tag)[0];return e?(e.textContent||"").trim():""}
function clean(h){return String(h).replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&#8217;|&rsquo;/g,"'").replace(/&#\d+;|&[a-z]+;/g," ").replace(/\s+/g," ").trim()}
function rate(it,my){
  var s=it.title+" "+it.desc,score=0,tag="";
  TOPICS.forEach(function(t){if(t[2].test(s)){if(t[1]>score||!tag)tag=t[0];score=Math.max(score,t[1])+(score?1:0)}});
  if(/bitcoin|\bbtc\b|ethereum|\beth\b/i.test(it.title))score+=1;
  if(NOISE.test(it.title))score-=3;
  /* the ticker in capitals (« ALT », « SEI »), the project's name in any case (« Solana ») */
  it.mine=my.filter(function(c){var t=c.replace(/[^A-Z0-9]/g,"");return new RegExp("\\b"+t+"\\b").test(it.title)||(NAMES[c]?new RegExp("\\b("+NAMES[c]+")\\b","i").test(it.title):false)});
  if(it.mine.length)score+=2;
  it.score=score;it.tag=tag||"Actualité"}
function loadNews(force){
  if(newsBusy||(!force&&NEWS&&Date.now()-newsAt<10*60e3))return;
  newsBusy=true;paint();
  var my=mine();
  var feeds=Promise.all(FEEDS.map(function(f){
    return fetch("/news/"+f[0]).then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(x){
      var doc=new DOMParser().parseFromString(x,"text/xml"),items=doc.getElementsByTagName("item"),out=[];
      for(var i=0;i<items.length&&i<25;i++){var n=items[i],t=Date.parse(txt(n,"pubDate"));
        var it={title:clean(txt(n,"title")),link:txt(n,"link"),t:isFinite(t)?t:0,desc:clean(txt(n,"description")).slice(0,220),src:f[1],lang:f[2]};
        if(it.title&&/^https:\/\//.test(it.link))out.push(it)}
      return out}).catch(nul)}));
  Promise.all([feeds,fngGet().catch(nul),cg("global").catch(nul)]).then(function(a){
    var all=[],dead=[],seen={},from=Date.now()-72*36e5;
    a[0].forEach(function(l,i){if(!l){dead.push(FEEDS[i][1]);return}
      l.forEach(function(it){var k=it.title.toLowerCase().slice(0,60);if(it.t<from||seen[k])return;seen[k]=1;rate(it,my);all.push(it)})});
    all.sort(function(x,y){return y.t-x.t});
    var fg=a[1]&&Array.isArray(a[1].data)?a[1].data.map(function(d){return{v:+d.value,c:d.value_classification}}).filter(function(d){return isFinite(d.v)}):[];
    var g=a[2]&&a[2].data||null;
    NEWS={items:all,dead:dead,fg:fg,chg:g&&isFinite(+g.market_cap_change_percentage_24h_usd)?+g.market_cap_change_percentage_24h_usd:null,
      dom:g&&g.market_cap_percentage&&isFinite(+g.market_cap_percentage.btc)?+g.market_cap_percentage.btc:null,mine:my};
    newsAt=Date.now();newsBusy=false;paint()})}
function ago(t){var m=Math.round((Date.now()-t)/6e4);return m<60?"il y a "+Math.max(1,m)+" min":m<1440?"il y a "+Math.round(m/60)+" h":"il y a "+Math.round(m/1440)+" j"}
function newsRow(it){
  return'<a class="nw" href="'+esc(it.link)+'" target="_blank" rel="noopener"><span class="nwh"><span class="pill '+(it.score>=3?"hot":"")+'">'+esc(it.tag)+"</span>"
    +it.mine.map(function(c){return'<span class="pill my">'+esc(c)+"</span>"}).join("")+'<span class="sub">'+esc(it.src)+(it.lang==="en"?" · en anglais":"")+" · "+ago(it.t)+"</span></span>"
    +"<b>"+esc(it.title)+"</b></a>"}
function vNews(){
  if(!NEWS||Date.now()-newsAt>10*60e3)setTimeout(function(){loadNews(false)},0);
  var n=NEWS,h='<div class="trh"><span class="sub">'+(newsBusy?"Chargement…":n?"Lues à "+hhmm(newsAt):"")+'</span><button type="button" class="btn small ghost" data-mk="refresh" style="margin-left:auto">Actualiser</button></div>';
  if(!n)return h+'<div class="empty">'+(newsBusy?"Lecture des sources…":"Aucune actualité chargée.")+"</div>";
  var fg=n.fg[0],tiles=[];
  if(fg)tiles.push('<div><b class="'+(fg.v>=60?"pos":fg.v<=40?"neg":"")+'">'+fg.v+"/100</b><span>"+fngFr(fg.c)+'</span><div class="track fgt"><i style="left:'+fg.v+'%"></i></div></div>');
  if(n.chg!==null)tiles.push('<div><b class="'+(n.chg>=0?"pos":"neg")+'">'+sgn(n.chg,1)+" %</b><span>marché crypto sur 24 h</span></div>");
  if(n.dom!==null)tiles.push("<div><b>"+fr(n.dom,1)+" %</b><span>part du Bitcoin</span></div>");
  h+='<div class="mk">';
  if(tiles.length)h+='<div class="funnel plain" style="grid-template-columns:repeat('+tiles.length+',minmax(0,1fr))">'+tiles.join("")+"</div>";
  if(fg&&n.fg.length>7)h+='<div class="sub">Indice peur et avidité : '+fg.v+" aujourd'hui, "+n.fg[7].v+" il y a une semaine"+(n.fg.length>=30?", "+n.fg[29].v+" il y a un mois":"")+".</div>";
  var cand=n.items.filter(function(x){return x.score>=3&&!NOISE.test(x.title)}).sort(function(a,b){return b.score-a.score||b.t-a.t}),hot=[];
  function words(t){return t.toLowerCase().replace(/[^a-zà-ÿ0-9 ]/g," ").split(/\s+/).filter(function(w){return w.length>4})}
  cand.forEach(function(x){var w=words(x.title);if(hot.length>=10)return;
    if(hot.some(function(y){if(y.tag!==x.tag)return false;var v=words(y.title),c=0;w.forEach(function(z){if(v.indexOf(z)>=0)c++});return c>=Math.min(3,Math.max(2,Math.floor(w.length/3)))}))return;hot.push(x)});
  var my=n.items.filter(function(x){return x.mine.length&&hot.indexOf(x)<0&&!NOISE.test(x.title)}).slice(0,6),left=n.items.length-hot.length-my.length;
  if(my.length)h+='<article class="card tr"><div class="cap">Sur tes cryptos ('+esc(n.mine.slice(0,14).join(", "))+")</div>"+my.map(newsRow).join("")+"</article>";
  if(!n.items.length)h+='<div class="empty">Aucune source n\'a répondu. Vérifie ta connexion et appuie sur Actualiser.</div>';
  else if(!hot.length)h+='<div class="empty">Rien d\'important ces 72 dernières heures : aucune nouvelle sur les taux, la régulation, un piratage ou un krach.</div>';
  var groups={};hot.forEach(function(x){(groups[x.tag]=groups[x.tag]||[]).push(x)});
  ["Macro","Régulation","Sécurité","Marché","Institutionnels","Plateformes"].forEach(function(k){var g=groups[k];if(!g)return;
    h+='<article class="card tr"><div class="cap">'+k+" · "+g.length+'</div><div class="sub" style="margin-bottom:4px">'+TOPWHY[k]+"</div>"+g.map(newsRow).join("")+"</article>"});
  if(left>0)h+='<div class="sub">'+left+" autres titres écartés : analyses de prix, promotions, trading à levier, actualités sans effet direct sur ton portefeuille.</div>";
  h+='<div class="sub">Classement par mots-clés (piratage, régulation, banques centrales, ETF, plateformes…), pas par une lecture du contenu : un titre peut être mal classé, et l\'appli ne dit pas si une nouvelle est haussière ou baissière.'
    +(n.dead.length?" Sources sans réponse : "+esc(n.dead.join(", "))+".":"")+" Touche un titre pour ouvrir l'article dans ton navigateur.</div></div>";
  return h}

/* ---------- profil long terme d'une crypto : données CoinGecko et DefiLlama, structure hebdomadaire Binance Spot ---------- */
var FUND={sym:"",busy:false,res:null,err:""};
function cleanSym(v){return String(v||"").toUpperCase().replace(/[^A-Z0-9]/g,"").replace(/USDT$/,"")}
var llamaCache=null;
function llama(id,sym){
  function j(path){return fetch("/llama/"+path).then(function(r){if(!r.ok)throw{code:"http"};return r.json()})}
  if(!llamaCache)llamaCache=Promise.all([j("v2/chains").catch(nul),j("protocols").catch(nul)]);
  return llamaCache.then(function(a){
    if(!a[0]&&!a[1]){llamaCache=null;return null}
    var chain=0,proto=0,cat="";
    (a[0]||[]).forEach(function(x){if(x&&(x.gecko_id===id||String(x.tokenSymbol||"").toUpperCase()===sym)&&+x.tvl>chain)chain=+x.tvl});
    (a[1]||[]).forEach(function(x){if(x&&(x.gecko_id===id||String(x.symbol||"").toUpperCase()===sym)&&+x.tvl>0){proto+=+x.tvl;if(!cat&&x.category)cat=x.category}});
    return{tvl:Math.max(chain,proto),kind:chain>=proto&&chain>0?"chain":"proto",cat:cat}})}
function fundamental(name){
  if(FUND.busy||!name)return;
  FUND={sym:name,busy:true,res:null,err:""};paint();
  var pc=cg("search?query="+encodeURIComponent(name)).then(function(d){
    var c=((d&&d.coins)||[]).filter(function(x){return String(x.symbol).toUpperCase()===name})
      .sort(function(a,b){return(a.market_cap_rank||1e9)-(b.market_cap_rank||1e9)})[0];
    if(!c)throw{code:"nocoin"};
    return cg("coins/"+encodeURIComponent(c.id)+"?localization=false&tickers=false&community_data=true&developer_data=true&sparkline=false")
  }).catch(function(e){return{err:(e&&e.code)||"http"}});
  var pw=Promise.all([klines(name+"USDT","1w",300,4),name==="BTC"?null:klines("BTCUSDT","1w",300,4).catch(nul)]).catch(nul);
  var pl=pc.then(function(c){return c&&c.id?llama(c.id,name):null}).catch(nul);
  Promise.all([pc,pw,pl]).then(function(a){
    FUND.busy=false;
    if(a[0].err&&!a[1]){FUND.err=name+" est introuvable, ou les sources de données ne répondent pas. Vérifie le symbole et réessaie dans une minute.";paint();return}
    FUND.res=fundModel(name,a[0],a[1],a[2]);paint()})}
function fundModel(sym,c,w,ll){
  var md=(c&&c.market_data)||{},it=[],m={sym:sym,name:c&&c.name||sym,cgErr:c&&c.err||null};
  function u(o){return o&&isFinite(+o.usd)&&+o.usd>0?+o.usd:null}
  function add(label,pts,max,text){it.push({label:label,pts:pts,max:max,text:text,k:pts>=0.7*max?"ok":pts>=0.4*max?"mid":"no"})}
  m.rank=c&&c.market_cap_rank||null;m.mc=u(md.market_cap);m.fdv=u(md.fully_diluted_valuation);m.volu=u(md.total_volume);
  m.circ=+md.circulating_supply||null;m.max=+md.max_supply||null;m.total=+md.total_supply||null;m.ath=u(md.ath);
  m.dd=md.ath_change_percentage&&isFinite(+md.ath_change_percentage.usd)?+md.ath_change_percentage.usd:null;
  m.cats=((c&&c.categories)||[]).filter(Boolean).slice(0,4);
  m.desc=c&&c.description&&c.description.en?String(c.description.en).replace(/<[^>]*>/g,"").replace(/\s+/g," ").trim().slice(0,300):"";
  var born=c&&c.genesis_date?Date.parse(c.genesis_date):null;
  if(m.rank)add("Taille",m.rank<=10?20:m.rank<=50?16:m.rank<=100?12:m.rank<=300?7:3,20,"Rang n°"+m.rank+" par capitalisation"+(m.mc?" ("+money(m.mc)+")":""));
  var cap=m.max||m.total,dil=m.fdv&&m.mc?m.fdv/m.mc:cap&&m.circ?cap/m.circ:null;
  if(dil){m.circPct=Math.min(100,100/dil);
    add("Dilution",dil<=1.1?20:dil<=1.5?14:dil<=2.5?8:2,20,fr(m.circPct,0)+" % de l'offre déjà en circulation"+(dil>1.1?" : le reste arrivera sur le marché":"")+(m.max?"":" (offre sans plafond)"))}
  if(m.volu&&m.mc){var tv=m.volu/m.mc*100;add("Liquidité",tv>=5?10:tv>=2?7:tv>=0.5?4:1,10,"Volume 24 h égal à "+fr(tv,1)+" % de la capitalisation")}
  var k=w&&w[0],btc=w&&w[1];
  if(!born&&k&&k.length)born=k[0].t;
  if(born){var age=(Date.now()-born)/31557600000;
    add("Ancienneté",age>=5?10:age>=3?7:age>=1?4:1,10,(c&&c.genesis_date?"Existe depuis ":"Cotée sur Binance depuis ")+(age>=1?fr(age,1)+" ans":Math.round(age*12)+" mois"))}
  if(k&&k.length){
    var cl=k.map(function(x){return x.c}),n=cl.length,p=cl[n-1];m.price=p;m.k=k;
    if(n>=30){var e20=ema(cl,20),e50=ema(cl,Math.min(50,n-1));m.e20=e20;m.e50=e50;
      var a=e20[n-1],b=e50[n-1],pts=p>a&&a>b?20:p>b?12:p>a?8:3;
      add("Tendance long terme",pts,20,pts===20?"Prix au-dessus de ses moyennes 20 et 50 semaines, orientées à la hausse":pts===12?"Prix au-dessus de sa moyenne 50 semaines, mais tendance hésitante":pts===8?"Rebond en cours sous la moyenne 50 semaines":"Prix sous ses moyennes 20 et 50 semaines")}
    else add("Tendance long terme",5,20,"Historique trop court ("+n+" semaines) pour juger la tendance");
    if(btc&&btc.length>=13&&n>=13){var span=Math.min(52,n-1,btc.length-1),ps=p/cl[n-1-span]-1,pb=btc[btc.length-1].c/btc[btc.length-1-span].c-1,df=(ps-pb)*100;
      m.perf=ps*100;
      add("Force face au BTC",df>=20?10:df>=-20?6:2,10,(df>=0?"Fait mieux":"Fait moins bien")+" que le BTC de "+fr(Math.abs(df),0)+" points sur "+span+" semaines ("+sgn(ps*100,0)+" % contre "+sgn(pb*100,0)+" %)")}
    if(m.dd===null){var hi=Math.max.apply(null,k.map(function(x){return x.h}));m.dd=(p/hi-1)*100;m.ath=hi;m.ddLocal=true}}
  if(m.dd!==null){var d=-m.dd;
    add("Tenue du prix",d<=30?10:d<=60?7:d<=85?4:1,10,fr(d,0)+" % sous son plus haut"+(m.ddLocal?" depuis sa cotation sur Binance":" historique"));
    m.back=d<99.9?100/(100-d):null}
  var dv=(c&&c.developer_data)||{},cm=(c&&c.community_data)||{},lk=(c&&c.links)||{},pil=[];
  function lvl(pts,max){return pts>=0.7*max?"Fort":pts>=0.4*max?"Moyen":"Faible"}
  if(c&&!c.err){
    var repo=lk.repos_url&&lk.repos_url.github&&lk.repos_url.github.filter(Boolean)[0],site=lk.homepage&&lk.homepage.filter(Boolean)[0];
    var commits=+dv.commit_count_4_weeks||0,contrib=+dv.pull_request_contributors||0,stars=+dv.stars||0;
    var open=[site?"site officiel":"",lk.whitepaper?"livre blanc":"",repo?"code public":"",lk.twitter_screen_name?"compte X":""].filter(Boolean);
    var tp=!repo?2:commits>=100?15:commits>=30?11:commits>=5?6:commits>0?3:(contrib>=50||stars>=1000)?6:2;
    add("Équipe",tp,15,!repo?"Aucun dépôt de code public référencé : activité de l'équipe invérifiable":
      commits>0?commits+" modifications de code en 4 semaines"+(contrib?", "+fr(contrib,0)+" contributeurs":""):
      "Dépôt public"+(stars?" ("+fr(stars,0)+" étoiles)":"")+", activité récente non mesurée");
    add("Transparence",Math.round(open.length/4*5),5,open.length?"Publie : "+open.join(", "):"Ni site, ni livre blanc, ni code référencés");
    pil.push(["Équipe",lvl(tp+Math.round(open.length/4*5),20)]);
    var meme=m.cats.some(function(x){return/meme/i.test(x)}),tvl=ll&&ll.tvl>0?ll.tvl:0,pp=null;
    if(meme){pp=2;add("Produit",2,15,"Memecoin : pas de produit, la valeur repose sur la communauté")}
    else if(tvl&&m.mc){var tr=tvl/m.mc;pp=tr>=0.5?15:tr>=0.1?11:tr>=0.02?7:4;m.tvl=tvl;
      add("Produit",pp,15,money(tvl)+" déposés "+(ll.kind==="chain"?"sur sa blockchain":"dans le protocole"+(ll.cat?" ("+ll.cat+")":""))+", soit "+fr(tr*100,0)+" % de la capitalisation")}
    pil.push(["Produit",pp===null?"Non mesuré":lvl(pp,15)]);
    var tw=+cm.twitter_followers||0,wl=+c.watchlist_portfolio_users||0,rd=+cm.reddit_subscribers||0,tg=+cm.telegram_channel_user_count||0,ap=null,parts=[];
    if(tw)parts.push(fr(tw,0)+" abonnés sur X");if(rd)parts.push(fr(rd,0)+" sur Reddit");if(tg)parts.push(fr(tg,0)+" sur Telegram");if(wl)parts.push(fr(wl,0)+" suivis sur CoinGecko");
    if(tw||wl){ap=Math.max(tw>=1e6?10:tw>=3e5?8:tw>=1e5?6:tw>=2e4?3:1,wl>=1e6?10:wl>=2e5?7:wl>=5e4?4:1);add("Adoption",ap,10,parts.join(", "))}
    pil.push(["Adoption",ap===null?"Non mesuré":lvl(ap,10)])}
  m.pillars=pil;
  var got=0,max=0;it.forEach(function(x){got+=x.pts;max+=x.max});
  m.items=it;m.score=max?Math.round(got/max*100):0;m.partial=max<80;
  m.verdict=m.score>=70?"Profil solide":m.score>=50?"Profil moyen":"Profil fragile ou spéculatif";
  return m}
function vFund(){
  var my=mine(),h='<form id="mk-fund" class="askf"><input id="fund-sym" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Symbole, par exemple ETH" value="'+esc(FUND.sym)+'"><button class="btn small" type="submit">Analyser</button></form>';
  if(my.length)h+='<div class="seg">'+my.map(function(s){return'<button type="button" data-fund="'+esc(s)+'" aria-pressed="'+(s===FUND.sym)+'">'+esc(s)+"</button>"}).join("")+"</div>";
  if(FUND.busy)return h+'<div class="empty">Recherche de '+esc(FUND.sym)+" en cours…</div>";
  if(FUND.err)return h+'<div class="empty">'+esc(FUND.err)+"</div>";
  var m=FUND.res;
  if(!m)return h+'<div class="empty">Choisis une de tes cryptos ou saisis un symbole : capitalisation, dilution, tendance sur plusieurs années, équipe, produit, adoption et une note de solidité sur 100.</div>';
  var st=m.score>=70?"pos":m.score>=50?"warn":"neg",ord={ok:0,mid:1,no:2};
  h+='<div class="mk"><article class="card tr"><div class="trh"><span class="score '+st+'">'+m.score+'</span><span><b style="font-size:18px">'+esc(m.name)+'</b> <span class="sub">'+esc(m.sym)+'</span><br><b class="'+st+'">'+m.verdict+'</b><br><span class="sub">'+(m.rank?"Rang n°"+m.rank+" · ":"")+(m.price?"Prix "+px(m.price)+" $":"")+"</span></span></div>";
  if(m.partial)h+='<div class="hbox warn">Note partielle : '+(m.cgErr==="rate"?"la source des données fondamentales limite les requêtes, réessaie dans une minute.":m.cgErr?"données fondamentales indisponibles pour ce symbole, seule la structure de prix est notée.":"historique de prix insuffisant sur Binance.")+"</div>";
  var tiles=[];
  if(m.mc)tiles.push([money(m.mc),"capitalisation"]);
  if(m.fdv)tiles.push([money(m.fdv),"valorisation diluée"]);
  if(m.circPct)tiles.push([fr(m.circPct,0)+" %","offre en circulation"]);
  if(m.dd!==null)tiles.push([sgn(m.dd,0)+" %","depuis le plus haut"]);
  if(tiles.length)h+='<div class="funnel plain" style="grid-template-columns:repeat('+Math.min(2,tiles.length)+',minmax(0,1fr))">'+tiles.map(function(t){return"<div><b>"+t[0]+"</b><span>"+t[1]+"</span></div>"}).join("")+"</div>";
  if(m.pillars&&m.pillars.length)h+='<div class="pil">'+m.pillars.map(function(x){return'<div class="'+(x[1]==="Fort"?"hi":x[1]==="Faible"?"lo":"")+'"><span>'+x[0]+"</span><b>"+x[1]+"</b></div>"}).join("")+"</div>";
  if(m.k)h+='<div><div class="cap">Prix hebdomadaire · moyenne 20 semaines (jaune) et 50 semaines (gris)</div><canvas id="fcv" class="mcv" aria-label="Prix hebdomadaire et moyennes mobiles"></canvas></div>';
  if(m.back&&m.back>1.05)h+='<div class="hbox">Retour au plus haut '+(m.ath?"("+px(m.ath)+" $) ":"")+"= <b>×"+fr(m.back,1)+"</b> depuis le prix actuel. Repère théorique, pas une prévision.</div>";
  var x=typeof coinStats==="function"&&SYMS.indexOf(m.sym)>=0?coinStats(m.sym):null;
  if(x&&x.q>0&&x.avg&&m.price)h+='<div class="hbox">Ton prix de revient : <b>'+px(x.avg)+" $</b> ("+sgn((m.price/x.avg-1)*100,0)+" % aujourd'hui)"+(x.next!==null?" · prochain palier "+px(x.next)+" $ (×"+fr(x.next/m.price,2)+")":"")+".</div>";
  h+='<div><div class="cap">Grille de lecture</div><ul class="why">'+m.items.slice().sort(function(a,b){return ord[a.k]-ord[b.k]}).map(function(y){
    return'<li class="'+(y.k==="ok"?"":y.k)+'"><span><b>'+y.label+"</b> "+y.pts+"/"+y.max+" · "+esc(y.text)+"</span></li>"}).join("")+"</ul></div>";
  if(m.cats.length)h+='<div class="seg">'+m.cats.map(function(y){return'<span class="st">'+esc(y)+"</span>"}).join("")+"</div>";
  if(m.desc)h+='<div class="sub">'+esc(m.desc)+"… (description CoinGecko, en anglais)</div>";
  h+='<div class="sub">Équipe, produit et adoption sont jugés sur des indices mesurables : activité du code, valeur déposée, taille de la communauté. L\'appli ne sait pas qui sont les fondateurs, ni si le produit est bon. Pour un avis argumenté, copie la demande ci-dessous et colle-la dans Claude.</div>'
    +'<button class="btn ghost" type="button" data-mk="ask">Copier la demande d\'analyse pour Claude</button></article></div>';
  return h}
function drawFund(){var m=FUND.res,cv=$("fcv");
  if(!m||!m.k||!cv||!cv.clientWidth)return;var c=prep("fcv"),g=c.g,W=c.W,H=c.H;
  var cl=m.k.map(function(x){return x.c}),n=cl.length,lo=Math.min.apply(null,cl),hi=Math.max.apply(null,cl),pad=(hi-lo)*0.08||1;lo-=pad;hi+=pad;
  var AX=64,pw=W-AX;function y(v){return H-6-(v-lo)/(hi-lo)*(H-12)}function x(i){return n>1?i/(n-1)*pw:0}
  function line(arr,colr,lw){if(!arr)return;g.strokeStyle=colr;g.lineWidth=lw;g.beginPath();arr.forEach(function(v,i){if(i)g.lineTo(x(i),y(v));else g.moveTo(x(i),y(v))});g.stroke()}
  line(m.e50,tk("--mute"),1.2);line(m.e20,tk("--acc"),1.4);line(cl,tk("--text"),1.8);
  var xs=typeof coinStats==="function"&&SYMS.indexOf(m.sym)>=0?coinStats(m.sym):null;
  if(xs&&xs.avg&&xs.avg>lo&&xs.avg<hi){g.strokeStyle=tk("--blue");g.setLineDash([4,3]);g.lineWidth=1.2;g.beginPath();g.moveTo(0,y(xs.avg));g.lineTo(pw,y(xs.avg));g.stroke();g.setLineDash([]);
    g.fillStyle=tk("--blue");g.font=MONO;g.fillText("PRU",4,y(xs.avg)-4)}
  g.font=MONO;g.textBaseline="middle";g.fillStyle=tk("--mute");
  [lo+pad,(lo+hi)/2,hi-pad].forEach(function(v){g.fillText(px(v),pw+6,y(v))})}

/* ---------- Earn et staking : taux publics (OKX, DefiLlama), ce que tes cryptos rapporteraient, comment faire ----------
   Radar Spot ne se connecte à aucun compte : les taux Binance Earn, qui demandent une clé, ne sont pas lus ici */
var EARN={a:"",busy:false,err:"",res:{},sel:{}},LLAMA=null,llamaP=null;
var STK={ETH:["ETH","WETH","STETH","WSTETH","RETH","WBETH","CBETH","METH","OSETH","ETHX","SFRXETH"],SOL:["SOL","JITOSOL","MSOL","BNSOL","JUPSOL","BSOL","INF","SSOL","HSOL"],
  BTC:["BTC","WBTC","CBBTC","BTCB","TBTC"],BNB:["BNB","WBNB","SLISBNB","BNBX"],AVAX:["AVAX","SAVAX","GGAVAX"]};
var SRCN={okx:"OKX",defi:"DeFi"};
function apr0(v){v=+v;if(!isFinite(v)||v<=0)return 0;return v>1.5?v/100:v}
function defiPools(){
  if(LLAMA&&Date.now()-LLAMA.at<60*60e3)return Promise.resolve(LLAMA.list);
  if(llamaP)return llamaP;
  llamaP=fetch("/yields/pools").then(function(r){if(!r.ok)throw{code:"http"};return r.json()}).then(function(d){
    var list=(d&&Array.isArray(d.data)?d.data:[]).filter(function(p){return p&&p.exposure==="single"&&p.ilRisk==="no"&&!p.outlier&&+p.tvlUsd>=2e6&&+p.apy>0})
      .map(function(p){return{s:String(p.symbol||"").toUpperCase(),p:String(p.project||""),c:String(p.chain||""),tvl:+p.tvlUsd,apy:+p.apy,rw:+p.apyReward||0}});
    LLAMA={at:Date.now(),list:list};llamaP=null;return list},function(e){llamaP=null;throw e});
  return llamaP}
function nice(p){return p.split("-").map(function(w){return w.charAt(0).toUpperCase()+w.slice(1)}).join(" ").replace(/ V(\d)$/," v$1")}
function earnData(a){
  var c=EARN.res[a];if(c&&Date.now()-c.at<20*60e3)return Promise.resolve(c);
  function okx(p){return fetch("/okx/api/v5/finance/"+p).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){return d&&String(d.code)==="0"&&Array.isArray(d.data)?d.data:null}).catch(nul)}
  return Promise.all([okx("savings/lending-rate-summary?ccy="+a),a==="ETH"||a==="SOL"?okx("staking-defi/"+a.toLowerCase()+"/apy-history?days=7"):null,defiPools().catch(nul)]).then(function(r){
    var o=[];
    var ol=r[0]&&r[0][0];if(ol){var ap1=apr0(ol.estRate)||apr0(ol.avgRate);if(ap1)o.push({src:"okx",kind:"flex",label:"Simple Earn flexible",apr:ap1,how:"okxflex"})}
    if(r[1]&&r[1].length){var ly=r[1].slice().sort(function(x,y){return(+y.ts)-(+x.ts)})[0],ap2=apr0(ly.rate);
      if(ap2)o.push({src:"okx",kind:"liq",label:"Staking "+(a==="ETH"?"ETH (BETH)":"SOL (OKSOL)"),apr:ap2,tok:a==="ETH"?"BETH":"OKSOL",how:"okxstake"})}
    if(Array.isArray(r[2])){var al=STK[a]||[a,"W"+a,"ST"+a],ps=r[2].filter(function(p){return al.indexOf(p.s)>=0&&p.apy<60});
      var big=ps.filter(function(p){return p.tvl>=1e7});if(big.length>=2)ps=big;
      ps.sort(function(x,y){return y.apy-x.apy});
      ps.slice(0,3).forEach(function(p){o.push({src:"defi",kind:"defi",label:nice(p.p)+" · "+p.c,apr:p.apy/100,tvl:p.tvl,chain:p.c,proj:nice(p.p),sym:p.s,rw:p.rw,how:"defi"})})}
    o.sort(function(x,y){return(x.src==="defi"?1:0)-(y.src==="defi"?1:0)||y.apr-x.apr});
    var d={at:Date.now(),a:a,opts:o};EARN.res[a]=d;return d})}
function heldQ(a){if(typeof coinStats!=="function"||SYMS.indexOf(a)<0)return{q:0,usd:0};var x=coinStats(a);return{q:x.q,usd:x.val||0}}
function loadEarn(a){a=cleanSym(a);if(!a||EARN.busy)return;EARN.a=a;EARN.err="";EARN.busy=true;paint();
  earnData(a).then(function(){EARN.busy=false;EARN.sel[a]=0;paint()},function(e){EARN.busy=false;EARN.err=why(e);paint()})}
function howTo(o,a){
  var pr="Payé en "+a+" : si son prix baisse, tu perds en dollars malgré les intérêts",away=["Envoie d'abord tes "+a+" vers OKX (Retrait sur Binance, Dépôt sur OKX) : vérifie bien le réseau et les frais de retrait."];
  if(o.how==="okxflex")return{s:away.concat(["Dans l'appli OKX, ouvre Earn, puis Simple Earn.","Cherche « "+a+" » et souscris en flexible.","Tes "+a+" sont prêtés aux traders sur marge d'OKX : le taux suit leur demande et bouge souvent.","Retrait possible à tout moment."]),
      r:["Taux variable selon la demande",pr,"Fonds confiés à OKX","Frais de retrait depuis Binance"]};
  if(o.how==="okxstake")return{s:away.concat(["Dans l'appli OKX, ouvre Earn, puis On-chain Earn.","Choisis le staking "+a+" : tu reçois du "+o.tok+".","Le rendement s'ajoute chaque jour.","Pour sortir, revends le "+o.tok+" ou demande le retrait (délai possible)."]),
      r:["Fonds confiés à OKX",pr,"Frais de retrait depuis Binance"]};
  return{s:["Niveau avancé : il te faut un portefeuille auto-hébergé, par exemple Binance Wallet dans l'appli Binance.","Envoie tes "+a+" sur le réseau "+o.chain+(o.sym!==a?", puis échange-les contre du "+o.sym:"")+". Chaque envoi coûte des frais de réseau.","Ouvre "+o.proj+" depuis le navigateur du portefeuille, connecte-le et dépose tes "+o.sym+".","Personne ne peut annuler une erreur : vérifie l'adresse et le réseau avant chaque envoi."],
    r:["Risque de piratage du protocole","Frais de réseau","Aucun service client",pr].concat(o.rw>0?["Une partie payée en jetons de récompense, qui peuvent chuter"]:[])}}
function vEarn(){
  var my=mine(),a=EARN.a,d=a&&EARN.res[a],h='<form id="mk-earn" class="askf"><input id="earn-sym" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Crypto, par exemple SOL" value="'+esc(a)+'"><button class="btn small" type="submit">Voir</button></form>';
  if(my.length)h+='<div class="seg">'+my.map(function(s){return'<button type="button" data-earn="'+esc(s)+'" aria-pressed="'+(s===a)+'">'+esc(s)+"</button>"}).join("")+"</div>";
  if(EARN.busy)h+='<div class="empty">Recherche des offres pour '+esc(a)+"…</div>";
  else if(EARN.err)h+='<div class="empty">'+esc(EARN.err)+"</div>";
  else if(d){var held=heldQ(a),u=held.q>0?held.usd/held.q:0;
    h+='<div class="mk"><article class="card tr"><div class="trh"><b style="font-size:18px">'+esc(a)+'</b><span class="sub" style="margin-left:auto">'+(held.q?"tu détiens "+q4(held.q)+" "+esc(a)+(held.usd?" ≈ "+usd0(held.usd):""):"")+"</span></div>";
    if(!d.opts.length)h+='<div class="sub">Aucune offre publique trouvée pour '+esc(a)+" chez OKX ni dans les grands protocoles DeFi. Regarde aussi dans l'appli Binance, rubrique Earn : Binance ne publie ses taux qu'aux comptes connectés.</div></article></div>";
    else{var sel=Math.min(EARN.sel[a]||0,d.opts.length-1),so=d.opts[sel],best=d.opts[0],mx=0;d.opts.forEach(function(o){if(o.apr>mx)mx=o.apr});
      h+='<div class="gbig pos">'+fr(best.apr*100,2)+' %</div><div class="sub">par an · meilleure offre trouvée : '+SRCN[best.src]+" "+esc(best.label)+"</div>"
        +(held.q&&u?'<div class="funnel plain two"><div><b class="pos">+'+q4(held.q*best.apr)+" "+esc(a)+"</b><span>par an, soit ≈ "+usd0(held.q*best.apr*u)+"</span></div><div><b>≈ "+usd0(held.q*best.apr*u/12)+"</b><span>par mois</span></div></div>":'<div class="sub">Pour 1 000 $ de '+esc(a)+" placés : ≈ "+usd0(1000*best.apr)+" par an.</div>")
        +'<div class="cap">Toutes les offres · touche une ligne pour savoir comment faire</div>'+d.opts.map(function(o,i){
          return'<button type="button" class="opt" data-eo="'+i+'" aria-pressed="'+(i===sel)+'"><span><b>'+SRCN[o.src]+" · "+esc(o.label)+"</b><small>"+(o.kind==="defi"?"TVL "+money(o.tvl)+(o.sym!==a?" · via "+esc(o.sym):""):o.kind==="liq"?"jeton "+o.tok+", revendable":"retrait à tout moment")+'</small></span><span class="oa"><b>'+fr(o.apr*100,2)+' %</b><i style="width:'+(mx?Math.max(4,o.apr/mx*100):4).toFixed(0)+'%"></i></span></button>'}).join("")+"</article>";
      var g=howTo(so,a);
      h+='<article class="card tr"><div class="cap">Comment faire · '+SRCN[so.src]+" "+esc(so.label)+'</div><ol class="steps">'+g.s.map(function(x){return"<li>"+esc(x)+"</li>"}).join("")+'</ol><div class="seg">'+g.r.map(function(x){return'<span class="st">'+esc(x)+"</span>"}).join("")+"</div></article></div>"}}
  else h+='<div class="empty">Touche une de tes cryptos : l\'appli compare les taux publics d\'OKX et des plus gros protocoles DeFi, calcule ce que ça te rapporterait et explique comment faire.</div>';
  return h+'<div class="sub">Taux lus en direct chez OKX et DefiLlama : ils changent chaque jour. Les taux Binance Earn ne sont visibles que dans l\'appli Binance (Radar Spot ne se connecte à aucun compte). Les intérêts sont payés dans la crypto placée, donc ta valeur en dollars suit toujours son prix. Ce ne sont pas des conseils financiers.</div>'}

/* ---------- simulateur de prix moyen : ce que feraient un ou plusieurs achats, sans rien enregistrer ---------- */
var SIM={sym:"",rows:[["",""],["",""]]};
function vSim(){
  var my=typeof SYMS!=="undefined"?SYMS:[],sym=SIM.sym||my[0]||"";SIM.sym=sym;
  var h='<div class="f"><label>Crypto</label><select id="sim-sym">'+my.map(function(s){return"<option"+(s===sym?" selected":"")+">"+esc(s)+"</option>"}).join("")+"</select></div>"
    +'<div class="sub">Achats envisagés (prix en $, quantité). Rien n\'est enregistré.</div>'
    +SIM.rows.map(function(r,i){return'<div class="two"><div class="f"><input data-sim="'+i+'p" inputmode="decimal" placeholder="Prix $" value="'+esc(r[0])+'"></div><div class="f"><input data-sim="'+i+'q" inputmode="decimal" placeholder="Quantité" value="'+esc(r[1])+'"></div></div>'}).join("")
    +'<button type="button" class="btn small ghost" data-mk="simadd">+ un achat</button><button type="button" class="btn small ghost" data-mk="simpx">Prix du jour sur le 1er</button>'
    +'<div class="prev" id="sim-out"></div>';
  return h}
function simOut(){var el=$("sim-out");if(!el)return;var sym=SIM.sym,x=coinStats(sym),q=0,c=0;
  SIM.rows.forEach(function(r){var p=num(r[0]),n=num(r[1]);if(p>0&&n>0){q+=n;c+=p*n}});
  if(!q){el.innerHTML='<div class="sub">Saisis au moins un prix et une quantité.</div>';return}
  var nq=x.q+q,na=(x.cost+c)/nq,p=x.p,nl=x.held.length?x.held.reduce(function(s,l){return s+l.qty*l.sell},0):0;
  var be=na,gainPlan=nl+0-(x.cost+c),pct=isFinite(p)?(p/na-1)*100:null;
  el.innerHTML="<div><span>Montant à investir</span><b>"+usd(c)+"</b></div>"
    +"<div><span>Prix moyen d'achat envisagé</span><b>"+pru(c/q)+"</b></div>"
    +"<div><span>Prix de revient "+esc(sym)+"</span><b>"+(x.avg?pru(x.avg)+" → ":"")+pru(na)+"</b></div>"
    +(x.avg?"<div><span>Baisse du prix de revient</span><b class=\"pos\">"+sgn((na/x.avg-1)*100,1)+" %</b></div>":"")
    +"<div><span>Quantité détenue</span><b>"+qty(x.q)+" → "+qty(nq)+"</b></div>"
    +(pct!==null?"<div><span>Au prix du jour ("+px(p)+" $)</span><b class=\""+(pct>=0?"pos":"neg")+"\">"+sgn(pct,1)+" %</b></div>":"")
    +(x.next!==null?"<div><span>Prochain palier "+px(x.next)+" $</span><b>"+sgn((x.next/na-1)*100,0)+" % au-dessus du nouveau PRU</b></div>":"")
    +"<div><span>Objectif de break-even</span><b>"+usd(goal(),0)+" → "+usd(goal()+c,0)+"</b></div>"}

/* ---------- Portefeuille vs BTC : l'évolution de la valeur du portefeuille comparée au Bitcoin, et sa valeur en BTC ---------- */
var PVB={k:null,at:0,err:""};
function vPvb(){
  var H=D.hist;if(!PVB.k||Date.now()-PVB.at>30*60e3){if(!PVB.busy){PVB.busy=true;klines("BTCUSDT","1d",400,10).then(function(k){PVB.k=k;PVB.at=Date.now();PVB.busy=false;PVB.err="";if(view==="pvb")paint()},function(e){PVB.busy=false;PVB.err=why(e);if(view==="pvb")paint()})}}
  if(!PVB.k)return'<div class="empty">'+(PVB.err?esc(PVB.err):"Lecture du Bitcoin…")+"</div>";
  var bt={};PVB.k.forEach(function(k){var d=new Date(k.t);bt[d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0")]=k.c});
  var last=PVB.k[PVB.k.length-1].c,rows=H.filter(function(h){return bt[h.d]>0||h.d===today()}).map(function(h){return{d:h.d,v:h.tot,b:bt[h.d]||last}});
  if(rows.length<2)return'<div class="empty">Il faut au moins deux jours de valeur dans l\'historique pour comparer au Bitcoin. L\'appli en note une par jour.</div>';
  var f=rows[0],l=rows[rows.length-1],pv=(l.v/f.v-1)*100,pb=(l.b/f.b-1)*100,inB=l.v/l.b;
  var h='<section class="hero"><div class="lbl">Valeur du portefeuille en Bitcoin</div><div class="big">'+fr(inB,inB>=1?3:4)+' <span style="font-size:20px">BTC</span></div><div class="row"><span>depuis le '+dfr(f.d)+' : <b class="'+(pv>=0?"pos":"neg")+'">portefeuille '+sgn(pv,1)+' %</b></span><span>Bitcoin <b class="'+(pb>=0?"pos":"neg")+'">'+sgn(pb,1)+" %</b></span></div>"
    +'<div class="row sub" style="margin-top:6px">'+(pv>=pb?"Ton portefeuille fait mieux que le Bitcoin sur la période.":"Le Bitcoin fait mieux que ton portefeuille sur la période : "+fr(f.v/f.b,4)+" BTC au départ, "+fr(inB,4)+" BTC aujourd'hui.")+"</div></section>";
  h+='<div class="card"><div class="sub">Base 100 au '+dfr(f.d)+' · <span style="color:var(--acc)">—</span> portefeuille · <span style="color:var(--blue)">—</span> Bitcoin</div>'
    +chart([{v:rows.map(function(r){return r.b/f.b*100}),c:"#60A5FA"},{v:rows.map(function(r){return r.v/f.v*100}),c:"#F0B90B"}],function(v){return fr(v,0)},{xl:[{i:0,t:dfr(f.d).slice(0,5)},{i:rows.length-1,t:dfr(l.d).slice(0,5)}]})+"</div>";
  h+='<div class="card"><div class="scroll"><table><thead><tr><th>Date</th><th>Valeur</th><th>BTC</th><th>En BTC</th></tr></thead><tbody>'+rows.slice().reverse().map(function(r){return"<tr><td>"+dfr(r.d)+"</td><td>"+usd(r.v,0)+"</td><td>"+fr(r.b,0)+"</td><td>"+fr(r.v/r.b,4)+"</td></tr>"}).join("")+"</tbody></table></div></div>";
  return h+'<div class="sub">Calculé sur l\'historique de valeur du portefeuille (une ligne par jour) et la clôture du Bitcoin du même jour. Les achats et ventes de la période changent aussi la valeur : ce n\'est pas une performance pure.</div>'}

/* ---------- branchement sur les écrans de l'appli ---------- */
function paint(){if(MKV[view]&&typeof render==="function"){var y=window.scrollY;render();window.scrollTo(0,y)}}
var MKV={mkt:vMkt,cyc:vCyc,news:vNews,fund:vFund,earn:vEarn,sim:vSim,pvb:vPvb};
var AFTER={mkt:drawMkt,cyc:drawMkt,fund:drawFund,sim:simOut};
window.MK={views:MKV,after:function(v){if(AFTER[v])try{AFTER[v]()}catch(e){console.error(e)}},
  titles:{mkt:"Tendance",cyc:"Cycle",news:"Actus",fund:"Fondamental",earn:"Earn",sim:"Simulateur",pvb:"Portefeuille vs BTC"},
  state:function(){return{mkt:MKT,alt:ALT,news:NEWS,fund:FUND,earn:EARN,pvb:PVB}},
  loadMkt:loadMkt,loadNews:loadNews,fundamental:fundamental,loadEarn:loadEarn};
document.addEventListener("click",function(e){var t=e.target;if(!t.closest)return;var b;
  if((b=t.closest("[data-mk]"))){var a=b.dataset.mk;
    if(a==="refresh"){if(view==="news")loadNews(true);else{if(view==="cyc"){altBusy=false;loadAlt(true)}loadMkt(true)}}
    else if(a==="ask"){var m=FUND.res;if(!m)return;var tx="Fais-moi une analyse fondamentale de "+m.name+" ("+m.sym+") avec des sources récentes : qui est l'équipe et quel est son historique, que fait réellement le produit et qui l'utilise, quels sont les revenus ou l'usage mesurable, la concurrence, les risques, et ton avis argumenté sur le potentiel à long terme pour un investisseur spot.";
      try{navigator.clipboard.writeText(tx).then(function(){toast("Copié : colle-le dans Claude.")},function(){toast(tx)})}catch(x){toast(tx)}}
    else if(a==="simadd"){SIM.rows.push(["",""]);paint()}
    else if(a==="simpx"){var p=D.px[SIM.sym];if(isFinite(p)){SIM.rows[0][0]=String(+(+p).toPrecision(6));paint()}}
    return}
  if((b=t.closest("[data-fund]"))){fundamental(b.dataset.fund);return}
  if((b=t.closest("[data-earn]"))){loadEarn(b.dataset.earn);return}
  if((b=t.closest("[data-eo]"))&&EARN.a){EARN.sel[EARN.a]=+b.dataset.eo;paint();return}});
document.addEventListener("submit",function(e){var f=e.target;
  if(f.id==="mk-fund"){e.preventDefault();e.stopImmediatePropagation();fundamental(cleanSym($("fund-sym").value))}
  else if(f.id==="mk-earn"){e.preventDefault();e.stopImmediatePropagation();loadEarn($("earn-sym").value)}},true);
document.addEventListener("input",function(e){var t=e.target;if(t.dataset&&t.dataset.sim){var i=parseInt(t.dataset.sim,10),k=/p$/.test(t.dataset.sim)?0:1;SIM.rows[i][k]=t.value;simOut()}});
document.addEventListener("change",function(e){if(e.target.id==="sim-sym"){SIM.sym=e.target.value;paint()}});
})();
