import { esc, TAGE_KURZ, TAG_INDEX } from "../util.js";
import { dauer, komma, pct, zahl, datum } from "/core/format.js";
import { ANTWORT_TOEPFE } from "/core/metrics.js";
import { saeulenGestapelt, saeulenGruppiert, linien, aktivitaetskarte, anteilsbalken, legende, rampenLegende } from "../charts.js";

/* Die Übersicht beantwortet vier Fragen, in dieser Reihenfolge:
   Wie groß ist das hier · Wer redet mehr · Wann wird geredet · Wie hat es sich entwickelt. */

export function ueberblickAnsicht(b) {
  const m = b.meta, g = b.gespraech;
  const namen = m.teilnehmer;

  const kacheln = [
    { label: "Nachrichten", wert: zahl(m.gesamt), fuss: `an ${zahl(g.aktiveTage)} aktiven Tagen` },
    { label: "Zeitraum", wert: zahl(m.spanneTage) + " Tage", fuss: `${datum(m.von)} – ${datum(m.bis)}` },
    { label: "Schnitt pro aktivem Tag", wert: komma(m.gesamt / Math.max(1, g.aktiveTage)), fuss: "Nachrichten" },
    { label: "Längste Funkstille", wert: komma(g.stilleTage) + " Tage", fuss: g.stilleAb ? "ab " + datum(g.stilleAb) : "" },
  ];

  return `
  <div class="raster vier">
    ${kacheln.map((k) => `
      <div class="kachel">
        <div class="label">${esc(k.label)}</div>
        <div class="wert">${esc(k.wert)}</div>
        <div class="fuss2">${esc(k.fuss)}</div>
      </div>`).join("")}
  </div>

  ${g.gegenseitigkeit ? gegenseitigkeitKarte(g.gegenseitigkeit) : ""}

  <div class="karte abstand">
    <h2>Wer trägt das Gespräch</h2>
    <p class="hinweis">Anteil an allen Nachrichten. Ein Chat, in dem eine Seite über zwei Drittel schreibt, wird getragen, nicht geführt.</p>
    <div id="dgBalance"></div>
    <div class="raster drei abstand">
      ${namen.map((n) => {
        const p = b.personen.find((x) => x.name === n);
        return `<div class="kachel">
          <div class="label">${esc(n)}</div>
          <div class="wert">${pct(p.n, m.gesamt)} %</div>
          <div class="fuss2">${zahl(p.n)} Nachrichten · ${komma(p.schnitt)} Wörter je Nachricht</div>
        </div>`;
      }).join("")}
    </div>
  </div>

  <div class="karte abstand">
    <h2>Verlauf über die Zeit</h2>
    <p class="hinweis">Nachrichten pro Woche. Zeig mit dem Zeiger auf die Kurve für die genauen Werte.</p>
    ${legende(namen)}
    <div id="dgVerlauf"></div>
    ${tabelle("Woche", b.gespraech.wochen.slice(-26).map((w) => [w.woche, ...namen.map((n) => w[n] || 0)]), namen)}
  </div>

  <div class="raster zwei abstand">
    <div class="karte">
      <h2>Tageszeit</h2>
      <p class="hinweis">Wann geschrieben wird, über den gesamten Zeitraum summiert.</p>
      ${legende(namen)}
      <div id="dgStunden"></div>
    </div>
    <div class="karte">
      <h2>Wochentag</h2>
      <p class="hinweis">Montag bis Sonntag.</p>
      ${legende(namen)}
      <div id="dgTage"></div>
    </div>
  </div>

  <div class="karte abstand">
    <h2>Aktivitätskarte</h2>
    <p class="hinweis">Jede Zelle ist eine Stunde an einem Wochentag. Dunkel heißt viel.</p>
    <div id="dgKarteLegende"></div>
    <div id="dgKarte"></div>
  </div>

  <div class="karte abstand">
    <h2>Wie schnell geantwortet wird</h2>
    <p class="hinweis">Nur echte Sprecherwechsel innerhalb von 24 Stunden. Der Median steht in den Kacheln darunter.</p>
    ${legende(namen)}
    <div id="dgAntwort"></div>
    <div class="raster drei abstand">
      ${namen.map((n) => {
        const p = b.personen.find((x) => x.name === n);
        return `<div class="kachel">
          <div class="label">${esc(n)} · typische Antwortzeit</div>
          <div class="wert">${dauer(p.medianAntwort)}</div>
          <div class="fuss2">${p.q1 != null ? `Spanne ${dauer(p.q1)} bis ${dauer(p.q3)}` : "zu wenige Antworten für eine Spanne"}</div>
        </div>`;
      }).join("")}
    </div>
  </div>

  ${g.stimmung?.length > 4 ? `
  <div class="karte abstand">
    <h2>Stimmungsverlauf</h2>
    <p class="hinweis">Aus Gefühlswörtern im Text, pro Woche gemittelt. Über der Linie überwiegen positive Wörter, darunter negative.
       Ein Wörterbuch erkennt keine Ironie — lies das als groben Verlauf, nicht als Messwert.</p>
    <div id="dgStimmung"></div>
  </div>` : ""}
  `;
}

