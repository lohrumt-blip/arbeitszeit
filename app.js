// Arbeitszeit-App – Bedienung, Speicherung, PDF. Die Rechenregeln stehen unverändert in calc.js
// (dieselbe Datei wie im ausfüllbaren PDF-Formular, abgeglichen mit Thomas' Excel).
{
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad2 = n => (n < 10 ? "0" : "") + n;
const mkey = (y, m) => y + "-" + pad2(m);
const ARTEN = [["Dienst","Dienst"],["AD","AD"],["B","B (Büro)"],["Urlaub","Urlaub"],["Krank","Krank"],["Sonderurlaub","Sonder­urlaub"],["DA","DA"],["F","F"],["Freizeitausgleich","Freizeit­ausgleich"],["Mobiles Arbeiten","Mobiles Arbeiten"]];
const TERMINE = [["","kein"],["Sport","Sport"],["Schießen","Schießen"],["Schießtest","Schießtest"],["Einsatztraining","ETR"]];
const INPUTS = ["art","termin","b1","e1","b2","e2","pause","plus","bem","nman","iman"];
const LS = "arbeitszeit.app.v1";
const APP_STAND = "10.12.2026 · Urlaubskonto getrennt, Kopfangaben";

// ---------- Zustand
let state = {settings: {}, settingsT: 0, months: {}, years: {}};
// Zusätzliche Werte wie in der Excel (Einstellungen C9, C80–C83, Blatt Termine)
Object.assign(DEFAULTS, {set_urlaub: "30", set_zunacht2: "100", set_zumax2: "100", set_zumaxtage: "6", set_zuextra: "0", set_gebjahr: "", arbeitszeit: "100",
  set_tsport: "12", set_tschiess: "6", set_ttest: "1", set_tetr: "4", set_manni: "Ja", set_nfest: "", set_nfestbis: "8,25", set_mobil: "8,5", set_mobilpause: "30"});
try { const raw = localStorage.getItem(LS); if (raw) state = Object.assign(state, JSON.parse(raw)); } catch (e) {}
if (!state.years) state.years = {};
const now = new Date();
let cur = {y: now.getFullYear(), m: now.getMonth() + 1};
let openDay = 0;

// Persönliche Angaben für die Kopfzeilen der PDFs (⚙︎ Allgemein)
function azProz() { const v = num(String(setting("arbeitszeit") || "").replace("%", "")); return isNaN(v) ? "" : nf(Math.max(0, Math.min(100, v))) + " %"; }
function persLine() {
  return [setting("amtsbez"), setting("set_gebjahr") ? "geb. " + setting("set_gebjahr") : "", azProz() ? "Arbeitszeit " + azProz() : "", setting("orgeinheit")].filter(Boolean).join("  ·  ");
}
function setting(n) { const v = state.settings[n]; return (v === undefined || v === null || v === "") ? (DEFAULTS[n] === undefined ? "" : DEFAULTS[n]) : v; }
function monthData(y, m, create) {
  const k = mkey(y, m);
  if (!state.months[k] && create) state.months[k] = {days: {}, carry: {}, t: 0};
  return state.months[k] || {days: {}, carry: {}, t: 0};
}
function hasData(md) {
  if (!md || !md.days) return false;
  return Object.values(md.days).some(d => d && INPUTS.some(k => d[k] !== undefined && d[k] !== "" && !(k === "pause" && String(d[k]) === "0")));
}

// ---------- Rechnen (über calc.js)
// Netto/Ist von Hand (wie Excel Spalte V/W, Schalter Einstellungen C135): calc.js bleibt unverändert,
// das Tagesergebnis wird danach überschrieben. Netto von Hand zählt bei Dienst/AD/B auch als Ist (+ Korrektur),
// Ist von Hand ersetzt das Ist ganz. Tagegeld, Nacht und DuZ bleiben aus den Uhrzeiten.
// Dienstpaare nach § 17a EZulV: „Anfangsuhrzeiten zweier Dienste“ im Kalendermonat – die Dienste müssen nicht
// aufeinander folgen. Zusätzlich zur bisherigen Zählung (calc.js, wie Excel) wird geprüft, wie viele Paare sich aus allen
// Dienstbeginnen des Monats bilden lassen: die k frühesten mit den k spätesten (Excel-Hilfsspalte AY). Der höhere Wert gilt.
const dienstpaareOrig = window.dienstpaare;
window.dienstpaare = function (starts, set) {
  const alt = dienstpaareOrig(starts, set);
  const s = starts.slice().sort((a, b) => a - b), n = s.length;
  let best = 0;
  for (let k = 1; k <= Math.floor(n / 2); k++) {
    let ok = true;
    for (let i = 0; i < k; i++) { const d = Math.round((s[n - k + i] - s[i]) * 1e4) / 1e4; if (d < set.wzMin || d > set.wzMax) { ok = false; break; } }
    if (ok) best = k;
  }
  return Math.max(alt, best);
};
let curOV = null;
const manVal = v => { if (v === undefined || v === null || String(v).trim() === "") return null; const n = num(v); return isNaN(n) ? null : n; };
const manOn = () => setting("set_manni") === "Ja";
const rechneTagOrig = window.rechneTag;
const tagMitExtras = function (d, inp, set) {
  const r = rechneTagOrig(d, inp, set);
  const art = inp.art || "Dienst";
  let plus = num(inp.plus); if (isNaN(plus)) plus = 0;
  // Mobiles Arbeiten ohne Uhrzeiten (wie Excel MobilStd/MobilPause): 8,5 Std. minus Pause; ohne gewählte Pause
  // gilt die Pause aus ⚙︎ (30 Min.) → 8,0 Std.; mit Uhrzeiten wie Büro aus den Zeiten
  const mob = manVal(setting("set_mobil"));
  const mobTag = art === "Mobiles Arbeiten" && !r.hatZeit && mob !== null;
  if (mobTag) {
    let pz = num(inp.pause); if (isNaN(pz) || pz <= 0) { pz = manVal(setting("set_mobilpause")); if (pz === null) pz = 0; }
    r.netto = Math.max(0, mob - pz / 60); r.hatZeit = true; r.ist = r.netto + plus; r.saldo = r.ist - r.soll;
  }
  const o = curOV && curOV[d.getDate()];
  if (!o) return r;
  // fester Wert nur für normale Dienste: länger als „fest bis“ (aus den Zeiten) = voll aus den Zeiten
  const bis = manVal(setting("set_nfestbis"));
  // (und kürzere Dienste als der feste Wert bleiben, wie sie sind)
  const nz = Math.round(r.netto * 1e4) / 1e4;
  const nUse = o.fest && bis !== null && (nz > bis || nz < o.n) ? null : o.n;
  if (nUse !== null) {
    r.netto = nUse; r.hatZeit = true;
    if (art === "Dienst" || art === "AD" || art === "B" || mobTag) r.ist = nUse + plus;
    if (set.weRegel && frei(d, set) && art !== "DA" && art !== "F" && art !== "Freizeitausgleich") r.soll = Math.min(set.regel, nUse);
  } else if (o.fest) o.festAus = true;
  if (o.i !== null) r.ist = o.i;
  r.saldo = r.ist - r.soll;
  return r;
};
function dayMan(d) { if (!manOn() || !d) return null; const n = manVal(d.nman), i = manVal(d.iman); return n === null && i === null ? null : {n, i}; }
// Fester Wert aus den Einstellungen (wie Excel C136): gilt für jeden Tag mit Uhrzeiten und Art Dienst/AD/B/leer,
// solange beim Tag nichts von Hand steht.
const festVal = () => manOn() ? manVal(setting("set_nfest")) : null;
const isDienstArt = a => !a || a === "Dienst" || a === "AD" || a === "B";
const hasTimes = d => !!(d && ((d.b1 && d.e1) || (d.b2 && d.e2)));
function dayOV(d) {
  const o = dayMan(d), f = festVal();
  if (f !== null && hasTimes(d) && isDienstArt(d.art) && (!o || o.n === null)) return {n: f, i: o ? o.i : null, fest: true};
  return o;
}
// Für das Zulagen-Blatt: Tagesergebnis merken und die DuZ-Stunden wie in calc.js nach Art aufteilen
// (Sonn-/Feiertag, Samstag, Nacht – entspricht Excel Spalte R, S, T)
let curDet = null;
window.rechneTag = function (d, inp, set) {
  const r = tagMitExtras(d, inp, set);
  if (curDet) curDet[d.getDate()] = Object.assign({}, r, duzTeile(d, inp, set), {art: inp.art});
  return r;
};
function duzTeile(d, inp, set) {
  const sch = [];
  [[inp.b1, inp.e1], [inp.b2, inp.e2]].forEach(p => { const b = zeit(p[0]), e = zeit(p[1]); if (!isNaN(b) && !isNaN(e)) sch.push([b, e <= b ? e + 24 : e]); });
  let sf = 0, sa = 0, nd = 0; const d2 = plusTage(d, 1);
  sch.forEach(([s, e]) => {
    [[d, 0], [d2, 24]].forEach(([dd, o]) => {
      const tt = typ(dd, set), X = sonder(dd);
      if (tt === 3) sf += ov(s, e, o, o + 24); else if (X) sf += ov(s, e, o + set.sonderAb, o + 24);
      if (tt === 2 && !X) sa += ov(s, e, o + set.saAb, o + 20);
      if (tt < 3) { nd += ov(s, e, o, o + 6); if (!X) nd += ov(s, e, o + 20, o + 24); }
    });
  });
  return {sf, sa, nd, sch};
}
const memo = new Map();
function calcMonth(y, m, depth) {
  const k = mkey(y, m);
  if (memo.has(k)) return memo.get(k);
  const md = monthData(y, m);
  const carry = carryFor(y, m, (depth || 0) + 1);
  const vals = {monat: MONATE_ANZ[m - 1], jahr: String(y)};
  Object.keys(DEFAULTS).forEach(n => vals[n] = setting(n));
  vals.set_uebertrag = String(carry.ue).replace(".", ",");
  vals.set_nvor = String(carry.nvor).replace(".", ",");
  vals.set_zuvor = String(carry.zuvor).replace(".", ",");
  for (let t = 1; t <= 31; t++) {
    const d = md.days[t] || {};
    INPUTS.forEach(f => vals["r" + t + "_" + f] = d[f] === undefined ? "" : String(d[f]));
  }
  const out = {}, sty = {};
  const det = {}; curDet = det;
  const ovMap = {}; curOV = ovMap; for (let t = 1; t <= 31; t++) { const o = dayOV(md.days[t]); if (o) curOV[t] = o; }
  let S; try { S = rechneAlles(n => vals[n] === undefined ? "" : vals[n], (n, v) => out[n] = v, (t, a) => sty[t] = a); } finally { curOV = null; curDet = null; }
  const r = {S, out, sty, carry, ov: ovMap, det};
  memo.set(k, r);
  return r;
}
// Überträge wie in der Excel: Januar aus „Überträge aus dem Vorjahr“ (leer = automatisch aus dem Dezember davor,
// falls das Vorjahr in der App steht), jeder weitere Monat aus dem Vormonat – auch über leere Monate hinweg.
// Ein von Hand eingetragener Monatswert ersetzt den automatischen (wie Excel „Überstunden-Stand am Monatsanfang“).
function yearHasData(y) { for (let m = 1; m <= 12; m++) if (hasData(state.months[mkey(y, m)])) return true; return false; }
function isSet(v) { return v !== undefined && v !== null && String(v).trim() !== "" && !isNaN(num(v)); }
function yearIn(y, depth) {
  const k = "VJ" + y; if (memo.has(k)) return memo.get(k);
  const Y = state.years[y] || {};
  let auto = {ue: 0, nvor: 0, zu1: 0, zu2: 0, rest: 0, zuvj: 0}, src = false;
  if ((depth || 0) < 2000 && yearHasData(y - 1)) {
    const p = calcMonth(y - 1, 12, depth).S, yr = calcYear(y - 1, depth);
    auto = {ue: p.ueber, nvor: p.nUeb, zu1: yr.zu.up ? 0 : p.zuUeb, zu2: yr.zu.t29, rest: yr.rest, zuvj: yr.zu.t28}; // § 12 Abs. 4: angerechnete Abs.-1-Stunden sind verbraucht
    src = true;
  }
  const pick = n => isSet(Y[n]) ? num(Y[n]) : auto[n];
  const r = {ue: pick("ue"), nvor: pick("nvor"), zu1: pick("zu1"), zu2: pick("zu2"), rest: pick("rest"), zuvj: pick("zuvj"), auto, src};
  memo.set(k, r); return r;
}
function carryFor(y, m, depth) {
  const c = monthData(y, m).carry || {};
  let auto, src;
  if (m === 1) { const yi = yearIn(y, depth); auto = {ue: yi.ue, nvor: yi.nvor, zuvor: yi.zu1}; src = "Überträge aus dem Vorjahr"; }
  else { const p = calcMonth(y, m - 1, depth).S; auto = {ue: p.ueber, nvor: p.nUeb, zuvor: p.zuUeb}; src = "aus " + MONATE_ANZ[m - 2]; }
  const pick = n => isSet(c[n]) ? num(c[n]) : auto[n];
  return {ue: pick("ue"), nvor: pick("nvor"), zuvor: pick("zuvor"), auto, src, manual: {ue: isSet(c.ue), nvor: isSet(c.nvor), zuvor: isSet(c.zuvor)}};
}
// Daten (TT.MM.) aller Tage eines Jahres mit diesem Termin, wie Blatt „Termine“ / Jahresübersicht ab Zeile 48
function terminDaten(y, n) {
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const md = state.months[mkey(y, m)]; if (!md || !md.days) continue;
    Object.keys(md.days).map(Number).sort((a, b) => a - b).forEach(t => { const d = md.days[t]; if (d && d.termin === n && t <= new Date(y, m, 0).getDate()) out.push(pad2(t) + "." + pad2(m) + "."); });
  }
  return out;
}
// Jahreswerte wie Blatt „Jahresübersicht“ (Zeilen 4–5, 21–29) und „Termine“
// § 12 Abs. 5 EUrlV: ab dem Jahr, in dem man 50 wird, 1 Tag mehr; ab 60 noch 1 Tag. Dazu „Weitere Tage“ von Hand.
function zuExtra(y) {
  const v = n => { const x = num(setting(n)); return isNaN(x) ? 0 : x; }, gj = v("set_gebjahr");
  return (gj > 1900 ? (y - gj >= 50 ? 1 : 0) + (y - gj >= 60 ? 1 : 0) : 0) + v("set_zuextra");
}
function calcYear(y, depth, bis) {
  bis = bis || 12;
  const k = "Y" + y + "-" + bis; if (memo.has(k)) return memo.get(k);
  const ms = []; for (let m = 1; m <= bis; m++) ms.push(calcMonth(y, m, depth));
  const yi = yearIn(y, depth);
  const sum = f => ms.reduce((a, x) => a + f(x.S), 0);
  const g = n => { const v = num(setting(n)); return isNaN(v) ? num(DEFAULTS[n]) : v; };
  // Zusatzurlaub § 12 EUrlV Monat für Monat (wie Liste der Dienststelle): H = halbe Tage Abs. 1, T2 = ganze Tage Abs. 2,
  // P = Abs.-2-Stunden im Topf. Ein Monat kann Stände von Hand bekommen (Einstieg mitten im Jahr): zh1, zt2, zp2.
  const n2 = g("set_zunacht2"), max2 = g("set_zumax2"), maxT = g("set_zumaxtage"), extra = zuExtra(y);
  const zuRes = (H, T2, P, af) => { const t25 = Math.floor(H / 2), up = P + af >= n2, a4 = up ? Math.floor((P + af) / n2) : 0, t27 = T2 + a4;
    return {t25, up, a4, t27, t28: Math.min(maxT, t25 + t27) + extra, t26: T2 * n2 + P,
      t29: Math.min(max2, T2 * n2 + P + (up ? af : 0) - n2 * Math.min(t27, Math.max(0, maxT - t25)))}; };
  let H = 0, T2 = 0, P = yi.zu2;
  const zuW = ms.map((x, i) => {
    const S = x.S, c = monthData(y, i + 1).carry || {}, w = S.paare >= S.set.paare;
    const hand = isSet(c.zh1) || isSet(c.zt2) || isSet(c.zp2);
    if (isSet(c.zh1)) H = Math.round(num(c.zh1) * 2);
    if (isSet(c.zt2)) T2 = num(c.zt2);
    if (isSet(c.zp2)) P = num(c.zp2);
    const st = {H, T2, P}, start = zuRes(H, T2, P, S.set.zuVor).t28;
    H += S.zuHalb; let neu2 = 0;
    if (!w) { P += S.nacht; neu2 = Math.floor(P / n2); T2 += neu2; P -= neu2 * n2; }
    return {hand, st, start, w, H, T2, P, neu2, a2: w ? 0 : S.nacht, res: zuRes(H, T2, P, S.zuUeb)};
  });
  const last = zuW[bis - 1], af = ms[bis - 1].S.zuUeb, R0 = last.res;
  const halb = last.H, t25 = R0.t25, t26 = R0.t26, up = R0.up, t27 = R0.t27, t28 = R0.t28, t29 = R0.t29, ag = sum(S => S.paare >= S.set.paare ? 0 : S.nacht);
  const urlaub = sum(S => S.urlaub);
  // Urlaubskonto Monat für Monat, getrennt: Zusatzurlaub (im Vorjahr erarbeitet, jetzt nehmbar) und Erholungsurlaub.
  // Urlaub wird zuerst vom Zusatzurlaub abgezogen, dann vom Erholungsurlaub. Neu erarbeiteter Zusatzurlaub gilt erst im Folgejahr.
  const zuBis = j => zuW[j - 1].res.t28;
  const konto = []; let erSt = g("set_urlaub") + yi.rest, zuSt = yi.zuvj, letzterEintrag = 0;
  ms.forEach((x, i) => {
    const c = monthData(y, i + 1).carry || {}, manEr = isSet(c.urlaub), manZu = isSet(c.zurest), man = manEr || manZu;
    if (manEr) erSt = num(c.urlaub); if (manZu) zuSt = num(c.zurest);
    if (man) letzterEintrag = i + 1;
    const gut = isSet(c.zut) ? num(c.zut) : 0, zuVerf = zuSt + gut, gen = x.S.urlaub;
    const ausZu = Math.min(gen, Math.max(0, zuVerf)), ausEr = gen - ausZu, zuEnde = zuVerf - ausZu, erEnde = erSt - ausEr;
    konto.push({start: erSt + zuSt, man, manEr, manZu, genommen: gen, plus: gut, zuHand: gut, ende: erEnde + zuEnde,
      zuStart: zuSt, ausZu, zuEnde, erStart: erSt, ausEr, erEnde, neu: zuBis(i + 1)});
    erSt = erEnde; zuSt = zuEnde;
  });
  const stand = erSt + zuSt;
  const tm = [["Sport", "set_tsport"], ["Schießen", "set_tschiess"], ["Schießtest", "set_ttest"], ["Einsatztraining", "set_tetr"]]
    .map(([n, s]) => { const done = sum(S => S.termin[n]); const soll = g(s); return {n, soll, done, offen: Math.max(0, soll - done), daten: terminDaten(y, n)}; });
  const r = {ms, yi, ueber: ms[bis - 1].S.ueber, saldo: sum(S => S.saldo), soll: sum(S => S.soll), ist: sum(S => S.ist), nacht: sum(S => S.nacht),
    n06: sum(S => S.n06), duz: sum(S => S.duz), tg: sum(S => S.tg), tgTage: sum(S => S.tgTage), dwz: sum(S => S.dwz), gesamt: sum(S => S.gesamt),
    krank: sum(S => S.krank), da: sum(S => S.da), f: sum(S => S.f), pause: sum(S => S.pauseAnr), erfuellt: ms.filter(x => x.S.ok).length,
    urlaub, anspruch: g("set_urlaub"), rest: stand, restEr: erSt, restZu: zuSt, konto, letzterEintrag,
    zu: {halb, t25, ag, t26, t27, t28, t29, af, up, a4: R0.a4, T2: last.T2, P: last.P, extra, n2, maxT, zuW}, tm, tmOffen: tm.reduce((a, x) => a + x.offen, 0)};
  memo.set(k, r); return r;
}
function tg(x) { return nf(x) + (Math.abs(x) === 1 ? " Tag" : " Tage"); }
function nf(x) { const r = Math.round(x * 100) / 100; return Number.isInteger(r) ? String(r).replace("-", "−") : de(r).replace("-", "−"); }
function rnd(x) { return Math.round((x || 0) * 100) / 100; }
const de = (x, d = 2) => (Math.round(x * 100) / 100).toFixed(d).replace(".", ",");
const deS = x => (Math.abs(x) < 0.005 ? "0,00" : (x > 0 ? "+" : "−") + de(Math.abs(x)));

