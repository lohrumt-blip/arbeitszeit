/* pdfcrypt.js – verschlüsselt ein (von jsPDF erzeugtes) PDF mit Passwort.
   Standard: PDF 2.0 / ISO 32000-2, AES-256 (V5, R6, AESV3). Läuft komplett lokal (WebCrypto), nichts wird gesendet. */
(function (G) {
  "use strict";
  const C = G.crypto, S = C && C.subtle;
  const enc = new TextEncoder();
  const zufall = n => C.getRandomValues(new Uint8Array(n));
  const cat = (...a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
  const pwBytes = pw => enc.encode(String(pw).normalize("NFKC")).slice(0, 127);

  async function aesCbc(key, iv, data, mitPad) { // mitPad=false: Eingabe Vielfaches von 16, ohne Padding
    const k = await S.importKey("raw", key, {name: "AES-CBC"}, false, ["encrypt"]);
    const out = new Uint8Array(await S.encrypt({name: "AES-CBC", iv}, k, data));
    return mitPad ? out : out.slice(0, data.length);
  }
  const sha = async (alg, d) => new Uint8Array(await S.digest(alg, d));

  // Algorithmus 2.B (ISO 32000-2) – Hash für R6
  async function hash2B(pw, salt, udata) {
    let K = await sha("SHA-256", cat(pw, salt, udata)), E, i = 0;
    for (;;) {
      const blk = cat(pw, K, udata), K1 = new Uint8Array(blk.length * 64);
      for (let j = 0; j < 64; j++) K1.set(blk, j * blk.length);
      E = await aesCbc(K.slice(0, 16), K.slice(16, 32), K1, false);
      let m = 0; for (let j = 0; j < 16; j++) m += E[j];
      K = await sha(["SHA-256", "SHA-384", "SHA-512"][m % 3], E);
      i++;
      if (i >= 64 && E[E.length - 1] <= i - 32) break;
    }
    return K.slice(0, 32);
  }

  const L1 = s => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 255; return o; };
  const S1 = b => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };

  // Strings in einem Objekt-Text finden: [{a,e,bytes}]
  function strings(t) {
    const r = []; let i = 0;
    while (i < t.length) {
      const c = t[i];
      if (c === "(") {
        const a = i, b = []; let tief = 1; i++;
        while (i < t.length && tief > 0) {
          let ch = t[i];
          if (ch === "\\") {
            const n = t[i + 1]; i += 2;
            const m = {n: 10, r: 13, t: 9, b: 8, f: 12, "(": 40, ")": 41, "\\": 92}[n];
            if (m !== undefined) b.push(m);
            else if (/[0-7]/.test(n)) { let o = n; while (o.length < 3 && /[0-7]/.test(t[i])) o += t[i++]; b.push(parseInt(o, 8) & 255); }
            else if (n === "\r") { if (t[i] === "\n") i++; }
            else if (n === "\n") {}
            else b.push(n.charCodeAt(0) & 255);
            continue;
          }
          if (ch === "(") tief++;
          else if (ch === ")") { tief--; if (!tief) { i++; break; } }
          b.push(ch.charCodeAt(0) & 255); i++;
        }
        r.push({a, e: i, bytes: new Uint8Array(b)});
      } else if (c === "<" && t[i + 1] !== "<") {
        const a = i, z = t.indexOf(">", i); let h = t.slice(i + 1, z).replace(/\s+/g, ""); if (h.length % 2) h += "0";
        const b = new Uint8Array(h.length / 2); for (let j = 0; j < b.length; j++) b[j] = parseInt(h.substr(j * 2, 2), 16);
        r.push({a, e: z + 1, bytes: b}); i = z + 1;
      } else if (c === "<") i += 2; else if (c === "%") { while (i < t.length && t[i] !== "\n" && t[i] !== "\r") i++; } else i++;
    }
    return r;
  }

  async function verschluesseln(input, passwort) {
    if (!S) throw new Error("Verschlüsselung wird von diesem Browser nicht unterstützt.");
    if (!passwort) throw new Error("Kein Passwort");
    const src = S1(input instanceof Uint8Array ? input : new Uint8Array(input));
    if (/\/Encrypt\b/.test(src.slice(src.lastIndexOf("trailer")))) throw new Error("PDF ist schon verschlüsselt");
    const tr = src.slice(src.lastIndexOf("trailer"));
    const root = (tr.match(/\/Root\s+(\d+\s+\d+\s+R)/) || [])[1], info = (tr.match(/\/Info\s+(\d+\s+\d+\s+R)/) || [])[1];
    if (!root) throw new Error("PDF nicht lesbar");
    let id = (tr.match(/\/ID\s*\[\s*<([0-9A-Fa-f]+)>/) || [])[1] || hex(zufall(16));

    // Objekte einlesen
    const objs = []; const re = /(\d+)\s+(\d+)\s+obj\b/g; let m, pos = 0;
    while ((re.lastIndex = pos), (m = re.exec(src))) {
      const num = +m[1], gen = +m[2], start = re.lastIndex;
      let s = src.indexOf("stream", start), e = src.indexOf("endobj", start), body, data = null;
      if (s !== -1 && s < e && /^stream\r?\n/.test(src.substr(s, 8))) {
        body = src.slice(start, s);
        const lm = body.match(/\/Length\s+(\d+)(\s+\d+\s+R)?/); if (!lm || lm[2]) throw new Error("Stream-Länge unbekannt");
        const ds = s + (src[s + 6] === "\r" ? 8 : 7);
        data = L1(src.substr(ds, +lm[1]));
        e = src.indexOf("endobj", ds + +lm[1]);
      } else body = src.slice(start, e);
      objs.push({num, gen, body, data}); pos = e + 6;
    }
    if (!objs.length) throw new Error("PDF nicht lesbar");

    // Schlüssel & Encrypt-Wörterbuch (R6)
    const fk = zufall(32), up = pwBytes(passwort), op = pwBytes(hex(zufall(24)));
    const uvs = zufall(8), uks = zufall(8), ovs = zufall(8), oks = zufall(8);
    const U = cat(await hash2B(up, uvs, new Uint8Array(0)), uvs, uks);
    const UE = await aesCbc(await hash2B(up, uks, new Uint8Array(0)), new Uint8Array(16), fk, false);
    const O = cat(await hash2B(op, ovs, U), ovs, oks);
    const OE = await aesCbc(await hash2B(op, oks, U), new Uint8Array(16), fk, false);
    const P = -4; // alle Rechte (Drucken, Kopieren …) – Schutz ist das Öffnen
    const pb = new Uint8Array(16); new DataView(pb.buffer).setInt32(0, P, true); pb.set([255, 255, 255, 255, 84, 97, 100, 98], 4); pb.set(zufall(4), 12);
    const Perms = await aesCbc(fk, new Uint8Array(16), pb, false);
    const aes = async d => { const iv = zufall(16); return cat(iv, await aesCbc(fk, iv, d, true)); };

    const teile = []; let laenge = 0; const off = {};
    const push = x => { const b = typeof x === "string" ? L1(x) : x; teile.push(b); laenge += b.length; };
    push("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n");
    let maxNum = 0;
    for (const o of objs) {
      maxNum = Math.max(maxNum, o.num);
      let body = o.body; const st = strings(body);
      for (let k = st.length - 1; k >= 0; k--) body = body.slice(0, st[k].a) + "<" + hex(await aes(st[k].bytes)) + ">" + body.slice(st[k].e);
      off[o.num] = [laenge, o.gen];
      if (o.data) {
        const d = await aes(o.data);
        body = body.replace(/\/Length\s+\d+/, "/Length " + d.length);
        push(o.num + " " + o.gen + " obj" + body + "stream\n"); push(d); push("\nendstream\nendobj\n");
      } else push(o.num + " " + o.gen + " obj" + body + "endobj\n");
    }
    const en = maxNum + 1; off[en] = [laenge, 0];
    push(en + " 0 obj\n<< /Filter /Standard /V 5 /R 6 /Length 256 /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV3 /Length 32 >> >> /StmF /StdCF /StrF /StdCF"
      + " /O <" + hex(O) + "> /U <" + hex(U) + "> /OE <" + hex(OE) + "> /UE <" + hex(UE) + "> /Perms <" + hex(Perms) + "> /P " + P + " /EncryptMetadata true >>\nendobj\n");
    const xref = laenge; let x = "xref\n0 " + (en + 1) + "\n0000000000 65535 f \n";
    for (let n = 1; n <= en; n++) x += off[n] ? String(off[n][0]).padStart(10, "0") + " " + String(off[n][1]).padStart(5, "0") + " n \n" : "0000000000 65535 f \n";
    push(x + "trailer\n<< /Size " + (en + 1) + " /Root " + root + (info ? " /Info " + info : "") + " /Encrypt " + en + " 0 R /ID [<" + id + "> <" + id + ">] >>\nstartxref\n" + xref + "\n%%EOF\n");
    return cat(...teile);
  }

  // ---------- Dialog: „Mit Passwort schützen?“ (für beide Apps gleich)
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const CSS = `.psd{position:fixed;inset:0;z-index:300;display:flex;align-items:center;justify-content:center;background:rgba(5,10,20,.55);padding:16px;overscroll-behavior:contain}
.psd .pb{background:var(--card,#fff);color:var(--ink,#152238);border-radius:18px;padding:18px;max-width:440px;width:100%;max-height:90vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.35);font-size:calc(16*var(--u,1px))}
.psd h2{margin:0 0 8px;font-size:calc(19*var(--u,1px));line-height:1.2;color:var(--ink,#152238)}
.psd p{margin:0 0 12px;line-height:1.45}.psd .pm{color:var(--mute,#536077);font-size:calc(14*var(--u,1px))}
.psd .pw{background:var(--accbg,#FCE4D2);border-radius:12px;padding:10px 12px;font-size:calc(14*var(--u,1px));line-height:1.4;margin:0 0 12px}
.psd label{display:block;font-weight:600;margin:0 0 4px;font-size:calc(15*var(--u,1px))}
.psd input[type=password],.psd input[type=text]{width:100%;box-sizing:border-box;min-height:48px;border:1.5px solid var(--line,#C7D0DE);border-radius:12px;padding:0 12px;font-size:max(16px,calc(17*var(--u,1px)));background:var(--input,var(--card,#fff));color:var(--ink,#152238);margin:0 0 10px}
.psd .pc{display:flex;align-items:center;gap:8px;margin:0 0 12px;font-weight:400}.psd .pc input{width:22px;height:22px;margin:0}
.psd .pbs{display:grid;gap:8px;margin-top:6px}
.psd button{border:0;border-radius:14px;min-height:48px;padding:6px 16px;font-weight:700;font-size:calc(16*var(--u,1px));background:var(--chip,#E4E9F2);color:var(--ink,#152238);cursor:pointer;font-family:inherit}
.psd button.p1{background:var(--navy,#1F3864);color:#fff}.psd button.gh{background:transparent;color:var(--navy2,#2F5597);min-height:44px}
.psd button:focus-visible,.psd input:focus-visible{outline:3px solid var(--acc,#E8833A);outline-offset:2px}
.psd .pe{color:var(--bad,#B3261E);font-weight:600;font-size:calc(14*var(--u,1px));margin:-4px 0 10px}
.psd details{margin:0 0 12px;font-size:calc(14*var(--u,1px))}.psd summary{cursor:pointer;color:var(--navy2,#2F5597);font-weight:600;min-height:32px}
.psd .ok{font-size:calc(40*var(--u,1px));text-align:center;margin:0}`;
  let offen = null;
  function fragen(dateien, weiter, opt) {
    opt = opt || {};
    if (offen) offen.zu();
    if (!document.getElementById("psdCss")) { const st = document.createElement("style"); st.id = "psdCss"; st.textContent = CSS; document.head.appendChild(st); }
    const vorher = document.activeElement, mehr = dateien.length > 1, das = mehr ? "Die PDFs enthalten" : "Das PDF enthält";
    const d = document.createElement("div"); d.className = "psd";
    d.innerHTML = `<div class="pb" role="dialog" aria-modal="true" aria-labelledby="psdT"></div>`;
    const box = d.firstChild; document.body.appendChild(d);
    const zu = () => { d.remove(); window.removeEventListener("keydown", taste, true); offen = null; try { vorher && vorher.focus && vorher.focus(); } catch (e) {} };
    const taste = e => {
      if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); abbr(); return; }
      if (e.key === "Tab") { // eigene Fokus-Falle (fängt vor den App-Fallen ab)
        const f = [...box.querySelectorAll("button,input,summary")].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return;
        e.preventDefault(); e.stopImmediatePropagation();
        const i = f.indexOf(document.activeElement), n = i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length; f[n].focus();
      }
    };
    window.addEventListener("keydown", taste, true);
    const abbr = () => { zu(); if (opt.abbruch) opt.abbruch(); };
    d.addEventListener("click", e => { if (e.target === d) abbr(); });
    offen = {zu: abbr};
    const info = `<details><summary>ⓘ Wie sicher ist das?</summary><p class="pm" style="margin:6px 0 0">Verschlüsselt wird mit <b>AES-256</b> – dem PDF-Standard, den auch Banken und Behörden nutzen. Ohne Passwort ist der Inhalt nicht lesbar. Knackbar ist praktisch nur ein <b>schwaches Passwort</b> – darum mind. 8 Zeichen, besser 3–4 Wörter oder Buchstaben, Zahlen und Zeichen gemischt.<br>Das Verschlüsseln passiert nur auf deinem Gerät, nichts geht ins Internet. Das Passwort wird nicht gespeichert.<br>Öffnen geht mit jedem üblichen PDF-Programm (iPhone Mail/Dateien, Adobe, Browser). Sehr alte Programme (vor 2010) können AES-256 evtl. nicht öffnen.</p></details>`;
    const schritt1 = () => {
      box.innerHTML = `<h2 id="psdT">🔒 Mit Passwort schützen?</h2>
<p>${das} persönliche Daten. Mit Passwort kann ${mehr ? "sie" : "es"} nur öffnen, wer das Passwort kennt – auch wenn ${mehr ? "sie" : "es"} aus Versehen an die falsche Person geht.</p>${info}
<div class="pbs"><button class="p1" data-a="pw">🔒 Mit Passwort verschlüsseln</button><button data-a="ohne">Ohne Passwort senden</button><button class="gh" data-a="zu">Abbrechen</button></div>`;
      box.querySelector("[data-a=pw]").onclick = schritt2;
      box.querySelector("[data-a=ohne]").onclick = () => { zu(); weiter(dateien, false); };
      box.querySelector("[data-a=zu]").onclick = abbr;
      box.querySelector("[data-a=pw]").focus();
    };
    const schritt2 = () => {
      box.innerHTML = `<h2 id="psdT">🔒 Passwort festlegen</h2>
<label for="psdP1">Passwort</label><input id="psdP1" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false">
<label for="psdP2">Passwort wiederholen</label><input id="psdP2" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false">
<label class="pc"><input type="checkbox" id="psdZ"> Passwort anzeigen</label>
<p class="pe" id="psdE" role="alert" hidden></p>
<p class="pm">Mind. 8 Zeichen. Merk es dir gut – ohne Passwort lässt sich das PDF nicht mehr öffnen (dann einfach neu erstellen).</p>
<div class="pbs"><button class="p1" data-a="go">Verschlüsseln</button><button class="gh" data-a="back">Zurück</button></div>`;
      const p1 = box.querySelector("#psdP1"), p2 = box.querySelector("#psdP2"), err = box.querySelector("#psdE"), go = box.querySelector("[data-a=go]");
      box.querySelector("#psdZ").onchange = e => { p1.type = p2.type = e.target.checked ? "text" : "password"; };
      box.querySelector("[data-a=back]").onclick = schritt1;
      const fehler = t => { err.textContent = t; err.hidden = !t; };
      [p1, p2].forEach(x => x.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); (x === p1 ? p2 : go).focus(); if (x === p2) go.click(); } }));
      go.onclick = async () => {
        const pw = p1.value;
        if (pw.length < 8) return fehler("Bitte mindestens 8 Zeichen."), p1.focus();
        if (pw !== p2.value) return fehler("Die beiden Passwörter sind nicht gleich."), p2.focus();
        fehler(""); go.disabled = true; go.textContent = "Wird verschlüsselt …";
        try {
          const aus = [];
          for (const f of dateien) {
            const bytes = await verschluesseln(new Uint8Array(await f.blob.arrayBuffer()), pw);
            aus.push({blob: new Blob([bytes], {type: "application/pdf"}), name: f.name.replace(/\.pdf$/i, "") + " (mit Passwort).pdf"});
          }
          schritt3(aus, pw);
        } catch (e) { console.error(e); go.disabled = false; go.textContent = "Verschlüsseln"; fehler("Verschlüsseln hat nicht geklappt: " + (e && e.message || e)); }
      };
      p1.focus();
    };
    const schritt3 = (aus, pw) => {
      box.innerHTML = `<p class="ok" aria-hidden="true">✅</p><h2 id="psdT" style="text-align:center">${mehr ? aus.length + " PDFs" : "PDF"} verschlüsselt</h2>
<div class="pw">⚠️ <b>Passwort getrennt weitergeben:</b> nie im selben Chat oder in derselben Mail wie das PDF – lieber anrufen, persönlich sagen oder per SMS über einen anderen Weg.</div>
<div class="pbs"><button class="p1" data-a="share">⬆︎ Jetzt teilen</button><button data-a="copy">Passwort kopieren (für SMS)</button><button class="gh" data-a="zu">Abbrechen</button></div>`;
      box.querySelector("[data-a=share]").onclick = () => { zu(); weiter(aus, true); };
      box.querySelector("[data-a=copy]").onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(pw); b.textContent = "✓ Passwort kopiert"; } catch (x) { b.textContent = "Kopieren nicht möglich"; } };
      box.querySelector("[data-a=zu]").onclick = abbr;
      box.querySelector("[data-a=share]").focus();
    };
    schritt1();
  }
  G.pdfSchutz = {fragen, verschluesseln};
  G.pdfVerschluesseln = verschluesseln;
  if (typeof module !== "undefined") module.exports = verschluesseln;
})(typeof window !== "undefined" ? window : globalThis);
