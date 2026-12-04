import { esc } from "../util.js";

/* KI-Ansicht. Ein lokales Modell braucht auf einem Laptop schnell eine
   Minute pro Durchgang. Eine stumme Minute fühlt sich kaputt an — deshalb
   läuft der Rohtext des Modells sichtbar mit. */

export function kiAnsicht(b, { ollamaDa, modelle, anbieter = [], gewaehltesModell, ich }) {
  const wer = ich || b.meta.ich || b.meta.teilnehmer[0];

  if (!modelle.length) return `
    <div class="karte">
      <h2>Kein Modell eingerichtet</h2>
      <p class="hinweis">Die KI-Analyse braucht ein Sprachmodell. Alles andere in diesem Bericht funktioniert auch ohne.
         Zwei Wege, beide in den Einstellungen:</p>
      <ul style="font-size:14px;color:var(--ink2);padding-left:20px;margin:0">
        <li style="margin-bottom:6px"><b>Lokal mit Ollama:</b> Nichts verlässt den Rechner.
          ${ollamaDa
            ? "Ollama läuft, hat aber kein Modell. Holen mit <code>ollama pull gemma3:12b</code>."
            : "Installieren mit <code>brew install ollama</code>, starten mit <code>ollama serve</code>, Modell holen mit <code>ollama pull gemma3:12b</code>."}</li>
        <li><b>Über einen Zugang wie Venice, ChatGPT oder Claude:</b> schneller, aber Chatausschnitte verlassen den Rechner.
          Adresse und Schlüssel trägst du in den Einstellungen ein.</li>
      </ul>
      <button class="knopf voll abstand" type="button" data-aktion="einstellungenOeffnen">Einstellungen öffnen</button>
    </div>`;

  const fertig = b.ki;
  const gewaehlt = modelle.find((m) => m.name === gewaehltesModell) || modelle[0];
  const gewaehlterAnbieter = anbieter.find((a) => a.id === gewaehlt?.anbieter);
  const gruppen = anbieter.filter((a) => a.modelle?.length);
  const option = (m) =>
    `<option value="${esc(m.name)}"${m.name === gewaehltesModell ? " selected" : ""}>${esc(m.anzeige || m.name)}</option>`;

  return `
  <div class="karte">
    <div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap">
      <div style="flex:1;min-width:240px">
        <h2>KI-Analyse</h2>
        <p class="hinweis">Zwei Durchgänge: erst liest das Modell die Dynamik, dann erarbeitet es Tipps für dich —
           mit Umformulierungen aus deinen echten Nachrichten.</p>
      </div>
      <button class="knopf voll" id="kiStart">${fertig ? "Neu analysieren" : "Analyse starten"}</button>
    </div>

    <div class="abstand" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;font-size:13.5px">
      <div>
        <div style="font-size:12px;color:var(--muted);font-weight:600;margin-bottom:3px">Modell</div>
        <select class="modell" id="kiModell" style="width:auto;min-width:220px">
          ${gruppen.length
            ? gruppen.map((a) => `<optgroup label="${esc(a.label)}">${a.modelle.map(option).join("")}</optgroup>`).join("")
            : modelle.map(option).join("")}
        </select>
        <button class="linkKnopf" type="button" data-aktion="einstellungenOeffnen" style="margin-left:8px">Modelle verwalten</button>
      </div>
      <div>
        <div style="font-size:12px;color:var(--muted);font-weight:600;margin-bottom:3px">Coaching für</div>
        <select class="modell" id="kiIch" style="width:auto;min-width:150px">
          ${b.meta.teilnehmer.map((n) => `<option value="${esc(n)}"${n === wer ? " selected" : ""}>${esc(n)}</option>`).join("")}
        </select>
      </div>
    </div>

    ${gewaehlt?.cloud ? `
    <div class="hinweisBox warnung abstand">
      <span>↗</span>
      <div><b>${esc(gewaehlterAnbieter?.label || "Cloud-Anbieter")}</b> rechnet außerhalb dieses Rechners.
        Beim Start gehen rund 8 KB Chattext dorthin: verteilte Ausschnitte, Stellen mit Reibung und Wärme,
        dazu Nachrichten von ${esc(wer)} zum Umformulieren. Kennzahlen, Scores und Flaggen bleiben hier —
        die rechnet dieses Programm selbst.</div>
    </div>` : `
    <div class="hinweisBox info abstand">
      <span>🖥</span>
      <div>Läuft über Ollama auf diesem Rechner. Es geht nichts raus.</div>
    </div>`}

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
  <div class="hinweisBox ${ki.anbieter?.cloud ? "warnung" : "info"} abstand">
    <span>${ki.anbieter?.cloud ? "↗" : "🖥"}</span>
    <div>Gerechnet mit <b>${esc(ki.modell)}</b>
    ${ki.anbieter?.cloud ? `bei ${esc(ki.anbieter.label)}` : "auf diesem Rechner"}${ki.erstellt ? ` am ${new Date(ki.erstellt).toLocaleString("de-DE")}` : ""}.
    Die Zitate sind gegen deinen Chat geprüft, die Deutung nicht. Auch ein großes Modell irrt sich.</div>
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
    <p class="hinweis" style="margin-top:10px">Modelle füllen gern die Quote, erklären gesundes Verhalten zum Problem
       oder zitieren Sätze, die so nie geschrieben wurden. Diese Vorschläge wurden vor der Anzeige entfernt:</p>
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
