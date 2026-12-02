import { pct, komma, dauer, zahl, anteil } from "./format.js";

/* Flaggen sind Beobachtungen mit Beleg, keine Diagnosen. Jede Zeile nennt
   die Zahl, aus der sie stammt — damit man widersprechen kann. */
export function flaggen(k) {
  const rot = [], gruen = [];
  const add = (liste, titel, befund, person = null) => liste.push({ titel, befund, person });

  for (const n of k.namen) {
    const p = k.P[n];
    const q = (x) => anteil(x, p.n);

    /* --- Rot --- */
    if (p.trockenQuote > 0.45)
      add(rot, `${n} textet trocken`, `${pct(p.trocken, p.n)} % der Nachrichten sind höchstens zwei Wörter lang. Ein blankes "Ok" ist keine Unterhaltung.`, n);
    if ((p.medianAntwort ?? 0) > 240)
      add(rot, `${n} lässt warten`, `Typische Antwortzeit: ${dauer(p.medianAntwort)}.`, n);
    if (p.launisch > 12 && p.q1 != null)
      add(rot, `${n} ist heiß und kalt`, `Mal ${dauer(p.q1)}, mal ${dauer(p.q3)}. Dieses Schwanken ist das klassische Breadcrumbing-Muster.`, n);
    if (q(p.liegenGelassen) > 0.02)
      add(rot, `${n} lässt Nachrichten liegen`, `${p.liegenGelassen}-mal blieb eine Nachricht länger als zwei Tage unbeantwortet.`, n);
    if (q(p.vorwurf) > 0.02)
      add(rot, `${n} arbeitet mit Vorwürfen`, `Muster wie "immer", "nie", "typisch", "vergiss es" — ${p.vorwurf}-mal.`, n);
    if (p.fragenQuote < 0.06 && p.n > 100)
      add(rot, `${n} fragt fast nie etwas`, `Nur ${pct(p.fragen, p.n)} % der Nachrichten enthalten eine Frage.`, n);
    if (p.trend < 0.45 && k.gesamt > 300)
      add(rot, `${n} zieht sich zurück`, `Im letzten Drittel nur noch ${Math.round(p.trend * 100)} % der ursprünglichen Nachrichtenmenge.`, n);
    if (q(p.sorry) > 0.04)
      add(rot, `${n} entschuldigt sich zu oft`, `${p.sorry} Entschuldigungen bei ${zahl(p.n)} Nachrichten.`, n);
    if (p.nachtQuote > 0.12)
      add(rot, `${n} schreibt nachts`, `${pct(p.nacht, p.n)} % zwischen 0 und 5 Uhr.`, n);
    if (p.ichDu > 3.5 && p.n > 80)
      add(rot, `${n} spricht vor allem über sich`, `Auf jedes "du" kommen ${komma(p.ichDu)} Ich-Bezüge.`, n);
    if (q(p.grob) > 0.03)
      add(rot, `${n} wird derb`, `${p.grob} Nachrichten mit Beschimpfungen oder Flüchen.`, n);

    /* --- Grün --- */
    if (p.fragenQuote > 0.18)
      add(gruen, `${n} fragt nach`, `${pct(p.fragen, p.n)} % der Nachrichten sind Fragen. Echtes Interesse.`, n);
    if ((p.medianAntwort ?? 999) < 20)
      add(gruen, `${n} antwortet verlässlich`, `Typisch ${dauer(p.medianAntwort)}. Keine Spielchen.`, n);
    if (p.launisch < 6 && p.antwortenAnzahl > 20)
      add(gruen, `${n} ist berechenbar`, `Die Antwortzeiten schwanken kaum — gleiches Verhalten an guten wie an schlechten Tagen.`, n);
    if (p.trend > 1.3)
      add(gruen, `${n} taut auf`, `Im letzten Drittel ${Math.round(p.trend * 100)} % der anfänglichen Nachrichtenmenge.`, n);
    if (p.schnitt > 12)
      add(gruen, `${n} schreibt richtige Sätze`, `${komma(p.schnitt)} Wörter pro Nachricht.`, n);
    if (q(p.dank) > 0.03)
      add(gruen, `${n} bedankt sich`, `${p.dank}-mal Danke. Anerkennung ist die billigste Währung und wird selten ausgegeben.`, n);
    if (q(p.planung) > 0.06)
      add(gruen, `${n} macht Vorschläge`, `${p.planung} Nachrichten drehen sich um konkrete Treffen oder Termine.`, n);
  }

  if (k.namen.length === 2) {
    const [x, y] = k.namen;
    const anteilX = k.P[x].n / k.gesamt;
    if (anteilX > 0.68 || anteilX < 0.32)
      add(rot, "Schiefe Verteilung", `${Math.round(Math.max(anteilX, 1 - anteilX) * 100)} % aller Nachrichten kommen von einer Person. Der Chat wird getragen, nicht geführt.`);
    else
      add(gruen, "Ausgeglichener Redeanteil", `${Math.round(anteilX * 100)} zu ${Math.round((1 - anteilX) * 100)}. Beide sind beteiligt.`);

    if (k.stilleTage > 21)
      add(rot, "Lange Funkstille", `${komma(k.stilleTage)} Tage ohne ein einziges Wort.`);
    if (k.aktiveTage > 120)
      add(gruen, "Ausdauer", `An ${zahl(k.aktiveTage)} verschiedenen Tagen wurde geschrieben.`);
    if (k.gegenseitigkeit && k.gegenseitigkeit.wert > 70)
      add(gruen, "Gegenseitiges Gespräch", `Gegenseitigkeit ${k.gegenseitigkeit.wert} von 100 — Aufwand, Fragen und Tempo liegen nah beieinander.`);
  }

  return { rot, gruen };
}
