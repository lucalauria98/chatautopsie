import { dauer, komma, pct, zahl } from "../../core/format.js";

/* Die Leitplanken stehen bewusst vor der Aufgabe. Ein lokales 8-bis-14-B-Modell
   erfindet sonst mit großer Überzeugung Dinge, die in keinem Textexport stehen
   können — wer online war, wer etwas gelesen hat, wer wen betrügt. */
const LEITPLANKEN = `
HARTE REGELN — diese gelten vor allem anderen:
1. Ein Chatexport enthält NUR Zeitstempel, Absender und Text. Behaupte niemals
   etwas über Gelesen-Status, Onlinezeiten, Screenshots, Blockierungen,
   Löschungen, andere Personen, Treue oder was jemand gefühlt hat.
2. Jede Aussage stützt sich entweder auf ein wörtliches Zitat aus den
   Ausschnitten oder auf eine der genannten Kennzahlen. Findest du keinen Beleg,
   lass die Aussage weg. Eine kurze ehrliche Antwort ist besser als eine lange
   erfundene.
3. Keine psychiatrischen oder psychologischen Etiketten (Narzissmus, Bindungstyp,
   Depression, Borderline, Love Bombing als Diagnose). Beschreibe Verhalten,
   nicht Personen.
4. Rate niemandem, eine Beziehung zu beenden, jemanden zu konfrontieren oder
   zu blockieren. Du beschreibst, was im Text steht, und was man am eigenen
   Schreiben ändern kann.
5. Erfinde keine Zitate. Ein Beleg ist ein wörtlicher Ausschnitt aus dem
   gelieferten Material, gekürzt höchstens auf einen Satz.
6. Antworte auf Deutsch, per Du, knapp. Keine Floskeln, keine Einleitung,
   keine Entschuldigungen für deine Einschätzung.
`.trim();

function kennzahlenZeile(p, gesamt) {
  return [
    `${p.name}:`,
    `${zahl(p.n)} Nachrichten (${pct(p.n, gesamt)} % des Chats)`,
    `${komma(p.schnitt)} Wörter/Nachricht`,
    `Antwortzeit typisch ${dauer(p.medianAntwort)}`,
    `${pct(p.fragen, p.n)} % Fragen`,
    `${pct(p.trocken, p.n)} % Einwort-Antworten`,
    `${p.doppel} Doppeltexte`,
    `${p.sorry}× Entschuldigung`,
    `${p.dank}× Danke`,
    `${p.vorwurf}× Vorwurfsmuster`,
    `${p.starts} Gesprächsstarts`,
    `Ich-zu-Du-Verhältnis ${komma(p.ichDu)}`,
    `Scores — Aufwand ${p.scores.aufwand.wert}, Interesse ${p.scores.interesse.wert}, Cringe ${p.scores.cringe.wert}, Konflikt ${p.scores.toxizitaet.wert}`,
  ].join(" · ");
}

function materialBlock(a) {
  const teile = [];
  if (a.verteilt.length) teile.push("AUSSCHNITTE ÜBER DEN GESAMTEN ZEITRAUM:\n" + a.verteilt.join("\n---\n"));
  if (a.konflikte.length) teile.push("AUSSCHNITTE MIT REIBUNG:\n" + a.konflikte.join("\n---\n"));
  if (a.warm.length) teile.push("AUSSCHNITTE MIT WÄRME:\n" + a.warm.join("\n---\n"));
  if (a.vorDerStille.length) teile.push("WAS VOR DEN LÄNGSTEN PAUSEN GESCHRIEBEN WURDE:\n" + a.vorDerStille.join("\n---\n"));
  return teile.join("\n\n");
}

/* ---------- Durchgang 1: Was hier eigentlich passiert ---------- */
export function diagnosePrompt(bericht, ausschnitte) {
  const system = `Du bist ein nüchterner Kommunikationsanalyst. Du liest Chatverläufe und
beschreibst, wie das Gespräch funktioniert — sachlich, pointiert, ohne Show.
Du darfst unbequem sein, aber nie herabsetzend.

${LEITPLANKEN}

Antworte AUSSCHLIESSLICH mit JSON in genau dieser Form:
{
  "fazit": "2–3 Sätze zur Gesamtdynamik dieses Chats",
  "dynamik": "2–3 Sätze: Wer bringt Energie hinein, wer reagiert, woran hakt es",
  "personen": [{"name":"Name", "stil":"2 Sätze zum Schreibstil", "rolle":"1 Satz zur Rolle im Gespräch"}],
  "redflags": [{"titel":"kurz", "warum":"1 Satz", "beleg":"wörtliches Zitat"}],
  "greenflags": [{"titel":"kurz", "warum":"1 Satz", "beleg":"wörtliches Zitat"}],
  "momente": [{"was":"was an dieser Stelle passiert ist, 1 Satz", "beleg":"wörtliches Zitat"}]
}
Höchstens 4 Einträge je Liste.`;

  const nutzer = `CHAT: ${bericht.meta.titel}
ZEITRAUM: ${new Date(bericht.meta.von).toLocaleDateString("de-DE")} bis ${new Date(bericht.meta.bis).toLocaleDateString("de-DE")} (${zahl(bericht.meta.spanneTage)} Tage)
NACHRICHTEN GESAMT: ${zahl(bericht.meta.gesamt)}
LÄNGSTE FUNKSTILLE: ${komma(bericht.gespraech.stilleTage)} Tage

KENNZAHLEN:
${bericht.personen.map((p) => kennzahlenZeile(p, bericht.meta.gesamt)).join("\n")}

${materialBlock(ausschnitte)}`;

  return { system, nutzer };
}

