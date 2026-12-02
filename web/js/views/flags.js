import { esc } from "../util.js";

/* Flaggen sind Beobachtungen mit Beleg. Rot links, Grün rechts, beide
   gleich groß — die Gewichtung überlässt man besser dem Leser. */
export function flaggenAnsicht(b) {
  const { rot, gruen } = b.flaggen;
  return `
  <div class="hinweisBox info">
    <span>ℹ</span>
    <div>Jede Zeile nennt die Zahl, aus der sie stammt. Das ist Absicht: eine Beobachtung, der man widersprechen kann,
    ist mehr wert als ein Urteil, das man glauben muss.</div>
  </div>

  <div class="raster zwei abstand">
    <div class="karte">
      <h2>Red Flags <span style="color:var(--muted);font-weight:400">· ${rot.length}</span></h2>
      <p class="hinweis">Muster, die auf Dauer Reibung erzeugen.</p>
      ${liste(rot, "🚩")}
    </div>
    <div class="karte">
      <h2>Green Flags <span style="color:var(--muted);font-weight:400">· ${gruen.length}</span></h2>
      <p class="hinweis">Was hier gut funktioniert und bleiben sollte.</p>
      ${liste(gruen, "🟢")}
    </div>
  </div>`;
}

function liste(eintraege, symbol) {
  if (!eintraege.length) return `<p class="leerText">Nichts gefunden — die Schwellen sind bewusst hoch gesetzt.</p>`;
  return eintraege.map((f) => `
    <div class="flagge">
      <div class="ikone">${symbol}</div>
      <div>
        <b>${esc(f.titel)}</b>
        <p>${esc(f.befund)}</p>
      </div>
    </div>`).join("");
}
