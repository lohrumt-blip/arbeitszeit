// Arbeitszeit-App – Bedienung, Speicherung, PDF. Die Rechenregeln stehen unverändert in calc.js
// (dieselbe Datei wie im ausfüllbaren PDF-Formular, abgeglichen mit Thomas' Excel).
{
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad2 = n => (n < 10 ? "0" : "") + n;
const mkey = (y, m) => y + "-" + pad2(m);
const ARTEN = [["Dienst","Dienst"],["AD","AD"],["B","DaA (Dienst an Amtsstelle)"],["Urlaub","Urlaub"],["Krank","Krank"],["Sonderurlaub","Sonder­urlaub"],["DA","DA"],["F","F"],["frei","frei"],["Freizeitausgleich","Freizeit­ausgleich"],["Mobiles Arbeiten","Mobiles Arbeiten"]];
const TERMINE = [["","kein"],["Sport","Sport"],["Schießen","Schießen"],["Schießtest","Schießtest"],["Einsatztraining","ETR"]];
const INPUTS = ["art","termin","b1","e1","b2","e2","pause","plus","bem","nman","iman","htz","hso","st","hu","vl"];
const LS = "arbeitszeit.app.v1";
const APP_VERSION = "Version 2.17";
const APP_STAND = APP_VERSION + " · Stand 19.12.2026 · Private Termine";

// ---------- Zustand
let state = {settings: {}, settingsT: 0, months: {}, years: {}};
// 1.69: kurzzeitige Art „DH“ / Feld „dh“ (1.64–1.68) ins Hundewesen-Feld „Sonstiges mit Hund“ (hso) übernehmen
function dhUmziehen() {
  let n = 0;
  Object.keys(state.months || {}).forEach(k => { const md = state.months[k]; if (!md || !md.days) return; let geaendert = false;
    Object.keys(md.days).forEach(t => { const d = md.days[t]; if (!d) return; let h = 0; const z = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || "")); return m ? +m[1] + m[2] / 60 : NaN; };
      if (d.dh !== undefined) { const v = parseFloat(String(d.dh).replace(",", ".")); if (v > 0) h += v; delete d.dh; geaendert = true; }
      if (d.art === "DH") { const L = []; [["b1", "e1"], ["b2", "e2"]].forEach(([b, e]) => { const x = z(d[b]), y = z(d[e]); if (!isNaN(x) && !isNaN(y)) { h += (y <= x ? y + 24 : y) - x; L.push(d[b] + "–" + d[e]); } delete d[b]; delete d[e]; });
        delete d.art; if (L.length) d.bem = [d.bem, "Diensthund " + L.join(", ")].filter(Boolean).join(" · "); geaendert = true; }
      if (h > 0) { const alt = parseFloat(String(d.hso || "0").replace(",", ".")) || 0; d.hso = String(Math.round((alt + h) * 100) / 100).replace(".", ","); n++; }
      if (!Object.keys(d).length) delete md.days[t]; });
    if (geaendert) md.t = Date.now(); });
  ["set_dhzul", "set_dhtg"].forEach(k => { if (state.settings && k in state.settings) delete state.settings[k]; });
  return n;
}
// Zusätzliche Werte wie in der Excel (Einstellungen C9, C80–C83, Blatt Termine)
Object.assign(DEFAULTS, {set_dj25: "350", set_dj40: "500", set_dj50: "600", set_djtage: "1", set_ruhe: "Ja", set_einfach: "Ja", set_ferien: "Nein", set_urlaub: "30", set_zunacht2: "100", set_zumax2: "100", set_zumaxtage: "6", set_zuextra: "0", set_gebjahr: "", arbeitszeit: "100", set_lst: "30", set_kist: "Ja", set_kistsatz: "8,2", set_soli: "0", set_dwzfrei: "Nein", set_stmodus: "Genau", set_stkl: "I", set_kfb: "0", set_stbrutto: "", set_lstref: "", set_pkv: "", set_kistland: "9", set_faktor: "", set_stfb: "", set_sf: "6,68", set_sa: "1,57", set_nacht: "3,15", set_fwe: "Sa, So und Feiertage", set_krplan: "Aus", set_hund: "Nein", set_hundort: "zu Hause", set_hundae1: "200", set_hundae2: "162", set_hundst: "steuerfrei", set_hundmin: "45", set_hundtage: "Diensttage",
  set_bes: "Nein", set_mehr: "Ja", set_hr: "Nein", set_hrab: "", set_hrbis: "", set_hrsatz: "10", set_hr2: "Nein", set_besgr: "", set_gg: "", set_amtz: "Nein", set_az: "", set_polz: "Nein", set_pz: "", set_fzverh: "Nein", set_fz1: "", set_fzk: "Nein", set_fzkb: "",
  set_vlj: "Nein", set_vlag: "", set_bpfl: "", set_bfrei: "", set_sonstabz: "", set_duzvers: "Folgemonat",
  set_tsport: "12", set_tschiess: "6", set_ttest: "1", set_tetr: "4", set_manni: "Ja", set_nfest: "", set_nfestbis: "8,25", set_mobil: "8,5", set_mobilpause: "30"});
try { const raw = localStorage.getItem(LS); if (raw) state = Object.assign(state, JSON.parse(raw)); } catch (e) {}
try { if (dhUmziehen()) localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
if (!state.years) state.years = {};
const now = new Date();
let cur = {y: now.getFullYear(), m: now.getMonth() + 1};
let openDay = 0;

// Persönliche Angaben für die Kopfzeilen der PDFs (⚙︎ Allgemein)
function azProz() { const v = num(String(setting("arbeitszeit") || "").replace("%", "")); return isNaN(v) ? "" : nf(Math.max(0, Math.min(100, v))) + " %"; }
function persLine() {
  return [setting("amtsbez"), setting("set_gebjahr") ? "geb. " + setting("set_gebjahr") : "", azProz() ? "Arbeitszeit " + azProz() : "", setting("orgeinheit")].filter(Boolean).join("  ·  ");
}
// 2.03: PDF-Inhalt wählbar, „Name, Ort und Datum eintragen“ (aus = leere, ausfüllbare Felder)
const PDFO_STD = {pers: true, kz: true, zul: true, ue: true, url: true, nacht: true, term: true};
const PERS_KEYS = new Set(["name", "amtsbez", "set_gebjahr", "orgeinheit", "stellenz", "persnr", "set_ort"]);
let PDF_MASKE = 0;
function pdfOpt() { return Object.assign({}, PDFO_STD, (state && state.settings && state.settings._pdfopt) || {}); }
function pdfOhneName() { return PDF_MASKE > 0 && !pdfOpt().pers; }
function pdfDatum() { const n = new Date(); return pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear(); }
function pdfOrtDatum() { const o = String(state.settings.set_ort || "").trim(); return (o ? o + ", " : "") + pdfDatum(); }
// Ausfüllbares Textfeld (AcroForm) – lässt sich in jedem PDF-Programm ausfüllen; o.bg = Hintergrund, damit man es auch gedruckt sieht
function pdfFeld(doc, nm, x, y, w, h, o = {}) {
  if (o.bg) { doc.setFillColor(...o.bg); doc.roundedRect(x, y, w, h, 2, 2, "F"); }
  const u = doc.__feld || (doc.__feld = {}); u[nm] = (u[nm] || 0) + 1;
  const f = new doc.AcroFormTextField();
  f.fieldName = u[nm] > 1 ? nm + " " + u[nm] : nm;
  f.x = x; f.y = y; f.width = w; f.height = h; f.fontSize = o.s || 9; f.value = "";
  doc.addField(f); return f;
}
function setting(n) { if (PDF_MASKE > 0 && PERS_KEYS.has(n) && !pdfOpt().pers) return ""; const v = state.settings[n]; return (v === undefined || v === null || v === "") ? (DEFAULTS[n] === undefined ? "" : DEFAULTS[n]) : v; }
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
// 1.74: Verlängerung (unverhofft länger, seit 2.12 in 0,25-Std.-Schritten) verschiebt rechnerisch das Ende des letzten Dienstes –
// damit zählen Netto, Überstunden, Nacht, DuZ, Tagegeld, Dienstpaare usw. ganz normal mit
const vlStd = d => { const n = num(d && d.vl); return isNaN(n) || n <= 0 ? 0 : Math.min(n, 12); };
function mitVl(d) {
  const v = vlStd(d); if (!v) return d;
  const f = d.b2 && d.e2 ? "e2" : "e1", b = zeit(d[f === "e2" ? "b2" : "b1"]), e = zeit(d[f]); if (isNaN(b) || isNaN(e)) return d;
  const dauer = (e <= b ? e + 24 : e) - b; if (dauer + v >= 24) return d;
  const mn = Math.round((e + v) * 60) % 1440; return Object.assign({}, d, {[f]: pad2(Math.floor(mn / 60)) + ":" + pad2(mn % 60)});
}
const vlF = v => r2(v).toFixed(2).replace(/0$/, "").replace(".", ","); // 1,5 · 0,25 · 2,0
const vlTxt = d => vlStd(d) ? "+" + vlF(vlStd(d)) : "";
const hasTimes = d => !!(d && ((d.b1 && d.e1) || (d.b2 && d.e2)));
function dayOV(d) {
  const o = dayMan(d), f = festVal();
  if (f !== null && hasTimes(d) && isDienstArt(d.art) && (!o || o.n === null)) return {n: f, i: o ? o.i : null, fest: true};
  return o;
}
// Für das Zulagen-Blatt: Tagesergebnis merken und die DuZ-Stunden wie in calc.js nach Art aufteilen
// (Sonn-/Feiertag, Samstag, Nacht – entspricht Excel Spalte R, S, T)
let curDet = null;
// Abwesenheit hat Vorrang: bei Urlaub, Krank, Sonderurlaub, DA, F und Freizeitausgleich zählen eingetragene
// Uhrzeiten nirgends mit (kein Netto, keine Nacht/DuZ, keine Dienstpaare, kein WE-Dienst). Die Zeiten bleiben gespeichert.
const ABW_ARTEN = ["Urlaub", "Krank", "Sonderurlaub", "DA", "F", "Freizeitausgleich"];
const ohneZeiten = inp => ABW_ARTEN.includes(inp.art) ? Object.assign({}, inp, {b1: "", e1: "", b2: "", e2: ""}) : inp;
// Krank an einem geplanten Dienst (Uhrzeiten eingetragen): ⚙︎ „Krank an geplantem Dienst“
// Planzeit = Stunden wie ein normaler Dienst mit diesen Zeiten (BVerwG 2 C 19.21), Regelzeit = Regelzeit, auch am Wochenende.
// Nie Zulagen (Nacht, DuZ, Dienstpaare, Tagegeld); zählt aber im Abgleich Wochenende : F-Tage.
const krPlanArt = () => { const v = setting("set_krplan"); return v === "Planzeit" || v === "Regelzeit" ? v : null; };
const isKrPlan = x => !!(x && x.art === "Krank" && krPlanArt() && hasTimes(x));
let curDays = null;
// Hundewesen (⚙︎): Pflegezeit des Diensthundes als Arbeitszeit, Aufwandsentschädigung je Monat
const hundAn = () => setting("set_hund") === "Ja";
function hundTag(d, inp, r, set) {
  if (!hundAn()) return 0;
  const min = num(setting("set_hundmin")); if (isNaN(min) || min <= 0) return 0;
  const o = curOV && curOV[d.getDate()]; if (o && o.i !== null) return 0; // Ist von Hand geht vor
  const art = inp.art || "", w = setting("set_hundtage");
  if (ABW_ARTEN.includes(art) || art === "frei") return 0;
  if (w === "jeden Tag") return min / 60;
  if (w === "Mo–Fr (Arbeitstage)") return frei(d, set) ? 0 : min / 60;
  return r.hatZeit ? min / 60 : 0; // Diensttage = Tage mit Uhrzeiten (oder Mobiles Arbeiten)
}
// zusätzliche Hundezeiten pro Tag (Tierarzt, Sonstiges) – zählen immer zum Ist, außer Ist steht von Hand
function hundExtra(d) {
  if (!hundAn() || !curDays) return 0;
  const t = d.getDate(), x = curDays[t]; if (!x) return 0;
  const o = curOV && curOV[t]; if (o && o.i !== null) return 0;
  const v = f => { const n = num(x[f]); return isNaN(n) ? 0 : n; };
  return Math.max(0, v("htz") + v("hso"));
}
// Sporttreff: Stunden pro Tag (0,5 … 4), kommen zum Ist dazu (auch neben einem Dienst), außer Ist steht von Hand
function sportStd(d, f) {
  if (!curDays) return 0; const t = d.getDate(), x = curDays[t]; if (!x) return 0;
  const o = curOV && curOV[t]; if (o && o.i !== null) return 0;
  const n = num(x[f || "st"]); return isNaN(n) || n <= 0 ? 0 : n;
}
function hundAE() {
  if (!hundAn()) return 0;
  const v = num(setting(setting("set_hundort") === "im Zwinger" ? "set_hundae2" : "set_hundae1")); return isNaN(v) ? 0 : v;
}
window.rechneTag = function (d, inp0, set) {
  const inp = ohneZeiten(inp0);
  const r = tagMitExtras(d, inp, set);
  // 1.68: DaA (Dienst an Amtsstelle, Code „B“) – gesetzliche Ruhepause § 5 Abs. 1 AZV automatisch: nach 6 Std. 30 Min., nach mehr als 9 Std. 45 Min.
  // (gekappt: es wird nie mehr abgezogen als über 6 bzw. 9 Std. hinaus gearbeitet wurde). Eine größere eingetragene Pause gilt. Außendienst unverändert.
  if ((inp0.art || "") === "B" && setting("set_daapause") !== "Nein" && r.hatZeit) {
    const o = curOV && curOV[d.getDate()];
    if (!(o && (o.n !== null || o.i !== null))) {
      let br = 0; [[inp.b1, inp.e1], [inp.b2, inp.e2]].forEach(([b, e]) => { const x = zeit(b), y = zeit(e); if (!isNaN(x) && !isNaN(y)) br += (y <= x ? y + 24 : y) - x; });
      const auto = Math.min(0.5, Math.max(0, br - 6)) + Math.min(0.25, Math.max(0, br - 9.5)); // Arbeitszeit ohne Pause > 6 bzw. > 9 Std.
      let pz = num(inp.pause); pz = isNaN(pz) ? 0 : pz / 60;
      if (auto > pz + 1e-9) { const diff = auto - pz; r.netto -= diff; r.ist -= diff; r.saldo = r.ist - r.soll; r.pause = auto; r.pauseAuto = auto; }
    }
  }
  if (isKrPlan(inp0)) {
    const t = d.getDate();
    if (krPlanArt() === "Regelzeit") { let p = num(inp0.plus); if (isNaN(p)) p = 0; r.ist = set.regel + p; const o = curOV && curOV[t]; if (o && o.i !== null) r.ist = o.i; }
    else {
      const keep = curOV ? curOV[t] : undefined;
      if (curOV) { const o2 = dayOV(Object.assign({}, curDays && curDays[t], {art: "Dienst"})); if (o2) curOV[t] = o2; else delete curOV[t]; }
      try { r.ist = tagMitExtras(d, Object.assign({}, inp0, {art: "Dienst"}), set).ist; }
      finally { if (curOV) { if (keep) curOV[t] = keep; else delete curOV[t]; } }
    }
    r.saldo = r.ist - r.soll; r.krPlan = true;
  }
  const hh = hundTag(d, inp0, r, set), hx = hundExtra(d);
  if (hh + hx > 0) { r.ist += hh + hx; r.saldo = r.ist - r.soll; r.hund = hh + hx; r.hundX = hx; }
  const sp = sportStd(d); if (sp > 0) { r.ist += sp; r.saldo = r.ist - r.soll; r.sport = sp; }
  const hu = sportStd(d, "hu"); if (hu > 0) { r.ist += hu; r.saldo = r.ist - r.soll; r.hundUeb = hu; }
  if (curDet) curDet[d.getDate()] = Object.assign({}, r, duzTeile(d, inp, set), {art: inp.art});
  return r;
};
function duzTeile(d, inp, set) {
  const sch = [];
  [[inp.b1, inp.e1], [inp.b2, inp.e2]].forEach(p => { const b = zeit(p[0]), e = zeit(p[1]); if (!isNaN(b) && !isNaN(e)) sch.push([b, e <= b ? e + 24 : e]); });
  let sf = 0, sa = 0, nd = 0, sfPfl = 0; const d2 = plusTage(d, 1);
  sch.forEach(([s, e]) => {
    [[d, 0], [d2, 24]].forEach(([dd, o]) => {
      const tt = typ(dd, set), X = sonder(dd);
      if (tt === 3) sf += ov(s, e, o, o + 24); else if (X) {
        sf += ov(s, e, o + set.sonderAb, o + 24);
        // § 3b EStG: 24./31.12. erst ab 14 Uhr steuerfrei; Samstag vor Ostern/Pfingsten nur nachts (ab 20 Uhr) steuerfrei
        const hs = dd.getMonth() === 11 && (dd.getDate() === 24 || dd.getDate() === 31);
        sfPfl += ov(s, e, o + set.sonderAb, o + (hs ? Math.max(set.sonderAb, 14) : 20));
      }
      if (tt === 2 && !X) sa += ov(s, e, o + set.saAb, o + 20);
      if (tt < 3) { nd += ov(s, e, o, o + 6); if (!X) nd += ov(s, e, o + 20, o + 24); }
    });
  });
  return {sf, sa, nd, sfPfl, sch};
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
    const d = mitVl(md.days[t] || {});
    INPUTS.forEach(f => vals["r" + t + "_" + f] = d[f] === undefined ? "" : String(d[f]));
  }
  const out = {}, sty = {};
  const det = {}; curDet = det;
  curDays = md.days; const ovMap = {}; curOV = ovMap; for (let t = 1; t <= 31; t++) { const o = dayOV(md.days[t]); if (o) curOV[t] = o; }
  let S; try { S = rechneAlles(n => vals[n] === undefined ? "" : vals[n], (n, v) => out[n] = v, (t, a) => sty[t] = a); } finally { curOV = null; curDet = null; curDays = null; }
  S.hundUebStd = Object.keys(det).reduce((a, t) => a + (det[t].hundUeb || 0), 0);
  S.sportStd = Object.keys(det).reduce((a, t) => a + (det[t].sport || 0), 0);
  S.hundStd = Object.keys(det).reduce((a, t) => a + (det[t].hund || 0), 0);
  S.hundAE = hasData(md) ? hundAE() : 0; S.gesamt += S.hundAE; out.sum_gesamt = de(S.gesamt);
  S.st = steuerMonat(S, det, y, m);
  out.sum_stfrei = de(S.st.frei); out.sum_stpfl = de(S.st.pfl); out.sum_stabz = de(S.st.abz); out.sum_netto = de(S.st.netto);
  const r = {S, out, sty, carry, ov: ovMap, det};
  memo.set(k, r);
  return r;
}
// Steuer-Schätzung (§ 3b EStG): DuZ für Sonntag/Feiertag/Nacht und Tagegeld steuerfrei; DuZ Samstag (und Sonntagssatz
// am 24./31.12. 12–14 Uhr bzw. Samstag vor Ostern/Pfingsten bis 20 Uhr) und Zulage wechselnde Zeiten steuerpflichtig (BFH VI R 20/16).
// Lohnsteuer genau: § 32a EStG (Tarif ab 2026) und Lohnsteuerabzug wie PAP 2026 für Beamte (keine Sozialversicherung,
// Vorsorgepauschale = Beitrag private Kranken-/Pflegeversicherung). Mehrsteuer = Steuer(Gehalt + Zulagen) − Steuer(Gehalt).
const STT = {gfb: 12348, z2: 17799, z3: 69878, z4: 277825, anp: 1230, sap: 36, eba: 4260, kfbV: 9756, kfbH: 4878, soliFg: 20350};
function estTarif(x) { x = Math.floor(x); if (x <= STT.gfb) return 0;
  if (x <= STT.z2) { const y = (x - STT.gfb) / 10000; return Math.floor((914.51 * y + 1400) * y); }
  if (x <= STT.z3) { const z = (x - STT.z2) / 10000; return Math.floor((173.10 * z + 2397) * z + 1034.87); }
  if (x <= STT.z4) return Math.floor(0.42 * x - 11135.63); return Math.floor(0.45 * x - 19470.38); }
// Steuerklasse V/VI (§ 39b Abs. 2 Satz 7 EStG, PAP „MST5-6“; Grenzwerte 2026)
const W1STKL5 = 14071, W2STKL5 = 34939, W3STKL5 = 222260;
function up56(zx) { const d = (estTarif(zx * 1.25) - estTarif(zx * 0.75)) * 2, mist = Math.floor(zx * 0.14); return Math.max(d, mist); }
function mst56(zzx) {
  zzx = Math.floor(zzx);
  if (zzx > W2STKL5) { let st = up56(W2STKL5);
    if (zzx > W3STKL5) { st = Math.floor(st + (W3STKL5 - W2STKL5) * 0.42); return Math.floor(st + (zzx - W3STKL5) * 0.45); }
    return Math.floor(st + (zzx - W2STKL5) * 0.42); }
  let st = up56(zzx);
  if (zzx > W1STKL5) { const vergl = st, hoch = Math.floor(up56(W1STKL5) + (zzx - W1STKL5) * 0.42); st = Math.min(hoch, vergl); }
  return st;
}
function lstJahr(jl, P, mitKfb) {
  const kl = P.kl; let abz = (kl === 6 ? 0 : STT.anp + STT.sap) + (kl === 6 ? 0 : Math.ceil(P.vsp * 12)); if (kl === 2) abz += STT.eba;
  const kfb = mitKfb && kl <= 4 ? P.zkf * (kl === 4 ? STT.kfbH : STT.kfbV) : 0;
  const zve = Math.max(0, jl - abz - kfb);
  return kl === 3 ? 2 * estTarif(zve / 2) : kl >= 5 ? mst56(zve) : estTarif(zve);
}
function lstMonat(lohn, P) {
  const j = Math.max(0, lohn - (P.fb || 0)) * 12, fk = P.kl === 4 && P.faktor > 0 && P.faktor < 1 ? P.faktor : 1, f = v => Math.floor(v * 100 / 12) / 100;
  const bmg = Math.floor(lstJahr(j, P, true) * fk), fg = P.kl === 3 ? 2 * STT.soliFg : STT.soliFg;
  return {lst: f(Math.floor(lstJahr(j, P, false) * fk)), kist: P.kist ? f(bmg * P.kistLand / 100) : 0, soli: f(bmg <= fg ? 0 : Math.min(bmg * 0.055, (bmg - fg) * 0.119))};
}
// PKV-Beitrag (Vorsorgepauschale) aus Steuerbrutto und Lohnsteuer der Bezügemitteilung zurückrechnen
function pkvAusLst(lohn, lst, P) {
  let lo = 0, hi = 3000; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (lstMonat(lohn, Object.assign({}, P, {vsp: mid})).lst > lst) lo = mid; else hi = mid; }
  return Math.round((lo + hi) / 2 * 100) / 100;
}
// Besoldung: alle Beträge trägt man selbst ein (⚙︎ Besoldung), je Zeile mit Ja/Nein – keine eingebaute Tabelle,
// damit nach einer Besoldungsanpassung kein App-Update nötig ist.
function besoldung(y, m) {
  if (setting("set_bes") !== "Ja") return null;
  const g = n => { const v = num(setting(n)); return isNaN(v) ? 0 : v; };
  const z = [], add = (l, kz, v) => { v = r2(v); if (Math.abs(v) > 0.004) z.push({l, kz, betrag: v}); };
  const gr = String(setting("set_besgr") || "").trim();
  add("Grundgehalt" + (gr ? " " + gr : ""), "pfl", g("set_gg"));
  if (setting("set_amtz") === "Ja") add("Amtszulage", "pfl", g("set_az"));
  if (setting("set_fzverh") === "Ja") add("Familienzuschlag verheiratet", "pfl", g("set_fz1"));
  if (setting("set_fzk") === "Ja") add("Familienzuschlag Kinder", "pfl", g("set_fzkb"));
  if (setting("set_polz") === "Ja") add("Polizeizulage", "pfl", g("set_pz"));
  { const h = hrZuschlag(y, m); if (h) add("Zuschlag § 7a BBesG (" + nf(h.p) + " %)", "pfl", h.betrag); }
  if (setting("set_vlj") === "Ja") add("Vermögenswirksame Leistungen (Arbeitgeber)", "pfl", g("set_vlag"));
  add("Weitere steuerpflichtige Bezüge", "pfl", g("set_bpfl")); add("Weitere steuerfreie Bezüge", "frei", g("set_bfrei"));
  const pfl = z.filter(x => x.kz === "pfl").reduce((a, x) => a + x.betrag, 0), frei = z.filter(x => x.kz === "frei").reduce((a, x) => a + x.betrag, 0);
  return {zeilen: z, pfl, frei, brutto: pfl + frei, sonst: g("set_sonstabz"), gr};
}
// Zuschlag § 7a BBesG für Monat y/m (ohne Monat: angezeigter Monat); null = nicht aktiv
function hrZuschlag(y, m) {
  if (setting("set_hr") !== "Ja") return null;
  if (y == null) { y = cur.y; m = cur.m; }
  const k = y * 100 + m, mon = s => { const x = /^(\d{4})-(\d{2})/.exec(s || ""); return x ? +x[1] * 100 + +x[2] : null; };
  const ab = mon(setting("set_hrab")), bis = mon(setting("set_hrbis"));
  if (ab === null || k < ab || (bis !== null && k > bis)) return null;
  let p = num(setting("set_hrsatz")); if (isNaN(p)) p = 10; if (setting("set_hr2") === "Ja") p += 5;
  const gg = num(setting("set_gg")); if (!(gg > 0)) return null;
  return {p, betrag: r2(gg * p / 100)};
}
function stSaetze(y, m) {
  const g = n => { const v = num(setting(n)); return isNaN(v) ? num(DEFAULTS[n]) : v; };
  const kl = ["I", "II", "III", "IV", "V", "VI"].indexOf(setting("set_stkl")) + 1;
  const Q = {lst: g("set_lst"), kist: setting("set_kist") === "Ja" ? g("set_kistsatz") : 0, soli: g("set_soli"), dwzFrei: setting("set_dwzfrei") === "Ja", genau: false};
  const B = besoldung(y, m), lohnIn = B ? B.pfl : num(setting("set_stbrutto"));
  Q.bes = B;
  Q.fehlt = setting("set_stmodus") === "Genau" ? (kl < 1 ? "Steuerklasse fehlt" : !(lohnIn > 0) ? "Für die genaue Rechnung fehlt dein Steuerbrutto (oder Besoldung) unter ⚙︎" : "") : "";
  if (setting("set_stmodus") === "Genau" && kl >= 1 && kl <= 6 && lohnIn > 0) {
    const P = {kl, zkf: g("set_kfb") || 0, kist: setting("set_kist") === "Ja", kistLand: g("set_kistland"), vsp: 0, faktor: g("set_faktor") || 0, fb: g("set_stfb") || 0};
    const lohn = lohnIn, pk = num(setting("set_pkv")), ref = num(setting("set_lstref"));
    P.vsp = !isNaN(pk) ? pk : (!isNaN(ref) && lohn > 0 ? pkvAusLst(lohn, ref, P) : 0);
    const b = lstMonat(lohn, P), d = lstMonat(lohn + 100, P);
    Object.assign(Q, {genau: true, P, lohn, basis: b, pkvAuto: isNaN(pk), lst: d.lst - b.lst, kist: b.lst ? 0 : 0, gl: (d.lst - b.lst), gk: (d.kist - b.kist), gs: (d.soli - b.soli)});
  }
  return Q;
}
function stAbzug(pfl, Q) {
  if (Q.genau) { const a = Q.basis, b = lstMonat(Q.lohn + pfl, Q.P); return {lst: b.lst - a.lst, kist: b.kist - a.kist, soli: b.soli - a.soli}; }
  const lst = pfl * Q.lst / 100; return {lst, kist: lst * Q.kist / 100, soli: lst * Q.soli / 100};
}
function steuerMonat(S, det, y, m) {
  const Q = stSaetze(y, m), set = S.set;
  let saH = 0, sfP = 0; Object.keys(det).forEach(t => { saH += det[t].sa || 0; sfP += det[t].sfPfl || 0; });
  const duzPfl = S.duz > 0 ? saH * set.sa + sfP * set.sf : 0, dwzPfl = Q.dwzFrei ? 0 : S.dwz;
  const hundPfl = S.hundAE && setting("set_hundst") === "steuerpflichtig" ? S.hundAE : 0;
  const pfl = duzPfl + dwzPfl + hundPfl, frei = S.gesamt - pfl, a = stAbzug(pfl, Q), abz = a.lst + a.kist + a.soli;
  return {brutto: S.gesamt, frei, pfl, duzPfl, dwzPfl, duzFrei: S.duz - duzPfl, tg: S.tg, lst: a.lst, kist: a.kist, soli: a.soli, abz, netto: S.gesamt - abz, Q};
}
// Text für Erläuterungen: wie die Abzüge gerechnet werden
function stText(Q, kurz) {
  if (Q.genau) return "Genau nach Lohnsteuer-Formel, Tarif 2026 (Steuerklasse " + ["I", "II", "III", "IV", "V", "VI"][Q.P.kl - 1] + ", " + nf(Q.P.zkf) + " Kinderfreibeträge, Steuerbrutto Gehalt " + de(Q.lohn) + " €" + (Q.bes ? " aus Besoldung" : "") + (kurz ? "" : ", PKV " + de(Q.P.vsp) + " €" + (Q.pkvAuto ? " aus deiner Lohnsteuer ermittelt" : "")) + "). Grenzsteuersatz ca. " + nf(Math.round(Q.gl * 10) / 10) + " %, KiSt " + nf(Q.P.kist ? Q.P.kistLand : 0) + " %";
  return (Q.fehlt ? Q.fehlt + ". " : "") + "Schätzung: Lohnsteuer " + nf(Q.lst) + " % vom Steuerbrutto, KiSt " + nf(Q.kist) + " % der Lohnsteuer, Soli " + nf(Q.soli) + " %";
}
// Monatsabrechnung der Zulagen, gegliedert wie die Bezügemitteilung (Zulagen / Bruttosummen / gesetzliche Abzüge / Netto)
function abrechnung(S, det) {
  const set = S.set, st = S.st, Q = st.Q, an = S.duz > 0;
  let sf = 0, sa = 0, nd = 0, sfP = 0; Object.keys(det).forEach(t => { const r = det[t]; sf += r.sf || 0; sa += r.sa || 0; nd += r.nd || 0; sfP += r.sfPfl || 0; });
  const z = [];
  const add = (l, kz, anz, einh, satz, betrag) => { if (Math.abs(betrag) > 0.004 || anz > 0.004) z.push({l, kz, anz, einh, satz, betrag}); };
  add("DuZ Sonn-/Feiertag", "frei", sf - sfP, "Std.", set.sf, an ? (sf - sfP) * set.sf : 0);
  add("DuZ Sonntagssatz (24./31.12. 12–14, Sa vor Ostern/Pfingsten)", "pfl", sfP, "Std.", set.sf, an ? sfP * set.sf : 0);
  add("DuZ Samstag", "pfl", sa, "Std.", set.sa, an ? sa * set.sa : 0);
  add("DuZ Nacht", "frei", nd, "Std.", set.nacht, an ? nd * set.nacht : 0);
  z.forEach(r => { r.betrag = r2(r.betrag); r.duz = true; }); // je Lohnart kaufmännisch gerundet (wie Bezügemitteilung)
  const duzSum = z.reduce((a, r) => a + r.betrag, 0);
  if (an && Math.abs(duzSum - S.duz) > 0.004 && z.length) z[z.length - 1].betrag += S.duz - duzSum; // Rundung wie Monatsblatt
  const kzW = Q.dwzFrei ? "frei" : "pfl";
  if (S.dwz > 0.004) {
    const okw = set.dwzAn && S.ok, basis = set.nVor + (S.ok ? S.nacht : 0), maxStd = set.dwzSatz > 0 ? set.dwzMax / set.dwzSatz : 0, bez = set.dwzAn ? Math.min(basis, maxStd) : 0;
    const grund = r2(bez * set.dwzSatz), erh = okw ? r2(S.n06 * set.dwzErh) : 0, zus = okw && S.we >= 3 ? set.dwzZus : 0;
    add("Zulage wechs. Zeiten – Grundbetrag", kzW, bez, "Std.", set.dwzSatz, grund);
    add("Zulage wechs. Zeiten – Erhöhung 0–6 Uhr", kzW, okw ? S.n06 : 0, "Std.", set.dwzErh, erh);
    add("Zulage wechs. Zeiten – Zuschlag Sa/So/Ft", kzW, zus ? 1 : 0, "pausch.", set.dwzZus, zus);
    const d = S.dwz - grund - erh - zus; if (Math.abs(d) > 0.004) z[z.length - 1].betrag += d;
  }
  add("Tagegeld (§ 3 Nr. 13 EStG)", "frei", S.tgTage, "Tage", set.tgSatz, S.tg); if (z.length && z[z.length - 1].l.startsWith("Tagegeld")) z[z.length - 1].tg = true;
  if (S.hundAE) add("Aufwandsentschädigung Diensthund (" + setting("set_hundort") + ")", setting("set_hundst") === "steuerpflichtig" ? "pfl" : "frei", 1, "Monat", S.hundAE, S.hundAE);
  return {zeilen: z, brutto: st.brutto, frei: st.frei, pfl: st.pfl, lst: st.lst, kist: st.kist, soli: st.soli, abz: st.abz, netto: st.netto, Q,
    // 1.58: Tagegeld wird gesondert gezahlt → Zulagen ohne Tagegeld + Tagegeld = Gesamtbetrag (Tagegeld ist steuerfrei)
    tg: S.tg, tgTage: S.tgTage, tgSatz: set.tgSatz, zeilenO: z.filter(r => !r.tg), bruttoO: st.brutto - S.tg, freiO: st.frei - S.tg, nettoO: st.netto - S.tg,
    duzUnter: !an && (sf + sa + nd) > 0};
}
// 2.12: Zulagen für die Monatsabrechnung (Gehaltsrechner). DuZ wird einen Monat später gezahlt
// (DuZ Januar mit der Februar-Besoldung) → DuZ-Zeilen aus dem Vormonat, alle anderen Zulagen aus dem Monat selbst.
function abrGehalt(y, m) {
  const c = calcMonth(y, m), A = abrechnung(c.S, c.det);
  if (setting("set_duzvers") === "gleicher Monat") return A;
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  let P = null; try { const p = calcMonth(py, pm); P = abrechnung(p.S, p.det); } catch (e) { console.error(e); }
  const vm = " (aus " + MONATE_ANZ[pm - 1] + " " + py + ")";
  const zeilen = (P ? P.zeilen.filter(r => r.duz).map(r => Object.assign({}, r, {l: r.l + vm})) : []).concat(A.zeilen.filter(r => !r.duz));
  const s = k => r2(zeilen.filter(r => !k || r.kz === k).reduce((a, r) => a + r.betrag, 0));
  return Object.assign({}, A, {zeilen, brutto: s(), pfl: s("pfl"), frei: s("frei"), versatz: MONATE_ANZ[pm - 1] + " " + py});
}
// Gehalt + Zulagen des Monats (nur wenn Besoldung eingeschaltet und Rechenart Genau)
function gesamtAbr(A) {
  const Q = A.Q, B = Q.bes; if (!B || !Q.genau) return null;
  const pfl = B.pfl + A.pfl, b = lstMonat(pfl, Q.P), brutto = B.brutto + A.brutto, abz = b.lst + b.kist + b.soli, netto = brutto - abz;
  return {B, brutto, pfl, frei: brutto - pfl, lst: b.lst, kist: b.kist, soli: b.soli, abz, netto, sonst: B.sonst, aus: netto - B.sonst, gehaltNetto: B.brutto - Q.basis.lst - Q.basis.kist - Q.basis.soli};
}
function gesamtHtml(A) {
  const G = gesamtAbr(A); if (!G) return "";
  const td = (v, o = "") => `<td style="padding:4px 5px;text-align:right;border-bottom:1px solid var(--line);${o}">${v}</td>`;
  const tl = (v, o = "") => `<td style="padding:4px 5px;text-align:left;border-bottom:1px solid var(--line);${o}">${v}</td>`;
  const sec = l => `<tr><td colspan="3" style="padding:8px 5px 4px;font-weight:700;color:var(--navy2);border-bottom:2px solid var(--navy2)">${l}</td></tr>`;
  const B = "font-weight:700;", kz = k => k === "frei" ? `<span style="color:var(--ok)">frei</span>` : `<span style="color:var(--bad)">pflichtig</span>`;
  const row = (l, k, v, o = "") => `<tr>${tl(esc(l), o)}${td(k ? kz(k) : "", "text-align:center;" + o)}${td(de(v), B + o)}</tr>`;
  let h = `<div class="hs"><table style="border-collapse:collapse;font-size:12.5px;width:100%">` + sec("Bezügebestandteile");
  h += G.B.zeilen.map(r => row(r.l, r.kz, r.betrag)).join("") + sec(A.versatz ? "Zulagen (DuZ aus " + A.versatz + ")" : "Zulagen dieses Monats") + (A.zeilen.length ? A.zeilen.map(r => row(r.l, r.kz, r.betrag)).join("") : row("keine", "", 0));
  h += sec("Bruttosummen") + row("Gesamtbrutto", "", G.brutto, "background:var(--hl);") + row("Steuerbrutto", "", G.pfl);
  h += sec("Gesetzliche Abzüge") + row("Lohnsteuer", "", -G.lst) + row("Kirchensteuer", "", -G.kist) + row("Solidaritätszuschlag", "", -G.soli);
  h += sec("Netto") + row("Gesetzliches Netto", "", G.netto, "background:var(--hl);") + (G.sonst ? row("Sonstige Abzüge (⚙︎)", "", -G.sonst) : "") + row("Auszahlung", "", G.aus, "background:#1f3864;color:#fff;") + `</table></div>`;
  h += `<p class="note">Gehalt allein netto: ${de(G.gehaltNetto)} € · durch die Zulagen mehr: ${de(G.netto - G.gehaltNetto)} €.${A.versatz ? " Die DuZ aus " + A.versatz + " ist hier schon eingerechnet (Zahlung einen Monat später, ⚙︎ „DuZ in der Monatsabrechnung“)." : ""} Die private Krankenversicherung zahlst du selbst, sie ist hier nicht abgezogen. Im Dezember kann die Lohnsteuer durch den Jahresausgleich etwas niedriger sein.</p>`;
  return h;
}
function abrechnungHtml(A) {
  const td = (v, o = "") => `<td style="padding:5px 4px;text-align:right;border-bottom:1px solid var(--line);vertical-align:top;${o}">${v}</td>`;
  const tl = (v, o = "") => `<td style="padding:5px 4px;text-align:left;border-bottom:1px solid var(--line);${o}">${v}</td>`;
  const th = (v, o = "") => `<th style="padding:5px 4px;font-weight:700;background:#1f3864;color:#fff;text-align:right;${o}">${v}</th>`;
  const sec = l => `<tr><td colspan="3" style="padding:10px 4px 4px;font-weight:700;color:var(--navy2);border-bottom:2px solid var(--navy2)">${l}</td></tr>`;
  const B = "font-weight:700;", kz = k => k === "frei" ? `<span style="color:var(--ok)">frei</span>` : `<span style="color:var(--bad)">pflichtig</span>`;
  const sum = (l, v, o = "") => `<tr>${tl(l, B + o)}<td style="border-bottom:1px solid var(--line);${o}"></td>${td(de(v) + " €", B + "white-space:nowrap;" + o)}</tr>`;
  let h = `<table style="border-collapse:collapse;font-size:14px;width:100%;table-layout:fixed">
  <colgroup><col><col style="width:68px"><col style="width:92px"></colgroup>
  <tr>${th("Zulage", "text-align:left")}${th("Steuer", "text-align:center")}${th("Betrag €")}</tr>` + sec("Zeitbezüge und Zulagen");
  h += A.zeilenO.length ? A.zeilenO.map(r => `<tr>${tl(esc(r.l) + `<div style="font-size:12px;color:var(--mute)">${de(r.anz)} ${r.einh} × ${de(r.satz)} €</div>`)}${td(kz(r.kz), "text-align:center")}${td(de(r.betrag), B)}</tr>`).join("")
    : `<tr>${tl("keine Zulagen in diesem Monat", "color:var(--mute)")}<td colspan="2" style="border-bottom:1px solid var(--line)"></td></tr>`;
  h += sec("Bruttosummen (ohne Tagegeld)") + sum("Zulagen brutto", A.bruttoO, "background:var(--hl);") + sum("davon steuerfrei", A.freiO) + sum("Steuerbrutto (steuerpflichtig)", A.pfl);
  h += sec("Gesetzliche Abzüge" + (A.Q.genau ? "" : " (Schätzung)")) + sum("Lohnsteuer" + (A.Q.genau ? "" : " (" + nf(A.Q.lst) + " % vom Steuerbrutto)"), -A.lst) +
    sum("Kirchensteuer" + (A.Q.genau ? "" : " (" + nf(A.Q.kist) + " % der Lohnsteuer)"), -A.kist) + sum("Solidaritätszuschlag" + (A.Q.genau ? "" : " (" + nf(A.Q.soli) + " %)"), -A.soli) + sum("Abzüge gesamt", -A.abz);
  h += sec("Auszahlung") + sum("Zulagen netto (ohne Tagegeld)", A.nettoO, "background:var(--hl);") +
    sum("+ Tagegeld (wird gesondert gezahlt)" + `<div style="font-size:12px;color:var(--mute);font-weight:400">${A.tgTage} Tage × ${de(A.tgSatz)} €, steuerfrei</div>`, A.tg) +
    sum("= Gesamtbetrag Zulagen", A.netto, "background:#1f3864;color:#fff;") + `</table>`;
  h += `<p class="note">Steuerfrei: DuZ Sonntag/Feiertag/Nacht (§ 3b EStG) und Tagegeld. Steuerpflichtig: DuZ Samstag${A.Q.dwzFrei ? "" : " und Zulage wechselnde Zeiten (BFH VI R 20/16)"}. ${esc(stText(A.Q))}. Ändern unter ⚙︎ „Steuer auf Zulagen“. Keine Sozialversicherung (Beamte). Verbindlich ist die Bezügemitteilung.${A.duzUnter ? " DuZ nicht über der Mindeststundenzahl, darum 0 €." : ""}</p>`;
  return h;
}
// Überträge wie in der Excel: Januar aus „Überträge aus dem Vorjahr“ (leer = automatisch aus dem Dezember davor,
// falls das Vorjahr in der App steht), jeder weitere Monat aus dem Vormonat – auch über leere Monate hinweg.
// Ein von Hand eingetragener Monatswert ersetzt den automatischen (wie Excel „Überstunden-Stand am Monatsanfang“).
function yearHasData(y) { for (let m = 1; m <= 12; m++) if (hasData(state.months[mkey(y, m)])) return true; return false; }
function isSet(v) { return v !== undefined && v !== null && String(v).trim() !== "" && !isNaN(num(v)); }
function yearIn(y, depth) {
  const k = "VJ" + y; if (memo.has(k)) return memo.get(k);
  const Y = state.years[y] || {};
  let auto = {ue: 0, nvor: 0, zu1: 0, zu2: 0, rest: 0, zuvj: 0, fvj: 0}, src = false;
  if ((depth || 0) < 2000 && yearHasData(y - 1)) {
    const p = calcMonth(y - 1, 12, depth).S, yr = calcYear(y - 1, depth);
    auto = {ue: p.ueber, nvor: p.nUeb, zu1: yr.zu.up ? 0 : p.zuUeb, zu2: yr.zu.t29, rest: yr.rest, zuvj: yr.zu.t28, fvj: fBilanz(y - 1, 12, depth)}; // § 12 Abs. 4: angerechnete Abs.-1-Stunden sind verbraucht
    src = true;
  }
  const pick = n => isSet(Y[n]) ? num(Y[n]) : auto[n];
  const r = {ue: pick("ue"), nvor: pick("nvor"), zu1: pick("zu1"), zu2: pick("zu2"), rest: pick("rest"), zuvj: pick("zuvj"), fvj: pick("fvj"), auto, src};
  memo.set(k, r); return r;
}
// F-Tage: für jeden Dienst an einem Wochenendtag (Sa/So, auf Wunsch auch Feiertag) ist ein F-Tag zu nehmen
const F_ARTEN = ["", "Dienst", "AD", "B", "Mobiles Arbeiten"];
function fMonat(y, m, depth) {
  const {S, out} = calcMonth(y, m, depth), md = monthData(y, m), mitFt = setting("set_fwe") === "Sa, So und Feiertage";
  let we = 0; const tage = [];
  for (let t = 1; t <= S.tage; t++) {
    const d = md.days[t] || {}, hasT = (d.b1 && d.e1) || (d.b2 && d.e2); if (!hasT || !(F_ARTEN.includes(d.art || "") || isKrPlan(d))) continue;
    const dow = new Date(y, m - 1, t).getDay();
    if (dow === 0 || dow === 6 || (mitFt && out["r" + t + "_feiertag"])) { we++; tage.push(t); }
  }
  return {we, f: S.f, tage};
}
function fBilanz(y, m, depth) { let b = yearIn(y, depth).fvj || 0; for (let i = 1; i <= m; i++) { const x = fMonat(y, i, depth); b += x.we - x.f; } return b; }
function fText(b) { return Math.abs(b) < 1e-9 ? "ausgeglichen ✔" : b > 0 ? "noch " + nf(b) + " F-Tag" + (b === 1 ? "" : "e") + " offen" : nf(-b) + " F-Tag" + (b === -1 ? "" : "e") + " mehr genommen"; }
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
    n06: sum(S => S.n06), duz: sum(S => S.duz), st: ["brutto", "frei", "pfl", "duzPfl", "dwzPfl", "duzFrei", "tg", "lst", "kist", "soli", "abz", "netto"].reduce((o, k) => (o[k] = sum(S => S.st[k]), o), {Q: stSaetze()}), tg: sum(S => S.tg), tgTage: sum(S => S.tgTage), dwz: sum(S => S.dwz), gesamt: sum(S => S.gesamt),
    krank: sum(S => S.krank), da: sum(S => S.da), f: sum(S => S.f), pause: sum(S => S.pauseAnr), erfuellt: ms.filter(x => x.S.ok).length,
    urlaub, anspruch: g("set_urlaub"), rest: stand, restEr: erSt, restZu: zuSt, konto, letzterEintrag,
    zu: {halb, t25, ag, t26, t27, t28, t29, af, up, a4: R0.a4, T2: last.T2, P: last.P, extra, n2, maxT, zuW}, tm, tmOffen: tm.reduce((a, x) => a + x.offen, 0)};
  memo.set(k, r); return r;
}
function tg(x) { return nf(x) + (Math.abs(x) === 1 ? " Tag" : " Tage"); }
function nf(x) { const r = r2(x); return Number.isInteger(r) ? String(r).replace("-", "−") : de(r).replace("-", "−"); }
function rnd(x) { return r2(x || 0); }
const de = (x, d = 2) => r2(x).toFixed(d).replace(".", ",");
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
// ---------- Schulferien (dezent im Monat, Schalter set_ferien) – Stand KMK/Länder, ohne Gewähr
// Schuljahr ab Herbst Y: Datum mit Monat ≥ 8 = Jahr Y, sonst Y+1; Sommerferien immer Y+1
const FERIEN_ROH = {
  2025: { // Schuljahr 2025/26 (KMK, Stand 2025) – vorher fehlte es: Januar bis September 2026 hatten keine Ferien
    BW: "H 27.10-30.10, 31.10; W 22.12-05.01; O 30.03-11.04; P 26.05-05.06; S 30.07-12.09",
    BY: "H 03.11-07.11; W 22.12-05.01; Wi 16.02-20.02; O 30.03-10.04; P 26.05-05.06; S 03.08-14.09",
    BE: "H 20.10-01.11; W 22.12-02.01; Wi 02.02-07.02; O 30.03-10.04; P 15.05, 26.05; S 09.07-22.08",
    BB: "H 20.10-01.11; W 22.12-02.01; Wi 02.02-07.02; O 30.03-10.04; P 26.05; S 09.07-22.08",
    HB: "H 13.10-25.10; W 22.12-05.01; Wi 02.02-03.02; O 23.03-07.04; P 15.05, 26.05; S 02.07-12.08",
    HH: "H 20.10-31.10; W 17.12-02.01; Wi 30.01; O 02.03-13.03; P 11.05-15.05; S 09.07-19.08",
    HE: "H 06.10-18.10; W 22.12-10.01; O 30.03-10.04; S 29.06-07.08",
    MV: "H 02.10, 20.10-24.10, 03.11; W 20.12-03.01; Wi 09.02-20.02; O 30.03-08.04; P 15.05, 22.05-26.05; S 13.07-22.08",
    NI: "H 13.10-25.10; W 22.12-05.01; Wi 02.02-03.02; O 23.03-07.04; P 15.05, 26.05; S 02.07-12.08",
    NW: "H 13.10-25.10; W 22.12-06.01; O 30.03-11.04; P 26.05; S 20.07-01.09",
    RP: "H 13.10-24.10; W 22.12-07.01; O 30.03-10.04; S 29.06-07.08",
    SL: "H 13.10-24.10; W 22.12-02.01; Wi 16.02-20.02; O 07.04-17.04; S 29.06-07.08",
    SN: "H 06.10-18.10; W 22.12-02.01; Wi 09.02-21.02; O 03.04-10.04; P 15.05; S 04.07-14.08",
    ST: "H 13.10-25.10; W 22.12-05.01; Wi 31.01-06.02; O 30.03-04.04; P 26.05-29.05; S 04.07-14.08",
    SH: "H 20.10-30.10; W 19.12-06.01; O 26.03-10.04; P 15.05; S 04.07-15.08",
    TH: "H 06.10-18.10; W 22.12-03.01; Wi 16.02-21.02; O 07.04-17.04; P 15.05; S 04.07-14.08"
  },
  2026: {
    BW: "H 26.10-31.10; W 23.12-09.01; O 25.03, 30.03-03.04; P 18.05-29.05; S 29.07-11.09",
    BY: "H 02.11-06.11; W 24.12-08.01; Wi 08.02-12.02; O 22.03-02.04; P 18.05-28.05; S 02.08-13.09",
    BE: "H 19.10-31.10; W 23.12-02.01; Wi 01.02-06.02; O 22.03-02.04; P 07.05, 18.05-19.05; S 01.07-14.08",
    BB: "H 19.10-30.10; W 23.12-02.01; Wi 01.02-06.02; O 22.03-03.04; P 18.05; S 01.07-14.08",
    HB: "H 12.10-24.10; W 23.12-09.01; Wi 01.02-02.02; O 22.03-03.04; P 07.05, 18.05; S 08.07-18.08",
    HH: "H 19.10-30.10; W 21.12-01.01; Wi 29.01; O 01.03-12.03; P 07.05-14.05; S 01.07-11.08",
    HE: "H 05.10-17.10; W 23.12-12.01; O 22.03-02.04; S 28.06-06.08",
    MV: "H 15.10-24.10; W 21.12-02.01; Wi 08.02-19.02; O 24.03-02.04; P 07.05, 14.05-18.05; S 05.07-14.08",
    NI: "H 12.10-24.10; W 23.12-09.01; Wi 01.02-02.02; O 22.03-03.04; P 07.05, 18.05; S 08.07-18.08",
    NW: "H 17.10-31.10; W 23.12-06.01; O 22.03-03.04; P 18.05; S 19.07-31.08",
    RP: "H 05.10-16.10; W 23.12-08.01; O 22.03-02.04; S 28.06-06.08",
    SL: "H 05.10-16.10; W 21.12-31.12; Wi 08.02-12.02; O 30.03-09.04; S 28.06-06.08",
    SN: "H 12.10-24.10; W 23.12-02.01; Wi 08.02-19.02; O 26.03-02.04; P 07.05, 15.05-18.05; S 10.07-20.08",
    ST: "H 19.10-30.10; W 21.12-02.01; Wi 01.02-06.02; O 22.03-27.03; P 15.05-22.05; S 10.07-20.08",
    SH: "H 12.10-24.10; W 21.12-06.01; O 30.03-10.04; P 07.05; S 03.07-14.08",
    TH: "H 12.10-24.10; W 23.12-02.01; Wi 01.02-06.02; O 22.03-03.04; P 07.05; S 10.07-20.08"
  },
  2027: {
    BW: "H 02.11-06.11; W 23.12-08.01; O 13.04, 18.04-22.04; P 06.06-17.06; S 27.07-09.09",
    BY: "H 02.11-05.11; W 24.12-07.01; Wi 28.02-03.03; O 10.04-21.04; P 06.06-16.06; S 31.07-11.09",
    BE: "H 11.10-23.10; W 22.12-31.12; Wi 31.01-05.02; O 10.04-22.04; P 26.05, 01.06-02.06; S 01.07-12.08",
    BB: "H 11.10-23.10; W 23.12-31.12; Wi 31.01-05.02; O 10.04-22.04; P 26.05; S 29.06-12.08",
    HB: "H 18.10-30.10; W 23.12-08.01; Wi 31.01-01.02; O 10.04-22.04; P 26.05, 06.06; S 20.07-30.08",
    HH: "H 11.10-22.10; W 20.12-31.12; Wi 28.01; O 06.03-17.03; P 22.05-26.05; S 03.07-11.08",
    HE: "H 04.10-16.10; W 23.12-11.01; O 03.04-14.04; S 03.07-11.08",
    MV: "H 14.10-23.10; W 22.12-04.01; Wi 05.02-18.02; O 12.04-21.04; P 26.05, 02.06-06.06; S 26.06-05.08",
    NI: "H 16.10-30.10; W 23.12-08.01; Wi 31.01-01.02; O 10.04-22.04; P 26.05, 06.06; S 20.07-30.08",
    NW: "H 23.10-06.11; W 24.12-08.01; O 10.04-22.04; S 10.07-22.08",
    RP: "H 04.10-15.10; W 23.12-07.01; O 10.04-21.04; S 03.07-11.08",
    SL: "H 04.10-15.10; W 20.12-31.12; Wi 21.02-29.02; O 12.04-21.04; S 03.07-11.08",
    SN: "H 11.10-23.10; W 23.12-01.01; Wi 14.02-26.02; O 14.04-22.04; P 26.05; S 22.07-01.09",
    ST: "H 18.10-23.10; W 20.12-31.12; Wi 07.02-12.02; O 10.04-22.04; P 03.06-10.06; S 22.07-01.09",
    SH: "H 11.10-23.10; W 23.12-08.01; Wi 31.01; O 03.04-15.04; P 26.05; S 24.06-04.08",
    TH: "H 09.10-23.10; W 23.12-31.12; Wi 07.02-12.02; O 03.04-15.04; P 26.05; S 22.07-01.09"
  },
  2028: { // Schuljahr 2028/29 (KMK, Stand 09.10.2025)
    BW: "H 30.10-03.11; W 23.12-05.01; O 26.03-07.04; P 22.05-01.06; S 26.07-08.09",
    BY: "H 30.10-03.11; W 23.12-05.01; Wi 12.02-16.02; O 26.03-06.04; P 22.05-01.06; S 30.07-10.09",
    BE: "H 02.10-14.10; W 22.12-02.01; Wi 29.01-03.02; O 09.03, 26.03-06.04; P 30.04, 11.05, 22.05-25.05; S 01.07-11.08",
    BB: "H 02.10-14.10; W 22.12-02.01; Wi 29.01-03.02; O 26.03-06.04; P 22.05; S 28.06-11.08",
    HB: "H 02.10, 23.10-04.11; W 27.12-06.01; Wi 01.02-02.02; O 19.03-03.04; P 30.04, 11.05, 22.05; S 19.07-29.08",
    HH: "H 02.10-13.10, 30.10; W 18.12-29.12; Wi 02.02; O 05.03-16.03; P 11.05-18.05; S 02.07-10.08",
    HE: "H 09.10-20.10; W 27.12-12.01; O 29.03-13.04; S 16.07-24.08",
    MV: "H 02.10, 23.10-28.10, 30.10; W 22.12-02.01; Wi 05.02-16.02; O 09.03, 28.03-06.04; P 30.04, 11.05, 18.05-22.05; S 18.06-28.07",
    NI: "H 02.10, 23.10-04.11; W 27.12-06.01; Wi 01.02-02.02; O 19.03-03.04; P 30.04, 11.05, 22.05; S 19.07-29.08",
    NW: "H 23.10-04.11; W 21.12-05.01; O 26.03-07.04; P 22.05; S 02.07-14.08",
    RP: "H 09.10-20.10; W 21.12-08.01; O 26.03-06.04; S 16.07-24.08",
    SL: "H 09.10-20.10; W 20.12-02.01; Wi 12.02-16.02; O 26.03-06.04; P 22.05-25.05; S 16.07-24.08",
    SN: "H 23.10-03.11; W 23.12-03.01; Wi 05.02-16.02; O 29.03-06.04; P 11.05, 19.05-22.05; S 21.07-31.08",
    ST: "H 02.10, 30.10-03.11; W 21.12-02.01; Wi 05.02-10.02; O 26.03-31.03; P 30.04, 11.05-25.05; S 21.07-31.08",
    SH: "H 16.10-30.10; W 21.12-05.01; O 23.03-06.04; P 11.05; S 23.06-03.08",
    TH: "H 23.10-03.11; W 23.12-05.01; Wi 12.02-17.02; O 26.03-07.04; P 11.05; S 21.07-31.08"
  }
};
const FERIEN_NAME = {H: "Herbstferien", W: "Weihnachtsferien", Wi: "Winterferien", O: "Osterferien", P: "Pfingstferien", S: "Sommerferien"};
let ferienMemo = {};
function ferienListe(bl) {
  onlMemoCheck(); if (ferienMemo[bl]) return ferienMemo[bl];
  const L = [];
  for (const y0 of Object.keys(FERIEN_ROH)) {
    const Y = +y0, roh = FERIEN_ROH[y0][bl]; if (!roh) continue;
    roh.split(";").forEach(teil => {
      const [k, rest] = teil.trim().split(/\s+(.+)/);
      rest.split(",").forEach(r => {
        const [a, b] = r.trim().split("-"), mk = s => { const [dd, mm] = s.split(".").map(Number); return new Date(k === "S" || mm < 8 ? Y + 1 : Y, mm - 1, dd); };
        L.push({von: mk(a), bis: mk(b || a), name: FERIEN_NAME[k]});
      });
    });
  }
  return (ferienMemo[bl] = ferienMisch(bl, L));
}
function ferienTag(y, m, t) {
  if (setting("set_ferien") !== "Ja") return null;
  const bl = LAENDER[setting("set_bl")] || "RP", d = new Date(y, m - 1, t);
  const f = ferienListe(bl).find(x => d >= x.von && d <= x.bis);
  if (!f) return null;
  return {name: f.name, erster: +d === +f.von, letzter: +d === +f.bis};
}
function render() {
  const {S, out, sty, carry, det} = calcMonth(cur.y, cur.m);
  $("mName").textContent = MONATE_ANZ[cur.m - 1] + " " + cur.y;
  $("mSub").textContent = setting("name") ? setting("name") : "Arbeitszeit · Monat wählen";
  const daSp = daSpaeter(cur.y, cur.m), ueJ = S.ueber - daSp.std;
  const ue = $("kUeber"); ue.textContent = deS(ueJ) + " Std.";
  ue.classList.toggle("warn", ueJ > S.set.warn);
  $("kUeL").textContent = daSp.tage ? "Überstunden nach allem DA " + cur.y : "Überstunden gesamt";
  $("kCarry").textContent = "Übertrag aus " + (cur.m === 1 ? "Vorjahr" : MONATE_ANZ[cur.m - 2]) + " " + deS(carry.ue) + (daSp.tage ? " · später DA " + daSp.tage + " T. −" + de(daSp.std) + " (ohne: " + deS(S.ueber) + ")" : "");
  $("kSoll").textContent = de(S.soll); $("kIst").textContent = de(S.ist);
  const ks = $("kSaldo"); ks.textContent = deS(S.saldo); ks.className = S.saldo > 0.004 ? "pos" : S.saldo < -0.004 ? "neg" : "";
  { const yrA = calcYear(cur.y, 0, cur.m), yrJ = calcYear(cur.y, 0, 12), fb = fBilanz(cur.y, cur.m), vj = vorjahrRest(yrA, cur.m), vjJ = vorjahrRest(yrJ, 12), pOk = S.paare >= S.set.paare;
    const tile = (st, ic, l, v, sub) => `<div class="amp ${st}"${{"Dienstpaare": "paare", "F-Tage": "f"}[l] || (l.startsWith("Resturlaub") ? "url" : "") ? ` data-amp="${{"Dienstpaare": "paare", "F-Tage": "f"}[l] || "url"}" role="button" tabindex="0"` : ""}><span class="lbl"><i aria-hidden="true">${ic}</i>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
    $("kChips").innerHTML = `<div class="ampel">` +
      tile(pOk ? "g" : "r", pOk ? "✔" : "✕", "Dienstpaare", S.paare + " von " + S.set.paare, pOk ? "erfüllt" : "noch " + (S.set.paare - S.paare) + " fehlen") +
      tile(vjJ > 0 ? "y" : "g", vjJ > 0 ? "!" : "✔", "Resturlaub " + cur.y, esc(tg(yrJ.rest + ((djSonder(cur.y, 12) || {}).offen || 0))), ["ganzes Jahr, alles abgezogen", vjJ > 0 ? nf(vjJ) + " aus " + (cur.y - 1) + " verfallen 31.12." : yrJ.restZu ? "davon Zusatz " + nf(yrJ.restZu) : "", (() => { const s = djSonder(cur.y, 12); return s && s.offen ? "inkl. " + nf(s.offen) + " Sonderurlaub (Jubiläum)" : ""; })()].filter(Boolean).join(" · ")) +
      tile(Math.abs(fb) < 1e-9 ? "g" : "y", Math.abs(fb) < 1e-9 ? "✔" : "!", setting("set_fwe") === "Sa und So" ? "F-Tage" : "F-Tage", Math.abs(fb) < 1e-9 ? "ausgeglichen" : (fb > 0 ? nf(fb) + " offen" : nf(-fb) + " zu viel"), "WE/Feiertag " + fMonat(cur.y, cur.m).we + " : F " + fMonat(cur.y, cur.m).f) +
      tile("n", "€", "Zulagen", de(S.gesamt) + " €", "netto " + de(S.st.netto) + " €") +
      `</div><div class="ampx">${[["Nacht", de(S.nacht) + " Std."], ["DuZ", de(S.duz) + " €"], ["Tagegeld", de(S.tg) + " €", S.tgTage + (S.tgTage === 1 ? " Tag" : " Tage")]].map(([l, v, z]) => `<div><span>${l}</span><b>${v}</b>${z ? `<span>${z}</span>` : ""}</div>`).join("")}</div>`;
    const H2 = hinweise(yrA, vj);
    $("hinw").hidden = false; $("hinwN").textContent = H2.length || "✓"; $("hinwN").classList.toggle("ok", !H2.length);
    $("hinwL").innerHTML = H2.map(x => `<li>${x}</li>`).join("");
    $("hinwT").innerHTML = `<h4>Termine ${cur.y}</h4>` + yrA.tm.filter(t => t.soll || t.done).map(t => `<div class="tmz"><div class="tmk"><b>${esc(t.n === "Einsatztraining" ? "Einsatztraining (ETR)" : t.n)}</b><span class="${t.offen ? "" : "ok"}">${t.done} von ${nf(t.soll)}${t.offen ? " · noch " + t.offen : " ✔"}</span></div><div class="prog"><i style="width:${t.soll ? Math.min(100, t.done / t.soll * 100) : 100}%"></i></div><div class="tmd">${t.daten.length ? t.daten.map(x => `<span>${esc(x)}</span>`).join("") : "<em>noch kein Termin eingetragen</em>"}</div></div>`).join("") + `<p class="note" style="margin:6px 0 0">Gezählt wird das Feld „Termin“ an den Tagen, jedes Jahr neu. Soll pro Jahr unter ⚙︎ → Termine.</p>`;
  }
  const yr = calcYear(cur.y, 0, cur.m);
  const rows = [["Überstunden", carry.ue, S.ueber, "ue", deS], ["Nachtstd. (Zulage)", carry.nvor, S.nUeb, "nvor", de], ["Zusatzurlaub (Std.)", carry.zuvor, S.zuUeb, "zuvor", de]];
  $("uebT").innerHTML = `<span></span><span class="h">aus ${cur.m === 1 ? "Vorjahr" : MONATE_ANZ[cur.m - 2]}</span><span></span><span class="h">in ${MONATE_ANZ[cur.m % 12]}</span>` +
    rows.map(([l, a, b, k, f]) => `<span class="l">${l}</span><span class="v${carry.manual[k] ? " man" : ""}">${f(a)}</span><span class="a">→</span><span class="v">${f(b)}</span>`).join("");
  $("uebF").innerHTML = `<span>Zusatzurlaub erarbeitet ${cur.y}: <b>${tg(yr.zu.t28)}</b></span><span>diesen Monat: <b>${S.zuHalb ? "½ Tag" : "kein"}</b></span>`;
  $("planCard").hidden = !planAn();
  heuteKarte(); urlaubKarte(); bakHinweis(); ptHinweis(); pvHinweis(); if (typeof spKnopf === "function") spKnopf(); try { a11yAnwenden(); } catch (e) {}
  const md = monthData(cur.y, cur.m);
  const today = new Date(); let html = "", weZu = state.settings._wezu === "Ja", weN = 0;
  for (let t = 1; t <= S.tage; t++) {
    const p = "r" + t + "_", d = md.days[t] || {};
    if (weZu && (sty[t] === "sa" || sty[t] === "so") && !hatEintrag(d)) {
      if (sty[t] === "sa" || !html.endsWith("<!--we-->")) { let e = t; while (e + 1 <= S.tage && (sty[e + 1] === "sa" || sty[e + 1] === "so") && !hatEintrag(md.days[e + 1])) e++;
        html += `<button class="day wez" data-t="${t}"><span>${e > t ? t + ".–" + e + "." : t + "."} ${e > t ? "Wochenende" : esc(out[p + "tag"])} · frei</span></button><!--we-->`; weN++; t = e; }
      continue;
    }
    const art = d.art || "", hasT = (d.b1 && d.e1) || (d.b2 && d.e2);
    let main = "", cls = "t";
    if (hasT) {
      { const dv = mitVl(d); main = [dv.b1 && dv.e1 ? dv.b1 + "–" + dv.e1 : "", dv.b2 && dv.e2 ? dv.b2 + "–" + dv.e2 : ""].filter(Boolean).join(" · ") + (dv !== d ? " (" + vlTxt(d) + ")" : ""); }
    } else if (art && art !== "Dienst") main = artName(art);
    else if (out[p + "soll"]) { main = "Soll " + out[p + "soll"] + " Std."; cls += " empty"; }
    else { main = "frei"; cls += " empty"; }
    const tags = [];
    if (art && art !== "Dienst" && hasT) tags.push(`<span class="tag ${tagCls(art)}">${esc(art === "B" ? "DaA" : art)}</span>`);
    // 1.58: Nacht und Tagegeld direkt neben dem Dienst (eine Reihe), Sport kommt darunter
    const zab = !(isKrPlan(d) || (hasT && ABW_ARTEN.includes(art)));
    if (zab && out[p + "nacht"]) tags.push("Nacht " + out[p + "nacht"]);
    if (zab && out[p + "tg"]) tags.push("Tagegeld");
    if (d.termin) tags.push(`<span class="tag t">${esc(d.termin === "Einsatztraining" ? "ETR" : d.termin)}</span>`);
    const ftN = out[p + "feiertag"] ? `<span class="ftn">${esc(out[p + "feiertag"])}</span>` : "";
    { const j = djTag(cur.y, cur.m, t); if (j) tags.push(`<span class="tag dj">🎉 ${j.n} Jahre im Dienst</span>`); const rz = ruhezeit(cur.y, cur.m, t); if (rz !== null) tags.push(`<span class="tag rz">⚠ Ruhezeit ${de(rz, 1)} Std.</span>`); }
    const spT = sportTags(cur.y, cur.m, t);
    const ptT = ptTag(cur.y, cur.m, t, d).map(x => `<span class="ptl">${PT_ICON[x.k] || "📌"} ${esc(ptText(x))}${x.j ? " 🔁" : ""}</span>`);
    if (det[t] && det[t].hund) tags.push("Hund +" + de(det[t].hund));
    if (det[t] && det[t].hundUeb) tags.push("Hundeübung " + nf(det[t].hundUeb) + " Std.");
    if (det[t] && det[t].sport) tags.push("Sporttreff " + nf(det[t].sport) + " Std.");
    if (isKrPlan(d)) tags.push("Krank: " + krPlanArt() + ", keine Zulagen");
    else if (hasT && ABW_ARTEN.includes(art)) tags.push("Zeiten zählen nicht");
    else if (d.pause && d.pause !== "0") tags.push("Pause " + esc(d.pause));
    if (!zab && out[p + "nacht"]) tags.push("Nacht " + out[p + "nacht"]);
    if (!zab && out[p + "tg"]) tags.push("Tagegeld");
    if (dayMan(d)) tags.push("Netto/Ist von Hand");
    if (d.bem) tags.push("✎ " + esc(String(d.bem).slice(0, 30)));
    const sal = out[p + "saldo"];
    const isToday = today.getFullYear() === cur.y && today.getMonth() + 1 === cur.m && today.getDate() === t;
    const fe = ferienTag(cur.y, cur.m, t), feT = fe ? (fe.erster ? "ab hier " + fe.name : fe.letzter ? fe.name + " bis hier" : fe.name) : "";
    const abK = art === "Urlaub" || art === "Sonderurlaub" ? " ab ab-u" : art === "DA" ? " ab ab-da" : art === "F" || art === "Freizeitausgleich" ? " ab ab-f" : "";
    html += `<button class="day ${sty[t] === "wt" ? "" : sty[t]}${abK}${ptT.length ? " hpt" : ""}${isToday ? " today" : ""}${hatEintrag(d) || isToday ? "" : " leer"}" data-t="${t}"${fe ? ` aria-description="${esc(feT)}"` : ""}>${fe ? `<span class="fer${fe.erster || fe.letzter ? " fr" : ""}" aria-hidden="true">${esc(feT)}</span>` : ""}
      <div class="d"><b>${t}</b><span>${esc(out[p + "tag"])}</span></div>
      <div class="m"><div class="${cls}">${esc(main)}${ftN}</div>${tags.length ? `<div class="s">${tags.map(x => x.startsWith("<span") ? x : "<span>" + x + "</span>").join("")}</div>` : ""}${ptT.length ? `<div class="s pts">${ptT.join("")}</div>` : ""}${spT.length ? `<div class="s sps">${spT.join("")}</div>` : ""}</div>
      <div class="r">${out[p + "netto"] ? `<b>${out[p + "netto"]}</b>` : ""}${sal ? `<span class="${sal[0] === "+" ? "pos" : "neg"}">${sal.replace("-", "−")}</span>` : ""}</div>
    </button>`;
  }
  $("list").innerHTML = html;
  $("weTog").textContent = weZu ? "Wochenenden ohne Eintrag aufklappen" : "Wochenenden ohne Eintrag zuklappen";
  $("sync").textContent = syncNote;
}
// Resturlaub aus dem Vorjahr, der bis Monat m noch nicht genommen ist (älterer Urlaub zuerst) – verfällt 31.12. (§ 7 EUrlV: 12 Monate nach Ende des Urlaubsjahres)
function vorjahrRest(Y, m) { let r = Y.yi.rest || 0; for (let i = 0; i < m && i < Y.konto.length; i++) { const k = Y.konto[i]; if (k.manEr) r = Math.min(r, k.erStart); r -= k.ausEr; } return Math.max(0, r); }
// Amtliche Sätze (Bund), geprüft 12.12.2026: DuZ § 4 EZulV ab 1.5.2026 (BMI-Rundschreiben 3.9.2025, Anlage 7),
// Zulage wechselnde Zeiten § 17b EZulV (unverändert seit 2013), Tagegeld 14 € (> 8 Std., § 9 Abs. 4a EStG)
const SAETZE_STAND = "1.5.2026";
const SAETZE = [["set_sf", "DuZ Sonn-/Feiertag", "6,68"], ["set_sa", "DuZ Samstag", "1,57"], ["set_nacht", "DuZ Nacht", "3,15"],
  ["set_dwzsatz", "Grundbetrag je Nachtstd. (wechselnde Zeiten)", "2,40"], ["set_dwzmax", "Grundbetrag höchstens/Monat", "108"], ["set_dwzerh", "Erhöhung 0–6 Uhr", "1"], ["set_dwzzus", "Zusatz Wochenende/Feiertag", "20"], ["set_tgsatz", "Tagegeld", "14"]];
function satzAbweichung() { return SAETZE.filter(([k, , soll]) => Math.abs(num(setting(k)) - num(soll)) > 0.001).map(([k, l, soll]) => [k, l, setting(k), soll]); }
$("hinwL").addEventListener("click", e => { const jw = e.target.closest("[data-jw]"); if (jw) { e.preventDefault(); jwOeffnen(+jw.dataset.jw); return; } if (!e.target.closest("[data-satzfix]")) return; e.preventDefault();
  satzAbweichung().forEach(([k, , , soll]) => state.settings[k] = soll); state.settingsT = Date.now(); persist("settings"); memo.clear(); render(); toast("Amtliche Zulagensätze übernommen."); });
function hinweise(Y, vj) {
  const L = [], heute = new Date(), mBis = cur.y < heute.getFullYear() ? 12 : cur.m;
  const tmH = Y.tm.filter(t => t.soll && t.done < t.soll).map(t => `${esc(t.n === "Einsatztraining" ? "ETR" : t.n)} noch ${t.offen}`);
  // 1.86: offene Termine stehen nur noch in der Liste „Termine“ darunter (Thomas: doppelt)
  { const s = djSonder(cur.y, cur.m); if (s && s.offen) L.push(`<b>🎉 Sonderurlaub Dienstjubiläum:</b> ${nf(s.offen)} Tag offen (seit ${pad2(s.d.getDate())}.${pad2(s.d.getMonth() + 1)}.${s.d.getFullYear()}) – zum Nehmen den Tag als „Sonderurlaub“ eintragen, der Erholungsurlaub bleibt unberührt.`); }
  djListe(cur.y).forEach(j => L.push(`<b>🎉 ${pad2(j.d.getDate())}.${pad2(j.d.getMonth() + 1)}.${cur.y}:</b> ${esc(djText(j))}.`));
  // 1.87: Ruhezeit steht nur noch als Kästchen am Tag (doppelt)
  const fb = fBilanz(cur.y, cur.m); if (fb > 0) L.push(`<b>F-Tage:</b> ${fText(fb)} (Wochenend-/Feiertagsdienste ohne F-Tag).`);
  { const A = satzAbweichung(); if (A.length) L.push(`<b>Zulagensätze prüfen:</b> ${A.map(([k, l, ist, soll]) => `${esc(l)} steht auf ${esc(ist)} €, amtlich ${esc(soll)} €`).join("; ")} (Stand ${SAETZE_STAND}). <button class="lnk" data-satzfix>Amtliche Sätze übernehmen</button>`); }
  zuFortschritt(cur.y, cur.m).forEach(x => L.push(x));
  if (cur.m === 12 || cur.m === 1) { const J = cur.m === 12 ? cur.y + 1 : cur.y; L.push(`<b>Jahreswechsel:</b> <button class="lnk" data-jw="${J}">Übertrag Vorjahr ${J - 1} → ${J} eintragen / prüfen ›</button>`); }
  if (vj > 0 && cur.m >= 9) L.push(`<b>Urlaub:</b> ${tg(vj)} aus ${cur.y - 1} noch nicht genommen – verfällt am 31.12.${cur.y} (§ 7 EUrlV).`);
  return L;
}
function dienstText(rec) {
  if (!rec) return "";
  const z = [rec.b1 && rec.e1 ? rec.b1 + "–" + rec.e1 : "", rec.b2 && rec.e2 ? rec.b2 + "–" + rec.e2 : ""].filter(Boolean).join(" · ");
  if (ABW_ARTEN.includes(rec.art) || rec.art === "frei") return artName(rec.art);
  if (!z) return rec.art && rec.art !== "Dienst" ? artName(rec.art) : rec.termin ? rec.termin : "";
  const v = vorlage(rec.b1 + "–" + rec.e1);
  return (rec.art && rec.art !== "Dienst" ? artName(rec.art) + " " : v.n ? v.n + " " : "") + z;
}
function heuteKarte() {
  const h = new Date(), heute = new Date(h.getFullYear(), h.getMonth(), h.getDate()), recH = (monthData(heute.getFullYear(), heute.getMonth() + 1).days || {})[heute.getDate()];
  let naechst = null;
  for (let i = 1; i <= 60 && !naechst; i++) { const d = new Date(heute); d.setDate(d.getDate() + i); const r = (monthData(d.getFullYear(), d.getMonth() + 1).days || {})[d.getDate()];
    if (r && ((r.b1 && r.e1) || (r.b2 && r.e2)) && !ABW_ARTEN.includes(r.art) && r.art !== "frei") naechst = {d, r}; }
  const tH = dienstText(recH) || (frei(heute, calcMonth(heute.getFullYear(), heute.getMonth() + 1).S.set) ? "frei" : "noch nichts eingetragen");
  $("heute").innerHTML = `<div><span class="lbl">Heute · ${kurzDat(heute)}</span><b>${esc(tH)}</b></div><div class="nx"><span class="lbl">Nächster Dienst</span><b>${naechst ? esc(kurzDat(naechst.d)) + "<br>" + esc(dienstText(naechst.r)) : "–"}</b></div>`;
}
$("heute").onclick = () => { const h = new Date(); cur = {y: h.getFullYear(), m: h.getMonth() + 1}; render(); openDayFn(h.getDate()); };
// ---------- Dienstjubiläen (25/40/50 Jahre ab Eintritt bzw. Beginn der Jubiläumsdienstzeit)
function djStart() { const v = setting("set_djbeginn") || setting("set_eintritt"); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function djListe(y) { const s = djStart(); if (!s) return []; return [25, 40, 50].filter(n => s.getFullYear() + n === y).map(n => ({n, d: new Date(y, s.getMonth(), s.getDate()), eur: num(setting("set_dj" + n)), tage: num(setting("set_djtage"))})); }
// Sonderurlaub zum Dienstjubiläum (§ 19 Abs. 1 Nr. 3 SUrlV): ab dem Jubiläumstag als Anspruch, verbraucht durch Tage mit Art „Sonderurlaub“ ab diesem Tag
function djSonder(y, m) {
  const ende = new Date(y, m, 0); let j = null;
  [y, y - 1].forEach(Y => djListe(Y).forEach(x => { if (!j && x.d <= ende && x.tage > 0) j = x; }));
  if (!j) return null;
  let gen = 0;
  for (let d = new Date(j.d); d <= ende && gen < j.tage; d.setDate(d.getDate() + 1)) { const r = (monthData(d.getFullYear(), d.getMonth() + 1).days || {})[d.getDate()]; if (r && r.art === "Sonderurlaub") gen++; }
  return {d: j.d, n: j.n, anspr: j.tage, gen, offen: Math.max(0, j.tage - gen)};
}
function djTag(y, m, t) { return djListe(y).find(j => j.d.getMonth() + 1 === m && j.d.getDate() === t) || null; }
const djText = j => `${j.n}-jähriges Dienstjubiläum: ${isNaN(j.eur) ? "" : de(j.eur) + " € Jubiläumszuwendung"}${!isNaN(j.tage) && j.tage ? " + " + nf(j.tage) + " Arbeitstag" + (j.tage === 1 ? "" : "e") + " Sonderurlaub" : ""}`;
// ---------- Ruhezeit zwischen zwei Diensten (§ 5 Abs. 3 AZV: 11 Std.) – nur Hinweis
function dienstSpannen(y, m, t) { const r0 = (monthData(y, m).days || {})[t], r = r0 && mitVl(r0); if (!r || ABW_ARTEN.includes(r.art) || r.art === "frei") return [];
  const hm = s => { const x = /^(\d{1,2}):(\d{2})/.exec(s || ""); return x ? +x[1] * 60 + +x[2] : null; };
  return [[r.b1, r.e1], [r.b2, r.e2]].map(([b, e]) => [hm(b), hm(e)]).filter(([b, e]) => b !== null && e !== null).map(([b, e]) => { const a = new Date(y, m - 1, t, 0, b), z = new Date(y, m - 1, t, 0, e); if (z <= a) z.setDate(z.getDate() + 1); return [a, z]; }); }
function ruhezeit(y, m, t) { // kürzeste Ruhe vor einem Dienst an diesem Tag (Std.) oder null
  if (setting("set_ruhe") !== "Ja") return null;
  const heute = dienstSpannen(y, m, t); if (!heute.length) return null;
  const v = new Date(y, m - 1, t - 1), vor = dienstSpannen(v.getFullYear(), v.getMonth() + 1, v.getDate()), alle = [...vor, ...heute].sort((a, b) => a[0] - b[0]);
  let min = null; for (let i = 1; i < alle.length; i++) { if (!heute.includes(alle[i])) continue; const g = (alle[i][0] - alle[i - 1][1]) / 36e5; if (g >= 0 && g < 11 && (min === null || g < min)) min = g; }
  return min;
}
function artName(a) { if (a === "B") return "DaA"; const x = ARTEN.find(z => z[0] === a); return x ? x[1].replace(/­/g, "") : a; }
function tagCls(a) { return a === "Urlaub" || a === "Sonderurlaub" ? "u" : a === "Krank" ? "k" : (a === "DA" || a === "F" || a === "Freizeitausgleich") ? "f" : ""; }

// ---------- Blätter
function openSheet(id) { $(id).classList.add("open"); }
// Hintergrund sperren, solange ein Fenster/Dialog offen ist (iOS ignoriert overflow:hidden am body → position:fixed)
let lockY = null;
function scrollSperre() {
  const offen = !!document.querySelector(".sheet.open, .dlg.open"), b = document.body;
  if (offen && lockY === null) { lockY = window.scrollY; Object.assign(b.style, {position: "fixed", top: -lockY + "px", left: "0", right: "0", width: "100%", overflow: "hidden"}); }
  else if (!offen && lockY !== null) { Object.assign(b.style, {position: "", top: "", left: "", right: "", width: "", overflow: ""}); window.scrollTo(0, lockY); lockY = null; }
}
new MutationObserver(scrollSperre).observe(document.body, {subtree: true, attributes: true, attributeFilter: ["class"]});
function closeSheet(id) { $(id).classList.remove("open"); if (id === "dayS") { openDay = 0; render(); } }
document.querySelectorAll(".sheet").forEach(s => s.addEventListener("click", e => { if (e.target.closest("[data-close]")) closeSheet(s.id); }));

// ---------- Tag bearbeiten
function dayRec(create) { const md = monthData(cur.y, cur.m, create); if (create && !md.days[openDay]) md.days[openDay] = {}; return md.days[openDay] || {}; }
function touch() { const md = monthData(cur.y, cur.m, true); md.t = Date.now(); persist("m-" + mkey(cur.y, cur.m)); }
function setField(f, v) {
  const d = dayRec(true); d[f] = v;
  // nichts mehr eingetragen (z. B. Art wieder „leer“) = Tag ganz entfernen, er steht dann wieder als „frei“/Soll in der Liste
  if (!behalten(d)) delete monthData(cur.y, cur.m, true).days[openDay];
  touch(); fillDay(true);
}
function chipRow(el, list, val, f) {
  el.innerHTML = list.map(([v, l]) => `<button class="ch${v === val ? " on" : ""}" data-v="${esc(v)}">${l}</button>`).join("");
  el.onclick = e => { const b = e.target.closest(".ch"); if (!b) return;
    if (f === "art" && b.dataset.v === "__st") { stOpen("st"); return; }
    if (f === "art" && b.dataset.v === "__hu") { stOpen("hu"); return; }
    if (f === "art" && SERIE_ARTEN.includes(b.dataset.v) && (dayRec(false).art || "") !== b.dataset.v) { serieOpen(b.dataset.v); return; }
    setField(f, b.dataset.v); };
}
// Urlaub / DA fortschreiben: nur dieser Tag oder N Arbeitstage ab hier (Sa, So, Feiertage und dienstfreie Tage werden übersprungen)
const SERIE_ARTEN = ["Urlaub", "DA"];
let serArt = "", serStart = null;
// 1.63: private Termine (rec.pt) halten einen Tag fest, zählen aber nicht als Arbeitszeit-Eintrag
const behalten = d => hatEintrag(d) || !!(d && Array.isArray(d.pt) && d.pt.length);
const hatEintrag = d => !!d && INPUTS.some(k => d[k] !== undefined && String(d[k]).trim() !== "" && !(k === "pause" && String(d[k]) === "0"));
const kurzDat = d => WT[d.getDay()] + " " + pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + ".";
function seriePlan(n, over) {
  const L = [], sk = {we: 0, ft: 0, bel: 0}; let d = new Date(serStart), guard = 0;
  while (L.length < n && guard++ < 800) {
    const S = calcMonth(d.getFullYear(), d.getMonth() + 1).S, set = S.set;
    if (frei(d, set)) { if (d.getDay() === 0 || d.getDay() === 6) sk.we++; else sk.ft++; }
    else {
      const rec = (monthData(d.getFullYear(), d.getMonth() + 1).days || {})[d.getDate()];
      const eigen = d.getTime() === serStart.getTime();
      if (!eigen && !over && hatEintrag(rec) && rec.art !== serArt) sk.bel++;
      else L.push({d: new Date(d), abz: isNaN(set.abzugDA) ? set.regel : set.abzugDA});
    }
    d.setDate(d.getDate() + 1);
  }
  return {L, sk};
}
function serieInfo() {
  const n = parseInt($("serN").value, 10);
  document.querySelectorAll("#serQ button").forEach(b => b.classList.toggle("on", +b.dataset.n === n));
  if (!(n > 0)) { $("serInfo").textContent = "Anzahl antippen oder eintragen. Samstag, Sonntag und Feiertage zählen nicht mit und bleiben frei."; $("serGo").disabled = true; return; }
  const {L, sk} = seriePlan(Math.min(n, 250), $("serOver").checked);
  $("serGo").disabled = !L.length;
  const teile = [sk.we ? sk.we + " Sa/So" : "", sk.ft ? sk.ft + " Feiertag/dienstfrei" : "", sk.bel ? sk.bel + " Tag" + (sk.bel > 1 ? "e" : "") + " mit Eintrag" : ""].filter(Boolean);
  let t = `<b>${L.length} ${serArt === "DA" ? "DA-Tage" : "Urlaubstage"}</b>: ${kurzDat(L[0].d)} bis ${kurzDat(L[L.length - 1].d)}${L[L.length - 1].d.getFullYear()}`;
  if (teile.length) t += `<br>übersprungen: ${teile.join(", ")}`;
  if (serArt === "DA") { const sum = L.reduce((a, x) => a + x.abz, 0); t = `<span style="display:block;font-size:20px;font-weight:800;color:var(--bad);margin-bottom:4px">Minusstunden: −${de(sum)} Std.</span>` + t + `<br>${L.length} × ${de(L[0].abz)} Std. Abzug je DA-Tag (⚙︎ Stunden)`; }
  $("serInfo").innerHTML = t;
}
function serieOpen(art) {
  serArt = art; serStart = new Date(cur.y, cur.m - 1, openDay);
  $("serT").innerHTML = `<b>${art === "DA" ? "DA" : "Urlaub"}</b> ab ${["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"][serStart.getDay()]}, ${pad2(serStart.getDate())}.${pad2(serStart.getMonth() + 1)}.${serStart.getFullYear()}`;
  $("serNL").textContent = "Anzahl " + (art === "DA" ? "DA-Tage" : "Urlaubstage") + " (nur Arbeitstage)";
  $("serQ").innerHTML = [5, 10, 14, 15, 20, 30].map(n => `<button data-n="${n}">${n}</button>`).join("");
  $("serN").value = ""; $("serOver").checked = false; serieInfo(); $("serDlg").classList.add("open");
}
$("serQ").onclick = e => { const b = e.target.closest("[data-n]"); if (b) { $("serN").value = b.dataset.n; serieInfo(); } };
$("serN").addEventListener("input", serieInfo); $("serOver").addEventListener("change", serieInfo);
$("serNo").onclick = () => $("serDlg").classList.remove("open");
$("serOne").onclick = () => { $("serDlg").classList.remove("open"); setField("art", serArt); };
$("serGo").onclick = () => {
  const n = parseInt($("serN").value, 10); if (!(n > 0)) return;
  const {L} = seriePlan(Math.min(n, 250), $("serOver").checked), keys = new Set();
  L.forEach(({d}) => { const y = d.getFullYear(), m = d.getMonth() + 1, md = monthData(y, m, true); md.days[d.getDate()] = md.days[d.getDate()] || {}; md.days[d.getDate()].art = serArt; md.t = Date.now(); keys.add(mkey(y, m)); });
  keys.forEach(k => persist("m-" + k));
  $("serDlg").classList.remove("open"); fillDay(true); render();
  toast(L.length + " " + (serArt === "DA" ? "DA-Tage" : "Urlaubstage") + " eingetragen bis " + kurzDat(L[L.length - 1].d) + L[L.length - 1].d.getFullYear());
};
let stFeld = "st";
function stOpen(f) {
  stFeld = f || "st";
  const d = dayRec(false), dt = new Date(cur.y, cur.m - 1, openDay), v = num(d[stFeld]), name = stFeld === "hu" ? "Hundeübung" : "Sporttreff";
  $("stT").innerHTML = `<b>${name}</b> am ${kurzDat(dt)}${dt.getFullYear()}`;
  $("stQ").previousElementSibling.textContent = "Wie lange war die " + (stFeld === "hu" ? "Hundeübung" : "Sporttreff-Einheit") + "? Die Stunden kommen zum Ist dazu, auch zusätzlich zu einem Dienst am selben Tag.";
  $("stN").value = v > 0 ? String(d[stFeld]) : "";
  const mark = () => { const n = num($("stN").value); document.querySelectorAll("#stQ button").forEach(b => b.classList.toggle("on", num(b.dataset.h) === n)); };
  $("stQ").innerHTML = ["0,5", "1", "1,5", "2", "2,5", "3", "3,5", "4"].map(h => `<button data-h="${h}">${h}</button>`).join("");
  $("stQ").onclick = e => { const b = e.target.closest("[data-h]"); if (b) { $("stN").value = b.dataset.h; mark(); } };
  $("stN").oninput = mark; mark(); $("stDel").hidden = !(v > 0); $("stDlg").classList.add("open");
}
$("stNo").onclick = () => $("stDlg").classList.remove("open");
$("stDel").onclick = () => { $("stDlg").classList.remove("open"); setField(stFeld, ""); };
$("stGo").onclick = () => { const n = num($("stN").value); if (isNaN(n) || n < 0 || n > 24) { toast("Bitte Stunden eintragen, z. B. 0,5."); return; } $("stDlg").classList.remove("open"); setField(stFeld, n > 0 ? String($("stN").value).trim() : ""); };
function openDayFn(t) { openDay = t; fillDay(); openSheet("dayS"); $("dBody").scrollTop = 0; }
function fillDay(keepInputs) {
  const t = openDay; if (!t) return;
  const {out} = calcMonth(cur.y, cur.m);
  const d = dayRec(false), p = "r" + t + "_";
  const dt = new Date(cur.y, cur.m - 1, t);
  const wd = ["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"][dt.getDay()];
  $("dTitle").innerHTML = esc(wd + ", " + pad2(t) + "." + pad2(cur.m) + "." + cur.y) + `<small>${esc(out[p + "feiertag"] || (dt.getDay() === 6 ? "Samstag" : dt.getDay() === 0 ? "Sonntag" : "Werktag · Soll " + (out[p + "soll"] || "0")))}</small>`;
  // 1.67: „Freizeitausgleich“ nicht mehr zur Auswahl; alte Einträge bleiben, rechnen weiter und werden angezeigt
  chipRow($("dArt"), [["", "– leer"]].concat(ARTEN.filter(a => !["Freizeitausgleich", "Dienst"].includes(a[0]) || d.art === a[0])), d.art || "", "art");
  { const sv = num(d.st); $("dArt").insertAdjacentHTML("beforeend", `<button class="ch${sv > 0 ? " on" : ""}" data-v="__st">Sporttreff${sv > 0 ? " " + nf(sv) + " Std." : " …"}</button>`);
    const hv = num(d.hu); if (hundAn() || hv > 0) $("dArt").insertAdjacentHTML("beforeend", `<button class="ch${hv > 0 ? " on" : ""}" data-v="__hu">Hundeübung${hv > 0 ? " " + nf(hv) + " Std." : " …"}</button>`); }
  chipRow($("dPause"), [["0", "keine"], ["30", "30 Min."], ["45", "45 Min."]], String(d.pause || "0"), "pause");
  chipRow($("dTermin"), TERMINE, d.termin || "", "termin");
  ptFuellen(d);
  if (!keepInputs) {
    ["b1", "e1", "b2", "e2"].forEach(f => $(f).value = d[f] || "");
    $("plus").value = d.plus || ""; $("bem").value = d.bem || "";
    $("nman").value = d.nman || ""; $("iman").value = d.iman || "";
    $("htz").value = d.htz || ""; $("hso").value = d.hso || "";
    $("dMore").open = !!(d.plus || d.bem || d.nman || d.iman || d.htz || d.hso);
  }
  $("hundSec").hidden = !hundAn();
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
  { const v = vlStd(d), hatZ = (d.b1 && d.e1) || (d.b2 && d.e2), dv = mitVl(d), f = d.b2 && d.e2 ? "e2" : "e1";
    $("vlBox").hidden = !hatZ && !v; $("vlBox").classList.toggle("on", !!v);
    $("vlV").textContent = v ? "+" + vlF(v) : "0,0";
    $("vlN").textContent = v && dv !== d ? "Ende jetzt " + dv[f] : "unverhofft länger";
    let g = null; try { const r = calcMonth(cur.y, cur.m).det[openDay]; if (r && hatZ) g = r.ist; } catch (e) {}
    $("vlG").textContent = g == null ? "–" : g.toFixed(2).replace(".", ","); }
  $("mid1").textContent = m.join(" "); $("mid1").className = "note" + (m.some(x => x.includes("fehlt")) ? " warn" : "");
  // Gespeicherte Dienstzeiten (für alle Monate, nach Uhrzeit sortiert; lange drücken = löschen)
  $("presets").innerHTML = zeitenListe().sort((a, b) => (vorlage(a).n ? 0 : 1) - (vorlage(b).n ? 0 : 1)).map(x => { const v = vorlage(x); return `<button data-p="${esc(x)}"${v.n ? ' class="vn"' : ""}>${v.n ? `<b>${esc(v.n)}</b> ` : ""}${esc(x)}${v.art ? " · " + esc(artName(v.art)) : ""}</button>`; }).join("");
  wkFill();
  { const j = djTag(cur.y, cur.m, openDay), rz = ruhezeit(cur.y, cur.m, openDay), L = [];
    if (j) L.push(`<b>🎉 ${esc(djText(j))}</b><br><small>§ 2 DJubV, § 19 Abs. 1 Nr. 3 SUrlV · Beträge unter ⚙︎ → Persönliche Angaben änderbar</small>`);
    if (rz !== null) L.push(`<b>⚠ Ruhezeit nur ${de(rz, 1)} Std.</b> vor diesem Dienst. Vorgesehen sind 11 Std. am Stück je 24 Std. (§ 5 Abs. 3 AZV). Nur zur Info.`);
    $("dInfo").innerHTML = L.map(x => `<div class="sec dinfo">${x}</div>`).join(""); }
  // Ergebnis
  const sal = out[p + "saldo"] || "0,00";
  const mk = (v, on) => on ? v + (ov && ov.fest ? " (fest)" : " ✎") : v;
  if (ov && ov.fest && ov.festAus) { ov.n = null; ov.fest = false; if (ov.i === null) ov = null; }
  $("dRes").innerHTML = [["Netto", mk(out[p + "netto"] || "–", ov && ov.n !== null)], ["Soll", out[p + "soll"] || "0"], ["Ist", mk(out[p + "ist"] || "0", ov && (ov.i !== null || ov.n !== null))],
    ["Saldo", `<span class="${sal[0] === "+" ? "pos" : sal[0] === "-" ? "neg" : ""}">${esc(sal.replace("-", "−"))}</span>`],
    ["Nacht 20–6", out[p + "nacht"] || "–"], ["DuZ €", out[p + "duz"] || "–"], ["Tagegeld €", out[p + "tg"] || "–"], ["Pause", calcMonth(cur.y, cur.m).det[t] && calcMonth(cur.y, cur.m).det[t].pauseAuto ? Math.round(calcMonth(cur.y, cur.m).det[t].pauseAuto * 60) + " Min. (auto)" : (d.pause && d.pause !== "0") ? d.pause + " Min." : "–"]]
    .map(([l, v]) => `<div><span class="lbl">${l}</span><b>${v.startsWith("<") ? v : esc(v)}</b></div>`).join("");
  $("dPrev").disabled = t <= 1;
  const tage = new Date(cur.y, cur.m, 0).getDate();
  $("dGo").textContent = t < tage ? "Nächster Tag ›" : "Fertig";
  $("dNext").disabled = t >= tage;
}
// ---------- Private Termine je Tag (nur Kalender/Liste, nie Arbeitszeit-PDFs)
const PT_ARTEN = ["Arzt", "Familie", "Behörde", "Freizeit", "Schulfrei", "Sonstiges"], PT_ICON = {Arzt: "🩺", Familie: "👪", "Behörde": "🏛", Freizeit: "🎉", Schulfrei: "🏫", Sonstiges: "📌"};
const PT_LABEL = {Schulfrei: "Beweglicher Ferientag / schulfrei"}; // 2.16: Thomas-Wunsch
let ptArt = "Arzt";
// 2.17: jährlich wiederkehrende private Termine (Feld j) erscheinen ab ihrem Jahr jedes Jahr am gleichen Tag
function ptJaehrlich(y, m, t) {
  const L = [];
  Object.keys(state.months).forEach(k => { const [Y, M] = k.split("-").map(Number); if (M !== m || !(Y < y)) return;
    const r = (state.months[k].days || {})[t]; if (r && Array.isArray(r.pt)) r.pt.forEach((x, i) => { if (x.j) L.push(Object.assign({}, x, {seit: Y, ref: Y + "-" + m + "-" + t + "-" + i})); }); });
  return L;
}
function ptTag(y, m, t, d) { if (d === undefined) d = (monthData(y, m).days || {})[t]; return (d && Array.isArray(d.pt) ? d.pt : []).concat(ptJaehrlich(y, m, t)); }
const ptText = x => [x.uz ? x.uz + (x.bis ? "–" + x.bis : "") : "", x.x || PT_LABEL[x.k] || x.k].filter(Boolean).join(" ");

// ---------- 1.93: PDF-Versand mit Erinnerung
function pvVormonat(d) { d = d || new Date(); let y = d.getFullYear(), m = d.getMonth(); if (m < 1) { m = 12; y--; } return {y, m, key: y + "-" + pad2(m)}; }
function pvFaellig() {
  if (setting("set_pv") !== "Ja") return null;
  const h = new Date(), v = pvVormonat(h);
  if (h.getDate() < (parseInt(setting("set_pvtag"), 10) || 1)) return null;
  if (state.settings._pvDone === v.key) return null;
  return v;
}
const PV_ARTEN = [["mon", "Arbeitszeitnachweis"], ["zul", "Zulagen"], ["abr", "Monatsabrechnung"], ["jahr", "Jahresübersicht"], ["zu", "Zusatzurlaub-Nachweis"]];
function pvAuswahl() { return PV_ARTEN.filter(([k]) => setting("set_pv_" + k) === "Ja"); }
function pvDateien(y, m) {
  const F = [], fehlt = [];
  pvAuswahl().forEach(([k, l]) => {
    try {
      let r = null;
      if (k === "mon") r = makePdf(y, m);
      else if (k === "zul") r = makeZulPdf(y, m);
      else if (k === "abr") { const R = calcMonth(y, m); if (gesamtAbr(abrGehalt(y, m))) r = makeAbrPdf(y, m); else fehlt.push(l + " (Gehalt nicht eingerichtet)"); }
      else if (k === "jahr") r = makeYearPdf(y);
      else if (k === "zu") r = makeZuPdf(y);
      if (r) F.push(new File([r.blob], r.name, {type: "application/pdf"}));
    } catch (e) { console.error(e); fehlt.push(l); }
  });
  return {F, fehlt};
}
async function pvSenden(v, knopf) {
  const mail = setting("set_pvmail");
  if (!pvAuswahl().length) { toast("Unter ⚙︎ → Extras → PDF-Versand mindestens ein PDF auf Ja stellen."); return false; }
  if (!window.jspdf) { if (knopf) knopf.disabled = true; try { await ladePdf(); } catch (e) { toast("PDF-Programm konnte nicht geladen werden."); return false; } finally { if (knopf) knopf.disabled = false; } toast("Bereit – bitte noch einmal tippen."); return false; }
  if (mail && navigator.clipboard) { try { navigator.clipboard.writeText(mail).catch(() => {}); } catch (e) {} }
  let {F, fehlt} = pvDateien(v.y, v.m); const mn = MONATE_ANZ[v.m - 1] + " " + v.y;
  if (!F.length) { toast("Keine PDFs erstellt" + (fehlt.length ? ": " + fehlt.join(", ") : ".")); return false; }
  const title = "Arbeitszeit " + mn, text = "PDFs für " + mn + (mail ? "\nAn: " + mail : "");
  if (window.pdfSchutz) { // 2.05: erst fragen – mit Passwort verschlüsseln oder ohne?
    const aus = await new Promise(ok => window.pdfSchutz.fragen(F.map(f => ({blob: f, name: f.name})), x => ok(x), {abbruch: () => ok(null)}));
    if (!aus) return false;
    F = aus.map(x => new File([x.blob], x.name, {type: "application/pdf"}));
  }
  if (!(window.claude && window.claude.use) && navigator.share && navigator.canShare && navigator.canShare({files: F})) {
    try { await navigator.share({files: F, title, text}); }
    catch (e) { if (e && e.name === "AbortError") return false; toast("Teilen hat nicht geklappt."); return false; }
  } else { for (const f of F) await deliverDirekt(f, f.name, title, true); }
  if (fehlt.length) toast("Nicht dabei: " + fehlt.join(", "));
  else if (mail) toast("Adresse kopiert – in Mail bei „An“ einsetzen.");
  return true;
}
function pvHinweis() {
  const el = $("pvHint"); if (!el) return;
  const v = pvFaellig(); if (!v) { el.hidden = true; return; }
  const mn = MONATE_ANZ[v.m - 1] + " " + v.y, n = pvAuswahl().map(x => x[1]);
  $("pvHL").innerHTML = `<p class="note" style="margin:0 0 8px">${n.length ? esc(n.join(", ")) : "Noch kein PDF ausgewählt"}${setting("set_pvmail") ? " · an " + esc(setting("set_pvmail")) : ""}</p>
    <div class="grid2"><button class="btn pri small" data-pv="go">Jetzt versenden</button><button class="btn ghost small" data-pv="nein">Diesmal nicht</button></div>`;
  el.querySelector("h4").textContent = "✉️ PDFs für " + mn + " versenden";
  el.hidden = false;
  ladePdf().catch(() => {});  // vorladen, damit das Teilen-Menü direkt nach dem Tippen aufgeht
}
$("pvHL").addEventListener("click", async e => {
  const b = e.target.closest("[data-pv]"); if (!b) return; const v = pvFaellig(); if (!v) return;
  if (b.dataset.pv === "nein") { state.settings._pvDone = v.key; state.settingsT = Date.now(); persist("settings"); pvHinweis(); toast("Erinnerung für " + MONATE_ANZ[v.m - 1] + " ausgeblendet."); return; }
  if (await pvSenden(v, b)) { state.settings._pvDone = v.key; state.settingsT = Date.now(); persist("settings"); pvHinweis(); }
});
function pvHtml() {
  const v = pvVormonat(), an = setting("set_pv") === "Ja", f = pvFaellig();
  const st = !an ? "Aus. Es erscheint keine Erinnerung." : state.settings._pvDone === v.key ? "Für " + MONATE_ANZ[v.m - 1] + " erledigt. Nächste Erinnerung ab dem " + setting("set_pvtag") + ". des nächsten Monats."
    : f ? "Erinnerung für " + MONATE_ANZ[v.m - 1] + " ist auf der Startseite zu sehen." : "Erinnerung für " + MONATE_ANZ[v.m - 1] + " erscheint ab dem " + setting("set_pvtag") + ".";
  return `<div id="pvBox" style="margin-top:10px"><p class="note" style="margin:0 0 6px">${esc(st)}</p>
    <button class="btn small" data-pvtest style="width:100%">PDFs für ${esc(MONATE_ANZ[v.m - 1] + " " + v.y)} jetzt versenden</button>
    <p class="note" style="margin:6px 0 0">Versand in eigener Verantwortung: Du wählst im Teilen-Menü selbst Mail und drückst selbst auf Senden. Nichts geht ohne dich raus.</p></div>`;
}
$("setBody").addEventListener("click", async e => { const b = e.target.closest("[data-pvtest]"); if (!b) return; ladePdf().catch(() => {}); const v = pvVormonat();
  if (await pvSenden(v, b)) { state.settings._pvDone = v.key; state.settingsT = Date.now(); persist("settings"); if ($("pvBox")) $("pvBox").outerHTML = pvHtml(); render(); } });
// Startseite: private Termine nur des angezeigten Monats (2.17, Thomas: Dezember-Termine nicht mehr im Januar).
// Im laufenden Monat ab heute, in späteren Monaten alle, vergangene Monate zeigen nichts. Gelöscht wird nichts.
function ptHinweis() {
  const el = $("ptHint"); if (!el) return;
  const h0 = new Date(); h0.setHours(0, 0, 0, 0); const L = [], tage = new Date(cur.y, cur.m, 0).getDate();
  for (let t = 1; t <= tage; t++) { const d = new Date(cur.y, cur.m - 1, t); if (d < h0) continue; ptTag(cur.y, cur.m, t).forEach(x => L.push({d, i: Math.round((d - h0) / 864e5), x})); }
  if (!L.length) { el.hidden = true; return; }
  const wann = (d, i) => i === 0 ? "Heute" : i === 1 ? "Morgen" : kurzDat(d);
  el.querySelector("h4").textContent = "📌 Private Termine im " + MONATE_ANZ[cur.m - 1];
  $("ptHL").innerHTML = L.slice(0, 6).map(({d, i, x}) => `<button class="zrow" data-ptgo="${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}"><span><b>${wann(d, i)}</b> ${PT_ICON[x.k] || "📌"} ${esc(ptText(x))}${x.j ? " 🔁" : ""}</span><b class="chev">›</b></button>`).join("") +
    (L.length > 6 ? `<p class="note" style="margin:4px 0 0">und ${L.length - 6} weitere</p>` : "") + `<button class="lnk" data-ptall="${cur.y}" style="margin-top:6px">Alle privaten Termine ${cur.y} ›</button>`;
  el.hidden = false;
}
// Fenster „Alle privaten Termine“ eines Jahres (aus Startseite und Tag-Fenster)
function ptAlleOeffnen(y) {
  let H = `<div class="row" style="align-items:center;margin:0 0 6px"><button class="btn small" data-ptall="${y - 1}" aria-label="Jahr davor">‹</button><b style="flex:1;text-align:center">${y}</b><button class="btn small" data-ptall="${y + 1}" aria-label="Jahr danach">›</button></div>`, n = 0;
  for (let m = 1; m <= 12; m++) { const tage = new Date(y, m, 0).getDate(), Z = [];
    for (let t = 1; t <= tage; t++) ptTag(y, m, t).forEach(x => Z.push(`<button class="zrow" data-ptgo="${y}-${m}-${t}"><span><b>${kurzDat(new Date(y, m - 1, t))}</b> ${PT_ICON[x.k] || "📌"} ${esc(ptText(x))}${x.j ? ` <small>🔁 jährlich${x.seit ? " seit " + x.seit : ""}</small>` : ""}</span><b class="chev">›</b></button>`));
    if (Z.length) { n += Z.length; H += `<h4 style="margin:12px 0 2px;font-size:14px;color:var(--navy2)">${MONATE_ANZ[m - 1]}</h4>` + Z.join(""); } }
  if (!n) H += `<p class="note">Für ${y} sind keine privaten Termine eingetragen.</p>`;
  H += `<p class="note" style="margin:10px 0 0">Antippen öffnet den Tag. Dort kannst du den Termin ändern oder löschen. 🔁 = kommt jedes Jahr wieder.</p>`;
  $("ampT").textContent = "📌 Alle privaten Termine"; $("ampL").innerHTML = H; $("ampDlg").classList.add("open"); $("ampL").scrollTop = 0;
}
document.addEventListener("click", e => { const b = e.target.closest("[data-ptall]"); if (b) { e.preventDefault(); ptAlleOeffnen(+b.dataset.ptall || cur.y); return; }
  const g = e.target.closest("#ampL [data-ptgo]"); if (g) { const [y, m, t] = g.dataset.ptgo.split("-").map(Number); $("ampDlg").classList.remove("open"); cur = {y, m}; render(); openDayFn(t); } });
$("ptHL").addEventListener("click", e => { const b = e.target.closest("[data-ptgo]"); if (!b) return; const [y, m, t] = b.dataset.ptgo.split("-").map(Number); cur.y = y; cur.m = m; render(); openDayFn(t); });
function ptFuellen(d) {
  const L = Array.isArray(d.pt) ? d.pt : [], J = ptJaehrlich(cur.y, cur.m, openDay);
  $("ptL").innerHTML = (L.length || J.length) ? L.map((x, i) => `<div class="zrow ptz"><span>${PT_ICON[x.k] || "📌"} <b>${esc(ptText(x))}</b>${x.x && x.k !== "Sonstiges" ? ` <small>${esc(x.k)}</small>` : ""}${x.j ? " <small>🔁 jährlich</small>" : ""}</span><button class="btn ghost small" data-ptdel="${i}" aria-label="Termin löschen">✕</button></div>`).join("") +
    J.map(x => `<div class="zrow ptz"><span>${PT_ICON[x.k] || "📌"} <b>${esc(ptText(x))}</b> <small>🔁 jährlich seit ${x.seit}</small></span><button class="btn ghost small" data-ptdelj="${x.ref}" aria-label="Jährlichen Termin ganz löschen">✕</button></div>`).join("") : `<p class="note" style="margin:0 0 6px">Noch kein privater Termin an diesem Tag.</p>`;
  $("ptArt").innerHTML = PT_ARTEN.map(a => `<button class="ch${a === ptArt ? " on" : ""}" data-pta="${a}">${PT_ICON[a]} ${PT_LABEL[a] || a}</button>`).join("");
}
$("ptArt").addEventListener("click", e => { const b = e.target.closest("[data-pta]"); if (!b) return; ptArt = b.dataset.pta; ptFuellen(dayRec(false)); });
$("ptAdd").onclick = () => {
  const x = $("ptX").value.trim(), uz = $("ptUz").value, bis = $("ptBis").value;
  if (!x && ptArt === "Sonstiges") { toast("Bitte kurz eintragen, was es ist."); $("ptX").focus(); return; }
  const neu = {k: ptArt, x, uz, bis: uz ? bis : ""}; if ($("ptJ") && $("ptJ").checked) neu.j = 1;
  const d = dayRec(true); d.pt = (Array.isArray(d.pt) ? d.pt : []).concat([neu]).sort((a, b) => (a.uz || "99") < (b.uz || "99") ? -1 : 1);
  $("ptX").value = ""; $("ptUz").value = ""; $("ptBis").value = ""; if ($("ptJ")) $("ptJ").checked = false; touch(); fillDay(true); render(); toast("Privater Termin eingetragen.");
};
$("ptL").addEventListener("click", e => { const bj = e.target.closest("[data-ptdelj]");
  if (bj) { const [y, m, t, i] = bj.dataset.ptdelj.split("-").map(Number), md = monthData(y, m, true), r = md.days[t];
    if (r && Array.isArray(r.pt) && r.pt[i]) { r.pt.splice(i, 1); if (!r.pt.length) delete r.pt; if (!behalten(r)) delete md.days[t]; md.t = Date.now(); persist("m-" + mkey(y, m)); }
    touch(); fillDay(true); render(); toast("Jährlicher Termin gelöscht (alle Jahre)."); return; }
  const b = e.target.closest("[data-ptdel]"); if (!b) return; const md = monthData(cur.y, cur.m, true), d = md.days[openDay]; if (!d || !d.pt) return;
  d.pt.splice(+b.dataset.ptdel, 1); if (!d.pt.length) delete d.pt; if (!behalten(d)) delete md.days[openDay]; touch(); fillDay(true); render(); });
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
function vorlage(k) { const z = state.settings._zinfo; return (z && typeof z === "object" && z[k]) || {}; }
const VORL_ART = [["", "wie Tag"], ["Dienst", "Dienst"], ["AD", "AD"], ["B", "DaA"], ["Mobiles Arbeiten", "Mobil"]], VORL_P = [["", "wie Tag"], ["0", "keine"], ["30", "30 Min."], ["45", "45 Min."]];
function vorlHtml() {
  const L = zeitenListe(), opt = (A, v) => A.map(([k, l]) => `<option value="${esc(k)}"${k === (v || "") ? " selected" : ""}>${esc(l)}</option>`).join("");
  return `<p class="note" style="margin:0 0 8px">Deine gespeicherten Dienstzeiten. Gib häufigen Diensten einen Namen (z. B. Früh, Nacht) und auf Wunsch Art und Pause – im Tag trägt dann <b>ein Tipp</b> alles auf einmal ein.</p>` +
    (L.length ? L.map(k => { const v = vorlage(k); return `<div class="vrow"><div class="vt"><b>${esc(k)}</b><button class="btn ghost" data-vdel="${esc(k)}" aria-label="${esc(k)} löschen">✕</button></div>
      <div class="vf"><input data-vk="${esc(k)}" data-vf="n" value="${esc(v.n || "")}" placeholder="Name, z. B. Früh" autocomplete="off"><select data-vk="${esc(k)}" data-vf="art" aria-label="Art">${opt(VORL_ART, v.art)}</select><select data-vk="${esc(k)}" data-vf="p" aria-label="Pause">${opt(VORL_P, v.p)}</select></div></div>`; }).join("") : `<p class="note">Noch keine Zeiten gespeichert.</p>`) +
    `<h4 class="fsub" style="margin-top:12px">Neue Vorlage</h4><div class="vf"><input type="time" id="vB" aria-label="Beginn"><input type="time" id="vE" aria-label="Ende"><input id="vN" placeholder="Name" autocomplete="off"></div><button class="btn" id="vAdd" style="width:100%;margin-top:6px">Hinzufügen</button>`;
}
function vorlWire() {
  if (!$("vAdd")) return;
  $("vAdd").onclick = () => { const b = $("vB").value, e = $("vE").value, n = $("vN").value.trim(); if (!b || !e) { toast("Bitte Beginn und Ende wählen."); return; }
    zeitMerken(b, e); if (n) vorlSet(b + "–" + e, "n", n); fillSettings(); toast("Vorlage " + (n || b + "–" + e) + " gespeichert."); };
  document.querySelectorAll("[data-vdel]").forEach(x => x.onclick = () => confirmDlg("Vorlage " + x.dataset.vdel + " löschen? Eingetragene Tage bleiben, wie sie sind.", "Löschen", () => { const k = x.dataset.vdel;
    state.settings._zeiten = zeitenListe().filter(z => z !== k); if (state.settings._zinfo) delete state.settings._zinfo[k]; state.settingsT = Date.now(); persist("settings"); fillSettings(); }));
}
function vorlSet(k, f, v) { const z = Object.assign({}, state.settings._zinfo || {}); const o = Object.assign({}, z[k] || {}); if (v) o[f] = v; else delete o[f];
  if (Object.keys(o).length) z[k] = o; else delete z[k]; state.settings._zinfo = z; state.settingsT = Date.now(); persist("settings"); }
$("setBody").addEventListener("change", e => { const i = e.target.closest("[data-vk]"); if (i) vorlSet(i.dataset.vk, i.dataset.vf, i.value.trim()); });
// Gleiche Dienstzeit auf andere Tage derselben Woche (Mo–So) übernehmen
let wkSel = new Set(), wkFor = "";
const WK_ART = ["", "Dienst", "AD", "B", "Mobiles Arbeiten"];
function wkTage() { const d0 = new Date(cur.y, cur.m - 1, openDay), mo = new Date(d0); mo.setDate(d0.getDate() - ((d0.getDay() + 6) % 7));
  return [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(mo); d.setDate(mo.getDate() + i); return d; }); }
let wkAuf = false;
$("wkCopy").addEventListener("toggle", e => { if (e.target.matches("details.wk")) wkAuf = e.target.open; }, true);
function wkFill() {
  const box = $("wkCopy"); if (!box) return;
  const d = dayRec(false), key = cur.y + "-" + cur.m + "-" + openDay;
  if (wkFor !== key) { wkSel = new Set(); wkFor = key; wkAuf = false; }
  if (!(d.b1 && d.e1)) { box.innerHTML = ""; return; }
  const WTK = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  box.innerHTML = `<details class="wk"${wkAuf || wkSel.size ? " open" : ""}><summary class="wkh">Gleiche Zeit an weiteren Tagen dieser Woche<b class="chev">›</b></summary><div class="wkr">` + wkTage().map((t, i) => {
    const ich = t.getMonth() + 1 === cur.m && t.getDate() === openDay && t.getFullYear() === cur.y, rec = (monthData(t.getFullYear(), t.getMonth() + 1).days || {})[t.getDate()];
    const gleich = rec && rec.b1 === d.b1 && rec.e1 === d.e1, bel = !ich && !gleich && hatEintrag(rec), iso = isoD(t);
    return `<button class="wkd${ich ? " ich" : ""}${wkSel.has(iso) ? " on" : ""}${bel ? " bel" : ""}${gleich && !ich ? " gl" : ""}" data-wk="${iso}"${ich || (gleich && !ich) ? " disabled" : ""} aria-pressed="${wkSel.has(iso)}"><small>${WTK[i]}</small><b>${t.getDate()}.</b><i>${ich ? "dieser" : gleich ? "✔" : wkSel.has(iso) ? (bel ? "✓ belegt" : "✓") : bel ? "belegt" : ""}</i></button>`; }).join("") +
    `</div><label class="wko"><input type="checkbox" id="wkOver"> belegte Tage auch überschreiben (Zeiten, Pause, Art)</label>
    <button class="btn pri" id="wkGo" style="width:100%;margin-top:6px"${wkSel.size ? "" : " disabled"}>${wkSel.size ? "Auf " + wkSel.size + " Tag" + (wkSel.size > 1 ? "e" : "") + " übernehmen" : "Tage antippen"}</button></details>`;
}
$("wkCopy").addEventListener("click", e => {
  const b = e.target.closest("[data-wk]"); if (b && !b.disabled) { const k = b.dataset.wk; wkSel.has(k) ? wkSel.delete(k) : wkSel.add(k); const ov = $("wkOver") && $("wkOver").checked; wkFill(); if (ov) $("wkOver").checked = true; return; }
  if (e.target.closest("#wkGo")) {
    const src = dayRec(false), over = $("wkOver").checked, keys = new Set(); let n = 0, sk = 0;
    [...wkSel].sort().forEach(iso => { const [y, m, t] = iso.split("-").map(Number), md = monthData(y, m, true), rec = md.days[t];
      if (hatEintrag(rec) && !over) { sk++; return; }
      const r = Object.assign(rec || {}, {b1: src.b1 || "", e1: src.e1 || "", b2: src.b2 || "", e2: src.e2 || "", pause: src.pause || ""});
      if (WK_ART.includes(src.art || "")) r.art = src.art || ""; else if (over) r.art = "";
      ["b2", "e2", "pause", "art"].forEach(k => { if (r[k] === "") delete r[k]; }); md.days[t] = r; md.t = Date.now(); keys.add(mkey(y, m)); n++; });
    keys.forEach(k => persist("m-" + k)); wkSel = new Set(); fillDay(true); render();
    toast(n + " Tag" + (n === 1 ? "" : "e") + " übernommen" + (sk ? ", " + sk + " belegte übersprungen (Haken setzen zum Überschreiben)" : "") + ".");
  }
});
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
  if (p) { state.settings._lastp = p.dataset.p; const [b, en] = p.dataset.p.split("–"), v = vorlage(p.dataset.p); const d = dayRec(true); d.b1 = b; d.e1 = en; if (!d.art) d.art = "";
    if (v.art && (!d.art || ["Dienst", "AD", "B", "Mobiles Arbeiten"].includes(d.art))) d.art = v.art; if (v.p) d.pause = v.p; touch(); fillDay(); }
});
$("plus").addEventListener("input", () => { const d = dayRec(true); d.plus = $("plus").value.trim(); touch(); fillDay(true); });
function stepPlus(dx) { let v = num($("plus").value); if (isNaN(v)) v = 0; v = Math.round((v + dx) * 100) / 100; $("plus").value = v ? String(v).replace(".", ",") : ""; $("plus").dispatchEvent(new Event("input")); }
$("plusMinus").onclick = () => stepPlus(-0.25); $("plusPlus").onclick = () => stepPlus(0.25);
["nman", "iman", "htz", "hso"].forEach(f => $(f).addEventListener("input", () => { const d = dayRec(true); d[f] = $(f).value.trim(); touch(); fillDay(true); }));
[["vlM", -0.25], ["vlP", 0.25]].forEach(([id, s]) => $(id).onclick = () => { const d = dayRec(true); const v = Math.max(0, Math.min(12, vlStd(d) + s));
  if (v) d.vl = String(v).replace(".", ","); else delete d.vl; touch(); fillDay(true); render(); });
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
$("dClear").onclick = () => { const md = monthData(cur.y, cur.m, true), pt = (md.days[openDay] || {}).pt; delete md.days[openDay]; if (pt && pt.length) md.days[openDay] = {pt}; touch(); fillDay(); toast("Tag geleert."); };
$("list").addEventListener("click", e => { if (Date.now() - lpAt < 900) return; const b = e.target.closest(".day"); if (b) openDayFn(+b.dataset.t); });
// langer Druck auf einen Tag = zuletzt benutzte Vorlage eintragen; waagerecht wischen = Monat wechseln
let lpAt = 0, lpT = null, tx = 0, ty = 0, tt0 = 0;
function vorlageEintragen(t) {
  const k = state.settings._lastp && zeitenListe().includes(state.settings._lastp) ? state.settings._lastp : zeitenListe().find(x => vorlage(x).n);
  if (!k) { toast("Erst einmal im Tag eine gespeicherte Zeit antippen – die nimmt der lange Druck dann."); return; }
  const md = monthData(cur.y, cur.m, true), d = md.days[t];
  if (hatEintrag(d)) { toast(t + ". hat schon einen Eintrag – zum Ändern kurz antippen."); return; }
  const [b, e] = k.split("–"), v = vorlage(k), r = {b1: b, e1: e}; if (v.art) r.art = v.art; if (v.p) r.pause = v.p;
  md.days[t] = r; md.t = Date.now(); persist("m-" + mkey(cur.y, cur.m)); render(); toast(t + ".: " + (v.n ? v.n + " " : "") + k + " eingetragen");
  if (navigator.vibrate) navigator.vibrate(25);
}
$("list").addEventListener("touchstart", e => { const b = e.target.closest(".day"); const T = e.touches[0]; tx = T.clientX; ty = T.clientY; tt0 = Date.now(); clearTimeout(lpT);
  if (b) lpT = setTimeout(() => { lpAt = Date.now(); vorlageEintragen(+b.dataset.t); }, 600); }, {passive: true});
$("list").addEventListener("touchmove", e => { const T = e.touches[0]; if (Math.abs(T.clientX - tx) > 10 || Math.abs(T.clientY - ty) > 10) clearTimeout(lpT); }, {passive: true});
$("list").addEventListener("touchend", () => clearTimeout(lpT), {passive: true});
$("list").addEventListener("contextmenu", e => { if (e.target.closest(".day")) e.preventDefault(); });
document.querySelector("main.wrap").addEventListener("touchstart", e => { const T = e.touches[0]; tx = T.clientX; ty = T.clientY; tt0 = Date.now(); }, {passive: true});
document.querySelector("main.wrap").addEventListener("touchend", e => { if (Date.now() - lpAt < 900 || document.querySelector(".sheet.open")) return; const T = e.changedTouches[0], dx = T.clientX - tx, dy = T.clientY - ty;
  if (Math.abs(dx) > 70 && Math.abs(dy) < 50 && Date.now() - tt0 < 700) go(dx < 0 ? 1 : -1); }, {passive: true});

// ---------- Monat wechseln
function go(dm) { let m = cur.m + dm, y = cur.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } cur = {y, m}; render(); window.scrollTo(0, 0); }
$("weTog").onclick = () => { if (state.settings._wezu === "Ja") delete state.settings._wezu; else state.settings._wezu = "Ja"; state.settingsT = Date.now(); persist("settings"); render(); };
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
  ["Zulage wechs. Zeiten (€)", "sum_dwz"], ["Nachtstd.-Übertrag", "sum_nueb"], ["Zusatzurlaub (½ Tag / Ü)", "sum_zu"], ["Zulagen gesamt brutto (€)", "sum_gesamt", 1], ["davon steuerfrei (€)", "sum_stfrei"], ["davon steuerpflichtig (€)", "sum_stpfl"], ["Lohnsteuer + KiSt + Soli (€)", "sum_stabz"], ["Zulagen netto (€)", "sum_netto", 1]];
const CARRY = [["ue", "Überstunden aus Vormonat"], ["nvor", "Nachtstd.-Übertrag (Zulage)"], ["zuvor", "Zusatzurlaub-Übertrag (Std.)"]];
function fillSums() {
  const {S, out, carry} = calcMonth(cur.y, cur.m);
  $("sTitle").textContent = "Summen " + MONATE_ANZ[cur.m - 1] + " " + cur.y;
  $("sums").innerHTML = SUMS.map(([l, k, hl]) => `<div class="${hl ? "hl" : ""}${k === "sum_ueber" && S.ueber > S.set.warn ? " warn" : ""}"><span class="lbl">${esc(l)}</span><b>${esc(String(out[k] || "").replace("-", "−"))}</b></div>`).join("");
  const c = monthData(cur.y, cur.m).carry || {};
  $("carryF").innerHTML = `<p class="note" style="margin:0 0 8px">In den Folgemonat gehen: Überstunden ${deS(S.ueber)}, Nachtstd. ${de(S.nUeb)}, Zusatzurlaub ${de(S.zuUeb)} Std.</p><button class="btn pri" id="toKont" style="width:100%">Überträge &amp; Konten öffnen ›</button>`;
  $("toKont").onclick = () => { closeSheet("sumS"); openKont(cur.y, cur.m); };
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
$("ueb").onclick = () => openKont(cur.y, cur.m);
let dlgYes = null;
function confirmDlg(text, yesLabel, fn) { $("dlgT").textContent = text; $("dlgYes").textContent = yesLabel; dlgYes = fn; $("dlg").classList.add("open"); }
$("dlgNo").onclick = () => $("dlg").classList.remove("open");
$("dlgYes").onclick = () => { $("dlg").classList.remove("open"); if (dlgYes) dlgYes(); };
$("mClear").onclick = () => confirmDlg("Alle Eingaben von " + MONATE_ANZ[cur.m - 1] + " " + cur.y + " löschen? Einstellungen bleiben erhalten.", "Löschen", () => {
  const md = monthData(cur.y, cur.m, true); md.days = {}; md.carry = {}; touch(); fillSums(); render(); toast("Monat geleert.");
});


// ---------- Überträge & Konten: alles, was von Monat zu Monat / Jahr zu Jahr weiterläuft, an einer Stelle
let kY = cur.y, kM = cur.m;
function fillKont() {
  const y = kY, m = kM, {S, carry} = calcMonth(y, m), c = monthData(y, m).carry || {}, inp = state.years[y] || {};
  const Yb = calcYear(y, 0, m), K = Yb.konto[m - 1], yi = Yb.yi, Yg = calcYear(y), F = fMonat(y, m), fEnde = fBilanz(y, m), fVor = fEnde - (F.we - F.f);
  const von = m === 1 ? "Vorjahr " + (y - 1) : MONATE_ANZ[m - 2], nach = m === 12 ? "Januar " + (y + 1) : MONATE_ANZ[m];
  $("kTitle").innerHTML = "Konten<small>" + MONATE_ANZ[m - 1] + " " + y + "</small>";
  const fr = (l, v, cls) => `<div class="fr${cls ? " " + cls : ""}"><span>${l}</span><b>${v}</b></div>`;
  const hand = k => carry.manual[k] ? ` <span class="m">✎ von Hand</span>` : "";
  const ci = (k, l, info, ph) => `<div class="set"><div class="lt">${l}<small>${info}</small></div><input inputmode="decimal" data-c="${k}" value="${esc(c[k] || "")}" placeholder="${esc(ph)}"></div>`;
  const yIn = k => { const d = VJ.find(x => x[0] === k); return `<div class="set"><div class="lt">${d[1]}<small>${esc(d[2])}${yi.src && !isSet(inp[k]) ? " · automatisch aus Dezember " + (y - 1) : ""}</small></div><input inputmode="decimal" data-y="${k}" value="${esc(inp[k] || "")}" placeholder="${nf(yi.auto[k])}"></div>`; };
  const det = (t, inner) => `<details><summary>${t} ›</summary>${inner}</details>`;
  const leer = `<p class="note" style="margin:4px 0">Leer lassen = automatisch. Nur eintragen, wenn du einen Stand von Hand vorgeben willst (z. B. beim Einstieg oder zum Angleichen an die Dienststelle).</p>`;
  const ueWarn = S.ueber > S.set.warn;
  let h = leer.replace('style="margin:4px 0"', 'style="margin:0 0 8px"').replace("Leer lassen = automatisch.", "„Stand ändern“: leer lassen = automatisch.") + `<button class="btn small" data-jwo="${m === 12 ? y + 1 : y}" style="width:100%;margin:0 0 10px">🔄 Übertrag Vorjahr ${m === 12 ? y : y - 1} → ${m === 12 ? y + 1 : y} eintragen / prüfen</button><div class="kt">
    <button class="a-ue" data-k="ue"><span class="lbl">Überstunden gesamt</span><b>${deS(S.ueber)}</b><small>Stand Ende ${MONATE_ANZ[m - 1]}</small></button>
    <button class="a-ur" data-k="ur"><span class="lbl">Resturlaub</span><b>${tg(K.ende)}</b><small>davon Zusatz ${nf(K.zuEnde)}</small></button>
    <button class="a-zu" data-k="zu"><span class="lbl">Zusatzurlaub erarbeitet ${y}</span><b>${nf(K.neu)} Tage</b><small>nehmbar ab ${y + 1}</small></button>
    <button class="a-f" data-k="f"><span class="lbl">F-Tage offen</span><b>${nf(fEnde)}</b><small>${esc(fText(fEnde))}</small></button></div>`;
  h += `<div class="kk a-ue" id="k-ue"><h3><i>⏱</i>Überstunden</h3><p class="sub">läuft jeden Monat weiter</p>` +
    fr("Übertrag aus " + von + hand("ue"), deS(carry.ue)) + fr("+ Mehr-/Minderstunden " + MONATE_ANZ[m - 1], deS(S.saldo)) +
    (S.pauseAnr ? fr("<span class='m'>darin Pausen angerechnet</span>", de(S.pauseAnr)) : "") +
    fr("= Überstunden gesamt → " + nach, deS(S.ueber), "end") +
    (ueWarn ? `<p class="note" style="color:var(--bad)">Über deiner Warnschwelle (${nf(S.set.warn)} Std.).</p>` : "") +
    `<p class="note">Ins nächste Jahr höchstens 40 Std. (§ 7 Abs. 4 AZV), bitte selbst prüfen. Stand Jahresende ${y}: ${deS(Yg.ueber)}.</p>` +
    det("Stand ändern", ci("ue", "Überstunden aus " + von, carry.manual.ue ? "von Hand · automatisch wäre " + de(carry.auto.ue) : "automatisch", de(carry.auto.ue)) +
      `<h4>Jahresanfang ${y}</h4>` + yIn("ue")) + `</div>`;
  h += `<div class="kk a-ur" id="k-ur"><h3><i>☀</i>Urlaub</h3><p class="sub">Zusatzurlaub wird zuerst abgezogen, dann Erholungsurlaub</p>` +
    fr("Zusatzurlaub am Monatsanfang" + (K.manZu ? " <span class='m'>✎</span>" : ""), nf(K.zuStart)) + (K.plus ? fr("+ gutgeschrieben", nf(K.plus)) : "") + fr("− genommen", nf(K.ausZu)) + fr("= Zusatzurlaub übrig", nf(K.zuEnde)) +
    fr("Erholungsurlaub am Monatsanfang" + (K.manEr ? " <span class='m'>✎</span>" : ""), nf(K.erStart)) + fr("− genommen", nf(K.ausEr)) + fr("= Erholungsurlaub übrig", nf(K.erEnde)) +
    fr("= Resturlaub Ende " + MONATE_ANZ[m - 1], tg(K.ende), "end") +
    (() => { const s = djSonder(y, m); if (!s) return ""; const dd = pad2(s.d.getDate()) + "." + pad2(s.d.getMonth() + 1) + "." + s.d.getFullYear();
      return fr("Sonderurlaub Dienstjubiläum " + s.n + " J. (ab " + dd + ")", nf(s.anspr)) + fr("− genommen (Tage mit Art „Sonderurlaub“)", nf(s.gen)) + fr("= Sonderurlaub offen", tg(s.offen)) + fr("= Urlaub gesamt (inkl. Sonderurlaub)", tg(K.ende + s.offen), "end"); })() +
    det("Stand ändern", (() => { const P = m > 1 ? calcYear(y, 0, m - 1).konto[m - 2] : null, autoEr = P ? P.erEnde : num(setting("set_urlaub")) + yi.rest, autoZu = P ? P.zuEnde : yi.zuvj;
      return ci("zurest", "Zusatzurlaub am Monatsanfang (Tage)", (K.manZu ? "von Hand · automatisch wäre " + nf(autoZu) : "automatisch") + " · im Vorjahr erarbeitet", nf(autoZu)) +
        ci("urlaub", "Erholungsurlaub am Monatsanfang (Tage)", (K.manEr ? "von Hand · automatisch wäre " + nf(autoEr) : "automatisch") + " · inkl. Resturlaub, ohne Zusatzurlaub", nf(autoEr)) +
        ci("zut", "Zusatzurlaub gutschreiben (Tage)", "Tage, die du dazubekommen hast", "0"); })() +
      `<h4>Jahresanfang ${y}</h4>` + yIn("rest") + yIn("zuvj") + `<p class="note">Urlaubsanspruch pro Jahr: ⚙︎ Einstellungen.</p>`) + `</div>`;
  h += `<div class="kk a-zu" id="k-zu"><h3><i>☾</i>Zusatzurlaub § 12 EUrlV</h3><p class="sub">aus Wechseldienst (Abs. 1) und Nachtstunden (Abs. 2)</p>` +
    fr("Nachtstd.-Übertrag Abs. 1 aus " + von + hand("zuvor"), de(carry.zuvor)) + fr("½ Tag Zusatzurlaub in " + MONATE_ANZ[m - 1], S.zuHalb ? "ja" : "nein") +
    fr("Übertrag Abs. 1 → " + nach, de(S.zuUeb)) + fr("= erarbeitet " + y + " bis " + MONATE_ANZ[m - 1], nf(K.neu) + " Tage", "end") +
    `<p class="note">Ganzes Jahr ${y}: ${nf(Yg.zu.t28)} Tage · Übertrag ins Folgejahr Abs. 1 ${de(Yg.zu.af)} Std., Abs. 2 ${de(Yg.zu.t29)} Std. Aufschlüsselung im Knopf „Jahr“.</p>` +
    det("Stand ändern", ci("zuvor", "Nachtstd.-Übertrag Abs. 1 (Std.)", carry.manual.zuvor ? "von Hand · automatisch wäre " + de(carry.auto.zuvor) : "automatisch", de(carry.auto.zuvor)) +
      zuSec(y, m, c).replace(/<h3[^>]*>/, "<h4>").replace("</h3>", "</h4>") + `<h4>Jahresanfang ${y}</h4>` + yIn("zu1") + yIn("zu2")) + `</div>`;
  h += `<div class="kk a-na" id="k-na"><h3><i>✦</i>Nachtstunden-Übertrag (Zulage)</h3><p class="sub">Zulage für Dienst zu wechselnden Zeiten, Stunden über dem Höchstbetrag</p>` +
    fr("Übertrag aus " + von + hand("nvor"), de(carry.nvor)) + fr("+ Nachtstunden " + MONATE_ANZ[m - 1] + (S.ok ? "" : " <span class='m'>(nicht erfüllt)</span>"), de(S.ok ? S.nacht : 0)) +
    fr("= Übertrag → " + nach, de(S.nUeb), "end") +
    det("Stand ändern", ci("nvor", "Nachtstd.-Übertrag (Std.)", carry.manual.nvor ? "von Hand · automatisch wäre " + de(carry.auto.nvor) : "automatisch", de(carry.auto.nvor)) + `<h4>Jahresanfang ${y}</h4>` + yIn("nvor")) + `</div>`;
  h += `<div class="kk a-f" id="k-f"><h3><i>F</i>Wochenende/Feiertag : F-Tage</h3><p class="sub">für jeden Dienst an ${esc(setting("set_fwe"))} ein F-Tag</p>` +
    fr("offen aus " + (m === 1 ? "Vorjahr " + (y - 1) : MONATE_ANZ[m - 2]), nf(fVor)) + fr("+ Dienste an " + esc(setting("set_fwe")) + " " + MONATE_ANZ[m - 1], String(F.we)) + fr("− F-Tage genommen", String(F.f)) +
    fr("= offen", nf(fEnde), "end") + `<p class="note">${esc(fText(fEnde))}</p>` +
    det("Stand ändern", `<h4>Jahresanfang ${y}</h4>` + yIn("fvj")) + `</div>`;
  $("kBody").innerHTML = h; klappen($("kBody"), "k");
}
function openKont(y, m, ziel) { kY = y; kM = m; fillKont(); openSheet("kontS"); $("kBody").scrollTop = 0; if (ziel) setTimeout(() => { const e = $("k-" + ziel); if (e) { const dd = e.tagName === "DETAILS" ? e : e.querySelector("details"); if (dd) dd.open = true; e.scrollIntoView({block: "start"}); } }, 60); }
$("kontBtn").onclick = () => openKont(cur.y, cur.m);
$("kPrev").onclick = () => { if (--kM < 1) { kM = 12; kY--; } fillKont(); };
$("kNext").onclick = () => { if (++kM > 12) { kM = 1; kY++; } fillKont(); };
$("kBody").addEventListener("click", e => { const jo = e.target.closest("[data-jwo]"); if (jo) { jwOeffnen(+jo.dataset.jwo); return; } const b = e.target.closest("[data-k]"); if (b) { const t = $("k-" + b.dataset.k); if (t) { const dd = t.tagName === "DETAILS" ? t : t.querySelector("details"); if (dd) dd.open = true; t.scrollIntoView({block: "start", behavior: "smooth"}); } } });
$("kBody").addEventListener("change", e => {
  const i = e.target.closest("[data-c],[data-y]"); if (!i) return;
  const open = [...$("kBody").querySelectorAll("details")].map(d => d.open), top = $("kBody").scrollTop;
  if (i.dataset.c) { const md = monthData(kY, kM, true); md.carry = md.carry || {}; md.carry[i.dataset.c] = i.value.trim(); md.t = Date.now(); persist("m-" + mkey(kY, kM)); }
  else { const o = state.years[kY] = state.years[kY] || {}; o[i.dataset.y] = i.value.trim(); o.t = Date.now(); persist("y-" + kY); }
  fillKont(); $("kBody").querySelectorAll("details").forEach((d, j) => d.open = !!open[j]); $("kBody").scrollTop = top; render();
});

// ---------- Einstellungen
const GROUPS = [
  ["Allgemein", [["name", "Name (steht oben auf dem PDF)", "", "text"], ["amtsbez", "Amtsbezeichnung", "steht auf allen PDFs", "text"], ["set_gebjahr", "Geburtsjahr", "auf den PDFs; ab 50 und 60 je 1 Tag Zusatzurlaub mehr (§ 12 Abs. 5)"], ["arbeitszeit", "Arbeitszeit (%)", "0 bis 100, Vollzeit = 100 · steht auf allen PDFs"], ["orgeinheit", "Organisationseinheit", "steht auf allen PDFs", "text"], ["set_ort", "Ort (für „Ort, Datum“ unter der Unterschrift)", "z. B. der Dienstort · wird nur eingetragen, wenn beim PDF „Name, Ort und Datum eintragen“ an ist", "text"], ["stellenz", "Stellenzeichen", "", "text"], ["persnr", "Personalnummer", "", "text"], ["set_eintritt", "Eintritt in die Behörde / Beginn des Beamtenverhältnisses", "Für die Dienstjubiläen (25, 40, 50 Jahre) zählt die Dienstzeit, nicht die Behörde – ein Wechsel der Behörde oder Dienststelle unterbricht sie nicht. Am besten den Beginn des Beamtenverhältnisses eintragen.", "date"], ["set_djbeginn", "Beginn der Jubiläumsdienstzeit (falls abweichend)", "nur ausfüllen, wenn anrechenbare Zeiten (z. B. Ausbildung, frühere Dienstherren) früher beginnen – hat Vorrang", "date"], ["set_dj25", "Jubiläumszuwendung 25 Jahre (€)", "§ 2 DJubV: 350 €"], ["set_dj40", "Jubiläumszuwendung 40 Jahre (€)", "§ 2 DJubV: 500 €"], ["set_dj50", "Jubiläumszuwendung 50 Jahre (€)", "§ 2 DJubV: 600 €"], ["set_djtage", "Sonderurlaub je Jubiläum (Arbeitstage)", "§ 19 Abs. 1 Nr. 3 SUrlV: 1 Arbeitstag"], ["set_ruhe", "Hinweis bei Ruhezeit unter 11 Std.", "§ 5 Abs. 3 AZV: 11 Std. am Stück je 24 Std. – nur Info, keine Sperre", ["Ja", "Nein"]], ["set_regel", "Regelzeit pro Tag (Std.)", "z. B. 8,2"], ["set_bl", "Bundesland (Feiertage, Ferien)", "", Object.keys(LAENDER)], ["set_hsfrei", "24./31.12. dienstfrei", "", ["Ja", "Nein"]], ["set_ferien", "Schulferien im Kalender anzeigen", "dezent als Wasserzeichen im Monat, für das Bundesland unter „Arbeitszeit und Stunden“ · eingebaut Herbst 2026 bis Sommer 2028 (KMK, ohne Gewähr) · neuere Jahre über ⚙︎ → Online-Daten → Aktualisieren", ["Nein", "Ja"]]]],
  ["DuZ – Dienst zu ungünstigen Zeiten", [["set_sf", "Sonn- und Feiertag (€/Std.)", "ganztägig 0–24 Uhr"], ["set_sa", "Samstag (€/Std.)", "ab „Samstag ab“ bis 20 Uhr"], ["set_saab", "Samstag ab (Uhr)", "volle Stunde, z. B. 13"], ["set_nacht", "Nacht Mo–Sa (€/Std.)", "20–6 Uhr, nicht an Sonn-/Feiertagen"], ["set_sonderab", "24./31.12., Oster-/Pfingstsa. ab (Uhr)", "ab da Sonn-/Feiertagssatz"], ["set_duzmin", "DuZ erst ab mehr als (Std./Monat)", "darunter kein DuZ"]]],
  ["Tagegeld", [["set_tgsatz", "Tagegeld (€/Tag)", "nur Art Dienst oder AD"], ["set_tgmin", "Tagegeld ab mehr als (Std.)", "Dienstzeit minus Rüstzeit"], ["set_ruest", "Rüstzeit (Std.)", "nur fürs Tagegeld abgezogen"], ["set_tgohne", "Tagegeld auch ohne Uhrzeiten", "Ja = Soll minus Rüstzeit zählt", ["Ja", "Nein"]]]],
  ["Stunden", [["set_mehr", "Hinweis bei Mehrarbeit über 5 Std. im Monat", "Brauche ich den Hinweis? Wenn dir ohnehin jede Überstunde 1:1 aufs Zeitkonto gutgeschrieben wird, in der Regel nicht. Dann kannst du ihn hier auf Nein stellen. Wichtig wird § 88 BBG erst, wenn Stunden nicht gutgeschrieben oder gekappt werden (z. B. bei einer Höchstgrenze im Gleitzeitkonto) oder wenn es um eine Auszahlung geht.\nWozu? Der Hinweis erinnert dich daran, dass du bei angeordneter oder genehmigter Mehrarbeit einen Anspruch auf Ausgleich haben kannst. So geht er nicht verloren.\nWas sagt das Gesetz? Nach § 88 BBG musst du ohne Vergütung über die regelmäßige Arbeitszeit hinaus Dienst tun, wenn zwingende dienstliche Verhältnisse das erfordern. Ist diese Mehrarbeit dienstlich angeordnet oder genehmigt und sind es im Monat mehr als 5 Stunden, bekommst du für die gesamte Mehrarbeit Dienstbefreiung, also Freizeitausgleich Stunde für Stunde. Bei Teilzeit sinkt die 5-Stunden-Grenze anteilig.\nFrist: Der Anspruch auf Dienstbefreiung verfällt nach einem Jahr (Ausschlussfrist).\nGeld statt Freizeit: Ist ein Ausgleich aus zwingenden dienstlichen Gründen nicht möglich, kann es Mehrarbeitsvergütung geben (§ 88 BBG, BMVergV). Voraussetzung: Die Mehrarbeit war schriftlich oder elektronisch angeordnet oder genehmigt und lag über 5 Stunden im Monat. Der Abfertigungsdienst der Zollverwaltung ist in der BMVergV ausdrücklich genannt. Der Satz je Stunde hängt von der Besoldungsgruppe ab (§ 4 BMVergV, Stand 2025 z. B. A 5–A 8 rund 18 €, A 9–A 12 rund 25 €). Ab 30 Minuten wird im Monat auf eine volle Stunde aufgerundet.\nJeder Monat zählt für sich: Die 5-Stunden-Grenze gilt für jeden Kalendermonat einzeln, nicht fürs Jahr. 12 Monate mit je 4 Std. sind zusammen 48 Std., bringen aber keinen Anspruch, weil kein einziger Monat über 5 Std. liegt. Das Jahr ist nur die Frist, in der der Freizeitausgleich genommen werden muss.\nBeispiel (Mehrarbeit vom Vorgesetzten angeordnet):\nMärz 4 Std.: unter der Grenze, kein Ausgleich.\nApril 5 Std.: Grenze genau erreicht, aber nicht überschritten, kein Ausgleich.\nMai 8 Std.: über 5 Std., also bekommst du alle 8 Std. als Freizeit zurück (z. B. einen freien Tag), spätestens bis Mai des nächsten Jahres. Geht das aus dienstlichen Gründen nicht, kann es Mehrarbeitsvergütung nach BMVergV geben.\nOhne Anordnung oder Genehmigung ist es keine Mehrarbeit nach § 88 BBG, auch wenn die App ein Plus zeigt.\nWichtig: Die App sieht nur, dass du mehr als dein Soll gearbeitet hast. Ob das rechtlich Mehrarbeit ist, also angeordnet oder genehmigt, oder nur normales Gleitzeit-Guthaben, weiß nur deine Dienststelle. Frag im Zweifel nach und lass dir die Anordnung geben.", ["Ja", "Nein"]], ["set_weregel", "WE/Feiertag: bis Regelzeit normal", "Nein = alles Überstunden", ["Ja", "Nein"]], ["set_abzugda", "Abzug bei DA (Std.)", "leer = Regelzeit"], ["set_abzugf", "Abzug bei F (Std.)", "leer = Regelzeit"], ["set_fwe", "F-Tag fällig für Dienst an", "für den Abgleich Wochenende : F-Tage", ["Sa und So", "Sa, So und Feiertage"]], ["set_krplan", "Krank an geplantem Dienst", "gilt, wenn beim Tag „Krank“ und die geplanten Uhrzeiten stehen · Planzeit = Stunden wie geleistet (BVerwG 2 C 19.21) · Regelzeit = Regelzeit, auch am Wochenende · Aus = wie bisher · nie Zulagen, zählt für F-Tage", ["Aus", "Planzeit", "Regelzeit"]], ["set_warn", "Überstunden-Warnung ab (Std.)", "darüber orange"], ["set_manni", "Netto/Ist von Hand eintragen", "Ja = Felder beim Tag", ["Ja", "Nein"]], ["set_nfest", "Netto/Ist fest für normale Diensttage (Std.)", "z. B. 8,2 · leer = immer aus den Zeiten"], ["set_mobil", "Mobiles Arbeiten: Stunden pro Tag inkl. Pause", "gilt, wenn keine Uhrzeiten eingetragen sind"], ["set_mobilpause", "Mobiles Arbeiten: Pause (Min.)", "wird abgezogen, wenn beim Tag keine Pause gewählt ist"], ["set_nfestbis", "… gilt für Dienste bis (Std.)", "z. B. 8,25 → wird 8,2 · länger oder kürzer = aus den Zeiten"]]],
  ["Hundewesen", [["set_hund", "Diensthundeführer", "Ja = Pflegezeit und Aufwandsentschädigung werden gerechnet", ["Nein", "Ja"]], ["set_hundort", "Der Hund lebt", "bestimmt die Aufwandsentschädigung", ["zu Hause", "im Zwinger"]], ["set_hundae1", "Aufwandsentschädigung zu Hause (€/Monat)", "Zoll seit 1.1.2025: 200 € · bitte prüfen"], ["set_hundae2", "Aufwandsentschädigung Zwinger (€/Monat)", "Zoll seit 1.1.2025: 162 € · bitte prüfen"], ["set_hundst", "Aufwandsentschädigung ist", "laut Bezügemitteilung", ["steuerfrei", "steuerpflichtig"]], ["set_hundmin", "Pflegezeit als Arbeitszeit (Min. pro Tag)", "z. B. 45 · leer = keine"], ["set_hundtage", "Pflegezeit gutschreiben an", "Diensttage = Tage mit Uhrzeiten · nie bei Urlaub, Krank, DA, F, frei", ["Diensttage", "Mo–Fr (Arbeitstage)", "jeden Tag"]]]],
  ["Zulage für Dienst zu wechselnden Zeiten", [["set_dwzan", "Zulage berechnen", "", ["Ja", "Nein"]], ["set_dwzsatz", "Grundbetrag je Nachtstd. 20–6 (€)", ""], ["set_dwzmax", "Grundbetrag höchstens/Monat (€)", "Rest wird Übertrag"], ["set_dwzerh", "Erhöhung je Std. 0–6 Uhr (€)", ""], ["set_dwzzus", "Zusatz Wochenende/Feiertag (€)", "ab 3 Diensten Sa/So/Feiertag"], ["set_paare", "Mindestanzahl Dienstpaare", "Beginne 7–17 Std. auseinander"], ["set_wzmin", "Abstand Dienstbeginne mind. (Std.)", ""], ["set_wzmax", "Abstand Dienstbeginne höchstens (Std.)", ""], ["set_dwznacht", "Mindest-Nachtstd. pro Monat", ""], ["set_dwzueb", "Übertrag Nachtstd. höchstens", ""]]],
  ["Besoldung (selbst eintragen)", [["set_bes", "Gehalt mitrechnen", "Ja = Steuerbrutto und volles Monatsnetto aus diesen Beträgen · Beträge von deiner Bezügemitteilung", ["Nein", "Ja"]],
    ["set_besgr", "Besoldungsgruppe / Stufe (nur zur Anzeige)", "z. B. A8 / Stufe 7", "text"],
    ["set_gg", "Grundgehalt (€/Monat)", "Bezügemitteilung „Grundgehalt“"],
    ["set_amtz", "Amtszulage (z. B. A9Z, A13Z)", "", ["Nein", "Ja"]], ["set_az", "Amtszulage (€/Monat)", ""],
    ["set_polz", "Polizeizulage", "Zulage für vollzugspolizeiliche Aufgaben", ["Nein", "Ja"]], ["set_pz", "Polizeizulage (€/Monat)", ""],
    ["set_fzverh", "Familienzuschlag verheiratet", "", ["Nein", "Ja"]], ["set_fz1", "Familienzuschlag verheiratet (€/Monat)", "„FZ-Verheirat.-Bestandteil“"],
    ["set_fzk", "Familienzuschlag Kinder", "", ["Nein", "Ja"]], ["set_fzkb", "Familienzuschlag Kinder (€/Monat, alle Kinder zusammen)", "„FZ-Kinderbestandteil“"],
    ["set_vlj", "Vermögenswirksame Leistungen vom Arbeitgeber", "", ["Nein", "Ja"]], ["set_vlag", "Vermögenswirksame Leistungen AG (€/Monat)", "„Vermögensb. AG-Anteil“"],
    ["set_bpfl", "Weitere steuerpflichtige Bezüge (€/Monat)", "leer = keine"],
    ["set_bfrei", "Weitere steuerfreie Bezüge (€/Monat)", "z. B. Sport-Abnutzungsentschädigung"],
    ["set_sonstabz", "Sonstige Abzüge vom Netto (€/Monat)", "z. B. VL-Anlage, Gewerkschaft, Sozialwerk"],
    ["set_duzvers", "DuZ in der Monatsabrechnung", "Folgemonat = die DuZ eines Monats wird erst mit der Besoldung des nächsten Monats gezahlt (DuZ Januar kommt mit der Februar-Besoldung). Die Monatsabrechnung zeigt darum die DuZ des Vormonats, alle anderen Zulagen aus dem Monat selbst.\nGleicher Monat = DuZ im selben Monat wie die Besoldung.\nGilt nur für die Monatsabrechnung (Gehalt + Zulagen). Zulagen-Blatt, Monats- und Jahres-PDF zeigen die DuZ weiter in dem Monat, in dem du sie verdient hast.", ["Folgemonat", "gleicher Monat"]]]],
  ["Steuer auf Zulagen", [["set_stmodus", "Rechenart", "Genau = Lohnsteuer-Formel · Prozent = einfache Schätzung", ["Genau", "Prozent"]],
    ["set_stkl", "Steuerklasse", "steht auf der Bezügemitteilung", ["I", "II", "III", "IV", "V", "VI"]],
    ["set_kfb", "Kinderfreibeträge (Zahl)", "0 = keine · z. B. 0,5 / 1 / 2 · zählt nur für Kirchensteuer und Soli"],
    ["set_stbrutto", "Steuerbrutto lfd. im Monat ohne Zulagen (€)", "nur wenn Besoldung aus · Bezügemitteilung „Steuerbrutto, lfd.“"],
    ["set_pkv", "Private Kranken-/Pflegeversicherung (€/Monat)", "Bezügemitteilung „PKV Basistarif KV/PV“"],
    ["set_lstref", "Nur wenn PKV unbekannt: Lohnsteuer lfd. (€)", "gleicher Monat wie Steuerbrutto · daraus wird die PKV ermittelt"],
    ["set_faktor", "Faktor (nur Steuerklasse IV)", "leer oder 0 = ohne Faktor · z. B. 0,950"],
    ["set_stfb", "Steuerfreibetrag im Monat (€)", "Bezügemitteilung „Monatsfreibetrag“ · meist 0"],
    ["set_kist", "Kirchensteuer", "", ["Ja", "Nein"]], ["set_kistland", "Kirchensteuer-Satz Land (%)", "Rheinland-Pfalz 9 · Bayern/BW 8"],
    ["set_lst", "Nur Rechenart Prozent: Grenzsteuersatz (%)", "z. B. 30"], ["set_kistsatz", "Nur Rechenart Prozent: KiSt (% der Lohnsteuer)", "z. B. 8,2"], ["set_soli", "Nur Rechenart Prozent: Soli (% der Lohnsteuer)", "meist 0"], ["set_dwzfrei", "Zulage wechselnde Zeiten steuerfrei", "Nein = steuerpflichtig (BFH VI R 20/16)", ["Ja", "Nein"]]]],
  ["Pausen und Zusatzurlaub", [["set_daapause", "DaA: Pause automatisch (§ 5 AZV)", "Dienst an Amtsstelle: ab mehr als 6 Std. 30 Min., ab mehr als 9 Std. 45 Min. Pause abziehen. Eine größere eingetragene Pause gilt. Außendienst (AD) ohne automatische Pause.", ["Ja", "Nein"]], ["set_pauseanr", "Pausen anrechnen (Wechseldienst)", "wenn Dienstpaare erfüllt …", ["Ja", "Nein"]], ["set_pausenacht", "… und Nachtstd. mindestens", ""], ["set_zunacht", "Zusatzurlaub: Nachtstd. je ½ Tag", ""], ["set_zumax", "Zusatzurlaub: Übertrag höchstens", ""]]],
  ["Urlaub, Zusatzurlaub Abs. 2 und Termine", [["set_urlaub", "Urlaubsanspruch pro Jahr (Tage)", "§ 5 Abs. 1 EUrlV"], ["set_zunacht2", "Abs. 2: Nachtstd. je Urlaubstag", "ohne Wechseldienst"], ["set_zumax2", "Abs. 2: Übertrag ins Folgejahr höchstens", ""], ["set_zumaxtage", "Zusatzurlaub höchstens pro Jahr (Tage)", ""], ["set_zuextra", "Weitere Zusatzurlaubstage von Hand", "zusätzlich zu Abs. 5"], ["set_tsport", "Sport – Soll pro Jahr", ""], ["set_tschiess", "Schießen – Soll pro Jahr", ""], ["set_ttest", "Schießtest – Soll pro Jahr", ""], ["set_tetr", "Einsatztraining – Soll pro Jahr", ""]]]];
// 1.77: Zuschlag bei Hinausschieben des Ruhestands (§ 7a BBesG i. V. m. § 53 BBG)
GROUPS.push(["Hinausschieben des Ruhestands", [
  ["set_hr", "Zuschlag berechnen", "Was ist das? Wer später in den Ruhestand geht, bekommt nach § 7a Abs. 1 BBesG einen Zuschlag von 10 % des Grundgehalts.\nVoraussetzung: Der Ruhestand wird nach § 53 Abs. 1 bis 3 BBG hinausgeschoben, das heißt auf deinen Antrag hin um bis zu 3 Jahre. Dafür muss ein dienstliches Interesse bestehen, und du musst mindestens die Hälfte der regelmäßigen Arbeitszeit arbeiten. Den Antrag stellst du spätestens 6 Monate vor der Altersgrenze.\nDer Zuschlag ist steuerpflichtig, zählt aber nicht fürs Ruhegehalt. Es gibt ihn nicht zusätzlich zum Altersteilzeit-Zuschlag (§ 6 Abs. 2 BBesG) und nicht zusammen mit einem Zuschlag nach § 6 Abs. 3 BBesG.\nIn der App: Er erscheint als eigene Zeile beim Gehalt und fließt in Steuerbrutto, Lohnsteuer und Monatsabrechnung ein. Er wirkt nur, wenn unter „Einkommen“ „Gehalt mitrechnen = Ja“ steht und dein Grundgehalt eingetragen ist.", ["Nein", "Ja"]],
  ["set_hrab", "Zuschlag ab", "Ab wann? Ab dem Monat nach Erreichen der gesetzlichen Altersgrenze. Hast du dann aber den Höchstruhegehaltssatz von 71,75 % noch nicht erreicht, beginnt der Zuschlag erst im Monat nach Erreichen dieses Satzes.\nWann du den Höchstsatz erreichst, steht in deiner Versorgungsauskunft. Die bekommst du bei der Versorgungsstelle oder im Bescheid zum Hinausschieben.\nTrag hier den ersten Tag dieses Monats ein. Die App rechnet ab diesem Monat.", "date"],
  ["set_hrbis", "Zuschlag bis (optional)", "Bis wann? Der Zuschlag läuft, solange der Ruhestand hinausgeschoben ist, also bis zum letzten Diensttag. Danach beginnt der Ruhestand.\nTrag hier den letzten Diensttag ein. Lässt du das Feld leer, rechnet die App den Zuschlag ohne Ende weiter.", "date"],
  ["set_hrsatz", "Zuschlag (% des Grundgehalts)", "Der gesetzliche Satz nach § 7a Abs. 1 BBesG ist 10 %. Grundlage ist das Grundgehalt, das du unter „Einkommen“ eingetragen hast. Bei Teilzeit ist das schon das gekürzte Grundgehalt.\nNur ändern, wenn sich das Gesetz ändert. Bekommst du nur die 5 % nach Abs. 2 (siehe unten), trag hier 0 ein."],
  ["set_hr2", "Weitere 5 % nach § 7a Abs. 2", "Was ist das? Nach § 7a Abs. 2 BBesG gibt es zusätzlich 5 % des Grundgehalts, insgesamt also 15 %.\nVoraussetzung ist eine förmliche Entscheidung der obersten Dienstbehörde, beim Zoll also des Bundesministeriums der Finanzen, oder einer Stelle, die es dafür bestimmt hat. Diese Stelle muss festlegen, dass gerade deine Funktion weiter wahrgenommen werden muss, um ein Ergebnis zu erreichen, das\n1. im besonderen öffentlichen Interesse liegt,\n2. unaufschiebbar und zeitgebunden ist und\n3. im Inland erreicht werden soll.\nGedacht ist das für Ausnahmefälle, zum Beispiel ein wichtiges Projekt, das nur du mit deinem Wissen termingerecht zu Ende bringen kannst. Ein normales Hinausschieben reicht dafür nicht.\nDiese 5 % gibt es ab dem Monat nach Erreichen der Altersgrenze, auch wenn der Höchstruhegehaltssatz noch nicht erreicht ist. Auch dieser Zuschlag ist steuerpflichtig und zählt nicht fürs Ruhegehalt.\nNur auf Ja stellen, wenn diese Entscheidung schriftlich vorliegt. Sie steht dann auch auf deiner Bezügemitteilung.", ["Nein", "Ja"]]]]);
// 1.93: PDF-Versand mit Erinnerung (nur auf Wunsch; kein Server – Versand über das Teilen-Menü des Geräts)
GROUPS.push(["PDF-Versand", [
  ["set_pv", "Erinnerung an den PDF-Versand", "Was macht das? Ab dem eingestellten Tag im Monat erscheint beim Öffnen der App oben ein Hinweis: „PDFs für <Vormonat> versenden“.\nMit „Jetzt versenden“ erstellt die App die ausgewählten PDFs des Vormonats und öffnet das Teilen-Menü. Dort „Mail“ wählen – die PDFs hängen schon an. Die Empfänger-Adresse wird vorher in die Zwischenablage kopiert: im Feld „An“ lange tippen und „Einsetzen“.\nMit „Diesmal nicht“ ist der Hinweis für diesen Monat weg.\nWarum nicht ganz automatisch? Ein automatischer Versand ginge nur über einen fremden Server, der deine Daten bekommt. Das will die App nicht: alles bleibt auf deinem Gerät, du drückst selbst auf Senden.\nStandard: Nein. Jeder entscheidet selbst, ob er das nutzt.", ["Nein", "Ja"]],
  ["set_pvmail", "E-Mail-Adresse (Empfänger)", "Wohin die PDFs gehen sollen, z. B. an dich selbst oder an die Stelle, die den Nachweis bekommt. Die Adresse bleibt nur auf diesem Gerät gespeichert. Versand in eigener Verantwortung.", "text"],
  ["set_pvtag", "Erinnern ab Tag im Monat", "Ab diesem Tag im neuen Monat erscheint der Hinweis für den Vormonat, bis du versendest oder „Diesmal nicht“ tippst. Beispiel: 3 = ab dem 3. des Monats.", ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "12", "15", "20", "25", "28"]],
  ["set_pv_mon", "Arbeitszeitnachweis (Monat)", "", ["Ja", "Nein"]],
  ["set_pv_zul", "Zulagen (Monat)", "", ["Ja", "Nein"]],
  ["set_pv_abr", "Monatsabrechnung (Monat)", "Nur möglich, wenn unter Einkommen „Gehalt mitrechnen“ an ist. Sonst wird sie übersprungen.", ["Nein", "Ja"]],
  ["set_pv_jahr", "Jahresübersicht (Stand Vormonat)", "", ["Nein", "Ja"]],
  ["set_pv_zu", "Zusatzurlaub-Nachweis (Stand Vormonat)", "", ["Nein", "Ja"]]]]);
Object.assign(DEFAULTS, {set_pv: "Nein", set_pvmail: "", set_pvtag: "3", set_pv_mon: "Ja", set_pv_zul: "Ja", set_pv_abr: "Nein", set_pv_jahr: "Nein", set_pv_zu: "Nein"});
// 2.01: Barrierefreiheit – app-eigene Einstellungen (VoiceOver selbst kann eine Web-App nicht schalten)
GROUPS.push(["Barrierefreiheit", [
  ["set_a11y_text", "Textgröße", "Wie iPhone = so groß, wie am iPhone eingestellt (Einstellungen → Anzeige & Helligkeit → Textgröße bzw. Bedienungshilfen → Anzeige & Textgröße → Größerer Text). Oder hier fest wählen: Normal (100 %), Groß (115 %), Sehr groß (130 %), Riesig (150 %). Alles in der App wird größer, auch die Knöpfe; die untere Leiste bleibt gleich.", ["Wie iPhone", "Normal", "Groß", "Sehr groß", "Riesig"]],
  ["set_a11y_vorlesen", "Vorlesen", "Die App liest selbst vor, auch ohne VoiceOver:\n• Jedes Antippen liest vor, was du angetippt hast (der Knopf macht trotzdem seine Arbeit).\n• Der runde 🔊-Knopf unten rechts liest die ganze Ansicht vor, die gerade offen ist. Nochmal tippen = Stopp.\nDie Stimme ist die deutsche Stimme des iPhones. Ist VoiceOver an, braucht man das nicht.", ["Nein", "Ja"]],
  ["set_a11y_tempo", "Vorlese-Tempo", "", ["Normal", "Langsam", "Schnell"]],
  ["set_a11y_kontrast", "Hoher Kontrast", "Graue Schrift wird dunkler (bzw. heller im Dunkelmodus), Linien und Kartenränder kräftiger. Hilft bei Sonne oder schwachen Augen.", ["Nein", "Ja"]],
  ["set_a11y_fett", "Fette Schrift", "Alle Texte etwas dicker.", ["Nein", "Ja"]],
  ["set_a11y_bewegung", "Bewegung reduzieren", "Keine Animationen beim Öffnen von Fenstern und Aufklappen. Ist am iPhone „Bewegung reduzieren“ an (Bedienungshilfen → Bewegung), hält sich die App sowieso daran.", ["Nein", "Ja"]],
  ["set_a11y_links", "Links unterstreichen", "Antippbare Textlinks werden unterstrichen, damit man sie nicht nur an der Farbe erkennt.", ["Nein", "Ja"]],
  ["set_a11y_ferien", "Ferien-Schrift ausblenden", "Das blasse Wasserzeichen „Weihnachtsferien“ usw. in der Monatsliste. Ausblenden, wenn es beim Lesen stört (VoiceOver liest die Ferien trotzdem vor).", ["Zeigen", "Ausblenden"]]]]);
Object.assign(DEFAULTS, {set_a11y_text: "Wie iPhone", set_a11y_vorlesen: "Nein", set_a11y_tempo: "Normal", set_a11y_kontrast: "Nein", set_a11y_fett: "Nein", set_a11y_bewegung: "Nein", set_a11y_links: "Nein", set_a11y_ferien: "Zeigen"});
// Faltmenüs: thematisch sortiert (die Felder selbst stehen oben in GROUPS)
const ITEM = {}; GROUPS.forEach(([, it]) => it.forEach(x => ITEM[x[0]] = x));
const FOLDS = [
  ["pers", "👤", "Persönliche Angaben", "Name, Amt, Dienststelle, Eintritt, Dienstjubiläen", ["name", "amtsbez", "set_gebjahr", "orgeinheit", "set_ort", "stellenz", "persnr", "#Dienstjubiläum", "set_eintritt", "set_djbeginn", "set_dj25", "set_dj40", "set_dj50", "set_djtage"]],
  ["az", "🕒", "Arbeitszeit und Stunden", "Regelzeit, Feiertage, Netto/Ist, Mobiles Arbeiten, Pausen", ["arbeitszeit", "set_regel", "set_bl", "set_hsfrei", "#Stunden", "set_weregel", "set_warn", "set_mehr", "set_manni", "set_nfest", "set_nfestbis", "#Mobiles Arbeiten", "set_mobil", "set_mobilpause", "#Pausen (Wechseldienst)", "set_daapause", "set_pauseanr", "set_pausenacht", "#Arbeitsschutz", "set_ruhe"]],
  ["vorl", "📋", "Dienstvorlagen", "Häufige Dienste mit Namen – ein Tipp trägt alles ein", ["@vorl"]],
  ["abw", "🌴", "Urlaub, DA, F-Tage, Krank", "Urlaubsanspruch, Schulferien, Abzüge, F-Tag-Abgleich", ["set_urlaub", "set_ferien", "set_abzugda", "set_abzugf", "set_fwe", "set_krplan"]],
  ["zu", "☾", "Zusatzurlaub § 12 EUrlV", "Nachtstunden je Tag, Überträge, Höchstgrenzen", ["#Abs. 1 (Wechseldienst)", "set_zunacht", "set_zumax", "#Abs. 2 (Nachtstunden)", "set_zunacht2", "set_zumax2", "#Gesamt", "set_zumaxtage", "set_zuextra"]],
  ["zul", "💶", "Zulagen", "DuZ, Zulage wechselnde Zeiten, Tagegeld", ["#DuZ – Dienst zu ungünstigen Zeiten", "set_sf", "set_sa", "set_saab", "set_nacht", "set_sonderab", "set_duzmin", "#Zulage für Dienst zu wechselnden Zeiten", "set_dwzan", "set_dwzsatz", "set_dwzmax", "set_dwzerh", "set_dwzzus", "set_paare", "set_wzmin", "set_wzmax", "set_dwznacht", "set_dwzueb", "#Tagegeld", "set_tgsatz", "set_tgmin", "set_ruest", "set_tgohne"]],
  ["ein", "🧾", "Einkommen: Gehalt und Steuer", "Besoldung selbst eintragen, Lohnsteuer, Kirchensteuer", ["#Steuer", "set_stmodus", "set_stkl", "set_kfb", "set_stbrutto", "set_pkv", "set_lstref", "set_faktor", "set_stfb", "set_kist", "set_kistland", "set_dwzfrei", "#Nur bei Rechenart Prozent", "set_lst", "set_kistsatz", "set_soli", "#Gehalt (Besoldung)", "set_bes", "set_besgr", "set_gg", "set_amtz", "set_az", "set_polz", "set_pz", "set_fzverh", "set_fz1", "set_fzk", "set_fzkb", "set_vlj", "set_vlag", "set_bpfl", "set_bfrei", "set_sonstabz", "set_duzvers"]],
  ["hund", "🐕", "Hundewesen", "Aufwandsentschädigung, Pflegezeit, Tierarzt", ["set_hund", "set_hundort", "set_hundae1", "set_hundae2", "set_hundst", "set_hundmin", "set_hundtage", "@hz"]],
  ["term", "🎯", "Termine (Soll pro Jahr)", "Sport, Schießen, Schießtest, Einsatztraining", ["set_tsport", "set_tschiess", "set_ttest", "set_tetr"]],
  ["hr", "⏳", "Ruhestand hinausschieben", "Zuschlag § 7a BBesG: 10 % vom Grundgehalt", ["set_hr", "set_hrab", "set_hrbis", "set_hrsatz", "set_hr2"]],
  ["onl", "📡", "Online-Daten: Ferien, Feiertage, Sport", "Aktualisieren, Sport im Kalender, Handkorrekturen", ["@onl", "#Sport im Kalender", "set_sp_bl1", "set_sp_bl2", "set_sp_dfb", "set_sp_ucl", "set_sp_uel", "set_sp_tur", "set_sp_f1", "set_spteam", "set_spauto", "#Handkorrekturen (haben Vorrang)", "@korr"]],
  ["pv", "✉️", "PDF-Versand mit Erinnerung", "Monats-PDFs an eine Adresse, Erinnerung ab einem Tag", ["set_pv", "set_pvmail", "set_pvtag", "#Welche PDFs?", "set_pv_mon", "set_pv_zul", "set_pv_abr", "set_pv_jahr", "set_pv_zu", "@pv"]],
  ["a11y", "♿", "Barrierefreiheit", "Textgröße, Kontrast, Vorlesen", ["set_a11y_text", "set_a11y_kontrast", "set_a11y_fett", "set_a11y_bewegung", "set_a11y_links", "set_a11y_ferien", "#Vorlesen", "set_a11y_vorlesen", "set_a11y_tempo", "@a11y", "#🎨 Aussehen: Farben, Ecken, Schrift", "@aus"]],
  ["sich", "💾", "Sicherung", "Daten sichern, laden, Standard", ["@sich"]]];
const foldOpen = new Set(); let setTab = "kern";
$("setBody").addEventListener("click", e => { const b = e.target.closest("[data-stab]"); if (!b) return; setTab = b.dataset.stab; fillSettings(); $("setBody").scrollTop = 0; });
function fillSettings() {
  let h = `<div class="verb"><span id="verBox">${esc(APP_STAND.split(" · ").slice(0, 2).join(" · "))}</span><span class="vl"><span class="mz"><button class="lnk" id="foldAll">alle auf</button> · <button class="lnk" id="foldNone">alle zu</button></span></span></div>`;
  const A11Y_KURZ = {set_a11y_kontrast: "dunklere Schrift, kräftige Rahmen", set_a11y_fett: "alle Texte etwas dicker", set_a11y_bewegung: "keine Animationen beim Öffnen der Fenster",
    set_a11y_links: "Textlinks unterstrichen, nicht nur farbig", set_a11y_ferien: "kein blasses „Weihnachtsferien“ usw. im Monat", set_a11y_vorlesen: "liest Angetipptes und ⓘ-Erklärungen vor – auch ohne VoiceOver; 🔊 unten rechts liest die ganze Ansicht"};
  const zeile = ([n, l, info, opts]) => {
    if (A11Y_KURZ[n] && Array.isArray(opts) && opts.length === 2) { const on = setting(n) === opts[1];
      return `<label class="chk"><input type="checkbox" data-s="${n}" data-on="${esc(opts[1])}" data-off="${esc(opts[0])}"${on ? " checked" : ""}><span><b>${esc(l)}</b><small>${esc(A11Y_KURZ[n])}</small></span></label>`; }
      const v = setting(n);
      const ctl = Array.isArray(opts) ? `<select data-s="${n}" aria-label="${esc(l)}">${opts.map(o => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : opts === "date" ? `<input type="date" data-s="${n}" value="${esc(v)}">`
        : `<input data-s="${n}" ${opts === "text" ? (n === "name" ? 'autocomplete="name"' : n === "set_pvmail" ? 'type="email" inputmode="email" autocomplete="email" autocapitalize="off"' : 'autocomplete="off"') : 'inputmode="decimal"'} value="${esc(v)}" placeholder="${esc(DEFAULTS[n] || "")}">`;
      return `<div class="set"${opts === "text" || opts === "date" || n === "set_bl" || (info && info.length > 200) ? ' style="grid-template-columns:1fr"' : ""}><div class="lt">${esc(l)}${info ? ` <button class="ib" data-ib aria-label="Info zu ${esc(l)}">i</button><small class="inf">${esc(info)}</small>` : ""}</div>${ctl}</div>`;
  };
  const sich = `<button class="btn small" id="dsShow" style="width:100%;margin:0 0 10px">🔒 Datenschutz und Haftung</button><p class="note" style="margin:0 0 10px">Alle Monate und Einstellungen als Datei sichern oder auf ein neues Handy übertragen.</p>
    <div class="grid2"><button class="btn" id="bkSave">Sicherung speichern</button><button class="btn" id="bkLoad">Sicherung laden</button></div>
    <div class="set"><div class="lt">Erinnerung an die Sicherung<small>Hinweis auf der Startseite, wenn die letzte Sicherung so lange her ist</small></div><select data-s="set_bakt">${[["7", "nach 7 Tagen"], ["14", "nach 14 Tagen"], ["30", "nach 30 Tagen"], ["Aus", "Aus"]].map(([v, l]) => `<option value="${v}"${setting("set_bakt") === v ? " selected" : ""}>${l}</option>`).join("")}</select></div>
    <p class="note" style="margin:0 0 6px">${bakZuletzt() ? "Letzte Sicherung auf diesem Gerät: " + bakZuletzt().toLocaleDateString("de-DE") : "Auf diesem Gerät noch keine Sicherung gespeichert."}</p>
    <button class="btn ghost" id="setReset" style="width:100%;margin-top:6px">Alle Sätze auf Standard zurücksetzen</button>
    <p class="note" id="syncSet">${esc(syncNote)}</p><p class="note">App-Stand: ${APP_STAND}</p>`;
  const einfach = setting("set_einfach") === "Ja", stGesetzt = ["set_stbrutto", "set_pkv", "set_stkl", "set_kfb", "set_faktor", "set_lstref", "set_stfb"].some(k => state.settings[k]);
  const aus = id => einfach && ((id === "ein" && setting("set_bes") !== "Ja" && !stGesetzt));  // 1.73: Hundewesen steht vorne und bleibt immer sichtbar
  const ausN = FOLDS.filter(f => aus(f[0])).map(f => f[2].split(":")[0]);
  h += `<div class="set" style="margin:0 0 10px;background:var(--card);border-radius:14px;padding:8px 12px"><div class="lt">Einfache Ansicht<small>${ausN.length ? "ausgeblendet, solange nicht benutzt: " + esc(ausN.join(", ")) : "blendet Selten-Genutztes aus, solange es aus ist"}</small></div><select data-s="set_einfach"><option${einfach ? " selected" : ""}>Ja</option><option${einfach ? "" : " selected"}>Nein</option></select></div>`;
  const TABS = [["kern", "Dienst", ["az", "zul", "hund", "vorl", "abw", "zu", "term", "pers"], "🕒", "Dienst: Arbeitszeit und Zulagen"], ["extra", "Extras", ["onl", "pv", "ein", "hr", "sich"], "🧩", "Extras und Sicherung"], ["a11y", "Barriere\u00ADfrei", ["a11y"], "♿", ""], ["anl", "Anleitung", [], "📖", "Anleitung öffnen"]];
  const tab = TABS.find(x => x[0] === setTab) || TABS[0];
  { const re = /<div class="set" style="margin:0 0 10px;background:var\(--card\)[\s\S]*?<\/select><\/div>/, mE = h.match(re); h = h.replace(re, "");
    h += `<div class="pltab stab" role="tablist">${TABS.map(([k, l, , ic, lang]) => k === "anl" ? `<button role="tab" aria-selected="false" data-anl aria-label="${lang}"><i aria-hidden="true">${ic}</i>${l}</button>` : `<button role="tab" data-stab="${k}" class="${k === tab[0] ? "on" : ""}" aria-selected="${k === tab[0]}"${lang ? ` aria-label="${lang}"` : ""}><i aria-hidden="true">${ic}</i>${l}</button>`).join("")}</div>`;
    if (mE) h += tab[0] === "extra" ? mE[0] : mE[0].replace('<div class="set"', '<div hidden class="set"'); }
  const tabVon = id => (TABS.find(x => x[2].includes(id)) || TABS[0])[0];
  if (tab[0] === "kern") { const J = new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear(); // ab Oktober schon das neue Jahr vorbereiten
    h += `<button class="fold fcard" data-uvopen="${J}"><i aria-hidden="true">🔄</i><span>Übertrag Vorjahr<small>Alle Stände vom 31.12.${J - 1} auf einen Blick: Überstunden, Urlaub, Nachtstunden, F-Tage</small></span><b class="chev" aria-hidden="true">›</b></button>`; }
  TABS.flatMap(x => x[2]).map(id => FOLDS.find(f => f[0] === id)).filter(Boolean).forEach(([id, ic, t, hint, keys]) => { if (aus(id)) return;
    let b = "", inG = false;
    keys.forEach(k => { if (k[0] === "#") { b += (inG ? "</div>" : "") + `<div class="fg" data-fg="${esc(k.slice(1))}"><h4 class="fsub">${esc(k.slice(1))}</h4>`; inG = true; } else if (k === "@hz") b += hzHtml().replace('class="sec" id="hzSec"', 'id="hzSec" style="margin-top:14px"').replace(/<h3>/, '<h4 class="fsub">').replace("</h3>", "</h4>"); else if (k === "@sich") b += sich; else if (k === "@pv") b += pvHtml(); else if (k === "@a11y") b += a11yHtml(); else if (k === "@aus") b += window.aussehen ? `<p class="note" style="margin:0 0 10px">Am Farbbalken ziehen oder einen Vorschlag antippen. Textfarben passt die App so an, dass sie immer gut lesbar bleiben.</p>` + window.aussehen.html() : ""; else if (k === "@vorl") b += vorlHtml(); else if (k === "@onl") b += onlHtml(); else if (k === "@korr") b += `<div id="korrBox">${korrHtml()}</div>`; else if (ITEM[k]) b += zeile(ITEM[k]); }); if (inG) b += "</div>";
    const an = id === "hund" && setting("set_hund") === "Ja" ? " · an" : id === "ein" && setting("set_bes") === "Ja" ? " · Gehalt an" : "";
    if (tabVon(id) === tab[0] && tab[2].length === 1) { h += `<section class="fold flat" data-fold="${id}" aria-label="${esc(t)}"><div class="fb">${b}</div></section>`; return; }
    h += `<details class="fold" data-fold="${id}"${foldOpen.has(id) ? " open" : ""}${tabVon(id) !== tab[0] ? " hidden" : ""}><summary><i>${ic}</i><span>${esc(t)}<small>${esc(hint + an)}</small></span><b class="chev">›</b></summary><div class="fb">${b}</div></details>`;
  });
  if (tab[0] === "extra") h += `<button class="fold fcard" data-wasneu><i aria-hidden="true">✨</i><span>Was ist neu?<small>${esc(APP_VERSION)} – alle Änderungen der letzten Versionen</small></span><b class="chev" aria-hidden="true">›</b></button>`;
  $("setBody").innerHTML = h;
  { const mehr = tab[2].length > 1; $("setBody").querySelectorAll(".verb .mz").forEach(x => x.hidden = !mehr); }
  $("setBody").querySelectorAll("details.fold").forEach(d => d.addEventListener("toggle", () => { if (d.open) foldOpen.add(d.dataset.fold); else foldOpen.delete(d.dataset.fold); }));
  $("verBox").onclick = planTap;
  $("foldAll").onclick = () => $("setBody").querySelectorAll("details.fold").forEach(d => d.open = true);
  $("foldNone").onclick = () => $("setBody").querySelectorAll("details.fold").forEach(d => d.open = false);
  hzWire(); vorlWire();
  $("bkSave").onclick = saveBackup; $("bkLoad").onclick = () => $("restoreIn").click();
  $("setReset").onclick = () => confirmDlg("Alle Sätze und Regeln auf Standard zurücksetzen? Name und eingetragene Tage bleiben.", "Zurücksetzen", () => {
    const keep = {}; ["set_sp_bl1", "set_sp_bl2", "set_sp_dfb", "set_sp_ucl", "set_sp_uel", "set_sp_tur", "set_sp_f1", "set_spteam", "set_spauto", "set_a11y_text", "set_a11y_kontrast", "set_a11y_fett", "set_a11y_bewegung", "set_a11y_links", "set_a11y_ferien", "set_a11y_vorlesen", "set_a11y_tempo", "set_pv", "set_pvmail", "set_pvtag", "set_pv_mon", "set_pv_zul", "set_pv_abr", "set_pv_jahr", "set_pv_zu", "set_ort", "stellenz", "persnr", "set_eintritt", "set_djbeginn", "set_dj25", "set_dj40", "set_dj50", "set_djtage", "set_ruhe", "set_einfach", "set_ferien", "set_fwe", "set_krplan", "set_hund", "set_hundort", "set_hundst", "name", "amtsbez", "set_gebjahr", "arbeitszeit", "orgeinheit", "set_stkl", "set_kfb", "set_stbrutto", "set_pkv", "set_faktor", "set_stfb", "set_kist", "set_bes", "set_besgr", "set_gg", "set_amtz", "set_az", "set_polz", "set_pz", "set_fzverh", "set_fz1", "set_fzk", "set_fzkb", "set_vlj", "set_vlag", "set_bpfl", "set_bfrei", "set_sonstabz", "set_lstref", "set_kistland", "set_hr", "set_hrab", "set_hrbis", "set_hrsatz", "set_hr2"].forEach(k => { if (state.settings[k] !== undefined) keep[k] = state.settings[k]; });
    state.settings = Object.assign(keep, {_zeiten: state.settings._zeiten, _zinfo: state.settings._zinfo, _calopt: state.settings._calopt, _lastp: state.settings._lastp, _wezu: state.settings._wezu, _planer: state.settings._planer, _plan: state.settings._plan, _korr: state.settings._korr, _pvDone: state.settings._pvDone, _pdfopt: state.settings._pdfopt}); state.settingsT = Date.now(); persist("settings"); fillSettings(); render(); toast("Standardwerte gesetzt.");
  });
}
$("setBody").addEventListener("change", e => {
  const i = e.target.closest("[data-s]"); if (!i) return;
  state.settings[i.dataset.s] = i.type === "checkbox" ? (i.checked ? i.dataset.on : i.dataset.off) : i.value.trim(); state.settingsT = Date.now(); persist("settings"); render(); if (i.dataset.s === "set_einfach") fillSettings(); else if (/^set_pv/.test(i.dataset.s) && $("pvBox")) $("pvBox").outerHTML = pvHtml(); if (/^set_a11y/.test(i.dataset.s)) a11yAnwenden();
});
// Hundewesen: zusätzliche Zeiten mit Datum (Tierarzt / Sonstiges) – landen beim jeweiligen Tag (Felder htz/hso)
const HZ = [["htz", "Tierarzt"], ["hso", "Sonstiges mit Hund"]];
function hzListe(y) {
  const L = [];
  for (let m = 1; m <= 12; m++) { const md = state.months[mkey(y, m)]; if (!md || !md.days) continue;
    Object.keys(md.days).map(Number).sort((a, b) => a - b).forEach(t => HZ.forEach(([f, l]) => { const v = num(md.days[t][f]); if (!isNaN(v) && v > 0) L.push({y, m, t, f, l, v}); })); }
  return L;
}
function hzHtml() {
  const L = hzListe(cur.y), heute = new Date(), dflt = cur.y + "-" + pad2(cur.m) + "-" + pad2(cur.y === heute.getFullYear() && cur.m === heute.getMonth() + 1 ? heute.getDate() : 1);
  return `<div class="sec" id="hzSec"><h3>Hundewesen: zusätzliche Zeiten</h3>
    <p class="note" style="margin:0 0 8px">Tierarzt oder sonstige Termine mit dem Hund. Die Stunden kommen an diesem Tag zum Ist dazu${hundAn() ? "" : " (erst wenn „Diensthundeführer“ auf Ja steht)"}.</p>
    <div class="set" style="grid-template-columns:1fr"><div class="lt">Datum</div><input type="date" id="hzD" value="${dflt}"></div>
    <div class="set"><div class="lt">Art</div><select id="hzA">${HZ.map(([f, l]) => `<option value="${f}">${esc(l)}</option>`).join("")}</select></div>
    <div class="set"><div class="lt">Stunden<small>z. B. 1,5 · steht am Tag schon ein Wert, wird er ersetzt</small></div><input id="hzS" inputmode="decimal" placeholder="z. B. 1,5"></div>
    <button class="btn" id="hzAdd" style="width:100%;margin-top:6px">Eintragen</button>
    <div style="margin-top:10px">${L.length ? L.map(x => `<div class="set"><div class="lt">${WT[new Date(x.y, x.m - 1, x.t).getDay()]} ${pad2(x.t)}.${pad2(x.m)}.${x.y}<small>${esc(x.l)}</small></div><div style="display:flex;gap:8px;align-items:center;justify-content:flex-end"><b style="white-space:nowrap">${de(x.v)} Std.</b><button class="btn ghost" data-hzdel="${x.y}|${x.m}|${x.t}|${x.f}" style="padding:6px 10px">✕</button></div></div>`).join("")
      : `<p class="note" style="margin:0">Noch keine Einträge ${cur.y}.</p>`}</div></div>`;
}
function hzWire() {
  if (!$("hzAdd")) return;
  $("hzAdd").onclick = () => {
    const dv = $("hzD").value, v = num($("hzS").value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dv)) { toast("Bitte ein Datum wählen."); return; }
    if (isNaN(v) || v <= 0) { toast("Bitte Stunden eintragen, z. B. 1,5."); return; }
    const [y, m, t] = dv.split("-").map(Number), md = monthData(y, m, true);
    md.days[t] = md.days[t] || {}; md.days[t][$("hzA").value] = String($("hzS").value).trim(); md.t = Date.now(); persist("m-" + mkey(y, m));
    toast("Eingetragen: " + pad2(t) + "." + pad2(m) + "." + y); fillSettings(); render();
  };
  document.querySelectorAll("[data-hzdel]").forEach(b => b.onclick = () => {
    const [y, m, t, f] = b.dataset.hzdel.split("|"), Y = +y, M = +m, T = +t;
    confirmDlg("Eintrag vom " + pad2(T) + "." + pad2(M) + "." + Y + " löschen?", "Löschen", () => {
      const md = monthData(Y, M, true), d = md.days[T]; if (d) { delete d[f]; if (!behalten(d)) delete md.days[T]; }
      md.t = Date.now(); persist("m-" + mkey(Y, M)); fillSettings(); render();
    });
  });
}
$("setBtn").onclick = () => { fillSettings(); openSheet("setS"); };

// ---------- 1.94: Jahreskalender – jeder Tag farbig nach Art, Legende mit Erklärung, Summen (Jahr-Blatt + 2. Seite Jahres-PDF)
const JK_KAT = [
  ["ad", "Außendienst", "Art „AD“: Dienst draußen, zählt für Tagegeld (über 8 Std.).", [47, 111, 214]],
  ["b", "Büro (DaA)", "Art „DaA“ (Dienst an der Amtsstelle): Dienst im Büro.", [18, 130, 122]],
  ["d", "Dienst", "Tag mit Dienstzeiten ohne besondere Art.", [93, 106, 128]],
  ["mo", "Mobiles Arbeiten", "Art „Mobiles Arbeiten“: Arbeit von zu Hause.", [63, 122, 34]],
  ["u", "Urlaub", "Erholungsurlaub (inkl. Zusatzurlaub).", [232, 131, 58]],
  ["su", "Sonderurlaub", "Sonderurlaub, z. B. Dienstjubiläum.", [194, 58, 107]],
  ["k", "Krank", "Dienstunfähig krank.", [199, 58, 58]],
  ["da", "DA", "Dienstausgleich: freier Tag, die Stunden gehen vom Überstundenkonto ab.", [201, 161, 0]],
  ["f", "F-Tag / Freizeitausgleich", "F-Tag für einen Wochenend- oder Feiertagsdienst bzw. Freizeitausgleich.", [140, 91, 214]],
  ["fr", "frei", "Als „frei“ eingetragen (z. B. dienstfreier Tag).", [150, 160, 175]]];
const JK_NAME = {}; JK_KAT.forEach(([k, l]) => JK_NAME[k] = l);
function jkKat(d) {
  const a = d.art || "", hasT = (d.b1 && d.e1) || (d.b2 && d.e2);
  if (a === "Urlaub") return "u"; if (a === "Sonderurlaub") return "su"; if (a === "Krank") return "k"; if (a === "DA") return "da";
  if (a === "F" || a === "Freizeitausgleich") return "f"; if (a === "frei") return "fr";
  if (a === "AD") return "ad"; if (a === "B") return "b"; if (a === "Mobiles Arbeiten") return "mo";
  if (hasT || (a === "Dienst" && (d.nman || d.iman))) return "d";
  return "";
}
function jkDaten(y) {
  const cnt = {}, std = {}; JK_KAT.forEach(([k]) => { cnt[k] = 0; std[k] = 0; });
  let daStdSum = 0; const M = [];
  for (let m = 1; m <= 12; m++) {
    const md = monthData(y, m), R = calcMonth(y, m), n = new Date(y, m, 0).getDate(), set = R.S.set, T = [];
    for (let t = 1; t <= n; t++) {
      const d = md.days[t] || {}, k = jkKat(d), wd = new Date(y, m - 1, t).getDay(), ft = R.out["r" + t + "_feiertag"] || "";
      if (k) { cnt[k]++; if (["ad", "b", "d", "mo"].includes(k) && R.det[t]) std[k] += R.det[t].ist || 0; }
      if (k === "da") daStdSum += isNaN(set.abzugDA) ? set.regel : set.abzugDA;
      T.push({t, k, wd, ft});
    }
    M.push({m, T, S: R.S});
  }
  const sum = f => M.reduce((a, x) => a + (x.S[f] || 0), 0);
  return {M, cnt, std, daStd: daStdSum, ist: sum("ist"), soll: sum("soll"), saldo: sum("saldo"), dienst: cnt.ad + cnt.b + cnt.d + cnt.mo};
}
function jkHtml(y) {
  const J = jkDaten(y), h0 = new Date(), WK = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const mon = J.M.map(({m, T}) => {
    const lead = (T[0].wd + 6) % 7;
    return `<div class="jkm"><button class="jkh" data-jm="${m}">${MONATE_ANZ[m - 1]}</button><div class="jkg">${WK.map(w => `<i aria-hidden="true">${w[0]}</i>`).join("")}${"<span></span>".repeat(lead)}${T.map(x => {
      const heute = h0.getFullYear() === y && h0.getMonth() + 1 === m && h0.getDate() === x.t;
      const lab = x.t + ". " + MONATE_ANZ[m - 1] + (x.k ? ": " + JK_NAME[x.k] : "") + (x.ft ? ", " + x.ft : x.wd === 0 ? ", Sonntag" : x.wd === 6 ? ", Samstag" : "") + (heute ? ", heute" : "");
      return `<span role="img" aria-label="${esc(lab)}" class="${x.k ? "jk-" + x.k : ""}${x.ft ? " jft" : x.wd === 0 || x.wd === 6 ? " jwe" : ""}${heute ? " jhe" : ""}"${x.ft ? ` title="${esc(x.ft)}"` : ""}>${x.t}</span>`; }).join("")}</div></div>`; }).join("");
  const leg = JK_KAT.map(([k, l, info]) => `<div class="jkl"><span class="jkc jk-${k}"></span><span class="jkt"><b>${esc(l)}</b><small>${esc(info)}</small></span><b class="jkn">${J.cnt[k]}${J.std[k] ? `<small>${de(J.std[k])} Std.</small>` : k === "da" && J.cnt.da ? `<small>−${de(J.daStd)} Std.</small>` : ""}</b></div>`).join("");
  const zr = (l, v, b) => `<div class="zrow"><span>${b ? "<b>" + esc(l) + "</b>" : esc(l)}</span><b>${esc(v)}</b></div>`;
  return `<div class="sec jk"><h3>Jahreskalender ${y}</h3><div class="jkw">${mon}</div>
    <p class="note" style="margin:6px 0 10px"><b class="jftx">Orange Zahl</b> = Feiertag · graue Zahl = Wochenende · Rahmen = heute · Monatsname antippen öffnet den Monat.</p>
    <h4 class="fsub">Was die Farben bedeuten · Tage ${y}</h4>${leg}
    <div style="margin-top:8px">${zr("Diensttage gesamt", String(J.dienst), 1)}${zr("Stunden Ist " + y, de(J.ist) + " Std.")}${zr("Stunden Soll " + y, de(J.soll) + " Std.")}${zr("Mehr-/Minderstunden " + y, deS(J.saldo) + " Std.", 1)}</div>
    <p class="note">Diensttage = Außendienst + Büro + Dienst + Mobiles Arbeiten. Stunden bei diesen Arten = Ist-Stunden dieser Tage. DA = Stunden, die vom Überstundenkonto abgehen.</p></div>`;
}
// ---------- 1.96: lange Ansichten einklappbar (Jahr, Zulagen, Konten) – Überschrift + ⓘ, Standard zu, Zustand bleibt gespeichert
const KL_INFO = {
  j: [["Jahreskalender", "Alle Tage des Jahres farbig nach Art (Außendienst, Büro, Urlaub, Krank, DA …). Darunter die Legende mit Tagen und Stunden je Art."],
    ["Überträge aus dem Vorjahr", "Was aus dem Vorjahr mitgenommen wird: Überstunden, Resturlaub, Zusatzurlaub, Nachtstunden-Übertrag, offene F-Tage. Ändern unter „Konten“."],
    ["Urlaub", "Urlaub je Monat: Zusatzurlaub und Erholungsurlaub am Monatsanfang, genommen, Stand am Monatsende."],
    ["Zusatzurlaub", "Zusatzurlaub nach § 12 EUrlV: halbe Tage aus Wechseldienst (Abs. 1) und Tage aus Nachtstunden (Abs. 2), dazu die Überträge ins Folgejahr."],
    ["Wodurch", "Aufstellung Monat für Monat, woraus die Zusatzurlaubstage entstehen – aufgebaut wie der Nachweis der Dienststelle. Mit PDF."],
    ["Zulagen", "Alle Zulagen des Jahres: brutto, steuerfrei, steuerpflichtig, Abzüge und netto, je Monat."],
    ["Wochenenddienste", "Dienste am Wochenende bzw. Feiertag gegen genommene F-Tage, Monat für Monat, mit Stand."],
    ["Termine", "Sport, Schießen, Schießtest, Einsatztraining: wie viele erledigt sind und an welchen Tagen."],
    ["Monate", "Alle Monate mit Saldo, Überstunden, Nachtstunden-Übertrag und Zulagen. Antippen öffnet den Monat."]],
  z: [["Abrechnung", "Zulagen dieses Monats mit Steuer: was steuerfrei ist, was steuerpflichtig, die Abzüge und was netto bleibt."],
    ["Zulage für Dienst zu wechselnden Zeiten", "Schritt für Schritt: Nachtstunden, Grundbetrag, Erhöhung 0–6 Uhr, Wochenendzusatz, Höchstbetrag und Übertrag (§ 17a/§ 17b EZulV)."],
    ["Tagegeld", "Tage mit mehr als 8 Std. Außendienst und das Tagegeld dafür. Wird gesondert gezahlt."],
    ["Zusatzurlaub", "Was dieser Monat zum Zusatzurlaub nach § 12 EUrlV beiträgt."],
    ["Tage im Einzelnen", "Jeder Tag des Monats mit den Werten, aus denen die Zulagen entstehen."],
    ["Sätze", "Die verwendeten Zulagensätze und Grundbeträge. Ändern unter ⚙︎ → Zulagen."]],
  k: [["Überstunden", "Überstunden-Konto: Stand am Monatsanfang, Saldo des Monats, DA-Abzug und Stand am Monatsende. „Stand ändern“ = eigenen Wert eintragen."],
    ["Urlaub", "Urlaubskonto: Zusatzurlaub wird zuerst abgezogen, dann Erholungsurlaub. Mit Jubiläums-Sonderurlaub."],
    ["Zusatzurlaub", "Zusatzurlaub nach § 12 EUrlV: Stand, neu erarbeitet, Übertrag. Verbindlich ist die Personalstelle."],
    ["Nachtstunden", "Nachtstunden über dem Höchstbetrag der Zulage für wechselnde Zeiten, die in den Folgemonat übertragen werden."],
    ["Wochenende", "Für jeden Dienst am Wochenende/Feiertag steht ein F-Tag zu. Hier der Abgleich mit Stand."]]};
let klOffen = (() => { try { return new Set(JSON.parse(localStorage.getItem("arbeitszeit.klapp.v1") || "[]")); } catch (e) { return new Set(); } })();
const klSave = () => { try { localStorage.setItem("arbeitszeit.klapp.v1", JSON.stringify([...klOffen])); } catch (e) {} };
function klappen(box, view) {
  [...box.children].filter(el => el.tagName === "DIV" && (el.classList.contains("sec") || el.classList.contains("kk")) && el.querySelector(":scope > h3")).forEach(el => {
    const h3 = el.querySelector(":scope > h3"), titel = [...h3.childNodes].filter(n => n.tagName !== "I").map(n => n.textContent).join("").trim(), key = view + ":" + titel.replace(/\d{4}/g, "").replace(/\s+/g, " ").slice(0, 40);
    const info = ((KL_INFO[view] || []).find(([p]) => titel.replace(/^[^A-Za-zÄÖÜäöü]+/, "").startsWith(p)) || [])[1] || "";
    const end = el.classList.contains("kk") ? el.querySelector(".fr.end b") : null;
    // 2.00: Hülle trägt Karte + ⓘ, damit kein Knopf im aufklappbaren Kopf steckt (VoiceOver)
    const w = document.createElement("div"); w.className = el.className + " klw"; if (el.id) w.id = el.id; if (el.getAttribute("style")) w.setAttribute("style", el.getAttribute("style"));
    const d = document.createElement("details"); d.className = "klp";
    const sm = document.createElement("summary");
    h3.remove(); h3.style.margin = "0";
    sm.innerHTML = `<div class="klh">${h3.outerHTML}${end ? `<b class="klv">${esc(end.textContent)}</b>` : ""}${info ? `<span class="klsp" aria-hidden="true"></span>` : ""}<b class="chev" aria-hidden="true">›</b></div>`;
    d.appendChild(sm); if (info) { const p = document.createElement("p"); p.className = "note inf"; p.textContent = info; d.appendChild(p); }
    while (el.firstChild) d.appendChild(el.firstChild);
    if (klOffen.has(key)) d.open = true;
    d.addEventListener("toggle", () => { if (d.open) klOffen.add(key); else klOffen.delete(key); klSave(); });
    w.appendChild(d);
    if (info) { const b = document.createElement("button"); b.className = "ib klib"; b.type = "button"; b.textContent = "i"; b.setAttribute("aria-label", "Info zu " + titel); b.setAttribute("data-ib", "");
      w.appendChild(b); }
    el.replaceWith(w);
  });
}
const klAuf = el => { const d = el && el.closest("details"); if (d) d.open = true; };
// ---------- Jahr (wie Blatt „Jahresübersicht“)
let jY = cur.y;
const VJ = [["ue", "Überstunden aus dem Vorjahr (Std.)", "Minus mit − eingeben"], ["nvor", "Nachtstd.-Übertrag (Zulage)", "Spalte „Übertrag Nachtstd.“ im Dezember"],
  ["zu1", "Zusatzurlaub-Nachtstd. Übertrag Abs. 1", "„ZU Übertrag Abs. 1“ im Dezember"], ["zu2", "Zusatzurlaub-Nachtstd. Übertrag Abs. 2", "„Übertrag Abs. 2 ins Folgejahr“"],
  ["rest", "Resturlaub aus dem Vorjahr (Tage)", "Erholungsurlaub, ohne Zusatzurlaub"], ["zuvj", "Zusatzurlaub aus dem Vorjahr (Tage)", "im Vorjahr erarbeitet, jetzt nehmbar"],
  ["fvj", "F-Tage offen aus dem Vorjahr", "Wochenenddienste, für die noch kein F-Tag genommen wurde · Minus = zu viel genommen"]];
function vglHtml(y, Y) {
  const hat = Object.keys(state.months).some(k => k.startsWith((y - 1) + "-") && Object.keys(state.months[k].days || {}).length);
  let b = `<details class="sec vgl"${vglOpen ? " open" : ""}><summary><h3 style="margin:0">Vergleich mit ${y - 1}</h3><b class="chev">›</b></summary>`;
  if (!hat) return b + `<p class="note">Für ${y - 1} sind keine Tage eingetragen, deshalb gibt es noch keinen Vergleich.</p></details>`;
  const V = calcYear(y - 1), a1 = Y.ms.map(x => x.S.saldo), a0 = V.ms.map(x => x.S.saldo), z1 = Y.ms.map(x => x.S.gesamt), z0 = V.ms.map(x => x.S.gesamt);
  const sum = A => A.reduce((p, x) => p + x, 0);
  const leg = `<div class="vleg"><span><i class="c1"></i>${y}</span><span><i class="c0"></i>${y - 1}</span></div>`;
  b += `<div class="zrow"><span>Überstunden (Monatssalden)</span><b>${deS(sum(a1))} <small style="color:var(--mute);font-weight:500">/ ${deS(sum(a0))}</small></b></div>
    <div class="zrow"><span>Zulagen brutto</span><b>${de(sum(z1))} € <small style="color:var(--mute);font-weight:500">/ ${de(sum(z0))} €</small></b></div>` + leg +
    vglChart("Überstunden je Monat (Std.)", a1, a0, y, deS) + vglChart("Zulagen je Monat (€)", z1, z0, y, x => de(x) + " €") +
    `<p class="note">Balken antippen zeigt die Werte. Die genauen Zahlen für ${y} stehen unten unter „Monate“.</p></details>`;
  return b;
}
let vglOpen = false;
function vglChart(t, A1, A0, y, f) {
  const W = 340, Hh = 120, top = 8, bot = 18, mx = Math.max(0.01, ...A1.map(Math.abs), ...A0.map(Math.abs)), neg = [...A1, ...A0].some(v => v < -0.004);
  const base = neg ? top + (Hh - top - bot) / 2 : Hh - bot, sc = (neg ? (Hh - top - bot) / 2 : Hh - top - bot) / mx, gw = W / 12, bw = Math.min(9, gw / 2 - 3);
  const bar = (v, x, c) => { const h = Math.max(Math.abs(v) * sc, v ? 1.5 : 0), yy = v >= 0 ? base - h : base; return h ? `<rect class="${c}" x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="${Math.min(3, bw / 2)}"/>` : ""; };
  let g = "";
  for (let i = 0; i < 12; i++) { const cx = i * gw + gw / 2, tip = `${MONATE_ANZ[i]}: ${y} ${f(A1[i])} · ${y - 1} ${f(A0[i])}`;
    g += `<g class="vg" data-tip="${esc(tip)}"><rect x="${(i * gw).toFixed(1)}" y="0" width="${gw.toFixed(1)}" height="${Hh}" fill="transparent"/>${bar(A0[i], cx - bw - 1, "c0")}${bar(A1[i], cx + 1, "c1")}<text x="${cx.toFixed(1)}" y="${Hh - 4}" text-anchor="middle">${MONATE_ANZ[i].slice(0, 1)}</text></g>`; }
  return `<div class="vch"><div class="vt2">${esc(t)}</div><p class="vtip" aria-live="polite">&nbsp;</p><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(t)}: ${y} gegenüber ${y - 1}"><line x1="0" x2="${W}" y1="${base}" y2="${base}" class="ax"/>${g}</svg></div>`;
}
$("jBody").addEventListener("click", e => { const g = e.target.closest(".vg"); if (!g) return; const ch = g.closest(".vch"); ch.querySelector(".vtip").textContent = g.dataset.tip; ch.querySelectorAll(".vg").forEach(x => x.classList.toggle("on", x === g)); });
$("jBody").addEventListener("toggle", e => { if (e.target.classList && e.target.classList.contains("vgl")) vglOpen = e.target.open; }, true);
function fillYear() {
  const y = jY, Y = calcYear(y), yi = Y.yi, inp = state.years[y] || {};
  $("jTitle").innerHTML = "Jahresübersicht " + y;
  const tiles = [["Überstunden gesamt", deS(Y.ueber), 1, Y.ueber > num(setting("set_warn"))], ["davon dieses Jahr", deS(Y.saldo)], ["Nachtstunden", de(Y.nacht)],
    ["DuZ gesamt (€)", de(Y.duz)], ["Resturlaub (Tage)", nf(Y.rest) + (Y.restZu ? " (Z " + nf(Y.restZu) + ")" : ""), 1], ["Termine offen", String(Y.tmOffen)], ["Tagegeld gesamt (€)", de(Y.tg)],
    ["Zulage wechs. Zeiten (€)", de(Y.dwz)], ["Wechseldienst erfüllt", Y.erfuellt + " von 12"], ["Zulagen brutto (€)", de(Y.gesamt), 1], ["Zulagen netto (€)", de(Y.st.netto), 1]];
  let h = `<div class="sums">${tiles.map(([l, v, hl, w]) => `<div class="${hl ? "hl" : ""}${w ? " warn" : ""}"><span class="lbl">${l}</span><b>${esc(v)}</b></div>`).join("")}</div>`;
  { let T = []; try { T = spTabs(); } catch (e) {}
    if (T.length) h += `<div class="sec" style="margin-top:12px"><button class="spo" data-spopen style="border:0;background:none;color:var(--ink);padding:0"><span>⚽ Sportergebnisse<small>${esc(T.map(x => x[1]).join(" · "))} – Tabellen und Ergebnisse</small></span><b class="chev">›</b></button></div>`; }
  h += jkHtml(y);
  h += `<div class="sec" style="margin-top:12px"><h3>Überträge aus dem Vorjahr (Stand 31.12.${y - 1})</h3>` +
    [["Überstunden", deS(yi.ue)], ["Resturlaub (Tage)", nf(yi.rest)], ["Zusatzurlaub (Tage)", nf(yi.zuvj)], ["Nachtstd.-Übertrag", de(yi.nvor)], ["F-Tage offen", nf(yi.fvj)]].map(([l, v]) => `<div class="zrow"><span>${l}</span><b>${v}</b></div>`).join("") +
    `<button class="btn" data-tokont="${y}" style="width:100%;margin-top:8px">Ändern unter „Konten“ ›</button></div>`;
  h += `<div class="sec"><h3>Urlaub ${y} · Rest ${esc(tg(Y.rest))}</h3>` +
    `<p class="note">Urlaub wird zuerst vom Zusatzurlaub abgezogen, dann vom Erholungsurlaub. Die Rechnung (Anspruch + Rest − genommen) und „Stand ändern“ stehen im Knopf „Konten“ → Urlaub.</p>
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
  { const st = Y.st, zr = (l, v, b) => `<div class="zrow"><span>${b ? "<b>" + esc(l) + "</b>" : esc(l)}</span><b>${esc(v)}</b></div>`;
    h += `<div class="sec"><h3>Zulagen ${y} – brutto und netto</h3>` + zr("Gesamtbrutto", de(st.brutto) + " €", 1) + zr("davon steuerfrei", de(st.frei) + " €") + zr("Steuerbrutto (steuerpflichtig)", de(st.pfl) + " €") +
      zr("Lohnsteuer", "− " + de(st.lst) + " €") + zr("Kirchensteuer", "− " + de(st.kist) + " €") + zr("Solidaritätszuschlag", "− " + de(st.soli) + " €") + zr("Zulagen netto (inkl. Tagegeld)", de(st.netto) + " €", 1) +
      zr("davon Zulagen ohne Tagegeld", de(st.netto - Y.tg) + " €") + zr("davon Tagegeld (gesondert gezahlt)", de(Y.tg) + " €") +
      `<div class="mrow hd" style="margin-top:6px"><span>Monat</span><span>Brutto</span><span>stpfl.</span><span>Abzüge</span><span>Netto</span></div>` +
      Y.ms.map((x, i) => `<button class="mrow" data-jm="${i + 1}"><span>${MONATE_ANZ[i]}</span><span>${de(x.S.st.brutto)}</span><span>${de(x.S.st.pfl)}</span><span>${de(x.S.st.abz)}</span><span>${de(x.S.st.netto)}</span></button>`).join("") +
      `<p class="note">${esc(stText(st.Q))}. Einstellen unter ⚙︎ „Steuer auf Zulagen“. Einzelheiten je Monat im Zulagen-Blatt.</p></div>`; }
  { const zr = (l, v, b) => `<div class="zrow"><span>${b ? "<b>" + esc(l) + "</b>" : esc(l)}</span><b>${esc(v)}</b></div>`;
    let b = yi.fvj || 0, weS = 0, fS = 0;
    const rows = Y.ms.map((x, i) => { const F = fMonat(y, i + 1); b += F.we - F.f; weS += F.we; fS += F.f;
      return `<button class="mrow" data-jm="${i + 1}"><span>${MONATE_ANZ[i]}</span><span>${F.we}</span><span>${F.f}</span><span>${F.we - F.f > 0 ? "+" : ""}${F.we - F.f}</span><span>${nf(b)}</span></button>`; }).join("");
    h += `<div class="sec"><h3>Wochenenddienste und F-Tage ${y}</h3>` + zr("Offen aus dem Vorjahr", nf(yi.fvj || 0)) + zr("Wochenenddienste " + y, String(weS)) + zr("F-Tage genommen " + y, String(fS)) +
      zr("Stand Jahresende", fText(b), 1) + `<div class="mrow hd" style="margin-top:6px"><span>Monat</span><span>WE-Dienst</span><span>F-Tage</span><span>±</span><span>offen</span></div>` + rows +
      `<p class="note">Gezählt: Tage mit Uhrzeiten an ${esc(setting("set_fwe"))} (Art Dienst, AD, B oder Mobiles Arbeiten; Krank mit Uhrzeiten, wenn „Krank an geplantem Dienst“ an ist). Einstellen unter ⚙︎ „Stunden“.</p></div>`; }
  h += `<div class="sec"><h3>Termine ${y}</h3>${Y.tm.map(t => `<div style="padding:6px 0"><div class="zrow" style="border:0;padding:0"><span>${t.n === "Einsatztraining" ? "Einsatztraining (ETR)" : t.n}</span><b>${t.done} von ${nf(t.soll)}${t.offen ? " · noch " + t.offen + " offen" : " ✔"}</b></div><div class="prog"><i style="width:${t.soll ? Math.min(100, t.done / t.soll * 100) : 100}%"></i></div><div class="note" style="margin-top:4px">${t.daten.length ? "am " + esc(t.daten.join(", ")) : "noch kein Datum"}</div></div>`).join("")}
    <p class="note">Gezählt wird das Feld „Termin“ an den Tagen.</p></div>`;
  h += vglHtml(y, Y);
  h += `<div class="sec"><h3>Monate (antippen zum Öffnen)</h3><div class="mrow hd"><span>Monat</span><span>Saldo</span><span>Überst.</span><span>Ü Nacht</span><span>Zulagen €</span></div>` +
    Y.ms.map((x, i) => `<button class="mrow${y === cur.y && i + 1 === cur.m ? " cur" : ""}" data-jm="${i + 1}"><span>${MONATE_ANZ[i]}</span><span>${deS(x.S.saldo)}</span><span>${deS(x.S.ueber)}</span><span>${de(x.S.nUeb)}</span><span>${de(x.S.gesamt)}</span></button>`).join("") + `</div>
    <button class="btn pri" id="yPdf" style="width:100%">Jahresübersicht als PDF</button>`;
  $("jBody").innerHTML = h; klappen($("jBody"), "j"); { const pb = $("yPdf"); if (pb && pb.closest("details")) $("jBody").appendChild(pb); }
  $("yPdf").onclick = () => { try { const {blob, name} = makeYearPdf(y); deliver(blob, name, "Jahresübersicht " + y); } catch (e) { console.error(e); toast("PDF konnte nicht erstellt werden."); } };
}
document.addEventListener("click", e => { const b = e.target.closest("[data-zujahr]"); if (!b) return; e.preventDefault();
  closeSheet("zulS"); jY = +b.dataset.zujahr; fillYear(); openSheet("yearS");
  setTimeout(() => { const s = [...document.querySelectorAll("#jBody .sec h3")].find(x => x.textContent.startsWith("Wodurch")); if (s) { klAuf(s); s.scrollIntoView({block: "start"}); } }, 80); });
$("yearBtn").onclick = () => { jY = cur.y; fillYear(); openSheet("yearS"); $("jBody").scrollTop = 0; };
$("jPrev").onclick = () => { jY--; fillYear(); }; $("jNext").onclick = () => { jY++; fillYear(); };
$("jBody").addEventListener("click", e => { const k = e.target.closest("[data-tokont]"); if (k) { openKont(+k.dataset.tokont, 1); return; } const b = e.target.closest("[data-jm]"); if (b) { cur = {y: jY, m: +b.dataset.jm}; closeSheet("yearS"); render(); window.scrollTo(0, 0); } });
$("jBody").addEventListener("change", e => {
  const i = e.target.closest("[data-y]"); if (!i) return;
  const o = state.years[jY] = state.years[jY] || {}; o[i.dataset.y] = i.value.trim(); o.t = Date.now(); persist("y-" + jY); fillYear(); render();
});
// 1.62: Erinnerung an die Sicherung (Zeitpunkt nur auf diesem Gerät, Abstand ⚙︎ set_bakt, Standard 14 Tage)
const BAK_KEY = "arbeitszeit.sicherung.v1";
function bakLesen() { try { return JSON.parse(localStorage.getItem(BAK_KEY)) || {}; } catch (e) { return {}; } }
function bakSchreiben(o) { try { localStorage.setItem(BAK_KEY, JSON.stringify(Object.assign(bakLesen(), o))); } catch (e) {} }
function bakZuletzt() { const t = bakLesen().last; return t ? new Date(t) : null; }
function bakHinweis() {
  const el = $("bakHint"); if (!el) return;
  const tage = num(setting("set_bakt")), B = bakLesen(), jetzt = Date.now();
  if (!(tage > 0) || !Object.keys(state.months || {}).length) { el.hidden = true; return; }
  if (!B.last && !B.start) { bakSchreiben({start: jetzt}); el.hidden = true; return; }
  const seit = B.last || B.start, alt = Math.floor((jetzt - seit) / 864e5);
  if (alt < tage || (B.spaeter && jetzt < B.spaeter)) { el.hidden = true; return; }
  $("bakT").textContent = B.last ? "Letzte Sicherung vor " + alt + " Tagen" : "Noch keine Sicherung gespeichert";
  el.hidden = false;
}
$("bakGo").onclick = () => saveBackup();
// 1.83: Datenschutzhinweis – einmal beim ersten Start, danach unter ⚙︎ → Extras → Sicherung
const DS_KEY = "arbeitszeit.datenschutz.v2"; // v2 (1.84): erweiterte Erklärung, jeder sieht sie einmal neu
function dsZeigen() { $("dsDlg").classList.add("open"); $("dsL").scrollTop = 0; }
$("dsOk").onclick = () => { try { localStorage.setItem(DS_KEY, String(Date.now())); } catch (e) {} $("dsDlg").classList.remove("open"); };
document.addEventListener("click", e => { if (e.target.closest("#dsShow")) { e.preventDefault(); dsZeigen(); } });
setTimeout(() => { let ok = null; try { ok = localStorage.getItem(DS_KEY); } catch (e) {} if (!ok) dsZeigen(); }, 300);
$("bakLater").onclick = () => { bakSchreiben({spaeter: Date.now() + 3 * 864e5}); bakHinweis(); toast("Ich erinnere dich in 3 Tagen wieder."); };
function saveBackup() {
  bakSchreiben({last: Date.now(), spaeter: 0}); setTimeout(bakHinweis, 0);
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
// 2.04: PDF erst als Vorschau zeigen, oben „Teilen“ (statt sofort Teilen-Menü)
async function deliver(blob, filename, title, direkt) {
  if (!direkt && blob && blob.type === "application/pdf") return pdfVorschau(blob, filename, title);
  return deliverDirekt(blob, filename, title);
}
let pdfJsLib = null, pvFokus = null;
function ladePdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfJsLib) pdfJsLib = new Promise((ok, err) => { const sc = document.createElement("script"); sc.src = "pdf.min.js"; sc.onload = () => { try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js"; } catch (e) {} ok(window.pdfjsLib); }; sc.onerror = () => { pdfJsLib = null; err(new Error("Vorschau-Modul nicht geladen")); }; document.head.appendChild(sc); });
  return pdfJsLib;
}
async function pdfVorschau(blob, filename, title) {
  const v = $("pdfV"), body = $("pdfVBody");
  $("pdfVT").textContent = title || filename.replace(/\.pdf$/, "");
  body.innerHTML = `<p style="text-align:center;margin:30px 0;color:#fff">Vorschau wird erstellt …</p>`;
  $("pdfVShare").onclick = () => deliverDirekt(blob, filename, title);
  if (!v.classList.contains("open")) { pvFokus = document.activeElement; v.classList.add("open"); document.documentElement.style.overflow = "hidden"; setTimeout(() => { try { $("pdfVT").focus(); } catch (e) {} }, 60); }
  try {
    const lib = await ladePdfJs(), doc = await lib.getDocument({data: new Uint8Array(await blob.arrayBuffer())}).promise;
    body.innerHTML = `<p style="margin:0;color:#fff;font-size:12px;opacity:.9">Zoomen: zwei Finger spreizen, doppelt tippen oder − / + · oben „Teilen“ zum Senden</p>`; if (window.pdfZoom) window.pdfZoom.an(body); const breite = Math.min(body.clientWidth || 360, 900) - 16, dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i), vp0 = page.getViewport({scale: 1}), sc = breite / vp0.width, vp = page.getViewport({scale: sc * dpr * 2});
      const cv = document.createElement("canvas"); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height); cv.style.width = Math.floor(vp.width / dpr / 2) + "px"; cv.dataset.w = Math.floor(vp.width / dpr / 2); if (body._pvz && body._pvz.z > 1) { cv.style.width = Math.round(cv.dataset.w * body._pvz.z) + "px"; cv.style.maxWidth = "none"; } cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "Seite " + i + " von " + doc.numPages);
      body.appendChild(cv); await page.render({canvasContext: cv.getContext("2d"), viewport: vp}).promise;
      if (!v.classList.contains("open")) return;
    }
  } catch (e) {
    const url = URL.createObjectURL(blob); body.innerHTML = `<iframe title="PDF-Vorschau" src="${url}" style="width:100%;height:75vh;border:0;background:#fff;border-radius:8px"></iframe>`; setTimeout(() => URL.revokeObjectURL(url), 600000);
  }
}
function pdfVZu() { const v = $("pdfV"); if (!v.classList.contains("open")) return; v.classList.remove("open"); document.documentElement.style.overflow = ""; $("pdfVBody").innerHTML = ""; if (pvFokus && pvFokus.focus) try { pvFokus.focus(); } catch (e) {} }
$("pdfVClose").onclick = pdfVZu;
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("pdfV").classList.contains("open")) { e.stopImmediatePropagation(); pdfVZu(); } }, true);
async function deliverDirekt(blob, filename, title, geprueft) {
  // 2.05: vor dem Senden eines PDFs fragen: mit Passwort (AES-256) verschlüsseln oder ohne?
  if (!geprueft && blob && blob.type === "application/pdf" && window.pdfSchutz) return window.pdfSchutz.fragen([{blob, name: filename}], aus => deliverDirekt(aus[0].blob, aus[0].name, title, true));
  // In Claude (App oder Browser): Datei über Claude weitergeben – in der Claude-iPhone-App öffnet sich das Teilen-Menü (Mail).
  if (!downloads && window.claude && window.claude.use) { try { downloads = await window.claude.use("downloads"); } catch (e) {} }
  if (downloads) {
    try { await downloads.save({filename, data: blob}); toast((/\.ics$/.test(filename) ? "Kalenderdatei" : "PDF") + " bereit – im Teilen-Menü „Mail“ wählen."); return; }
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
// ---------- Urlaubsplaner: Brückentage und lange Freizeit mit wenig Urlaub (Feiertage des eingestellten Bundeslands)
// brueckenPlan(y, set, frei, name) – reine Logik
function brueckenPlan(y, set, freiFn, nameFn) {
  const D = []; for (let d = new Date(y, 0, 1); d < new Date(y + 1, 0, 8); d.setDate(d.getDate() + 1)) D.push(new Date(d));
  const free = D.map(d => freiFn(d, set)), isH = D.map((d, i) => free[i] && d.getDay() !== 0 && d.getDay() !== 6);
  const W = []; free.forEach((f, i) => { if (!f) W.push(i); });
  const C = [];
  for (let a = 0; a < W.length; a++) for (let b = a; b < Math.min(W.length, a + 12); b++) {
    if (D[W[a]].getFullYear() > y) break;
    const s = a > 0 ? W[a - 1] + 1 : 0, e = b + 1 < W.length ? W[b + 1] - 1 : D.length - 1;
    let hol = []; for (let i = s; i <= e; i++) if (isH[i]) hol.push(i);
    if (!hol.length) continue;
    const k = b - a + 1, L = e - s + 1; if (L / k < 2) continue;
    C.push({s, e, k, L, r: L / k, urlaub: W.slice(a, b + 1), hol});
  }
  // nicht dominierte: keine überlappende Variante mit weniger/gleich Urlaub und mehr/gleich freien Tagen
  const ov = (x, z) => x.s <= z.e && z.s <= x.e;
  const P = C.filter(x => !C.some(z => z !== x && ov(x, z) && z.k <= x.k && z.L >= x.L && (z.k < x.k || z.L > x.L)));
  // gleiche (k,L) überlappend: nur die früheste
  const Q = P.filter((x, i) => !P.some((z, j) => j < i && ov(x, z) && z.k === x.k && z.L === x.L));
  // je Feiertagsgruppe die besten Stufen (aufsteigend nach Urlaubstagen), höchstens 4
  const groups = {}; Q.sort((a, b) => a.s - b.s || a.k - b.k).forEach(x => { const key = x.hol.join(","); (groups[key] = groups[key] || []).push(x); });
  let out = [];
  Object.values(groups).forEach(g => { g.sort((a, b) => a.k - b.k); const best = g.reduce((a, b) => b.r > a.r ? b : a); [...new Set([g[0], best, g[g.length - 1]])].forEach(x => out.push(x)); });
  out.sort((a, b) => a.s - b.s || a.k - b.k);
  // lange Wochenenden ganz ohne Urlaub (Feiertag am Montag oder Freitag)
  const ohne = []; for (let i = 0; i < D.length && D[i].getFullYear() === y; i++) if (isH[i] && (i === 0 || !free[i - 1] || true)) {
    let s = i, e = i; while (s > 0 && free[s - 1]) s--; while (e + 1 < D.length && free[e + 1]) e++;
    if (e - s + 1 >= 3 && !ohne.some(o => o.s === s)) ohne.push({s, e, L: e - s + 1, hol: (() => { const h = []; for (let j = s; j <= e; j++) if (isH[j]) h.push(j); return h; })()}); }
  const fmt = x => ({von: D[x.s], bis: D[x.e], k: x.k || 0, L: x.L, r: x.k ? x.L / x.k : 0, urlaub: (x.urlaub || []).map(i => D[i]), feiertage: x.hol.map(i => [D[i], nameFn(D[i], set)])});
  return {D, ohne: ohne.map(fmt), out: out.map(x => ({von: D[x.s], bis: D[x.e], k: x.k, L: x.L, r: x.r, urlaub: x.urlaub.map(i => D[i]), feiertage: x.hol.map(i => [D[i], nameFn(D[i], set)])}))};
}

function makeBrueckePdf(y) {
  const set = calcMonth(y, 1).S.set, P = brueckenPlan(y, set, frei, feiertagName);
  const {jsPDF} = window.jspdf; const doc = new jsPDF({orientation: "portrait", unit: "pt", format: "a4"});
  const W = 595.28, H = 841.89, M = 34, IW = W - 2 * M, INK = [21, 34, 56], GREY = [93, 106, 128], NAVY = [31, 56, 100], PALE = [238, 242, 248], GREEN = [215, 240, 223];
  const A = s => String(s == null ? "" : s).replace(/−/g, "-").replace(/–/g, "-");
  const t = (s, x, yy, o = {}) => { s = A(s); doc.setFont("helvetica", o.b ? "bold" : "normal"); doc.setFontSize(o.s || 9); doc.setTextColor(...(o.c || INK)); doc.text(s, x, yy, {align: o.a || "left"}); };
  const WTL = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], dd = d => pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + ".", wd = d => WTL[d.getDay()] + " " + dd(d);
  const bereiche = L => { const r = []; L.forEach(d => { const l = r[r.length - 1]; if (l && Math.round((d - l[1]) / 864e5) === 1) l[1] = d; else r.push([d, d]); });
    return r.map(([a, b]) => +a === +b ? dd(a) : dd(a) + "-" + dd(b)).join(", "); };
  const blName = Object.keys(LAENDER).find(k => LAENDER[k] === set.bl) || set.bl, name = setting("name");
  doc.setProperties({title: "Urlaubsplaner " + y});
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, 74, "F");
  t("Urlaubsplaner " + y, M, 36, {s: 20, b: true, c: [255, 255, 255]});
  t("Brückentage und lange Freizeit mit wenig Urlaubstagen", M, 56, {s: 10.5, c: [205, 216, 236]});
  t(blName + (set.hsfrei ? " · 24./31.12. dienstfrei" : ""), W - M, 36, {s: 9, c: [205, 216, 236], a: "right"}); if (name) t(name, W - M, 56, {s: 9, c: [205, 216, 236], a: "right"}); else if (pdfOhneName()) { t("Name", W - M - 166, 56, {s: 7, c: [205, 216, 236], a: "right"}); pdfFeld(doc, "Name", W - M - 160, 46, 160, 14, {bg: [255, 255, 255], s: 9}); }
  let y0 = 96;
  const box = (txt, fill) => { const L = doc.splitTextToSize(A(txt), IW - 16); doc.setFillColor(...(fill || PALE)); doc.roundedRect(M, y0, IW, L.length * 11 + 10, 4, 4, "F"); doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...INK); doc.text(L, M + 8, y0 + 14); y0 += L.length * 11 + 18; };
  box("Samstag, Sonntag und Feiertage zählen nicht als Urlaubstage" + (set.hsfrei ? ", Heiligabend und Silvester sind dienstfrei" : "") + ". \"Faktor\" = freie Tage am Stück je Urlaubstag: 4,0 heißt z. B. 1 Urlaubstag für 4 freie Tage. Grün = besonders lohnend (Faktor ab 4). Deinen Dienstplan, Wochenenddienste und F-Tage bitte selbst berücksichtigen.");
  const head = (txt) => { if (y0 > H - 90) { doc.addPage(); y0 = 50; } t(txt, M, y0 + 4, {s: 12, b: true, c: NAVY}); doc.setDrawColor(...NAVY); doc.setLineWidth(1.2); doc.line(M, y0 + 9, W - M, y0 + 9); y0 += 22; };
  // Tabelle
  const cw = [118, 42, 50, 150, 0, 40]; cw[4] = IW - cw.reduce((a, b) => a + b, 0); const cx = []; let x = M; cw.forEach(w => { cx.push(x); x += w; });
  const kopf = () => { doc.setFillColor(...NAVY); doc.rect(M, y0, IW, 18, "F"); ["Zeitraum frei am Stück", "frei", "Urlaub", "Urlaub nehmen am", "Anlass", "Faktor"].forEach((h, i) => t(h, i === 1 || i === 2 || i === 5 ? cx[i] + cw[i] / 2 : cx[i] + 4, y0 + 12, {s: 8, b: true, c: [255, 255, 255], a: i === 1 || i === 2 || i === 5 ? "center" : "left"})); y0 += 18; };
  const zeile = (cells, gut) => {
    const L3 = doc.splitTextToSize(A(cells[3]), cw[3] - 8), L4 = doc.splitTextToSize(A(cells[4]), cw[4] - 8), h = Math.max(L3.length, L4.length, 1) * 10 + 8;
    if (y0 + h > H - 40) { doc.addPage(); y0 = 50; kopf(); }
    if (gut) { doc.setFillColor(...GREEN); doc.rect(M, y0, IW, h, "F"); }
    doc.setDrawColor(220, 226, 236); doc.setLineWidth(0.5); doc.line(M, y0 + h, W - M, y0 + h);
    t(cells[0], cx[0] + 4, y0 + 13, {s: 8.5, b: true}); t(cells[1], cx[1] + cw[1] / 2, y0 + 13, {s: 9, b: true, a: "center"}); t(cells[2], cx[2] + cw[2] / 2, y0 + 13, {s: 9, a: "center"});
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...INK); doc.text(L3, cx[3] + 4, y0 + 13); doc.setTextColor(...GREY); doc.text(L4, cx[4] + 4, y0 + 13);
    t(cells[5], cx[5] + cw[5] / 2, y0 + 13, {s: 9, b: true, a: "center"}); y0 += h; };
  head("Vorschläge " + y + " (nach Datum)");
  kopf();
  P.out.forEach(r => zeile([wd(r.von) + " - " + wd(r.bis), r.L + " T.", r.k + " T.", bereiche(r.urlaub), (() => { const j = planJahr(y).s[planKey(r)] || {}, g = j.g || planTage(r).alle; return (g ? "GEPLANT · " : "") + r.feiertage.map(([d, n]) => n.replace(" (frei)", "") + " " + dd(d)).join(", ") + (j.n ? " · Notiz: " + j.n : ""); })(), (Math.round(r.r * 10) / 10).toLocaleString("de-DE", {maximumFractionDigits: 1})], r.r >= 4 || !!((planJahr(y).s[planKey(r)] || {}).g)));
  if (!P.out.length) zeile(["Keine Vorschläge gefunden", "", "", "", "", ""]);
  y0 += 14; head("Lange Wochenenden ganz ohne Urlaub");
  if (P.ohne.length) P.ohne.forEach(r => { if (y0 > H - 50) { doc.addPage(); y0 = 50; } t("•  " + wd(r.von) + " - " + wd(r.bis) + "  (" + r.L + " Tage frei)", M + 4, y0 + 4, {s: 9, b: true}); t(r.feiertage.map(([d, n]) => n.replace(" (frei)", "")).join(", "), M + 230, y0 + 4, {s: 8.5, c: GREY}); y0 += 14; });
  else { t("keine in " + y, M + 4, y0 + 4, {s: 9, c: GREY}); y0 += 14; }
  y0 += 10;
  const FT0 = Object.keys(feiertage(y, set.bl)).length; if (y0 + Math.ceil(FT0 / 2) * 13 + 40 > H - 34) { doc.addPage(); y0 = 50; }
  head("Feiertage " + y + " (" + blName + ")");
  const FT = Object.entries(feiertage(y, set.bl)).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([iso, n]) => { const [Y, Mo, Dd] = iso.split("-").map(Number); return [new Date(Y, Mo - 1, Dd), n]; });
  const half = Math.ceil(FT.length / 2);
  FT.forEach(([d, n], i) => { const col = i < half ? 0 : 1, yy = y0 + (i % half) * 13; const we = d.getDay() === 0 || d.getDay() === 6;
    t(wd(d) + y, M + 4 + col * IW / 2, yy + 4, {s: 8.5, b: !we, c: we ? GREY : INK}); t(n + (we ? " (fällt aufs Wochenende)" : ""), M + 86 + col * IW / 2, yy + 4, {s: 8.5, c: we ? GREY : INK}); });
  y0 += half * 13 + 6;
  const notiz = planJahr(y).n; if (notiz && notiz.trim()) { y0 += 10; head("Meine Notizen " + y); const NL = doc.splitTextToSize(A(notiz), IW - 8); NL.forEach(l => { if (y0 > H - 40) { doc.addPage(); y0 = 50; } t(l, M + 4, y0 + 4, {s: 9}); y0 += 12; }); }
  const n = new Date(); const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) { doc.setPage(i); t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION + " · Angaben ohne Gewähr · Seite " + i + " von " + pages, W / 2, H - 18, {s: 7, c: GREY, a: "center"}); }
  return {blob: doc.output("blob"), name: "Urlaubsplaner " + y + ".pdf", doc};
}

// ---------- Urlaubsplaner-Ansicht (privat: nur sichtbar, wenn auf diesem Gerät freigeschaltet – 5× auf die Versionsnummer in ⚙︎ tippen)
function planAn() { return state.settings._planer === "Ja"; }
const isoD = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const planKey = r => isoD(r.von) + "_" + isoD(r.bis) + "_" + r.k;
function planJahr(y, create) {
  const P = state.settings._plan && typeof state.settings._plan === "object" ? state.settings._plan : null;
  if (!create) return (P && P[y]) || {s: {}, n: ""};
  if (!P) state.settings._plan = {};
  const J = state.settings._plan[y] = state.settings._plan[y] || {s: {}, n: ""}; J.s = J.s || {}; return J;
}
function planSave() { state.settingsT = Date.now(); persist("settings"); }
function planTage(r) { // Zustand der vorgeschlagenen Urlaubstage im Kalender
  let ur = 0; const bel = [];
  r.urlaub.forEach(d => { const rec = (monthData(d.getFullYear(), d.getMonth() + 1).days || {})[d.getDate()];
    if (rec && rec.art === "Urlaub") ur++; else if (hatEintrag(rec)) bel.push(d); });
  return {ur, bel, alle: ur === r.urlaub.length && ur > 0};
}
const planAnlass = r => [...new Set(r.feiertage.map(([d, n]) => n.replace(" (frei)", "")))].join(", ");
function planBereiche(L) { const r = []; L.forEach(d => { const l = r[r.length - 1]; if (l && Math.round((d - l[1]) / 864e5) === 1) l[1] = d; else r.push([d, d]); });
  return r.map(([a, b]) => +a === +b ? kurzDat(a) : kurzDat(a) + " – " + kurzDat(b)).join(", "); }
function planLeiste(r, set) {
  const WT2 = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], vor = new Set(r.urlaub.map(isoD));
  const a = new Date(r.von); a.setDate(a.getDate() - 4); const e = new Date(r.bis); e.setDate(e.getDate() + 4);
  let h = "", lastM = -1;
  for (let d = new Date(a); d <= e; d.setDate(d.getDate() + 1)) {
    const rec = (monthData(d.getFullYear(), d.getMonth() + 1).days || {})[d.getDate()], wd = d.getDay(), fr = frei(d, set);
    const ft = fr && wd !== 0 && wd !== 6, inB = d >= r.von && d <= r.bis;
    let c = "c" + (wd === 6 ? " sa" : wd === 0 ? " so" : ft ? " ft" : "") + (inB ? " in" : "");
    let mark = "";
    if (rec && rec.art === "Urlaub") { c += " ur"; mark = "U"; }
    else if (hatEintrag(rec)) { c += " be"; mark = rec.art && rec.art !== "Dienst" ? String(rec.art).slice(0, 2) : (rec.b1 || rec.b2 ? "D" : "•"); }
    else if (vor.has(isoD(d))) { c += " vo"; mark = "U?"; }
    else if (ft) mark = "FT";
    if (d.getMonth() !== lastM) { lastM = d.getMonth(); h += `<span class="mo">${MONATE_ANZ[lastM].slice(0, 3)}</span>`; }
    h += `<button class="${c}" data-tld="${isoD(d)}" aria-label="${kurzDat(d)}${ft ? " Feiertag" : ""}${mark === "U" ? " Urlaub" : mark === "U?" ? " Vorschlag Urlaub" : ""}"><small>${WT2[wd]}</small><b>${d.getDate()}</b><i>${mark}</i></button>`;
  }
  return `<div class="hs tl">${h}</div>`;
}
let plY = cur.y, plM = cur.m, plView = "monat", plFilter = "alle", plData = null, plArt = "Urlaub";
// Stunden je DA-Tag (⚙︎ „Abzug bei DA“, leer = Regelzeit) und Überstunden-Verlauf mit geplanten DA
// Startseite: Tage bis zum nächsten Urlaub + alle Urlaubsblöcke des Jahres (aufklappbar)
function urlaubBloecke(y, art) {
  art = art || "Urlaub";
  const L = []; let b = null; const set = calcMonth(y, 1).S.set;
  if (!Object.keys(state.months || {}).some(k => k.startsWith(y + "-"))) return L;
  for (let d = new Date(y, 0, 1); d.getFullYear() === y; d.setDate(d.getDate() + 1)) {
    const r = (monthData(y, d.getMonth() + 1).days || {})[d.getDate()], u = r && r.art === art, fr = frei(d, set);
    if (u) { if (b) { b.bis = new Date(d); b.n++; } else b = {von: new Date(d), bis: new Date(d), n: 1}; }
    else if (b && !fr) { L.push(b); b = null; }
  }
  if (b) L.push(b); return L;
}
$("konto").addEventListener("click", e => { const k = e.target.closest("[data-urlt]"); if (!k) return; e.stopPropagation(); e.preventDefault(); const box = $("urlx"), auf = !box.classList.contains("auf"); box.classList.toggle("auf", auf); k.setAttribute("aria-expanded", auf); }, true);
// 1.61: Ampel-Kacheln antippen → Einzelheiten (Dienstpaare, Urlaub, F-Tage)
$("konto").addEventListener("click", e => { const k = e.target.closest("[data-amp]"); if (!k) return; e.stopPropagation(); e.preventDefault(); ampOeffnen(k.dataset.amp); }, true);
// 1.85: Fortschritt Zusatzurlaub § 12 EUrlV im Hinweisfenster: was fehlt noch für das nächste Dienstpaar,
// wie viele Nachtstunden fehlen bis zum nächsten (halben) Zusatzurlaubstag
function paarBedarf(S) {
  const set = S.set, st = S.starts || [], jetzt = window.dienstpaare(st, set);
  const hm = x => pad2(Math.floor(x + 1e-6) % 24) + ":" + pad2(Math.round((x - Math.floor(x + 1e-6)) * 60));
  const ok = []; for (let q = 0; q < 96; q++) { const x = q / 4; if (window.dienstpaare(st.concat([x]), set) > jetzt) ok.push(x); }
  if (!ok.length) return {zwei: true};
  if (ok.length === 96) return {egal: true};
  const R = []; ok.forEach(x => { const l = R[R.length - 1]; if (l && Math.abs(x - l[1] - 0.25) < 1e-6) l[1] = x; else R.push([x, x]); });
  const frueh = ok.every(x => x < 12), spaet = ok.every(x => x >= 12);
  return {art: frueh ? "Frühdienst" : spaet ? "Spätdienst" : "passender Dienst", zeiten: R.slice(0, 2).map(([v, b]) => v === b ? hm(v) : hm(v) + "–" + hm(b)).join(" oder ")};
}
function zuFortschritt(y, m) {
  const L = [], {S} = calcMonth(y, m), set = S.set; if (!S.starts || !S.starts.length) return L;
  const Y = calcYear(y, 0, m), W = Y.zu.zuW[m - 1], n2 = Y.zu.n2, voll = Y.zu.t25 + Y.zu.t27 >= Y.zu.maxT;
  const paareOk = S.paare >= set.paare, monatVorbei = new Date() > new Date(y, m, 0, 23, 59);
  // 1.87: „x von 4“ steht schon in der Kachel – hier nur noch, welcher Dienst fürs nächste Paar fehlt
  if (!paareOk && !monatVorbei) { const B = paarBedarf(S);
    L.push(`<b>Nächstes Dienstpaar:</b> ` + (B.zwei ? `Es fehlen noch zwei Dienste, ein früher und ein später (Beginn ${nf(set.wzMin)}–${nf(set.wzMax)} Std. auseinander).` : B.egal ? `Es fehlt nur noch ein weiterer Dienst, egal zu welcher Uhrzeit.` : `Es fehlt noch ein ${B.art} mit Beginn ${B.zeiten} Uhr.`)); }
  const haben1 = (calcMonth(y, m).carry.zuvor || 0) + S.nacht, ziel1 = set.zuNacht;
  let n = `<b>Nachtstunden für Zusatzurlaub:</b> `;
  if (voll) n += `Höchstgrenze von ${nf(Y.zu.maxT)} Tagen für ${y} ist erreicht.`;
  else if (paareOk) n += S.zuHalb ? `${de(S.nacht)} Std. im ${MONATE_ANZ[m - 1]} – der ½ Tag für diesen Monat ist sicher ✔ (Übertrag ${de(S.zuUeb)} Std.).`
    : `${de(haben1)} von ${nf(ziel1)} Std. (mit Übertrag) – noch <b>${de(ziel1 - haben1)} Std.</b> bis zum nächsten ½ Tag (§ 12 Abs. 1).`;
  else { const P = W ? W.P : 0; n += `${de(P)} von ${nf(n2)} Std. gesammelt – noch <b>${de(Math.max(0, n2 - P))} Std.</b> bis zum nächsten ganzen Tag (§ 12 Abs. 2, zählt in Monaten ohne ${nf(set.paare)} Paare).`
    + (!monatVorbei ? ` Mit ${nf(set.paare)} Paaren zählt der Monat nach Abs. 1: dann fehlen noch ${de(Math.max(0, ziel1 - haben1))} Std. bis zum ½ Tag.` : ""); }
  L.push(n);
  return L;
}
// 1.79: Jahreswechsel-Check – was wird von J−1 nach J übernommen? Von Hand eingetragene Werte haben immer Vorrang.
// 2.13: daraus ist der Schnellzugriff „Übertrag Vorjahr“ geworden: alle Überträge in EINEM Fenster direkt eintragen
// (Überstunden, Resturlaub, Zusatzurlaub, Nachtstunden für Zulage und Zusatzurlaub, F-Tage). Leer = automatisch aus dem Vorjahr.
let uvJ = 0, uvLeeren = false;
function jwOeffnen(J, halten) {
  uvJ = J; if (!halten) uvLeeren = false;
  memo.clear(); const yi = yearIn(J), man = state.years[J] || {}, vjDa = yearHasData(J - 1), top = halten ? $("ampL").scrollTop : 0;
  const MK = {ue: "ue", rest: "urlaub", zuvj: "zurest", nvor: "nvor", zu1: "zuvor", zu2: "zp2"};
  const handMon = k => { const ck = MK[k]; if (!ck) return 0; for (let m = 1; m <= 12; m++) { const c = (state.months[mkey(J, m)] || {}).carry || {}; if (isSet(c[ck])) return m; } return 0; };
  const G = [["Stunden", [["ue", "Überstunden", "Std.", deS, "Stand am 31.12." + (J - 1) + " · Minus mit − davor"]]],
    ["Urlaub", [["rest", "Resturlaub (Erholungsurlaub)", "Tage", nf, "ohne Zusatzurlaub · verfällt am 31.12." + J], ["zuvj", "Zusatzurlaub aus " + (J - 1), "Tage", nf, "§ 12 EUrlV, in " + (J - 1) + " erarbeitet, ab 1.1." + J + " nehmbar"]]],
    ["Nachtstunden", [["nvor", "Nachtstd.-Übertrag (Zulage wechs. Zeiten)", "Std.", de, "Spalte „Übertrag Nachtstd.“ im Dezember"], ["zu1", "Zusatzurlaub-Nachtstd. Abs. 1", "Std.", de, "„ZU Übertrag Abs. 1“ im Dezember"], ["zu2", "Zusatzurlaub-Nachtstd. Abs. 2", "Std.", de, "„Übertrag Abs. 2 ins Folgejahr“"]]],
    ["F-Tage", [["fvj", "F-Tage offen", "Tage", nf, "Wochenend-/Feiertagsdienste ohne F-Tag · Minus = zu viel genommen"]]]];
  let warn = 0, H = `<div class="row" style="align-items:center;margin:0 0 6px"><button class="btn small" data-uvj="${J - 1}" aria-label="Jahr davor">‹</button><b style="flex:1;text-align:center">31.12.${J - 1} → 1.1.${J}</b><button class="btn small" data-uvj="${J + 1}" aria-label="Jahr danach">›</button></div>`;
  H += `<p class="note" style="margin:0 0 6px">Trag hier deine Stände vom 31.12.${J - 1} ein, zum Beispiel von der Dienststelle. <b>Leer lassen = die App rechnet selbst</b>${vjDa ? " aus " + (J - 1) : ""}. Was du einträgst, gilt immer vor dem Berechneten.</p>`;
  if (!vjDa) H += `<p class="note" style="margin:0 0 6px">Für ${J - 1} sind keine Tage in der App. Ohne Eintrag rechnet die App mit 0.</p>`;
  G.forEach(([gl, R]) => { H += `<h4 style="margin:12px 0 2px;font-size:14px;color:var(--navy2)">${gl}</h4>`;
    R.forEach(([k, l, u, f, hilfe]) => {
      const hand = isSet(man[k]), auto = yi.auto[k] || 0, hm = handMon(k); let st, cls = "";
      if (hand && yi.src && Math.abs(auto - num(man[k])) > 0.005) { st = `✎ dein Wert gilt · berechnet wären ${f(auto)} ${u}`; cls = "w"; warn++; }
      else if (hand) st = "✎ von dir eingetragen";
      else if (hm) st = `✎ Stand von Hand ab ${MONATE_ANZ[hm - 1]} ${J} (Konten) – gilt dort`;
      else if (yi.src) st = `✓ automatisch aus ${J - 1}: ${f(auto)} ${u}`;
      else { st = `– leer, zählt als 0`; cls = "o"; }
      H += `<div class="jwr ${cls}"><div class="set" style="border:0;padding:2px 0"><div class="lt">${l} (${u})<small>${esc(hilfe)}</small></div><input inputmode="decimal" data-uv="${k}" value="${esc(hand ? man[k] : "")}" placeholder="${esc(f(auto))}" aria-label="${esc(l)} in ${u}"></div><small>${st}</small></div>`; }); });
  if (vjDa) { const leer = []; let erst = 0, letzt = 0; for (let m = 1; m <= 12; m++) if (hasData(state.months[mkey(J - 1, m)])) { if (!erst) erst = m; letzt = m; }
    for (let m = erst; m <= letzt; m++) if (!hasData(state.months[mkey(J - 1, m)])) leer.push(MONATE_ANZ[m - 1]);
    if (leer.length) { H += `<p class="note warn" style="margin:8px 0 0">In ${J - 1} ohne Einträge: ${esc(leer.join(", "))}. Fehlen dort Tage, stimmen die automatischen Werte nicht.</p>`; warn++; }
    if (letzt && letzt < 12 && !Object.keys(man).some(k => k !== "t" && isSet(man[k]))) H += `<p class="note" style="margin:8px 0 0">${J - 1} ist nur bis ${MONATE_ANZ[letzt - 1]} eingetragen. Die restlichen Monate zählen mit dem Soll, aber ohne Dienst. Am besten oben deine Stände eintragen.</p>`; }
  const eigene = G.flatMap(g => g[1]).some(([k]) => isSet(man[k]));
  if (eigene) H += `<button class="btn ghost small" data-uvclr style="width:100%;margin-top:10px">${uvLeeren ? "Wirklich alle eigenen Werte löschen? Nochmal tippen" : "Eigene Werte löschen (wieder automatisch)"}</button>`;
  H += `<button class="btn small" data-jwk="${J}" style="width:100%;margin-top:8px">Konten ${J} ansehen ›</button>`;
  $("ampT").textContent = "🔄 Übertrag Vorjahr" + (warn ? " · bitte prüfen" : ""); $("ampL").innerHTML = H; $("ampDlg").classList.add("open"); $("ampL").scrollTop = top;
}
$("ampL").addEventListener("change", e => { const i = e.target.closest("[data-uv]"); if (!i || !uvJ) return;
  const o = state.years[uvJ] = state.years[uvJ] || {}; o[i.dataset.uv] = i.value.trim(); o.t = Date.now(); persist("y-" + uvJ); memo.clear(); jwOeffnen(uvJ, true); render(); uvNachher(); });
$("ampL").addEventListener("click", e => {
  const j = e.target.closest("[data-uvj]"); if (j) { jwOeffnen(+j.dataset.uvj); return; }
  if (e.target.closest("[data-uvclr]")) { if (!uvLeeren) { uvLeeren = true; jwOeffnen(uvJ, true); return; }
    const o = state.years[uvJ] = state.years[uvJ] || {}; ["ue", "nvor", "zu1", "zu2", "rest", "zuvj", "fvj"].forEach(k => o[k] = ""); o.t = Date.now(); persist("y-" + uvJ); uvLeeren = false; memo.clear(); jwOeffnen(uvJ, true); render(); uvNachher(); toast("Überträge wieder automatisch"); } });
function uvNachher() { try { if ($("kontS").classList.contains("open")) fillKont(); if ($("yearS").classList.contains("open")) fillYear(); } catch (e) {} }
$("ampOk").addEventListener("click", () => { uvJ = 0; });
$("ampL").addEventListener("click", e => { const b = e.target.closest("[data-jwk]"); if (!b) return; $("ampDlg").classList.remove("open"); openKont(+b.dataset.jwk, 1); });
function ampOeffnen(w) {
  const y = cur.y, m = cur.m, Mn = MONATE_ANZ[m - 1], zr = (l, v, c) => `<div class="zrow${c ? " " + c : ""}"><span>${l}</span><b>${v}</b></div>`, h4 = t => `<h4 style="margin:12px 0 4px;font-size:14px;color:var(--navy2)">${t}</h4>`;
  const heute = new Date(); heute.setHours(0, 0, 0, 0);
  const hm = x => { x = ((x % 24) + 24) % 24; const hh = Math.floor(x + 1e-6), mm = Math.round((x - hh) * 60); return pad2(hh) + ":" + pad2(mm); };
  let T = "", H = "";
  if (w === "paare") {
    const {S} = calcMonth(y, m), md = monthData(y, m), set = S.set, L = [];
    for (let t = 1; t <= S.tage; t++) { const d = md.days[t] || {}; if (ABW_ARTEN.includes(d.art || "") && !isKrPlan(d)) continue;
      [[d.b1, d.e1], [d.b2, d.e2]].forEach(([b, e]) => { if (b && e) { const z = zeit(b); if (!isNaN(z)) L.push({t, z, txt: b + "–" + e}); } }); }
    const P = []; let offen = null;
    L.forEach(x => { if (offen) { const ab = Math.round(Math.abs(x.z - offen.z) * 1e4) / 1e4; if (ab >= set.wzMin && ab <= set.wzMax) { P.push([offen, x, ab]); offen = null; return; } } offen = x; });
    T = "Dienstpaare im " + Mn + " " + y;
    H = zr("Gezählt", S.paare + " von " + nf(set.paare) + (S.paare >= set.paare ? " ✔" : " – noch " + (set.paare - S.paare) + " fehlen"), "b") +
      `<p class="note" style="margin:4px 0 0">Ein Paar = zwei Dienste hintereinander, deren Dienstbeginne ${nf(set.wzMin)}–${nf(set.wzMax)} Std. auseinanderliegen (Uhrzeit, nicht Datum).</p>` +
      h4("Diese Dienste bilden ein Paar") + (P.length ? P.map(([a, b, ab], i) => `<div class="zrow" style="display:block"><b>${i + 1}. Paar</b> <small style="color:var(--mute)">· Beginn ${de(ab)} Std. auseinander</small><div style="white-space:nowrap">${kurzDat(new Date(y, m - 1, a.t))} ${esc(a.txt)}</div><div style="white-space:nowrap">${kurzDat(new Date(y, m - 1, b.t))} ${esc(b.txt)}</div></div>`).join("") : `<p class="note">Noch kein Paar in diesem Monat.</p>`) +
      (P.length !== S.paare ? `<p class="note">Die App zählt zusätzlich über einen zweiten Weg (alle Dienstbeginne des Monats). Darum können es ${S.paare} sein, auch wenn oben ${P.length} direkt hintereinander stehen.</p>` : "") +
      h4("Alle Dienste mit Uhrzeit") + (L.length ? L.map(x => zr(kurzDat(new Date(y, m - 1, x.t)), esc(x.txt))).join("") : `<p class="note">Keine.</p>`);
  } else if (w === "url") {
    const Y = calcYear(y, 0, 12), vj = vorjahrRest(Y, 12), dj = djSonder(y, 12);
    T = "Urlaub " + y;
    H = h4("Das hast du noch (nach allen Einträgen " + y + ")") +
      zr("Erholungsurlaub", tg(Y.restEr)) + (vj > 0 ? zr("davon aus " + (y - 1) + " (verfällt 31.12." + y + ")", tg(vj), "neg") : "") +
      zr("Zusatzurlaub (§ 12 EUrlV)", tg(Y.restZu)) + (dj ? zr("Sonderurlaub Dienstjubiläum", tg(dj.offen)) : "") +
      zr("<b>Zusammen</b>", tg(Y.rest + (dj ? dj.offen : 0)), "b") +
      h4("So setzt es sich zusammen") + zr("Jahresurlaub " + y, tg(Y.anspruch)) + zr("+ Rest aus " + (y - 1), tg(Y.yi.rest || 0)) + zr("+ Zusatzurlaub (aus " + (y - 1) + " erarbeitet)", tg(Y.yi.zuvj || 0)) +
      zr("− eingetragen " + y, tg(Y.urlaub)) + `<p class="note" style="margin:4px 0 0">Eingetragener Urlaub geht zuerst vom Zusatzurlaub ab, dann vom ältesten Erholungsurlaub. Neu erarbeiteter Zusatzurlaub (${tg(Y.zu.t28)}) gilt erst ab 1.1.${y + 1}.</p>`;
    const B = urlaubBloecke(y), S2 = urlaubBloecke(y, "Sonderurlaub");
    H += h4("Eingetragene Urlaube " + y) + (B.length ? B.map(b => zr(`<span style="white-space:nowrap">${kurzDat(b.von)}${+b.bis !== +b.von ? " – " + kurzDat(b.bis) : ""}</span>`, b.n + (b.n === 1 ? " Tag" : " Tage") + (b.bis < heute ? " ✓" : ""), b.bis < heute ? "vorbei" : "")).join("") : `<p class="note">Noch kein Urlaub eingetragen.</p>`) +
      (S2.length ? h4("Sonderurlaub " + y) + S2.map(b => zr(`<span style="white-space:nowrap">${kurzDat(b.von)}${+b.bis !== +b.von ? " – " + kurzDat(b.bis) : ""}</span>`, b.n + (b.n === 1 ? " Tag" : " Tage"))).join("") : "") +
      `<p class="note">✓ = schon genommen.</p>`;
  } else if (w === "f") {
    const yi = yearIn(y), mitFt = setting("set_fwe") === "Sa, So und Feiertage";
    T = "F-Tage " + y + " bis " + Mn;
    H = zr("Stand Ende " + Mn, fText(fBilanz(y, m)), "b") + zr("Übertrag aus " + (y - 1), nf(yi.fvj || 0)) +
      `<p class="note" style="margin:4px 0 0">Für jeden Dienst an ${mitFt ? "Samstag, Sonntag oder Feiertag" : "Samstag oder Sonntag"} steht dir ein F-Tag zu.</p>`;
    for (let i = m; i >= 1; i--) { const x = fMonat(y, i), md = monthData(y, i), F = [];
      for (let t = 1; t <= new Date(y, i, 0).getDate(); t++) { const d = md.days[t]; if (d && d.art === "F") F.push(t); }
      if (!x.tage.length && !F.length) continue;
      H += h4(MONATE_ANZ[i - 1] + ` <small style="color:var(--mute);font-weight:600">· Dienste ${x.we} : F ${x.f}</small>`) +
        x.tage.map(t => { const d = mitVl(md.days[t] || {}), dt = new Date(y, i - 1, t); return zr("Dienst " + kurzDat(dt), esc([d.b1 && d.e1 ? d.b1 + "–" + d.e1 : "", d.b2 && d.e2 ? d.b2 + "–" + d.e2 : ""].filter(Boolean).join(" · ")) + (feiertagName(dt, calcMonth(y, i).S.set) ? " (Feiertag)" : "")); }).join("") +
        F.map(t => zr("F-Tag " + kurzDat(new Date(y, i - 1, t)), "genommen", "pos")).join(""); }
  }
  $("ampT").textContent = T; $("ampL").innerHTML = H; $("ampDlg").classList.add("open"); $("ampL").scrollTop = 0;
}
$("ampOk").onclick = () => $("ampDlg").classList.remove("open");
$("ampDlg").addEventListener("click", e => { if (e.target.id === "ampDlg") $("ampDlg").classList.remove("open"); });
function urlaubKarte() {
  if (!$("urlx")) return;
  const heute = new Date(); heute.setHours(0, 0, 0, 0);
  const B = urlaubBloecke(cur.y), summe = B.reduce((a, b) => a + b.n, 0);
  // 1.59: Jahre einzeln aufrufen (flatMap gab den Index als zweiten Wert mit → Folgejahr wurde nicht gefunden)
  const jahre = [...new Set([heute.getFullYear(), heute.getFullYear() + 1, cur.y])].sort();
  const alle = jahre.flatMap(j => urlaubBloecke(j)), jetzt = alle.find(b => b.von <= heute && b.bis >= heute), naechst = alle.find(b => b.von > heute);
  const zr = b => kurzDat(b.von) + (+b.bis !== +b.von ? " – " + kurzDat(b.bis) : "");
  const haupt = jetzt ? `☀ Du hast Urlaub<br><span style="white-space:nowrap">${zr(jetzt)}</span>` : naechst ? (() => { const t = Math.round((naechst.von - heute) / 864e5); return `☀ Nächster Urlaub in ${t} ${t === 1 ? "Tag" : "Tagen"}<br><span style="white-space:nowrap">${zr(naechst)}</span>`; })() : B.length ? "☀ Kein weiterer Urlaub geplant" : "☀ Noch kein Urlaub geplant";
  const offen = B.filter(b => b.bis >= heute).length;
  const unter = B.length ? `${B.length} ${B.length === 1 ? "Urlaub" : "Urlaube"} ${cur.y} geplant · ${summe} ${summe === 1 ? "Tag" : "Tage"}${offen < B.length ? " · " + (B.length - offen) + " vorbei" : ""}` : "";
  $("urlS").innerHTML = `<span style="flex:1;min-width:0">${haupt}${unter ? `<small style="display:block;font-weight:600;color:var(--mute);font-size:12px">${unter}</small>` : ""}</span>`;
  const DB = urlaubBloecke(cur.y, "DA"), daN = DB.reduce((a, b) => a + b.n, 0), dS = daStd(cur.y);
  const daL = DB.length ? `<span class="zrow" style="font-weight:700;margin-top:8px"><span>DA ${cur.y}</span><span>${daN} ${daN === 1 ? "Tag" : "Tage"} · −${de(daN * dS)} Std.</span></span>` + DB.map(b => `<span class="zrow${b.bis < heute ? " vorbei" : ""}"><span>${kurzDat(b.von)}${+b.bis !== +b.von ? " – " + kurzDat(b.bis) : ""}</span><b>${b.n} ${b.n === 1 ? "Tag" : "Tage"} · −${de(b.n * dS)} Std.</b></span>`).join("") : "";
  $("urlL").innerHTML = (B.length ? `<span class="zrow" style="font-weight:700"><span>Urlaub ${cur.y}</span><span>${summe} ${summe === 1 ? "Tag" : "Tage"}</span></span>` + B.map(b => `<span class="zrow${b.bis < heute ? " vorbei" : ""}"><span>${kurzDat(b.von)}${+b.bis !== +b.von ? " – " + kurzDat(b.bis) : ""}</span><b>${b.n} ${b.n === 1 ? "Tag" : "Tage"}</b></span>`).join("") : `<span class="note" style="display:block">In ${cur.y} ist noch kein Urlaub eingetragen.</span>`) + daL;
}
// DA-Tage im Jahr y NACH Monat m (geplant) und ihre Stunden – damit die Startseite den Jahres-Stand zeigt
function daSpaeter(y, m) {
  let tage = 0; for (let mm = m + 1; mm <= 12; mm++) tage += Object.values(monthData(y, mm).days || {}).filter(r => r && r.art === "DA").length;
  return {tage, std: tage * daStd(y)};
}
function daStd(y) { const s = calcMonth(y, 1).S.set; return isNaN(s.abzugDA) ? s.regel : s.abzugDA; }
function daVerlauf(y) {
  return MONATE_ANZ.map((n, i) => { const m = i + 1, md = monthData(y, m), tage = Object.values(md.days || {}).filter(r => r && r.art === "DA").length, S = calcMonth(y, m).S;
    return {m, n, da: tage, std: tage * daStd(y), ende: S.ueber}; });
}
function daHtml(y, nurMonat) {
  const V = daVerlauf(y), h0 = new Date(), jetztM = h0.getFullYear() === y ? h0.getMonth() + 1 : h0.getFullYear() > y ? 12 : 0;
  const jetzt = jetztM ? V[jetztM - 1].ende : (calcMonth(y, 1).carry || {}).ue;
  const zeile = v => { const neg = v.ende < -0.004; return `<div class="zrow${v.m === plM && !nurMonat ? " dan" : ""}"><span>${v.n}${v.da ? ` <small class="dak">${v.da} DA · −${de(v.std)} Std.</small>` : ""}</span><b class="${neg ? "neg" : "pos"}">${deS(v.ende)}${neg && v.da ? ` <small>fehlen ${de(-v.ende)}</small>` : ""}</b></div>`; };
  if (nurMonat) { const v = V[plM - 1]; if (!v.da && v.ende >= -0.004) return ""; return `<div class="sec dabox"><b>DA im ${v.n}: ${v.da} ${v.da === 1 ? "Tag" : "Tage"} (−${de(v.std)} Std.)</b><br>Überstunden Ende ${v.n}: <b class="${v.ende < -0.004 ? "neg" : "pos"}">${deS(v.ende)} Std.</b>${v.ende < -0.004 ? ` · <b class="neg">bis dahin fehlen noch ${de(-v.ende)} Std.</b>` : " · reicht ✓"}</div>`; }
  if (!V.some(v => v.da)) return `<div class="sec"><h3 style="margin:0 0 4px;font-size:16px">Überstunden und DA ${y}</h3><p class="note" style="margin:0">Noch kein DA geplant. In der Monatsansicht oben „DA“ wählen und Arbeitstage antippen.</p></div>`;
  const erst = V.find(v => v.da && v.ende < -0.004);
  return `<div class="sec"><h3 style="margin:0 0 4px;font-size:16px">Überstunden und DA ${y}</h3>
    <p class="note" style="margin:0 0 6px">${jetztM ? `Stand jetzt (Ende ${MONATE_ANZ[jetztM - 1]}): <b>${deS(jetzt)} Std.</b> · ` : `Übertrag aus ${y - 1}: <b>${deS(jetzt || 0)} Std.</b> · `}1 DA = ${de(daStd(y))} Std.${erst ? ` · <b class="neg">Im ${erst.n} reicht es noch nicht.</b>` : " · <b class=\"pos\">Alle geplanten DA sind gedeckt ✓</b>"}</p>
    ${V.map(zeile).join("")}<p class="note" style="margin:6px 0 0">Überstunden am Monatsende, geplante DA schon abgezogen. Künftige Tage ohne Eintrag zählen mit ±0.</p></div>`;
}
const plFak = r => (Math.round(r * 10) / 10).toLocaleString("de-DE", {maximumFractionDigits: 1});
function planKarte({r, key, st, j}, set, mitLeiste) {
  const on = !!j.g;
  return `<div class="sec plc${on ? " on" : ""}${r.r >= 4 ? " gut" : ""}" data-pk="${key}">
      <div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1;min-width:0"><b style="font-size:16px">${esc(planAnlass(r))}</b>
        <div style="font-size:14px;margin-top:2px">${kurzDat(r.von)} – ${kurzDat(r.bis)}${r.bis.getFullYear()}</div></div>
        <button class="btn ghost plstar" data-plg="${key}" aria-label="${on ? "Als nicht geplant markieren" : "Als geplant merken"}" aria-pressed="${on ? "true" : "false"}">${j.g ? "★" : "☆"}</button></div>
      <div class="chips" style="margin:6px 0"><span><b>${r.L}</b> Tage frei</span><span><b>${r.k}</b> Urlaubstag${r.k > 1 ? "e" : ""}</span><span class="${r.r >= 4 ? "ok" : ""}">Faktor <b>${plFak(r.r)}</b></span>${st.alle ? `<span class="ok">✔ im Kalender</span>` : st.ur ? `<span>${st.ur} von ${r.k} schon Urlaub</span>` : ""}</div>
      ${mitLeiste ? planLeiste(r, set) : ""}
      <div style="font-size:14px">Urlaub nehmen: <b>${esc(planBereiche(r.urlaub))}</b></div>
      ${st.bel.length ? `<p class="note" style="margin:4px 0 0;color:var(--bad)">Schon belegt (z. B. Dienst): ${esc(st.bel.map(kurzDat).join(", "))} – wird beim Eintragen übersprungen.</p>` : ""}
      <textarea class="pln" data-pln="${key}" rows="1" placeholder="Notiz, z. B. mit Familie abstimmen">${esc(j.n || "")}</textarea>
      <div style="display:flex;gap:8px;margin-top:6px">${st.alle || st.ur ? `<button class="btn small" data-plout="${key}" style="flex:1">Aus Kalender nehmen</button>` : ""}${st.alle ? "" : `<button class="btn pri small" data-plin="${key}" style="flex:1">In Kalender eintragen</button>`}</div>
    </div>`;
}
// Tageszustand für die Kalender: sa/so/ft, Urlaub, belegt, Vorschlag (gemerkt = stark, sonst dezent)
function planZelle(d, set, vor, vorG) {
  const rec = (monthData(d.getFullYear(), d.getMonth() + 1).days || {})[d.getDate()], wd = d.getDay(), fr = frei(d, set), ft = fr && wd !== 0 && wd !== 6, iso = isoD(d);
  let c = wd === 6 ? "sa" : wd === 0 ? "so" : ft ? "ft" : "", mk = "";
  if (rec && rec.art === "Urlaub") { c += " ur"; mk = "U"; }
  else if (rec && rec.art === "DA" && !(rec.b1 || rec.b2)) { c += " da"; mk = "DA"; }
  else if (rec && (rec.art === "F" || rec.art === "Freizeitausgleich") && !(rec.b1 || rec.b2)) { c += " fx"; mk = rec.art === "F" ? "F" : "FA"; }
  else if (hatEintrag(rec)) { c += " be"; mk = rec.art && rec.art !== "Dienst" ? String(rec.art).slice(0, 2) : (rec.b1 || rec.b2 ? "D" : "•"); }
  else if (vorG.has(iso)) { c += " vo"; mk = "U?"; }
  else if (vor.has(iso)) { c += " vs"; }
  else if (ft) mk = "FT";
  return {c, mk, iso, ft};
}
function planMonat(y, m, set, vor, vorG, mini) {
  const erster = new Date(y, m - 1, 1), off = (erster.getDay() + 6) % 7, tage = new Date(y, m, 0).getDate();
  let h = mini ? "" : ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map(x => `<span class="mh">${x}</span>`).join("");
  for (let i = 0; i < off; i++) h += `<span></span>`;
  for (let t = 1; t <= tage; t++) { const d = new Date(y, m - 1, t), z = planZelle(d, set, vor, vorG);
    h += mini ? `<span class="mz ${z.c}">${t}</span>` : `<button class="mc ${z.c}" data-tld="${z.iso}" aria-label="${kurzDat(d)}${z.ft ? " Feiertag" : ""}${z.mk === "U" ? " Urlaub" : ""}"><b>${t}</b><i>${z.mk}</i></button>`; }
  return `<div class="${mini ? "mgm" : "mg"}">${h}</div>`;
}
function fillPlan() {
  const y = plY, set = calcMonth(y, 1).S.set, P = brueckenPlan(y, set, frei, feiertagName), J = planJahr(y);
  plData = P;
  const blName = Object.keys(LAENDER).find(k => LAENDER[k] === set.bl) || set.bl;
  $("plTitle").innerHTML = "Urlaubsplaner<small>" + (plView === "monat" ? MONATE_ANZ[plM - 1] + " " : "") + y + "</small>";
  let rest = null; try { rest = calcYear(y, 0, 12).rest; } catch (e) {}
  const items = P.out.map(r => ({r, key: planKey(r), st: planTage(r), j: J.s[planKey(r)] || {}}));
  const gepl = items.filter(x => x.j.g), sumU = gepl.reduce((a, x) => a + x.r.k, 0), sumF = gepl.reduce((a, x) => a + x.r.L, 0);
  const vor = new Set(), vorG = new Set(); items.forEach(x => x.r.urlaub.forEach(d => { if (x.r.r >= 3) vor.add(isoD(d)); if (x.j.g) vorG.add(isoD(d)); }));
  const FT = Object.entries(feiertage(y, set.bl)).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([iso, n]) => { const [Y, Mo, D] = iso.split("-").map(Number); return [new Date(Y, Mo - 1, D), n]; });
  const leg = `<div class="ibx" style="margin-top:6px">Farben <button class="ib" data-ib aria-label="Legende">i</button><p class="note pleg inf"><span class="lg ft"></span>Feiertag <span class="lg sa"></span>Sa <span class="lg so"></span>So <span class="lg ur"></span>Urlaub <span class="lg da"></span>DA <span class="lg fx"></span>F-Tag <span class="lg vo"></span>gemerkter Vorschlag <span class="lg vs"></span>lohnender Brückentag (ab Faktor 3) · <b>D</b> = Dienst · Antippen eines Arbeitstags trägt Urlaub bzw. DA ein, nochmal antippen nimmt es wieder weg. Belegte Tage (Dienst) bitte im Monat ändern.</p></div>`;
  let h = `<div class="pltab">${[["monat", "Monat"], ["jahr", "Jahresübersicht"], ["liste", "Alle Vorschläge"]].map(([k, l]) => `<button data-plv="${k}" class="${plView === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="sec plsum"><span>Geplant ${y}: <b>${sumU} Urlaubstage</b> für <b>${sumF} Tage frei</b></span>${rest !== null && !isNaN(rest) ? `<span>Resturlaub: <b>${tg(rest)}</b></span>` : ""}</div>`;
  if (plView === "monat") {
    const m = plM, ms = new Date(y, m - 1, 1), me = new Date(y, m, 0);
    h += `<div class="sec"><div class="plart" role="group" aria-label="Eintragen als"><span>Antippen trägt ein:</span>${["Urlaub", "DA"].map(a => `<button data-plart="${a}" class="${plArt === a ? "on" : ""}" aria-pressed="${plArt === a}">${a === "DA" ? "DA (−" + de(daStd(y)) + " Std.)" : "Urlaub"}</button>`).join("")}</div><div class="plart plbr" role="group" aria-label="Feiertage und Brückentage"><span>Brückentage:</span>${["Ja", "Nein"].map(a => `<button data-plbr="${a}" class="${plBr() === (a === "Ja") ? "on" : ""}" aria-pressed="${plBr() === (a === "Ja")}">${a === "Ja" ? "An" : "Aus"}</button>`).join("")}<button class="ib" data-ib aria-label="Info">i</button><p class="note inf" style="margin:2px 0 0;flex-basis:100%">An: Tippst du einen Brückentag an (1–2 Arbeitstage zwischen Feiertag und Wochenende), wird die ganze Brücke eingetragen. Wochenenden und Feiertage werden nie als Urlaub gezählt. Unten siehst du, wie viele Tage du am Stück frei hast.</p></div>${planMonat(y, m, set, vor, vorG, false)}${leg}</div>` + daHtml(y, true) + (plBr() ? planBloeckeHtml(y, m, set) : "");
    const ftM = FT.filter(([d]) => d.getMonth() + 1 === m);
    const ohneM0 = P.ohne.filter(r => r.bis >= ms && r.von <= me);
    h += `<details class="sec more"><summary>Feiertage im ${MONATE_ANZ[m - 1]} <small class="dz">${ftM.length}${ohneM0.length ? " · " + ohneM0.length + " langes WE" : ""}</small><b class="chev">›</b></summary>${ftM.length ? ftM.map(([d, n]) => { const we = d.getDay() === 0 || d.getDay() === 6; return `<div class="zrow"${we ? ' style="color:var(--mute)"' : ""}><span>${kurzDat(d)}</span><span style="text-align:right">${esc(n)}${we ? " (Wochenende)" : ""}</span></div>`; }).join("") : `<p class="note" style="margin:0">Kein Feiertag in ${esc(blName)}.</p>`}`;
    const ohneM = P.ohne.filter(r => r.bis >= ms && r.von <= me);
    if (ohneM.length) h += ohneM.map(r => `<div class="zrow"><span>Langes Wochenende ohne Urlaub</span><b>${kurzDat(r.von)} – ${kurzDat(r.bis)} · ${r.L} Tage</b></div>`).join("");
    h += `</details>`;
    const imM = items.filter(x => x.r.bis >= ms && x.r.von <= me);
    h += imM.length ? `<details class="sec more"><summary>Brückentag-Vorschläge <small class="dz">${imM.length}</small><b class="chev">›</b></summary>${imM.map(x => planKarte(x, set, false)).join("")}</details>` : "";
    h += `<button class="btn" id="plFtInfo" style="width:100%;margin-top:4px">ℹ️ Feiertage im ${MONATE_ANZ[m - 1]} (${ftM.length})</button>`;
  } else if (plView === "jahr") {
    h += `<div class="yg">${MONATE_ANZ.map((n, i) => { const anz = items.filter(x => x.j.g && x.r.von.getMonth() === i && x.r.von.getFullYear() === y).length, ftn = FT.filter(([d]) => d.getMonth() === i).length;
      return `<button class="ym" data-plm="${i + 1}"><span class="ymh">${n}${ftn ? `<small>${ftn} FT</small>` : ""}${anz ? `<small class="g">★ ${anz}</small>` : ""}</span>${planMonat(y, i + 1, set, vor, vorG, true)}</button>`; }).join("")}</div>${leg}`;
    h += daHtml(y, false);
    h += `<details class="sec more"><summary>Feiertage ${y} <small class="dz">${FT.length}</small><b class="chev">›</b></summary>${FT.map(([d, n]) => { const we = d.getDay() === 0 || d.getDay() === 6;
      return `<div class="zrow"${we ? ' style="color:var(--mute)"' : ""}><span>${kurzDat(d)}</span><span style="text-align:right">${esc(n)}${we ? " (Wochenende)" : ""}</span></div>`; }).join("")}</details>`;
    h += `<details class="sec more"${J.n ? " open" : ""}><summary>Meine Notizen ${y}<b class="chev">›</b></summary><textarea class="pln" id="plNote" rows="4" placeholder="z. B. Schulferien, Familienurlaub, Absprachen mit Kollegen">${esc(J.n || "")}</textarea></details>
      <button class="btn" id="plPdf" style="width:100%">Als PDF ausgeben</button>`;
  } else {
    const shown = items.filter(x => plFilter === "alle" ? true : plFilter === "gut" ? x.r.r >= 3 : !!x.j.g);
    h += `<div class="chips" id="plF" style="margin:0 0 10px">${[["alle", "Alle"], ["gut", "Lohnend (ab Faktor 3)"], ["gepl", "Nur geplant"]].map(([k, l]) => `<button data-plf="${k}" class="${plFilter === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="ibx" style="margin:0 2px 10px">Was bedeuten die Zeichen? <button class="ib" data-ib aria-label="Info">i</button><p class="note inf" style="margin:4px 0 0">Leiste: <b>U?</b> = Vorschlag, <b>U</b> = Urlaub eingetragen, <b>D</b> = Dienst, <b>FT</b> = Feiertag. Arbeitstag antippen = Urlaub dazu oder weg. ☆ = Vorschlag merken.</p></div>`;
    h += shown.length ? shown.map(x => planKarte(x, set, true)).join("") : `<p class="note">${plFilter === "gepl" ? "Noch nichts geplant. Mit ☆ einen Vorschlag merken." : "Keine Vorschläge gefunden."}</p>`;
    h += `<details class="sec more"><summary>Lange Wochenenden ohne Urlaub <small class="dz">${P.ohne.length}</small><b class="chev">›</b></summary>${P.ohne.length ? P.ohne.map(r => `<div class="zrow"><span>${kurzDat(r.von)} – ${kurzDat(r.bis)}<small style="display:block;color:var(--mute)">${esc(planAnlass(r))}</small></span><b>${r.L} Tage</b></div>`).join("") : `<p class="note">keine in ${y}</p>`}</details>`;
  }
  h += `<div class="ibx" style="margin:10px 2px 0">Woher kommen die Daten? <button class="ib" data-ib aria-label="Info">i</button><p class="note inf" style="margin:4px 0 0">Feiertage ${esc(blName)}${set.hsfrei ? ", 24./31.12. dienstfrei" : ""} (⚙︎ → Online-Daten). Vorschläge: wenigste Urlaubstage, bester Faktor (freie Tage je Urlaubstag), längster Block. DA-Stunden aus ⚙︎ → Urlaub, DA … → „Abzug bei DA“. Der Urlaubsplaner ist nur auf diesem Gerät freigeschaltet (5× auf die Versionszeile tippen = aus).</p></div>`;
  $("plBody").innerHTML = h;
}
function planTagTipp(iso) {
  const [y, m, t] = iso.split("-").map(Number), d = new Date(y, m - 1, t), set = calcMonth(y, m).S.set, md = monthData(y, m, true), rec = md.days[t];
  if (rec && (rec.art === "Urlaub" || (rec.art === "DA" && !(rec.b1 || rec.b2)))) { const war = rec.art; delete rec.art; if (!behalten(rec)) delete md.days[t]; toast(kurzDat(d) + (war === "DA" ? " kein DA mehr." : " kein Urlaub mehr.")); }
  else if (frei(d, set)) { toast(kurzDat(d) + " ist sowieso frei."); return; }
  else if (hatEintrag(rec)) { toast(kurzDat(d) + ": hier steht schon etwas (z. B. Dienst). Bitte im Monat ändern."); return; }
  else if (plBr() && planLuecke(d, set).bruecke) {
    const L = planLuecke(d, set), keys = new Set(); let n = 0;
    for (const x = new Date(L.a); x <= L.b; x.setDate(x.getDate() + 1)) { const xm = monthData(x.getFullYear(), x.getMonth() + 1, true), xr = xm.days[x.getDate()];
      if (hatEintrag(xr)) continue; xm.days[x.getDate()] = Object.assign(xr || {}, {art: plArt}); xm.t = Date.now(); keys.add(mkey(x.getFullYear(), x.getMonth() + 1)); n++; }
    keys.forEach(k => persist("m-" + k));
    const B = planBlock(L.a, set);
    toast("Brücke: " + n + (plArt === "DA" ? " DA-Tag" : " Urlaubstag") + (n === 1 ? "" : "e") + " → " + B.L + " Tage frei am Stück (" + kurzDat(B.von) + " – " + kurzDat(B.bis) + ").");
    const sc = $("plBody").scrollTop; fillPlan(); $("plBody").scrollTop = sc; render(); return;
  }
  else { md.days[t] = Object.assign(rec || {}, {art: plArt}); const B = plBr() ? planBlock(d, set) : null;
    toast(kurzDat(d) + (plArt === "DA" ? " DA eingetragen (−" + de(daStd(y)) + " Std.)" : " Urlaub eingetragen") + (B && B.L > 1 ? " · " + B.L + " Tage frei am Stück." : ".")); }
  md.t = Date.now(); persist("m-" + mkey(y, m)); const sc = $("plBody").scrollTop; fillPlan(); $("plBody").scrollTop = sc; render();
}
// Feiertage & Brückentage im Urlaubsplaner (1.58): Schalter, Brücken-Erkennung, freie Blöcke, Feiertags-Info
function plBr() { return (state.settings._plbr || "Ja") === "Ja"; }
const planAus = (x, set) => { if (frei(x, set)) return true; const r = (monthData(x.getFullYear(), x.getMonth() + 1).days || {})[x.getDate()];
  return !!r && (r.art === "Urlaub" || r.art === "Sonderurlaub" || ((r.art === "DA" || r.art === "F" || r.art === "Freizeitausgleich") && !(r.b1 || r.b2))); };
function planLuecke(d, set) {
  const tag = (x, n) => { const z = new Date(x); z.setDate(z.getDate() + n); return z; };
  let a = new Date(d), b = new Date(d);
  while (!frei(tag(a, -1), set) && (d - a) / 864e5 < 6) a = tag(a, -1);
  while (!frei(tag(b, 1), set) && (b - d) / 864e5 < 6) b = tag(b, 1);
  const n = Math.round((b - a) / 864e5) + 1, ftWt = x => { const w = x.getDay(); return w !== 0 && w !== 6 && frei(x, set); };
  return {a, b, n, bruecke: n <= 2 && (ftWt(tag(a, -1)) || ftWt(tag(b, 1)))};
}
// zusammenhängender freier Block um d (Wochenende, Feiertag, Urlaub, DA, F)
function planBlock(d, set) {
  const tag = (x, n) => { const z = new Date(x); z.setDate(z.getDate() + n); return z; };
  let von = new Date(d), bis = new Date(d);
  while (planAus(tag(von, -1), set) && (d - von) / 864e5 < 60) von = tag(von, -1);
  while (planAus(tag(bis, 1), set) && (bis - d) / 864e5 < 60) bis = tag(bis, 1);
  let u = 0, da = 0; const ft = [];
  for (const x = new Date(von); x <= bis; x.setDate(x.getDate() + 1)) { const r = (monthData(x.getFullYear(), x.getMonth() + 1).days || {})[x.getDate()], w = x.getDay();
    if (frei(x, set)) { if (w !== 0 && w !== 6) ft.push(feiertagName(x, set) || "frei"); continue; }
    if (r && (r.art === "Urlaub" || r.art === "Sonderurlaub")) u++; else if (r && r.art === "DA") da++; }
  return {von, bis, L: Math.round((bis - von) / 864e5) + 1, u, da, ft};
}
function planBloeckeHtml(y, m, set) {
  const ms = new Date(y, m - 1, 1), me = new Date(y, m, 0), L = [];
  for (const x = new Date(ms); x <= me; x.setDate(x.getDate() + 1)) {
    if (frei(x, set) || !planAus(x, set)) continue;
    const B = planBlock(x, set); if (!L.some(b => +b.von === +B.von)) L.push(B);
  }
  if (!L.length) return "";
  return `<div class="sec dabox"><b>Frei am Stück im ${MONATE_ANZ[m - 1]}</b>${L.map(B => `<div class="zrow fas"><span>${B.L === 1 ? kurzDat(B.von) : kurzDat(B.von) + " – " + kurzDat(B.bis)}<small style="display:block;color:var(--mute)">${[B.u ? B.u + " Urlaubstag" + (B.u > 1 ? "e" : "") : "", B.da ? B.da + " DA" : "", B.ft.length ? "Feiertag: " + esc(B.ft.join(", ")) : ""].filter(Boolean).join(" · ")}</small></span><b>${B.L} ${B.L === 1 ? "Tag" : "Tage"} frei</b></div>`).join("")}</div>`;
}
const FT_INFO = {"Neujahr": "Erster Tag des neuen Jahres.", "Hl. Drei Könige": "Erscheinung des Herrn, 6. Januar.", "Frauentag": "Internationaler Frauentag, 8. März.",
  "Karfreitag": "Freitag vor Ostern – Gedenken an die Kreuzigung Jesu.", "Ostermontag": "Zweiter Ostertag – Auferstehung Jesu.", "Tag der Arbeit": "1. Mai, Tag der Arbeitnehmer.",
  "Christi Himmelfahrt": "Immer ein Donnerstag, 39 Tage nach Ostersonntag – der Freitag danach ist der typische Brückentag.", "Pfingstmontag": "Zweiter Pfingsttag, 50 Tage nach Ostersonntag.",
  "Fronleichnam": "Immer ein Donnerstag, 60 Tage nach Ostersonntag – der Freitag danach ist der typische Brückentag.", "Mariä Himmelfahrt": "15. August.", "Weltkindertag": "20. September.",
  "Tag d. Dt. Einheit": "3. Oktober, Nationalfeiertag.", "Reformationstag": "31. Oktober, Beginn der Reformation 1517.", "Allerheiligen": "1. November, Gedenken an alle Heiligen.",
  "Buß- und Bettag": "Mittwoch vor dem 23. November.", "1. Weihnachtstag": "25. Dezember.", "2. Weihnachtstag": "26. Dezember."};
function planFtInfo() {
  const y = plY, m = plM, set = calcMonth(y, m).S.set, blName = Object.keys(LAENDER).find(k => LAENDER[k] === set.bl) || set.bl, WT = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"], L = [];
  for (let t = 1; t <= new Date(y, m, 0).getDate(); t++) { const d = new Date(y, m - 1, t), n = feiertagName(d, set); if (n) L.push([d, n]); }
  $("ftT").textContent = "Feiertage im " + MONATE_ANZ[m - 1] + " " + y;
  $("ftL").innerHTML = (L.length ? L.map(([d, n]) => { const we = d.getDay() === 0 || d.getDay() === 6, lk = planLuecke(new Date(d.getFullYear(), d.getMonth(), d.getDate() + (d.getDay() === 4 ? 1 : d.getDay() === 2 ? -1 : 0)), set);
    const br = !we && (d.getDay() === 2 || d.getDay() === 4) && lk.bruecke ? ` <b class="pos">Brückentag: ${kurzDat(lk.a)}</b>` : "";
    return `<div class="zrow" style="display:block"><b>${WT[d.getDay()]}, ${kurzDat(d)} – ${esc(n)}</b><small style="display:block;color:var(--mute)">${esc(FT_INFO[n] || (/Heiligabend|Silvester/.test(n) ? "Laut ⚙︎ dienstfrei." : ""))}${we ? " Fällt aufs Wochenende." : ""}${br}</small></div>`; }).join("") : `<p class="note">Kein Feiertag in ${esc(blName)}.</p>`) +
    `<p class="note" style="margin:8px 0 0">Bundesland: ${esc(blName)} (⚙︎ → Arbeitszeit). Nur gesetzliche Feiertage, landesweit.</p>`;
  $("ftDlg").classList.add("open");
}
$("ftOk").onclick = () => $("ftDlg").classList.remove("open");
$("ftDlg").addEventListener("click", e => { if (e.target.id === "ftDlg") $("ftDlg").classList.remove("open"); });
function planEintragen(r) {
  const keys = new Set(); let n = 0, sk = 0;
  r.urlaub.forEach(d => { const y = d.getFullYear(), m = d.getMonth() + 1, md = monthData(y, m, true), rec = md.days[d.getDate()];
    if (rec && rec.art === "Urlaub") return; if (hatEintrag(rec)) { sk++; return; }
    md.days[d.getDate()] = Object.assign(rec || {}, {art: "Urlaub"}); md.t = Date.now(); keys.add(mkey(y, m)); n++; });
  keys.forEach(k => persist("m-" + k));
  return {n, sk};
}
function planAustragen(r) {
  const keys = new Set(); let n = 0;
  r.urlaub.forEach(d => { const y = d.getFullYear(), m = d.getMonth() + 1, md = monthData(y, m, true), rec = md.days[d.getDate()];
    if (!rec || rec.art !== "Urlaub") return; delete rec.art; if (!behalten(rec)) delete md.days[d.getDate()]; md.t = Date.now(); keys.add(mkey(y, m)); n++; });
  keys.forEach(k => persist("m-" + k));
  return n;
}
$("plBody").addEventListener("click", e => {
  const tl = e.target.closest("[data-tld]"); if (tl) { planTagTipp(tl.dataset.tld); return; }
  const pb = e.target.closest("[data-plbr]"); if (pb) { state.settings._plbr = pb.dataset.plbr; planSave(); const sc = $("plBody").scrollTop; fillPlan(); $("plBody").scrollTop = sc; return; }
  if (e.target.closest("#plFtInfo")) { planFtInfo(); return; }
  const pa = e.target.closest("[data-plart]"); if (pa) { plArt = pa.dataset.plart; const sc = $("plBody").scrollTop; fillPlan(); $("plBody").scrollTop = sc; return; }
  const f = e.target.closest("[data-plf]"); if (f) { plFilter = f.dataset.plf; fillPlan(); return; }
  const v = e.target.closest("[data-plv]"); if (v) { plView = v.dataset.plv; fillPlan(); $("plBody").scrollTop = 0; return; }
  const ym = e.target.closest("[data-plm]"); if (ym) { plM = +ym.dataset.plm; plView = "monat"; fillPlan(); $("plBody").scrollTop = 0; return; }
  const mv = e.target.closest("[data-plmv]"); if (mv) { planMonatWechsel(+mv.dataset.plmv); return; }
  const find = k => plData.out.find(r => planKey(r) === k);
  const g = e.target.closest("[data-plg]"); if (g) { const J = planJahr(plY, true), o = J.s[g.dataset.plg] = J.s[g.dataset.plg] || {}; o.g = !o.g; if (!o.g && !o.n) delete J.s[g.dataset.plg]; planSave(); fillPlan(); return; }
  const a = e.target.closest("[data-plin]"); if (a) { const r = find(a.dataset.plin); if (!r) return;
    confirmDlg(r.k + " Urlaubstag" + (r.k > 1 ? "e" : "") + " eintragen: " + planBereiche(r.urlaub) + "? Tage, an denen schon etwas steht, bleiben wie sie sind.", "Eintragen", () => {
      const {n, sk} = planEintragen(r), J = planJahr(plY, true), o = J.s[a.dataset.plin] = J.s[a.dataset.plin] || {}; o.g = true; planSave();
      fillPlan(); render(); toast(n + " Urlaubstag" + (n === 1 ? "" : "e") + " eingetragen" + (sk ? ", " + sk + " belegte übersprungen" : "") + "."); }); return; }
  const o = e.target.closest("[data-plout]"); if (o) { const r = find(o.dataset.plout); if (!r) return;
    confirmDlg("Urlaub an diesen Tagen wieder austragen? " + planBereiche(r.urlaub) + ". Nur die Art „Urlaub“ wird entfernt, andere Einträge bleiben.", "Austragen", () => {
      const n = planAustragen(r); fillPlan(); render(); toast(n + " Tag" + (n === 1 ? "" : "e") + " ausgetragen."); }); return; }
  if (e.target.closest("#plPdf")) { try { const r = makeBrueckePdf(plY); deliver(r.blob, r.name, "Urlaubsplaner " + plY); } catch (er) { console.error(er); toast("PDF konnte nicht erstellt werden."); } }
});
$("plBody").addEventListener("change", e => {
  const t = e.target; if (t.id === "plNote") { planJahr(plY, true).n = t.value; planSave(); return; }
  if (t.dataset.pln) { const J = planJahr(plY, true), o = J.s[t.dataset.pln] = J.s[t.dataset.pln] || {}; o.n = t.value.trim(); if (!o.g && !o.n) delete J.s[t.dataset.pln]; planSave(); }
});
$("plBody").addEventListener("input", e => { if (e.target.classList.contains("pln")) { e.target.style.height = "auto"; e.target.style.height = e.target.scrollHeight + "px"; } });
function planMonatWechsel(dm) { plM += dm; if (plM < 1) { plM = 12; plY--; } if (plM > 12) { plM = 1; plY++; } fillPlan(); $("plBody").scrollTop = 0; }
$("plPrev").onclick = () => { if (plView === "monat") planMonatWechsel(-1); else { plY--; fillPlan(); $("plBody").scrollTop = 0; } };
$("plNext").onclick = () => { if (plView === "monat") planMonatWechsel(1); else { plY++; fillPlan(); $("plBody").scrollTop = 0; } };
function openPlan() { plY = cur.y; plM = cur.m; fillPlan(); openSheet("planS"); $("plBody").scrollTop = 0; }
$("planCard").onclick = openPlan;
let verTaps = [];
function planTap() {
  const n = Date.now(); verTaps = verTaps.filter(t => n - t < 3000); verTaps.push(n);
  if (verTaps.length < 5) return; verTaps = [];
  if (planAn()) delete state.settings._planer; else state.settings._planer = "Ja";
  planSave(); render(); fillSettings(); toast(planAn() ? "Urlaubsplaner auf diesem Gerät eingeschaltet (Startseite)." : "Urlaubsplaner ausgeblendet.");
}

// ---------- Kalenderdatei (.ics) für den iPhone-Kalender – Dienste mit Uhrzeiten, Abwesenheiten, Termine
const CAL_OPT = [["d", "Dienste", "mit Uhrzeit"], ["u", "Urlaub", "auch Sonderurlaub"], ["da", "DA", ""], ["f", "F-Tage", "auch Freizeitausgl."], ["k", "Krank", ""], ["t", "Termine", "Sport, Schießen …"], ["p", "Private Termine", "Arzt, Familie …"]];
function calOpt() { const o = state.settings._calopt; const r = {}; CAL_OPT.forEach(([k]) => r[k] = !(o && o[k] === false)); return r; }
const artGruppe = a => a === "Urlaub" || a === "Sonderurlaub" ? "u" : a === "Krank" ? "k" : a === "DA" ? "da" : a === "F" || a === "Freizeitausgleich" ? "f" : "";
function icsText(von, bis, opt) { // von/bis: {y, m}
  opt = opt || calOpt();
  const seq = Math.max(0, Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 60000)); // steigt mit jeder Übernahme → Kalender ersetzt alte Fassung
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Arbeitszeit-App//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Dienst"];
  const z = s => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const dt = d => d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()), dtt = d => dt(d) + "T" + pad2(d.getHours()) + pad2(d.getMinutes()) + "00";
  const now = new Date(), stamp = now.getUTCFullYear() + pad2(now.getUTCMonth() + 1) + pad2(now.getUTCDate()) + "T" + pad2(now.getUTCHours()) + pad2(now.getUTCMinutes()) + "00Z";
  const fold = s => { const o = []; while (s.length > 74) { o.push(s.slice(0, 74)); s = " " + s.slice(74); } o.push(s); return o; };
  const ev = (uid, start, ende, ganz, sum, desc) => { L.push("BEGIN:VEVENT", "UID:" + uid + "@arbeitszeit-app", "DTSTAMP:" + stamp,
    ganz ? "DTSTART;VALUE=DATE:" + dt(start) : "DTSTART:" + dtt(start), ganz ? "DTEND;VALUE=DATE:" + dt(ende) : "DTEND:" + dtt(ende));
    fold("SUMMARY:" + z(sum)).forEach(x => L.push(x)); if (desc) fold("DESCRIPTION:" + z(desc)).forEach(x => L.push(x)); L.push("SEQUENCE:" + seq, "TRANSP:" + (ganz ? "TRANSPARENT" : "OPAQUE"), "END:VEVENT"); };
  const hm = (d, s) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || "")); if (!m) return null; return new Date(d.getFullYear(), d.getMonth(), d.getDate(), +m[1], +m[2]); };
  let offen = null, n = 0; // zusammenhängende ganztägige Abwesenheiten zu einem Termin
  const zu = () => { if (offen) { const e = new Date(offen.bis); e.setDate(e.getDate() + 1); ev("abw-" + dt(offen.von) + "-" + offen.k.replace(/\W/g, ""), offen.von, e, true, offen.sum, ""); offen = null; n++; } };
  for (let y = von.y, m = von.m; y < bis.y || (y === bis.y && m <= bis.m); m === 12 ? (m = 1, y++) : m++) {
    const md = monthData(y, m), tage = new Date(y, m, 0).getDate();
    for (let t = 1; t <= tage; t++) {
      const d = new Date(y, m - 1, t), rec = mitVl((md.days || {})[t] || {}), art = rec.art || "", abw = ABW_ARTEN.includes(art), abwMit = abw && !!opt[artGruppe(art)];
      if (art === "frei") { zu(); continue; }
      const dienste = abw || !opt.d ? [] : [[rec.b1, rec.e1], [rec.b2, rec.e2]].map(([b, e]) => [hm(d, b), hm(d, e)]).filter(([b, e]) => b && e);
      if (abwMit) {
        const sum = art === "F" ? "F-Tag" : art === "DA" ? "DA (Dienstausgleich)" : artName(art);
        if (offen && offen.k === art && Math.round((d - offen.bis) / 864e5) === 1) offen.bis = d; else { zu(); offen = {k: art, sum, von: d, bis: d}; }
      } else zu();
      const tm = opt.t ? rec.termin : "";
      const desc = [tm ? "Termin: " + rec.termin : "", rec.bem ? String(rec.bem) : ""].filter(Boolean).join("\n");
      dienste.forEach(([b, e], i) => { if (e <= b) e.setDate(e.getDate() + 1);
        const was = art && art !== "Dienst" ? artName(art) : "Dienst";
        const uz = pad2(b.getHours()) + ":" + pad2(b.getMinutes()) + "–" + pad2(e.getHours()) + ":" + pad2(e.getMinutes());
        ev("d-" + dt(d) + "-" + (i + 1), b, e, false, was + " " + uz + (tm ? " · " + tm : ""), desc); n++; });
      const artOhne = opt.d && art && art !== "Dienst" && !abw && !(rec.b1 && rec.e1) && !(rec.b2 && rec.e2);
      if (!dienste.length && !abw && (tm || artOhne)) { const e = new Date(d); e.setDate(e.getDate() + 1);
        ev("t-" + dt(d), d, e, true, [artOhne ? artName(art) : "", tm || ""].filter(Boolean).join(" · "), rec.bem ? String(rec.bem) : ""); n++; }
      if (opt.p) ptTag(d.getFullYear(), d.getMonth() + 1, d.getDate(), rec).forEach((x, i) => { const b = hm(d, x.uz), sum = (x.x || PT_LABEL[x.k] || x.k) + (x.x && x.k !== "Sonstiges" ? " (" + x.k + ")" : "");
        if (b) { let e = hm(d, x.bis); if (!e || e <= b) { e = new Date(b); e.setHours(e.getHours() + 1); } ev("p-" + dt(d) + "-" + (i + 1), b, e, false, sum, ""); }
        else { const e = new Date(d); e.setDate(e.getDate() + 1); ev("p-" + dt(d) + "-" + (i + 1), d, e, true, sum, ""); } n++; });
    }
  }
  zu(); L.push("END:VCALENDAR");
  return {text: L.join("\r\n") + "\r\n", n};
}
function makeIcs(y, m, opt) {
  const r = m ? icsText({y, m}, {y, m}, opt) : icsText({y, m: 1}, {y, m: 12}, opt);
  return {blob: new Blob([r.text], {type: "text/calendar"}), name: "Dienstkalender " + (m ? MONATE_ANZ[m - 1] + " " : "") + y + ".ics", n: r.n};
}

// Kalender-Fenster: aktuellen Monat in den Gerätekalender übernehmen
function calOpen() {
  const o = calOpt();
  $("calT").innerHTML = `<b>${MONATE_ANZ[cur.m - 1]} ${cur.y}</b> in den Kalender übernehmen`;
  $("calL").innerHTML = CAL_OPT.map(([k, l, i]) => `<label class="calo"><input type="checkbox" data-co="${k}"${o[k] ? " checked" : ""}><span>${esc(l)}${i ? `<small>${esc(i)}</small>` : ""}</span></label>`).join("");
  $("calDir").hidden = !calDirektMoeglich(); $("calGo").textContent = calDirektMoeglich() ? "Teilen (Mail)" : "Übernehmen";
  $("calDlg").classList.add("open");
}
$("calL").addEventListener("change", e => { const c = e.target.closest("[data-co]"); if (!c) return; const o = Object.assign({}, state.settings._calopt || {}); o[c.dataset.co] = c.checked; state.settings._calopt = o; state.settingsT = Date.now(); persist("settings"); });
$("calNo").onclick = () => $("calDlg").classList.remove("open");
$("calGo").onclick = () => {
  const o = calOpt(); if (!CAL_OPT.some(([k]) => o[k])) { toast("Bitte mindestens einen Haken setzen."); return; }
  const r = makeIcs(cur.y, cur.m, o); if (!r.n) { toast("In diesem Monat gibt es dafür keine Einträge."); return; }
  $("calDlg").classList.remove("open"); calZeigen(r);
};
$("calDir").onclick = () => {
  const o = calOpt(); if (!CAL_OPT.some(([k]) => o[k])) { toast("Bitte mindestens einen Haken setzen."); return; }
  const r = makeIcs(cur.y, cur.m, o); if (!r.n) { toast("In diesem Monat gibt es dafür keine Einträge."); return; }
  $("calDlg").classList.remove("open"); calDirekt(r);
};
$("calBtn2").onclick = calOpen;
// 1.89: Datumssuche unter dem Kalender – alle Jahre, tolerant (1.2.2026, 01.02.26, „1. Februar 2026“, „erster Februar“, heute/gestern)
const SU_MON = { jan: 1, jän: 1, jaen: 1, feb: 2, mär: 3, maer: 3, mar: 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
const SU_ORD = (() => { const b = ["", "erst", "zweit", "dritt", "viert", "fünft", "sechst", "siebt", "acht", "neunt", "zehnt", "elft", "zwölft", "dreizehnt", "vierzehnt", "fünfzehnt", "sechzehnt", "siebzehnt", "achtzehnt", "neunzehnt", "zwanzigst"], o = {};
  b.forEach((w, i) => { if (w) o[w] = i; }); ["ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun"].forEach((u, i) => o[u + "undzwanzigst"] = 21 + i);
  o["dreißigst"] = 30; o["dreissigst"] = 30; o["einunddreißigst"] = 31; o["einunddreissigst"] = 31; o["siebent"] = 7; return o; })();
function suchDatum(txt) {
  let s = String(txt || "").toLowerCase().trim().replace(/[,]/g, " ").replace(/\s+/g, " ");
  if (!s) return null;
  const h = new Date(); h.setHours(12, 0, 0, 0);
  const rel = { heute: 0, gestern: -1, vorgestern: -2, morgen: 1, übermorgen: 2 };
  if (s in rel) { h.setDate(h.getDate() + rel[s]); return {y: h.getFullYear(), m: h.getMonth() + 1, t: h.getDate()}; }
  s = s.replace(/^(am|der|den|vom|tag) /, "");
  // Ordinalwörter (Diktat): „erster“, „einundzwanzigsten“ …
  s = s.replace(/[a-zäöüß]+/g, w => { const st = w.replace(/(en|er|es|em|e)$/, ""); return SU_ORD[st] != null ? SU_ORD[st] + "." : w; });
  let d, m, y, r;
  if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) { y = +r[1]; m = +r[2]; d = +r[3]; }
  else if ((r = s.match(/^(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*(?:[.\/-]\s*(\d{2}|\d{4})?)?\.?$/))) { d = +r[1]; m = +r[2]; y = r[3]; }
  else if ((r = s.match(/^(\d{1,2})\s*\.?\s*([a-zäöü]+)\.?\s*(\d{2}|\d{4})?$/))) { d = +r[1]; y = r[3];
    const k = r[2].replace("ä", "ä"); m = SU_MON[k.slice(0, 4)] || SU_MON[k.slice(0, 3)] || null; if (!m) return null; }
  else if ((r = s.match(/^(\d{2})(\d{2})(\d{2}|\d{4})$/))) { d = +r[1]; m = +r[2]; y = r[3]; }
  else return null;
  if (y == null || y === "") y = cur.y; else { y = +y; if (y < 100) y += y < 80 ? 2000 : 1900; }
  if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= new Date(y, m, 0).getDate()) || y < 1990 || y > 2100) return null;
  return {y, m, t: d};
}
function suchZeig(f) {
  const E = $("suchE"); E.hidden = false; E.className = "";
  if (!f) { E.className = "f"; E.innerHTML = "Datum nicht erkannt. Beispiele: 1.2.2026 · 01.02.26 · 1. Februar 2026"; return; }
  const {y, m, t} = f, md = monthData(y, m), d = (md && md.days && md.days[t]) || {}, p = "r" + t + "_";
  let out = {}, det = {}; try { const c = calcMonth(y, m); out = c.out; det = c.det; } catch (e) {}
  const WTL = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"], dt = new Date(y, m - 1, t);
  const hasT = (d.b1 && d.e1) || (d.b2 && d.e2), art = d.art || "", z = [];
  if (hasT) { const dv = mitVl(d); z.push((art && art !== "Dienst" ? artName(art) + " " : "") + [dv.b1 && dv.e1 ? dv.b1 + "–" + dv.e1 : "", dv.b2 && dv.e2 ? dv.b2 + "–" + dv.e2 : ""].filter(Boolean).join(" · ") + (dv !== d ? " (" + vlTxt(d) + ")" : "")); }
  else if (art && art !== "Dienst") z.push(artName(art));
  if (d.pause && d.pause !== "0" && hasT) z.push("Pause " + d.pause);
  if (out[p + "netto"]) z.push("Ist " + out[p + "netto"] + " Std.");
  if (out[p + "saldo"]) z.push("Saldo " + String(out[p + "saldo"]).replace("-", "−"));
  if (out[p + "nacht"]) z.push("Nacht " + out[p + "nacht"]);
  if (out[p + "tg"]) z.push("Tagegeld");
  if (d.termin) z.push("Termin: " + d.termin);
  if (det[t] && det[t].sport) z.push("Sporttreff " + nf(det[t].sport) + " Std.");
  if (det[t] && det[t].hundUeb) z.push("Hundeübung " + nf(det[t].hundUeb) + " Std.");
  const leer = !hatEintrag(d);
  E.innerHTML = `<div class="sk"><b>${esc(WTL[dt.getDay()] + ", " + pad2(t) + "." + pad2(m) + "." + y)}</b><small>${esc(out[p + "feiertag"] || "")}</small></div>`
    + (leer ? `<div class="sm">Kein Eintrag an diesem Tag.</div>` : `<div class="sz">${z.map(x => `<span>${esc(x)}</span>`).join(" · ")}</div>`)
    + (d.bem ? `<div class="sm">✎ ${esc(d.bem)}</div>` : "")
    + `<div class="sa"><button class="btn small" data-sgo="1">Tag öffnen</button><button class="btn ghost small" data-sgo="2">Zum Monat</button><button class="btn ghost small" data-sgo="0" aria-label="Schließen">✕</button></div>`;
  E.dataset.y = y; E.dataset.m = m; E.dataset.t = t;
}
$("suchF").addEventListener("submit", e => { e.preventDefault(); suchZeig(suchDatum($("suchI").value)); $("suchI").blur(); });
$("suchE").addEventListener("click", e => { const b = e.target.closest("[data-sgo]"); if (!b) return; const E = $("suchE"), k = b.dataset.sgo;
  if (k === "0") { E.hidden = true; $("suchI").value = ""; return; }
  cur = {y: +E.dataset.y, m: +E.dataset.m}; render();
  if (k === "1") openDayFn(+E.dataset.t);
  else { const el = document.querySelector(`#list .day[data-t="${E.dataset.t}"]`); if (el) el.scrollIntoView({block: "center"}); } });

// Kalenderdatei weitergeben. iPhone: Web-Apps dürfen nicht direkt in den Kalender schreiben (data:/blob:-Links blockt iOS) –
// zuverlässig ist: Teilen-Menü → Mail an sich selbst → Anhang antippen → „Alle hinzufügen“.
// Wichtig: Safari/iOS lehnt beim Teilen manche Dateitypen ab (canShare = false) – dann landete die Datei bisher im
// Download-Weg und iOS zeigte sie nur als Text/PDF-Vorschau. Darum: erst text/calendar, sonst als text/plain mit Endung .ics teilen.
// iPhone: echte https-Adresse derselben Seite (vom Offline-Speicher/Service-Worker ausgeliefert, text/calendar) im selben Fenster
// öffnen – nur so zeigt iOS die Kalender-Abfrage „Alle hinzufügen“. data:/blob:-Links blockiert iOS.
const istIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const calDirektMoeglich = () => istIOS() && !window.claude && "caches" in window && !!(navigator.serviceWorker && navigator.serviceWorker.controller);
async function calDirekt(r) {
  try {
    const txt = await r.blob.text(), c = await caches.open("arbeitszeit-export");
    await c.put("kalender-export.ics", new Response(txt, {headers: {"Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": "inline; filename=\"" + r.name.replace(/[^\w .-]/g, "_") + "\""}}));
    location.href = "kalender-export.ics?t=" + Date.now();
  } catch (e) { console.error(e); toast("Direkt öffnen klappt hier nicht – bitte „Teilen (Mail)“ nehmen."); }
}
async function calZeigen(r) {
  if (!(window.claude && window.claude.use) && navigator.share && navigator.canShare) {
    const txt = await r.blob.text();
    for (const type of ["text/calendar", "text/plain"]) {
      let f = null; try { f = new File([txt], r.name, {type}); } catch (e) {}
      if (f && navigator.canShare({files: [f]})) { try { await navigator.share({files: [f]}); } catch (e) {} return; }
    }
  }
  deliver(r.blob, r.name, "Dienstkalender");
}

// PDF-Knopf: alle PDFs an einer Stelle (Monat wählbar)
let pY = cur.y, pM = cur.m;
function fillPdf() {
  const y = pY, m = pM, mn = MONATE_ANZ[m - 1] + " " + y;
  $("pTitle").innerHTML = "PDF<small>" + mn + "</small>";
  let besOk = false; try { const R = calcMonth(y, m); besOk = !!gesamtAbr(abrGehalt(y, m)); } catch (e) {}
  const it = (k, ic, t, sub, a, off) => `<button class="pl${off ? " off" : ""}" data-pdf="${k}" style="--a:${a}"><i>${ic}</i><span>${esc(t)}<small>${esc(sub)}</small></span><b>›</b></button>`;
  $("pBody").innerHTML = `<p class="note" style="margin:0 0 6px">Versand in eigener Verantwortung: Wohin du ein PDF schickst, entscheidest und verantwortest du selbst. </p><p class="note" style="margin:0 0 6px">Antippen = PDF erstellen. Danach im Teilen-Menü Mail, Drucken oder „In Dateien sichern“ wählen. Mit ‹ › den Monat wechseln.</p>` +
    pdfOptHtml() +
    `<div class="phd">${esc(mn)}</div>` +
    it("mon", "🗓", "Arbeitszeitnachweis " + MONATE_ANZ[m - 1], pdfInhaltTxt() + " · A4 quer", "light-dark(#1f5fbf,#5b9bf0)") +
    it("zul", "💶", "Zulagen " + MONATE_ANZ[m - 1], "DuZ, Zulage wechselnde Zeiten, Tagegeld · brutto und netto", "light-dark(#b5651d,#e0954f)") +
    it("abr", "🧾", "Monatsabrechnung " + MONATE_ANZ[m - 1], besOk ? "Gehalt + Zulagen, wie die Bezügemitteilung" : "Erst ⚙︎ → Einkommen → Gehalt mitrechnen = Ja", "light-dark(#1e8a4c,#46c07a)", !besOk) +
    `<div class="phd">Jahr ${y}</div>` +
    it("jahr", "📊", "Jahresübersicht " + y, "alle Monate, Urlaub, Zusatzurlaub, F-Tage · A4 quer", "light-dark(#7a3fc4,#a97be8)") +
    it("zu", "☾", "Zusatzurlaub-Nachweis " + y, "§ 12 EUrlV, Aufbau wie die Liste der Dienststelle · A4 quer", "light-dark(#7a3fc4,#a97be8)") +
    `<div class="phd">iPhone-Kalender</div>` +
    it("icsm", "📅", "Kalenderdatei " + MONATE_ANZ[m - 1] + " " + y, "Dienste mit Uhrzeit, Urlaub, Krank, DA, F, Termine", "light-dark(#c0392b,#ff7b6b)") +
    it("icsj", "📅", "Kalenderdatei Jahr " + y, "alle Einträge des Jahres auf einmal", "light-dark(#c0392b,#ff7b6b)") +
    `<p class="note" style="margin:2px 2px 0">iPhone: im Teilen-Menü „Mail“ an dich selbst, dann in der Mail den Anhang antippen und „Alle hinzufügen“. Nochmal übernehmen ersetzt die Einträge der gleichen Tage. Was drin ist, stellst du über das 📅-Symbol unten ein.</p>`;
}
const PDF_TEILE = [["kz", "Kennzahlen oben", "die großen Kacheln (Überstunden, Mehr-/Minderstunden, Nacht, Zulagen)"], ["zul", "Zulagen", "Block „Geld“ sowie die Spalten DuZ € und Tagegeld"],
  ["ue", "Überstunden und Überträge", "Überstunden gesamt, Übertrag aus dem Vormonat, Block „Überträge“"], ["url", "Urlaub und Abwesenheit", "Krank, DA, F-Tage, Zusatz- und Erholungsurlaub, Resturlaub"],
  ["nacht", "Nacht und Wechseldienst", "Nachtstunden, Dienstpaare, Wochenenddienste, Spalte Nacht"], ["term", "Termine", "Sport, Schießen, Schießtest, Einsatztraining"]];
function pdfInhaltTxt() { const O = pdfOpt(), n = PDF_TEILE.filter(p => O[p[0]]).map(p => p[1]); return "Zeittabelle" + (n.length ? ", " + n.join(", ") : " (nur Zeiten)"); }
function pdfOptHtml() {
  const O = pdfOpt(), an = PDF_TEILE.filter(p => O[p[0]]).length;
  const cb = (k, t, sub) => `<label class="chk"><input type="checkbox" data-po="${k}"${O[k] ? " checked" : ""}><span><b>${esc(t)}</b><small>${esc(sub)}</small></span></label>`;
  return cb("pers", "Name, Ort und Datum eintragen", O.pers ? "An: Name und persönliche Angaben stehen im PDF, unter der Unterschrift „Ort, Datum“ von heute." : "Aus: PDF ohne Namen. Name, Ort und Datum bleiben leere Felder – ausfüllbar in jedem PDF-Programm oder von Hand nach dem Ausdruck.") +
    `<details class="pinh"${pdfOptAuf ? " open" : ""}><summary>Inhalt Arbeitszeitnachweis <small>(${an} von ${PDF_TEILE.length})</small></summary>` +
    `<p class="note" style="margin:0 0 4px">Die Tagesaufstellung mit allen Zeiten ist immer dabei. Die Auswahl gilt auch für den PDF-Versand.</p>` +
    PDF_TEILE.map(p => cb(p[0], p[1], p[2])).join("") + `</details>`;
}
let pdfOptAuf = false;
$("pBody").addEventListener("toggle", e => { if (e.target.classList && e.target.classList.contains("pinh")) pdfOptAuf = e.target.open; }, true);
$("pBody").addEventListener("change", e => {
  const i = e.target.closest("[data-po]"); if (!i) return;
  const O = Object.assign({}, state.settings._pdfopt || {}); O[i.dataset.po] = i.checked;
  state.settings._pdfopt = O; state.settingsT = Date.now(); persist("settings");
  const sc = $("pBody").scrollTop; fillPdf(); $("pBody").scrollTop = sc;
});
$("pBody").addEventListener("click", e => {
  const b = e.target.closest("[data-pdf]"); if (!b) return;
  const y = pY, m = pM, mn = MONATE_ANZ[m - 1] + " " + y;
  try {
    let r, t;
    if (b.dataset.pdf === "mon") { r = makePdf(y, m); t = "Arbeitszeit " + mn; }
    else if (b.dataset.pdf === "zul") { r = makeZulPdf(y, m); t = "Zulagen " + mn; }
    else if (b.dataset.pdf === "abr") { if (b.classList.contains("off")) { toast("Zuerst unter ⚙︎ → Einkommen „Gehalt mitrechnen“ auf Ja stellen und Beträge eintragen."); return; } r = makeAbrPdf(y, m); t = "Monatsabrechnung " + mn; }
    else if (b.dataset.pdf === "jahr") { r = makeYearPdf(y); t = "Jahresübersicht " + y; }
    else if (b.dataset.pdf === "zu") { r = makeZuPdf(y); t = "Zusatzurlaub " + y; }
    else if (b.dataset.pdf === "icsm" || b.dataset.pdf === "icsj") { r = makeIcs(y, b.dataset.pdf === "icsm" ? m : 0); if (!r.n) { toast("Keine Einträge in diesem Zeitraum."); return; } calZeigen(r); return; }
    deliver(r.blob, r.name, t);
  } catch (er) { console.error(er); toast("PDF konnte nicht erstellt werden."); }
});
$("pPrev").onclick = () => { if (--pM < 1) { pM = 12; pY--; } fillPdf(); };
$("pNext").onclick = () => { if (++pM > 12) { pM = 1; pY++; } fillPdf(); };
$("pdfBtn").onclick = () => { pY = cur.y; pM = cur.m; fillPdf(); openSheet("pdfS"); $("pBody").scrollTop = 0; };

// ---------- PDF (Aufbau wie das ausfüllbare Monatsformular)
// Monats-PDF: eine A4-Seite hoch – oben die Summen übersichtlich gegliedert, darunter alle Tage
function makePdf(y, m) {
  const {S, out, sty, carry} = calcMonth(y, m);
  const md = monthData(y, m), yr = calcYear(y, 0, m);
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: "landscape", unit: "pt", format: "a4"});
  const W = 841.89, H = 595.28, M = 24, IW = W - 2 * M;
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
  const O = pdfOpt(), leer = pdfOhneName();
  doc.setProperties({title: "Arbeitszeit " + MONATE_ANZ[m - 1] + " " + y + (name ? " – " + name : ""), author: name || ""});

  // Kopf
  box(0, 0, W, 56, NAVY);
  t("ARBEITSZEITNACHWEIS", M, 18, {s: 8, b: true, c: [175, 195, 230]});
  t(MONATE_ANZ[m - 1] + " " + y, M, 43, {s: 21, b: true, c: WHITE});
  if (persLine()) t(persLine(), M + 200, 43, {s: 8, c: [205, 218, 240], w: 330});
  if (name) t(name, W - M, 24, {s: 13, b: true, c: WHITE, a: "right", w: 260});
  else if (leer) { t("Name", W - M - 192, 23, {s: 7, b: true, c: [205, 218, 240], a: "right"}); pdfFeld(doc, "Name", W - M - 186, 11, 186, 17, {bg: WHITE, s: 10}); }
  t("Regelzeit " + A(setting("set_regel")) + " Std./Tag  ·  " + setting("set_bl") + "  ·  " + S.tage + " Tage, " + Object.keys(md.days).filter(k => hasData({days: {x: md.days[k]}})).length + " mit Eintrag", W - M, name || leer ? 42 : 34, {s: 8, c: [205, 218, 240], a: "right", w: 300});

  // Große Kennzahlen
  let y0 = 66;
  const tiles = !O.kz ? [] : [O.ue && ["Überstunden gesamt", sg(S.ueber) + " Std.", S.ueber > S.set.warn ? ORANGE : NAVY, WHITE],
    ["Mehr-/Minderstunden Monat", sg(S.saldo) + " Std.", PALE, S.saldo < -0.004 ? RED : S.saldo > 0.004 ? GREEN : INK],
    O.nacht && ["Nachtstunden 20–6 Uhr", nn(S.nacht) + " Std.", PALE, INK],
    O.zul && ["Zulagen netto + Tagegeld", de(S.st.netto - S.tg) + " + " + de(S.tg) + " €", PALE, INK]].filter(Boolean);
  const tw = (IW - 3 * 8) / 4;
  tiles.forEach(([l, v, bg, fg], i) => {
    const x = M + i * (tw + 8); box(x, y0, tw, 40, bg, 6);
    const dark = bg !== PALE;
    t(l, x + 10, y0 + 13, {s: 7.5, b: true, c: dark ? [215, 225, 245] : GREY, w: tw - 20});
    t(v, x + 10, y0 + 32, {s: 15, b: true, c: dark ? WHITE : fg, w: tw - 20});
  });

  // Gegliederte Blöcke (je Block: Titel + Zeilen „Bezeichnung … Wert“)
  let RH = 9.8;
  const block = (x, y, w, title, rows) => {
    t(title, x, y, {s: 8.5, b: true, c: MID});
    doc.setDrawColor(...MID); doc.setLineWidth(0.7); doc.line(x, y + 3, x + w, y + 3);
    rows.forEach(([l, v, bold], i) => {
      const yy = y + 12.5 + i * RH;
      if (bold) { box(x, yy - 7.4, w, RH, PALE); }
      t(l, x + 2, yy, {s: 7.2, b: !!bold, w: w - 76});
      t(A(v), x + w - 2, yy, {s: 7.5, b: true, a: "right", w: 74});
    });
    return y + 12.5 + rows.length * RH;
  };
  const SB = 238, TW = IW - SB - 14, sx = M + TW + 14, bw = SB, bx = () => sx;
  const yTop = tiles.length ? 118 : 72; let ys0 = yTop;
  const BL = []; const block0 = block; const blockL = (x, y, w, title, rows) => { BL.push([title, rows]); return y; };
  const tgTxt = S.tgTage ? S.tgTage + " × " + de(S.set.tgSatz) + " €" : "keine Tage";
  blockL(0, 0, 0, "Arbeitszeit (Std.)", [["Soll", nn(S.soll)], ["Ist", nn(S.ist)], ["Mehr-/Minderstunden", sg(S.saldo)]].concat(O.ue ? [
    ["Übertrag aus " + vm, sg(carry.ue)], ["Überstunden gesamt", sg(S.ueber), 1]] : []).concat([["Pausen angerechnet", nn(S.pauseAnr)]]).concat(S.sportStd ? [["davon Sporttreff", nn(S.sportStd)]] : []).concat(S.hundUebStd ? [["davon Hundeübung", nn(S.hundUebStd)]] : []).concat(S.hundStd ? [["davon Hund (Pflege + Termine)", nn(S.hundStd)]] : []));
  if (O.zul) blockL(0, 0, 0, "Geld (€)", [["DuZ (" + nn(S.duzStd) + " Std.)", nn(S.duz)], ["Zulage wechselnde Zeiten", nn(S.dwz)],
    ].concat(S.hundAE ? [["Aufwandsentsch. Diensthund", nn(S.hundAE)]] : []).concat([["Brutto ohne Tagegeld", eu(S.gesamt - S.tg), 1],
    ["davon steuerfrei / steuerpflichtig", nn(S.st.frei - S.tg) + " / " + nn(S.st.pfl)], ["Lohnsteuer + KiSt + Soli" + (S.st.Q.genau ? "" : " (" + nf(S.st.Q.lst) + " %)"), "- " + nn(S.st.abz)],
    ["Netto ohne Tagegeld", eu(S.st.netto - S.tg), 1], ["+ Tagegeld gesondert (" + tgTxt + ")", nn(S.tg)], ["= Gesamtbetrag Zulagen", eu(S.st.netto), 1]]));
  if (O.nacht) blockL(0, 0, 0, "Nacht und Wechseldienst", [["Nachtstunden 20–6", nn(S.nacht)], ["davon 0–6 Uhr", nn(S.n06)],
    ["Dienstpaare (7–17 Std.)", S.paare + " von " + S.set.paare], ["Dienste Sa/So/Feiertag", String(S.we)],
    ["Wechseldienst erfüllt", S.ok ? "ja" : "nein", 1], ["Zusatzurlaub (½ Tag)", S.zuHalb ? "½ Tag" : "kein"]]);

  const tm = S.termin;
  const K = yr.konto[m - 1];
  if (O.url) blockL(0, 0, 0, "Urlaub und Abwesenheit (Tage)", [["Krank · DA / F", S.krank + " · " + S.da + " / " + S.f], [(setting("set_fwe") === "Sa und So" ? "Wochenende" : "Wochenende/Feiertag") + " : F-Tage (" + fText(fBilanz(y, m)).replace(" ✔", "") + ")", fMonat(y, m).we + " : " + S.f, Math.abs(fBilanz(y, m)) > 1e-9],
    ["Zusatzurlaub " + nf(K.zuStart + K.plus) + " - " + nf(K.ausZu) + " genommen" + (K.manZu ? " (eingetr.)" : ""), nf(K.zuEnde)],
    ["Erholungsurlaub " + nf(K.erStart) + " - " + nf(K.ausEr) + " genommen" + (K.manEr ? " (eingetr.)" : ""), nf(K.erEnde)],
    ["= Resturlaub Monatsende", nf(K.ende), 1]]);
  if (O.ue) blockL(0, 0, 0, "Überträge (" + vm + " > " + fm + ")", [["Überstunden", sg(carry.ue) + "  >  " + sg(S.ueber)],
    ["Nachtstd. (Zulage)", nn(carry.nvor) + "  >  " + nn(S.nUeb)], ["Zusatzurlaub (Std.)", nn(carry.zuvor) + "  >  " + nn(S.zuUeb)]]);
  if (O.term) blockL(0, 0, 0, "Termine", [["Sport", tm["Sport"] + " (Jahr " + yr.tm[0].done + "/" + nf(yr.tm[0].soll) + ")"],
    ["Schießen", tm["Schießen"] + " (Jahr " + yr.tm[1].done + "/" + nf(yr.tm[1].soll) + ")"], ["Schießtest", tm["Schießtest"] + " (Jahr " + yr.tm[2].done + "/" + nf(yr.tm[2].soll) + ")"],
    ["Einsatztraining", tm["Einsatztraining"] + " (Jahr " + yr.tm[3].done + "/" + nf(yr.tm[3].soll) + ")"]]);
  { // Zeilenhöhe so wählen, dass alle gewählten Blöcke über die Unterschrift passen
    const nR = BL.reduce((a, b) => a + b[1].length, 0), frei = H - 30 - 34 - yTop - BL.length * 12.5 - (BL.length - 1) * 7;
    RH = Math.max(7.6, Math.min(9.8, frei / Math.max(1, nR)));
    BL.forEach(([ti, rows], i) => { ys0 = block0(sx, ys0 + (i ? 7 : 0), bw, ti, rows); });
  }
  y0 = yTop;

  // Tagesaufstellung
  t("Tagesaufstellung", M, y0, {s: 9, b: true, c: MID});
  t("Sa blau · So grün · Feiertag orange", M + TW, y0, {s: 7, c: GREY, a: "right"});
  y0 += 6;
  const cols = [["Datum", 50, "l"], ["Art", 58, "l"], ["Dienst 1", 56, "c"], ["Dienst 2", 56, "c"], ["Pause", 28, "r"], ["Netto", 32, "r"], ["Soll", 28, "r"],
    ["Saldo", 34, "r"], ["Nacht", 30, "r"], ["DuZ €", 34, "r"], ["Tagegeld", 38, "r"], ["Termin / Feiertag / Bemerkung", 0, "l"]];
  const KEEP = cols.map((c, i) => !((i === 9 || i === 10) && !O.zul) && !(i === 8 && !O.nacht));
  const flt = a => a.filter((_, i) => KEEP[i]);
  const colsA = cols; cols.splice(0, cols.length, ...flt(colsA.slice()));
  cols[cols.length - 1][1] = TW - cols.reduce((a, c) => a + c[1], 0);
  const SAL = cols.findIndex(c => c[0] === "Saldo");
  const rh = Math.min(13.2, (H - 58 - y0 - 15 - 15) / S.tage);
  box(M, y0, TW, 15, NAVY);
  let x = M; cols.forEach(([l, w, al]) => { t(l, al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, y0 + 10.5, {s: 7, b: true, c: WHITE, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5}); x += w; });
  y0 += 15;
  const WT2 = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  for (let d = 1; d <= S.tage; d++) {
    const p = "r" + d + "_", e = mitVl(md.days[d] || {}), st = sty[d], yy = y0 + (d - 1) * rh;
    if (ROW[st]) box(M, yy, TW, rh, ROW[st]); else if (d % 2 === 0) box(M, yy, TW, rh, [250, 251, 253]);
    const hasT = (e.b1 && e.e1) || (e.b2 && e.e2), dt = new Date(y, m - 1, d);
    const art = e.art ? artName(e.art) : hasT ? "Dienst" : "";
    const noteTxt = [vlStd(e) ? "Verlängerung " + vlTxt(e) + " Std." : "", e.termin === "Einsatztraining" ? "ETR" : e.termin, out[p + "feiertag"], dayMan(e) ? "Netto/Ist von Hand" : "", e.plus && num(e.plus) ? "Korrektur " + (num(e.plus) > 0 ? "+" : "") + String(e.plus).replace(".", ",") + " Std." : "", e.bem].filter(Boolean).join(" · ");
    const sal = out[p + "saldo"] || "";
    const vals = [WT2[dt.getDay()] + " " + pad2(d) + "." + pad2(m) + ".", art, e.b1 && e.e1 ? e.b1 + "–" + e.e1 : "", e.b2 && e.e2 ? e.b2 + "–" + e.e2 : "",
      e.pause && e.pause !== "0" ? e.pause : "", out[p + "netto"] || "", out[p + "soll"] || "", sal, out[p + "nacht"] || "", out[p + "duz"] || "", out[p + "tg"] || "", noteTxt].filter((_, i) => KEEP[i]);
    x = M;
    cols.forEach(([l, w, al], i) => {
      const v = vals[i];
      const c = i === SAL && sal ? (sal[0] === "-" ? RED : GREEN) : i === 0 && st !== "wt" ? INK : INK;
      t(v, al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, yy + rh - 3.2, {s: Math.min(7.5, rh * 0.62), b: i === 0 && st !== "wt" || i === 2 || i === 3, c, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5});
      x += w;
    });
    doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, yy + rh, M + TW, yy + rh);
  }
  // Summenzeile
  const ys = y0 + S.tage * rh;
  box(M, ys, TW, 15, PALE);
  let nsum = 0; for (let d = 1; d <= S.tage; d++) { const v = out["r" + d + "_netto"]; if (v) nsum += num(v); }
  const sumV = ["Summe", "", "", "", "", nn(nsum), nn(S.soll), sg(S.saldo), nn(S.nacht), nn(S.duz), nn(S.tg), ""].filter((_, i) => KEEP[i]);
  x = M; cols.forEach(([l, w, al], i) => { t(sumV[i], al === "r" ? x + w - 3 : x + 3, ys + 10.5, {s: 7.5, b: true, a: al === "r" ? "right" : "left", w: w - 5}); x += w; });
  doc.setDrawColor(...NAVY); doc.setLineWidth(0.8); doc.line(M, ys, M + TW, ys);
  t("Netto = Dienstzeit minus Pause. Ist enthält zusätzlich Urlaub/Krank (Soll gutgeschrieben), DA/F (Regelzeit abgezogen) und +/- Korrekturen." + (O.zul ? " DuZ erst ab mehr als " + A(setting("set_duzmin")) + " Std. im Monat." : ""),
    M, ys + 25, {s: 6.3, c: GREY, w: TW});

  // Unterschrift + Fußzeile
  const yf = H - 30, hw = (SB - 12) / 2;
  doc.setDrawColor(...GREY); doc.setLineWidth(0.5);
  doc.line(sx, yf - 10, sx + hw, yf - 10); doc.line(sx + hw + 12, yf - 10, sx + SB, yf - 10);
  if (leer) pdfFeld(doc, "Ort, Datum", sx, yf - 23, hw, 12, {bg: PALE, s: 8}); else t(pdfOrtDatum(), sx + 1, yf - 13, {s: 7.5, w: hw - 2});
  pdfFeld(doc, "Gesehen Ort, Datum", sx + hw + 12, yf - 23, hw, 12, {bg: PALE, s: 8});
  t("Ort, Datum, Unterschrift", sx, yf - 2, {s: 6.5, c: GREY}); t("Gesehen / Vorgesetzte(r)", sx + hw + 12, yf - 2, {s: 6.5, c: GREY});
  const n = new Date();
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION + " · Angaben ohne Gewähr", W / 2, H - 8, {s: 6, c: GREY, a: "center"});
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
  if (setting("name")) txt("Name: " + setting("name"), W - M - 8, H - 26, 10, true, [255, 255, 255], "right", 300); else if (pdfOhneName()) { txt("Name:", W - M - 182, H - 26, 9, true, [255, 255, 255], "right"); pdfFeld(doc, "Name", W - M - 178, 16, 170, 14, {bg: [255, 255, 255], s: 9}); }
  if (persLine()) txt(persLine(), W - M - 8, H - 37, 7.5, false, [215, 225, 245], "right", 420);
  const tiles = [["ÜBERSTUNDEN GESAMT", fmtS(Y.ueber)], ["davon dieses Jahr", fmtS(Y.saldo)], ["Nachtstunden", f1(Y.nacht)], ["DuZ gesamt (€)", f1(Y.duz)],
    ["Resturlaub (Tage)", A(nf(Y.rest))], ["Termine offen", String(Y.tmOffen)], ["Tagegeld gesamt (€)", f1(Y.tg)], ["Zulage wechs. Zeiten (€)", f1(Y.dwz)],
    ["Wechseldienst erfüllt", Y.erfuellt + " von 12"], ["ZULAGEN brutto / netto", f1(Y.gesamt) + " / " + f1(Y.st.netto)]];
  const bw = 78, step = (W - 2 * M - 78) / 9, ty = H - 80;
  tiles.forEach(([l, v], i) => { const x = M + i * step; const w = i === 0 && Y.ueber > num(setting("set_warn"));
    rect(x, ty, bw, 28, w ? [255, 191, 77] : LIGHT); txt(l, x + 3, ty + 20, 6, true, DARK, "left", bw - 6); txt(v, x + bw / 2, ty + 5, 10, true, [0, 0, 0], "center", bw - 6); });
  const cols = [["Monat", 54], ["Soll|Std.", 0], ["Ist|Std.", 0], ["Mehr-/|Minder", 0], ["Überst.|gesamt", 0], ["Nacht|20–6", 0], ["Nacht|0–6", 0], ["DuZ|€", 0],
    ["Urlaub|Tage", 0], ["Krank|Tage", 0], ["DA|Tage", 0], ["F|Tage", 0], ["Sport", 0], ["Schie-|ßen", 0], ["Schieß-|test", 0], ["ETR", 0], ["Tage-|geld €", 0],
    ["Dienst-|paare", 0], ["Voraus.|erfüllt", 0], ["Übertrag|Nachtst.", 0], ["Zulage|wZ €", 0], ["ZU Abs.1|½ Tage", 0], ["ZU Ü|Abs. 1", 0], ["Pausen|angerechn.", 0], ["Zulagen|brutto €", 0], ["Zulagen|netto €", 0]];
  const cw = (W - 2 * M - 54) / (cols.length - 1); cols.forEach(c => { if (!c[1]) c[1] = cw; });
  const row = S => [f1(S.soll), f1(S.ist), fmtS(S.saldo), fmtS(S.ueber), f1(S.nacht), f1(S.n06), f1(S.duz), S.urlaub, S.krank, S.da, S.f,
    S.termin["Sport"], S.termin["Schießen"], S.termin["Schießtest"], S.termin["Einsatztraining"], f1(S.tg), S.paare, S.ok ? "ja" : "nein", f1(S.nUeb), f1(S.dwz), S.zuHalb, f1(S.zuUeb), f1(S.pauseAnr), f1(S.gesamt), f1(S.st.netto)];
  const sumS = k => Y.ms.reduce((a, x) => a + x.S[k], 0), sumT = k => Y.ms.reduce((a, x) => a + x.S.termin[k], 0);
  const tot = [f1(Y.soll), f1(Y.ist), fmtS(Y.saldo), fmtS(Y.ueber), f1(Y.nacht), f1(Y.n06), f1(Y.duz), Y.urlaub, Y.krank, Y.da, Y.f, sumT("Sport"), sumT("Schießen"), sumT("Schießtest"), sumT("Einsatztraining"),
    f1(Y.tg), sumS("paare"), Y.erfuellt + "/12", f1(Y.ms[11].S.nUeb), f1(Y.dwz), Y.zu.halb, f1(Y.zu.af), f1(Y.pause), f1(Y.gesamt), f1(Y.st.netto)];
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
  txt("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION, W - M, 18, 6, false, GREY, "right");
  // 1.94: Seite 2 – Jahreskalender mit Farben, Legende und Summen
  { doc.addPage("a4", "landscape"); const J = jkDaten(y), WK = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], KC = {}; JK_KAT.forEach(([k, , , c]) => KC[k] = c);
    rect(M, H - 42, W - 2 * M, 28, DARK); txt("Jahreskalender " + y, M + 8, H - 33, 14, true, [255, 255, 255]);
    if (setting("name")) txt("Name: " + setting("name"), W - M - 8, H - 26, 10, true, [255, 255, 255], "right", 300); else if (pdfOhneName()) { txt("Name:", W - M - 182, H - 26, 9, true, [255, 255, 255], "right"); pdfFeld(doc, "Name", W - M - 178, 16, 170, 14, {bg: [255, 255, 255], s: 9}); }
    const calW = 560, mw = (calW - 3 * 10) / 4, cs = mw / 7, mh = 16 + 7 * cs, top = H - 56;
    J.M.forEach(({m, T}, i) => { const cx = M + (i % 4) * (mw + 10), cy = top - Math.floor(i / 4) * (mh + 8);
      txt(MONATE_ANZ[m - 1], cx, cy - 9, 8.5, true, DARK);
      WK.forEach((w, j) => txt(w, cx + j * cs + cs / 2, cy - 18, 5.5, true, GREY, "center"));
      const lead = (T[0].wd + 6) % 7;
      T.forEach((x, n) => { const p = lead + n, c = p % 7, r = Math.floor(p / 7), bx = cx + c * cs, by = cy - 22 - (r + 1) * cs;
        if (x.k) rect(bx + 0.6, by + 0.6, cs - 1.2, cs - 1.2, KC[x.k]);
        const col = x.k ? (["u", "da", "fr"].includes(x.k) ? [20, 20, 20] : [255, 255, 255]) : x.ft ? [232, 131, 58] : (x.wd === 0 || x.wd === 6) ? [150, 150, 150] : [0, 0, 0];
        txt(String(x.t), bx + cs / 2, by + cs / 2 - 2.3, 6.5, !!(x.k || x.ft), col, "center"); }); });
    // Legende rechts
    const lx = M + calW + 20, lw = W - M - lx; let ly = top - 10;
    txt("Was die Farben bedeuten", lx, ly, 9, true, DARK); txt("Tage", lx + lw - 50, ly, 7, true, GREY, "right"); txt("Stunden", lx + lw, ly, 7, true, GREY, "right"); ly -= 14;
    JK_KAT.forEach(([k, l, info, c]) => { rect(lx, ly - 2, 10, 10, c); txt(l, lx + 15, ly, 7.5, true, [0, 0, 0], "left", lw - 80);
      txt(String(J.cnt[k]), lx + lw - 50, ly, 8, true, [0, 0, 0], "right");
      const sv = J.std[k] ? f1(J.std[k]) : k === "da" && J.cnt.da ? "-" + f1(J.daStd) : ""; if (sv) txt(sv, lx + lw, ly, 8, false, [0, 0, 0], "right");
      txt(info.replace(/„|“/g, '"'), lx + 15, ly - 8, 5.8, false, GREY, "left", lw - 15); ly -= 22; });
    ly -= 4; doc.setDrawColor(191, 191, 191); doc.line(lx, Yp(ly + 8), lx + lw, Yp(ly + 8));
    [["Diensttage gesamt", String(J.dienst)], ["Stunden Ist " + y, f1(J.ist)], ["Stunden Soll " + y, f1(J.soll)], ["Mehr-/Minderstunden " + y, fmtS(J.saldo)]].forEach(([l, v], i) => {
      txt(l, lx, ly, 8, i === 3, [0, 0, 0]); txt(A(v), lx + lw, ly, 8, true, [0, 0, 0], "right"); ly -= 12; });
    txt("Orange Zahl = Feiertag, graue Zahl = Wochenende. Stunden bei Dienst-Arten = Ist-Stunden dieser Tage; DA = Abzug vom Überstundenkonto.", M, 18, 6, false, GREY);
    const n2 = new Date(); txt("Erstellt am " + pad2(n2.getDate()) + "." + pad2(n2.getMonth() + 1) + "." + n2.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION, W - M, 18, 6, false, GREY, "right"); }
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
    const e = mitVl(md.days[t] || {}), dt = new Date(y, m - 1, t);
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
  const td = (v, o = "") => `<td style="padding:4px 5px;text-align:right;border-bottom:1px solid var(--line);${o}">${v}</td>`;
  const tl = (v, o = "") => `<td style="padding:4px 5px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap;${o}">${v}</td>`;
  const th = (v, o = "") => `<th style="padding:4px 5px;font-weight:700;background:#1f3864;color:#fff;text-align:center;${o}">${v}</th>`;
  const B = "font-weight:700;", Y = "background:var(--yel);";
  let h = `<p class="note" style="margin-top:0">Aufbau wie die Liste der Dienststelle. Paare erfüllt („ja“): Nachtstunden zählen für Abs. 1 (je ${nf(H.need1)} Std. ½ Tag). „nein“: sie gehen in Abs. 2 (je ${nf(H.n2)} Std. 1 Tag). ✎ = Stand von Hand (Überträge-Karte des Monats). Seitlich wischen.</p>
  <div class="hs"><table style="border-collapse:collapse;font-size:12px;min-width:720px;width:100%">
  <tr>${th(y, "text-align:left")}${th("4 Schicht-<br>paare")}${th("Nacht-<br>dienststd.")}${th("§ 12 Abs. 1:<br>Ü Vormonat", "background:#2e5597")}${th("NStd.<br>gesamt", "background:#2e5597")}${th("ZUrl", "background:#2e5597")}${th("Übertrag<br>Abs. 1", "background:#2e5597")}${th("§ 12 Abs. 2:<br>Ü Vormonat")}${th("NStd.<br>gesamt")}${th("ZUrl")}${th("Übertrag<br>Abs. 2")}${th("ZUrl<br>gesamt")}</tr>
  <tr>${tl("Übertrag Vorjahr", B)}${td("")}${td("")}${td(d2(H.vj1), Y)}${td("")}${td("")}${td("max. " + nf(num(setting("set_zumax")) || 70))}${td(d2(H.vj2), Y)}${td("")}${td("")}${td("max. " + nf(num(setting("set_zumax2")) || 100))}${td("")}</tr>`;
  h += H.ms.map(r => (r.hand ? `<tr style="background:var(--yel)">${tl("Stand von Hand", B)}${td("")}${td("")}${td("")}${td("")}${td(d1(r.st.H / 2), B)}${td("")}${td("")}${td("")}${td(d1(r.st.T2), B)}${td("")}${td(d1(r.st.H / 2 + r.st.T2), B)}</tr>` : "") + `<tr>${tl(MONATE_ANZ[r.m - 1] + (r.hand ? " ✎" : ""), B)}${td(r.w ? "ja" : "nein", "text-align:center")}${td(d2(r.nacht))}${td(d2(r.vor))}${td(d2(r.verf))}${td(d1(r.halb / 2), r.halb ? B : "")}${td(d2(r.ueb))}` +
    `${td(d2(r.p2vor))}${td(d2(r.p2ges))}${td(d1(r.neu2), r.neu2 ? B : "")}${td(d2(r.p2))}${td(d1(r.zurl), B)}</tr>`).join("");
  const lc = (l, n, o = "") => `<td colspan="${n}" style="padding:4px 5px;text-align:left;border-bottom:1px solid var(--line);font-weight:700;${o}">${l}</td>`;
  const row = (l, v, o = "") => `<tr>${lc(l, 11, o)}${td(v, B + o)}</tr>`;
  h += `<tr>${lc("Übertrag Nachtstunden auf Folgejahr", 6)}${td(d2(H.ue1), B)}<td colspan="3" style="border-bottom:1px solid var(--line)"></td>${td(d2(H.ue2), B)}${td("")}</tr></table></div>`;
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
  const AB = abrechnung(Z.S, calcMonth(zY, zM).det);
  const tiles = [["DuZ (€)", de(Z.duz.betrag)], ["Zulage wechs. Zeiten (€)", de(D.summe)], ["Zulagen brutto ohne Tagegeld (€)", de(AB.bruttoO)], ["Steuer + KiSt (€)", de(AB.abz)], ["Zulagen netto ohne Tagegeld (€)", de(AB.nettoO), 1], ["+ Tagegeld, gesondert (€)", de(AB.tg)], ["= Gesamtbetrag Zulagen (€)", de(AB.netto), 1]];
  const zr = (l, v, b) => `<div class="zrow"><span>${b ? "<b>" + esc(l) + "</b>" : esc(l)}</span><b>${esc(v)}</b></div>`;
  let h = `<div class="sums">${tiles.map(([l, v, hl]) => `<div class="${hl ? "hl" : ""}"><span class="lbl">${l}</span><b>${esc(v)}</b></div>`).join("")}</div>`;
  h += `<div class="sec" style="margin-top:12px"><h3>Abrechnung ${MONATE_ANZ[zM - 1]} – brutto und netto</h3>${abrechnungHtml(AB)}</div>`;
  h += `<div class="sec"><h3>Zulage für Dienst zu wechselnden Zeiten</h3>` +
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
  h += `<details class="sec vgl"><summary><h3 style="margin:0">DuZ – Dienst zu ungünstigen Zeiten · ${de(Z.duz.betrag)} €</h3><b class="chev">›</b></summary><div style="margin-top:8px">` +
    zr(de(Z.duz.sf) + " Std. Sonn-/Feiertag × " + de(set.sf) + " €", de(Z.duz.sf * set.sf) + " €") +
    zr(de(Z.duz.sa) + " Std. Samstag × " + de(set.sa) + " €", de(Z.duz.sa * set.sa) + " €") +
    zr(de(Z.duz.nd) + " Std. Nacht × " + de(set.nacht) + " €", de(Z.duz.nd * set.nacht) + " €") +
    zr("= DuZ (" + de(Z.duz.std) + " Std.)", de(Z.duz.betrag) + " €", 1) +
    (Z.duz.aus && Z.duz.roh > 0 ? `<p class="note">Nicht mehr als ${nf(set.duzMin)} DuZ-Stunden im Monat, darum 0 €.</p>` : "") + `</div></details>`;
  h += `<div class="sec"><h3>Tagegeld (wird gesondert gezahlt)</h3>` + zr(Z.tg.tage + " Tage × " + de(Z.tg.satz) + " €", de(Z.tg.betrag) + " €", 1) + `</div>`;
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
  h += `<div class="sec"><h3>Zusatzurlaub ${zY} im Einzelnen</h3><p class="note" style="margin:0 0 8px">Die ganze Tabelle („Wodurch die Zusatzurlaubstage entstehen“) steht im Knopf „Jahr“.</p><button class="btn" data-zujahr="${zY}" style="width:100%">Tabelle im Jahr ansehen ›</button><button class="btn pri" data-zupdf="${zY}" style="width:100%;margin-top:8px">Zusatzurlaub-Nachweis ${zY} als PDF</button></div>`;
  h += `<div class="sec"><h3>Tage im Einzelnen</h3>` + (Z.tage.length ? Z.tage.map(x => {
    const p = [];
    if (x.nacht) p.push("Nacht " + de(x.nacht) + " Std." + (x.n06 ? " (0–6: " + de(x.n06) + ")" : ""));
    if (x.sf) p.push("So/Ft " + de(x.sf) + " × " + de(set.sf) + " €"); if (x.sa) p.push("Sa " + de(x.sa) + " × " + de(set.sa) + " €"); if (x.nd) p.push("Nacht-DuZ " + de(x.nd) + " × " + de(set.nacht) + " €");
    if (x.duz) p.push("<b>DuZ " + de(x.duz) + " €</b>"); if (x.tg) p.push("<b>Tagegeld " + de(x.tg) + " €</b>"); if (x.we) p.push("Wochenenddienst");
    return `<div class="zrow" style="display:block"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(x.datum)} ${esc(x.art)}</b><span>${esc(x.zeit)}</span></div><div class="note" style="margin:2px 0 0">${p.join(" · ")}</div></div>`;
  }).join("") : `<p class="note">In diesem Monat noch keine Tage mit Zulagen.</p>`) + `</div>`;
  h += `<div class="sec"><h3>Sätze und Grundbeträge</h3>` + Z.saetze.map(([l, v]) => zr(l, v)).join("") + `<p class="note">Ändern unter ⚙︎ Einstellungen.</p></div>
    <button class="btn pri" id="zPdf" style="width:100%">Zulagen als PDF</button>
    <button class="btn" id="zAbr" style="width:100%;margin-top:8px">Monatsabrechnung Gehalt + Zulagen (eigenes PDF)</button>`;
  $("zBody").innerHTML = h; klappen($("zBody"), "z");
  $("zAbr").onclick = () => { if (!gesamtAbr(abrGehalt(zY, zM))) { toast("Zuerst unter ⚙︎ „Besoldung“ auf Ja stellen und Beträge eintragen (Rechenart Genau)."); return; }
    try { const {blob, name} = makeAbrPdf(zY, zM); deliver(blob, name, "Monatsabrechnung " + MONATE_ANZ[zM - 1] + " " + zY); } catch (e) { console.error(e); toast("PDF konnte nicht erstellt werden."); } };
  $("zPdf").onclick = () => { try { const {blob, name} = makeZulPdf(zY, zM); deliver(blob, name, "Zulagen " + MONATE_ANZ[zM - 1] + " " + zY); } catch (e) { console.error(e); toast("PDF konnte nicht erstellt werden."); } };
}
$("zulBtn").onclick = () => { zY = cur.y; zM = cur.m; fillZul(); openSheet("zulS"); $("zBody").scrollTop = 0; };
$("zPrev").onclick = () => { if (--zM < 1) { zM = 12; zY--; } fillZul(); };
$("zNext").onclick = () => { if (++zM > 12) { zM = 1; zY++; } fillZul(); };
// Eigenes PDF „Monatsabrechnung“: Gehalt + Zulagen des Monats, gegliedert wie die Bezügemitteilung (A4 hoch)
function makeAbrPdf(y, m) {
  const AB = abrGehalt(y, m), G = gesamtAbr(AB); if (!G) throw new Error("Besoldung aus");
  const {jsPDF} = window.jspdf, doc = new jsPDF({orientation: "portrait", unit: "pt", format: "a4"});
  const W = 595.28, H = 841.89, M = 34, IW = W - 2 * M, NAVY = [31, 56, 100], INK = [21, 34, 56], GREY = [100, 110, 125], PALE = [238, 242, 248], WHITE = [255, 255, 255], LINE = [210, 216, 226];
  const box = (x, yy, w, h, col) => { doc.setFillColor(...col); doc.rect(x, yy, w, h, "F"); };
  const A = v => String(v == null ? "" : v).replace(/−/g, "-").replace(/⚙︎/g, "Einstellungen");
  const t = (v, x, yy, o = {}) => { v = A(v); if (!v) return; doc.setFont("helvetica", o.b ? "bold" : "normal"); let fs = o.s || 9; doc.setFontSize(fs);
    if (o.w) while (fs > 5 && doc.getTextWidth(v) > o.w) { fs -= 0.25; doc.setFontSize(fs); } doc.setTextColor(...(o.c || INK)); doc.text(v, x, yy, {align: o.a || "left"}); };
  const name = setting("name"), n = new Date();
  doc.setProperties({title: "Monatsabrechnung " + MONATE_ANZ[m - 1] + " " + y + (name ? " – " + name : "")});
  box(0, 0, W, 62, NAVY);
  t("MONATSABRECHNUNG GEHALT + ZULAGEN", M, 20, {s: 8, b: true, c: [175, 195, 230]});
  t(MONATE_ANZ[m - 1] + " " + y, M, 47, {s: 21, b: true, c: WHITE});
  if (name) t(name, W - M, 26, {s: 12, b: true, c: WHITE, a: "right", w: 250});
  else if (pdfOhneName()) { t("Name", W - M - 192, 25, {s: 7, b: true, c: [205, 218, 240], a: "right"}); pdfFeld(doc, "Name", W - M - 186, 13, 186, 17, {bg: WHITE, s: 10}); }
  if (persLine()) t(persLine(), W - M, 44, {s: 7.5, c: [205, 218, 240], a: "right", w: 300});
  let q = 76; const tw = (IW - 24) / 4;
  [["Gesamtbrutto", G.brutto], ["Gesetzl. Abzüge", -G.abz], ["Gesetzliches Netto", G.netto], ["Auszahlung", G.aus]].forEach(([l, v], i) => {
    const x = M + i * (tw + 8), hl = i === 3; box(x, q, tw, 38, hl ? NAVY : PALE);
    t(l, x + 8, q + 13, {s: 7.5, b: true, c: hl ? [215, 225, 245] : GREY}); t(de(v) + " €", x + 8, q + 30, {s: 13, b: true, c: hl ? WHITE : INK, w: tw - 16}); });
  q += 54;
  const cx = [M + 4, M + 330, M + IW - 4];
  box(M, q, IW, 16, NAVY); t("Lohnart", cx[0], q + 11, {s: 8, b: true, c: WHITE}); t("Steuer", cx[1], q + 11, {s: 8, b: true, c: WHITE, a: "center"}); t("Monatsbetrag €", cx[2], q + 11, {s: 8, b: true, c: WHITE, a: "right"}); q += 16;
  const nRows = G.B.zeilen.length + Math.max(1, AB.zeilen.length) + 9, RH = Math.min(15, (H - 150 - q - 6 * 21) / nRows);
  const sec = l => { q += 5; t(l, M + 4, q + 9, {s: 9, b: true, c: NAVY}); doc.setDrawColor(...NAVY); doc.setLineWidth(0.8); doc.line(M, q + 12, M + IW, q + 12); q += 16; };
  const row = (l, k, v, o = {}) => { if (o.fill) box(M, q, IW, RH, o.fill);
    t(l, cx[0], q + RH - 4, {s: 8.2, b: o.b, c: o.c || INK, w: 300}); if (k) t(k === "frei" ? "steuerfrei" : "steuerpflichtig", cx[1], q + RH - 4, {s: 7.8, c: k === "frei" ? [30, 122, 60] : [179, 38, 30], a: "center"});
    t(de(v), cx[2], q + RH - 4, {s: 8.2, b: true, c: o.c || INK, a: "right"}); doc.setDrawColor(...LINE); doc.setLineWidth(0.4); doc.line(M, q + RH, M + IW, q + RH); q += RH; };
  sec("Bezügebestandteile"); G.B.zeilen.forEach(r => row(r.l, r.kz, r.betrag));
  sec(AB.versatz ? "Zulagen (DuZ aus " + AB.versatz + ", Zahlung einen Monat später)" : "Zulagen dieses Monats"); if (AB.zeilen.length) AB.zeilen.forEach(r => row(r.l, r.kz, r.betrag)); else row("keine", "", 0, {c: GREY});
  sec("Bruttosummen"); row("Gesamtbrutto", "", G.brutto, {b: true, fill: PALE}); row("Steuerbrutto", "", G.pfl, {b: true});
  sec("Gesetzliche Abzüge"); row("Lohnsteuer", "", -G.lst); row("Kirchensteuer", "", -G.kist); row("Solidaritätszuschlag", "", -G.soli);
  sec("Netto"); row("Gesetzliches Netto", "", G.netto, {b: true, fill: PALE}); if (G.sonst) row("Sonstige Abzüge", "", -G.sonst); row("Auszahlung", "", G.aus, {b: true, fill: NAVY, c: WHITE});
  q += 18; t("Hinweise", M, q, {s: 9, b: true, c: NAVY}); q += 4;
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.6);
  ["Gehalt allein netto: " + de(G.gehaltNetto) + " €. Durch die Zulagen mehr: " + de(G.netto - G.gehaltNetto) + " €.", stText(AB.Q) + ".",
   "Bezüge so, wie unter Einstellungen > Besoldung eingetragen" + (G.B.gr ? " (" + G.B.gr + ")" : "") + "." + (AB.versatz ? " Die DuZ wird einen Monat später gezahlt: hier steht die DuZ aus " + AB.versatz + ", die übrigen Zulagen aus " + MONATE_ANZ[m - 1] + " " + y + "." : ""),
   "Private Krankenversicherung ist nicht abgezogen (zahlst du selbst). Im Dezember kann die Lohnsteuer durch den Jahresausgleich niedriger sein.",
   "Monatsberechnung zur Kontrolle, keine Rückrechnung. Verbindlich ist die Bezügemitteilung."].forEach(l => {
    doc.splitTextToSize(A(l), IW).forEach((s2, k) => { q += 10; t((k ? "  " : "- ") + s2, M, q, {s: 7.6}); }); q += 2; });
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION, W - M, H - 16, {s: 6.3, c: GREY, a: "right"});
  const fn = "Monatsabrechnung " + y + "-" + pad2(m) + " " + MONATE_ANZ[m - 1] + (name ? " " + name.replace(/[\\/:*?"<>|]/g, "") : "") + ".pdf";
  return {blob: doc.output("blob"), name: fn, doc};
}
function makeZulPdf(y, m) {
  const Z = zulData(y, m), D = Z.dwz, set = Z.set;
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: "landscape", unit: "pt", format: "a4"});
  const W = 841.89, H = 595.28, M = 24, IW = W - 2 * M;
  const NAVY = [31, 56, 100], INK = [21, 34, 56], GREY = [100, 110, 125], PALE = [238, 242, 248], WHITE = [255, 255, 255], LINE = [210, 216, 226];
  const box = (x, y, w, h, c, r) => { doc.setFillColor(...c); r ? doc.roundedRect(x, y, w, h, r, r, "F") : doc.rect(x, y, w, h, "F"); };
  const A = s => String(s == null ? "" : s).replace(/−/g, "-").replace(/✔/g, "ja").replace(/✘/g, "nein");
  const t = (s, x, y, o = {}) => { s = A(s); if (!s) return; doc.setFont("helvetica", o.b ? "bold" : "normal"); let fs = o.s || 9; doc.setFontSize(fs);
    if (o.w) { while (fs > 5 && doc.getTextWidth(s) > o.w) { fs -= 0.25; doc.setFontSize(fs); } while (s.length > 1 && doc.getTextWidth(s) > o.w) s = s.slice(0, -1); }
    doc.setTextColor(...(o.c || INK)); doc.text(s, x, y, {align: o.a || "left"}); };
  const name = setting("name");
  doc.setProperties({title: "Zulagen " + MONATE_ANZ[m - 1] + " " + y + (name ? " – " + name : "")});
  box(0, 0, W, 56, NAVY);
  t("ZULAGEN UND EXTRAZAHLUNGEN", M, 18, {s: 8, b: true, c: [175, 195, 230]});
  t(MONATE_ANZ[m - 1] + " " + y, M, 43, {s: 21, b: true, c: WHITE});
  if (name) t(name, W - M, 24, {s: 13, b: true, c: WHITE, a: "right", w: 260});
  else if (pdfOhneName()) { t("Name", W - M - 192, 23, {s: 7, b: true, c: [205, 218, 240], a: "right"}); pdfFeld(doc, "Name", W - M - 186, 11, 186, 17, {bg: WHITE, s: 10}); }
  if (persLine()) t(persLine(), W - M, 42, {s: 8, c: [205, 218, 240], a: "right", w: 360});
  let y0 = 66; const tw = (IW - 24) / 4;
  const AB = abrechnung(Z.S, calcMonth(y, m).det);
  [["DuZ + Zulage wechs. Zeiten (brutto)", de(AB.bruttoO) + " €"], ["Zulagen netto ohne Tagegeld", de(AB.nettoO) + " €"], ["+ Tagegeld (gesondert)", de(AB.tg) + " €"], ["= Gesamtbetrag Zulagen", de(AB.netto) + " €"]].forEach(([l, v], i) => {
    const x = M + i * (tw + 8), hl = i === 3; box(x, y0, tw, 38, hl ? NAVY : PALE, 6);
    t(l, x + 9, y0 + 13, {s: 7.5, b: true, c: hl ? [215, 225, 245] : GREY}); t(v, x + 9, y0 + 30, {s: 14, b: true, c: hl ? WHITE : INK, w: tw - 18}); });
  y0 += 52;
  const block = (x, y, w, title, rows, vw = 62) => { t(title, x, y, {s: 9.5, b: true, c: NAVY}); doc.setDrawColor(...LINE); doc.setLineWidth(0.6); doc.line(x, y + 4, x + w, y + 4);
    // 2.07: lange Bezeichnungen/Werte umbrechen statt winzig schrumpfen – sauberes Schriftbild
    let yy = y + 15;
    rows.forEach(([l, v, b]) => {
      doc.setFontSize(7.5); doc.setFont("helvetica", "bold"); const vs = A(v), vwid = vs ? doc.getTextWidth(vs) : 0, eigen = vwid > Math.max(vw, w * 0.45);
      doc.setFont("helvetica", b ? "bold" : "normal"); const L = doc.splitTextToSize(A(l), eigen ? w : w - Math.max(vwid, 20) - 6);
      doc.setTextColor(...INK); L.forEach((z, k) => doc.text(z, x, yy + k * 9));
      doc.setFont("helvetica", "bold");
      if (eigen) { const V = doc.splitTextToSize(vs, w - 10); V.forEach((z, k) => doc.text(z, x + w, yy + (L.length + k) * 9, {align: "right"})); yy += (L.length + V.length) * 9 + 2; }
      else { if (vs) doc.text(vs, x + w, yy + (L.length - 1) * 9, {align: "right"}); yy += L.length * 9 + 2; }
    }); return yy; };
  const bw = (IW - 3 * 16) / 4, bxx = i => M + i * (bw + 16);
  const e1 = block(M, y0, bw, "Zulage für Dienst zu wechselnden Zeiten", [
    ["Dienstpaare (" + nf(set.wzMin) + "-" + nf(set.wzMax) + " Std.)", D.paare + " von " + nf(D.paareSoll)], ["Nachtstunden 20-6 (mind. " + nf(D.nachtMin) + ")", de(D.nacht)],
    ["Voraussetzung erfüllt", D.ok ? "ja" : "nein", 1], ["+ Übertrag aus " + (m === 1 ? "Vorjahr" : MONATE_ANZ[m - 2]), de(D.vor)], ["= Nachtstunden zum Bezahlen", de(D.basis)],
    [de(D.bezahlt) + " Std. x " + de(set.dwzSatz) + " € Grundbetrag", de(D.grund) + " €"], [de(D.n06) + " Std. 0-6 Uhr x " + de(set.dwzErh) + " € Erhöhung", de(D.erh) + " €"],
    [D.we + " Dienste Sa/So/Feiertag (ab 3)", de(D.zus) + " €"], ["= Zulage wechselnde Zeiten", de(D.summe) + " €", 1], ["Übertrag Nachtstd. in den Folgemonat", de(D.ueb)]]);
  const e2 = block(bxx(1), y0, bw, "DuZ und Tagegeld", [
    [de(Z.duz.sf) + " Std. Sonn-/Feiertag x " + de(set.sf) + " €", de(Z.duz.sf * set.sf) + " €"], [de(Z.duz.sa) + " Std. Samstag x " + de(set.sa) + " €", de(Z.duz.sa * set.sa) + " €"],
    [de(Z.duz.nd) + " Std. Nacht x " + de(set.nacht) + " €", de(Z.duz.nd * set.nacht) + " €"], ["= DuZ (" + de(Z.duz.std) + " Std.)" + (Z.duz.aus && Z.duz.roh > 0 ? " - unter Mindeststunden" : ""), de(Z.duz.betrag) + " €", 1],
    ["Zulagen brutto ohne Tagegeld", de(AB.bruttoO) + " €"], ["- Lohnsteuer + KiSt + Soli", "-" + de(AB.abz) + " €"], ["= Zulagen netto ohne Tagegeld", de(AB.nettoO) + " €", 1],
    ["+ Tagegeld gesondert (" + Z.tg.tage + " x " + de(Z.tg.satz) + " €)", de(Z.tg.betrag) + " €"], ["= Gesamtbetrag Zulagen", de(AB.netto) + " €", 1], ["", ""]]);
  const U = Z.zu;
  const z1 = block(bxx(2), y0, bw, "Zusatzurlaub § 12 EUrlV - " + MONATE_ANZ[m - 1], [
    ["Dienstpaare (Wechseldienst)", U.paare + " von " + nf(U.paareSoll)], ["Nachtstd. " + de(U.nacht) + " + Übertrag Abs. 1 " + de(U.vor), de(U.basis) + " Std."],
    ["Zusatzurlaub (Abs. 1, ab " + nf(U.need) + " Std.)", U.halb ? "1/2 Tag" : "kein", 1], ["Übertrag Abs. 1 / Nachtstd. Abs. 2", de(U.ueb) + " / " + de(U.abs2)]]);
  const z2 = block(bxx(2), z1 + 8, bw, "Zusatzurlaub im Jahr " + y, [
    ["Bis " + MONATE_ANZ[m - 1] + ": Abs. 1 " + nf(U.t1Bis) + " T., Abs. 2-Std. " + de(U.n2Bis), nf(U.tageBis) + " Tage", 1],
    ["nehmbar ab", "1.1." + (y + 1)], ["Ganzes Jahr (höchstens 6 + Abs. 5)", nf(U.jahr) + " Tage", 1]]);
  const s3 = block(bxx(3), y0, bw, "Sätze und Grundbeträge", Z.saetze.map(([l, v]) => [l, v]), 92);
  y0 = Math.max(e1, e2, z2, s3) + 14;
  // Tage
  t("Tage im Einzelnen", M, y0, {s: 9.5, b: true, c: NAVY}); y0 += 8;
  const cols = [["Datum", 70, "l"], ["Art", 90, "l"], ["Dienstzeit", 130, "l"], ["Nacht 20-6", 62, "r"], ["0-6 Uhr", 56, "r"], ["DuZ So/Ft", 64, "r"], ["DuZ Sa", 56, "r"], ["DuZ Nacht", 64, "r"], ["DuZ €", 62, "r"], ["Tagegeld €", 66, "r"], ["Sa/So/Ft", 0, "c"]];
  cols[cols.length - 1][1] = IW - cols.reduce((a, c) => a + c[1], 0);
  const rh = Math.min(14, (H - 34 - y0 - 15) / Math.max(1, Z.tage.length + 1));
  box(M, y0, IW, 15, NAVY); let x = M;
  cols.forEach(([l, w, al]) => { t(l, al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, y0 + 10.5, {s: 7, b: true, c: WHITE, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5}); x += w; });
  y0 += 15;
  const f = v => v ? de(v) : "";
  const rows = Z.tage.map(d => [d.datum, d.art, d.zeit, f(d.nacht), f(d.n06), f(d.sf), f(d.sa), f(d.nd), f(d.duz), f(d.tg), d.we ? "ja" : ""]);
  const sum = k => Z.tage.reduce((a, d) => a + d[k], 0);
  rows.push(["Summe", "", "", de(sum("nacht")), de(sum("n06")), de(sum("sf")), de(sum("sa")), de(sum("nd")), de(sum("duz")), de(sum("tg")), String(Z.tage.filter(d => d.we).length)]);
  if (!Z.tage.length) { t("In diesem Monat keine Tage mit Zulagen.", M + 3, y0 + 11, {s: 8, c: GREY}); y0 += 16; }
  rows.forEach((r, i) => { const last = i === rows.length - 1; if (last || i % 2) box(M, y0, IW, rh, last ? PALE : [248, 249, 252]);
    x = M; cols.forEach(([l, w, al], j) => { t(r[j], al === "r" ? x + w - 3 : al === "c" ? x + w / 2 : x + 3, y0 + rh - 3.4, {s: Math.min(7.5, rh * 0.62), b: last || j === 0, a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 5}); x += w; });
    y0 += rh; });
  if (Z.duz.aus && Z.duz.roh > 0) { t("DuZ wird erst ab mehr als " + nf(set.duzMin) + " Std. im Monat gezahlt - darum 0 €, obwohl einzelne Tage Beträge zeigen.", M, y0 + 12, {s: 7, c: GREY}); y0 += 12; }
  const n = new Date();
  t("Rechtsgrundlagen: DuZ nach Landes-/Bundes-EZulV, Zulage wechs. Zeiten §§ 17a, 17b EZulV, Zusatzurlaub § 12 EUrlV. Angaben ohne Gewähr.", M, H - 10, {s: 6.3, c: GREY});
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION, W - M, H - 10, {s: 6.3, c: GREY, a: "right"});
  // Seite 2: Abrechnung wie Bezügemitteilung
  doc.addPage("a4", "landscape");
  box(0, 0, W, 56, NAVY);
  t("ABRECHNUNG ZULAGEN – BRUTTO UND NETTO" + (AB.Q.genau ? "" : " (SCHÄTZUNG)"), M, 18, {s: 8, b: true, c: [175, 195, 230]});
  t(MONATE_ANZ[m - 1] + " " + y, M, 43, {s: 21, b: true, c: WHITE});
  if (name) t(name, W - M, 24, {s: 13, b: true, c: WHITE, a: "right", w: 260});
  else if (pdfOhneName()) { t("Name", W - M - 192, 23, {s: 7, b: true, c: [205, 218, 240], a: "right"}); pdfFeld(doc, "Name", W - M - 186, 11, 186, 17, {bg: WHITE, s: 10}); }
  if (persLine()) t(persLine(), W - M, 42, {s: 8, c: [205, 218, 240], a: "right", w: 360});
  let q = 66; const tw2 = (IW - 32) / 5;
  [["Brutto ohne Tagegeld", AB.bruttoO], ["Steuerbrutto", AB.pfl], ["Abzüge", -AB.abz], ["+ Tagegeld (gesondert)", AB.tg], ["Gesamtbetrag netto", AB.netto]].forEach(([l, v], i) => {
    const x2 = M + i * (tw2 + 8), hl = i === 4; box(x2, q, tw2, 38, hl ? NAVY : PALE, 6);
    t(l, x2 + 9, q + 13, {s: 7.5, b: true, c: hl ? [215, 225, 245] : GREY}); t(de(v) + " €", x2 + 9, q + 30, {s: 14, b: true, c: hl ? WHITE : INK, w: tw2 - 18}); });
  q += 56;
  const TX = M, TWd = 560, c2 = [["Zulage / Lohnart", 270, "l"], ["Steuer", 70, "c"], ["Anzahl", 70, "r"], ["Satz €", 70, "r"], ["Betrag €", 80, "r"]];
  box(TX, q, TWd, 16, NAVY); let xx = TX;
  c2.forEach(([l, w, al]) => { t(l, al === "r" ? xx + w - 4 : al === "c" ? xx + w / 2 : xx + 4, q + 11, {s: 8, b: true, c: WHITE, a: al === "r" ? "right" : al === "c" ? "center" : "left"}); xx += w; });
  q += 16;
  const RH = 14.5;
  const secT = l => { q += 6; t(l, TX + 4, q + 9, {s: 8.5, b: true, c: NAVY}); doc.setDrawColor(...NAVY); doc.setLineWidth(0.8); doc.line(TX, q + 12, TX + TWd, q + 12); q += 14; };
  const zeile = (cells, o = {}) => { if (o.fill) box(TX, q, TWd, RH, o.fill); xx = TX;
    c2.forEach(([l, w, al], j) => { const v = cells[j]; if (v !== undefined && v !== "") t(v, al === "r" ? xx + w - 4 : al === "c" ? xx + w / 2 : xx + 4, q + 10, {s: 8, b: o.b || j === 4, c: o.c || (j === 1 ? (v === "frei" ? [30, 122, 60] : [179, 38, 30]) : INK), a: al === "r" ? "right" : al === "c" ? "center" : "left", w: w - 8}); xx += w; });
    doc.setDrawColor(...LINE); doc.setLineWidth(0.4); doc.line(TX, q + RH, TX + TWd, q + RH); q += RH; };
  secT("Zeitbezüge und Zulagen");
  if (AB.zeilenO.length) AB.zeilenO.forEach(r => zeile([r.l, r.kz === "frei" ? "frei" : "pflichtig", de(r.anz) + " " + r.einh, de(r.satz), de(r.betrag)]));
  else zeile(["keine Zulagen in diesem Monat", "", "", "", ""], {c: GREY});
  secT("Bruttosummen");
  zeile(["Zulagen brutto (ohne Tagegeld)", "", "", "", de(AB.bruttoO)], {b: true, fill: PALE}); zeile(["davon steuerfrei", "", "", "", de(AB.freiO)]); zeile(["Steuerbrutto (steuerpflichtig)", "", "", "", de(AB.pfl)], {b: true});
  secT("Gesetzliche Abzüge" + (AB.Q.genau ? "" : " (Schätzung)"));
  const gq = AB.Q.genau;
  zeile(["Lohnsteuer" + (gq ? "" : " (" + nf(AB.Q.lst) + " % vom Steuerbrutto)"), "", "", "", de(-AB.lst)]); zeile(["Kirchensteuer" + (gq ? " (" + nf(AB.Q.P.kist ? AB.Q.P.kistLand : 0) + " %, mit Kinderfreibeträgen)" : " (" + nf(AB.Q.kist) + " % der Lohnsteuer)"), "", "", "", de(-AB.kist)]);
  zeile(["Solidaritätszuschlag" + (gq ? "" : " (" + nf(AB.Q.soli) + " % der Lohnsteuer)"), "", "", "", de(-AB.soli)]); zeile(["Abzüge gesamt", "", "", "", de(-AB.abz)], {b: true});
  secT("Auszahlung");
  zeile(["Zulagen netto (ohne Tagegeld)", "", "", "", de(AB.nettoO) + " €"], {b: true, fill: PALE});
  zeile(["+ Tagegeld (wird gesondert gezahlt)", "frei", AB.tgTage + " Tage", de(AB.tgSatz), de(AB.tg) + " €"]);
  zeile(["= Gesamtbetrag Zulagen", "", "", "", de(AB.netto) + " €"], {b: true, fill: NAVY, c: WHITE});
  // Erläuterung rechts
  const ex = TX + TWd + 22, ew = W - M - ex; let ey = 128;
  t("So wird gerechnet", ex, ey, {s: 9.5, b: true, c: NAVY}); ey += 6;
  const ln = ["Steuerfrei (§ 3b EStG): DuZ für Sonntag, Feiertag und Nacht.", "Steuerfrei (§ 3 Nr. 13 EStG): Tagegeld.",
    "Steuerpflichtig: DuZ Samstag, Sonntagssatz am 24./31.12. 12-14 Uhr und Samstag vor Ostern/Pfingsten." ,
    AB.Q.dwzFrei ? "Zulage wechselnde Zeiten: in den Einstellungen auf steuerfrei gestellt." : "Steuerpflichtig: Zulage für Dienst zu wechselnden Zeiten (BFH VI R 20/16).",
    ...(AB.Q.genau ? ["Lohnsteuer genau nach § 32a EStG / Lohnsteuer-Programmablaufplan: Steuer auf Gehalt + steuerpflichtige Zulagen minus Steuer auf das Gehalt allein.",
      stText(AB.Q) + ".", "Kirchensteuer und Soli mit Kinderfreibeträgen, wie bei der Bezügestelle."]
      : ["Lohnsteuer = Steuerbrutto x Grenzsteuersatz (" + nf(AB.Q.lst) + " %).", "Kirchensteuer = " + nf(AB.Q.kist) + " % der Lohnsteuer, Soli = " + nf(AB.Q.soli) + " %."]),
    "Beamte: keine Renten-, Kranken-, Pflege- oder Arbeitslosenversicherung.", "Sätze ändern: App > Einstellungen > Steuer auf Zulagen.",
    "Zur Kontrolle. Verbindlich ist die Bezügemitteilung."];
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.8);
  ln.forEach(l => { doc.splitTextToSize(A(l), ew).forEach((s2, k) => { ey += 10.5; t((k ? "  " : "- ") + s2, ex, ey, {s: 7.8}); }); ey += 3; });
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION + " · Seite 2 von 2", W - M, H - 10, {s: 6.3, c: GREY, a: "right"});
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
  const doc = new jsPDF({orientation: "landscape", unit: "pt", format: "a4"});
  const W = 841.89, M = 28, IW = W - 2 * M, INK = [0, 0, 0], GREY = [90, 90, 90], YEL = [255, 247, 170], HEADC = [235, 238, 244];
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
  const leer = pdfOhneName();
  hf.forEach(([l, v, w], i) => { if (leer && i !== 3) pdfFeld(doc, l, x, 60, w - 6, 15, {s: 9}); else t(v, x + 2, 72, {s: 9.5, b: true, w: w - 8}); doc.line(x, 76, x + w - 6, 76); t(l, x + 2, 85, {s: 6.5, c: GREY}); x += w; });
  // Tabelle
  const cw0 = [70, 40, 42, 40, 40, 30, 40, 40, 40, 30, 40, 87.28], cwf = IW / cw0.reduce((a, b) => a + b, 0), cw = cw0.map(w => w * cwf);
  const cx = []; x = M; cw.forEach(w => { cx.push(x); x += w; });
  let y0 = 92; const rh = 13; // 1.70: kompakter, damit alles auf eine A4-Seite quer passt
  const cell = (i, yy, v, o = {}) => { const span = o.span || 1, w = cw.slice(i, i + span).reduce((a, b) => a + b, 0);
    if (o.fill) { doc.setFillColor(...o.fill); doc.rect(cx[i], yy, w, o.h || rh, "F"); }
    doc.setDrawColor(0); doc.setLineWidth(0.5); doc.rect(cx[i], yy, w, o.h || rh);
    const lines = A(v).split("\n"), hh = o.h || rh, fs = o.s || 7.5;
    lines.forEach((ln, k) => t(ln, o.a === "l" ? cx[i] + 3 : o.a === "r" ? cx[i] + w - 3 : cx[i] + w / 2, yy + hh / 2 - (lines.length - 1) * (fs * 0.55) + k * fs * 1.1 + fs * 0.35, {s: fs, b: o.b, a: o.a === "l" ? "left" : o.a === "r" ? "right" : "center", w: w - 5})); };
  // Kopf: zwei Ebenen
  cell(0, y0, y + "\nMonat", {h: 36, b: true, fill: YEL, s: 8.5}); cell(1, y0, "4 Schicht-\npaare", {h: 36, b: true, fill: HEADC}); cell(2, y0, "Nacht-\ndienst-\nstunden", {h: 36, s: 7, b: true, fill: HEADC});
  cell(3, y0, "§ 12 Abs. 1 EUrlV", {span: 4, h: 14, b: true, fill: HEADC, s: 8.5}); cell(7, y0, "§ 12 Abs. 2 EUrlV", {span: 4, h: 14, b: true, fill: HEADC, s: 8.5});
  cell(11, y0, "ZUrl\ngesamt", {h: 36, b: true, fill: HEADC});
  [["Übertrag\nVormonat", 3], ["NStd.\ngesamt", 4], ["ZUrl", 5], ["Übertrag\nAbs. 1", 6], ["Übertrag\nVormonat", 7], ["NStd.\ngesamt", 8], ["ZUrl", 9], ["Übertrag\nAbs. 2", 10]]
    .forEach(([l, i]) => cell(i, y0 + 14, l, {h: 22, b: true, fill: HEADC, s: 7}));
  y0 += 36;
  const mx1 = num(setting("set_zumax")) || 70, mx2 = num(setting("set_zumax2")) || 100;
  cell(0, y0, "Übertrag\nVorjahr", {h: 22, b: true}); cell(1, y0, "", {h: 22}); cell(2, y0, "", {h: 22}); cell(3, y0, d2(H.vj1), {h: 22, fill: YEL, a: "r"});
  cell(4, y0, "Berechnet werden max.:", {span: 2, h: 22, s: 6.5}); cell(6, y0, d2(mx1), {h: 22, a: "r"});
  cell(7, y0, d2(H.vj2), {h: 22, fill: YEL, a: "r"}); cell(8, y0, "Berechnet werden max.:", {span: 2, h: 22, s: 6.5}); cell(10, y0, d2(mx2), {h: 22, a: "r"}); cell(11, y0, "", {h: 22});
  y0 += 22;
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
  y0 += 20; if (y0 > 500) { doc.addPage(); y0 = 60; } const hw = (IW - 30) / 2;
  [[M, "Ich versichere die Richtigkeit der Eintragungen:"], [M + hw + 30, "Sachlich richtig:"]].forEach(([xx, l], k) => {
    t(l, xx, y0, {s: 9.5, b: true});
    doc.setLineWidth(0.6); doc.line(xx, y0 + 26, xx + hw, y0 + 26); t("Ort, Datum", xx, y0 + 34, {s: 6.5, c: GREY}); t("Name, Amtsbezeichnung", xx + hw * 0.45, y0 + 34, {s: 6.5, c: GREY});
    const ich = xx === M;
    if (ich && !leer) { t(pdfOrtDatum(), xx + 2, y0 + 22, {s: 9, w: hw * 0.45 - 8}); t([name, setting("amtsbez")].filter(Boolean).join(", "), xx + hw * 0.45, y0 + 22, {s: 9, w: hw * 0.55}); }
    else { const p = ich ? "" : "Sachlich richtig "; pdfFeld(doc, p + "Ort, Datum", xx, y0 + 11, hw * 0.45 - 8, 14, {s: 9}); pdfFeld(doc, p + "Name, Amtsbezeichnung", xx + hw * 0.45, y0 + 11, hw * 0.55, 14, {s: 9}); }
    doc.line(xx, y0 + 60, xx + hw, y0 + 60); t("Unterschrift", xx, y0 + 68, {s: 6.5, c: GREY}); });
  const n = new Date();
  t("Erstellt am " + pad2(n.getDate()) + "." + pad2(n.getMonth() + 1) + "." + n.getFullYear() + " mit der Arbeitszeit-App " + APP_VERSION + " · Schätzung zur Kontrolle, verbindlich ist die Personalstelle.", M, 582, {s: 6.5, c: GREY});
  const fn = "Zusatzurlaub " + y + (name ? " " + name.replace(/[\\/:*?"<>|]/g, "") : "") + ".pdf";
  return {blob: doc.output("blob"), name: fn, doc};
}
// PDF-Programm (jsPDF) erst laden, wenn ein PDF gebraucht wird; offline kommt es aus dem Speicher der Web-App
let pdfLaden = null;
function ladePdf() { if (window.jspdf) return Promise.resolve(); if (pdfLaden) return pdfLaden;
  pdfLaden = new Promise((ok, err) => { const s = document.createElement("script"); s.src = "jspdf.umd.min.js?v=20261214n"; s.onload = ok; s.onerror = () => { pdfLaden = null; err(); }; document.head.appendChild(s); }); return pdfLaden; }
document.addEventListener("click", e => {
  if (window.jspdf) return;
  const b = e.target.closest('[data-pdf]:not([data-pdf^="ics"]), #yPdf, #plPdf, #zPdf, #zAbr, [data-zupdf]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); toast("PDF wird vorbereitet …");
  ladePdf().then(() => b.click(), () => toast("PDF-Programm konnte nicht geladen werden. Bitte einmal mit Internet öffnen."));
}, true);
{ const W2 = f => function (...a) { PDF_MASKE++; try { return f.apply(this, a); } finally { PDF_MASKE--; } };
  makePdf = W2(makePdf); makeZulPdf = W2(makeZulPdf); makeAbrPdf = W2(makeAbrPdf); makeYearPdf = W2(makeYearPdf); makeZuPdf = W2(makeZuPdf); }
window.__az = {pdfOpt, ladePdf, hinweise, vorjahrRest, vglHtml, calOpen, makeBrueckePdf, brueckenPlan, makeIcs, icsText, fillPlan, openPlan, planTap, fMonat, makeAbrPdf, abrechnung, makeZuPdf, zuHerkunft, calcMonth, calcYear, makePdf, makeYearPdf, makeZulPdf, zulData, state: () => state, persist};

// ---------- Online-Daten (1.47): Schulferien, Feiertage, Sport – Handkorrekturen haben immer Vorrang
// Quellen ohne Schlüssel: OpenHolidays (Ferien/Feiertage), OpenLigaDB (Fußball), Jolpica-F1 (Formel 1).
// Online-Daten liegen nur auf diesem Gerät (localStorage), Handkorrekturen in den Einstellungen (mit Sicherung/Sync).
Object.assign(DEFAULTS, {set_sp_bl1: "Nein", set_sp_bl2: "Nein", set_sp_dfb: "Nein", set_sp_ucl: "Nein", set_sp_uel: "Nein", set_sp_tur: "Nein", set_sp_f1: "Nein", set_spteam: "", set_spauto: "Ja"});
Object.assign(ITEM, {
  set_sp_bl1: ["set_sp_bl1", "1. Bundesliga", "", ["Nein", "Ja"]],
  set_sp_bl2: ["set_sp_bl2", "2. Bundesliga", "", ["Nein", "Ja"]],
  set_sp_dfb: ["set_sp_dfb", "DFB-Pokal", "", ["Nein", "Ja"]],
  set_sp_ucl: ["set_sp_ucl", "Champions League", "", ["Nein", "Ja"]],
  set_sp_uel: ["set_sp_uel", "Europa League", "", ["Nein", "Ja"]],
  set_sp_tur: ["set_sp_tur", "WM und EM", "Eröffnung, Finale und Spiele von Deutschland", ["Nein", "Ja"]],
  set_sp_f1: ["set_sp_f1", "Formel 1", "Startzeit in deutscher Zeit", ["Nein", "Rennen", "Rennen + Qualifying"]],
  set_spteam: ["set_spteam", "Nur mein Verein (optional)", "z. B. „Bayern“ oder „Mainz“ – dann stehen nur dessen Spiele mit Uhrzeit im Kalender; leer = Anzahl Spiele je Tag", "text"],
  set_spauto: ["set_spauto", "Automatisch aktualisieren", "Sport bei jedem Öffnen der App (auch beim Zurückwechseln, wenn länger als 10 Min. her), Ferien 1× pro Woche", ["Ja", "Nein"]]
});
const ONL_KEY = "arbeitszeit.online.v1";
let ONL = (() => { try { return JSON.parse(localStorage.getItem(ONL_KEY)) || {}; } catch (e) { return {}; } })();
function onlSave() { try { localStorage.setItem(ONL_KEY, JSON.stringify(ONL)); } catch (e) { toast("Gerätespeicher voll – Online-Daten nicht gespeichert."); } }
const korrR = () => Object.assign({fer: [], ferAus: [], ft: {}, ftAus: [], sp: []}, state.settings._korr || {});
function korrW(f) { const k = korrR(); f(k); state.settings._korr = k; state.settingsT = Date.now(); persist("settings"); onlChanged(); }
let ftMemo = {}, spMemo = null;
function onlChanged() { ferienMemo = {}; ftMemo = {}; spMemo = null; memo.clear(); }
// Einstellungen von außen geändert (Sicherung geladen, Sync) → eigene Zwischenspeicher verwerfen
let onlT = null;
function onlMemoCheck() { if (state.settingsT !== onlT) { onlT = state.settingsT; ferienMemo = {}; ftMemo = {}; spMemo = null; } }
const strD = s => { const [Y, M, D] = String(s).slice(0, 10).split("-").map(Number); return new Date(Y, M - 1, D); };
const datDe = s => { const d = strD(s); return pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + "." + d.getFullYear(); };

// Feiertage: Formel (calc.js) + zusätzliche Online-Feiertage + Handkorrektur (hinzufügen / „kein Feiertag“)
const _ftBasis = feiertage;
feiertage = function (y, bl) {
  onlMemoCheck(); const key = y + "/" + bl; if (ftMemo[key]) return ftMemo[key];
  const L = Object.assign({}, _ftBasis(y, bl)), k = korrR(), on = (ONL.ft || {})[bl] || {};
  Object.entries(on).forEach(([d, n]) => { if (+d.slice(0, 4) === y && !L[d]) L[d] = n; });
  Object.entries(k.ft || {}).forEach(([d, n]) => { if (+d.slice(0, 4) === y) L[d] = n; });
  (k.ftAus || []).forEach(d => { if (+String(d).slice(0, 4) === y) delete L[d]; });
  return (ftMemo[key] = L);
};
// Ferien: eingebaut → online (ersetzt im abgedeckten Zeitraum) → Handkorrektur
function ferienMisch(bl, L) {
  L.forEach(x => x.src = "eingebaut");
  const O = ((ONL.fer || {})[bl] || {}).list;
  if (O && O.length) {
    const ov = O.map(([v, b, n]) => ({von: strD(v), bis: strD(b), name: n, src: "online"}));
    const a = Math.min(...ov.map(x => +x.von)), z = Math.max(...ov.map(x => +x.bis));
    L = L.filter(x => +x.bis < a || +x.von > z).concat(ov);
  }
  const k = korrR(), aus = new Set(k.ferAus || []);
  L = L.filter(x => !aus.has(iso(x.von) + "|" + x.name));
  (k.fer || []).forEach((x, i) => L.push({von: strD(x.v), bis: strD(x.b || x.v), name: x.n || "Ferien", src: "von Hand", hi: i}));
  return L.sort((p, q) => p.von - q.von);
}

// Sport
const SP_LIGEN = [["bl1", "1. Bundesliga", "1. BL", ["bl1"]], ["bl2", "2. Bundesliga", "2. BL", ["bl2"]], ["dfb", "DFB-Pokal", "Pokal", ["dfb"]], ["ucl", "Champions League", "CL", ["ucl", "ucl{Y}"]], ["uel", "Europa League", "EL", ["uel", "uel{Y}"]]];
const TURNIERE = [["WM 2026", "2026-06-11", "2026-07-19", ["wm26", "wm2026"]], ["EM 2028", "2028-06-09", "2028-07-09", ["em28", "em2028", "em"]], ["WM 2030", "2030-06-08", "2030-07-21", ["wm30", "wm2030", "wm"]]];
const spAn = k => setting("set_sp_" + k) === "Ja";
const sportAn = () => SP_LIGEN.some(([k]) => spAn(k)) || spAn("tur") || setting("set_sp_f1") !== "Nein" || korrR().sp.length > 0;
const kurzN = (lang, kurz) => kurz && kurz.length >= 3 ? kurz : lang;
const f1Name = n => "GP " + String(n || "").replace(/\s*Grand Prix\s*/i, " ").trim();
function spIndex() {
  const sig = JSON.stringify([SP_LIGEN.map(([k]) => setting("set_sp_" + k)), setting("set_sp_tur"), setting("set_sp_f1"), setting("set_spteam"), ONL.tsSport || 0, (state.settings._korr || {}).sp]);
  if (spMemo && spMemo.sig === sig) return spMemo.ix;
  const ix = {}, add = (d, it) => (ix[d] = ix[d] || []).push(it);
  const team = setting("set_spteam").toLowerCase().trim(), trifft = (a, b) => team && (String(a).toLowerCase().includes(team) || String(b).toLowerCase().includes(team));
  const sp = ONL.sp || {};
  SP_LIGEN.forEach(([k, , kurz]) => { if (!spAn(k)) return;
    Object.keys(sp).filter(x => x.split("/")[0] === k).forEach(x => {
      (sp[x].list || []).forEach(([d, uz, t1, t2, res, gr, s1, s2]) => {
        if (team && !trifft(t1, t2)) return;
        add(d, {i: "⚽", uz, k: `${kurzN(t1, s1)} – ${kurzN(t2, s2)}${res ? " " + res : ""}`, lg: kurz, g: gr, lang: `${t1} – ${t2}`});
      });
    });
  });
  if (spAn("tur")) TURNIERE.forEach(([n, a, z]) => {
    add(a, {i: "🏆", k: n + " – Eröffnung"}); add(z, {i: "🏆", k: n + " – Finale"});
    const x = sp["tur/" + n];
    if (x) (x.list || []).forEach(([d, uz, t1, t2, res, gr]) => { if (/deutschland|germany/i.test(t1 + " " + t2) || trifft(t1, t2)) add(d, {i: "🏆", uz, k: `${t1} – ${t2}${res ? " " + res : ""}`, lg: n.split(" ")[0], g: gr}); });
  });
  const f1 = setting("set_sp_f1");
  if (f1 !== "Nein") Object.values(ONL.f1 || {}).forEach(L => L.forEach(([d, uz, n, typ]) => {
    if (typ === "R") add(d, {i: "🏎", uz, k: f1Name(n), lg: "F1"});
    else if (f1 === "Rennen + Qualifying") add(d, {i: "🏎", uz, k: `${typ === "S" ? "Sprint" : "Quali"} ${f1Name(n).slice(3)}`, lg: "F1"});
  }));
  (korrR().sp || []).forEach((x, i) => add(x.d, {i: "📌", k: x.t || "Termin", hi: i}));
  Object.values(ix).forEach(L => L.sort((a, b) => (a.uz || "99") < (b.uz || "99") ? -1 : (a.uz || "99") > (b.uz || "99") ? 1 : 0));
  spMemo = {sig, ix}; return ix;
}
function sportTag(y, m, t) { onlMemoCheck(); return spIndex()[y + "-" + pad2(m) + "-" + pad2(t)] || []; }
const spOffen = new Set();
function sportTags(y, m, t) {
  const L = sportTag(y, m, t); if (!L.length) return [];
  const zeile = x => `<span class="spr"><i aria-hidden="true">${x.i}</i><b>${esc(x.uz || "")}</b><span>${esc(x.k)}</span>${x.lg ? `<small>${esc(x.lg)}</small>` : ""}</span>`;
  if (L.length === 1) return [`<span class="spl">${zeile(L[0])}</span>`];
  const key = y + "-" + pad2(m) + "-" + pad2(t), auf = spOffen.has(key), n = {};
  L.forEach(x => n[x.i] = (n[x.i] || 0) + 1);
  const wort = {"⚽": ["Spiel", "Spiele"], "🏎": ["Termin", "Termine"], "🏆": ["Spiel", "Spiele"], "📌": ["Termin", "Termine"]};
  const sum = Object.entries(n).map(([i, k]) => `${i} ${k} ${(wort[i] || ["", ""])[k === 1 ? 0 : 1]}`).join(" · ");
  return [`<span class="spl${auf ? " auf" : ""}"><span class="spsum" data-spk="${key}" role="button" aria-expanded="${auf}">${sum}<em aria-hidden="true">▾</em></span>${L.map(zeile).join("")}</span>`];
}
function sportInfo(y, m, t) {
  const L = sportTag(y, m, t); if (!L.length) return "";
  return `<b>Sport an diesem Tag</b>` + L.map(x => `<div class="spz">${x.i} ${x.uz ? "<b>" + esc(x.uz) + "</b> " : ""}${esc(x.lang || x.k)}${x.lang && / \d+:\d+$/.test(x.k) ? " " + esc(x.k.split(" ").pop()) : ""} <small>${esc([x.lg, x.g].filter(Boolean).join(" · "))}</small></div>`).join("") + `<small>Stand: ${ONL.tsSport ? new Date(ONL.tsSport).toLocaleString("de-DE", {dateStyle: "short", timeStyle: "short"}) : "nur eigene Einträge"} · ⚙︎ → Online-Daten</small>`;
}

// Abruf
async function holJson(url, ms) {
  const ac = "AbortController" in window ? new AbortController() : null, to = ac ? setTimeout(() => ac.abort(), ms || 15000) : 0;
  try { const r = await fetch(url, {signal: ac ? ac.signal : undefined, headers: {accept: "application/json"}, cache: "no-cache"}); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
  finally { clearTimeout(to); }
}
const ohName = n => Array.isArray(n) ? ((n.find(x => x.language === "DE") || n[0] || {}).text || "") : String(n || "");
let onlLaeuft = false;
async function onlAktualisieren(was, still) {
  if (onlLaeuft) return null; onlLaeuft = true;
  const bl = LAENDER[setting("set_bl")] || "RP", Y0 = new Date().getFullYear(), msg = [], fehler = [];
  try {
    if (was.ferien || was.ft) {
      const von = (Y0 - 1) + "-01-01", bis = (Y0 + 1) + "-12-31", q = `countryIsoCode=DE&subdivisionCode=DE-${bl}&languageIsoCode=DE&validFrom=${von}&validTo=${bis}`;
      if (was.ferien) try {
        const j = await holJson("https://openholidaysapi.org/SchoolHolidays?" + q);
        const list = (j || []).filter(x => x.startDate && x.endDate).map(x => [x.startDate.slice(0, 10), x.endDate.slice(0, 10), ohName(x.name) || "Ferien"]);
        if (list.length) { ONL.fer = ONL.fer || {}; ONL.fer[bl] = {list, ts: Date.now()}; ONL.tsFer = Date.now(); msg.push(`Ferien ${bl}: ${list.length} Zeiträume ${Y0 - 1}–${Y0 + 1} ✓`); }
        else fehler.push("Ferien (keine Daten)");
      } catch (e) { fehler.push("Ferien"); }
      if (was.ft) try {
        const j = await holJson("https://openholidaysapi.org/PublicHolidays?" + q);
        const on = {}, nur = [];
        (j || []).forEach(x => { const subs = (x.subdivisions || []).map(s => s.code); const d = String(x.startDate).slice(0, 10);
          if (x.nationwide || subs.includes("DE-" + bl)) on[d] = ohName(x.name); else if (subs.some(c => c.startsWith("DE-" + bl + "-"))) nur.push(datDe(d) + " " + ohName(x.name)); });
        const extra = {}, fehlt = [];
        for (let y = Y0 - 1; y <= Y0 + 1; y++) { const F = _ftBasis(y, bl); Object.keys(F).forEach(d => { if (!on[d]) fehlt.push(datDe(d) + " " + F[d]); }); }
        Object.entries(on).forEach(([d, n]) => { if (!_ftBasis(+d.slice(0, 4), bl)[d]) extra[d] = n; });
        if (Object.keys(on).length) {
          ONL.ft = ONL.ft || {}; ONL.ft[bl] = extra; ONL.tsFt = Date.now();
          const ex = Object.entries(extra).map(([d, n]) => datDe(d) + " " + n);
          msg.push(`Feiertage ${bl}: ${ex.length ? "zusätzlich übernommen: " + ex.join(", ") : "stimmen mit der eingebauten Berechnung überein ✓"}${fehlt.length ? " · online nicht gefunden (bleibt trotzdem): " + fehlt.slice(0, 4).join(", ") + (fehlt.length > 4 ? " und " + (fehlt.length - 4) + " weitere" : "") : ""}${nur.length ? " · nur in Teilen des Landes (nicht übernommen, ggf. von Hand): " + nur.join(", ") : ""}`);
        } else fehler.push("Feiertage (keine Daten)");
      } catch (e) { fehler.push("Feiertage"); }
    }
    if (was.sport) {
      const seasons = [...new Set([Y0 - 1, Y0, cur.y - 1, cur.y])], jobs = [];
      ONL.sp = ONL.sp || {}; ONL.f1 = ONL.f1 || {};
      const liga = async (key, cand, season, label) => {
        let best = null;
        for (const c of cand) { try { const j = await holJson(`https://api.openligadb.de/getmatchdata/${c.replace("{Y}", season)}/${season}`);
          const list = (j || []).filter(x => x.matchDateTime).map(x => { const er = (x.matchResults || []).slice().sort((p, q) => (q.resultTypeID || 0) - (p.resultTypeID || 0))[0];
            return [x.matchDateTime.slice(0, 10), x.matchDateTime.slice(11, 16), (x.team1 || {}).teamName || "?", (x.team2 || {}).teamName || "?", x.matchIsFinished && er ? er.pointsTeam1 + ":" + er.pointsTeam2 : "", (x.group || {}).groupName || "", (x.team1 || {}).shortName || "", (x.team2 || {}).shortName || ""]; });
          if (!best || list.length > best.list.length) best = {sc: c, list}; } catch (e) { if (!best) best = null; } }
        if (best && best.list.length) { ONL.sp[key] = {sc: best.sc, list: best.list, ts: Date.now()}; return [label, best.list.length]; }
        return [label, best ? 0 : -1];
      };
      SP_LIGEN.forEach(([k, name, , cand]) => { if (spAn(k)) seasons.forEach(s => jobs.push(liga(k + "/" + s, cand, s, name))); });
      if (spAn("tur")) TURNIERE.forEach(([n, a, , cand]) => { const ty = +a.slice(0, 4); if (ty >= Y0 - 1 && ty <= Y0 + 2) jobs.push(liga("tur/" + n, cand, ty, n)); });
      if (setting("set_sp_f1") !== "Nein") [...new Set([Y0, Y0 + 1, cur.y])].forEach(y => jobs.push((async () => {
        try { const j = await holJson(`https://api.jolpi.ca/ergast/f1/${y}/races.json?limit=100`);
          const R = (((j || {}).MRData || {}).RaceTable || {}).Races || [], L = [];
          const zeit = o => { if (!o || !o.date) return null; if (!o.time) return [o.date, ""]; const d = new Date(o.date + "T" + o.time); return isNaN(d) ? [o.date, ""] : [iso(d), pad2(d.getHours()) + ":" + pad2(d.getMinutes())]; };
          R.forEach(r => { const z = zeit(r); if (z) L.push([z[0], z[1], r.raceName, "R"]); const q = zeit(r.Qualifying); if (q) L.push([q[0], q[1], r.raceName, "Q"]); const s = zeit(r.Sprint); if (s) L.push([s[0], s[1], r.raceName, "S"]); });
          if (L.length) { ONL.f1[y] = L; return ["Formel 1 " + y, R.length]; } return ["Formel 1 " + y, 0];
        } catch (e) { return ["Formel 1 " + y, -1]; } })()));
      const res = await Promise.all(jobs), sum = {};
      res.forEach(([l, n]) => { sum[l] = sum[l] || {n: 0, err: 0}; if (n < 0) sum[l].err++; else sum[l].n += n; });
      const ok = Object.entries(sum).filter(([, v]) => v.n > 0).map(([l, v]) => l + " " + v.n);
      const weg = Object.entries(sum).filter(([, v]) => !v.n && v.err).map(([l]) => l);
      if (ok.length) { ONL.tsSport = Date.now(); msg.push("Sport: " + ok.join(", ") + " ✓"); }
      if (weg.length) fehler.push(weg.join(", "));
      const leer = Object.entries(sum).filter(([, v]) => !v.n && !v.err).map(([l]) => l);
      if (leer.length) msg.push("noch keine Termine: " + leer.join(", "));
    }
  } finally { onlLaeuft = false; }
  onlSave(); onlChanged(); render(); if (openDay) fillDay(true);
  const text = msg.join(" · ") + (fehler.length ? (msg.length ? " · " : "") + "nicht erreichbar: " + fehler.join(", ") + " (eingebaute bzw. zuletzt geholte Daten bleiben)" : "");
  if (!still) toast(fehler.length && !msg.length ? "Keine Verbindung – alte Daten bleiben." : "Aktualisiert.");
  return text;
}
function onlAuto() {
  if (setting("set_spauto") !== "Ja" || !navigator.onLine || window.claude) return;
  const tag = 864e5, jetzt = Date.now(), was = {};
  if (setting("set_ferien") === "Ja" && jetzt - (ONL.tsFer || 0) > 7 * tag) was.ferien = true;
  if (sportAn() && jetzt - (ONL.tsSport || 0) > 10 * 6e4 && (SP_LIGEN.some(([k]) => spAn(k)) || spAn("tur") || setting("set_sp_f1") !== "Nein")) was.sport = true;
  if (was.ferien || was.sport) onlAktualisieren(was, true).catch(() => {});
}

// Einstellungen: Status + Knopf, Handkorrekturen
let korY = null;
function onlHtml() {
  const st = (ts, l) => `<div><span>${l}</span><b>${ts ? new Date(ts).toLocaleString("de-DE", {dateStyle: "short", timeStyle: "short"}) : "noch nie"}</b></div>`;
  return `<div id="onlBox"><div class="ibx">Was wird geholt? <button class="ib" data-ib aria-label="Info">i</button><p class="note inf" style="margin:4px 0 8px">Holt Schulferien, Feiertage und Sporttermine aus freien Quellen (OpenHolidays, OpenLigaDB, Jolpica-F1). Ohne Internet gelten die eingebauten bzw. zuletzt geholten Daten. <b>Deine Handkorrekturen unten haben immer Vorrang.</b></p></div>
    <div class="onlst">${st(ONL.tsFer, "Schulferien")}${st(ONL.tsFt, "Feiertage geprüft")}${st(ONL.tsSport, "Sport")}</div>
    <button class="btn" id="onlGo" style="width:100%;margin-top:8px">🔄 Jetzt aktualisieren</button><p class="note" id="onlMsg" aria-live="polite"></p></div>`;
}
function korrHtml() {
  const y = korY || cur.y, bl = LAENDER[setting("set_bl")] || "RP", k = korrR();
  const fer = ferienListe(bl).filter(x => x.von.getFullYear() === y || x.bis.getFullYear() === y);
  const ft = Object.entries(feiertage(y, bl)).sort((a, b) => a[0] < b[0] ? -1 : 1), ftBas = Object.assign({}, _ftBasis(y, bl), ((ONL.ft || {})[bl]) || {});
  const ferAus = (k.ferAus || []).filter(x => +x.slice(0, 4) === y), ftAus = (k.ftAus || []).filter(x => +x.slice(0, 4) === y);
  const sp = (k.sp || []).map((x, i) => ({...x, i})).filter(x => +x.d.slice(0, 4) === y).sort((a, b) => a.d < b.d ? -1 : 1);
  const dm = d => pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + ".";
  return `<div class="kory"><button class="btn small" data-ko="y-">‹</button><b>${y}</b><button class="btn small" data-ko="y+">›</button></div>
  <h5 class="kh">Schulferien ${esc(setting("set_bl"))}${setting("set_ferien") === "Ja" ? "" : " <small>(Anzeige aus – ⚙︎ → Urlaub)</small>"}</h5>
  <ul class="kl">${fer.map(x => `<li><span>${dm(x.von)}–${dm(x.bis)} ${esc(x.name)} <small>${x.src}</small></span><button data-ko="${x.src === "von Hand" ? "ferDel" : "ferAus"}" data-v="${x.src === "von Hand" ? x.hi : iso(x.von) + "|" + esc(x.name)}" aria-label="entfernen">✕</button></li>`).join("") || "<li><em>keine</em></li>"}
  ${ferAus.map(x => `<li class="aus"><span>${datDe(x.split("|")[0])} ${esc(x.split("|")[1])} <small>ausgeblendet</small></span><button data-ko="ferEin" data-v="${esc(x)}">zeigen</button></li>`).join("")}</ul>
  <div class="kadd"><input type="date" id="koFv" aria-label="von"><input type="date" id="koFb" aria-label="bis"><input type="text" id="koFn" placeholder="Name, z. B. Herbstferien"><button class="btn small" data-ko="ferAdd">+ Ferien</button></div>
  <h5 class="kh">Feiertage ${esc(setting("set_bl"))} <small>(zählen fürs Soll)</small></h5>
  <ul class="kl">${ft.map(([d, n]) => `<li><span>${datDe(d).slice(0, 6)} ${esc(n)} <small>${k.ft && k.ft[d] ? "von Hand" : _ftBasis(y, bl)[d] ? "" : "online"}</small></span><button data-ko="${k.ft && k.ft[d] && !_ftBasis(y, bl)[d] ? "ftDel" : "ftAus"}" data-v="${d}" aria-label="kein Feiertag">✕</button></li>`).join("")}
  ${ftAus.map(d => `<li class="aus"><span>${datDe(d).slice(0, 6)} ${esc(ftBas[d] || "")} <small>kein Feiertag (von Hand)</small></span><button data-ko="ftEin" data-v="${d}">zurück</button></li>`).join("")}</ul>
  <div class="kadd"><input type="date" id="koTd" aria-label="Datum"><input type="text" id="koTn" placeholder="Name, z. B. Friedensfest"><button class="btn small" data-ko="ftAdd">+ Feiertag</button></div>
  <h5 class="kh">Eigene Sport-Termine</h5>
  <ul class="kl">${sp.map(x => `<li><span>${datDe(x.d).slice(0, 6)} ${esc(x.t)}</span><button data-ko="spDel" data-v="${x.i}" aria-label="löschen">✕</button></li>`).join("") || "<li><em>keine</em></li>"}</ul>
  <div class="kadd"><input type="date" id="koSd" aria-label="Datum"><input type="text" id="koSt" placeholder="z. B. Bayern – Mainz 18:30"><button class="btn small" data-ko="spAdd">+ Termin</button></div>`;
}
function korrNeu() { const b = $("korrBox"); if (b) b.innerHTML = korrHtml(); render(); }
$("setBody").addEventListener("click", async e => {
  if (e.target.id === "onlGo") {
    const b = e.target; b.disabled = true; b.textContent = "⏳ Wird geholt …";
    const t = await onlAktualisieren({ferien: true, ft: true, sport: true}, true);
    b.disabled = false; b.textContent = "🔄 Jetzt aktualisieren";
    const box = $("onlBox"); if (box) { box.outerHTML = onlHtml(); $("onlMsg").textContent = t || "Läuft schon …"; }
    korrNeu(); return;
  }
  const k = e.target.closest("[data-ko]"); if (!k) return;
  const a = k.dataset.ko, v = k.dataset.v, y = korY || cur.y;
  if (a === "y-" || a === "y+") { korY = y + (a === "y+" ? 1 : -1); korrNeu(); return; }
  if (a === "ferAus") korrW(o => { o.ferAus = (o.ferAus || []).concat(v); });
  else if (a === "ferEin") korrW(o => { o.ferAus = (o.ferAus || []).filter(x => x !== v); });
  else if (a === "ferDel") korrW(o => { o.fer = (o.fer || []).filter((x, i) => i !== +v); });
  else if (a === "ferAdd") { const fv = $("koFv").value, fb = $("koFb").value || fv; if (!fv || fb < fv) { toast("Bitte Von- und Bis-Datum eingeben."); return; } korrW(o => { o.fer = (o.fer || []).concat({v: fv, b: fb, n: $("koFn").value.trim() || "Ferien"}); }); }
  else if (a === "ftAus") confirmDlg("Diesen Tag nicht mehr als Feiertag zählen? Das ändert das Soll.", "Kein Feiertag", () => { korrW(o => { o.ftAus = (o.ftAus || []).concat(v); if (o.ft) delete o.ft[v]; }); korrNeu(); });
  else if (a === "ftEin") korrW(o => { o.ftAus = (o.ftAus || []).filter(x => x !== v); });
  else if (a === "ftDel") korrW(o => { delete o.ft[v]; });
  else if (a === "ftAdd") { const d = $("koTd").value; if (!d) { toast("Bitte ein Datum eingeben."); return; } korrW(o => { o.ft = Object.assign({}, o.ft, {[d]: $("koTn").value.trim() || "Feiertag"}); o.ftAus = (o.ftAus || []).filter(x => x !== d); }); }
  else if (a === "spAdd") { const d = $("koSd").value, t = $("koSt").value.trim(); if (!d || !t) { toast("Bitte Datum und Text eingeben."); return; } korrW(o => { o.sp = (o.sp || []).concat({d, t}); }); }
  else if (a === "spDel") korrW(o => { o.sp = (o.sp || []).filter((x, i) => i !== +v); });
  else return;
  korrNeu();
});

// Sport angeschaltet → sofort laden (nicht erst beim nächsten Öffnen), Ergebnis sichtbar
$("setBody").addEventListener("change", async e => {
  const i = e.target.closest("[data-s]"); if (!i || !/^set_sp_(bl1|bl2|dfb|ucl|uel|tur|f1)$/.test(i.dataset.s) || i.value === "Nein") return;
  if (!navigator.onLine) { toast("Kein Internet – Sporttermine werden geholt, sobald du online bist."); return; }
  toast("⏳ Sporttermine werden geholt …");
  const t = await onlAktualisieren({sport: true}, true);
  const m = $("onlMsg"); if (m && t) m.textContent = t;
  const box = $("onlBox"); if (box) { box.outerHTML = onlHtml(); const m2 = $("onlMsg"); if (m2) m2.textContent = t || ""; }
  toast(t && /Sport: /.test(t) ? "✓ Sporttermine geladen – siehe Kalender." : "Sporttermine nicht erreichbar – Einzelheiten unter „Jetzt aktualisieren“.");
});

// 1.81: Tag, an dem die Mehrarbeit im Monat die 5-Std.-Grenze überschreitet (laufendes Plus ab Monatsanfang)
function mehrGrenze() { const az = num(setting("arbeitszeit")); return 5 * (az > 0 && az <= 100 ? az / 100 : 1); }
function mehrTag(y, m) {
  if (setting("set_mehr") === "Nein") return null;
  const C = calcMonth(y, m), gr = mehrGrenze(); let sum = 0;
  for (let t = 1; t <= C.S.tage; t++) { sum += (C.det[t] && C.det[t].saldo) || 0; if (sum > gr + 1e-9) return {t, gr, bis: sum, monat: C.S.saldo}; }
  return null;
}
$("list").addEventListener("click", e => {
  const k = e.target.closest("[data-mh]"); if (!k) return;
  e.stopPropagation(); e.preventDefault();
  const M = mehrTag(cur.y, cur.m); if (!M) return;
  const zr = (l, v) => `<div class="zrow"><span>${l}</span><b>${v}</b></div>`;
  $("ampT").textContent = "Mehrarbeit: " + nf(M.gr) + " Std. überschritten";
  $("ampL").innerHTML = `<p style="margin:0 0 8px">Am ${M.t}. ${MONATE_ANZ[cur.m - 1]} liegst du im Monat zum ersten Mal über ${nf(M.gr)} Std. Plus. War die Mehrarbeit angeordnet oder genehmigt, hast du Anspruch auf Freizeitausgleich für alle Stunden (§ 88 BBG).</p>`
    + zr("Plus bis " + M.t + ". " + MONATE_ANZ[cur.m - 1], deS(M.bis) + " Std.") + zr("Plus im ganzen Monat", deS(M.monat) + " Std.") + zr("Anspruch auf Freizeitausgleich", (M.monat > M.gr ? de(M.monat) : "0,00") + " Std.")
    + `<p class="note" style="margin:6px 0 10px">Nur eine Info, es wird nichts gebucht. Sinkt das Plus bis Monatsende wieder auf ${nf(M.gr)} Std. oder weniger, entfällt der Anspruch.</p>`
    + `<div class="ibx io"><small class="inf">${esc(ITEM.set_mehr[2])}</small></div>`;
  $("ampDlg").classList.add("open"); $("ampL").scrollTop = 0;
}, true);
// Sport-Zeile am Tag auf-/zuklappen, ohne den Tag zu öffnen
$("list").addEventListener("click", e => {
  const k = e.target.closest("[data-spk]"); if (!k) return;
  e.stopPropagation(); e.preventDefault();
  const id = k.dataset.spk, box = k.parentNode, auf = !spOffen.has(id);
  if (auf) spOffen.add(id); else spOffen.delete(id);
  box.classList.toggle("auf", auf); k.setAttribute("aria-expanded", auf);
}, true);

// Info-Knöpfe: Erklärtext auf-/zuklappen
document.addEventListener("click", e => { const b = e.target.closest("[data-ib]"); if (!b) return; e.preventDefault(); e.stopPropagation(); const box = b.closest(".klw, .set, .ibx, .msub, .sec"); if (box) { box.classList.toggle("io"); if (box.classList.contains("klw") && box.classList.contains("io")) { const d = box.querySelector(":scope > details"); if (d) d.open = true; } } }, true);
// Ansicht anpassen (👁 in der Monatsleiste): Bereiche je Gerät ein-/ausblenden
const ANS_KEY = "arbeitszeit.ansicht.v1";
const ANS = [["heute", "Heute & nächster Dienst", "Karte ganz oben"], ["ueber", "Überstunden gesamt", "große Zahl mit Monat und Übertrag"], ["mini", "Soll · Ist · Saldo", ""], ["ampel", "Ampel", "Dienstpaare, Resturlaub, F-Tage, Zulagen"], ["url", "Nächster Urlaub", "mit Liste der Urlaube"], ["pt", "Private Termine", "Erinnerung auf der Startseite"], ["hinw", "Hinweise & Termine", ""], ["plan", "Urlaubsplaner-Zeile", "nur wenn freigeschaltet"], ["sport", "Sport im Kalender", "Klappzeile am Tag"], ["weTog", "„Wochenenden zuklappen“-Knopf", ""]];
let ansAus = (() => { try { return new Set(JSON.parse(localStorage.getItem(ANS_KEY)) || []); } catch (e) { return new Set(); } })();
function ansAnwenden() {
  ANS.forEach(([k]) => document.body.classList.toggle("x-" + k, ansAus.has(k)));
  document.body.classList.toggle("x-konto", ["ueber", "mini", "ampel", "url"].every(k => ansAus.has(k)));
}
function ansFuellen() { $("ansL").innerHTML = ANS.map(([k, l, i]) => `<label class="calo"><input type="checkbox" data-ans="${k}"${ansAus.has(k) ? "" : " checked"}><span>${esc(l)}${i ? `<small>${esc(i)}</small>` : ""}</span></label>`).join(""); }
function ansSpeichern() { try { localStorage.setItem(ANS_KEY, JSON.stringify([...ansAus])); } catch (e) {} ansAnwenden(); }
$("ansBtn").onclick = () => { ansFuellen(); $("ansDlg").classList.add("open"); };
$("ansL").addEventListener("change", e => { const i = e.target.closest("[data-ans]"); if (!i) return; if (i.checked) ansAus.delete(i.dataset.ans); else ansAus.add(i.dataset.ans); ansSpeichern(); });
$("ansAll").onclick = () => { ansAus = new Set(); ansSpeichern(); ansFuellen(); };
$("ansOk").onclick = () => $("ansDlg").classList.remove("open");
$("ansDlg").addEventListener("click", e => { if (e.target.id === "ansDlg") $("ansDlg").classList.remove("open"); });
ansAnwenden();
// Kein Heranzoomen per Doppeltipp oder Zwei-Finger-Geste (Thomas-Wunsch, 1.58)
["gesturestart", "gesturechange"].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), {passive: false}));
document.addEventListener("dblclick", e => e.preventDefault(), {passive: false});
// ---------- Hilfen
let tt;
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => el.classList.remove("on"), 2600); }
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { const o = [...document.querySelectorAll(".sheet.open")].pop(); if (o) closeSheet(o.id); }
});

render();
connectDb();

// ---------- 1.97: Sport-Reiter (nur sichtbar, wenn unter ⚙︎ → Extras → Online-Daten Sport angeschaltet ist): Tabellen + Ergebnisse
const SPT_KEY = "arbeitszeit.sporttab.v1";
let SPT = (() => { try { return JSON.parse(localStorage.getItem(SPT_KEY) || "{}"); } catch (e) { return {}; } })(), spTab = null, spLaeuft = false;
const sptSave = () => { try { localStorage.setItem(SPT_KEY, JSON.stringify(SPT)); } catch (e) {} };
const spSaison = (d => d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1)(new Date());
function spTurnier() { const h = new Date(); return TURNIERE.find(([, a, b]) => h >= new Date(new Date(a) - 14 * 864e5) && h <= new Date(+new Date(b) + 14 * 864e5)); }
function spTabs() {
  const T = [];
  SP_LIGEN.forEach(([k, name, kurz]) => { if (spAn(k)) T.push([k, kurz === "Pokal" ? "DFB-Pokal" : kurz === "1. BL" ? "Bundesliga" : kurz === "2. BL" ? "2. Liga" : kurz, name]); });
  if (spAn("tur")) { const t = spTurnier(); if (t) T.push(["tur", t[0], t[0]]); }
  if (setting("set_sp_f1") !== "Nein") T.push(["f1", "Formel 1", "Formel 1"]);
  return T;
}
function spMatches(k) {  // Spiele der laufenden Saison aus dem Sport-Abruf (ONL.sp)
  const sp = ONL.sp || {}; let key = k === "tur" ? "tur/" + (spTurnier() || [""])[0] : k + "/" + spSaison;
  if (!sp[key] && k !== "tur") key = Object.keys(sp).filter(x => x.split("/")[0] === k).sort().pop();
  return sp[key] ? {sc: sp[key].sc, list: sp[key].list || []} : {sc: null, list: []};
}
function spTabelleAusSpielen(list, nurLiga) {
  const T = {};
  list.forEach(([, , t1, t2, res, gr]) => { if (!res || (nurLiga && !/spieltag|liga/i.test(gr || ""))) return; const [a, b] = res.split(":").map(Number); if (isNaN(a) || isNaN(b)) return;
    [[t1, a, b], [t2, b, a]].forEach(([n, g, o]) => { const r = T[n] = T[n] || {n, sp: 0, s: 0, u: 0, nl: 0, g: 0, o: 0}; r.sp++; r.g += g; r.o += o; if (g > o) r.s++; else if (g === o) r.u++; else r.nl++; }); });
  return Object.values(T).map(r => ({...r, pk: r.s * 3 + r.u, d: r.g - r.o})).sort((x, y) => y.pk - x.pk || y.d - x.d || y.g - x.g || x.n.localeCompare(y.n));
}
async function spLaden(k, zwingen) {
  const alt = SPT[k]; if (!zwingen && alt && Date.now() - alt.ts < 10 * 6e4) return;
  const out = {ts: Date.now()};
  if (k === "f1") {
    try { const j = await holJson("https://api.jolpi.ca/ergast/f1/current/driverStandings.json");
      const L = ((((j || {}).MRData || {}).StandingsTable || {}).StandingsLists || [])[0] || {};
      out.saison = L.season; out.runde = L.round;
      out.fahrer = (L.DriverStandings || []).map(x => [x.position || x.positionText, ((x.Driver || {}).givenName || "") + " " + ((x.Driver || {}).familyName || ""), ((x.Constructors || [])[0] || {}).name || "", x.wins, x.points]); } catch (e) { out.err = true; }
    try { const j = await holJson("https://api.jolpi.ca/ergast/f1/current/constructorStandings.json");
      const L = ((((j || {}).MRData || {}).StandingsTable || {}).StandingsLists || [])[0] || {};
      out.teams = (L.ConstructorStandings || []).map(x => [x.position || x.positionText, (x.Constructor || {}).name || "", x.wins, x.points]); } catch (e) { out.err = true; }
  } else if (k !== "dfb") {
    const M = spMatches(k), sc = M.sc || (SP_LIGEN.find(x => x[0] === k) || [, , , [k]])[3][0].replace("{Y}", spSaison);
    const jahr = k === "tur" ? +(spTurnier() || ["", "2026"])[1].slice(0, 4) : spSaison;
    try { const j = await holJson(`https://api.openligadb.de/getbltable/${sc}/${jahr}`);
      if (Array.isArray(j) && j.length) out.tab = j.map((x, i) => ({n: x.teamName || "?", kurz: x.shortName || "", sp: x.matches, s: x.won, u: x.draw, nl: x.lost, g: x.goals, o: x.opponentGoals, d: x.goalDiff, pk: x.points, pl: i + 1})); } catch (e) { out.err = true; }
    if (!out.tab) { const t = spTabelleAusSpielen(M.list, k === "ucl" || k === "uel"); if (t.length) { out.tab = t.map((r, i) => ({...r, pl: i + 1})); out.selbst = true; } }
  }
  if (out.err && alt && !out.tab && !out.fahrer) return;  // alte Daten behalten, wenn nichts kam
  SPT[k] = out; sptSave();
}
function spErgebnisse(k) {
  const L = spMatches(k).list.slice().sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1])); if (!L.length) return "";
  const fertig = L.filter(x => x[4]), offen = L.filter(x => !x[4] && x[0] >= isoD(new Date()));
  const team = setting("set_spteam").toLowerCase().trim(), me = x => team && (x[2] + " " + x[3]).toLowerCase().includes(team);
  const blk = (titel, arr) => arr.length ? `<h4 class="fsub" style="margin-top:12px">${esc(titel)}</h4>` + arr.map(x => `<div class="spm"${me(x) ? ' style="font-weight:700"' : ""}><small>${esc(x[0].slice(8, 10) + "." + x[0].slice(5, 7) + ".")}</small><span>${esc(kurzN(x[2], x[6]) + " – " + kurzN(x[3], x[7]))}</span><b>${esc(x[4] || x[1] || "")}</b></div>`).join("") : "";
  const gL = fertig.length ? fertig[fertig.length - 1][5] : "", gN = offen.length ? offen[0][5] : "";
  const letzt = gL ? fertig.filter(x => x[5] === gL) : [], next = gN ? offen.filter(x => x[5] === gN) : [];
  return blk("Letzte Ergebnisse" + (gL ? " · " + gL : ""), letzt.slice(-18)) + blk("Nächste Spiele" + (gN ? " · " + gN : ""), next.slice(0, 18));
}
function spTabelleHtml(D, k) {
  if (!D || !D.tab || !D.tab.length) return `<p class="note">${k === "dfb" ? "Der DFB-Pokal hat keine Tabelle (K.-o.-Runden)." : "Noch keine Tabelle – bitte oben 🔄 tippen. Ohne Internet bleibt der letzte Stand."}</p>`;
  const team = setting("set_spteam").toLowerCase().trim(), n = D.tab.length;
  const cls = r => (team && r.n.toLowerCase().includes(team) ? "me " : "") + (n < 16 ? "" : k === "bl1" ? (r.pl <= 4 ? "cl" : r.pl >= n - 1 ? "ab" : "") : k === "bl2" ? (r.pl <= 2 ? "cl" : r.pl >= n - 1 ? "ab" : "") : "");
  return `<table class="stb"><thead><tr><th class="p">#</th><th class="n">Verein</th><th class="k">Sp</th><th class="t">Tore</th><th class="k">±</th><th class="pk">Pkt</th></tr></thead><tbody>${D.tab.map(r => `<tr class="${cls(r)}"><td class="p">${r.pl}</td><td class="n">${esc(kurzN(r.n, r.kurz))}</td><td>${r.sp}</td><td>${r.g}:${r.o}</td><td>${r.d > 0 ? "+" : ""}${r.d}</td><td class="pk">${r.pk}</td></tr>`).join("")}</tbody></table>`
    + (D.selbst ? `<p class="note">Tabelle aus den Ergebnissen errechnet (die freie Quelle liefert hier keine fertige Tabelle).</p>` : "")
    + (n < 16 ? "" : k === "bl1" ? `<p class="note">Blau = Plätze 1–4 (Champions League), rot = Plätze ${n - 1}–${n} (Abstieg).</p>` : k === "bl2" ? `<p class="note">Blau = Plätze 1–2 (Aufstieg), rot = Plätze ${n - 1}–${n} (Abstieg).</p>` : "");
}
function fillSport() {
  const T = spTabs(); if (!T.length) { $("spBody").innerHTML = `<p class="note">Kein Sport angeschaltet. Unter ⚙︎ → Extras → Online-Daten auswählen.</p>`; return; }
  if (!T.find(x => x[0] === spTab)) spTab = T[0][0];
  const k = spTab, D = SPT[k], tn = (T.find(x => x[0] === k) || [])[2] || "";
  let h = `<div class="sptab" role="tablist">${T.map(([key, l]) => `<button role="tab" data-spt="${key}" class="${key === k ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
  h += `<div class="sec"><h3 style="display:flex;justify-content:space-between;gap:8px"><span>${esc(tn)}${k !== "f1" ? " " + spSaison + "/" + String(spSaison + 1).slice(2) : D && D.saison ? " " + D.saison : ""}</span><button class="btn ghost small" data-spgo>🔄</button></h3>`;
  if (k === "f1") {
    if (!D || (!D.fahrer && !D.teams)) h += `<p class="note">Noch kein WM-Stand – bitte 🔄 tippen.</p>`;
    else {
      if (D.fahrer && D.fahrer.length) h += `<h4 class="fsub">Fahrer-WM${D.runde ? " · nach Rennen " + esc(D.runde) : ""}</h4><table class="stb"><thead><tr><th class="p">#</th><th class="n">Fahrer</th><th class="n" style="width:30%">Team</th><th class="k">Siege</th><th class="pk" style="width:42px">Pkt</th></tr></thead><tbody>${D.fahrer.map(r => `<tr><td class="p">${esc(r[0])}</td><td class="n">${esc(r[1])}</td><td class="n" style="color:var(--mute)">${esc(r[2])}</td><td>${esc(r[3])}</td><td class="pk">${esc(r[4])}</td></tr>`).join("")}</tbody></table>`;
      if (D.teams && D.teams.length) h += `<h4 class="fsub" style="margin-top:12px">Konstrukteurs-WM</h4><table class="stb"><thead><tr><th class="p">#</th><th class="n">Team</th><th class="k">Siege</th><th class="pk" style="width:42px">Pkt</th></tr></thead><tbody>${D.teams.map(r => `<tr><td class="p">${esc(r[0])}</td><td class="n">${esc(r[1])}</td><td>${esc(r[2])}</td><td class="pk">${esc(r[3])}</td></tr>`).join("")}</tbody></table>`;
    }
  } else h += spTabelleHtml(D, k) + spErgebnisse(k);
  h += `<p class="note" style="margin-top:10px">Stand: ${D && D.ts ? new Date(D.ts).toLocaleString("de-DE", {dateStyle: "short", timeStyle: "short"}) : "noch nie"} · Quelle: ${k === "f1" ? "Jolpica-F1 (frei)" : "OpenLigaDB (frei)"}, ohne Gewähr. Was hier erscheint, stellst du unter ⚙︎ → Extras → Online-Daten ein.</p></div>`;
  $("spBody").innerHTML = h;
}
async function spAktualisieren(zwingen) {
  if (spLaeuft || !navigator.onLine) return; spLaeuft = true; const k = spTab;
  try { await spLaden(k, zwingen); } catch (e) {} finally { spLaeuft = false; }
  if ($("spS").classList.contains("open")) fillSport();
}
function openSport() { fillSport(); openSheet("spS"); $("spBody").scrollTop = 0; spAktualisieren(false); }
document.addEventListener("click", e => { if (e.target.closest("[data-spopen]")) { e.preventDefault(); openSport(); } });
$("spBody").addEventListener("click", e => { const t = e.target.closest("[data-spt]"); if (t) { spTab = t.dataset.spt; fillSport(); spAktualisieren(false); return; }
  if (e.target.closest("[data-spgo]")) { toast("Wird aktualisiert …"); spAktualisieren(true); } });
function spKnopf() {}
setTimeout(onlAuto, 1500);
// 2.00 Barrierefreiheit: Fenster mit Namen für VoiceOver, breite Tabellen per Tastatur scrollbar, iPhone-Textgröße übernehmen
document.querySelectorAll(".sheet, .dlg").forEach((el, i) => {
  if (!el.getAttribute("role")) { el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); }
  const h = el.querySelector("h2, h3, h4, p"); if (h) { if (!h.id) h.id = "dlgh" + i; el.setAttribute("aria-labelledby", h.id); }
});
new MutationObserver(() => document.querySelectorAll(".hs:not([tabindex])").forEach(x => { x.setAttribute("tabindex", "0"); x.setAttribute("role", "region"); x.setAttribute("aria-label", "Tabelle, seitlich scrollbar"); })).observe(document.body, {childList: true, subtree: true});
function iosTextFaktor() {
  try { if (!window.CSS || !CSS.supports("font", "-apple-system-body")) return 1;
    const pr = document.createElement("span"); pr.style.cssText = "font:-apple-system-body;position:absolute;visibility:hidden"; pr.textContent = "x"; document.body.appendChild(pr);
    const px = parseFloat(getComputedStyle(pr).fontSize); pr.remove(); return Math.min(1.35, Math.max(1, px / 17)); } catch (e) { return 1; }
}
function a11yAnwenden() {
  const t = setting("set_a11y_text"), TG = {Normal: 1, "Groß": 1.15, "Sehr groß": 1.3, Riesig: 1.5}, f = TG[t] || (/%/.test(t) ? (parseInt(t, 10) || 100) / 100 : iosTextFaktor());
  document.body.style.zoom = f > 1.01 ? f : ""; document.body.style.setProperty("--z", f > 1.01 ? f : 1);
  const B = document.body.classList;
  B.toggle("a-hc", setting("set_a11y_kontrast") === "Ja"); B.toggle("a-fett", setting("set_a11y_fett") === "Ja");
  B.toggle("a-rm", setting("set_a11y_bewegung") === "Ja"); B.toggle("a-lnk", setting("set_a11y_links") === "Ja"); B.toggle("a-nofer", setting("set_a11y_ferien") === "Ausblenden"); vlSchalten();
}
// ---------- 2.02: Vorlesen in der App (Web Speech, Deutsch) – unabhängig von VoiceOver
let vlAn = false, vlStimme = null;
function vlText(t) {
  return String(t || "").replace(/\s+/g, " ").replace(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g, "$1 bis $2").replace(/[−]\s?/g, "minus ").replace(/(^|\s)\+(\d)/g, "$1plus $2")
    .replace(/\bStd\./g, "Stunden").replace(/€/g, "Euro").replace(/\bDA\b/g, "D A").replace(/\bAD\b/g, "Außendienst").replace(/\bDaA\b/g, "Dienst an der Amtsstelle").replace(/§/g, "Paragraf").replace(/(^|\s)(\d{1,2})\s*(Mo|Di|Mi|Do|Fr|Sa|So)\b/g, (m, a, d, w) => a + d + ". " + {Mo: "Montag", Di: "Dienstag", Mi: "Mittwoch", Do: "Donnerstag", Fr: "Freitag", Sa: "Samstag", So: "Sonntag"}[w] + ",").replace(/[›‹▾✕✔✎ⓘ]/g, "").trim();
}
function vlSprich(t) {
  if (!("speechSynthesis" in window) || !t) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(vlText(t).slice(0, 4000)); u.lang = "de-DE";
  if (!vlStimme) vlStimme = (speechSynthesis.getVoices() || []).find(v => /^de/i.test(v.lang)) || null; if (vlStimme) u.voice = vlStimme;
  u.rate = {Langsam: 0.8, Schnell: 1.25}[setting("set_a11y_tempo")] || 1;
  u.onend = u.onerror = () => { const b = $("vlBtn"); if (b) b.classList.remove("an"); };
  speechSynthesis.speak(u);
}
function vlName(el) {
  const z = el.closest("[aria-label], button, a, summary, .day, .zrow, .set, .kk, .sec, .amp, li, p, h2, h3, h4, td, tr") || el;
  return z.getAttribute("aria-label") || z.innerText || z.textContent || "";
}
function vlAnsicht() {
  const offen = [...document.querySelectorAll(".dlg.open .box, .sheet.open .pn")].pop() || document.querySelector("main") || document.body;
  return [...offen.querySelectorAll("h1, h2, h3, h4, .lbl, b, .big, .t, .zrow, .day, li, p.note:not(.inf), summary, td")].filter(x => x.offsetParent && !x.closest("[aria-hidden=true]") && !x.parentElement.closest(".day, .zrow, summary, li"))
    .map(x => x.getAttribute("aria-label") || x.innerText).filter(Boolean).slice(0, 120).join(". ");
}
function vlSchalten() {
  vlAn = setting("set_a11y_vorlesen") === "Ja" && "speechSynthesis" in window;
  const b = $("vlBtn"); if (b) b.hidden = !vlAn;
  if (!vlAn && "speechSynthesis" in window) speechSynthesis.cancel();
}
document.addEventListener("click", e => {
  if (!vlAn || e.target.closest("#vlBtn")) return;
  const ib = e.target.closest("[data-ib]");
  if (ib) { const box = ib.closest(".klw, .set, .ibx, .msub, .sec"), inf = box && box.querySelector(".inf"); if (inf) { setTimeout(() => vlSprich(inf.textContent), 50); return; } }
  const t = vlName(e.target); if (!t) return;
  document.querySelectorAll(".vl-ziel").forEach(x => x.classList.remove("vl-ziel"));
  vlSprich(t);
}, true);
$("vlBtn").onclick = () => { const b = $("vlBtn");
  if ("speechSynthesis" in window && speechSynthesis.speaking) { speechSynthesis.cancel(); b.classList.remove("an"); return; }
  b.classList.add("an"); vlSprich(vlAnsicht()); };
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => { vlStimme = null; };

// ---------- 2.11: Felder, deren Inhalt nicht in die rechte Spalte passt, bekommen die ganze Breite
const felderCtx = document.createElement("canvas").getContext("2d");
function felderPass() {
  document.querySelectorAll(".set:not(.full) select, .set:not(.full) input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=time]):not([type=range])").forEach(e => {
    if (!e.offsetParent || e.closest(".hs, table")) return; const set = e.closest(".set"); if (!set) return;
    let eng = false;
    if (e.tagName === "SELECT") { const o = e.options[e.selectedIndex]; if (o) { const cs = getComputedStyle(e); felderCtx.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily; eng = felderCtx.measureText(o.text).width > e.clientWidth - 26; } }
    else eng = e.scrollWidth > e.clientWidth + 2;
    if (eng) set.classList.add("full");
  });
}
let felderT = 0; const felderBald = () => { if (!felderT) felderT = requestAnimationFrame(() => { felderT = 0; felderPass(); }); };
document.addEventListener("toggle", felderBald, true); window.addEventListener("resize", felderBald); document.addEventListener("change", felderBald, true); document.addEventListener("click", felderBald, true);
new MutationObserver(felderBald).observe(document.body, {childList: true, subtree: true});
// ---------- 2.08: Anleitung direkt in der App (anleitung.js). BEI JEDER ÄNDERUNG HIER MITPFLEGEN!
const ANLEITUNG = [
  {ic: "🚀", t: "Erster Start", k: "einmal einrichten", p: ["Tippe unten auf **⚙︎**, Reiter **🕒 Dienst**.", "Unter „Arbeitszeit und Stunden“ trägst du Regelzeit, Bundesland und Arbeitszeit in Prozent ein.", "Unter „Persönliche Angaben“ stehen Name und Amtsbezeichnung. Beides erscheint auf den PDFs.", "Wer Zulagen will, richtet „Zulagen“ und unter **🧩 Extras** „Einkommen: Gehalt und Steuer“ ein."]},
  {ic: "🧭", t: "Bedienung", k: "Monat, 👁, ⚙︎ und die Knöpfe unten", p: ["Oben wechselst du mit **‹ ›** den Monat. Ein Tipp auf den Monatsnamen springt direkt zu einem Monat.", "**👁** oben passt die Ansicht an, also welche Karten und Spalten du siehst.", "Unten: **⚙︎** Einstellungen, **Konten** (Überträge), **Jahr** (Jahresübersicht), **Zulagen** und **PDF**."], tipp: "Ein orangefarbenes i neben einem Wert erklärt ihn kurz."},
  {ic: "📝", t: "Dienst eintragen", k: "Tag antippen", p: ["Tippe in der Monatsliste auf einen Tag.", "Trage Dienstbeginn und -ende ein oder wähle eine **Dienstvorlage**. Ein Tipp trägt dann alles ein.", "Für einen geteilten Dienst gibt es **+ Zweiter Dienst**.", "Urlaub, DA, F-Tag oder Krank wählst du am selben Tag als Art aus."], tipp: "Häufige Dienste speicherst du unter ⚙︎ → Dienst → Dienstvorlagen."},
  {ic: "📊", t: "Startseite", k: "Überstunden, Urlaub, Zulagen", p: ["Oben stehen **Heute** und dein nächster Dienst.", "Die große Karte zeigt die **Überstunden gesamt** mit Soll, Ist und Saldo des Monats.", "Darunter: Dienstpaare (Wechseldienst), Resturlaub, F-Tage und Zulagen. Ein Tipp öffnet jeweils die Details.", "**Hinweise & Termine** erinnert z. B. an Schießen, Sport und Einsatztraining."]},
  {ic: "🏦", t: "Konten, Jahr und Zulagen", k: "Überträge und Übersichten", p: ["**Konten** zeigt Überträge aus dem Vormonat und Vorjahr: Überstunden, Nachtstunden und Zusatzurlaub.", "**Jahr** zeigt alle Monate, den Jahreskalender, Urlaub, Zusatzurlaub und F-Tage.", "**Zulagen** rechnet DuZ, die Zulage für wechselnde Zeiten und Tagegeld aus, brutto und netto."]},
  {ic: "📄", t: "PDFs ansehen und teilen", k: "Vorschau, Zoom, Passwort", p: ["Unten **PDF**: Arbeitszeitnachweis, Zulagen, Monatsabrechnung, Jahresübersicht, Zusatzurlaub-Nachweis und Kalenderdateien.", "Jedes PDF öffnet sich zuerst als **Vorschau**. Zoomen geht mit zwei Fingern, per Doppeltipp oder unten − / +.", "Oben **⬆︎ Teilen** fragt: **🔒 mit Passwort verschlüsseln** (AES-256) oder ohne Passwort senden."], tipp: "Das Passwort nie im selben Chat oder in derselben Mail mitschicken, lieber anrufen oder per SMS."},
  {ic: "✉️", t: "PDF-Versand mit Erinnerung", k: "⚙︎ → Extras", p: ["Unter **⚙︎ → 🧩 Extras → PDF-Versand** stellst du ein, welche PDFs du jeden Monat verschickst, an welchem Tag und an welche Adresse.", "Am Stichtag erscheint auf der Startseite „PDFs versenden“. „Jetzt versenden“ erstellt alle auf einmal, auf Wunsch mit einem Passwort für alle."]},
  {ic: "📅", t: "Kalender", k: "Dienste ins iPhone", p: ["Unter **PDF** gibt es die **Kalenderdatei** für den Monat oder das ganze Jahr.", "Antippen und dann „Alle hinzufügen“ übernimmt Dienste, Urlaub, Krank, DA, F-Tage und Termine in den Kalender."]},
  {ic: "📡", t: "Ferien, Feiertage, Sport", k: "⚙︎ → Extras → Online-Daten", p: ["Schulferien und Feiertage deines Bundeslands holt die App auf Wunsch aus dem Internet.", "Fußball und Formel 1 lassen sich einblenden, auf Wunsch nur dein Verein.", "Dabei werden **nie** deine Eingaben gesendet."]},
  {ic: "🎨", t: "Aussehen anpassen", k: "⚙︎ → Barrierefrei → Aussehen", p: ["**Farbbalken:** am Balken ziehen ändert die Akzentfarbe (Orange) bzw. die Hauptfarbe (Marineblau). Oder einen Vorschlag antippen.", "**Ecken:** Rund, Leicht oder Eckig. **Schriftstärke:** Dünn, Normal, Fett. **Schriftart:** Standard, Schmal, Serifen, Rund.", "**↺ Alles auf Standard** stellt das Original wieder her. Textfarben werden automatisch gut lesbar gehalten."]},
  {ic: "♿", t: "Barrierefreiheit", k: "⚙︎ → Barrierefrei", p: ["Textgröße von „Wie iPhone“ bis „Riesig“, hoher Kontrast und weniger Bewegung.", "**Vorlesen**: Antippen liest vor, 🔊 liest die ganze Ansicht."]},
  {ic: "💾", t: "Sicherung", k: "⚙︎ → Extras → Sicherung", p: ["**Sicherung speichern** erzeugt eine Datei mit allen Einträgen. Bewahre sie sicher auf.", "**Sicherung laden** stellt alles wieder her, z. B. auf einem neuen Handy."], tipp: "Ohne Sicherung sind die Einträge weg, wenn du die App oder die Website-Daten löschst."},
  {ic: "🔒", t: "Datenschutz", k: "alles bleibt bei dir", p: ["Deine Eingaben bleiben auf diesem Gerät. Kein Konto, kein Server, kein Tracking.", "Die App ist privat und ohne Betreiber. Du nutzt sie **in eigener Verantwortung**, auch für alles, was du teilst."]}];
document.addEventListener("click", e => { if (e.target.closest("[data-anl]")) { e.preventDefault(); if (window.anleitungZeigen) window.anleitungZeigen(ANLEITUNG, {intro: "Hier findest du alles zur Bedienung. Tippe ein Thema an oder suche oben.", fuss: "Arbeitszeit-App " + APP_VERSION}); } });
// ---------- 2.02: Was ist neu? – erscheint nach einem Update einmal, jederzeit unter ⚙︎
const WAS_NEU = [
  ["2.17", "19.12.2026", ["Startseite: private Termine nur noch aus dem angezeigten Monat – Dezember-Termine verschwinden im Januar (gelöscht wird nichts, sie bleiben am Tag).", "Private Termine: Haken „🔁 Jedes Jahr wiederholen“ – der Termin erscheint jedes Jahr am selben Tag.", "Neu: „Alle privaten Termine“ eines Jahres auf einen Blick (Startseite und Tag-Fenster), Antippen öffnet den Tag."]],
  ["2.16", "18.12.2026", ["Private Termine: neue Art 🏫 „Beweglicher Ferientag / schulfrei“."]],
  ["2.15", "18.12.2026", ["Schulferien geprüft (KMK): Januar bis September 2026 fehlten ganz (Winter-, Oster-, Pfingst- und Sommerferien 2026) – jetzt drin. Neu auch das Schuljahr 2028/29.", "Schuljahre 2026/27 und 2027/28 stimmen mit der KMK überein, z. B. Rheinland-Pfalz Weihnachtsferien 23.12.2026–08.01.2027."]],
  ["2.14", "18.12.2026", ["Neu: 🔄 „Übertrag Vorjahr“ – alle Stände vom 31.12. in einem Fenster eintragen: Überstunden, Resturlaub, Zusatzurlaub, Nachtstunden (Zulage und Zusatzurlaub) und F-Tage.", "Zu finden ganz oben unter ⚙︎ → Dienst, in „Konten“ und im Dezember/Januar bei den Hinweisen. Leer lassen = die App rechnet selbst aus dem Vorjahr."]],
  ["2.13", "18.12.2026", ["Neu: ⚙︎ → Barrierefrei → 🎨 Aussehen – Farbbalken für Akzent- und Hauptfarbe, Ecken rund/leicht/eckig, Schrift dünn/normal/fett und Schriftart (Schmal, Serifen, Rund). Textfarben bleiben immer gut lesbar.", "Alte Verweise auf eine frühere Vorlage aus den Einstellungen entfernt."]],
  ["2.12", "18.12.2026", ["DuZ und alle Beträge werden kaufmännisch gerundet (ab 0,5 Cent aufwärts). 7,5 Std. × 3,15 € = 23,63 € – wie auf der Bezügemitteilung, der 1 Cent fehlt nicht mehr.", "DuZ je Lohnart (Sonntag/Feiertag, Samstag, Nacht) gerundet und dann zusammengezählt, wie die Bezügestelle rechnet.", "Monatsabrechnung (Gehalt + Zulagen): die DuZ kommt einen Monat später – die Februar-Abrechnung enthält die DuZ aus Januar. Umstellbar unter ⚙︎ Einkommen → „DuZ in der Monatsabrechnung“.", "„Länger gemacht“ jetzt in 0,25-Std.-Schritten.", "Beim Start springt die App zum heutigen Tag."]],
  ["2.11", "14.12.2026", ["Felder, deren Inhalt nicht passt, nehmen automatisch die ganze Breite – nichts mehr abgeschnitten.", "Startseite: Kartenbeschriftungen brechen um statt mit … zu enden."]],
  ["2.10", "14.12.2026", ["⚙︎ Einstellungen: oben neuer Reiter 📖 Anleitung – ein Tipp öffnet sie direkt.", "Sicherung ist jetzt eine Karte im Reiter 🧩 Extras, „Was ist neu?“ ebenfalls dort ganz unten.", "„Barrierefrei“ bricht im Reiter nicht mehr mitten im Wort um."]],
  ["2.09", "14.12.2026", ["PDF-Menü: Haken „Name, Ort und Datum eintragen“. Aus = PDF ohne Namen, Name, Ort und Datum sind leere Felder, die man in jedem PDF-Programm oder von Hand ausfüllen kann.", "Arbeitszeitnachweis: Inhalt wählbar (Kennzahlen, Zulagen, Überstunden und Überträge, Urlaub, Nacht und Wechseldienst, Termine). Die Zeittabelle ist immer dabei.", "Neues Feld ⚙︎ → Persönliche Angaben → Ort (für „Ort, Datum“ unter der Unterschrift)."]],
  ["2.08", "14.12.2026", ["Neu: 📖 Anleitung direkt in der App – ⚙︎ oben neben „Was ist neu?“, mit Suche.", "Datenschutz: private App ohne Betreiber, Nutzung in eigener Verantwortung."]],
  ["2.07", "14.12.2026", ["Zulagen-PDF: lange Bezeichnungen brechen jetzt sauber um statt winzig zu werden.", "Nachweis Zusatzurlaub: Datum, Name und Amtsbezeichnung stehen schon in deinem Unterschriftsfeld."]],
  ["2.06", "14.12.2026", ["PDF-Vorschau zoomen: zwei Finger spreizen, doppelt tippen oder unten − / +."]],
  ["2.05", "14.12.2026", ["Vor dem Teilen fragt die App: mit Passwort verschlüsseln (AES-256) oder ohne – wichtig bei persönlichen Daten.", "Das Passwort nie im selben Chat oder in derselben Mail mitschicken – lieber anrufen oder per SMS."]],
  ["2.04", "14.12.2026", ["PDFs öffnen sich zuerst als Vorschau in der App. Oben „Teilen“ schickt sie dann per Mail, WhatsApp usw."]],
  ["2.03", "14.12.2026", ["Einstellungen aufgeräumt: alle vier Reiter in einer Zeile mit Symbol.", "Barrierefreiheit und Sicherung zeigen ihren Inhalt direkt, ohne extra Karte.", "„alle auf / alle zu“ nur noch, wo es mehrere Bereiche gibt."]],
  ["2.02", "14.12.2026", ["Vorlesen direkt in der App: ⚙︎ → Barrierefreiheit → Vorlesen. Antippen liest vor, der 🔊-Knopf liest die ganze Ansicht.", "Textgröße mit Namen: Wie iPhone, Normal, Groß, Sehr groß, Riesig.", "Dieses Fenster „Was ist neu?“ – jederzeit wieder unter ⚙︎ oben neben der Version."]],
  ["2.01", "14.12.2026", ["Neuer Reiter ⚙︎ → Barrierefreiheit: Textgröße, hoher Kontrast, fette Schrift, Bewegung reduzieren, Links unterstreichen, Ferien-Schrift.", "Anleitung zu VoiceOver und den iPhone-Bedienungshilfen."]],
  ["2.00", "14.12.2026", ["Barrierefreiheit: Zoomen mit zwei Fingern, iPhone-Textgröße, VoiceOver liest Jahreskalender und Fensternamen, kräftigere Kontraste, größere Tippflächen."]],
  ["1.99", "14.12.2026", ["Sportergebnisse jetzt unter „Jahr“ (statt eigenem Knopf unten).", "Ferien-Wasserzeichen dezenter, Leiste aufgeräumt."]],
  ["1.98", "14.12.2026", ["Der heutige Tag hat immer einen orangen Rahmen – auch bei Urlaub, DA und F – und wandert nach Mitternacht mit."]],
  ["1.97", "14.12.2026", ["Sport-Tabellen: Bundesliga, 2. Liga, CL/EL, Formel-1-WM (nur wenn Sport unter Extras an ist)."]],
  ["1.96", "14.12.2026", ["Jahr, Zulagen und Konten: Abschnitte zum Aufklappen mit ⓘ-Erklärung."]],
  ["1.94", "14.12.2026", ["Jahreskalender: jeder Tag farbig nach Art, mit Legende und Summen – im Jahr und als Seite 2 im Jahres-PDF."]],
  ["1.93", "13.12.2026", ["PDF-Versand mit Erinnerung (⚙︎ → Extras), Standard aus."]],
  ["1.89", "13.12.2026", ["Datumssuche unter dem Kalender: Datum eingeben, Tag sehen oder öffnen."]]];
const WN_KEY = "arbeitszeit.wasneu.v1", vNum = v => String(v).split(".").map(Number).reduce((a, x) => a * 1000 + x, 0);
function wnZeigen(ab) {
  const L = WAS_NEU.filter(([v]) => ab == null || vNum(v) > vNum(ab));
  if (!L.length) return false;
  $("wnT").textContent = ab == null ? "Was ist neu? (letzte Versionen)" : "Neu seit deinem letzten Besuch";
  $("wnL").innerHTML = L.map(([v, d, P]) => `<div class="wnv"><b>Version ${esc(v)} <small>· ${esc(d)}</small></b><ul>${P.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("");
  $("wnDlg").classList.add("open"); return true;
}
$("wnOk").onclick = () => { $("wnDlg").classList.remove("open"); try { localStorage.setItem(WN_KEY, APP_VERSION.replace(/^Version\s*/, "")); } catch (e) {} };
document.addEventListener("click", e => { if (e.target.closest("[data-wasneu]")) { e.preventDefault(); wnZeigen(null); } });
document.addEventListener("click", e => { const b = e.target.closest("[data-uvopen]"); if (b) { e.preventDefault(); jwOeffnen(+b.dataset.uvopen || new Date().getFullYear()); } });
setTimeout(() => {
  let alt = null; try { alt = localStorage.getItem(WN_KEY); } catch (e) {}
  const jetzt = APP_VERSION.replace(/^Version\s*/, "");
  if (!alt) { try { localStorage.setItem(WN_KEY, jetzt); } catch (e) {} return; }  // Erststart: nicht stören
  if (alt !== jetzt && !$("dsDlg").classList.contains("open")) wnZeigen(alt);
}, 1200);
function a11yHtml() {
  return `<div class="a11yh"><h4 class="fsub" style="margin-top:12px">VoiceOver und iPhone-Bedienungshilfen</h4>
    <p class="note" style="margin:0 0 6px">VoiceOver, Zoom, Farbfilter usw. sind Einstellungen des iPhones. Eine Web-App darf sie aus Sicherheitsgründen weder ein- noch ausschalten. So geht es am iPhone:</p>
    <ul class="note" style="margin:0 0 6px;padding-left:18px">
      <li><b>VoiceOver an/aus:</b> Einstellungen → Bedienungshilfen → VoiceOver. Schneller: dreimal die Seitentaste drücken, wenn unter Bedienungshilfen → Kurzbefehl „VoiceOver“ gewählt ist. Oder Siri: „VoiceOver ein“.</li>
      <li><b>Mit VoiceOver bedienen:</b> einmal tippen = vorlesen, doppelt tippen = auslösen, mit drei Fingern wischen = blättern.</li>
      <li><b>Größere Schrift fürs ganze iPhone:</b> Bedienungshilfen → Anzeige & Textgröße → Größerer Text. Die App übernimmt das, wenn oben „Wie iPhone“ gewählt ist.</li>
      <li><b>Kontrast erhöhen / Farbfilter:</b> Bedienungshilfen → Anzeige & Textgröße.</li>
      <li><b>Zoom:</b> In der App mit zwei Fingern vergrößern, oder Bedienungshilfen → Zoom.</li></ul>
    <p class="note" style="margin:0">Die Schalter oben gelten nur für diese App und dieses Konto.</p></div>`;
}
a11yAnwenden();
// 1.98: Rahmen um „heute“ wandert mit – auch wenn die App über Mitternacht offen bleibt oder aus dem Hintergrund zurückkommt
let heuteKey = isoD(new Date());
const heuteCheck = () => { const k = isoD(new Date()); if (k !== heuteKey) { heuteKey = k; memo.clear(); render(); } };
setInterval(heuteCheck, 60000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") heuteCheck(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(onlAuto, 800); });
// 2.12: Beim Start (und wenn die App nach längerer Pause wieder nach vorne kommt) zum heutigen Tag springen
function zuHeute() {
  if (document.querySelector(".sheet.open, .dlg.open")) return;
  const h = new Date(); if (cur.y !== h.getFullYear() || cur.m !== h.getMonth() + 1) { cur = {y: h.getFullYear(), m: h.getMonth() + 1}; render(); }
  const el = document.querySelector("#list .day.today"); if (el) el.scrollIntoView({block: "center"});
}
setTimeout(zuHeute, 250);
let wegSeit = 0;
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") wegSeit = Date.now(); else if (wegSeit && Date.now() - wegSeit > 10 * 60000) setTimeout(zuHeute, 150); });
(async () => { try { if (window.claude && window.claude.use) downloads = await window.claude.use("downloads"); } catch (e) {} })();
if ("serviceWorker" in navigator && !window.claude) { try { navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(r => r.update()).catch(() => {}); } catch (e) {} }
}
