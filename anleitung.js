/* anleitung.js – Anleitung direkt in der App (beide Apps gleich). Inhalt steht in app.js (const ANLEITUNG)
   und wird bei jeder Änderung dort mitgepflegt: [{ic, t, k (Kurzinfo), p: [Schritte], tipp}] */
(function (G) {
  "use strict";
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); // **fett**
  const CSS = `.anl{position:fixed;inset:0;z-index:250;background:var(--bg,#EEF1F6);color:var(--ink,#152238);display:flex;flex-direction:column}
.anl .anlH{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top) + 8px) 10px 8px;background:#1F3864;color:#fff}
.anl .anlH h2{flex:1;margin:0;font-size:calc(18*var(--u,1px));text-align:center}
.anl .anlH button{min-width:44px;min-height:44px;border:0;border-radius:12px;background:rgba(255,255,255,.15);color:#fff;font-size:calc(17*var(--u,1px));font-weight:700;cursor:pointer;font-family:inherit}
.anl .anlB{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 12px calc(env(safe-area-inset-bottom) + 24px)}
.anl .anlW{max-width:760px;margin:0 auto}
.anl input[type=search]{width:100%;box-sizing:border-box;min-height:46px;border:1.5px solid var(--line,#C7D0DE);border-radius:12px;padding:0 12px;font-size:max(16px,calc(16*var(--u,1px)));background:var(--card,#fff);color:inherit;margin:0 0 10px}
.anl,.anl *{letter-spacing:normal}.anl summary,.anl ol,.anl li,.anl p{font-weight:400}.anl details{background:var(--card,#fff);border-radius:16px;margin:0 0 10px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.anl summary{display:flex;align-items:center;gap:12px;padding:12px 14px;cursor:pointer;list-style:none;min-height:44px}
.anl summary::-webkit-details-marker{display:none}
.anl summary .anlIc{font-size:calc(22*var(--u,1px));width:40px;height:40px;border-radius:10px;background:var(--hl,#EEF2F8);display:flex;align-items:center;justify-content:center;flex:none}
.anl summary b{display:block;font-size:calc(16*var(--u,1px))}.anl summary small{display:block;color:var(--mute,#536077);font-size:calc(13*var(--u,1px))}
.anl summary::after{content:"›";margin-left:auto;font-size:22px;color:var(--mute,#536077);transition:transform .2s}.anl details[open] summary::after{transform:rotate(90deg)}
.anl ol{margin:0;padding:0 16px 6px 40px;line-height:1.5;font-size:calc(15*var(--u,1px))}.anl li{margin:0 0 6px}
.anl .anlTp{margin:4px 14px 14px;padding:10px 12px;border-radius:12px;background:var(--accbg,#FCE4D2);font-size:calc(14*var(--u,1px));line-height:1.45}
.anl .anlL{text-align:center;color:var(--mute,#536077);margin:20px 0}
.anl button:focus-visible,.anl summary:focus-visible,.anl input:focus-visible{outline:3px solid #E8833A;outline-offset:2px}
@media (prefers-reduced-motion:reduce){.anl summary::after{transition:none}}`;
  function zeigen(kapitel, opt) {
    opt = opt || {};
    if (!document.getElementById("anlCss")) { const st = document.createElement("style"); st.id = "anlCss"; st.textContent = CSS; document.head.appendChild(st); }
    const alt = document.querySelector(".anl"); if (alt) alt.remove();
    const vorher = document.activeElement, d = document.createElement("div");
    d.className = "anl"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "anlT");
    d.innerHTML = `<div class="anlH"><button type="button" data-z aria-label="Anleitung schließen">✕</button><h2 id="anlT" tabindex="-1">📖 Anleitung</h2><span style="width:44px"></span></div>
<div class="anlB"><div class="anlW">${opt.intro ? `<p style="margin:0 0 10px;line-height:1.45">${md(opt.intro)}</p>` : ""}<input type="search" placeholder="Suchen, z. B. PDF, Urlaub, Passwort" aria-label="Anleitung durchsuchen">
<div data-l>${kapitel.map((k, i) => `<details data-i="${i}"><summary><span class="anlIc" aria-hidden="true">${k.ic}</span><span><b>${esc(k.t)}</b>${k.k ? `<small>${esc(k.k)}</small>` : ""}</span></summary><ol>${k.p.map(x => `<li>${md(x)}</li>`).join("")}</ol>${k.tipp ? `<div class="anlTp">💡 ${md(k.tipp)}</div>` : ""}</details>`).join("")}</div>
<p class="anlL" hidden>Nichts gefunden.</p>${opt.fuss ? `<p style="color:var(--mute,#536077);font-size:13px;text-align:center;margin:16px 0 0">${esc(opt.fuss)}</p>` : ""}</div></div>`;
    document.body.appendChild(d); document.documentElement.style.overflow = "hidden";
    const zu = () => { d.remove(); document.documentElement.style.overflow = ""; window.removeEventListener("keydown", taste, true); try { vorher && vorher.focus && vorher.focus(); } catch (e) {} };
    const taste = e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); zu(); return; }
      if (e.key === "Tab") { const f = [...d.querySelectorAll("button,input,summary,a")].filter(x => x.offsetParent !== null); if (!f.length) return; e.preventDefault(); e.stopImmediatePropagation(); const i = f.indexOf(document.activeElement); f[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
    };
    window.addEventListener("keydown", taste, true);
    d.querySelector("[data-z]").onclick = zu;
    const such = d.querySelector("input[type=search]"), leer = d.querySelector(".anlL");
    such.addEventListener("input", () => {
      const q = such.value.trim().toLowerCase(); let n = 0;
      d.querySelectorAll("details").forEach(el => { const k = kapitel[+el.dataset.i], txt = (k.t + " " + (k.k || "") + " " + k.p.join(" ") + " " + (k.tipp || "")).toLowerCase(), ok = !q || txt.includes(q); el.hidden = !ok; el.open = !!q && ok; if (ok) n++; });
      leer.hidden = n > 0;
    });
    setTimeout(() => { try { d.querySelector("#anlT").focus(); } catch (e) {} }, 50);
    return {zu};
  }
  G.anleitungZeigen = zeigen;
})(window);
