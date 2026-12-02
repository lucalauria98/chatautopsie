import { esc } from "../util.js";

/* KI-Ansicht. Ein lokales Modell braucht auf einem Laptop schnell eine
   Minute pro Durchgang. Eine stumme Minute fühlt sich kaputt an — deshalb
   läuft der Rohtext des Modells sichtbar mit. */

export function kiAnsicht(b, { ollamaDa, modelle, gewaehltesModell, ich }) {
  const wer = ich || b.meta.ich || b.meta.teilnehmer[0];

  if (!ollamaDa) return `
    <div class="karte">
      <h2>Ollama läuft nicht</h2>
      <p class="hinweis">Die KI-Analyse braucht ein Modell auf diesem Rechner. Alles andere funktioniert auch ohne.</p>
      <ol style="font-size:14px;color:var(--ink2);padding-left:20px">
        <li>Installieren: <code>brew install ollama</code></li>
        <li>Starten: <code>ollama serve</code></li>
        <li>Ein Modell holen: <code>ollama pull gemma3:12b</code></li>
        <li>Diese Seite neu laden.</li>
      </ol>
    </div>`;

  if (!modelle.length) return `
    <div class="karte">
      <h2>Kein Modell installiert</h2>
      <p class="hinweis">Ollama läuft, hat aber noch kein Modell. Für Chatanalyse auf einem M-Mac bewährt:</p>
      <ol style="font-size:14px;color:var(--ink2);padding-left:20px">
        <li><code>ollama pull gemma3:12b</code> — bestes Ergebnis, braucht etwa 8 GB</li>
        <li><code>ollama pull llama3.1:8b</code> — schneller, etwas gröber</li>
      </ol>
    </div>`;

  const fertig = b.ki;
  return `
  <div class="karte">
    <div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap">
      <div style="flex:1;min-width:240px">
        <h2>Lokale KI-Analyse</h2>
        <p class="hinweis">Zwei Durchgänge: erst liest das Modell die Dynamik, dann erarbeitet es Tipps für dich —
           mit Umformulierungen aus deinen echten Nachrichten. Läuft über Ollama auf diesem Rechner.</p>
      </div>
      <button class="knopf voll" id="kiStart">${fertig ? "Neu analysieren" : "Analyse starten"}</button>
    </div>

    <div class="abstand" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;font-size:13.5px">
      <div>
        <div style="font-size:12px;color:var(--muted);font-weight:600;margin-bottom:3px">Modell</div>
        <select class="modell" id="kiModell" style="width:auto;min-width:190px">
          ${modelle.map((m) => `<option value="${esc(m.name)}"${m.name === gewaehltesModell ? " selected" : ""}>${esc(m.name)}${m.parameter ? ` · ${esc(m.parameter)}` : ""}</option>`).join("")}
        </select>
      </div>
      <div>
        <div style="font-size:12px;color:var(--muted);font-weight:600;margin-bottom:3px">Coaching für</div>
        <select class="modell" id="kiIch" style="width:auto;min-width:150px">
          ${b.meta.teilnehmer.map((n) => `<option value="${esc(n)}"${n === wer ? " selected" : ""}>${esc(n)}</option>`).join("")}
        </select>
      </div>
    </div>

    <div id="kiFortschritt" hidden>
      <div class="laden abstand"><div class="kreisel"></div><span id="kiSchritt">Startet …</span></div>
      <div class="balkenAussen"><div class="balkenInnen" id="kiBalken" style="width:4%"></div></div>
      <div class="roh abstand" id="kiRoh" aria-hidden="true"></div>
    </div>
  </div>

  <div id="kiErgebnis">${fertig ? ergebnisAnsicht(fertig) : ""}</div>`;
}

