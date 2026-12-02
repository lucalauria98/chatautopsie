import { esc } from "../util.js";

/* Coaching-Ansicht. Die regelbasierten Tipps stehen immer zur Verfügung,
   auch ohne KI — reproduzierbar und nachprüfbar. Die KI-Tipps kommen in
   der KI-Ansicht dazu und ersetzen diese hier nicht. */

export function coachingAnsicht(b, ich) {
  const wer = ich || b.meta.ich || b.meta.teilnehmer[0];
  const eintrag = b.coaching.find((c) => c.name === wer);

  return `
  <div class="karte">
    <h2>Für wen sind die Tipps?</h2>
    <p class="hinweis">Ein Chatexport sagt nicht, wer du bist. Wähl dich aus — danach dreht sich alles um dein Schreibverhalten.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      ${b.meta.teilnehmer.map((n) =>
        `<button class="knopf${n === wer ? " voll" : ""}" data-ich="${esc(n)}">${esc(n)}</button>`).join("")}
    </div>
  </div>

  ${eintrag ? inhalt(eintrag) : `<p class="leerText abstand">Keine Auswertung für diese Person.</p>`}

  <div class="hinweisBox info abstand">
    <span>ℹ</span>
    <div>Diese Tipps kommen aus festen Regeln über deinen Kennzahlen — gleiche Zahlen, gleiche Tipps, jederzeit nachvollziehbar.
    Unter <b>KI-Analyse</b> kommen Umformulierungen aus deinen echten Nachrichten dazu.</div>
  </div>`;
}

function inhalt(c) {
  return `
  ${c.tipps.length ? `
  <div class="karte abstand">
    <h2>${c.tipps.length} Ansatzpunkte für ${esc(c.name)}</h2>
    <p class="hinweis">Nach Wirkung sortiert. Der oberste bewegt am meisten.</p>
  </div>
  <div class="abstand">${c.tipps.map(tippKarte).join("")}</div>`
  : `<div class="karte abstand"><h2>Keine Ansatzpunkte gefunden</h2>
       <p class="hinweis">Die Regeln greifen erst ab deutlichen Auffälligkeiten. Was das heißt: An deinem Schreibverhalten
       fällt in diesem Chat nichts auf, das sich lohnt zu ändern.</p></div>`}

  ${c.staerken.length ? `
  <div class="karte abstand">
    <h2>Das läuft gut</h2>
    <p class="hinweis">Nicht ändern. Das Folgende trägt das Gespräch.</p>
    ${c.staerken.map((s) => `
      <div class="flagge">
        <div class="ikone">✓</div>
        <div><b>${esc(s.titel)}</b><p>${esc(s.text)}</p></div>
      </div>`).join("")}
  </div>` : ""}`;
}

function tippKarte(t) {
  return `
  <div class="tipp">
    <div class="tippKopf">
      <h3>${esc(t.titel)}</h3>
      <span class="stufe ${esc(t.schwere)}">${esc(t.schwere)}</span>
      <span class="feld">${esc(t.feld)}</span>
    </div>
    <dl>
      <dt>Befund</dt><dd>${esc(t.befund)}</dd>
      <dt>Warum das zählt</dt><dd>${esc(t.warum)}</dd>
    </dl>
    <ul>${t.tun.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    ${t.uebung ? `<div class="uebung"><b>Übung:</b> ${esc(t.uebung)}</div>` : ""}
  </div>`;
}
