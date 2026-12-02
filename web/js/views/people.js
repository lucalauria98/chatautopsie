import { esc } from "../util.js";
import { dauer, komma, pct, zahl } from "/core/format.js";
import { serienFarbe } from "../charts.js";

/* Personen-Ansicht. Jeder Score wird zerlegt gezeigt — eine Zahl ohne
   Herleitung ist ein Urteil, eine Zahl mit Herleitung eine Beobachtung. */

const SCORES = [
  { schluessel: "aufwand", titel: "Aufwand", was: "Wie viel Arbeit in den Chat gesteckt wird." },
  { schluessel: "interesse", titel: "Interesse", was: "Wie viel Neugier auf den anderen im Text steckt." },
  { schluessel: "rizz", titel: "Rizz", was: "Wie stark die andere Seite anspringt. Misst nicht dich, sondern die Reaktion." },
  { schluessel: "cringe", titel: "Cringe", was: "Fremdscham-Potenzial des eigenen Schreibverhaltens." },
  { schluessel: "toxizitaet", titel: "Konfliktmuster", was: "Vorwürfe, Schärfe, Unberechenbarkeit. Streit ist normal — Muster nicht." },
];

const ZEILEN = [
  ["Nachrichten", (p, b) => `${zahl(p.n)} (${pct(p.n, b.meta.gesamt)} %)`],
  ["Wörter gesamt", (p) => zahl(p.woerter)],
  ["Wörter je Nachricht", (p) => komma(p.schnitt)],
  ["Antwortzeit (Median)", (p) => dauer(p.medianAntwort)],
  ["Antwortzeit-Spanne", (p) => (p.q1 != null ? `${dauer(p.q1)} – ${dauer(p.q3)}` : "—")],
  ["Fragen", (p) => `${zahl(p.fragen)} (${pct(p.fragen, p.n)} %)`],
  ["Einwort-Antworten", (p) => `${zahl(p.trocken)} (${pct(p.trocken, p.n)} %)`],
  ["Lange Nachrichten (30+ Wörter)", (p) => zahl(p.lang)],
  ["Gesprächsstarts", (p) => zahl(p.starts)],
  ["Gespräche beendet", (p) => zahl(p.enden)],
  ["Doppeltexte", (p) => `${zahl(p.doppel)} (${pct(p.doppel, p.n)} %)`],
  ["Längste Serie am Stück", (p) => zahl(p.serieMax)],
  ["Emojis je Nachricht", (p) => komma(p.emojiDichte)],
  ["Sprachnachrichten", (p) => `${zahl(p.sprache)} (${pct(p.sprache, p.n)} %)`],
  ["Medien", (p) => zahl(p.medien)],
  ["Gelöschte Nachrichten", (p) => zahl(p.geloescht)],
  ["Nachts (0–5 Uhr)", (p) => `${zahl(p.nacht)} (${pct(p.nacht, p.n)} %)`],
  ["Entschuldigungen", (p) => zahl(p.sorry)],
  ["Danke", (p) => zahl(p.dank)],
  ["Vorwurfsmuster", (p) => zahl(p.vorwurf)],
  ["Ich- zu Du-Bezüge", (p) => komma(p.ichDu) + " : 1"],
  ["Entwicklung (letztes zu erstem Drittel)", (p) => Math.round(p.trend * 100) + " %"],
];

export function personenAnsicht(b) {
  return `
  <div class="karte">
    <h2>Alle Kennzahlen im Vergleich</h2>
    <p class="hinweis">Jede Zahl stammt aus Zeitstempel, Absender und Text — mehr enthält ein Chatexport nicht.</p>
    <div class="tabelleUm">
      <table class="daten">
        <thead><tr><th>Kennzahl</th>${b.meta.teilnehmer.map((n, i) =>
          `<th><span class="marker" style="justify-content:flex-end"><i style="background:${serienFarbe(i)}"></i>${esc(n)}</span></th>`).join("")}</tr></thead>
        <tbody>
          ${ZEILEN.map(([label, f]) => `<tr><td>${esc(label)}</td>${
            b.personen.map((p) => `<td>${esc(f(p, b))}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    </div>
  </div>

  ${b.personen.map((p, i) => personenKarte(p, i, b)).join("")}`;
}

function personenKarte(p, index, b) {
  return `
  <div class="karte abstand">
    <h2><span class="marker"><i style="background:${serienFarbe(index)};width:11px;height:11px"></i>${esc(p.name)}</span></h2>
    <p class="hinweis">${esc(charakterZeile(p, b))}</p>

    <div class="raster zwei abstand">
      ${SCORES.map((s) => scoreBlock(p.scores[s.schluessel], s)).join("")}
    </div>

    ${p.topEmojis?.length ? `
    <div class="abstand">
      <div class="label" style="font-size:12px;color:var(--muted);font-weight:600">Meistgenutzte Emojis</div>
      <div class="emojiListe">${p.topEmojis.map(([e, n]) =>
        `<div><span>${esc(e)}</span><small>${zahl(n)}</small></div>`).join("")}</div>
    </div>` : ""}

    ${p.topWoerter?.length ? `
    <div class="abstand">
      <div class="label" style="font-size:12px;color:var(--muted);font-weight:600;margin-bottom:6px">Häufigste Wörter</div>
      <div class="wortListe">${p.topWoerter.map(([w, n]) =>
        `<span>${esc(w)}<b>${zahl(n)}</b></span>`).join("")}</div>
    </div>` : ""}
  </div>`;
}

function scoreBlock(score, def) {
  if (!score) return "";
  if (score.wert == null) return `
  <div>
    <div style="display:flex;align-items:baseline;gap:9px">
      <div class="wert" style="font-size:26px;font-family:'Bricolage Grotesque',sans-serif;font-weight:800;color:var(--muted)">—</div>
      <div>
        <b style="font-size:14px">${esc(def.titel)}</b>
        <div style="font-size:12px;color:var(--muted);line-height:1.4">${esc(score.unbestimmbar || "Nicht bestimmbar.")}</div>
      </div>
    </div>
  </div>`;
  return `
  <div>
    <div style="display:flex;align-items:baseline;gap:9px">
      <div class="wert" style="font-size:26px;font-family:'Bricolage Grotesque',sans-serif;font-weight:800">${score.wert}</div>
      <div>
        <b style="font-size:14px">${esc(def.titel)}</b>
        <div style="font-size:12px;color:var(--muted);line-height:1.4">${esc(def.was)}</div>
      </div>
    </div>
    <div class="zerlegung">
      ${score.teile.map((t) => `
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

/* Ein Satz, der die Person aus ihren eigenen Zahlen beschreibt — ohne Wertung. */
function charakterZeile(p, b) {
  const teile = [];
  teile.push(p.schnitt > 14 ? "Schreibt ausführlich" : p.schnitt < 5 ? "Schreibt knapp" : "Schreibt mittellang");
  teile.push((p.medianAntwort ?? 999) < 15 ? "antwortet sofort" : (p.medianAntwort ?? 0) > 180 ? "lässt sich Zeit" : "antwortet im üblichen Rahmen");
  teile.push(p.fragenQuote > 0.15 ? "fragt viel nach" : p.fragenQuote < 0.07 ? "fragt selten nach" : "fragt gelegentlich nach");
  if (p.starts / Math.max(1, b.gespraech.aktiveTage) > 0.5) teile.push("eröffnet die meisten Gespräche");
  return teile.join(", ") + ".";
}