export function ergebnisAnsicht(ki) {
  const d = ki.diagnose, c = ki.coaching;
  return `
  <div class="hinweisBox info abstand">
    <span>🖥</span>
    <div>Gerechnet mit <b>${esc(ki.modell)}</b> auf diesem Rechner${ki.erstellt ? ` am ${new Date(ki.erstellt).toLocaleString("de-DE")}` : ""}.
    Ein lokales Modell irrt sich — prüf die Belege gegen deinen Chat.</div>
  </div>

  ${d ? `
  ${d.fazit ? `<div class="karte abstand"><h2>Fazit</h2><p style="margin:8px 0 0;font-size:15px">${esc(d.fazit)}</p>
    ${d.dynamik ? `<p style="margin:10px 0 0;color:var(--ink2)">${esc(d.dynamik)}</p>` : ""}</div>` : ""}

  ${d.personen?.length ? `
  <div class="karte abstand">
    <h2>Schreibstil</h2>
    ${d.personen.map((p) => `
      <div class="flagge">
        <div class="ikone">✎</div>
        <div><b>${esc(p.name)}</b><p>${esc(p.stil)}</p>${p.rolle ? `<q>${esc(p.rolle)}</q>` : ""}</div>
      </div>`).join("")}
  </div>` : ""}

  <div class="raster zwei abstand">
    <div class="karte"><h2>Red Flags laut Modell</h2>${flaggen(d.redflags, "🚩")}</div>
    <div class="karte"><h2>Green Flags laut Modell</h2>${flaggen(d.greenflags, "🟢")}</div>
  </div>

  ${d.momente?.length ? `
  <div class="karte abstand">
    <h2>Schlüsselmomente</h2>
    <p class="hinweis">Stellen, an denen sich im Gespräch etwas verschoben hat.</p>
    ${d.momente.map((m) => `
      <div class="flagge">
        <div class="ikone">◆</div>
        <div><p>${esc(m.was)}</p>${m.beleg ? `<q>${esc(m.beleg)}</q>` : ""}</div>
      </div>`).join("")}
  </div>` : ""}` : ""}

  ${c ? `
  <div class="karte abstand">
    <h2>Tipps für ${esc(ki.coachFuer || "dich")}</h2>
    ${c.kern ? `<p style="margin:8px 0 0;font-size:15px;font-weight:600">${esc(c.kern)}</p>` : ""}
  </div>
  <div class="abstand">${(c.tipps || []).map(kiTipp).join("")}</div>

  ${c.staerken?.length ? `
  <div class="karte abstand">
    <h2>Stärken</h2>
    ${c.staerken.map((s) => `<div class="flagge"><div class="ikone">✓</div><div><p>${esc(s)}</p></div></div>`).join("")}
  </div>` : ""}

  ${c.naechsterSchritt ? `
  <div class="karte abstand" style="border-color:var(--marke)">
    <h2>Nächster Schritt</h2>
    <p style="margin:8px 0 0;font-size:15px">${esc(c.naechsterSchritt)}</p>
  </div>` : ""}` : ""}

  ${ki.verworfen?.length ? `
  <details class="karte abstand">
    <summary style="cursor:pointer;font-weight:650;font-size:14px">
      ${ki.verworfen.length} Vorschlag${ki.verworfen.length === 1 ? "" : "e"} des Modells wurde${ki.verworfen.length === 1 ? "" : "n"} aussortiert
    </summary>
    <p class="hinweis" style="margin-top:10px">Lokale Modelle füllen gern die Quote und erklären dabei gesundes Verhalten
       zum Problem. Diese Vorschläge wurden vor der Anzeige entfernt:</p>
    <ul style="font-size:13.5px;color:var(--ink2);padding-left:18px;margin:0">
      ${ki.verworfen.map((v) => `<li style="margin-bottom:4px">${esc(v)}</li>`).join("")}
    </ul>
  </details>` : ""}`;
}

function kiTipp(t) {
  return `
  <div class="tipp">
    <div class="tippKopf"><h3>${esc(t.titel)}</h3></div>
    <dl>
      <dt>Beobachtung</dt><dd>${esc(t.beobachtung)}</dd>
      <dt>Warum</dt><dd>${esc(t.warum)}</dd>
      <dt>Konkret</dt><dd>${esc(t.konkret)}</dd>
    </dl>
    ${t.umschreiben?.statt ? `
    <div class="umschreiben">
      <div class="statt"><span class="kennz">Statt</span>${esc(t.umschreiben.statt)}</div>
      <div class="besser"><span class="kennz">Besser</span>${esc(t.umschreiben.besser)}</div>
    </div>` : ""}
  </div>`;
}

function flaggen(liste, symbol) {
  if (!liste?.length) return `<p class="leerText">Nichts gefunden.</p>`;
  return liste.map((f) => `
    <div class="flagge">
      <div class="ikone">${symbol}</div>
      <div><b>${esc(f.titel)}</b><p>${esc(f.warum)}</p>${f.beleg ? `<q>${esc(f.beleg)}</q>` : ""}</div>
    </div>`).join("");
}