// ---------- Speichern (Gerät + Claude-Konto, falls vorhanden)
let db = null, uid = null, syncNote = "Gespeichert auf diesem Gerät.";
const timers = {};
function persist(docId) {
  memo.clear();
  try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
  if (db && uid && docId) {
    clearTimeout(timers[docId]);
    timers[docId] = setTimeout(() => pushDoc(docId), 900);
  }
}
const writing = {};
async function pushDoc(id) {
  if (writing[id]) { timers[id] = setTimeout(() => pushDoc(id), 500); return; }
  writing[id] = true;
  try {
    const src = id === "settings" ? null : id.startsWith("y-") ? (state.years[id.slice(2)] || {}) : (state.months[id.slice(2)] || {});
    const body = id === "settings" ? {v: JSON.stringify(state.settings), t: state.settingsT} : {v: JSON.stringify(src), t: src.t || 0};
    await db.collection("data/users/" + uid).doc(id).set(body);
    setSync("Gespeichert in deinem Claude-Konto und auf diesem Gerät.");
  } catch (e) { setSync("Nur auf diesem Gerät gespeichert (Konto gerade nicht erreichbar)."); }
  writing[id] = false;
}
function setSync(t) { syncNote = t; const s = $("sync"); if (s) s.textContent = t; const s2 = $("syncSet"); if (s2) s2.textContent = t; }
async function connectDb() {
  if (!window.claude || !window.claude.use) return;
  try {
    const user = await window.claude.use("user");
    uid = user ? await user.id() : null;
    db = uid ? await window.claude.use("db") : null;
    if (!db) return;
    const snap = await db.collection("data/users/" + uid).get();
    const seen = new Set();
    snap.docs.forEach(doc => {
      const b = doc.data() || {}; seen.add(doc.id);
      let v; try { v = JSON.parse(b.v || "{}"); } catch (e) { return; }
      if (doc.id === "settings") {
        if ((b.t || 0) > (state.settingsT || 0)) { state.settings = v; state.settingsT = b.t; }
        else if ((b.t || 0) < (state.settingsT || 0)) pushDoc("settings");
      } else if (doc.id.startsWith("y-")) {
        const k = doc.id.slice(2), loc = state.years[k];
        if (!loc || (b.t || 0) > (loc.t || 0)) state.years[k] = v;
        else if ((b.t || 0) < (loc.t || 0)) pushDoc(doc.id);
      } else if (doc.id.startsWith("m-")) {
        const k = doc.id.slice(2), loc = state.months[k];
        if (!loc || (b.t || 0) > (loc.t || 0)) state.months[k] = v;
        else if ((b.t || 0) < (loc.t || 0)) pushDoc(doc.id);
      }
    });
    if (!snap.metadata || !snap.metadata.fromCache) {
      if (!seen.has("settings") && state.settingsT) pushDoc("settings");
      Object.keys(state.months).forEach(k => { if (!seen.has("m-" + k) && state.months[k].t) pushDoc("m-" + k); });
      Object.keys(state.years).forEach(k => { if (!seen.has("y-" + k) && state.years[k].t) pushDoc("y-" + k); });
    }
    memo.clear();
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
    setSync("Gespeichert in deinem Claude-Konto und auf diesem Gerät.");
    render(); if (openDay) fillDay();
  } catch (e) { db = null; }
}

// ---------- Hauptansicht
function render() {
  const {S, out, sty, carry} = calcMonth(cur.y, cur.m);
  $("mName").textContent = MONATE_ANZ[cur.m - 1] + " " + cur.y;
  $("mSub").textContent = setting("name") ? setting("name") : "Arbeitszeit · Monat wählen";
  const ue = $("kUeber"); ue.textContent = deS(S.ueber) + " Std.";
  ue.classList.toggle("warn", S.ueber > S.set.warn);
  $("kCarry").textContent = "Monat " + deS(S.saldo) + " · Übertrag " + deS(carry.ue);
  $("kSoll").textContent = de(S.soll); $("kIst").textContent = de(S.ist);
  const ks = $("kSaldo"); ks.textContent = deS(S.saldo); ks.className = S.saldo > 0.004 ? "pos" : S.saldo < -0.004 ? "neg" : "";
  $("kChips").innerHTML = [
    "Nacht " + de(S.nacht) + " Std.", "DuZ " + de(S.duz) + " €", "Tagegeld " + de(S.tg) + " € (" + S.tgTage + " T.)",
    `<span class="${S.paare >= S.set.paare ? "ok" : ""}">Dienstpaare ${S.paare} von ${S.set.paare}</span>`,
    "Zulagen " + de(S.gesamt) + " €"
  ].map(x => x.startsWith("<span") ? x : "<span>" + esc(x) + "</span>").join("");
  const yr = calcYear(cur.y, 0, cur.m);
  const rows = [["Überstunden", carry.ue, S.ueber, "ue", deS], ["Nachtstd. (Zulage)", carry.nvor, S.nUeb, "nvor", de], ["Zusatzurlaub (Std.)", carry.zuvor, S.zuUeb, "zuvor", de]];
  $("uebT").innerHTML = `<span></span><span class="h">aus ${cur.m === 1 ? "Vorjahr" : MONATE_ANZ[cur.m - 2]}</span><span></span><span class="h">in ${MONATE_ANZ[cur.m % 12]}</span>` +
    rows.map(([l, a, b, k, f]) => `<span class="l">${l}</span><span class="v${carry.manual[k] ? " man" : ""}">${f(a)}</span><span class="a">→</span><span class="v">${f(b)}</span>`).join("");
  $("uebF").innerHTML = `<span>Resturlaub: <b>${tg(yr.rest)}</b>${yr.restZu ? " (davon Zusatz " + nf(yr.restZu) + ")" : ""}</span><span>Zusatzurlaub erarbeitet ${cur.y}: <b>${tg(yr.zu.t28)}</b></span>` +
    `<span>diesen Monat: <b>${S.zuHalb ? "½ Tag" : "kein"}</b></span><span>Termine offen: <b>${yr.tmOffen}</b></span>`;
  const md = monthData(cur.y, cur.m);
  const today = new Date(); let html = "";
  for (let t = 1; t <= S.tage; t++) {
    const p = "r" + t + "_", d = md.days[t] || {};
    const art = d.art || "", hasT = (d.b1 && d.e1) || (d.b2 && d.e2);
    let main = "", cls = "t";
    if (hasT) {
      main = [d.b1 && d.e1 ? d.b1 + "–" + d.e1 : "", d.b2 && d.e2 ? d.b2 + "–" + d.e2 : ""].filter(Boolean).join(" · ");
    } else if (art && art !== "Dienst") main = artName(art);
    else if (out[p + "soll"]) { main = "Soll " + out[p + "soll"] + " Std."; cls += " empty"; }
    else { main = "frei"; cls += " empty"; }
    const tags = [];
    if (art && art !== "Dienst" && hasT) tags.push(`<span class="tag ${tagCls(art)}">${esc(art)}</span>`);
    else if (art && art !== "Dienst") tags.push(`<span class="tag ${tagCls(art)}">${esc(art)}</span>`);
    if (d.termin) tags.push(`<span class="tag t">${esc(d.termin === "Einsatztraining" ? "ETR" : d.termin)}</span>`);
    if (out[p + "feiertag"]) tags.push(esc(out[p + "feiertag"]));
    if (d.pause && d.pause !== "0") tags.push("Pause " + esc(d.pause));
    if (out[p + "nacht"]) tags.push("Nacht " + out[p + "nacht"]);
    if (out[p + "tg"]) tags.push("Tagegeld");
    if (dayMan(d)) tags.push("Netto/Ist von Hand");
    if (d.bem) tags.push("✎ " + esc(String(d.bem).slice(0, 30)));
    const sal = out[p + "saldo"];
    const isToday = today.getFullYear() === cur.y && today.getMonth() + 1 === cur.m && today.getDate() === t;
    html += `<button class="day ${sty[t] === "wt" ? "" : sty[t]}${isToday ? " today" : ""}" data-t="${t}">
      <div class="d"><b>${t}</b><span>${esc(out[p + "tag"])}</span></div>
      <div class="m"><div class="${cls}">${esc(main)}</div>${tags.length ? `<div class="s">${tags.map(x => x.startsWith("<span") ? x : "<span>" + x + "</span>").join("")}</div>` : ""}</div>
      <div class="r">${out[p + "netto"] ? `<b>${out[p + "netto"]}</b>` : ""}${sal ? `<span class="${sal[0] === "+" ? "pos" : "neg"}">${sal.replace("-", "−")}</span>` : ""}</div>
    </button>`;
  }
  $("list").innerHTML = html;
  $("sync").textContent = syncNote;
}
function artName(a) { const x = ARTEN.find(z => z[0] === a); return x ? x[1].replace(/­/g, "") : a; }
function tagCls(a) { return a === "Urlaub" || a === "Sonderurlaub" ? "u" : a === "Krank" ? "k" : (a === "DA" || a === "F" || a === "Freizeitausgleich") ? "f" : ""; }

// ---------- Blätter
function openSheet(id) { $(id).classList.add("open"); document.body.style.overflow = "hidden"; }
function closeSheet(id) { $(id).classList.remove("open"); if (!document.querySelector(".sheet.open")) document.body.style.overflow = ""; if (id === "dayS") { openDay = 0; render(); } }
document.querySelectorAll(".sheet").forEach(s => s.addEventListener("click", e => { if (e.target.closest("[data-close]")) closeSheet(s.id); }));