export function ueberblickZeichnen(b, wurzel) {
  const namen = b.meta.teilnehmer;
  const reihe = (feld) => namen.map((n) => ({ name: n, werte: feld(b.personen.find((x) => x.name === n)) }));

  anteilsbalken(wurzel.querySelector("#dgBalance"), {
    teile: namen.map((n) => ({ name: n, wert: b.personen.find((x) => x.name === n).n })),
  });

  const wochen = b.gespraech.wochen;
  linien(wurzel.querySelector("#dgVerlauf"), {
    punkte: wochen.map((w) => kwLabel(w.woche)),
    serien: namen.map((n) => ({ name: n, werte: wochen.map((w) => w[n] || 0) })),
  });

  saeulenGestapelt(wurzel.querySelector("#dgStunden"), {
    kategorien: Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0") + " Uhr"),
    serien: reihe((p) => p.stunden),
    jedes: 3,
    beschriftung: (i) => String(i).padStart(2, "0"),
  });

  saeulenGestapelt(wurzel.querySelector("#dgTage"), {
    kategorien: TAGE_KURZ,
    /* getDay() zählt ab Sonntag, gelesen wird ab Montag. */
    serien: reihe((p) => TAG_INDEX.map((_, i) => p.wochentage[[1, 2, 3, 4, 5, 6, 0][i]])),
  });

  const raster = TAG_INDEX.map((_, i) => b.gespraech.heatmap[[1, 2, 3, 4, 5, 6, 0][i]]);
  wurzel.querySelector("#dgKarteLegende").innerHTML = rampenLegende(Math.max(...raster.flat()));
  aktivitaetskarte(wurzel.querySelector("#dgKarte"), { raster, tageKurz: TAGE_KURZ });

  saeulenGruppiert(wurzel.querySelector("#dgAntwort"), {
    kategorien: ANTWORT_TOEPFE.map((t) => t.label),
    serien: namen.map((n) => {
      const p = b.personen.find((x) => x.name === n);
      return { name: n, werte: p.antwortToepfe || [] };
    }),
  });

  const st = wurzel.querySelector("#dgStimmung");
  if (st) linien(st, {
    punkte: b.gespraech.stimmung.map((s) => kwLabel(s.woche)),
    serien: [{ name: "Stimmung", werte: b.gespraech.stimmung.map((s) => s.wert) }],
    nulllinie: true,
  });
}

const kwLabel = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "short" });
};

function gegenseitigkeitKarte(g) {
  return `
  <div class="karte abstand">
    <h2>Gegenseitigkeit: ${g.wert} von 100</h2>
    <p class="hinweis">Wie gleichmäßig sich Aufwand, Fragen und Tempo auf beide Seiten verteilen. 100 wäre vollkommen ausgeglichen.</p>
    <div class="zerlegung">
      ${g.teile.map((t) => `
        <div class="z">
          <div>
            ${esc(t.label)}<small>${esc(t.erklaerung)}</small>
            <div class="bal"><i style="width:${Math.round((t.punkte / t.maximal) * 100)}%"></i></div>
          </div>
          <div class="num">${t.punkte}/${t.maximal}</div>
        </div>`).join("")}
    </div>
  </div>`;
}

/* Tabellenansicht — Pflicht, wo Farbe allein die Reihen unterscheidet. */
function tabelle(ersteSpalte, zeilen, spalten) {
  if (!zeilen.length) return "";
  return `<details class="mehr"><summary><span>Tabelle</span></summary>
    <div class="tabelleUm"><table class="daten">
      <thead><tr><th>${esc(ersteSpalte)}</th>${spalten.map((s) => `<th>${esc(s)}</th>`).join("")}</tr></thead>
      <tbody>${zeilen.map((r) => `<tr>${r.map((z, i) => `<td>${esc(i === 0 ? kwLabel(z) : zahl(z))}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div></details>`;
}
