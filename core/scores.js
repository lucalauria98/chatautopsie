import { norm, anteil } from "./format.js";

/* Jeder Score ist eine gewichtete Summe benannter Bausteine. Die Bausteine
   werden mitgeliefert, nicht versteckt — eine Zahl ohne Herleitung ist ein
   Urteil, eine Zahl mit Herleitung ist eine Beobachtung. */
function bauen(teile) {
  const wert = Math.min(99, Math.round(teile.reduce((s, t) => s + t.punkte, 0)));
  return { wert, teile: teile.map((t) => ({ ...t, punkte: Math.round(t.punkte) })) };
}
const teil = (label, anteilWert, gewicht, erklaerung) => ({
  label, punkte: anteilWert * gewicht, maximal: gewicht, erklaerung,
});

/** Fremdscham-Potenzial des eigenen Schreibverhaltens. */
export function cringe(p) {
  return bauen([
    teil("Doppeltexte", norm(p.doppelQuote, 0.22), 24, "Nachschieben, bevor geantwortet wurde"),
    teil("Emoji-Dichte", norm(p.emojiDichte, 1.6), 14, "Emojis pro Nachricht"),
    teil("Lach-Reflex", norm(anteil(p.lacher, p.n), 0.3), 14, "haha als Satzzeichen"),
    teil("Entschuldigungen", norm(anteil(p.sorry, p.n), 0.06), 14, "Sorry ohne Anlass"),
    teil("Rufzeichen & Caps", norm(anteil(p.rufzeichen + p.caps, p.n), 0.12), 12, "Lautstärke im Text"),
    teil("Nachtnachrichten", norm(p.nachtQuote, 0.14), 12, "geschrieben zwischen 0 und 5 Uhr"),
    teil("Gesprächsstarts", norm(anteil(p.starts, p.n), 0.2), 10, "wie oft du anfängst"),
  ]);
}

/** Wie stark die andere Seite auf dich anspringt. Misst nicht dich, sondern die Reaktion.
 *
 *  Nur für Zweiergespräche. In einer Gruppe steht im Export nicht, wer auf wen
 *  antwortet — eine Zahl daraus wäre geraten, also gibt es keine. */
export function rizz(p, andere) {
  if (andere.length !== 1) {
    return {
      wert: null,
      teile: [],
      unbestimmbar: "In Gruppenchats steht im Export nicht, wer auf wen antwortet. Deshalb lässt sich der Rizz hier nicht bestimmen.",
    };
  }
  const o = andere[0];
  return bauen([
    teil("Sie antworten schnell", 1 - norm(o.medianAntwort ?? 600, 240), 26, "typische Antwortzeit der Gegenseite"),
    teil("Sie schreiben lang zurück", norm(o.schnitt / Math.max(0.5, p.schnitt), 1.4), 22, "Wortanzahl im Verhältnis zu deiner"),
    teil("Sie fragen zurück", norm(o.fragenQuote, 0.3), 20, "Fragen an dich"),
    teil("Sie lachen mit", norm(anteil(o.lacher, o.n), 0.3), 16, "Humor kommt an"),
    teil("Flirtsignale zurück", norm(anteil(o.flirt, o.n), 0.18), 16, "warme Signale in deine Richtung"),
  ]);
}

/** Konfliktmuster. Bewusst hoch angesetzte Schwellen — Streit ist normal, Muster nicht. */
export function toxizitaet(p) {
  return bauen([
    teil("Vorwurfsmuster", norm(anteil(p.vorwurf, p.n), 0.05), 32, "immer, nie, typisch, vergiss es"),
    teil("Derbe Sprache", norm(anteil(p.grob, p.n), 0.06), 22, "Beschimpfungen und Flüche"),
    teil("Schreien (Caps)", norm(anteil(p.caps, p.n), 0.05), 16, "komplett großgeschriebene Nachrichten"),
    teil("Launische Antwortzeiten", norm((p.launisch - 1) / 24, 1), 16, "mal sofort, mal tagelang"),
    teil("Lässt liegen", norm(anteil(p.liegenGelassen, p.n), 0.03), 14, "Nachrichten über zwei Tage unbeantwortet"),
  ]);
}

/** Wie viel Arbeit jemand in den Chat steckt. */
export function aufwand(p, gesamt) {
  return bauen([
    teil("Redeanteil", norm(anteil(p.n, gesamt), 0.6), 22, "Anteil an allen Nachrichten"),
    teil("Nachrichtenlänge", norm(p.schnitt, 16), 22, "Wörter pro Nachricht"),
    teil("Gesprächsstarts", norm(anteil(p.starts, Math.max(1, p.n)), 0.18), 20, "wer das Gespräch eröffnet"),
    teil("Antwortgeschwindigkeit", 1 - norm(p.medianAntwort ?? 600, 300), 20, "wie schnell du reagierst"),
    teil("Planungsinitiative", norm(anteil(p.planung, p.n), 0.1), 16, "Treffen und Termine vorschlagen"),
  ]);
}

/** Wie viel Neugier auf den anderen im Text steckt. Der wichtigste Score fürs Coaching. */
export function interesse(p) {
  const duFokus = 1 - norm(p.ichDu, 3);     // sehr hohe Ich-Quote = wenig Interesse
  return bauen([
    teil("Fragen gestellt", norm(p.fragenQuote, 0.25), 30, "Anteil Nachrichten mit Frage"),
    teil("Blick auf den anderen", duFokus, 22, "Verhältnis von Ich- zu Du-Bezügen"),
    teil("Ausführlichkeit", norm(p.schnitt, 14), 18, "echte Sätze statt Signale"),
    teil("Dankbarkeit", norm(anteil(p.dank, p.n), 0.06), 15, "Danke, das ist lieb"),
    teil("Verlässlichkeit", 1 - norm(p.launisch - 1, 14), 15, "gleichmäßiges Antwortverhalten"),
  ]);
}

/** Gegenseitigkeit des Gesprächs als Ganzes — 0 schief, 100 ausgeglichen. */
export function gegenseitigkeit(k) {
  if (k.namen.length !== 2) return null;
  const [a, b] = k.namen.map((n) => k.P[n]);
  const gl = (x, y) => 1 - Math.abs(x - y) / Math.max(1e-9, x + y);
  const teile = [
    teil("Redeanteil", gl(a.n, b.n), 25, "gleich viele Nachrichten"),
    teil("Gesprächsstarts", gl(a.starts, b.starts), 25, "beide fangen an"),
    teil("Fragen", gl(a.fragen, b.fragen), 20, "beide fragen nach"),
    teil("Antwortzeit", gl(1 / Math.max(1, a.medianAntwort ?? 600), 1 / Math.max(1, b.medianAntwort ?? 600)), 15, "ähnliches Tempo"),
    teil("Nachrichtenlänge", gl(a.schnitt, b.schnitt), 15, "ähnlicher Aufwand pro Nachricht"),
  ];
  return bauen(teile);
}

/** Hängt alle Scores an die Personen. */
export function scoresRechnen(k) {
  for (const n of k.namen) {
    const p = k.P[n];
    p.scores = {
      cringe: cringe(p),
      toxizitaet: toxizitaet(p),
      aufwand: aufwand(p, k.gesamt),
      interesse: interesse(p),
    };
  }
  for (const n of k.namen) {
    const andere = k.namen.filter((o) => o !== n).map((o) => k.P[o]);
    k.P[n].scores.rizz = rizz(k.P[n], andere);
  }
  k.gegenseitigkeit = gegenseitigkeit(k);
  return k;
}