// ---------- Tag bearbeiten
function dayRec(create) { const md = monthData(cur.y, cur.m, create); if (create && !md.days[openDay]) md.days[openDay] = {}; return md.days[openDay] || {}; }
function touch() { const md = monthData(cur.y, cur.m, true); md.t = Date.now(); persist("m-" + mkey(cur.y, cur.m)); }
function setField(f, v) {
  const d = dayRec(true); d[f] = v;
  // nichts mehr eingetragen (z. B. Art wieder „leer“) = Tag ganz entfernen, er steht dann wieder als „frei“/Soll in der Liste
  if (!INPUTS.some(k => d[k] !== undefined && String(d[k]).trim() !== "" && !(k === "pause" && String(d[k]) === "0"))) delete monthData(cur.y, cur.m, true).days[openDay];
  touch(); fillDay(true);
}
function chipRow(el, list, val, f) {
  el.innerHTML = list.map(([v, l]) => `<button class="ch${v === val ? " on" : ""}" data-v="${esc(v)}">${l}</button>`).join("");
  el.onclick = e => { const b = e.target.closest(".ch"); if (b) setField(f, b.dataset.v); };
}
function openDayFn(t) { openDay = t; fillDay(); openSheet("dayS"); $("dBody").scrollTop = 0; }
function fillDay(keepInputs) {
  const t = openDay; if (!t) return;
  const {out} = calcMonth(cur.y, cur.m);
  const d = dayRec(false), p = "r" + t + "_";
  const dt = new Date(cur.y, cur.m - 1, t);
  const wd = ["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"][dt.getDay()];
  $("dTitle").innerHTML = esc(wd + ", " + pad2(t) + "." + pad2(cur.m) + "." + cur.y) + `<small>${esc(out[p + "feiertag"] || (dt.getDay() === 6 ? "Samstag" : dt.getDay() === 0 ? "Sonntag" : "Werktag · Soll " + (out[p + "soll"] || "0")))}</small>`;
  chipRow($("dArt"), [["", "– leer"]].concat(ARTEN), d.art || "", "art");
  chipRow($("dPause"), [["0", "keine"], ["30", "30 Min."], ["45", "45 Min."]], String(d.pause || "0"), "pause");
  chipRow($("dTermin"), TERMINE, d.termin || "", "termin");
  if (!keepInputs) {
    ["b1", "e1", "b2", "e2"].forEach(f => $(f).value = d[f] || "");
    $("plus").value = d.plus || ""; $("bem").value = d.bem || "";
    $("nman").value = d.nman || ""; $("iman").value = d.iman || "";
  }
  $("manSec").hidden = !manOn();
  let ov = calcMonth(cur.y, cur.m).ov[t]; ov = ov ? Object.assign({}, ov) : null;
  $("nman").placeholder = ov && ov.fest && !ov.festAus ? "fest " + String(setting("set_nfest")).replace(".", ",") : "automatisch";
  const zw = !!(d.b2 || d.e2) || !$("zweit").hidden && keepInputs;
  $("zweit").hidden = !zw; $("zweitBtn").hidden = zw;
  // Hinweise
  const m = [];
  [["b1", "e1", ""], ["b2", "e2", " (2. Dienst)"]].forEach(([b, e, s]) => {
    if (d[b] && d[e] && d[e] <= d[b]) m.push("Ende am Folgetag" + s + " – wird über Mitternacht gerechnet.");
    else if (!!d[b] !== !!d[e]) m.push((d[b] ? "Ende" : "Beginn") + s + " fehlt noch.");
  });
  $("mid1").textContent = m.join(" "); $("mid1").className = "note" + (m.some(x => x.includes("fehlt")) ? " warn" : "");
  // Gespeicherte Dienstzeiten (für alle Monate, nach Uhrzeit sortiert; lange drücken = löschen)
  $("presets").innerHTML = zeitenListe().map(x => `<button data-p="${esc(x)}">${esc(x)}</button>`).join("");
  // Ergebnis
  const sal = out[p + "saldo"] || "0,00";
  const mk = (v, on) => on ? v + (ov && ov.fest ? " (fest)" : " ✎") : v;
  if (ov && ov.fest && ov.festAus) { ov.n = null; ov.fest = false; if (ov.i === null) ov = null; }
  $("dRes").innerHTML = [["Netto", mk(out[p + "netto"] || "–", ov && ov.n !== null)], ["Soll", out[p + "soll"] || "0"], ["Ist", mk(out[p + "ist"] || "0", ov && (ov.i !== null || ov.n !== null))],
    ["Saldo", `<span class="${sal[0] === "+" ? "pos" : sal[0] === "-" ? "neg" : ""}">${esc(sal.replace("-", "−"))}</span>`],
    ["Nacht 20–6", out[p + "nacht"] || "–"], ["DuZ €", out[p + "duz"] || "–"], ["Tagegeld €", out[p + "tg"] || "–"], ["Pause", (d.pause && d.pause !== "0") ? d.pause + " Min." : "–"]]
    .map(([l, v]) => `<div><span class="lbl">${l}</span><b>${v.startsWith("<") ? v : esc(v)}</b></div>`).join("");
  $("dPrev").disabled = t <= 1;
  const tage = new Date(cur.y, cur.m, 0).getDate();
  $("dGo").textContent = t < tage ? "Nächster Tag ›" : "Fertig";
  $("dNext").disabled = t >= tage;
}
// ---------- Gespeicherte Dienstzeiten (state.settings._zeiten, auch in der Sicherung)
function zeitenListe() {
  let z = state.settings._zeiten;
  if (!Array.isArray(z)) { // einmalig: Vorgaben + alle bisher eingetragenen Zeiten
    const set = new Set(["06:00–14:00", "14:00–22:00", "22:00–06:00"]);
    Object.values(state.months).forEach(md => Object.values(md.days || {}).forEach(x => { if (x && x.b1 && x.e1) set.add(x.b1 + "–" + x.e1); if (x && x.b2 && x.e2) set.add(x.b2 + "–" + x.e2); }));
    z = state.settings._zeiten = [...set];
  }
  return z.slice().sort();
}
function zeitMerken(b, e) {
  if (!b || !e) return; const k = b + "–" + e, z = zeitenListe();
  if (!z.includes(k)) { state.settings._zeiten = z.concat(k).sort(); state.settingsT = Date.now(); persist("settings"); }
}
function zeitLoeschen(k) {
  state.settings._zeiten = zeitenListe().filter(x => x !== k); state.settingsT = Date.now(); persist("settings"); fillDay(true); toast("Zeit " + k + " entfernt.");
}
{ // lange drücken (0,6 s) auf eine Zeit = löschen
  let lp = null, lpDone = false;
  const start = e => { const b = e.target.closest("[data-p]"); if (!b) return; lpDone = false; clearTimeout(lp);
    lp = setTimeout(() => { lpDone = true; if (navigator.vibrate) navigator.vibrate(30); confirmDlg("Gespeicherte Zeit " + b.dataset.p + " aus der Liste löschen? Eingetragene Tage bleiben, wie sie sind.", "Löschen", () => zeitLoeschen(b.dataset.p)); }, 600); };
  const stop = () => clearTimeout(lp);
  $("presets").addEventListener("touchstart", start, {passive: true}); $("presets").addEventListener("mousedown", start);
  ["touchend", "touchmove", "touchcancel", "mouseup", "mouseleave"].forEach(ev => $("presets").addEventListener(ev, stop, {passive: true}));
  $("presets").addEventListener("contextmenu", e => { if (e.target.closest("[data-p]")) e.preventDefault(); });
  $("presets").addEventListener("click", e => { if (lpDone) { e.stopPropagation(); e.preventDefault(); lpDone = false; } }, true);
}
["b1", "e1", "b2", "e2"].forEach(f => $(f).addEventListener("change", () => {
  setField(f, $(f).value);
  const d = dayRec(false); zeitMerken(d.b1, d.e1); zeitMerken(d.b2, d.e2); fillDay(true);
}));
$("dBody").addEventListener("click", e => {
  const c = e.target.closest("[data-clr]"); if (c) { $(c.dataset.clr).value = ""; setField(c.dataset.clr, ""); }
  const p = e.target.closest("[data-p]");
  if (p) { const [b, en] = p.dataset.p.split("–"); const d = dayRec(true); d.b1 = b; d.e1 = en; if (!d.art) d.art = ""; touch(); fillDay(); }
});
$("plus").addEventListener("input", () => { const d = dayRec(true); d.plus = $("plus").value.trim(); touch(); fillDay(true); });
function stepPlus(dx) { let v = num($("plus").value); if (isNaN(v)) v = 0; v = Math.round((v + dx) * 100) / 100; $("plus").value = v ? String(v).replace(".", ",") : ""; $("plus").dispatchEvent(new Event("input")); }
$("plusMinus").onclick = () => stepPlus(-0.25); $("plusPlus").onclick = () => stepPlus(0.25);
["nman", "iman"].forEach(f => $(f).addEventListener("input", () => { const d = dayRec(true); d[f] = $(f).value.trim(); touch(); fillDay(true); }));
$("bem").addEventListener("input", () => { const d = dayRec(true); d.bem = $("bem").value; touch(); });
$("zweitBtn").onclick = () => { $("zweit").hidden = false; $("zweitBtn").hidden = true; $("b2").focus(); };
$("dPrev").onclick = () => { if (openDay > 1) { openDay--; fillDay(); $("dBody").scrollTop = 0; } };
$("dNext").onclick = () => { if (openDay < new Date(cur.y, cur.m, 0).getDate()) { openDay++; fillDay(); $("dBody").scrollTop = 0; } };
$("dGo").onclick = () => { const tage = new Date(cur.y, cur.m, 0).getDate(); if (openDay < tage) { openDay++; fillDay(); $("dBody").scrollTop = 0; } else closeSheet("dayS"); };
$("dCopy").onclick = () => {
  let src = null;
  if (openDay > 1) src = monthData(cur.y, cur.m).days[openDay - 1];
  else { const py = cur.m === 1 ? cur.y - 1 : cur.y, pm = cur.m === 1 ? 12 : cur.m - 1; const pmd = monthData(py, pm); src = pmd.days[new Date(py, pm, 0).getDate()]; }
  if (!src) { toast("Am Vortag ist nichts eingetragen."); return; }
  const d = dayRec(true); ["art", "b1", "e1", "b2", "e2", "pause"].forEach(f => d[f] = src[f] || ""); touch(); fillDay(); toast("Vom Vortag übernommen.");
};
$("dClear").onclick = () => { const md = monthData(cur.y, cur.m, true); delete md.days[openDay]; touch(); fillDay(); toast("Tag geleert."); };
$("list").addEventListener("click", e => { const b = e.target.closest(".day"); if (b) openDayFn(+b.dataset.t); });

// ---------- Monat wechseln
function go(dm) { let m = cur.m + dm, y = cur.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } cur = {y, m}; render(); window.scrollTo(0, 0); }
$("prevM").onclick = () => go(-1); $("nextM").onclick = () => go(1);
let pickY = cur.y;
function fillYears() {
  $("yTitle").textContent = pickY;
  $("ylist").innerHTML = MONATE_ANZ.map((n, i) => `<button class="ch${pickY === cur.y && i + 1 === cur.m ? " on" : ""}${hasData(state.months[mkey(pickY, i + 1)]) ? " has" : ""}" data-m="${i + 1}">${n}</button>`).join("");
}
$("mTitle").onclick = () => { pickY = cur.y; fillYears(); openSheet("monS"); };
$("yPrev").onclick = () => { pickY--; fillYears(); }; $("yNext").onclick = () => { pickY++; fillYears(); };
$("ylist").onclick = e => { const b = e.target.closest("[data-m]"); if (b) { cur = {y: pickY, m: +b.dataset.m}; render(); closeSheet("monS"); } };
$("toToday").onclick = () => { const n = new Date(); cur = {y: n.getFullYear(), m: n.getMonth() + 1}; render(); closeSheet("monS"); };

// ---------- Summen
const SUMS = [["Soll (Std.)", "sum_soll"], ["Ist (Std.)", "sum_ist"], ["Mehr-/Minder (Std.)", "sum_saldo"], ["Überstunden gesamt", "sum_ueber", 1],
  ["Nachtstd. 20–6", "sum_nacht"], ["Nachtstd. 0–6", "sum_n06"], ["Pausen angerechnet", "sum_pause"], ["Urlaub / Krank (Tage)", "sum_uk"],
  ["DA / F (Tage)", "sum_daf"], ["Sport · Schieß. · Test · ETR", "sum_termine"], ["DuZ-Stunden", "sum_duzstd"], ["DuZ (€)", "sum_duz"],
  ["Tagegeld (€)", "sum_tg"], ["Dienstpaare 7–17 Std.", "sum_paare"], ["Dienste Sa/So/Feiert.", "sum_we"], ["Wechseldienst erfüllt?", "sum_ok"],
  ["Zulage wechs. Zeiten (€)", "sum_dwz"], ["Nachtstd.-Übertrag", "sum_nueb"], ["Zusatzurlaub (½ Tag / Ü)", "sum_zu"], ["Zulagen gesamt (€)", "sum_gesamt", 1]];
const CARRY = [["ue", "Überstunden aus Vormonat"], ["nvor", "Nachtstd.-Übertrag (Zulage)"], ["zuvor", "Zusatzurlaub-Übertrag (Std.)"]];
function fillSums() {
  const {S, out, carry} = calcMonth(cur.y, cur.m);
  $("sTitle").textContent = "Summen " + MONATE_ANZ[cur.m - 1] + " " + cur.y;
  $("sums").innerHTML = SUMS.map(([l, k, hl]) => `<div class="${hl ? "hl" : ""}${k === "sum_ueber" && S.ueber > S.set.warn ? " warn" : ""}"><span class="lbl">${esc(l)}</span><b>${esc(String(out[k] || "").replace("-", "−"))}</b></div>`).join("");
  const c = monthData(cur.y, cur.m).carry || {};
  $("carryF").innerHTML = CARRY.map(([k, l]) => `<div class="set"><div class="lt">${l}<small>${carry.manual[k] ? "von Hand · automatisch wäre " + de(carry.auto[k]) : "automatisch " + esc(carry.src)}</small></div><input inputmode="decimal" data-c="${k}" value="${esc(c[k] || "")}" placeholder="${de(carry.auto[k])}"></div>`).join("") +
    `<p class="note">Im Januar kommen die Werte aus „Überträge aus dem Vorjahr“ (Knopf „Jahr“ unten). In den Folgemonat gehen: Überstunden ${deS(S.ueber)}, Nachtstd. ${de(S.nUeb)}, Zusatzurlaub ${de(S.zuUeb)} Std.</p>` +
    zuSec(cur.y, cur.m, c) + urlaubSec(cur.y, cur.m, c);
}
// Zusatzurlaub-Stand von Hand (z. B. aus der Liste der Dienststelle, wenn du mitten im Jahr einsteigst)
function zuSec(y, m, c) {
  const W = calcYear(y, 0, m).zu.zuW[m - 1], hand = W.hand;
  const f = (k, l, i, ph) => `<div class="set"><div class="lt">${l}<small>${esc(i)}</small></div><input inputmode="decimal" data-c="${k}" value="${esc(c[k] || "")}" placeholder="${ph}"></div>`;
  return `<h3 style="margin-top:16px">Zusatzurlaub § 12 – Stand am Monatsanfang</h3>
    <p class="note" style="margin-top:0">Nur ausfüllen, wenn du mitten im Jahr einsteigst oder an die Liste der Dienststelle angleichen willst. Den Abs.-1-Übertrag trägst du oben bei „Zusatzurlaub-Übertrag (Std.)“ ein.${hand ? " <b>✎ Stand von Hand aktiv.</b>" : ""}</p>` +
    f("zp2", "Abs. 2: Übertrag Vormonat (Std.)", "Liste: § 12 Abs. 2 „Übertrag Abs. 2“ des Vormonats", de(W.st.P)) +
    f("zh1", "Abs. 1: Zusatzurlaub bisher (Tage)", "Summe Spalte Abs. 1 „ZUrl“ bis Vormonat, z. B. 1,5", nf(W.st.H / 2)) +
    f("zt2", "Abs. 2: Zusatzurlaub bisher (Tage)", "Summe Spalte Abs. 2 „ZUrl“ bis Vormonat", nf(W.st.T2));
}
function urlaubSec(y, m, c) {
  const Yb = calcYear(y, 0, m), K = Yb.konto[m - 1], P = m > 1 ? calcYear(y, 0, m - 1).konto[m - 2] : null, yi = Yb.yi;
  const autoEr = P ? P.erEnde : num(setting("set_urlaub")) + yi.rest, autoZu = P ? P.zuEnde : yi.zuvj;
  const zr = (l, v, b) => `<div class="zrow"><span>${b ? "<b>" + l + "</b>" : l}</span><b>${v}</b></div>`;
  return `<h3 style="margin-top:16px">Urlaub in diesem Monat (Tage)</h3>
    <p class="note" style="margin-top:0">Urlaub (Art „Urlaub“) wird zuerst vom Zusatzurlaub abgezogen, dann vom Erholungsurlaub.</p>
    <div class="set"><div class="lt">Zusatzurlaub am Monatsanfang<small>${K.manZu ? "von Hand · automatisch wäre " + nf(autoZu) : "automatisch"} · im Vorjahr erarbeitet, noch nicht genommen</small></div><input inputmode="decimal" data-c="zurest" value="${esc(c.zurest || "")}" placeholder="${nf(autoZu)}"></div>
    <div class="set"><div class="lt">Erholungsurlaub am Monatsanfang<small>${K.manEr ? "von Hand · automatisch wäre " + nf(autoEr) : "automatisch"} · inkl. Resturlaub, ohne Zusatzurlaub</small></div><input inputmode="decimal" data-c="urlaub" value="${esc(c.urlaub || "")}" placeholder="${nf(autoEr)}"></div>
    <div class="set"><div class="lt">Zusatzurlaub gutschreiben<small>Tage, die du dazubekommen hast (kommen zum Zusatzurlaub)</small></div><input inputmode="decimal" data-c="zut" value="${esc(c.zut || "")}" placeholder="0"></div>
    ${zr("Zusatzurlaub: " + nf(K.zuStart) + (K.plus ? " + " + nf(K.plus) : "") + " − " + nf(K.ausZu) + " genommen", nf(K.zuEnde))}
    ${zr("Erholungsurlaub: " + nf(K.erStart) + " − " + nf(K.ausEr) + " genommen", nf(K.erEnde))}
    ${zr("= Resturlaub am Monatsende", tg(K.ende), 1)}
    ${zr("Zusatzurlaub erarbeitet " + y + " bis " + MONATE_ANZ[m - 1] + " (nehmbar " + (y + 1) + ")", nf(K.neu))}`;
}
$("carryF").addEventListener("change", e => {
  const i = e.target.closest("[data-c]"); if (!i) return;
  const md = monthData(cur.y, cur.m, true); md.carry = md.carry || {}; md.carry[i.dataset.c] = i.value.trim(); touch(); fillSums(); render();
});
$("konto").onclick = () => { fillSums(); openSheet("sumS"); };
$("ueb").onclick = () => { fillSums(); openSheet("sumS"); setTimeout(() => $("carryF").scrollIntoView({block: "start"}), 60); };
let dlgYes = null;
function confirmDlg(text, yesLabel, fn) { $("dlgT").textContent = text; $("dlgYes").textContent = yesLabel; dlgYes = fn; $("dlg").classList.add("open"); }
$("dlgNo").onclick = () => $("dlg").classList.remove("open");
$("dlgYes").onclick = () => { $("dlg").classList.remove("open"); if (dlgYes) dlgYes(); };
$("mClear").onclick = () => confirmDlg("Alle Eingaben von " + MONATE_ANZ[cur.m - 1] + " " + cur.y + " löschen? Einstellungen bleiben erhalten.", "Löschen", () => {
  const md = monthData(cur.y, cur.m, true); md.days = {}; md.carry = {}; touch(); fillSums(); render(); toast("Monat geleert.");
});

