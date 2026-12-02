#!/usr/bin/env node
/* Selbsttest ohne Testbibliothek: Behauptung, Prüfung, Zählung.
   Läuft in unter einer Sekunde und braucht weder Netz noch Ollama. */
import { analysieren } from "../core/analyze.js";
import { lesen } from "../core/adapters/index.js";
import { coachingPruefen } from "../server/ai/pruefen.js";
import { textAusZip, istZip } from "../server/zip.js";
import { baueChat } from "./fixture.js";

let bestanden = 0, gescheitert = 0;
const pruefe = (name, bedingung, zusatz = "") => {
  if (bedingung) { bestanden++; console.log(`  ✓ ${name}`); }
  else { gescheitert++; console.log(`  ✗ ${name}${zusatz ? " — " + zusatz : ""}`); }
};
const gruppe = (n) => console.log(`\n${n}`);

/* --- Parser --- */
gruppe("Parser");
const schief = analysieren({ name: "Ben.txt", text: baueChat({ muster: "schief" }) });
pruefe("liest WhatsApp-Export", schief.meta.gesamt > 1000, `${schief.meta.gesamt} Nachrichten`);
pruefe("erkennt beide Teilnehmer", schief.meta.teilnehmer.length === 2, schief.meta.teilnehmer.join());
pruefe("Zeitraum stimmt", schief.meta.spanneTage === 119, `${schief.meta.spanneTage} Tage`);
pruefe("verwirft Systemzeilen",
  !analysieren({ name: "x.txt", text: "[01.02.2024, 10:00:00] Nachrichten und Anrufe sind Ende-zu-Ende-verschlüsselt.\n[01.02.2024, 10:01:00] Anna: Hi\n[01.02.2024, 10:02:00] Ben: Hey" })
    .meta.teilnehmer.includes("Nachrichten und Anrufe sind Ende-zu-Ende-verschlüsselt"));

for (const [name, text] of [
  ["Android mit Punkten", "01.03.2024, 10:00 - Anna: Hallo\n01.03.2024, 10:05 - Ben: Hi"],
  ["iOS mit AM/PM", "[3/1/24, 10:00:00 AM] Anna: Hello\n[3/1/24, 2:00:00 PM] Ben: Hi"],
  ["ISO-Datum", "[2024-03-01, 10:00:00] Anna: Hallo\n[2024-03-01, 10:05:00] Ben: Hi"],
]) pruefe(name, lesen({ name: "x.txt", text }).nachrichten.length === 2);

pruefe("weist Unlesbares ab", (() => {
  try { analysieren({ name: "x.txt", text: "kein chat hier" }); return false; }
  catch (e) { return e.code === "FORMAT_UNBEKANNT"; }
})());

/* --- Kennzahlen --- */
gruppe("Kennzahlen");
const anna = schief.personen.find((p) => p.name === "Anna");
const ben = schief.personen.find((p) => p.name === "Ben");
pruefe("erkennt den Vielschreiber", anna.n > ben.n * 2, `${anna.n} zu ${ben.n}`);
pruefe("erkennt Einwort-Antworten", ben.trockenQuote > 0.9, `${Math.round(ben.trockenQuote * 100)} %`);
pruefe("erkennt Fragen", anna.fragenQuote > 0.9, `${Math.round(anna.fragenQuote * 100)} %`);
pruefe("Stundensumme = Nachrichtenzahl", anna.stunden.reduce((a, b) => a + b, 0) === anna.n);
pruefe("Antwort-Histogramm gefüllt", ben.antwortToepfe.reduce((a, b) => a + b, 0) === ben.antwortenAnzahl);
pruefe("Rohliste der Antwortzeiten verworfen", anna.antworten === undefined);

/* --- Scores --- */
gruppe("Scores");
pruefe("Aufwand höher beim Vielschreiber", anna.scores.aufwand.wert > ben.scores.aufwand.wert);
pruefe("Interesse höher beim Fragesteller", anna.scores.interesse.wert > ben.scores.interesse.wert);
pruefe("alle Scores in 0..99", schief.personen.every((p) =>
  Object.values(p.scores).every((s) => s.wert === null || (s.wert >= 0 && s.wert <= 99))));
pruefe("Scores zeigen ihre Bausteine", anna.scores.cringe.teile.length > 3);
pruefe("Gegenseitigkeit erkennt Schieflage", schief.gespraech.gegenseitigkeit.wert < 55,
  String(schief.gespraech.gegenseitigkeit.wert));

