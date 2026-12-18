// Berechnung für das ausfüllbare Arbeitszeit-PDF (Acrobat JavaScript, ES5)
// Monat, Jahr und Bundesland werden im Formular gewählt; Datum, Wochentag, Feiertage,
// Zeilenfarben und Soll passen sich automatisch an.
var MONATE_ANZ = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
var WT = ["So","Mo","Di","Mi","Do","Fr","Sa"];
var LAENDER = {"Baden-Württemberg":"BW","Bayern":"BY","Berlin":"BE","Brandenburg":"BB","Bremen":"HB","Hamburg":"HH",
  "Hessen":"HE","Mecklenburg-Vorpommern":"MV","Niedersachsen":"NI","Nordrhein-Westfalen":"NW","Rheinland-Pfalz":"RP",
  "Saarland":"SL","Sachsen":"SN","Sachsen-Anhalt":"ST","Schleswig-Holstein":"SH","Thüringen":"TH","nur bundesweit":"--"};
var ZEILE = ["datum","tag","feiertag","art","termin","b1","e1","b2","e2","pause","plus","netto","soll","ist","saldo","nacht","duz","tg","bem"];
var EINGABE = ["art","termin","b1","e1","b2","e2","pause","plus","bem"];

function pad(n){return (n<10?"0":"")+n;}
function iso(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function num(v){ if(v===null||v===undefined) return NaN; var s=String(v).replace(/\s/g,"").replace(",","."); if(s==="") return NaN; return Number(s); }
function zeit(v){ // "7:30", "07:30", "7.30", "730", "7" -> Stunden
  var s=String(v===null||v===undefined?"":v).replace(/\s/g,""); if(s==="") return NaN;
  var m=s.match(/^(\d{1,2})[:.,](\d{2})$/); if(m) return Number(m[1])+Number(m[2])/60;
  m=s.match(/^(\d{1,2})(\d{2})$/); if(m) return Number(m[1])+Number(m[2])/60;
  m=s.match(/^(\d{1,2})$/); if(m) return Number(m[1]);
  return NaN; }
// Kaufmännisch auf 2 Stellen runden (ab 0,5 aufwärts). Der kleine Zuschlag gleicht Gleitkomma-Fehler aus
// (7,5 × 3,15 ergibt im Rechner 23,62499999… und würde sonst auf 23,62 statt 23,63 abgerundet).
function r2(x){ x=Number(x)||0; var a=Math.floor(Math.abs(x)*100+0.5+1e-7)/100; return x<0?-a:a; }
function fmt(x){ if(!x) return ""; return r2(x).toFixed(2).replace(".",","); }
function fmtS(x){ if(Math.abs(x)<0.005) return "0,00"; return (x>0?"+":"")+r2(x).toFixed(2).replace(".",","); }
function eur(x){ if(!x) return ""; return r2(x).toFixed(2).replace(".",","); }
function ov(s,e,a,b){ return Math.max(0,Math.min(e,b)-Math.max(s,a)); }

// ---------- Feiertage
function ostern(y){ // Gaußsche Osterformel (gregorianisch)
  var a=y%19, b=Math.floor(y/100), c=y%100, d=Math.floor(b/4), e=b%4, f=Math.floor((b+8)/25), g=Math.floor((b-f+1)/3);
  var h=(19*a+b-d-g+15)%30, i=Math.floor(c/4), k=c%4, l=(32+2*e+2*i-h-k)%7, m=Math.floor((a+11*h+22*l)/451);
  var mon=Math.floor((h+l-7*m+114)/31), tag=((h+l-7*m+114)%31)+1;
  return new Date(y,mon-1,tag); }
function plusTage(d,n){ var x=new Date(d.getTime()); x.setDate(x.getDate()+n); return x; }
var _ftCache = {};
function feiertage(y, bl){
  var key=y+"/"+bl; if(_ftCache[key]) return _ftCache[key];
  var o=ostern(y), L={};
  function add(d,name,laender){ if(!laender||laender.indexOf(bl)>=0) L[iso(d)]=name; }
  add(new Date(y,0,1),"Neujahr");
  add(new Date(y,0,6),"Hl. Drei Könige",["BW","BY","ST"]);
  if(y>=2019) add(new Date(y,2,8),"Frauentag",y>=2023?["BE","MV"]:["BE"]);
  add(plusTage(o,-2),"Karfreitag");
  add(plusTage(o,1),"Ostermontag");
  add(new Date(y,4,1),"Tag der Arbeit");
  add(plusTage(o,39),"Christi Himmelfahrt");
  add(plusTage(o,50),"Pfingstmontag");
  add(plusTage(o,60),"Fronleichnam",["BW","BY","HE","NW","RP","SL"]);
  add(new Date(y,7,15),"Mariä Himmelfahrt",["SL"]);
  if(y>=2019) add(new Date(y,8,20),"Weltkindertag",["TH"]);
  add(new Date(y,9,3),"Tag d. Dt. Einheit");
  add(new Date(y,9,31),"Reformationstag",["BB","HB","HH","MV","NI","SN","ST","SH","TH"]);
  add(new Date(y,10,1),"Allerheiligen",["BW","BY","NW","RP","SL"]);
  var bb=new Date(y,10,22); while(bb.getDay()!==3) bb=plusTage(bb,-1); // Mittwoch vor dem 23.11.
  add(bb,"Buß- und Bettag",["SN"]);
  add(new Date(y,11,25),"1. Weihnachtstag");
  add(new Date(y,11,26),"2. Weihnachtstag");
  _ftCache[key]=L; return L; }

// set: Einstellungen (bl, hsfrei)
function feiertagName(d,set){
  var n=feiertage(d.getFullYear(),set.bl)[iso(d)]; if(n) return n;
  if(d.getMonth()===11&&d.getDate()===24) return set.hsfrei?"Heiligabend (frei)":"Heiligabend";
  if(d.getMonth()===11&&d.getDate()===31) return set.hsfrei?"Silvester (frei)":"Silvester";
  return ""; }
// 1 = Werktag, 2 = Samstag, 3 = Sonntag/Feiertag
function typ(d,set){ var w=d.getDay(); if(w===0||feiertage(d.getFullYear(),set.bl)[iso(d)]) return 3; if(w===6) return 2; return 1; }
// Tage, an denen die Sonn-/Feiertags-DuZ ab 12 Uhr gilt: 24.12., 31.12., Ostersamstag, Pfingstsamstag
function sonder(d){
  if(d.getMonth()===11&&(d.getDate()===24||d.getDate()===31)) return true;
  var o=ostern(d.getFullYear()), s=iso(d);
  return s===iso(plusTage(o,-1))||s===iso(plusTage(o,48)); }
// dienstfrei (Soll 0)?
function frei(d,set){ return typ(d,set)>=2 || (set.hsfrei&&d.getMonth()===11&&(d.getDate()===24||d.getDate()===31)); }
// Farbe der Zeile
function zeilenArt(d,set){
  if(feiertage(d.getFullYear(),set.bl)[iso(d)]) return "ft";
  if(set.hsfrei&&d.getMonth()===11&&(d.getDate()===24||d.getDate()===31)&&d.getDay()!==0&&d.getDay()!==6) return "ft";
  if(d.getDay()===0) return "so"; if(d.getDay()===6) return "sa"; return "wt"; }

var DEFAULTS = {set_regel:"8,2", set_uebertrag:"0", set_nvor:"0", set_zuvor:"0", set_bl:"Rheinland-Pfalz", set_hsfrei:"Ja",
  set_sf:"6,31", set_sa:"1,49", set_saab:"13", set_nacht:"2,97", set_sonderab:"12", set_duzmin:"5",
  set_tgsatz:"14", set_tgmin:"8", set_ruest:"1", set_tgohne:"Ja", set_abzugda:"", set_abzugf:"", set_weregel:"Nein", set_warn:"40",
  set_dwzan:"Ja", set_dwzsatz:"2,40", set_dwzmax:"108", set_dwzerh:"1", set_dwzzus:"20", set_paare:"4", set_bakt:"14", set_daapause:"Ja", set_wzmin:"7", set_wzmax:"17",
  set_dwznacht:"5", set_dwzueb:"135", set_pauseanr:"Ja", set_pausenacht:"35", set_zunacht:"35", set_zumax:"70"};

function rechneTag(d, inp, set){
  // inp: {art,b1,e1,b2,e2,pause,plus}
  var schichten=[], brutto=0;
  [[inp.b1,inp.e1],[inp.b2,inp.e2]].forEach(function(p){
    var b=zeit(p[0]), e=zeit(p[1]);
    if(!isNaN(b)&&!isNaN(e)){ var en=e<=b?e+24:e; schichten.push([b,en]); brutto+=en-b; }
  });
  var pause=num(inp.pause); if(isNaN(pause)) pause=0;
  var pauseStd=brutto>0?pause/60:0;
  var netto=Math.max(0,brutto-pauseStd);
  var sollAuto=frei(d,set)?0:set.regel;
  var art=inp.art||"Dienst", hatZeit=schichten.length>0;
  var soll=sollAuto;
  if(set.weRegel&&sollAuto===0&&hatZeit&&art!=="DA"&&art!=="F"&&art!=="Freizeitausgleich") soll=Math.min(set.regel,netto); // WE/Feiertag: bis Regelzeit normal
  var plus=num(inp.plus); if(isNaN(plus)) plus=0;
  var ist;
  if(art==="Urlaub"||art==="Krank"||art==="Sonderurlaub") ist=sollAuto;
  else if(art==="DA") ist=soll-(isNaN(set.abzugDA)?set.regel:set.abzugDA);
  else if(art==="F") ist=soll-(isNaN(set.abzugF)?set.regel:set.abzugF);
  else if(art==="Freizeitausgleich") ist=0;
  else ist=hatZeit?netto:soll;
  ist+=plus;
  var nacht=0, n06=0, sf=0, sa=0, nd=0, weStd=0;
  var d2=plusTage(d,1);
  schichten.forEach(function(sh){
    var s=sh[0], e=sh[1];
    nacht+=ov(s,e,0,6)+ov(s,e,20,30)+ov(s,e,44,54);
    n06+=ov(s,e,0,6)+ov(s,e,24,30)+ov(s,e,48,54);
    [[d,0],[d2,24]].forEach(function(x){
      var dd=x[0], o=x[1], tt=typ(dd,set), X=sonder(dd);
      if(tt===3) sf+=ov(s,e,o,o+24); else if(X) sf+=ov(s,e,o+set.sonderAb,o+24);
      if(tt===2&&!X) sa+=ov(s,e,o+set.saAb,o+20);
      if(tt<3){ nd+=ov(s,e,o,o+6); if(!X) nd+=ov(s,e,o+20,o+24); }
      if(tt>=2) weStd+=ov(s,e,o,o+24);
    });
  });
  var duz=sf*set.sf+sa*set.sa+nd*set.nacht;
  var tg=0;
  if(art==="Dienst"||art==="AD"){
    var tgStd=hatZeit?brutto+plus:(set.tgOhne?soll+plus:0);
    if(Math.round((tgStd-set.ruest)*1e4)/1e4>set.tgMin) tg=set.tgSatz;
  }
  return {netto:netto,soll:soll,ist:ist,saldo:ist-soll,nacht:nacht,n06:n06,duzStd:sf+sa+nd,sf:sf,sa:sa,nd:nd,duz:duz,tg:tg,hatZeit:hatZeit,
          pause:pauseStd,we:(brutto>0&&weStd*2>brutto)?1:0,
          starts:schichten.map(function(x){return x[0];})};
}

// Dienstpaare (Anfangszeiten 7–17 Std. auseinander) wie in der Excel: der höhere von zwei Zählwegen
function dienstpaare(starts,set){
  function passt(a,b){ var x=Math.round(Math.abs(a-b)*1e4)/1e4; return x>=set.wzMin&&x<=set.wzMax; }
  var offen=-1, folge=0;
  starts.forEach(function(s){ if(offen>=0&&passt(s,offen)){ folge++; offen=-1; } else offen=s; });
  var n=starts.length, w=0, eps=1e-4;
  starts.forEach(function(b){
    var u=0;
    starts.forEach(function(s){ if((s>b-set.wzMin+eps&&s<b+set.wzMin-eps)||s<b-set.wzMax-eps||s>b+set.wzMax+eps) u++; });
    if(u>w) w=u;
  });
  return Math.max(folge,Math.min(Math.floor(n/2),n-w));
}

function einstellungen(get){
  function roh(n){ var v=get(n); return (v===null||v===undefined||String(v)==="")?DEFAULTS[n]:String(v); }
  function g(n){ var v=num(roh(n)); return isNaN(v)?num(DEFAULTS[n]):v; }
  function ja(n){ return roh(n)!=="Nein"; }
  var m=MONATE_ANZ.indexOf(String(get("monat")))+1; if(m<1) m=1;
  var j=Math.floor(num(get("jahr"))); if(isNaN(j)||j<1900||j>2200) j=new Date().getFullYear();
  var bl=LAENDER[roh("set_bl")]; if(!bl) bl="RP";
  return {monat:m, jahr:j, bl:bl, hsfrei:ja("set_hsfrei"),
          regel:g("set_regel"), uebertrag:g("set_uebertrag"), nVor:g("set_nvor"), zuVor:g("set_zuvor"),
          sf:g("set_sf"), sa:g("set_sa"), saAb:g("set_saab"), nacht:g("set_nacht"), sonderAb:g("set_sonderab"), duzMin:g("set_duzmin"),
          tgSatz:g("set_tgsatz"), tgMin:g("set_tgmin"), ruest:g("set_ruest"), tgOhne:ja("set_tgohne"),
          abzugDA:num(get("set_abzugda")), abzugF:num(get("set_abzugf")), weRegel:ja("set_weregel"), warn:g("set_warn"),
          dwzAn:ja("set_dwzan"), dwzSatz:g("set_dwzsatz"), dwzMax:g("set_dwzmax"), dwzErh:g("set_dwzerh"), dwzZus:g("set_dwzzus"),
          paare:g("set_paare"), wzMin:g("set_wzmin"), wzMax:g("set_wzmax"), dwzNacht:g("set_dwznacht"), dwzUeb:g("set_dwzueb"),
          pauseAnr:ja("set_pauseanr"), pauseNacht:g("set_pausenacht"), zuNacht:g("set_zunacht"), zuMax:g("set_zumax")};
}
function f1(x){ return r2(x).toFixed(2).replace(".",","); }

// get(name) -> Wert, put(name, wert), style(zeile, art) mit art wt|sa|so|ft|aus
function rechneAlles(get, put, style){
  var set=einstellungen(get);
  var tage=new Date(set.jahr,set.monat,0).getDate();
  var S={soll:0,ist:0,nacht:0,n06:0,duzStd:0,sfStd:0,saStd:0,ndStd:0,duz:0,tg:0,tgTage:0,pause:0,we:0,starts:[],
         urlaub:0,krank:0,da:0,f:0,termin:{"Sport":0,"Schießen":0,"Schießtest":0,"Einsatztraining":0},tage:tage,set:set};
  put("titel","Arbeitszeit "+MONATE_ANZ[set.monat-1]+" "+set.jahr);
  for(var t=1;t<=31;t++){
    var p="r"+t+"_";
    if(t>tage){
      ["datum","tag","feiertag","netto","soll","ist","saldo","nacht","duz","tg"].forEach(function(k){ put(p+k,""); });
      if(style) style(t,"aus");
      continue;
    }
    var d=new Date(set.jahr,set.monat-1,t);
    put(p+"datum",pad(t)+"."+pad(set.monat)+"."+set.jahr);
    put(p+"tag",WT[d.getDay()]);
    put(p+"feiertag",feiertagName(d,set));
    if(style) style(t,zeilenArt(d,set));
    var art=String(get(p+"art")||"").replace(/^\s+|\s+$/g,"")||"Dienst"; // leer = wie Dienst
    var r=rechneTag(d,{art:art,b1:get(p+"b1"),e1:get(p+"e1"),b2:get(p+"b2"),e2:get(p+"e2"),
                        pause:get(p+"pause"),plus:get(p+"plus")},set);
    put(p+"netto",r.hatZeit?fmt(r.netto):"");
    put(p+"soll",fmt(r.soll));
    put(p+"ist",fmt(r.ist));
    put(p+"saldo",Math.abs(r.saldo)<0.005?"":fmtS(r.saldo));
    put(p+"nacht",fmt(r.nacht));
    put(p+"duz",eur(r.duz));
    put(p+"tg",eur(r.tg));
    S.soll+=r.soll; S.ist+=r.ist; S.nacht+=r.nacht; S.n06+=r.n06; S.duzStd+=r.duzStd; S.sfStd+=r.sf||0; S.saStd+=r.sa||0; S.ndStd+=r.nd||0;
    S.tg+=r.tg; if(r.tg>0) S.tgTage++; S.pause+=r.pause; S.we+=r.we; S.starts=S.starts.concat(r.starts);
    if(art==="Urlaub") S.urlaub++; else if(art==="Krank") S.krank++; else if(art==="DA") S.da++; else if(art==="F") S.f++;
    var tm=String(get(p+"termin")||""); if(S.termin[tm]!==undefined) S.termin[tm]++;
  }
  // Monat: Dienstpaare, Zulage wechselnde Zeiten, Pausen, Zusatzurlaub
  S.paare=dienstpaare(S.starts,set);
  var wechsel=S.paare>=set.paare;
  S.pauseAnr=(set.pauseAnr&&wechsel&&S.nacht>=set.pauseNacht)?S.pause:0;
  S.ist+=S.pauseAnr;
  S.saldo=S.ist-S.soll;
  // DuZ wie in der Bezügemitteilung: je Lohnart Stunden × Satz, kaufmännisch gerundet, dann zusammengezählt
  S.duz=r2(S.sfStd*set.sf)+r2(S.saStd*set.sa)+r2(S.ndStd*set.nacht);
  if(S.duzStd<=set.duzMin) S.duz=0; // DuZ erst ab mehr als 5 Std. im Monat
  S.ok=wechsel&&S.nacht>=set.dwzNacht;
  S.dwz=0; S.nUeb=0;
  if(set.dwzAn){
    var basis=set.nVor+(S.ok?S.nacht:0), bezahlt=Math.min(basis,set.dwzSatz>0?set.dwzMax/set.dwzSatz:0);
    S.dwz=r2(bezahlt*set.dwzSatz)+(S.ok?r2(S.n06*set.dwzErh)+(S.we>=3?set.dwzZus:0):0);
    S.nUeb=Math.min(set.dwzUeb,basis-bezahlt);
  }
  S.zuHalb=wechsel?((set.zuVor+S.nacht>=set.zuNacht)?1:0):0;
  S.zuUeb=wechsel?Math.min(set.zuMax,set.zuVor+S.nacht-S.zuHalb*set.zuNacht):set.zuVor;
  S.ueber=S.saldo+set.uebertrag;
  put("sum_soll",f1(S.soll)); put("sum_ist",f1(S.ist)); put("sum_saldo",fmtS(S.saldo));
  put("sum_ueber",fmtS(S.ueber)); put("sum_nacht",f1(S.nacht)); put("sum_n06",f1(S.n06));
  put("sum_pause",f1(S.pauseAnr)); put("sum_uk",S.urlaub+" / "+S.krank); put("sum_daf",S.da+" / "+S.f);
  put("sum_termine",S.termin["Sport"]+" · "+S.termin["Schießen"]+" · "+S.termin["Schießtest"]+" · "+S.termin["Einsatztraining"]);
  put("sum_duzstd",f1(S.duzStd)); put("sum_duz",f1(S.duz)); put("sum_tg",f1(S.tg)+"  ("+S.tgTage+" T.)");
  put("sum_paare",S.paare+" von "+set.paare); put("sum_we",String(S.we)); put("sum_ok",S.ok?"ja":"nein");
  put("sum_dwz",f1(S.dwz)); put("sum_nueb",f1(S.nUeb)); put("sum_zu",(S.zuHalb?"½ Tag":"kein")+" · Ü "+f1(S.zuUeb));
  S.gesamt=S.duz+S.dwz+S.tg;
  put("sum_gesamt",f1(S.gesamt));
  return S;
}

// ---------- Acrobat
var FARBEN = { // [Eingabefelder, berechnete Felder, Datum/Tag]
  wt:[[1,0.949,0.8],[0.949,0.949,0.949],[1,1,1]],
  sa:[[0.608,0.761,0.902],[0.608,0.761,0.902],[0.608,0.761,0.902]],
  so:[[0.663,0.816,0.557],[0.663,0.816,0.557],[0.663,0.816,0.557]],
  ft:[[0.957,0.690,0.518],[0.957,0.690,0.518],[0.957,0.690,0.518]],
  aus:[[0.85,0.85,0.85],[0.85,0.85,0.85],[0.85,0.85,0.85]]};
var _letzteAnsicht, _laeuft=false, _stil={};
function berechnen(doc){
  if(_laeuft) return; _laeuft=true;
  try{
    function get(n){ var f=doc.getField(n); return f?f.valueAsString:""; }
    var ansicht=get("monat")+"|"+get("jahr")+"|"+get("set_bl")+"|"+get("set_hsfrei");
    var neu=(ansicht!==_letzteAnsicht);
    var S=rechneAlles(get,
      function(n,v){ var f=doc.getField(n); if(f&&f.valueAsString!==v) f.value=v; },
      neu?function(t,art){
        if(_stil[t]===art) return; _stil[t]=art;
        var fb=FARBEN[art];
        ZEILE.forEach(function(k){
          var f=doc.getField("r"+t+"_"+k); if(!f) return;
          var ein=EINGABE.indexOf(k)>=0;
          f.fillColor=["RGB"].concat(ein?fb[0]:(k==="datum"||k==="tag"||k==="feiertag")?fb[2]:fb[1]);
          if(ein) f.readonly=(art==="aus");
        });
      }:null);
    var fu=doc.getField("sum_ueber"); if(fu) fu.fillColor=(S.ueber>S.set.warn)?["RGB",1,0.75,0.3]:["RGB",1,1,1];
    var fo=doc.getField("sum_ok"); if(fo) fo.fillColor=S.ok?["RGB",0.776,0.937,0.808]:["RGB",1,1,1];
    if(neu&&_letzteAnsicht!==undefined&&hatEingaben(doc)){
      app.alert("Monat/Jahr geändert. Es stehen noch Eingaben im Formular.\n\n"+
                "Wenn du einen neuen Monat anfangen willst: erst mit \"Speichern unter\" eine eigene Datei für diesen Monat anlegen, "+
                "dann auf \"Monat leeren\" klicken.",3);
    }
    _letzteAnsicht=ansicht;
  } finally { _laeuft=false; }
}
function hatEingaben(doc){
  for(var t=1;t<=31;t++) for(var i=1;i<EINGABE.length;i++){
    var k=EINGABE[i], f=doc.getField("r"+t+"_"+k); if(!f) continue;
    var v=String(f.valueAsString).replace(/^\s+|\s+$/g,""); if(k==="pause"){ if(v!=="0"&&v!=="") return true; } else if(v!=="") return true;
  }
  for(t=1;t<=31;t++){ var a=doc.getField("r"+t+"_art"); if(a){ var av=String(a.valueAsString).replace(/^\s+|\s+$/g,""); if(av!==""&&av!=="Dienst") return true; } }
  return false; }
function monatLeeren(doc){
  if(app.alert("Alle Eingaben dieses Monats (Art, Zeiten, Pause, +/-, Bemerkung) löschen?\n"+
               "Die Einstellungen bleiben erhalten.\n\nTipp: Vorher mit \"Speichern unter\" sichern.",2,2)!==4) return;
  _laeuft=true;
  try{
    for(var t=1;t<=31;t++) EINGABE.forEach(function(k){
      var f=doc.getField("r"+t+"_"+k); if(!f) return;
      f.value=(k==="art")?"Dienst":(k==="pause")?"0":(k==="termin")?" ":"";
    });
  } finally { _laeuft=false; }
  berechnen(doc);
}
if(typeof module!=="undefined") module.exports={DEFAULTS:DEFAULTS,dienstpaare:dienstpaare,rechneAlles:rechneAlles,rechneTag:rechneTag,feiertage:feiertage,ostern:ostern,MONATE_ANZ:MONATE_ANZ,LAENDER:LAENDER};