// ---------- Einstellungen
const GROUPS = [
  ["Allgemein", [["name", "Name (steht oben auf dem PDF)", "", "text"], ["amtsbez", "Amtsbezeichnung", "steht auf allen PDFs", "text"], ["set_gebjahr", "Geburtsjahr", "auf den PDFs; ab 50 und 60 je 1 Tag Zusatzurlaub mehr (§ 12 Abs. 5)"], ["arbeitszeit", "Arbeitszeit (%)", "0 bis 100, Vollzeit = 100 · steht auf allen PDFs"], ["orgeinheit", "Organisationseinheit", "steht auf allen PDFs", "text"], ["set_regel", "Regelzeit pro Tag (Std.)", "z. B. 8,2"], ["set_bl", "Bundesland (Feiertage)", "", Object.keys(LAENDER)], ["set_hsfrei", "24./31.12. dienstfrei", "", ["Ja", "Nein"]]]],
  ["DuZ – Dienst zu ungünstigen Zeiten", [["set_sf", "Sonn- und Feiertag (€/Std.)", "ganztägig 0–24 Uhr"], ["set_sa", "Samstag (€/Std.)", "ab „Samstag ab“ bis 20 Uhr"], ["set_saab", "Samstag ab (Uhr)", "volle Stunde, z. B. 13"], ["set_nacht", "Nacht Mo–Sa (€/Std.)", "20–6 Uhr, nicht an Sonn-/Feiertagen"], ["set_sonderab", "24./31.12., Oster-/Pfingstsa. ab (Uhr)", "ab da Sonn-/Feiertagssatz"], ["set_duzmin", "DuZ erst ab mehr als (Std./Monat)", "darunter kein DuZ"]]],
  ["Tagegeld", [["set_tgsatz", "Tagegeld (€/Tag)", "nur Art Dienst oder AD"], ["set_tgmin", "Tagegeld ab mehr als (Std.)", "Dienstzeit minus Rüstzeit"], ["set_ruest", "Rüstzeit (Std.)", "nur fürs Tagegeld abgezogen"], ["set_tgohne", "Tagegeld auch ohne Uhrzeiten", "Ja = Soll minus Rüstzeit zählt", ["Ja", "Nein"]]]],
  ["Stunden", [["set_weregel", "WE/Feiertag: bis Regelzeit normal", "Nein = alles Überstunden (wie Excel)", ["Ja", "Nein"]], ["set_abzugda", "Abzug bei DA (Std.)", "leer = Regelzeit"], ["set_abzugf", "Abzug bei F (Std.)", "leer = Regelzeit"], ["set_warn", "Überstunden-Warnung ab (Std.)", "darüber orange"], ["set_manni", "Netto/Ist von Hand eintragen", "Ja = Felder beim Tag (wie Excel Spalte V/W)", ["Ja", "Nein"]], ["set_nfest", "Netto/Ist fest für normale Diensttage (Std.)", "z. B. 8,2 · leer = immer aus den Zeiten"], ["set_mobil", "Mobiles Arbeiten: Stunden pro Tag inkl. Pause", "gilt, wenn keine Uhrzeiten eingetragen sind"], ["set_mobilpause", "Mobiles Arbeiten: Pause (Min.)", "wird abgezogen, wenn beim Tag keine Pause gewählt ist"], ["set_nfestbis", "… gilt für Dienste bis (Std.)", "z. B. 8,25 → wird 8,2 · länger oder kürzer = aus den Zeiten"]]],
  ["Zulage für Dienst zu wechselnden Zeiten", [["set_dwzan", "Zulage berechnen", "", ["Ja", "Nein"]], ["set_dwzsatz", "Grundbetrag je Nachtstd. 20–6 (€)", ""], ["set_dwzmax", "Grundbetrag höchstens/Monat (€)", "Rest wird Übertrag"], ["set_dwzerh", "Erhöhung je Std. 0–6 Uhr (€)", ""], ["set_dwzzus", "Zusatz Wochenende/Feiertag (€)", "ab 3 Diensten Sa/So/Feiertag"], ["set_paare", "Mindestanzahl Dienstpaare", "Beginne 7–17 Std. auseinander"], ["set_wzmin", "Abstand Dienstbeginne mind. (Std.)", ""], ["set_wzmax", "Abstand Dienstbeginne höchstens (Std.)", ""], ["set_dwznacht", "Mindest-Nachtstd. pro Monat", ""], ["set_dwzueb", "Übertrag Nachtstd. höchstens", ""]]],
  ["Pausen und Zusatzurlaub", [["set_pauseanr", "Pausen anrechnen (Wechseldienst)", "wenn Dienstpaare erfüllt …", ["Ja", "Nein"]], ["set_pausenacht", "… und Nachtstd. mindestens", ""], ["set_zunacht", "Zusatzurlaub: Nachtstd. je ½ Tag", ""], ["set_zumax", "Zusatzurlaub: Übertrag höchstens", ""]]],
  ["Urlaub, Zusatzurlaub Abs. 2 und Termine", [["set_urlaub", "Urlaubsanspruch pro Jahr (Tage)", "§ 5 Abs. 1 EUrlV"], ["set_zunacht2", "Abs. 2: Nachtstd. je Urlaubstag", "ohne Wechseldienst"], ["set_zumax2", "Abs. 2: Übertrag ins Folgejahr höchstens", ""], ["set_zumaxtage", "Zusatzurlaub höchstens pro Jahr (Tage)", ""], ["set_zuextra", "Weitere Zusatzurlaubstage von Hand", "zusätzlich zu Abs. 5"], ["set_tsport", "Sport – Soll pro Jahr", ""], ["set_tschiess", "Schießen – Soll pro Jahr", ""], ["set_ttest", "Schießtest – Soll pro Jahr", ""], ["set_tetr", "Einsatztraining – Soll pro Jahr", ""]]]];
