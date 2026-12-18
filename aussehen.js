// Aussehen: Farben (Farbbalken), Ecken, Schriftstärke, Schriftart – gleiche Datei in Pensionsrechner und Arbeitszeit-App.
// Einbinden im <head>: <script src="aussehen.js" data-key="name"></script>  → wirkt sofort, ohne Flackern.
// Einstellungen: window.aussehen.html() liefert die Bedienelemente; Klicks/Ziehen werden hier selbst verarbeitet.
// Textfarben werden so hell/dunkel gerechnet, dass der Kontrast (WCAG AA, 4,5 : 1) immer erfüllt ist.
(function () {
  "use strict";
  const sc = document.currentScript, KEY = "aussehen." + ((sc && sc.dataset.key) || "app");
  const STD = {akzent: null, haupt: null, ecken: "rund", staerke: "normal", art: "standard"};
  const AKZ = [["Orange", 25, 79], ["Rot", 356, 72], ["Pink", 330, 70], ["Lila", 275, 55], ["Blau", 205, 75], ["Türkis", 178, 60], ["Grün", 140, 50], ["Gelb", 45, 85]];
  const HPT = [["Marine", 218, 53], ["Petrol", 192, 60], ["Tanne", 155, 45], ["Bordeaux", 345, 55], ["Violett", 265, 40], ["Graphit", 220, 10], ["Braun", 25, 35]];
  const ECK = [["rund", "Rund"], ["leicht", "Leicht"], ["eckig", "Eckig"]];
  const STK = [["duenn", "Dünn"], ["normal", "Normal"], ["fett", "Fett"]];
  const ART = [["standard", "Standard"], ["schmal", "Schmal"], ["serif", "Serifen"], ["rund", "Rund"]];
  let A = laden();

  function laden() { try { return Object.assign({}, STD, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { return Object.assign({}, STD); } }
  function speichern() { try { localStorage.setItem(KEY, JSON.stringify(A)); } catch (e) { /* privat-Modus */ } }

  // ---------- Farbrechnung
  function hsl(h, s, l) { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)].map(x => Math.round(x * 255)); }
  function hex(c) { return "#" + c.map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase(); }
  function lum(c) { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  function kontrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function rgb(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
  // Helligkeit l so lange verschieben (schritt −/+), bis der Kontrast gegen alle Hintergründe reicht
  function passend(h, s, l, schritt, gegen, min) { for (let i = 0; i < 100; i++) { const c = hsl(h, s, l); if (gegen.every(g => kontrast(c, rgb(g)) >= min)) return hex(c); l += schritt; if (l <= 2 || l >= 98) break; } return hex(hsl(h, s, l)); }
  const W = "#FFFFFF", BGL = "#EEF1F6", CARD_D = "#141E33", BG_D = "#0B1220";

  function farbVars() {
    const v = [];
    if (A.akzent) {
      const {h, s} = A.akzent, bgL = hex(hsl(h, Math.min(90, s + 8), 90)), bgD = hex(hsl(h, Math.max(30, s - 27), 19));
      // --acc nie heller (kontrastärmer zu Weiß) als das Standard-Orange
      v.push(["--acc", passend(h, s, 57, -1, [W], 2.7)], ["--accbg", `light-dark(${bgL},${bgD})`],
        ["--accT", `light-dark(${passend(h, Math.min(90, s + 7), 34, -1, [W, BGL, bgL], 4.6)},${passend(h, Math.min(90, s + 5), 69, 1, [CARD_D, BG_D, bgD], 4.6)})`],
        ["--accBig", `light-dark(${passend(h, s, 45, -1, [W, BGL], 3.1)},${passend(h, Math.min(90, s + 5), 69, 1, [CARD_D, BG_D], 4.6)})`],
        ["--ftb", hex(hsl(h, s, 74))], ["--ft", `light-dark(${bgL},${bgD})`]);
    }
    if (A.haupt) {
      const {h, s} = A.haupt, navy = passend(h, s, 26, -1, [W], 7);
      v.push(["--navy", navy], ["--chipOn", navy],
        ["--navy2", `light-dark(${passend(h, Math.max(s, 8), 39, -1, [W, BGL], 4.6)},${passend(h, Math.min(80, s + 17), 70, 1, [CARD_D, BG_D], 4.6)})`]);
    }
    return v;
  }

  function anwenden() {
    const r = document.documentElement;
    let st = document.getElementById("ausStyle");
    if (!st) { st = document.createElement("style"); st.id = "ausStyle"; (document.head || r).appendChild(st); }
    const v = farbVars();
    st.textContent = (v.length ? ":root{" + v.map(([k, x]) => k + ":" + x).join(";") + "}" : "") + CSS;
    r.dataset.ecken = A.ecken; r.dataset.staerke = A.staerke; r.dataset.schriftart = A.art;
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = A.haupt ? passend(A.haupt.h, A.haupt.s, 26, -1, ["#FFFFFF"], 7) : "#1F3864";
  }

  const CSS = `
html[data-ecken=leicht] *:not(.ausHue),html[data-ecken=leicht] *::before,html[data-ecken=leicht] *::after{border-radius:4px!important}
html[data-ecken=eckig] *:not(.ausHue),html[data-ecken=eckig] *::before,html[data-ecken=eckig] *::after{border-radius:0!important}
html[data-staerke=duenn] body{font-weight:300}html[data-staerke=duenn] b,html[data-staerke=duenn] strong,html[data-staerke=duenn] h1,html[data-staerke=duenn] h2,html[data-staerke=duenn] h3,html[data-staerke=duenn] h4{font-weight:600}
html[data-staerke=fett] body{font-weight:600}html[data-staerke=fett] b,html[data-staerke=fett] strong,html[data-staerke=fett] h1,html[data-staerke=fett] h2,html[data-staerke=fett] h3,html[data-staerke=fett] h4{font-weight:800}
html[data-schriftart=schmal] body{font-family:"Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif-condensed,sans-serif;font-stretch:condensed}
html[data-schriftart=serif] body{font-family:Georgia,"Iowan Old Style","Times New Roman",serif}
html[data-schriftart=rund] body{font-family:"Avenir Next","Nunito","Varela Round","Segoe UI",system-ui,sans-serif}
html[data-staerke]:not([data-staerke=normal]) :is(button,input,select,textarea),html[data-schriftart]:not([data-schriftart=standard]) :is(button,input,select,textarea){font-family:inherit;font-stretch:inherit}
.aus{display:grid;gap:14px}
.aus .ausG{display:grid;gap:7px}
.aus .ausK{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-weight:600}
.aus .ausK small{font-weight:400;color:var(--mute);font-size:.85em}
.aus .ausHue{-webkit-appearance:none;appearance:none;width:100%;height:30px;border-radius:15px;border:1px solid var(--line);margin:0;cursor:pointer;
  background:linear-gradient(90deg,hsl(0 75% 55%),hsl(45 85% 55%),hsl(90 60% 45%),hsl(140 55% 42%),hsl(180 60% 42%),hsl(220 65% 50%),hsl(275 55% 55%),hsl(320 65% 55%),hsl(360 75% 55%))}
.aus .ausHue.h{background:linear-gradient(90deg,hsl(0 55% 26%),hsl(45 55% 26%),hsl(90 55% 26%),hsl(140 55% 26%),hsl(180 55% 26%),hsl(220 55% 26%),hsl(275 55% 26%),hsl(320 55% 26%),hsl(360 55% 26%))}
.aus .ausHue::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:30px;border-radius:50%;background:#fff;border:3px solid #152238;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.aus .ausHue::-moz-range-thumb{width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid #152238}
.aus .ausHue:focus-visible{outline:3px solid var(--navy2);outline-offset:2px}
.aus .ausP{display:flex;flex-wrap:wrap;gap:7px}
.aus .ausP button{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:5px 11px 5px 6px;border-radius:18px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:.9em;cursor:pointer}
.aus .ausP button i{width:22px;height:22px;border-radius:50%;flex:none;border:1px solid rgba(0,0,0,.25)}
.aus .ausP button[aria-pressed=true]{border:2px solid var(--ink);font-weight:700}
.aus .ausS{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.aus .ausS button{min-height:40px;border:0;border-left:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:.92em;cursor:pointer;padding:4px 6px}
.aus .ausS button:first-child{border-left:0}
.aus .ausS button[aria-pressed=true]{background:var(--navy);color:#fff;font-weight:700}
.aus .ausV{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--bg)}
.aus .ausV .vb{background:var(--navy);color:#fff;border-radius:10px;padding:8px 12px;font-weight:700}
.aus .ausV .vc{border:2px solid var(--acc);border-radius:10px;padding:6px 10px;color:var(--accT);font-weight:700;background:var(--accbg)}
.aus .ausV .vt{color:var(--navy2);font-weight:700}
.aus .ausR{justify-self:start;min-height:40px;padding:6px 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;cursor:pointer}
`;

  // ---------- Bedienelemente
  const name = (h, s) => s < 15 ? "Grau" : h < 15 || h >= 345 ? "Rot" : h < 40 ? "Orange" : h < 65 ? "Gelb" : h < 160 ? "Grün" : h < 195 ? "Türkis" : h < 250 ? "Blau" : h < 290 ? "Lila" : "Pink";
  function esc(t) { return String(t).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]); }
  function farbe(k, titel, liste, std) {
    const cur = A[k] || {h: std[1], s: std[2]}, aktiv = p => A[k] ? A[k].h === p[1] && A[k].s === p[2] : p === std;
    return `<div class="ausG"><div class="ausK"><span id="ausL-${k}">${titel}</span><small id="ausN-${k}">${A[k] ? (liste.find(aktiv) || [name(cur.h, cur.s) + " (eigene)"])[0] : "Standard: " + std[0]}</small></div>
      <input type="range" class="ausHue${k === "haupt" ? " h" : ""}" min="0" max="359" step="1" value="${cur.h}" data-aus-hue="${k}" aria-labelledby="ausL-${k}" aria-valuetext="${esc(name(cur.h, cur.s))}">
      <div class="ausP" role="group" aria-label="${titel}: Vorschläge">${liste.map(p => `<button type="button" data-aus-p="${k}|${p[1]}|${p[2]}" aria-pressed="${aktiv(p)}"><i style="background:${hex(hsl(p[1], p[2], k === "haupt" ? 26 : 57))}" aria-hidden="true"></i>${p[0]}${p === std ? " (Standard)" : ""}</button>`).join("")}</div></div>`;
  }
  function seg(k, titel, liste) {
    return `<div class="ausG"><div class="ausK"><span id="ausL-${k}">${titel}</span></div><div class="ausS" role="group" aria-labelledby="ausL-${k}">${liste.map(([v, l]) => `<button type="button" data-aus-s="${k}|${v}" aria-pressed="${A[k] === v}">${l}</button>`).join("")}</div></div>`;
  }
  function html() {
    return `<div class="aus" id="ausBox">${farbe("akzent", "Akzentfarbe (Knöpfe, Hinweise)", AKZ, AKZ[0])}${farbe("haupt", "Hauptfarbe (Kopf, Knöpfe)", HPT, HPT[0])}${seg("ecken", "Ecken", ECK)}${seg("staerke", "Schriftstärke", STK)}${seg("art", "Schriftart", ART)}
      <div class="ausV" aria-label="Vorschau"><span class="vb">Knopf</span><span class="vc">Hinweis</span><span class="vt">Überschrift</span></div>
      <button type="button" class="ausR" data-aus-reset>↺ Alles auf Standard</button></div>`;
  }
  function neuZeichnen() { const b = document.getElementById("ausBox"); if (!b) return; const f = document.activeElement && document.activeElement.closest && document.activeElement.closest("#ausBox") ? [...b.querySelectorAll("input,button")].indexOf(document.activeElement) : -1; b.outerHTML = html(); if (f >= 0) { const n = document.getElementById("ausBox").querySelectorAll("input,button")[f]; if (n) n.focus(); } }
  function setze(fn, zeichnen) { fn(); speichern(); anwenden(); if (zeichnen) neuZeichnen(); document.dispatchEvent(new CustomEvent("aussehen")); }

  document.addEventListener("input", e => {
    const r = e.target.closest && e.target.closest("[data-aus-hue]"); if (!r) return;
    const k = r.dataset.ausHue, alt = A[k], s = alt ? alt.s : (k === "haupt" ? HPT[0][2] : AKZ[0][2]), h = +r.value;
    setze(() => { A[k] = {h, s: k === "haupt" && s < 15 ? 45 : s}; });
    r.setAttribute("aria-valuetext", name(h, A[k].s)); const n = document.getElementById("ausN-" + k); if (n) n.textContent = name(h, A[k].s) + " (eigene)";
    r.closest(".ausG").querySelectorAll("[data-aus-p]").forEach(b => b.setAttribute("aria-pressed", "false"));
  });
  document.addEventListener("change", e => { if (e.target.closest && e.target.closest("[data-aus-hue]")) neuZeichnen(); });
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-aus-p], [data-aus-s], [data-aus-reset]"); if (!t) return;
    e.preventDefault();
    if (t.dataset.ausReset !== undefined) return setze(() => { A = Object.assign({}, STD); }, true);
    if (t.dataset.ausP) { const [k, h, s] = t.dataset.ausP.split("|"), std = (k === "haupt" ? HPT : AKZ)[0]; return setze(() => { A[k] = +h === std[1] && +s === std[2] ? null : {h: +h, s: +s}; }, true); }
    const [k, v] = t.dataset.ausS.split("|"); setze(() => { A[k] = v; }, true);
  });

  window.aussehen = {html, anwenden, get: () => Object.assign({}, A), set: o => setze(() => { A = Object.assign({}, STD, o || {}); }, true)};
  anwenden();
})();
