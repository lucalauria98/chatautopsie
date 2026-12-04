import { dauer, komma, pct, zahl, datum } from "../core/format.js";

/* Markdown-Export. Kein PDF-Generator, keine Abhängigkeit — Markdown lässt
   sich lesen, versionieren und überall hineinkopieren. */
export function alsMarkdown(b) {
  const z = [];
  const h = (n, t) => z.push("\n" + "#".repeat(n) + " " + t + "\n");
  const p = (t) => z.push(t + "\n");

  z.push(`# Chatautopsie — ${b.meta.titel}\n`);
  p(`*${b.meta.plattformLabel} · ${datum(b.meta.von)} bis ${datum(b.meta.bis)} · ${zahl(b.meta.gesamt)} Nachrichten an ${zahl(b.gespraech.aktiveTage)} Tagen*`);
  /* Die Herkunftszeile muss stimmen: wer die KI-Analyse über einen
     Cloud-Anbieter laufen lässt, soll das im Export schwarz auf weiß sehen. */
  p(b.ki?.anbieter?.cloud
    ? `> Kennzahlen lokal berechnet am ${datum(b.meta.erstellt)}. Für die KI-Analyse gingen Chatausschnitte an ${b.ki.anbieter.label}.`
    : `> Lokal berechnet am ${datum(b.meta.erstellt)}. Diese Datei hat den Rechner nie verlassen.`);

  h(2, "Auf einen Blick");
  z.push("| | " + b.meta.teilnehmer.join(" | ") + " |");
  z.push("|---|" + b.meta.teilnehmer.map(() => "---|").join(""));
  const zeile = (label, f) => z.push(`| ${label} | ` + b.personen.map((x) => f(x)).join(" | ") + " |");
  zeile("Nachrichten", (x) => `${zahl(x.n)} (${pct(x.n, b.meta.gesamt)} %)`);
  zeile("Wörter je Nachricht", (x) => komma(x.schnitt));
  zeile("Antwortzeit (typisch)", (x) => dauer(x.medianAntwort));
  zeile("Fragen", (x) => pct(x.fragen, x.n) + " %");
  zeile("Einwort-Antworten", (x) => pct(x.trocken, x.n) + " %");
  zeile("Gesprächsstarts", (x) => zahl(x.starts));
  zeile("Doppeltexte", (x) => zahl(x.doppel));
  zeile("Aufwand", (x) => x.scores.aufwand.wert);
  zeile("Interesse", (x) => x.scores.interesse.wert);
  zeile("Rizz", (x) => x.scores.rizz.wert ?? "—");
  zeile("Cringe", (x) => x.scores.cringe.wert);
  zeile("Konfliktmuster", (x) => x.scores.toxizitaet.wert);
  z.push("");

  if (b.gespraech.gegenseitigkeit)
    p(`**Gegenseitigkeit: ${b.gespraech.gegenseitigkeit.wert} von 100.** ` +
      b.gespraech.gegenseitigkeit.teile.map((t) => `${t.label} ${t.punkte}/${t.maximal}`).join(" · "));

  h(2, "Red Flags");
  liste(z, b.flaggen.rot, "🚩");
  h(2, "Green Flags");
  liste(z, b.flaggen.gruen, "🟢");

  h(2, "Kommunikations-Coaching");
  for (const c of b.coaching) {
    if (!c.tipps.length && !c.staerken.length) continue;
    h(3, c.name);
    for (const t of c.tipps) {
      p(`**${t.titel}** · ${t.feld} · Priorität ${t.schwere}`);
      p(`- Befund: ${t.befund}`);
      p(`- Warum das zählt: ${t.warum}`);
      t.tun.forEach((x) => p(`- Stattdessen: ${x}`));
      if (t.uebung) p(`- Übung: ${t.uebung}`);
      z.push("");
    }
    if (c.staerken.length) {
      p("*Das läuft gut:*");
      c.staerken.forEach((s) => p(`- **${s.titel}** — ${s.text}`));
    }
  }

  if (b.ki) {
    h(2, "KI-Analyse");
    p(`*Modell: ${b.ki.modell} · ${b.ki.anbieter?.cloud ? `gerechnet bei ${b.ki.anbieter.label}` : "lokal gerechnet"}*`);
    const d = b.ki.diagnose;
    if (d) {
      if (d.fazit) p(d.fazit);
      if (d.dynamik) p(d.dynamik);
      for (const person of d.personen || []) p(`**${person.name}** — ${person.stil} ${person.rolle || ""}`);
      if (d.redflags?.length) { h(3, "Red Flags laut Modell"); d.redflags.forEach((f) => p(`- **${f.titel}** — ${f.warum} „${f.beleg}“`)); }
      if (d.greenflags?.length) { h(3, "Green Flags laut Modell"); d.greenflags.forEach((f) => p(`- **${f.titel}** — ${f.warum} „${f.beleg}“`)); }
      if (d.momente?.length) { h(3, "Schlüsselmomente"); d.momente.forEach((f) => p(`- ${f.was} „${f.beleg}“`)); }
    }
    const c = b.ki.coaching;
    if (c) {
      h(3, `Tipps für ${b.ki.coachFuer}`);
      if (c.kern) p(`> ${c.kern}`);
      for (const t of c.tipps || []) {
        p(`**${t.titel}**`);
        p(`- Beobachtung: ${t.beobachtung}`);
        p(`- Warum: ${t.warum}`);
        p(`- Konkret: ${t.konkret}`);
        if (t.umschreiben?.statt) p(`- Statt „${t.umschreiben.statt}“ → besser: „${t.umschreiben.besser}“`);
        z.push("");
      }
      if (c.staerken?.length) { p("*Stärken:*"); c.staerken.forEach((s) => p(`- ${s}`)); }
      if (c.naechsterSchritt) p(`\n**Nächster Schritt:** ${c.naechsterSchritt}`);
    }
  }

  h(2, "Wie diese Zahlen entstehen");
  p("Alle Kennzahlen stammen aus Zeitstempel, Absender und Text — mehr enthält ein Chatexport nicht. Antwortzeiten zählen nur echte Sprecherwechsel innerhalb von 24 Stunden. Ein Gespräch gilt nach sechs Stunden Stille als beendet. Scores sind gewichtete Summen benannter Bausteine, keine Messwerte: sie beschreiben Muster im Text, nicht Menschen.");

  return z.join("\n");
}

function liste(z, eintraege, symbol) {
  if (!eintraege.length) { z.push("_Nichts gefunden._\n"); return; }
  eintraege.forEach((f) => z.push(`- ${symbol} **${f.titel}** — ${f.befund}`));
  z.push("");
}