function fillSettings() {
  let h = "";
  GROUPS.forEach(([g, items]) => {
    h += `<div class="sec"><h3>${esc(g)}</h3>`;
    items.forEach(([n, l, info, opts]) => {
      const v = setting(n);
      const ctl = Array.isArray(opts) ? `<select data-s="${n}">${opts.map(o => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : `<input data-s="${n}" ${opts === "text" ? (n === "name" ? 'autocomplete="name"' : 'autocomplete="off"') : 'inputmode="decimal"'} value="${esc(v)}" placeholder="${esc(DEFAULTS[n] || "")}">`;
      h += `<div class="set"${opts === "text" || n === "set_bl" ? ' style="grid-template-columns:1fr"' : ""}><div class="lt">${esc(l)}${info ? `<small>${esc(info)}</small>` : ""}</div>${ctl}</div>`;
    });
    h += `</div>`;
  });
  h += `<div class="sec"><h3>Sicherung</h3><p class="note" style="margin:0 0 10px">Alle Monate und Einstellungen als Datei sichern oder auf ein neues Handy übertragen.</p>
    <div class="grid2"><button class="btn" id="bkSave">Sicherung speichern</button><button class="btn" id="bkLoad">Sicherung laden</button></div>
    <button class="btn ghost" id="setReset" style="width:100%;margin-top:6px">Alle Sätze auf Standard zurücksetzen</button>
    <p class="note" id="syncSet">${esc(syncNote)}</p><p class="note">App-Stand: ${APP_STAND}</p></div>`;
  $("setBody").innerHTML = h;
  $("bkSave").onclick = saveBackup; $("bkLoad").onclick = () => $("restoreIn").click();
  $("setReset").onclick = () => confirmDlg("Alle Sätze und Regeln auf Standard zurücksetzen? Name und eingetragene Tage bleiben.", "Zurücksetzen", () => {
    state.settings = {name: state.settings.name || "", _zeiten: state.settings._zeiten}; state.settingsT = Date.now(); persist("settings"); fillSettings(); render(); toast("Standardwerte gesetzt.");
  });
}
$("setBody").addEventListener("change", e => {
  const i = e.target.closest("[data-s]"); if (!i) return;
  state.settings[i.dataset.s] = i.value.trim(); state.settingsT = Date.now(); persist("settings"); render();
});
$("setBtn").onclick = () => { fillSettings(); openSheet("setS"); };

// ---------- Jahr (wie Blatt „Jahresübersicht“)
let jY = cur.y;
const VJ = [["ue", "Überstunden aus dem Vorjahr (Std.)", "Minus mit − eingeben"], ["nvor", "Nachtstd.-Übertrag (Zulage)", "Spalte „Übertrag Nachtstd.“ im Dezember"],
  ["zu1", "Zusatzurlaub-Nachtstd. Übertrag Abs. 1", "„ZU Übertrag Abs. 1“ im Dezember"], ["zu2", "Zusatzurlaub-Nachtstd. Übertrag Abs. 2", "„Übertrag Abs. 2 ins Folgejahr“"],
  ["rest", "Resturlaub aus dem Vorjahr (Tage)", "Erholungsurlaub, ohne Zusatzurlaub"], ["zuvj", "Zusatzurlaub aus dem Vorjahr (Tage)", "im Vorjahr erarbeitet, jetzt nehmbar"]];
function fillYear() {
  const y = jY, Y = calcYear(y), yi = Y.yi, inp = state.years[y] || {};
  $("jTitle").innerHTML = "Jahresübersicht " + y;
  const tiles = [["Überstunden gesamt", deS(Y.ueber), 1, Y.ueber > num(setting("set_warn"))], ["davon dieses Jahr", deS(Y.saldo)], ["Nachtstunden", de(Y.nacht)],
    ["DuZ gesamt (€)", de(Y.duz)], ["Resturlaub (Tage)", nf(Y.rest) + (Y.restZu ? " (Z " + nf(Y.restZu) + ")" : ""), 1], ["Termine offen", String(Y.tmOffen)], ["Tagegeld gesamt (€)", de(Y.tg)],
    ["Zulage wechs. Zeiten (€)", de(Y.dwz)], ["Wechseldienst erfüllt", Y.erfuellt + " von 12"], ["Zulagen gesamt (€)", de(Y.gesamt), 1]];
  let h = `<div class="sums">${tiles.map(([l, v, hl, w]) => `<div class="${hl ? "hl" : ""}${w ? " warn" : ""}"><span class="lbl">${l}</span><b>${esc(v)}</b></div>`).join("")}</div>`;
  h += `<div class="sec" style="margin-top:12px"><h3>Überträge aus dem Vorjahr (Stand 31.12.${y - 1})</h3>
    <p class="note" style="margin:0 0 6px">${yi.src ? "Leer lassen = automatisch aus Dezember " + (y - 1) + " in der App." : "Steht " + (y - 1) + " nicht in der App, hier die Werte aus deiner Excel oder Abrechnung eintragen."}</p>` +
    VJ.map(([k, l, i]) => `<div class="set"><div class="lt">${l}<small>${esc(i)}${yi.src && !isSet(inp[k]) ? " · automatisch" : ""}</small></div><input inputmode="decimal" data-y="${k}" value="${esc(inp[k] || "")}" placeholder="${nf(yi.auto[k])}"></div>`).join("") +
    `<p class="note">Ins nächste Jahr dürfen höchstens 40 Überstunden übertragen werden (§ 7 Abs. 4 AZV) – bitte selbst prüfen.</p></div>`;
  h += `<div class="sec"><h3>Urlaub ${y}</h3>` + urlaubLines(Y, y).map(([l, v, b]) => `<div class="zrow"><span>${b ? "<b>" + esc(l) + "</b>" : esc(l)}</span><b>${esc(v)}</b></div>`).join("") +
    `<p class="note">Urlaub wird zuerst vom Zusatzurlaub abgezogen, dann vom Erholungsurlaub. Stand mitten im Jahr eintragen: Monat öffnen → Karte „Überträge“ → „ändern ›“.</p>
    <div class="mrow hd" style="margin-top:6px"><span>Monat</span><span>Zusatz</span><span>Erholung</span><span>− Urlaub</span><span>Ende Z / E</span></div>` +
    Y.konto.map((k, i) => `<button class="mrow" data-jm="${i + 1}"><span>${MONATE_ANZ[i]}${k.man ? " ✎" : ""}</span><span>${nf(k.zuStart + k.plus)}</span><span>${nf(k.erStart)}</span><span>${k.genommen ? nf(k.genommen) : "–"}</span><span>${nf(k.zuEnde)} / ${nf(k.erEnde)}</span></button>`).join("") + `</div>`;
  h += `<div class="sec"><h3>Zusatzurlaub § 12 EUrlV</h3>
    <div class="zrow"><span>½ Tage aus Abs. 1 (Wechseldienst)</span><b>${nf(Y.zu.halb)}</b></div>
    <div class="zrow"><span>Tage aus Abs. 1</span><b>${nf(Y.zu.t25)}</b></div>
    <div class="zrow"><span>Nachtstd. für Abs. 2 (inkl. Vorjahr)</span><b>${de(Y.zu.t26)}</b></div>
    <div class="zrow"><span>Tage aus Abs. 2 (inkl. Abs. 4)</span><b>${nf(Y.zu.t27)}</b></div>
    <div class="zrow"><span><b>Zusatzurlaub gesamt (Tage)</b></span><b>${nf(Y.zu.t28)}</b></div>
    <div class="zrow"><span>Übertrag Abs. 1 ins Folgejahr (Std.)</span><b>${de(Y.zu.af)}</b></div>
    <div class="zrow"><span>Übertrag Abs. 2 ins Folgejahr (Std.)</span><b>${de(Y.zu.t29)}</b></div>
    <p class="note">Schätzung zur Kontrolle. Verbindlich ist die Personalstelle.</p></div>`;
  h += `<div class="sec"><h3>Wodurch die Zusatzurlaubstage ${y} entstehen</h3>${zuHerkunftHtml(y)}<button class="btn pri" data-zupdf="${y}" style="width:100%;margin-top:10px">Zusatzurlaub-Nachweis ${y} als PDF</button></div>`;
  h += `<div class="sec"><h3>Termine ${y}</h3>${Y.tm.map(t => `<div style="padding:6px 0"><div class="zrow" style="border:0;padding:0"><span>${t.n === "Einsatztraining" ? "Einsatztraining (ETR)" : t.n}</span><b>${t.done} von ${nf(t.soll)}${t.offen ? " · noch " + t.offen + " offen" : " ✔"}</b></div><div class="prog"><i style="width:${t.soll ? Math.min(100, t.done / t.soll * 100) : 100}%"></i></div><div class="note" style="margin-top:4px">${t.daten.length ? "am " + esc(t.daten.join(", ")) : "noch kein Datum"}</div></div>`).join("")}
    <p class="note">Gezählt wird das Feld „Termin“ an den Tagen.</p></div>`;
  h += `<div class="sec"><h3>Monate (antippen zum Öffnen)</h3><div class="mrow hd"><span>Monat</span><span>Saldo</span><span>Überst.</span><span>Ü Nacht</span><span>Zulagen €</span></div>` +
    Y.ms.map((x, i) => `<button class="mrow${y === cur.y && i + 1 === cur.m ? " cur" : ""}" data-jm="${i + 1}"><span>${MONATE_ANZ[i]}</span><span>${deS(x.S.saldo)}</span><span>${deS(x.S.ueber)}</span><span>${de(x.S.nUeb)}</span><span>${de(x.S.gesamt)}</span></button>`).join("") + `</div>
    <button class="btn pri" id="yPdf" style="width:100%">Jahresübersicht als PDF</button>`;
  $("jBody").innerHTML = h;
  $("yPdf").onclick = () => { try { const {blob, name} = makeYearPdf(y); deliver(blob, name, "Jahresübersicht " + y); } catch (e) { console.error(e); toast("PDF konnte nicht erstellt werden."); } };
}
$("yearBtn").onclick = () => { jY = cur.y; fillYear(); openSheet("yearS"); $("jBody").scrollTop = 0; };
$("jPrev").onclick = () => { jY--; fillYear(); }; $("jNext").onclick = () => { jY++; fillYear(); };
$("jBody").addEventListener("click", e => { const b = e.target.closest("[data-jm]"); if (b) { cur = {y: jY, m: +b.dataset.jm}; closeSheet("yearS"); render(); window.scrollTo(0, 0); } });
$("jBody").addEventListener("change", e => {
  const i = e.target.closest("[data-y]"); if (!i) return;
  const o = state.years[jY] = state.years[jY] || {}; o[i.dataset.y] = i.value.trim(); o.t = Date.now(); persist("y-" + jY); fillYear(); render();
});
function saveBackup() {
  const json = JSON.stringify({app: "arbeitszeit", version: 1, saved: new Date().toISOString(), settings: state.settings, months: state.months, years: state.years}, null, 1);
  const n = new Date();
  deliver(new Blob([json], {type: "application/json"}), "Arbeitszeit-Sicherung " + n.getFullYear() + "-" + pad2(n.getMonth() + 1) + "-" + pad2(n.getDate()) + ".json", "Arbeitszeit-Sicherung");
}
$("restoreIn").addEventListener("change", async () => {
  const f = $("restoreIn").files[0]; if (!f) return;
  try {
    const o = JSON.parse(await f.text());
    if (o.app !== "arbeitszeit" || !o.months) throw 0;
    confirmDlg("Sicherung laden? Monate aus der Datei ersetzen die gleichen Monate in der App.", "Laden", () => {
      const t = Date.now();
      state.settings = o.settings || {}; state.settingsT = t; persist("settings");
      Object.keys(o.months).forEach(k => { state.months[k] = o.months[k]; state.months[k].t = t; persist("m-" + k); });
      Object.keys(o.years || {}).forEach(k => { state.years[k] = o.years[k]; state.years[k].t = t; persist("y-" + k); });
      render(); fillSettings(); toast("Sicherung geladen.");
    });
  } catch (e) { toast("Diese Datei ist keine Arbeitszeit-Sicherung."); }
  $("restoreIn").value = "";
});

// ---------- Datei weitergeben (Teilen-Menü → Mail, sonst Download)
let downloads = null;
async function deliver(blob, filename, title) {
  // In Claude (App oder Browser): Datei über Claude weitergeben – in der Claude-iPhone-App öffnet sich das Teilen-Menü (Mail).
  if (!downloads && window.claude && window.claude.use) { try { downloads = await window.claude.use("downloads"); } catch (e) {} }
  if (downloads) {
    try { await downloads.save({filename, data: blob}); toast("PDF bereit – im Teilen-Menü „Mail“ wählen."); return; }
    catch (e) {
      if (e && e.code === "declined") return;
      if (e && e.code === "rate_limited") { toast("Bitte kurz warten und noch einmal tippen."); return; }
      if (e && e.code === "host_unavailable") { toast("Hier kann keine Datei gespeichert werden. Bitte im Browser öffnen."); return; }
    }
  }
  // Eigene Web-App (ohne Claude): iPhone-Teilen-Menü direkt
  const file = (() => { try { return new File([blob], filename, {type: blob.type}); } catch (e) { return null; } })();
  if (file && navigator.canShare && navigator.share) {
    try { if (navigator.canShare({files: [file]})) { await navigator.share({files: [file], title}); return; } }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  try {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { toast("Speichern ist hier leider nicht möglich."); }
}
$("pdfBtn").onclick = () => {
  try {
    const {blob, name} = makePdf(cur.y, cur.m);
    deliver(blob, name, "Arbeitszeit " + MONATE_ANZ[cur.m - 1] + " " + cur.y);
  } catch (e) { console.error(e); toast("PDF konnte nicht erstellt werden."); }
};

// ---------- PDF (Aufbau wie das ausfüllbare Monatsformular)
// Monats-PDF: eine A4-Seite hoch – oben die Summen übersichtlich gegliedert, darunter alle Tage
function makePdf(y, m) {
  const {S, out, sty, carry} = calcMonth(y, m);
  const md = monthData(y, m), yr = calcYear(y, 0, m);
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: "portrait", unit: "pt", format: "a4"});
  const W = 595.28, H = 841.89, M = 30, IW = W - 2 * M;
  const NAVY = [31, 56, 100], MID = [47, 85, 151], INK = [21, 34, 56], GREY = [100, 110, 125], LINE = [210, 216, 226], PALE = [238, 242, 248], WHITE = [255, 255, 255];
  const ORANGE = [232, 131, 58], GREEN = [30, 122, 60], RED = [179, 38, 30];
  const ROW = {sa: [220, 234, 247], so: [227, 240, 216], ft: [251, 226, 210]};
  const box = (x, y, w, h, c, r) => { doc.setFillColor(...c); r ? doc.roundedRect(x, y, w, h, r, r, "F") : doc.rect(x, y, w, h, "F"); };
  const t = (s, x, y, o = {}) => {
    s = String(s == null ? "" : s); if (!s) return;
    doc.setFont("helvetica", o.b ? "bold" : "normal"); let fs = o.s || 9; doc.setFontSize(fs);
    if (o.w) { while (fs > 5 && doc.getTextWidth(s) > o.w) { fs -= 0.25; doc.setFontSize(fs); } while (s.length > 1 && doc.getTextWidth(s) > o.w) s = s.slice(0, -1); }
    doc.setTextColor(...(o.c || INK)); doc.text(s, x, y, {align: o.a || "left"});
  };
  const A = x => String(x).replace(/\u2212/g, "-");
  const sg = x => A(deS(x)), nn = x => de(x), eu = x => de(x) + " €";
  const name = setting("name"), vm = m === 1 ? "Vorjahr" : MONATE_ANZ[m - 2], fm = MONATE_ANZ[m % 12];
  doc.setProperties({title: "Arbeitszeit " + MONATE_ANZ[m - 1] + " " + y + (name ? " – " + name : ""), author: name || ""});

  // Kopf
  box(0, 0, W, 78, NAVY);
  t("ARBEITSZEITNACHWEIS", M, 26, {s: 8.5, b: true, c: [175, 195, 230]});
  t(MONATE_ANZ[m - 1] + " " + y, M, 54, {s: 24, b: true, c: WHITE});
  if (persLine()) t(persLine(), M, 70, {s: 7.5, c: [205, 218, 240], w: 300});
  if (name) t(name, W - M, 34, {s: 13, b: true, c: WHITE, a: "right", w: 250});
  t("Regelzeit " + A(setting("set_regel")) + " Std./Tag  ·  " + setting("set_bl"), W - M, name ? 52 : 40, {s: 8.5, c: [205, 218, 240], a: "right"});
  t(S.tage + " Tage  ·  " + Object.keys(md.days).filter(k => hasData({days: {x: md.days[k]}})).length + " Tage mit Eintrag", W - M, name ? 65 : 53, {s: 8, c: [175, 195, 230], a: "right"});

  // Große Kennzahlen
  let y0 = 96;
  const tiles = [["Überstunden gesamt", sg(S.ueber) + " Std.", S.ueber > S.set.warn ? ORANGE : NAVY, WHITE],
    ["Mehr-/Minderstunden Monat", sg(S.saldo) + " Std.", PALE, S.saldo < -0.004 ? RED : S.saldo > 0.004 ? GREEN : INK],
    ["Nachtstunden 20–6 Uhr", nn(S.nacht) + " Std.", PALE, INK],
    ["Zulagen + Tagegeld", eu(S.gesamt), PALE, INK]];
  const tw = (IW - 3 * 8) / 4;
  tiles.forEach(([l, v, bg, fg], i) => {
    const x = M + i * (tw + 8); box(x, y0, tw, 52, bg, 6);
    const dark = bg !== PALE;
    t(l, x + 10, y0 + 16, {s: 7.5, b: true, c: dark ? [215, 225, 245] : GREY, w: tw - 20});
    t(v, x + 10, y0 + 40, {s: 17, b: true, c: dark ? WHITE : fg, w: tw - 20});
  });

  // Gegliederte Blöcke (je Block: Titel + Zeilen „Bezeichnung … Wert“)
  const block = (x, y, w, title, rows) => {
    t(title, x, y, {s: 9, b: true, c: MID});
    doc.setDrawColor(...MID); doc.setLineWidth(0.8); doc.line(x, y + 4, x + w, y + 4);
    rows.forEach(([l, v, bold], i) => {
      const yy = y + 17 + i * 13.5;
      if (bold) { box(x, yy - 9.5, w, 13, PALE); }
      t(l, x + 2, yy, {s: 8, b: !!bold, w: w - 70});
      t(A(v), x + w - 2, yy, {s: 8.5, b: true, a: "right", w: 68});
    });
    return y + 17 + rows.length * 13.5;
  };
  const bw = (IW - 2 * 16) / 3, bx = i => M + i * (bw + 16);
  y0 = 172;
  const tgTxt = S.tgTage ? S.tgTage + " × " + de(S.set.tgSatz) + " €" : "keine Tage";
  const e1 = block(bx(0), y0, bw, "Arbeitszeit (Std.)", [["Soll", nn(S.soll)], ["Ist", nn(S.ist)], ["Mehr-/Minderstunden", sg(S.saldo)],
    ["Übertrag aus " + vm, sg(carry.ue)], ["Überstunden gesamt", sg(S.ueber), 1], ["Pausen angerechnet", nn(S.pauseAnr)]]);
  const e2 = block(bx(1), y0, bw, "Geld (€)", [["DuZ (" + nn(S.duzStd) + " Std.)", nn(S.duz)], ["Zulage wechselnde Zeiten", nn(S.dwz)],
    ["Tagegeld (" + tgTxt + ")", nn(S.tg)], ["Gesamtbetrag Monat", eu(S.gesamt), 1]]);
  const e3 = block(bx(2), y0, bw, "Nacht und Wechseldienst", [["Nachtstunden 20–6", nn(S.nacht)], ["davon 0–6 Uhr", nn(S.n06)],
    ["Dienstpaare (7–17 Std.)", S.paare + " von " + S.set.paare], ["Dienste Sa/So/Feiertag", String(S.we)],
    ["Wechseldienst erfüllt", S.ok ? "ja" : "nein", 1], ["Zusatzurlaub (½ Tag)", S.zuHalb ? "½ Tag" : "kein"]]);
  y0 = Math.max(e1, e2, e3) + 14;
  const tm = S.termin;
  const K = yr.konto[m - 1];
  const f1b = block(bx(0), y0, bw, "Urlaub und Abwesenheit (Tage)", [["Krank · DA / F", S.krank + " · " + S.da + " / " + S.f],
    ["Zusatzurlaub " + nf(K.zuStart + K.plus) + " - " + nf(K.ausZu) + " genommen" + (K.manZu ? " (eingetr.)" : ""), nf(K.zuEnde)],
    ["Erholungsurlaub " + nf(K.erStart) + " - " + nf(K.ausEr) + " genommen" + (K.manEr ? " (eingetr.)" : ""), nf(K.erEnde)],
    ["= Resturlaub Monatsende", nf(K.ende), 1]]);
  const f2b = block(bx(1), y0, bw, "Überträge (" + vm + " > " + fm + ")", [["Überstunden", sg(carry.ue) + "  >  " + sg(S.ueber)],
    ["Nachtstd. (Zulage)", nn(carry.nvor) + "  >  " + nn(S.nUeb)], ["Zusatzurlaub (Std.)", nn(carry.zuvor) + "  >  " + nn(S.zuUeb)]]);
  const f3b = block(bx(2), y0, bw, "Termine", [["Sport", tm["Sport"] + " (Jahr " + yr.tm[0].done + "/" + nf(yr.tm[0].soll) + ")"],
    ["Schießen", tm["Schießen"] + " (Jahr " + yr.tm[1].done + "/" + nf(yr.tm[1].soll) + ")"], ["Schießtest", tm["Schießtest"] + " (Jahr " + yr.tm[2].done + "/" + nf(yr.tm[2].soll) + ")"],
    ["Einsatztraining", tm["Einsatztraining"] + " (Jahr " + yr.tm[3].done + "/" + nf(yr.tm[3].soll) + ")"]]);
  y0 = Math.max(f1b, f2b, f3b) + 16;

  // Tagesaufstellung
  t("Tagesaufstellung", M, y0, {s: 9, b: true, c: MID});
  t("Sa blau · So grün · Feiertag orange", W - M, y0, {s: 7, c: GREY, a: "right"});
  y0 += 6;
  const cols = [["Datum", 50, "l"], ["Art", 58, "l"], ["Dienst 1", 56, "c"], ["Dienst 2", 56, "c"], ["Pause", 28, "r"], ["Netto", 32, "r"], ["Soll", 28, "r"],
    ["Saldo", 34, "r"], ["Nacht", 30, "r"], ["DuZ €", 34, "r"], ["Tagegeld", 38, "r"], ["Termin / Feiertag / Bemerkung", 0, "l"]];
  cols[cols.length - 1][1] = IW - cols.reduce((a, c) => a + c[1], 0);
  const rh = Math.min(13.2, (H - 64 - y0 - 16 - 2 * 14) / (S.tage + 1));
  box(M, y0, IW, 15, NAVY);
  let x = M; cols.forEach(([l, w, al]) => { t(l, al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, y0 + 10.5, {s: 7, b: true, c: WHITE, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5}); x += w; });
  y0 += 15;
  const WT2 = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  for (let d = 1; d <= S.tage; d++) {
    const p = "r" + d + "_", e = md.days[d] || {}, st = sty[d], yy = y0 + (d - 1) * rh;
    if (ROW[st]) box(M, yy, IW, rh, ROW[st]); else if (d % 2 === 0) box(M, yy, IW, rh, [250, 251, 253]);
    const hasT = (e.b1 && e.e1) || (e.b2 && e.e2), dt = new Date(y, m - 1, d);
    const art = e.art ? artName(e.art) : hasT ? "Dienst" : "";
    const noteTxt = [e.termin === "Einsatztraining" ? "ETR" : e.termin, out[p + "feiertag"], dayMan(e) ? "Netto/Ist von Hand" : "", e.plus && num(e.plus) ? "Korrektur " + (num(e.plus) > 0 ? "+" : "") + String(e.plus).replace(".", ",") + " Std." : "", e.bem].filter(Boolean).join(" · ");
    const sal = out[p + "saldo"] || "";
    const vals = [WT2[dt.getDay()] + " " + pad2(d) + "." + pad2(m) + ".", art, e.b1 && e.e1 ? e.b1 + "–" + e.e1 : "", e.b2 && e.e2 ? e.b2 + "–" + e.e2 : "",
      e.pause && e.pause !== "0" ? e.pause : "", out[p + "netto"] || "", out[p + "soll"] || "", sal, out[p + "nacht"] || "", out[p + "duz"] || "", out[p + "tg"] || "", noteTxt];
    x = M;
    cols.forEach(([l, w, al], i) => {
      const v = vals[i];
      const c = i === 7 && sal ? (sal[0] === "-" ? RED : GREEN) : i === 0 && st !== "wt" ? INK : INK;
      t(v, al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, yy + rh - 3.6, {s: 7.5, b: i === 0 && st !== "wt" || i === 2 || i === 3, c, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5});
      x += w;
    });
    doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, yy + rh, M + IW, yy + rh);
  }
  // Summenzeile
  const ys = y0 + S.tage * rh;
  box(M, ys, IW, 15, PALE);
  const sumV = ["Summe", "", "", "", "", "", nn(S.soll), sg(S.saldo), nn(S.nacht), nn(S.duz), nn(S.tg), ""];
  let nsum = 0; for (let d = 1; d <= S.tage; d++) { const v = out["r" + d + "_netto"]; if (v) nsum += num(v); }
  sumV[5] = nn(nsum);
  x = M; cols.forEach(([l, w, al], i) => { t(sumV[i], al === "r" ? x + w - 3 : x + 3, ys + 10.5, {s: 7.5, b: true, a: al === "r" ? "right" : "left", w: w - 5}); x += w; });
  doc.setDrawColor(...NAVY); doc.setLineWidth(0.8); doc.line(M, ys, M + IW, ys);
  t("Netto = Dienstzeit minus Pause. Ist enthält zusätzlich Urlaub/Krank (Soll gutgeschrieben), DA/F (Regelzeit abgezogen) und +/- Korrekturen. DuZ erst ab mehr als " + A(setting("set_duzmin")) + " Std. im Monat.",
    M, ys + 26, {s: 6.5, c: GREY, w: IW});

  // Unterschrift + Fußzeile
  const yf = H - 40;
  doc.setDrawColor(...GREY); doc.setLineWidth(0.5);
  doc.line(M, yf - 12, M + 170, yf - 12); doc.line(W - M - 170, yf - 12, W - M, yf - 12);
  t("Datum, Unterschrift", M, yf - 3, {s: 7, c: GREY}); t("Gesehen / Vorgesetzte(r)", W - M - 170, yf - 3, {s: 7, c: GREY});
  const n = new Date();
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App · Angaben ohne Gewähr", W / 2, H - 16, {s: 6.5, c: GREY, a: "center"});
  const fn = "Arbeitszeit " + y + "-" + pad2(m) + " " + MONATE_ANZ[m - 1] + (name ? " " + name.replace(/[\\/:*?"<>|]/g, "") : "") + ".pdf";
  return {blob: doc.output("blob"), name: fn, doc};
}

// Urlaubsrechnung als Zeilen (für Jahr-Blatt und Jahres-PDF)
function urlaubLines(Y, y) {
  const k0 = Y.letzterEintrag ? Y.letzterEintrag - 1 : 0, ab = Y.konto.slice(k0), K0 = Y.konto[k0], sm = f => ab.reduce((a, k) => a + f(k), 0);
  const ab0 = Y.letzterEintrag ? " ab " + MONATE_ANZ[k0] : "";
  const L = [];
  L.push(Y.letzterEintrag && K0.manZu ? ["Zusatzurlaub eingetragen am 1. " + MONATE_ANZ[k0], nf(K0.zuStart)] : ["Zusatzurlaub aus " + (y - 1), nf(Y.letzterEintrag ? K0.zuStart : Y.yi.zuvj)]);
  const gut = sm(k => k.plus); if (gut) L.push(["+ Zusatzurlaub von Hand" + ab0, nf(gut)]);
  L.push(["− davon genommen" + ab0, nf(sm(k => k.ausZu))], ["= Zusatzurlaub übrig", nf(Y.restZu), 1]);
  if (Y.letzterEintrag && K0.manEr) L.push(["Erholungsurlaub eingetragen am 1. " + MONATE_ANZ[k0], nf(K0.erStart)]);
  else if (Y.letzterEintrag) L.push(["Erholungsurlaub am 1. " + MONATE_ANZ[k0], nf(K0.erStart)]);
  else L.push(["Urlaubsanspruch", nf(Y.anspruch)], ["+ Resturlaub aus " + (y - 1), nf(Y.yi.rest)]);
  L.push(["− davon genommen" + ab0, nf(sm(k => k.ausEr))], ["= Erholungsurlaub übrig", nf(Y.restEr), 1], ["= Resturlaub gesamt", tg(Y.rest), 1],
    ["Zusatzurlaub erarbeitet " + y + " (nehmbar " + (y + 1) + ")", nf(Y.zu.t28)]);
  return L;
}

// ---------- Jahres-PDF (wie Blatt „Jahresübersicht“ / „Ausdruck A4“)
function makeYearPdf(y) {
  const Y = calcYear(y);
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: "landscape", unit: "pt", format: "a4"});
  const W = 841.89, H = 595.28, M = 18, DARK = [31, 56, 100], MID = [47, 85, 151], GREY = [89, 89, 89], LIGHT = [221, 235, 247];
  const Yp = yy => H - yy;
  const rect = (x, yy, w, h, c) => { doc.setFillColor(...c); doc.rect(x, Yp(yy + h), w, h, "F"); };
  const txt = (s, x, yy, size, bold, col, align, maxW) => {
    s = String(s == null ? "" : s); if (!s) return;
    doc.setFont("helvetica", bold ? "bold" : "normal"); let fs = size; doc.setFontSize(fs);
    if (maxW) { while (fs > 4.5 && doc.getTextWidth(s) > maxW) { fs -= 0.25; doc.setFontSize(fs); } while (s.length > 1 && doc.getTextWidth(s) > maxW) s = s.slice(0, -1); }
    doc.setTextColor(...(col || [0, 0, 0])); doc.text(s, x, Yp(yy), {align: align || "left"});
  };
  const A = x => String(x).replace("−", "-");
  doc.setProperties({title: "Jahresübersicht " + y});
  rect(M, H - 42, W - 2 * M, 28, DARK);
  txt("Jahresübersicht " + y, M + 8, H - 33, 14, true, [255, 255, 255]);
  if (setting("name")) txt("Name: " + setting("name"), W - M - 8, H - 26, 10, true, [255, 255, 255], "right", 300);
  if (persLine()) txt(persLine(), W - M - 8, H - 37, 7.5, false, [215, 225, 245], "right", 420);
  const tiles = [["ÜBERSTUNDEN GESAMT", fmtS(Y.ueber)], ["davon dieses Jahr", fmtS(Y.saldo)], ["Nachtstunden", f1(Y.nacht)], ["DuZ gesamt (€)", f1(Y.duz)],
    ["Resturlaub (Tage)", A(nf(Y.rest))], ["Termine offen", String(Y.tmOffen)], ["Tagegeld gesamt (€)", f1(Y.tg)], ["Zulage wechs. Zeiten (€)", f1(Y.dwz)],
    ["Wechseldienst erfüllt", Y.erfuellt + " von 12"], ["ZULAGEN GESAMT (€)", f1(Y.gesamt)]];
  const bw = 78, step = (W - 2 * M - 78) / 9, ty = H - 80;
  tiles.forEach(([l, v], i) => { const x = M + i * step; const w = i === 0 && Y.ueber > num(setting("set_warn"));
    rect(x, ty, bw, 28, w ? [255, 191, 77] : LIGHT); txt(l, x + 3, ty + 20, 6, true, DARK, "left", bw - 6); txt(v, x + bw / 2, ty + 5, 10, true, [0, 0, 0], "center", bw - 6); });
  const cols = [["Monat", 54], ["Soll|Std.", 0], ["Ist|Std.", 0], ["Mehr-/|Minder", 0], ["Überst.|gesamt", 0], ["Nacht|20–6", 0], ["Nacht|0–6", 0], ["DuZ|€", 0],
    ["Urlaub|Tage", 0], ["Krank|Tage", 0], ["DA|Tage", 0], ["F|Tage", 0], ["Sport", 0], ["Schie-|ßen", 0], ["Schieß-|test", 0], ["ETR", 0], ["Tage-|geld €", 0],
    ["Dienst-|paare", 0], ["Voraus.|erfüllt", 0], ["Übertrag|Nachtst.", 0], ["Zulage|wZ €", 0], ["ZU Abs.1|½ Tage", 0], ["ZU Ü|Abs. 1", 0], ["Pausen|angerechn.", 0], ["Zulagen|gesamt €", 0]];
  const cw = (W - 2 * M - 54) / (cols.length - 1); cols.forEach(c => { if (!c[1]) c[1] = cw; });
  const row = S => [f1(S.soll), f1(S.ist), fmtS(S.saldo), fmtS(S.ueber), f1(S.nacht), f1(S.n06), f1(S.duz), S.urlaub, S.krank, S.da, S.f,
    S.termin["Sport"], S.termin["Schießen"], S.termin["Schießtest"], S.termin["Einsatztraining"], f1(S.tg), S.paare, S.ok ? "ja" : "nein", f1(S.nUeb), f1(S.dwz), S.zuHalb, f1(S.zuUeb), f1(S.pauseAnr), f1(S.gesamt)];
  const sumS = k => Y.ms.reduce((a, x) => a + x.S[k], 0), sumT = k => Y.ms.reduce((a, x) => a + x.S.termin[k], 0);
  const tot = [f1(Y.soll), f1(Y.ist), fmtS(Y.saldo), fmtS(Y.ueber), f1(Y.nacht), f1(Y.n06), f1(Y.duz), Y.urlaub, Y.krank, Y.da, Y.f, sumT("Sport"), sumT("Schießen"), sumT("Schießtest"), sumT("Einsatztraining"),
    f1(Y.tg), sumS("paare"), Y.erfuellt + "/12", f1(Y.ms[11].S.nUeb), f1(Y.dwz), Y.zu.halb, f1(Y.zu.af), f1(Y.pause), f1(Y.gesamt)];
  let yh = ty - 30, x = M;
  cols.forEach(([l, w], i) => { rect(x, yh, w, 22, i === 0 ? DARK : MID); const [a, b] = l.split("|"); txt(a, x + w / 2, yh + (b ? 13 : 8), 6, true, [255, 255, 255], "center", w - 2); if (b) txt(b, x + w / 2, yh + 5, 6, true, [255, 255, 255], "center", w - 2); x += w; });
  doc.setDrawColor(191, 191, 191); doc.setLineWidth(0.4);
  const rh = 15;
  [...Y.ms.map((m, i) => [MONATE_ANZ[i], row(m.S)]), ["Jahr gesamt", tot]].forEach(([n, vals], r) => {
    const yy = yh - (r + 1) * rh, last = r === 12; x = M;
    [n, ...vals].forEach((v, i) => { const w = cols[i][1]; rect(x + 0.5, yy + 0.5, w - 1, rh - 1, last ? LIGHT : (r % 2 ? [255, 255, 255] : [246, 246, 246]));
      doc.rect(x + 0.5, Yp(yy + rh - 0.5), w - 1, rh - 1, "S");
      txt(String(v), i === 0 ? x + 3 : x + w - 3, yy + 4.5, 7, last || i === 0, [0, 0, 0], i === 0 ? "left" : "right", w - 5); x += w; });
  });
  // Kästen unten
  const by = yh - 14 * rh - 22, bwid = (W - 2 * M - 30) / 4;
  const box = (i, title, lines) => { const bx = M + i * (bwid + 10); txt(title, bx, by, 8.5, true, DARK);
    lines.forEach(([l, v, b], j) => { txt(l, bx, by - 14 - j * 12, 7, !!b, [0, 0, 0], "left", v ? bwid - 60 : bwid); txt(A(v), bx + bwid, by - 14 - j * 12, 7, true, [0, 0, 0], "right", 58); }); };
  box(0, "Überträge aus dem Vorjahr", [["Überstunden", fmtS(Y.yi.ue)], ["Nachtstd.-Übertrag (Zulage)", f1(Y.yi.nvor)], ["Zusatzurlaub Ü Abs. 1 (Std.)", f1(Y.yi.zu1)], ["Zusatzurlaub Ü Abs. 2 (Std.)", f1(Y.yi.zu2)], ["Resturlaub (Tage)", nf(Y.yi.rest)], ["Zusatzurlaub (Tage)", nf(Y.yi.zuvj)]]);
  box(1, "Urlaub " + y, urlaubLines(Y, y).map(([l, v, b]) => [l.replace("−", "-").replace(/„|“/g, '"'), v, b]));
  const ZH = zuHerkunft(y);
  box(2, "Zusatzurlaub § 12 EUrlV", [["Zusatzurlaub (Abs. 1: " + nf(ZH.halb) + " x 1/2, Abs. 2: " + nf(ZH.T2) + ")", nf(ZH.roh)], ["Korrektur halbe Tage", nf(ZH.korr)], ["Übertrag auf Abs. 2 (Abs. 4)", nf(ZH.a4)],
    ["Höchstgrenze " + nf(ZH.maxT) + " Tage", ZH.kapp ? "-" + nf(ZH.kapp) : "0"], ["Erhöhung nach Abs. 5", nf(ZH.extra)], ["Zusatzurlaub insgesamt", nf(ZH.gesamt), 1],
    ["Übertrag Nachtstd. Folgejahr Abs. 1 / Abs. 2", f1(ZH.ue1) + " / " + f1(ZH.ue2)],
    ["Monate Abs. 1 / Abs. 2: " + ZH.ms.filter(r => r.halb).map(r => r.m).join(",") + " / " + ZH.ms.filter(r => r.neu2).map(r => r.m).join(","), ""]]);
  box(3, "Termine " + y + " mit Datum", Y.tm.flatMap(t => {
    const l = [[t.n + " (Soll " + nf(t.soll) + ")", t.done + (t.offen ? " · " + t.offen + " offen" : " erledigt"), 1]];
    for (let i = 0; i < t.daten.length; i += 6) l.push(["   " + t.daten.slice(i, i + 6).join("  "), ""]);
    if (!t.daten.length) l.push(["   noch kein Datum", ""]);
    return l;
  }));
  const n = new Date();
  txt("Zusatzurlaub: Schätzung zur Kontrolle, verbindlich ist die Personalstelle. Ins nächste Jahr höchstens 40 Überstunden (§ 7 Abs. 4 AZV).", M, 18, 6, false, GREY);
  txt("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App", W - M, 18, 6, false, GREY, "right");
  const fn = "Jahresübersicht " + y + (setting("name") ? " " + setting("name").replace(/[\\/:*?"<>|]/g, "") : "") + ".pdf";
  return {blob: doc.output("blob"), name: fn, doc};
}

// ---------- Zulagen-Blatt: alle Zulagen eines Monats aufgeschlüsselt (wie Excel-Blatt „Zulagen“)
function zulData(y, m) {
  const {S, det, carry} = calcMonth(y, m), set = S.set;
  const WT2 = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], md = monthData(y, m);
  const tage = [];
  for (let t = 1; t <= S.tage; t++) {
    const r = det[t]; if (!r) continue;
    if (!(r.nacht > 0 || r.duz > 0 || r.tg > 0 || r.we)) continue;
    const e = md.days[t] || {}, dt = new Date(y, m - 1, t);
    tage.push({t, datum: WT2[dt.getDay()] + " " + pad2(t) + "." + pad2(m) + ".", art: artName(e.art || "Dienst"),
      zeit: [e.b1 && e.e1 ? e.b1 + "–" + e.e1 : "", e.b2 && e.e2 ? e.b2 + "–" + e.e2 : ""].filter(Boolean).join(" + "),
      nacht: r.nacht, n06: r.n06, sf: r.sf, sa: r.sa, nd: r.nd, duz: r.duz, tg: r.tg, we: r.we});
  }
  const sum = k => tage.reduce((a, x) => a + x[k], 0);
  const duzStd = S.duzStd, duzRoh = sum("duz"), duzAus = duzStd <= set.duzMin;
  const ok = S.ok, basis = set.nVor + (ok ? S.nacht : 0), maxStd = set.dwzSatz > 0 ? set.dwzMax / set.dwzSatz : 0;
  const bezahlt = set.dwzAn ? Math.min(basis, maxStd) : 0;
  const dwz = {an: set.dwzAn, ok, paare: S.paare, paareSoll: set.paare, nacht: S.nacht, nachtMin: set.dwzNacht, vor: set.nVor, basis, maxStd, bezahlt,
    grund: bezahlt * set.dwzSatz, n06: S.n06, erh: set.dwzAn && ok ? S.n06 * set.dwzErh : 0, we: S.we, zus: set.dwzAn && ok && S.we >= 3 ? set.dwzZus : 0,
    summe: S.dwz, ueb: S.nUeb};
  const saetze = [["DuZ Sonn- und Feiertag", de(set.sf) + " €/Std."], ["DuZ Samstag (ab " + nf(set.saAb) + " bis 20 Uhr)", de(set.sa) + " €/Std."],
    ["DuZ Nacht Mo–Sa (20–6 Uhr)", de(set.nacht) + " €/Std."], ["DuZ nur bei mehr als", nf(set.duzMin) + " Std./Monat"],
    ["Tagegeld", de(set.tgSatz) + " €/Tag"], ["Tagegeld ab Außendienst mehr als", nf(set.tgMin) + " Std. (Dienstzeit − " + nf(set.ruest) + " Std. Rüstzeit)"],
    ["Grundbetrag je Nachtstd. 20–6 Uhr", de(set.dwzSatz) + " € (höchstens " + de(set.dwzMax) + " €/Monat)"], ["Erhöhung je Std. 0–6 Uhr", de(set.dwzErh) + " €"],
    ["Zuschlag ab 3 Diensten Sa/So/Feiertag", de(set.dwzZus) + " €/Monat"], ["Voraussetzung Wechseldienst", nf(set.paare) + " Dienstpaare (" + nf(set.wzMin) + "–" + nf(set.wzMax) + " Std.) und " + nf(set.dwzNacht) + " Nachtstd."]];
  return {S, set, tage, saetze, dwz, duz: {sf: sum("sf"), sa: sum("sa"), nd: sum("nd"), std: duzStd, roh: duzRoh, aus: duzAus, betrag: S.duz},
    tg: {tage: S.tgTage, satz: set.tgSatz, betrag: S.tg}, gesamt: S.gesamt, carry, zu: zuData(y, m, S, set)};
}
// Herkunft der Zusatzurlaubstage eines Jahres: je Monat (Abs. 1 / Abs. 2) und Jahressumme (Abs. 4, Höchstgrenze, Abs. 5)
function zuHerkunft(y) {
  const Y = calcYear(y), Z = Y.zu;
  const ms = Y.ms.map((x, i) => {
    const S = x.S, set = S.set, W = Z.zuW[i], vor = set.zuVor;
    return {m: i + 1, w: W.w, paare: S.paare, nacht: S.nacht, vor, verf: W.w ? vor + S.nacht : vor, halb: S.zuHalb, ueb: S.zuUeb,
      neu1: Math.floor(W.H / 2) - Math.floor(W.st.H / 2), t1: Math.floor(W.H / 2), hand: W.hand, st: W.st,
      p2vor: W.st.P, p2ges: W.st.P + W.a2, a2: W.a2, neu2: W.neu2, p2: W.P, zurl: S.zuHalb / 2 + W.neu2, cum: W.H / 2 + W.T2};
  });
  const roh = Z.halb / 2 + Z.T2, korr = Z.t25 - Z.halb / 2, sumVor = Z.t25 + Z.t27, kapp = Math.max(0, sumVor - Z.maxT);
  return {ms, n2: Z.n2, maxT: Z.maxT, extra: Z.extra, halb: Z.halb, t1: Z.t25, T2: Z.T2, roh, korr, af: Z.af, a4: Z.a4, sumVor, kapp, gesamt: Z.t28,
    ue1: Z.up ? 0 : Z.af, ue2: Z.t29, vj1: Y.yi.zu1, vj2: Y.yi.zu2, need1: Y.ms[0].S.set.zuNacht, gebjahr: num(setting("set_gebjahr"))};
}
function zuHerkunftHtml(y) {
  const H = zuHerkunft(y), d2 = v => de(v), d1 = v => (Math.abs(v) < 1e-9 ? 0 : v).toLocaleString("de-DE", {minimumFractionDigits: 1, maximumFractionDigits: 1});
  const td = (v, o = "") => `<td style="padding:4px 5px;text-align:right;border-bottom:1px solid #e3e7ee;${o}">${v}</td>`;
  const tl = (v, o = "") => `<td style="padding:4px 5px;text-align:left;border-bottom:1px solid #e3e7ee;white-space:nowrap;${o}">${v}</td>`;
  const th = (v, o = "") => `<th style="padding:4px 5px;font-weight:700;background:#1f3864;color:#fff;text-align:center;${o}">${v}</th>`;
  const B = "font-weight:700;", Y = "background:#fff7c2;";
  let h = `<p class="note" style="margin-top:0">Aufbau wie die Liste der Dienststelle. Paare erfüllt („ja“): Nachtstunden zählen für Abs. 1 (je ${nf(H.need1)} Std. ½ Tag). „nein“: sie gehen in Abs. 2 (je ${nf(H.n2)} Std. 1 Tag). ✎ = Stand von Hand (Überträge-Karte des Monats). Seitlich wischen.</p>
  <div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><table style="border-collapse:collapse;font-size:12px;min-width:720px;width:100%">
  <tr>${th(y, "text-align:left")}${th("4 Schicht-<br>paare")}${th("Nacht-<br>dienststd.")}${th("§ 12 Abs. 1:<br>Ü Vormonat", "background:#2e5597")}${th("NStd.<br>gesamt", "background:#2e5597")}${th("ZUrl", "background:#2e5597")}${th("Übertrag<br>Abs. 1", "background:#2e5597")}${th("§ 12 Abs. 2:<br>Ü Vormonat")}${th("NStd.<br>gesamt")}${th("ZUrl")}${th("Übertrag<br>Abs. 2")}${th("ZUrl<br>gesamt")}</tr>
  <tr>${tl("Übertrag Vorjahr", B)}${td("")}${td("")}${td(d2(H.vj1), Y)}${td("")}${td("")}${td("max. " + nf(num(setting("set_zumax")) || 70))}${td(d2(H.vj2), Y)}${td("")}${td("")}${td("max. " + nf(num(setting("set_zumax2")) || 100))}${td("")}</tr>`;
  h += H.ms.map(r => (r.hand ? `<tr style="background:#fff7c2">${tl("Stand von Hand", B)}${td("")}${td("")}${td("")}${td("")}${td(d1(r.st.H / 2), B)}${td("")}${td("")}${td("")}${td(d1(r.st.T2), B)}${td("")}${td(d1(r.st.H / 2 + r.st.T2), B)}</tr>` : "") + `<tr>${tl(MONATE_ANZ[r.m - 1] + (r.hand ? " ✎" : ""), B)}${td(r.w ? "ja" : "nein", "text-align:center")}${td(d2(r.nacht))}${td(d2(r.vor))}${td(d2(r.verf))}${td(d1(r.halb / 2), r.halb ? B : "")}${td(d2(r.ueb))}` +
    `${td(d2(r.p2vor))}${td(d2(r.p2ges))}${td(d1(r.neu2), r.neu2 ? B : "")}${td(d2(r.p2))}${td(d1(r.zurl), B)}</tr>`).join("");
  const lc = (l, n, o = "") => `<td colspan="${n}" style="padding:4px 5px;text-align:left;border-bottom:1px solid #e3e7ee;font-weight:700;${o}">${l}</td>`;
  const row = (l, v, o = "") => `<tr>${lc(l, 11, o)}${td(v, B + o)}</tr>`;
  h += `<tr>${lc("Übertrag Nachtstunden auf Folgejahr", 6)}${td(d2(H.ue1), B)}<td colspan="3" style="border-bottom:1px solid #e3e7ee"></td>${td(d2(H.ue2), B)}${td("")}</tr></table></div>`;
  const zr = (l, v, b) => `<div class="zrow"><span>${b ? "<b>" + esc(l) + "</b>" : esc(l)}</span><b>${esc(v)}</b></div>`;
  h += `<div style="margin-top:10px"></div>` + zr("Zusatzurlaub (Summe Spalte „ZUrl gesamt“)", d1(H.roh)) +
    zr("Korrektur halbe Tage (nur ganze Tage)", d1(H.korr)) +
    zr("Übertrag auf Abs. 2 (Abs. 4: Rest Abs. 1 " + d2(H.af) + " Std.)", d1(H.a4)) +
    (H.kapp ? zr("Höchstgrenze " + nf(H.maxT) + " Tage", d1(-H.kapp)) : "") +
    zr("Erhöhung nach § 12 Abs. 5 EUrlV" + (H.gebjahr > 1900 ? " (Geburtsjahr " + H.gebjahr + ")" : ""), d1(H.extra)) +
    zr("Zusatzurlaub insgesamt", d1(H.gesamt) + " Tage", 1) +
    zr("Übertrag Nachtstd. auf Folgejahr Abs. 1 / Abs. 2", d2(H.ue1) + " / " + d2(H.ue2));
  return h;
}
// Zusatzurlaub § 12 EUrlV für einen Monat (wie Excel-Blatt „Zulagen“ ab Zeile 64)
function zuData(y, m, S, set) {
  const w = S.paare >= set.paare, Yb = calcYear(y, 0, m), Yd = calcYear(y), k = Yb.konto[m - 1];
  return {w, paare: S.paare, paareSoll: set.paare, nacht: S.nacht, vor: set.zuVor, basis: w ? set.zuVor + S.nacht : set.zuVor, need: set.zuNacht,
    halb: S.zuHalb, ueb: S.zuUeb, max1: set.zuMax, abs2: w ? 0 : S.nacht, halbBis: Yb.zu.halb, t1Bis: Yb.zu.t25, n2Bis: Yb.zu.t26,
    tageBis: Yb.zu.t28, plus: k ? k.plus : 0, jahr: Yd.zu.t28,
    vj1: Yd.zu.up ? 0 : Yd.ms[11].S.zuUeb, vj2: Yd.zu.t29};
}
let zY = 0, zM = 0;
function fillZul() {
  const Z = zulData(zY, zM), D = Z.dwz, set = Z.set;
  $("zTitle").textContent = "Zulagen " + MONATE_ANZ[zM - 1] + " " + zY;
  const tiles = [["DuZ (€)", de(Z.duz.betrag)], ["Zulage wechs. Zeiten (€)", de(D.summe)], ["Tagegeld (€)", de(Z.tg.betrag)], ["Gesamt (€)", de(Z.gesamt), 1]];
  const zr = (l, v, b) => `<div class="zrow"><span>${b ? "<b>" + esc(l) + "</b>" : esc(l)}</span><b>${esc(v)}</b></div>`;
  let h = `<div class="sums">${tiles.map(([l, v, hl]) => `<div class="${hl ? "hl" : ""}"><span class="lbl">${l}</span><b>${esc(v)}</b></div>`).join("")}</div>`;
  h += `<div class="sec" style="margin-top:12px"><h3>Zulage für Dienst zu wechselnden Zeiten</h3>` +
    zr("Dienstpaare (" + nf(set.wzMin) + "–" + nf(set.wzMax) + " Std.)", D.paare + " von " + nf(D.paareSoll) + (D.paare >= D.paareSoll ? " ✔" : " ✘")) +
    zr("Nachtstunden 20–6 Uhr", de(D.nacht) + " (mind. " + nf(D.nachtMin) + ")" + (D.nacht >= D.nachtMin ? " ✔" : " ✘")) +
    zr("Voraussetzung erfüllt", D.ok ? "ja" : "nein", 1) +
    zr("Nachtstunden dieser Monat", D.ok ? de(D.nacht) : "0,00 (nicht erfüllt)") + zr("+ Übertrag aus " + (zM === 1 ? "Vorjahr" : MONATE_ANZ[zM - 2]), de(D.vor)) +
    zr("= Nachtstunden zum Bezahlen", de(D.basis)) + zr("davon bezahlt (höchstens " + nf(D.maxStd) + " Std.)", de(D.bezahlt)) +
    zr(de(D.bezahlt) + " Std. × " + de(set.dwzSatz) + " € Grundbetrag", de(D.grund) + " €") +
    zr(de(D.n06) + " Std. 0–6 Uhr × " + de(set.dwzErh) + " € Erhöhung", de(D.erh) + " €" + (D.ok ? "" : " (nicht erfüllt)")) +
    zr(D.we + " Dienste Sa/So/Feiertag (ab 3: " + de(set.dwzZus) + " €)", de(D.zus) + " €") +
    zr("= Zulage wechselnde Zeiten", de(D.summe) + " €", 1) + zr("Übertrag Nachtstd. in den " + (zM === 12 ? "Januar" : MONATE_ANZ[zM]), de(D.ueb)) +
    (D.an ? "" : `<p class="note">Zulage ist in ⚙︎ ausgeschaltet.</p>`) + `</div>`;
  h += `<div class="sec"><h3>DuZ – Dienst zu ungünstigen Zeiten</h3>` +
    zr(de(Z.duz.sf) + " Std. Sonn-/Feiertag × " + de(set.sf) + " €", de(Z.duz.sf * set.sf) + " €") +
    zr(de(Z.duz.sa) + " Std. Samstag × " + de(set.sa) + " €", de(Z.duz.sa * set.sa) + " €") +
    zr(de(Z.duz.nd) + " Std. Nacht × " + de(set.nacht) + " €", de(Z.duz.nd * set.nacht) + " €") +
    zr("= DuZ (" + de(Z.duz.std) + " Std.)", de(Z.duz.betrag) + " €", 1) +
    (Z.duz.aus && Z.duz.roh > 0 ? `<p class="note">Nicht mehr als ${nf(set.duzMin)} DuZ-Stunden im Monat, darum 0 €.</p>` : "") + `</div>`;
  h += `<div class="sec"><h3>Tagegeld</h3>` + zr(Z.tg.tage + " Tage × " + de(Z.tg.satz) + " €", de(Z.tg.betrag) + " €", 1) + `</div>`;
  const U = Z.zu;
  h += `<div class="sec"><h3>Zusatzurlaub § 12 EUrlV</h3>` +
    zr("Abs. 1: Dienstpaare (Wechseldienst)", U.paare + " von " + nf(U.paareSoll) + (U.w ? " ✔" : " ✘")) +
    zr("Nachtstunden 20–6 Uhr dieser Monat", de(U.nacht)) + zr("+ Übertrag Abs. 1 aus " + (zM === 1 ? "Vorjahr" : MONATE_ANZ[zM - 2]), de(U.vor)) +
    zr("= Nachtstunden für Abs. 1 (nötig " + nf(U.need) + ")", de(U.basis)) +
    zr("Zusatzurlaub diesen Monat", U.halb ? "½ Tag" : "kein", 1) +
    zr("Übertrag Abs. 1 in den Folgemonat (höchstens " + nf(U.max1) + ")", de(U.ueb)) +
    zr("Abs. 2: Nachtstd. dieses Monats (ohne Wechseldienst)", de(U.abs2)) +
    zr("½ Tage Abs. 1 bis " + MONATE_ANZ[zM - 1], nf(U.halbBis) + " (= " + nf(U.t1Bis) + " Tage)") +
    zr("Nachtstd. für Abs. 2 bis " + MONATE_ANZ[zM - 1] + " (inkl. Vorjahr)", de(U.n2Bis)) +
    zr("Zusatzurlaub bis " + MONATE_ANZ[zM - 1] + " (Tage)", nf(U.tageBis), 1) +
    zr("nehmbar ab", "1.1." + (zY + 1)) + zr("Zusatzurlaub ganzes Jahr " + zY + " (Tage)", nf(U.jahr), 1) +
    `<p class="note">Nur ganze Tage, zusammen höchstens ${nf(num(setting("set_zumaxtage")) || 6)} im Jahr (§ 12 Abs. 4). Schätzung zur Kontrolle, verbindlich ist die Personalstelle.</p></div>`;
  h += `<div class="sec"><h3>Wodurch die Zusatzurlaubstage ${zY} entstehen</h3>${zuHerkunftHtml(zY)}<button class="btn pri" data-zupdf="${zY}" style="width:100%;margin-top:10px">Zusatzurlaub-Nachweis ${zY} als PDF</button></div>`;
  h += `<div class="sec"><h3>Tage im Einzelnen</h3>` + (Z.tage.length ? Z.tage.map(x => {
    const p = [];
    if (x.nacht) p.push("Nacht " + de(x.nacht) + " Std." + (x.n06 ? " (0–6: " + de(x.n06) + ")" : ""));
    if (x.sf) p.push("So/Ft " + de(x.sf) + " × " + de(set.sf) + " €"); if (x.sa) p.push("Sa " + de(x.sa) + " × " + de(set.sa) + " €"); if (x.nd) p.push("Nacht-DuZ " + de(x.nd) + " × " + de(set.nacht) + " €");
    if (x.duz) p.push("<b>DuZ " + de(x.duz) + " €</b>"); if (x.tg) p.push("<b>Tagegeld " + de(x.tg) + " €</b>"); if (x.we) p.push("Wochenenddienst");
    return `<div class="zrow" style="display:block"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(x.datum)} ${esc(x.art)}</b><span>${esc(x.zeit)}</span></div><div class="note" style="margin:2px 0 0">${p.join(" · ")}</div></div>`;
  }).join("") : `<p class="note">In diesem Monat noch keine Tage mit Zulagen.</p>`) + `</div>`;
  h += `<div class="sec"><h3>Sätze und Grundbeträge</h3>` + Z.saetze.map(([l, v]) => zr(l, v)).join("") + `<p class="note">Ändern unter ⚙︎ Einstellungen.</p></div>
    <button class="btn pri" id="zPdf" style="width:100%">Zulagen als PDF</button>`;
  $("zBody").innerHTML = h;
  $("zPdf").onclick = () => { try { const {blob, name} = makeZulPdf(zY, zM); deliver(blob, name, "Zulagen " + MONATE_ANZ[zM - 1] + " " + zY); } catch (e) { console.error(e); toast("PDF konnte nicht erstellt werden."); } };
}
$("zulBtn").onclick = () => { zY = cur.y; zM = cur.m; fillZul(); openSheet("zulS"); $("zBody").scrollTop = 0; };
$("zPrev").onclick = () => { if (--zM < 1) { zM = 12; zY--; } fillZul(); };
$("zNext").onclick = () => { if (++zM > 12) { zM = 1; zY++; } fillZul(); };
function makeZulPdf(y, m) {
  const Z = zulData(y, m), D = Z.dwz, set = Z.set;
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: "portrait", unit: "pt", format: "a4"});
  const W = 595.28, M = 30, IW = W - 2 * M;
  const NAVY = [31, 56, 100], INK = [21, 34, 56], GREY = [100, 110, 125], PALE = [238, 242, 248], WHITE = [255, 255, 255], LINE = [210, 216, 226];
  const box = (x, y, w, h, c, r) => { doc.setFillColor(...c); r ? doc.roundedRect(x, y, w, h, r, r, "F") : doc.rect(x, y, w, h, "F"); };
  const A = s => String(s == null ? "" : s).replace(/−/g, "-").replace(/✔/g, "ja").replace(/✘/g, "nein");
  const t = (s, x, y, o = {}) => { s = A(s); if (!s) return; doc.setFont("helvetica", o.b ? "bold" : "normal"); let fs = o.s || 9; doc.setFontSize(fs);
    if (o.w) { while (fs > 5 && doc.getTextWidth(s) > o.w) { fs -= 0.25; doc.setFontSize(fs); } while (s.length > 1 && doc.getTextWidth(s) > o.w) s = s.slice(0, -1); }
    doc.setTextColor(...(o.c || INK)); doc.text(s, x, y, {align: o.a || "left"}); };
  const name = setting("name");
  doc.setProperties({title: "Zulagen " + MONATE_ANZ[m - 1] + " " + y + (name ? " – " + name : "")});
  box(0, 0, W, 70, NAVY);
  t("ZULAGEN UND EXTRAZAHLUNGEN", M, 24, {s: 8.5, b: true, c: [175, 195, 230]});
  t(MONATE_ANZ[m - 1] + " " + y, M, 50, {s: 22, b: true, c: WHITE});
  if (name) t(name, W - M, 34, {s: 12, b: true, c: WHITE, a: "right", w: 250});
  if (persLine()) t(persLine(), W - M, 50, {s: 7.5, c: [205, 218, 240], a: "right", w: 300});
  let y0 = 86; const tw = (IW - 24) / 4;
  [["DuZ", de(Z.duz.betrag) + " €"], ["Zulage wechs. Zeiten", de(D.summe) + " €"], ["Tagegeld", de(Z.tg.betrag) + " €"], ["Gesamt", de(Z.gesamt) + " €"]].forEach(([l, v], i) => {
    const x = M + i * (tw + 8), hl = i === 3; box(x, y0, tw, 44, hl ? NAVY : PALE, 6);
    t(l, x + 9, y0 + 15, {s: 7.5, b: true, c: hl ? [215, 225, 245] : GREY}); t(v, x + 9, y0 + 34, {s: 14, b: true, c: hl ? WHITE : INK, w: tw - 18}); });
  y0 += 60;
  const block = (x, y, w, title, rows) => { t(title, x, y, {s: 9.5, b: true, c: NAVY}); doc.setDrawColor(...LINE); doc.setLineWidth(0.6); doc.line(x, y + 4, x + w, y + 4);
    rows.forEach(([l, v, b], i) => { const yy = y + 17 + i * 12.5; t(l, x, yy, {s: 8, b: !!b, w: w - 95}); t(v, x + w, yy, {s: 8, b: true, a: "right", w: 90}); }); return y + 17 + rows.length * 12.5; };
  const bw = (IW - 20) / 2;
  const e1 = block(M, y0, bw, "Zulage für Dienst zu wechselnden Zeiten", [
    ["Dienstpaare (" + nf(set.wzMin) + "-" + nf(set.wzMax) + " Std.)", D.paare + " von " + nf(D.paareSoll)], ["Nachtstunden 20-6 (mind. " + nf(D.nachtMin) + ")", de(D.nacht)],
    ["Voraussetzung erfüllt", D.ok ? "ja" : "nein", 1], ["+ Übertrag aus " + (m === 1 ? "Vorjahr" : MONATE_ANZ[m - 2]), de(D.vor)], ["= Nachtstunden zum Bezahlen", de(D.basis)],
    [de(D.bezahlt) + " Std. x " + de(set.dwzSatz) + " € Grundbetrag", de(D.grund) + " €"], [de(D.n06) + " Std. 0-6 Uhr x " + de(set.dwzErh) + " € Erhöhung", de(D.erh) + " €"],
    [D.we + " Dienste Sa/So/Feiertag (ab 3)", de(D.zus) + " €"], ["= Zulage wechselnde Zeiten", de(D.summe) + " €", 1], ["Übertrag Nachtstd. in den Folgemonat", de(D.ueb)]]);
  const e2 = block(M + bw + 20, y0, bw, "DuZ und Tagegeld", [
    [de(Z.duz.sf) + " Std. Sonn-/Feiertag x " + de(set.sf) + " €", de(Z.duz.sf * set.sf) + " €"], [de(Z.duz.sa) + " Std. Samstag x " + de(set.sa) + " €", de(Z.duz.sa * set.sa) + " €"],
    [de(Z.duz.nd) + " Std. Nacht x " + de(set.nacht) + " €", de(Z.duz.nd * set.nacht) + " €"], ["= DuZ (" + de(Z.duz.std) + " Std.)" + (Z.duz.aus && Z.duz.roh > 0 ? " - unter Mindeststunden" : ""), de(Z.duz.betrag) + " €", 1],
    ["", ""], [Z.tg.tage + " Tage Tagegeld x " + de(Z.tg.satz) + " €", de(Z.tg.betrag) + " €", 1], ["", ""], ["Zulagen gesamt", de(Z.gesamt) + " €", 1]]);
  y0 = Math.max(e1, e2) + 10;
  const U = Z.zu;
  const z1 = block(M, y0, bw, "Zusatzurlaub § 12 EUrlV - dieser Monat", [
    ["Dienstpaare (Wechseldienst)", U.paare + " von " + nf(U.paareSoll)], ["Nachtstd. " + de(U.nacht) + " + Übertrag Abs. 1 " + de(U.vor), de(U.basis) + " Std."],
    ["Zusatzurlaub (Abs. 1, ab " + nf(U.need) + " Std.)", U.halb ? "1/2 Tag" : "kein", 1], ["Übertrag Abs. 1 / Nachtstd. Abs. 2", de(U.ueb) + " / " + de(U.abs2)]]);
  const z2 = block(M + bw + 20, y0, bw, "Zusatzurlaub im Jahr " + y, [
    ["Bis " + MONATE_ANZ[m - 1] + ": Abs. 1 " + nf(U.t1Bis) + " T., Abs. 2-Std. " + de(U.n2Bis), nf(U.tageBis) + " Tage", 1],
    ["nehmbar ab", "1.1." + (y + 1)], ["Ganzes Jahr (höchstens 6 + Abs. 5)", nf(U.jahr) + " Tage", 1]]);
  y0 = Math.max(z1, z2) + 14;
  // Tage
  t("Tage im Einzelnen", M, y0, {s: 9.5, b: true, c: NAVY}); y0 += 8;
  const cols = [["Datum", 50, "l"], ["Art", 52, "l"], ["Dienstzeit", 92, "l"], ["Nacht 20-6", 42, "r"], ["0-6 Uhr", 36, "r"], ["DuZ So/Ft", 42, "r"], ["DuZ Sa", 36, "r"], ["DuZ Nacht", 42, "r"], ["DuZ €", 40, "r"], ["Tagegeld €", 44, "r"], ["Sa/So/Ft", 0, "c"]];
  cols[cols.length - 1][1] = IW - cols.reduce((a, c) => a + c[1], 0);
  const rh = Math.min(14, (812 - y0 - 150) / Math.max(1, Z.tage.length + 2));
  box(M, y0, IW, 15, NAVY); let x = M;
  cols.forEach(([l, w, al]) => { t(l, al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, y0 + 10.5, {s: 7, b: true, c: WHITE, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5}); x += w; });
  y0 += 15;
  const f = v => v ? de(v) : "";
  const rows = Z.tage.map(d => [d.datum, d.art, d.zeit, f(d.nacht), f(d.n06), f(d.sf), f(d.sa), f(d.nd), f(d.duz), f(d.tg), d.we ? "ja" : ""]);
  const sum = k => Z.tage.reduce((a, d) => a + d[k], 0);
  rows.push(["Summe", "", "", de(sum("nacht")), de(sum("n06")), de(sum("sf")), de(sum("sa")), de(sum("nd")), de(sum("duz")), de(sum("tg")), String(Z.tage.filter(d => d.we).length)]);
  if (!Z.tage.length) { t("In diesem Monat keine Tage mit Zulagen.", M + 3, y0 + 11, {s: 8, c: GREY}); y0 += 16; }
  rows.forEach((r, i) => { const last = i === rows.length - 1; if (last || i % 2) box(M, y0, IW, rh, last ? PALE : [248, 249, 252]);
    x = M; cols.forEach(([l, w, al], j) => { t(r[j], al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, y0 + rh - 3.8, {s: 7.5, b: last || j === 0, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5}); x += w; });
    y0 += rh; });
  if (Z.duz.aus && Z.duz.roh > 0) { t("DuZ wird erst ab mehr als " + nf(set.duzMin) + " Std. im Monat gezahlt - darum 0 €, obwohl einzelne Tage Beträge zeigen.", M, y0 + 12, {s: 7, c: GREY}); y0 += 12; }
  // Sätze
  y0 += 18; t("Sätze und Grundbeträge (aus den Einstellungen)", M, y0, {s: 9.5, b: true, c: NAVY}); y0 += 6;
  const half = Math.ceil(Z.saetze.length / 2);
  Z.saetze.forEach(([l, v], i) => { const c = i < half ? 0 : 1, yy = y0 + 12 + (i % half) * 11.5, xx = M + c * (bw + 20);
    t(l, xx, yy, {s: 7.5, c: GREY, w: bw - 125}); t(v, xx + bw, yy, {s: 7.5, b: true, a: "right", w: 120}); });
  const n = new Date();
  t("Rechtsgrundlagen: DuZ nach Landes-/Bundes-EZulV, Zulage wechs. Zeiten §§ 17a, 17b EZulV, Zusatzurlaub § 12 EUrlV. Angaben ohne Gewähr.", M, 818, {s: 6.5, c: GREY});
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App", W - M, 828, {s: 6.5, c: GREY, a: "right"});
  const fn = "Zulagen " + y + "-" + pad2(m) + " " + MONATE_ANZ[m - 1] + (name ? " " + name.replace(/[\\/:*?"<>|]/g, "") : "") + ".pdf";
  return {blob: doc.output("blob"), name: fn, doc};
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-zupdf]"); if (!b) return;
  const y = +b.dataset.zupdf;
  try { const {blob, name} = makeZuPdf(y); deliver(blob, name, "Zusatzurlaub " + y); } catch (er) { console.error(er); toast("PDF konnte nicht erstellt werden."); }
});
// Zusatzurlaub-Nachweis § 12 EUrlV als PDF, Aufbau wie die Liste der Dienststelle (ohne deren Logos/Fußzeile)
function makeZuPdf(y) {
  const H = zuHerkunft(y), Z = calcYear(y).zu;
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: "portrait", unit: "pt", format: "a4"});
  const W = 595.28, M = 28, IW = W - 2 * M, INK = [0, 0, 0], GREY = [90, 90, 90], YEL = [255, 247, 170], HEADC = [235, 238, 244];
  const A = s => String(s == null ? "" : s).replace(/−/g, "-").replace(/✎/g, "*");
  const t = (s, x, yy, o = {}) => { s = A(s); if (!s) return; doc.setFont("helvetica", o.b ? "bold" : "normal"); let fs = o.s || 8; doc.setFontSize(fs);
    if (o.w) while (fs > 5 && doc.getTextWidth(s) > o.w) { fs -= 0.25; doc.setFontSize(fs); }
    doc.setTextColor(...(o.c || INK)); doc.text(s, x, yy, {align: o.a || "left"}); };
  const d2 = v => de(v), d1 = v => (Math.abs(v) < 1e-9 ? 0 : v).toLocaleString("de-DE", {minimumFractionDigits: 1, maximumFractionDigits: 1});
  const name = setting("name");
  doc.setProperties({title: "Zusatzurlaub " + y + (name ? " – " + name : "")});
  t("Nachweis Zusatzurlaub nach § 12 EUrlV", M, 40, {s: 15, b: true});
  t("Urlaubsjahr " + y, W - M, 40, {s: 13, b: true, a: "right"});
  // Kopfzeile wie Vorlage: Wert über der Linie, Bezeichnung darunter
  const hf = [["Amtsbez.", setting("amtsbez"), 70], ["Name, Vorname", name, 170], ["Geburtsjahr", setting("set_gebjahr"), 70], ["Arbeitszeit", azProz(), 90], ["Organisationseinheit", setting("orgeinheit"), 0]];
  hf[4][2] = IW - hf.reduce((a, x) => a + x[2], 0) + 0; let x = M; doc.setDrawColor(0); doc.setLineWidth(0.6);
  hf.forEach(([l, v, w]) => { t(v, x + 2, 72, {s: 9.5, b: true, w: w - 8}); doc.line(x, 76, x + w - 6, 76); t(l, x + 2, 85, {s: 6.5, c: GREY}); x += w; });
  // Tabelle
  const cw = [70, 40, 42, 40, 40, 30, 40, 40, 40, 30, 40, 0]; cw[11] = IW - cw.reduce((a, b) => a + b, 0);
  const cx = []; x = M; cw.forEach(w => { cx.push(x); x += w; });
  let y0 = 100; const rh = 17;
  const cell = (i, yy, v, o = {}) => { const span = o.span || 1, w = cw.slice(i, i + span).reduce((a, b) => a + b, 0);
    if (o.fill) { doc.setFillColor(...o.fill); doc.rect(cx[i], yy, w, o.h || rh, "F"); }
    doc.setDrawColor(0); doc.setLineWidth(0.5); doc.rect(cx[i], yy, w, o.h || rh);
    const lines = A(v).split("\n"), hh = o.h || rh, fs = o.s || 7.5;
    lines.forEach((ln, k) => t(ln, o.a === "l" ? cx[i] + 3 : o.a === "r" ? cx[i] + w - 3 : cx[i] + w / 2, yy + hh / 2 - (lines.length - 1) * (fs * 0.55) + k * fs * 1.1 + fs * 0.35, {s: fs, b: o.b, a: o.a === "l" ? "left" : o.a === "r" ? "right" : "center", w: w - 5})); };
  // Kopf: zwei Ebenen
  cell(0, y0, y + "\nMonat", {h: 44, b: true, fill: YEL, s: 8.5}); cell(1, y0, "4 Schicht-\npaare", {h: 44, b: true, fill: HEADC}); cell(2, y0, "Nacht-\ndienst-\nstunden", {h: 44, b: true, fill: HEADC});
  cell(3, y0, "§ 12 Abs. 1 EUrlV", {span: 4, h: 16, b: true, fill: HEADC, s: 8.5}); cell(7, y0, "§ 12 Abs. 2 EUrlV", {span: 4, h: 16, b: true, fill: HEADC, s: 8.5});
  cell(11, y0, "ZUrl\ngesamt", {h: 44, b: true, fill: HEADC});
  [["Übertrag\nVormonat", 3], ["NStd.\ngesamt", 4], ["ZUrl", 5], ["Übertrag\nAbs. 1", 6], ["Übertrag\nVormonat", 7], ["NStd.\ngesamt", 8], ["ZUrl", 9], ["Übertrag\nAbs. 2", 10]]
    .forEach(([l, i]) => cell(i, y0 + 16, l, {h: 28, b: true, fill: HEADC}));
  y0 += 44;
  const mx1 = num(setting("set_zumax")) || 70, mx2 = num(setting("set_zumax2")) || 100;
  cell(0, y0, "Übertrag\nVorjahr", {h: 26, b: true}); cell(1, y0, "", {h: 26}); cell(2, y0, "", {h: 26}); cell(3, y0, d2(H.vj1), {h: 26, fill: YEL, a: "r"});
  cell(4, y0, "Berechnet werden max.:", {span: 2, h: 26, s: 6.5}); cell(6, y0, d2(mx1), {h: 26, a: "r"});
  cell(7, y0, d2(H.vj2), {h: 26, fill: YEL, a: "r"}); cell(8, y0, "Berechnet werden max.:", {span: 2, h: 26, s: 6.5}); cell(10, y0, d2(mx2), {h: 26, a: "r"}); cell(11, y0, "", {h: 26});
  y0 += 26;
  H.ms.forEach(r => {
    if (r.hand) { cell(0, y0, "Stand von Hand", {a: "l", b: true, s: 7}); [1, 2, 3, 4, 6, 7, 8, 10].forEach(i => cell(i, y0, "", {fill: YEL}));
      cell(5, y0, d1(r.st.H / 2), {fill: YEL}); cell(9, y0, d1(r.st.T2), {fill: YEL}); cell(11, y0, d1(r.st.H / 2 + r.st.T2), {fill: YEL}); y0 += rh; }
    const v = [MONATE_ANZ[r.m - 1] + (r.hand ? " *" : ""), r.w ? "ja" : "nein", d2(r.nacht), d2(r.vor), d2(r.verf), d1(r.halb / 2), d2(r.ueb), d2(r.p2vor), d2(r.p2ges), d1(r.neu2), d2(r.p2), d1(r.zurl)];
    v.forEach((val, i) => cell(i, y0, val, {a: i === 0 ? "l" : i === 1 ? "c" : "r", b: i === 0, fill: i === 1 || i === 2 ? YEL : null}));
    y0 += rh; });
  y0 += 3;
  const moved = Z.up ? H.af : 0, p2 = Z.P;
  const sum = (l, vals, o = {}) => { cell(0, y0, l, {span: 2, a: "l", b: true, fill: o.fill}); for (let i = 2; i < 12; i++) cell(i, y0, vals[i] === undefined ? "" : vals[i], {a: "r", b: i === 11 || o.b, fill: o.fill}); y0 += rh; };
  sum("Zusatzurlaub", {11: d1(H.roh)}, {fill: HEADC});
  sum("Korrektur halbe Tage", {5: d1(H.korr), 6: d2(H.af), 11: d1(H.korr)});
  sum("Übertrag auf Abs. 2", {6: d2(moved), 7: d2(p2), 8: d2(p2 + moved), 9: d1(H.a4), 10: d2(p2 + moved - H.a4 * H.n2), 11: d1(H.a4)});
  if (H.kapp) sum("Höchstgrenze " + nf(H.maxT) + " Tage", {11: d1(-H.kapp)});
  cell(0, y0, "Übertrag Nachtstunden auf Folgejahr", {span: 6, a: "l", b: true}); cell(6, y0, d2(H.ue1), {b: true, a: "r"}); cell(7, y0, "", {span: 3}); cell(10, y0, d2(H.ue2), {b: true, a: "r"}); cell(11, y0, ""); y0 += rh;
  cell(0, y0, "Erhöhung nach § 12 Abs. 5 EUrlV", {span: 11, a: "l", b: true}); cell(11, y0, d1(H.extra), {b: true, a: "r"}); y0 += rh;
  cell(0, y0, "Zusatzurlaub insgesamt", {span: 11, a: "l", b: true, fill: HEADC, s: 8.5}); cell(11, y0, d1(H.gesamt), {b: true, a: "r", fill: HEADC, s: 8.5}); y0 += rh;
  if (H.ms.some(r => r.hand)) { t("* Stand von Hand eingetragen (Einstieg mitten im Jahr bzw. Angleichung an die Liste der Dienststelle).", M, y0 + 12, {s: 6.5, c: GREY}); y0 += 10; }
  // Unterschriften
  y0 = Math.max(y0 + 40, 640); const hw = (IW - 30) / 2;
  [[M, "Ich versichere die Richtigkeit der Eintragungen:"], [M + hw + 30, "Sachlich richtig:"]].forEach(([xx, l]) => {
    t(l, xx, y0, {s: 9.5, b: true});
    doc.setLineWidth(0.6); doc.line(xx, y0 + 38, xx + hw, y0 + 38); t("Ort, Datum", xx, y0 + 47, {s: 6.5, c: GREY}); t("Name, Amtsbezeichnung", xx + hw * 0.45, y0 + 47, {s: 6.5, c: GREY});
    doc.line(xx, y0 + 88, xx + hw, y0 + 88); t("Unterschrift", xx, y0 + 97, {s: 6.5, c: GREY}); });
  const n = new Date();
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App · Schätzung zur Kontrolle, verbindlich ist die Personalstelle.", M, 820, {s: 6.5, c: GREY});
  const fn = "Zusatzurlaub " + y + (name ? " " + name.replace(/[\\/:*?"<>|]/g, "") : "") + ".pdf";
  return {blob: doc.output("blob"), name: fn, doc};
}
window.__az = {makeZuPdf, zuHerkunft, calcMonth, calcYear, makePdf, makeYearPdf, makeZulPdf, zulData, state: () => state, persist};

// ---------- Hilfen
let tt;
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => el.classList.remove("on"), 2600); }
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { const o = [...document.querySelectorAll(".sheet.open")].pop(); if (o) closeSheet(o.id); }
});

render();
connectDb();
(async () => { try { if (window.claude && window.claude.use) downloads = await window.claude.use("downloads"); } catch (e) {} })();
if ("serviceWorker" in navigator && !window.claude) { try { navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(r => r.update()).catch(() => {}); } catch (e) {} }
}
