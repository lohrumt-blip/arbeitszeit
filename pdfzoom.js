/* pdfzoom.js – Zoomen in der PDF-Vorschau (beide Apps gleich):
   zwei Finger spreizen, doppelt tippen, Knöpfe − / +, Strg+Mausrad, Tasten + / − / 0. */
(function (G) {
  "use strict";
  const CSS = `.pvb canvas{touch-action:pan-x pan-y}
.pvz{position:absolute;right:12px;bottom:calc(env(safe-area-inset-bottom) + 14px);display:flex;align-items:center;gap:2px;background:#1F3864;color:#fff;border-radius:999px;padding:4px;box-shadow:0 4px 16px rgba(0,0,0,.35);z-index:2}
.pvz button{width:44px;height:44px;border:0;border-radius:50%;background:transparent;color:#fff;font-size:24px;font-weight:700;line-height:1;cursor:pointer;font-family:inherit}
.pvz button:disabled{opacity:.4}.pvz button:focus-visible{outline:3px solid #E8833A;outline-offset:1px}
.pvz output{min-width:56px;text-align:center;font-weight:700;font-size:15px}`;
  const MIN = 1, MAX = 4;
  function an(body) {
    if (!document.getElementById("pvzCss")) { const st = document.createElement("style"); st.id = "pvzCss"; st.textContent = CSS; document.head.appendChild(st); }
    const huelle = body.parentNode; if (getComputedStyle(huelle).position === "static") huelle.style.position = "fixed";
    let bar = huelle.querySelector(".pvz");
    if (!bar) {
      bar = document.createElement("div"); bar.className = "pvz"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Zoom");
      bar.innerHTML = `<button type="button" data-z="-" aria-label="Verkleinern">−</button><output aria-live="polite">100 %</output><button type="button" data-z="+" aria-label="Vergrößern">+</button>`;
      huelle.appendChild(bar);
    }
    const out = bar.querySelector("output"), minus = bar.querySelector("[data-z='-']"), plus = bar.querySelector("[data-z='+']");
    let z = 1;
    const cvs = () => body.querySelectorAll("canvas");
    function setz(nz, cx, cy) {
      nz = Math.min(MAX, Math.max(MIN, Math.round(nz * 100) / 100)); if (nz === z) return;
      const r = body.getBoundingClientRect(); if (cx == null) { cx = r.width / 2; cy = r.height / 2; } else { cx -= r.left; cy -= r.top; }
      const px = (body.scrollLeft + cx) / z, py = (body.scrollTop + cy) / z;
      z = nz;
      cvs().forEach(c => { c.style.width = Math.round(c.dataset.w * z) + "px"; c.style.maxWidth = z > 1 ? "none" : ""; });
      body.style.alignItems = z > 1 ? "flex-start" : "";
      body.scrollLeft = Math.max(0, px * z - cx); body.scrollTop = Math.max(0, py * z - cy);
      out.textContent = Math.round(z * 100) + " %"; minus.disabled = z <= MIN; plus.disabled = z >= MAX;
    }
    function reset() { z = 2; setz(1); out.textContent = "100 %"; minus.disabled = true; plus.disabled = false; }
    body._pvz = {setz, reset, get z() { return z; }};
    minus.onclick = () => setz(z <= 1.5 ? 1 : z - 0.5);
    plus.onclick = () => setz(z + 0.5);
    if (!body._pvzAn) {
      body._pvzAn = true;
      let p0 = null, letzt = 0;
      const abst = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      body.addEventListener("touchstart", e => { if (e.touches.length === 2) { p0 = {d: abst(e.touches), z: body._pvz.z}; e.preventDefault(); } }, {passive: false});
      body.addEventListener("touchmove", e => {
        if (p0 && e.touches.length === 2) { e.preventDefault(); const t = e.touches; body._pvz.setz(p0.z * abst(t) / p0.d, (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2); }
      }, {passive: false});
      body.addEventListener("touchend", e => { if (e.touches.length < 2) p0 = null; });
      // Doppeltippen / Doppelklick: 100 % ↔ 250 %
      body.addEventListener("click", e => {
        if (e.target.tagName !== "CANVAS") return;
        const jetzt = Date.now();
        if (jetzt - letzt < 350 || e.detail === 2) { letzt = 0; body._pvz.setz(body._pvz.z > 1 ? 1 : 2.5, e.clientX, e.clientY); } else letzt = jetzt;
      });
      body.addEventListener("wheel", e => { if (!e.ctrlKey) return; e.preventDefault(); body._pvz.setz(body._pvz.z * Math.exp(-e.deltaY / 200), e.clientX, e.clientY); }, {passive: false});
      huelle.addEventListener("keydown", e => {
        if (e.target.tagName === "INPUT") return;
        if (e.key === "+" || e.key === "=") { e.preventDefault(); plus.click(); } else if (e.key === "-") { e.preventDefault(); minus.click(); } else if (e.key === "0") { e.preventDefault(); body._pvz.setz(1); }
      });
    }
    reset();
  }
  G.pdfZoom = {an};
})(window);