const paar = analysieren({ name: "x.txt", text: baueChat({ muster: "gleich" }) });
pruefe("Gegenseitigkeit erkennt Gleichgewicht", paar.gespraech.gegenseitigkeit.wert > 80,
  String(paar.gespraech.gegenseitigkeit.wert));

const gruppeChat = analysieren({ name: "g.txt", text:
  Array.from({ length: 200 }, (_, i) => `[0${(i % 9) + 1}.03.2024, 1${i % 9}:${String(i % 60).padStart(2, "0")}:00] ${["Anna", "Ben", "Cleo"][i % 3]}: Nachricht ${i} mit Text?`).join("\n") });
pruefe("Rizz im Gruppenchat unbestimmbar", gruppeChat.personen[0].scores.rizz.wert === null);
pruefe("Gruppenchat nennt den Grund", Boolean(gruppeChat.personen[0].scores.rizz.unbestimmbar));

/* --- Flaggen und Coaching --- */
gruppe("Flaggen und Coaching");
pruefe("findet rote Flaggen", schief.flaggen.rot.length > 0, `${schief.flaggen.rot.length}`);
pruefe("jede Flagge nennt einen Befund", schief.flaggen.rot.every((f) => f.befund?.length > 10));
pruefe("Coaching für jede Person", schief.coaching.length === 2);
pruefe("Tipps nennen konkrete Handlungen",
  schief.coaching.every((c) => c.tipps.every((t) => Array.isArray(t.tun) && t.tun.length > 0)));
pruefe("Tipps nach Wirkung sortiert", schief.coaching.every((c) => {
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  return c.tipps.every((t, i) => i === 0 || rang[c.tipps[i - 1].schwere] <= rang[t.schwere]);
}));

/* --- Nachkontrolle der KI-Antwort --- */
gruppe("Nachkontrolle der Modellantwort");
const faelle = [
  ["blockt weniger Fragen", { titel: "Weniger Fragen stellen", konkret: "Stell nicht so viele Fragen." }, 0],
  ["blockt gedämpfte Wärme", { titel: "Zeig Gefühle subtiler", konkret: "Drück deine Begeisterung subtiler aus." }, 0],
  ["blockt Erinnerungsverbot", { titel: "Vermeide alte Themen", konkret: "Vermeide es, frühere Aussagen aufzugreifen." }, 0],
  ["lässt Emoji-Rat durch", { titel: "Sei sparsamer mit Emojis", konkret: "Nutze weniger Emojis." }, 1],
  ["lässt Tempo-Rat durch", { titel: "Sag wann du dich meldest", konkret: "Gib kurz Bescheid." }, 1],
];
for (const [name, tipp, erwartet] of faelle)
  pruefe(name, coachingPruefen({ tipps: [tipp] }, 3).coaching.tipps.length === erwartet);

pruefe("verwirft „Besser: Nichts“",
  coachingPruefen({ tipps: [{ titel: "X", konkret: "y", umschreiben: { statt: "Hallo??", besser: "Nichts." } }] }, 3)
    .coaching.tipps[0].umschreiben === null);
pruefe("verwirft Frage-zu-Aussage-Umbau",
  coachingPruefen({ tipps: [{ titel: "X", konkret: "y", umschreiben: { statt: "Wie war dein Tag?", besser: "Ich hatte einen langen Tag." } }] }, 3)
    .coaching.tipps[0].umschreiben === null);
pruefe("behält Frage-zu-Frage-Umbau",
  coachingPruefen({ tipps: [{ titel: "X", konkret: "y", umschreiben: { statt: "Wie war dein Tag?", besser: "Wie lief die Präsentation?" } }] }, 3)
    .coaching.tipps[0].umschreiben !== null);
pruefe("begrenzt auf die gemessenen Befunde",
  coachingPruefen({ tipps: Array.from({ length: 6 }, (_, i) => ({ titel: "T" + i, konkret: "verschiedenes " + i })) }, 2)
    .coaching.tipps.length === 2);
pruefe("entfernt Dubletten derselben Verhaltensklasse",
  coachingPruefen({ tipps: [
    { titel: "Lass Hallo?? weg", konkret: "Nicht nachschieben." },
    { titel: "Warte auf die Antwort", konkret: "Warte, bevor du erneut schreibst." },
  ] }, 3).coaching.tipps.length === 1);

/* --- ZIP --- */
gruppe("ZIP");
pruefe("erkennt kein ZIP in reinem Text", !istZip(Buffer.from("[01.02.2024, 10:00:00] A: hi")));

console.log(`\n${bestanden} bestanden, ${gescheitert} gescheitert\n`);
process.exit(gescheitert ? 1 : 0);
