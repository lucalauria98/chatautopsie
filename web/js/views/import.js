import { esc } from "../util.js";

/* Der Importschirm ist auch der Startbildschirm. Er muss drei Fragen
   beantworten, bevor jemand eine Datei fallen lässt: Was passiert damit,
   wo landet sie, und wie komme ich überhaupt an so eine Datei. */

export function importAnsicht({ adapter = [], fehler = null, laeuft = null }) {
  const unterstuetzt = new Set(["whatsapp", "telegram", "instagram", "signal"]);
  const chips = adapter
    .map((a) => `<span class="chip${unterstuetzt.has(a.id) ? "" : " bald"}">${esc(a.label)}</span>`)
    .join("");

  return `
  <div class="importSchirm">
    <h1>Was in deinen<br>Chats wirklich steht.</h1>
    <p>Lade einen Chatverlauf. Du bekommst Kennzahlen, Muster und konkrete Tipps,
       wie du besser kommunizierst — gerechnet auf diesem Rechner, mit deinem eigenen KI-Modell.</p>

    <div class="ablage" id="ablage" tabindex="0" role="button" aria-label="Chatdatei auswählen oder hierher ziehen">
      <div class="gross">Datei hierher ziehen oder klicken</div>
      <div class="klein">.txt und .zip aus WhatsApp · .json aus Telegram und Instagram</div>
      <div class="formate">${chips}</div>
    </div>

    ${laeuft ? `<div class="hinweisBox info abstand"><div class="kreisel"></div><div>${esc(laeuft)}</div></div>` : ""}
    ${fehler ? `<div class="hinweisBox fehler abstand"><span>⚠</span><div>${esc(fehler)}</div></div>` : ""}

    <div class="schutz">
      <svg width="13" height="15" viewBox="0 0 13 15" aria-hidden="true"><path d="M6.5 1 1 3.2v4c0 3.4 2.3 6.2 5.5 7 3.2-.8 5.5-3.6 5.5-7v-4L6.5 1Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
      Kein Upload. Keine Cloud. Kein Konto.
    </div>

    <details class="anleitung">
      <summary>So kommst du an die Datei</summary>
      <ol>
        <li><b>WhatsApp:</b> Chat öffnen → Name antippen → <i>Chat exportieren</i> → <i>Ohne Medien</i>. Die .txt oder .zip landet hier.</li>
        <li><b>Telegram:</b> Desktop-App → Chat → ⋮ → <i>Chatverlauf exportieren</i> → Format <i>JSON</i>.</li>
        <li><b>Instagram:</b> Einstellungen → <i>Deine Informationen herunterladen</i> → JSON. Im Archiv liegt je Chat eine <code>message_1.json</code>.</li>
        <li><b>Signal:</b> Textexport aus <code>sigtop</code> oder <code>signal-export</code>.</li>
      </ol>
    </details>

    <details class="anleitung">
      <summary>Was das Programm kann und was nicht</summary>
      <ol>
        <li>Ein Export enthält <b>nur</b> Zeitstempel, Absender und Text. Gelesen-Status, Onlinezeiten oder gelöschte Inhalte stehen nicht darin — und werden hier auch nicht behauptet.</li>
        <li>Die Kennzahlen sind Beobachtungen am Text. Sie beschreiben Muster im Schreiben, keine Menschen.</li>
        <li>Die KI-Analyse läuft über <b>Ollama</b> auf diesem Rechner. Ohne Ollama funktioniert alles andere weiterhin.</li>
      </ol>
    </details>
  </div>`;
}