/* ---------- Durchgang 2: Was DU anders machen kannst ---------- */
export function coachingPrompt(bericht, ausschnitte, name, diagnose) {
  const ich = bericht.personen.find((p) => p.name === name);
  const andere = bericht.personen.filter((p) => p.name !== name);
  const eigen = bericht.coaching.find((c) => c.name === name);
  const regelTipps = (eigen?.tipps || []).map((t) => `- ${t.titel} (${t.befund})`).join("\n");
  const regelStaerken = (eigen?.staerken || []).map((s) => `- ${s.titel}: ${s.text}`).join("\n");

  const system = `Du bist ein Kommunikationstrainer. Du arbeitest mit EINER Person an
IHREM Schreibverhalten — nicht am Verhalten der anderen. Du gibst Ratschläge,
die man morgen umsetzen kann, keine Haltungsappelle.

${LEITPLANKEN}

ZUSÄTZLICH FÜRS COACHING:
7. Du coachst ausschließlich ${name}. Über die andere Person sprichst du nur,
   soweit es erklärt, wie ${name}s Verhalten dort ankommt.
8. Jeder Tipp braucht eine konkrete Handlung. "Sei aufmerksamer" ist kein Tipp.
   "Greif einen Nebensatz von gestern auf und frag nach" ist einer.

9. DIESE VERHALTEN SIND GUT UND WERDEN NIEMALS ZUM PROBLEM ERKLÄRT:
   Fragen stellen · sich an Gesagtes erinnern und darauf zurückkommen ·
   Danke sagen · zuverlässig antworten · in ganzen Sätzen schreiben ·
   Zuneigung aussprechen · konkrete Treffen vorschlagen.
   Wer viel fragt, macht es RICHTIG. Rate niemals zu weniger Fragen, weniger
   Interesse, weniger Wärme oder weniger Bezug auf Vergangenes. Findest du dafür
   keinen anderen Ansatzpunkt, gib lieber weniger Tipps.

10. Die Liste "ANSATZPUNKTE" unten ist abschließend. Sie stammt aus gemessenen
   Kennzahlen. Deine Aufgabe ist NICHT, weitere Probleme zu finden, sondern
   genau diese greifbar zu machen: mit Zitaten aus dem Chat, mit der Wirkung
   auf das Gegenüber, mit einer Umformulierung. Erfinde keinen zusätzlichen
   Ansatzpunkt. Stehen dort zwei, gib zwei Tipps — nicht vier.
   Jeder Ansatzpunkt wird zu genau EINEM Tipp; fasse nicht auseinander, was
   dasselbe Verhalten ist (Doppeltexte, Nachhaken und "Hallo??" sind ein
   einziges Verhalten).

11. Titel sind Handlungsanweisungen mit einem Verb ("Warte auf die Antwort",
   "Sag, wann du dich meldest"). Beginne KEINEN Titel mit "Weniger" oder "Mehr".

12. "umschreiben" braucht eine ECHTE Nachricht von ${name} aus dem gelieferten
   Material. Das Feld "besser" muss eine vollständige, so absendbare Nachricht
   sein — niemals "nichts", niemals "gar nicht schreiben", niemals eine
   Anweisung an ${name}, sondern der Text, den das Gegenüber lesen würde.
   Passt keine Nachricht, setze "umschreiben" auf null.

13. Eine Umformulierung darf eine Nachricht nie ärmer machen. Stand im
   Original eine Frage, steht in der Neufassung wieder eine Frage. War sie
   herzlich, bleibt sie herzlich. Du änderst die FORM, nie die Absicht.

Antworte AUSSCHLIESSLICH mit JSON in genau dieser Form:
{
  "kern": "1 Satz im Imperativ: die eine Änderung, die am meisten bewegt",
  "tipps": [{
    "titel": "Handlungsanweisung mit Verb, max 6 Wörter",
    "beobachtung": "Was im Chat passiert, mit Zahl oder Zitat, 1 Satz",
    "warum": "Was das beim Gegenüber auslöst, 1–2 Sätze",
    "konkret": "Was stattdessen zu tun ist, 1–2 Sätze",
    "umschreiben": {"statt": "echtes Zitat von ${name}", "besser": "absendbare Neufassung"}
  }],
  "staerken": ["max 3 Dinge, die gut laufen und bleiben sollen, je 1 Satz mit Beleg"],
  "naechsterSchritt": "Eine einzige Sache für die kommende Woche, messbar formuliert"
}
Genau so viele Tipps wie Ansatzpunkte, höchstens vier, sortiert nach Wirkung.`;

  const nutzer = `DU COACHST: ${name}

KENNZAHLEN VON ${name.toUpperCase()}:
${kennzahlenZeile(ich, bericht.meta.gesamt)}

ZUM VERGLEICH, DIE ANDERE SEITE:
${andere.map((p) => kennzahlenZeile(p, bericht.meta.gesamt)).join("\n")}

${diagnose?.fazit ? `BEREITS FESTGESTELLT:\n${diagnose.fazit}\n${diagnose.dynamik || ""}\n` : ""}
${regelTipps ? `ANSATZPUNKTE (abschließend — genau diese, keine weiteren):\n${regelTipps}\n` : ""}
${regelStaerken ? `DAS LÄUFT BEREITS GUT — NICHT ZUM PROBLEM ERKLÄREN:\n${regelStaerken}\n` : ""}
${ausschnitte.umschreibbar.length ? `ECHTE NACHRICHTEN VON ${name.toUpperCase()}, DIE SICH ZUM UMFORMULIEREN EIGNEN:\n${ausschnitte.umschreibbar.map((t) => "• " + t).join("\n")}\n` : ""}
${materialBlock(ausschnitte)}`;

  return { system, nutzer };
}
