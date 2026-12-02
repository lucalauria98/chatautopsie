import { pct, komma, dauer, anteil } from "./format.js";

/* Regelbasiertes Coaching: funktioniert ohne KI, ist reproduzierbar und
   nachprüfbar. Die KI ergänzt das später um Umformulierungen aus echten
   Nachrichten — sie ersetzt diese Regeln nicht.

   Jede Regel nennt drei Dinge:
     befund  — die Zahl, die sie ausgelöst hat
     warum   — was dieses Verhalten beim Gegenüber auslöst
     tun     — was man konkret stattdessen macht                      */

const REGELN = [
  {
    id: "trockene-antworten",
    feld: "Klarheit",
    trifft: (p) => p.trockenQuote > 0.4 && p.n > 50,
    schwere: (p) => (p.trockenQuote > 0.55 ? "hoch" : "mittel"),
    titel: "Gib deinen Antworten einen Haken",
    befund: (p) => `${pct(p.trocken, p.n)} % deiner Nachrichten sind höchstens zwei Wörter lang.`,
    warum: "Ein Einwort-Ok beendet einen Gesprächsfaden, ohne dass du es merkst. Der andere hat dann die Wahl: neues Thema erfinden oder aufhören. Beides kostet ihn Energie, die du gerade gespart hast.",
    tun: [
      "Hänge an jedes Ok einen halben Satz: „Ok, und wie lief es dann?“",
      "Wenn du wirklich keine Zeit hast, sag genau das — „bin grad im Termin, melde mich um sechs“ ist kein Abbruch, sondern ein Versprechen.",
    ],
    uebung: "Nimm heute drei Nachrichten und antworte auf jede mit einer Rückfrage statt einer Bestätigung.",
  },
  {
    id: "keine-fragen",
    feld: "Zuhören",
    trifft: (p) => p.fragenQuote < 0.08 && p.n > 80,
    schwere: () => "hoch",
    titel: "Stell mehr Fragen",
    befund: (p) => `Nur ${pct(p.fragen, p.n)} % deiner Nachrichten enthalten eine Frage.`,
    warum: "Ohne Fragen wird aus einem Gespräch ein Wechsel von zwei Monologen. Der andere erzählt nicht weniger, weil er nichts zu sagen hätte, sondern weil nichts ihn dazu einlädt.",
    tun: [
      "Frage nach dem Konkreten, nicht nach dem Allgemeinen: statt „wie war dein Tag“ lieber „und was hat dein Chef dann gesagt“.",
      "Greif einen Nebensatz von vorhin auf. Menschen erwähnen Wichtiges beiläufig.",
    ],
    uebung: "Ziel für die nächste Woche: jede vierte Nachricht endet mit einem Fragezeichen.",
  },
  {
    id: "ich-lastig",
    feld: "Zuhören",
    trifft: (p) => p.ichDu > 3 && p.n > 80,
    schwere: (p) => (p.ichDu > 5 ? "hoch" : "mittel"),
    titel: "Dreh den Blick öfter zum anderen",
    befund: (p) => `Auf jedes „du“ kommen bei dir ${komma(p.ichDu)} Ich-Bezüge.`,
    warum: "Über sich zu reden ist keine Schwäche — aber wenn das Verhältnis dauerhaft kippt, entsteht beim Gegenüber der Eindruck, Publikum zu sein statt Gesprächspartner.",
    tun: [
      "Erzähl deine Sache, und häng eine Frage an, die zum Gegenüber zurückführt.",
      "Merk dir ein Detail aus der letzten Woche und komm darauf zurück. Das wirkt stärker als jede große Geste.",
    ],
    uebung: "Lies deine letzten zehn Nachrichten. Wie viele handeln von dir?",
  },
  {
    id: "doppeltexte",
    feld: "Tempo",
    trifft: (p) => p.doppelQuote > 0.18 && p.n > 50,
    schwere: (p) => (p.doppelQuote > 0.28 ? "hoch" : "mittel"),
    titel: "Lass die zweite Nachricht weg",
    befund: (p) => `${pct(p.doppel, p.n)} % deiner Nachrichten schiebst du nach, bevor eine Antwort da war.`,
    warum: "Nachschieben liest sich als Ungeduld, auch wenn es als Freundlichkeit gemeint ist. Und es nimmt dem anderen den Anlass zu antworten — auf drei Nachrichten antwortet man schwerer als auf eine.",
    tun: [
      "Schreib alles in eine Nachricht, auch wenn sie dadurch länger wird.",
      "Wenn du nach zwei Tagen nachhaken willst: ein neuer Gedanke, kein „?“ und kein „hallo??“.",
    ],
    uebung: "Warte beim nächsten Mal, bis geantwortet wurde. Wenn es dich nervös macht, ist genau das die Information.",
  },
  {
    id: "vorwuerfe",
    feld: "Konflikt",
    trifft: (p) => anteil(p.vorwurf, p.n) > 0.02,
    schwere: (p) => (anteil(p.vorwurf, p.n) > 0.04 ? "hoch" : "mittel"),
    titel: "Tausch Vorwürfe gegen Ich-Sätze",
    befund: (p) => `${p.vorwurf}-mal Muster wie „immer“, „nie“, „typisch“, „vergiss es“.`,
    warum: "„Du machst immer …“ ist als Verallgemeinerung schnell widerlegt — ein Gegenbeispiel reicht. Damit geht es im nächsten Schritt nicht mehr um dein Anliegen, sondern um Beweisführung.",
    tun: [
      "Benenne den Vorfall statt das Muster: „gestern Abend“ statt „immer“.",
      "Sag, was es mit dir macht, nicht was der andere ist: „Ich war verunsichert, als …“",
      "Häng eine Bitte an. Kritik ohne Bitte ist nur ein Urteil.",
    ],
    uebung: "Nimm deinen letzten Vorwurf und schreib ihn um: Ereignis, Gefühl, Bitte.",
  },
  {
    id: "launisch",
    feld: "Tempo",
    trifft: (p) => p.launisch > 12 && p.antwortenAnzahl > 20,
    schwere: () => "mittel",
    titel: "Mach dein Tempo berechenbar",
    befund: (p) => `Deine Antwortzeiten schwanken zwischen ${dauer(p.q1)} und ${dauer(p.q3)}.`,
    warum: "Unregelmäßigkeit erzeugt beim Gegenüber Deutungsarbeit: Was bedeutet es diesmal? Dieses Rätselraten ist anstrengender als jede lange Antwortzeit, die verlässlich ist.",
    tun: [
      "Wenn du länger brauchst, sag kurz Bescheid. Ein „melde mich heute Abend“ kostet vier Sekunden.",
      "Such dir ein realistisches Tempo und halte es — lieber verlässlich langsam als unberechenbar schnell.",
    ],
  },
  {
    id: "entschuldigungen",
    feld: "Grenzen",
    trifft: (p) => anteil(p.sorry, p.n) > 0.035 && p.n > 60,
    schwere: () => "mittel",
    titel: "Hör auf, dich für Kleinigkeiten zu entschuldigen",
    befund: (p) => `${p.sorry} Entschuldigungen — das ist jede ${Math.round(p.n / Math.max(1, p.sorry))}. Nachricht.`,
    warum: "Entschuldigungen für Nichtigkeiten verlieren ihre Wirkung für die Momente, in denen sie zählen. Nebenbei signalisieren sie, dass du dich für deine bloße Anwesenheit rechtfertigst.",
    tun: [
      "„Sorry für die späte Antwort“ wird zu „danke fürs Warten“. Gleiche Höflichkeit, andere Haltung.",
      "Entschuldige dich für Taten, nicht für Bedürfnisse. Nachfragen ist keine Zumutung.",
    ],
  },
  {
    id: "nachtschreiber",
    feld: "Grenzen",
    trifft: (p) => p.nachtQuote > 0.1 && p.n > 60,
    schwere: () => "niedrig",
    titel: "Prüf, was die Uhrzeit mit dem Inhalt macht",
    befund: (p) => `${pct(p.nacht, p.n)} % deiner Nachrichten entstehen zwischen 0 und 5 Uhr.`,
    warum: "Nachts sinkt die Hemmschwelle, und die Wahrscheinlichkeit von Nachrichten, die man morgens zurücknehmen möchte, steigt messbar. Der Inhalt ist selten falsch — der Zeitpunkt oft.",
    tun: [
      "Schreib es auf, schick es morgen. Was dann noch stimmt, stimmt wirklich.",
      "Für schwierige Themen: nie nach Mitternacht, nie zwischen Tür und Angel.",
    ],
  },
  {
    id: "zieht-sich-zurueck",
    feld: "Balance",
    trifft: (p, k) => p.trend < 0.5 && k.gesamt > 300,
    schwere: () => "mittel",
    titel: "Sprich den Rückzug an, statt ihn fortzusetzen",
    befund: (p) => `Im letzten Drittel schreibst du noch ${Math.round(p.trend * 100)} % der ursprünglichen Menge.`,
    warum: "Langsames Verstummen wird fast immer falsch gedeutet — als Desinteresse, wenn es Erschöpfung war, oder als Strafe, wenn es Unsicherheit war. Der andere kann nicht wissen, was er nicht erfährt.",
    tun: [
      "Benenne es: „Ich merke, ich melde mich seltener. Das liegt an X, nicht an dir.“",
      "Wenn es doch an ihm liegt: genau dann ist es ein Gespräch wert, kein Schweigen.",
    ],
  },
  {
    id: "liegen-lassen",
    feld: "Tempo",
    trifft: (p) => anteil(p.liegenGelassen, p.n) > 0.015 && p.n > 60,
    schwere: () => "mittel",
    titel: "Schließe offene Nachrichten ab",
    befund: (p) => `${p.liegenGelassen}-mal ist eine Nachricht an dich länger als zwei Tage liegen geblieben.`,
    warum: "Eine unbeantwortete Nachricht bleibt beim Absender hängen, nicht bei dir. Sie kostet ihn Aufmerksamkeit, bis sie beantwortet ist — und das Ausbleiben wird als Antwort gelesen.",
    tun: [
      "Antworte kurz statt gar nicht. „Hab's gelesen, brauche einen Moment“ reicht vollständig.",
      "Wenn eine Nachricht zu groß für nebenbei ist, verabrede ein Telefonat.",
    ],
  },
  {
    id: "keine-waerme",
    feld: "Wärme",
    trifft: (p) => anteil(p.dank, p.n) < 0.01 && p.n > 120 && p.stimmung < 0.25,
    schwere: () => "niedrig",
    titel: "Sag öfter, was gut ist",
    befund: (p) => `In ${p.n} Nachrichten steht ${p.dank === 0 ? "kein einziges" : "nur " + p.dank + "-mal"} Danke.`,
    warum: "Anerkennung wird meist gedacht und nicht gesagt. Der andere hört nur, was ankommt — und wenn nur Kritik ankommt, entsteht ein schiefes Bild von dem, was du wirklich denkst.",
    tun: [
      "Benenne das Konkrete: „Danke, dass du gestern angerufen hast“ wirkt, „du bist toll“ verpufft.",
      "Einmal pro Woche ungefragt etwas Positives senden. Keine Gegenleistung erwarten.",
    ],
  },
  {
    id: "einseitig-aufwand",
    feld: "Balance",
    trifft: (p, k) => k.namen.length === 2 && p.n / k.gesamt > 0.66,
    schwere: () => "hoch",
    titel: "Du trägst das Gespräch allein",
    befund: (p, k) => `${pct(p.n, k.gesamt)} % aller Nachrichten kommen von dir.`,
    warum: "Wer dauerhaft mehr investiert, gleicht das Ungleichgewicht meist durch noch mehr Aufwand aus. Das verschiebt die Bilanz weiter, statt sie zu korrigieren.",
    tun: [
      "Zieh dich einmal bewusst zurück und schau, was passiert. Nicht als Test, sondern als Messung.",
      "Sprich es direkt an, ohne Vorwurf: „Ich fänd's schön, wenn du dich auch mal meldest.“",
      "Wenn sich nichts ändert, ist auch das eine klare Antwort.",
    ],
  },
  {
    id: "grob",
    feld: "Konflikt",
    trifft: (p) => anteil(p.grob, p.n) > 0.02,
    schwere: () => "hoch",
    titel: "Nimm die Schärfe raus",
    befund: (p) => `${p.grob} Nachrichten enthalten Beschimpfungen oder derbe Sprache.`,
    warum: "Im Streit gesagte Sätze bleiben im Chat stehen und werden nachgelesen. Was gesprochen verhallt, wirkt geschrieben monatelang nach.",
    tun: [
      "Merkst du, dass du in Fahrt kommst: Chat schließen, zwanzig Minuten warten.",
      "Schwierige Themen gehören ins Gespräch, nicht in den Chat. Text hat keinen Tonfall.",
    ],
  },
  {
    id: "caps",
    feld: "Konflikt",
    trifft: (p) => anteil(p.caps, p.n) > 0.03 && p.n > 60,
    schwere: () => "niedrig",
    titel: "Großbuchstaben liest man als Schreien",
    befund: (p) => `${p.caps} komplett großgeschriebene Nachrichten.`,
    warum: "Was du als Betonung meinst, kommt als Lautstärke an. Der andere reagiert dann auf den Ton, nicht auf den Inhalt.",
    tun: ["Betone mit Wortwahl statt mit Umschalttaste.", "Ein einzelnes Wort in Großbuchstaben reicht völlig."],
  },
  {
    id: "sprachnachrichten",
    feld: "Klarheit",
    trifft: (p) => p.sprachQuote > 0.2 && p.n > 60,
    schwere: () => "niedrig",
    titel: "Prüf, ob die Sprachnachricht die richtige Form ist",
    befund: (p) => `${pct(p.sprache, p.n)} % deiner Beiträge sind Sprachnachrichten.`,
    warum: "Sprachnachrichten sparen dem Sender Zeit und kosten sie dem Empfänger — er kann nicht überfliegen, nicht durchsuchen und nicht im Zug hören. Für Gefühl sind sie gut, für Absprachen schlecht.",
    tun: [
      "Termine, Adressen und Zahlen immer als Text. Die sucht man später.",
      "Alles über zwei Minuten ist ein Anruf.",
    ],
  },
];

/** Gegenbeobachtungen: was gut läuft und beibehalten gehört. */
const STAERKEN = [
  { trifft: (p) => p.fragenQuote > 0.18, titel: "Du fragst nach", text: (p) => `${pct(p.fragen, p.n)} % deiner Nachrichten sind Fragen. Das ist die Grundlage, auf der alles andere aufbaut — behalte es bei.` },
  { trifft: (p) => (p.medianAntwort ?? 999) < 30, titel: "Du bist verlässlich erreichbar", text: (p) => `Typische Antwortzeit ${dauer(p.medianAntwort)}. Verlässlichkeit ist selten und wird selten gelobt.` },
  { trifft: (p) => p.schnitt > 12, titel: "Du schreibst in Sätzen", text: (p) => `${komma(p.schnitt)} Wörter pro Nachricht. Du machst es dem anderen leicht, dich zu verstehen.` },
  { trifft: (p) => p.launisch < 5 && p.antwortenAnzahl > 20, titel: "Dein Tempo ist berechenbar", text: () => "Die Antwortzeiten schwanken kaum. Niemand muss dein Verhalten deuten." },
  { trifft: (p) => anteil(p.dank, p.n) > 0.03, titel: "Du bedankst dich", text: (p) => `${p.dank}-mal Danke. Anerkennung ist die billigste Währung und wird trotzdem selten ausgegeben.` },
  { trifft: (p) => anteil(p.planung, p.n) > 0.06, titel: "Du machst konkrete Vorschläge", text: (p) => `${p.planung} Nachrichten drehen sich um echte Termine. Aus Absichten werden so Verabredungen.` },
];

const RANG = { hoch: 0, mittel: 1, niedrig: 2 };

/**
 * Coaching für eine Person.
 * @param {object} k  Kennzahlen-Ergebnis
 * @param {string} name  Wer gecoacht wird
 */
export function coachen(k, name) {
  const p = k.P[name];
  if (!p) return null;

  const tipps = REGELN
    .filter((r) => { try { return r.trifft(p, k); } catch { return false; } })
    .map((r) => ({
      id: r.id,
      feld: r.feld,
      schwere: r.schwere(p, k),
      titel: r.titel,
      befund: r.befund(p, k),
      warum: r.warum,
      tun: r.tun,
      uebung: r.uebung || null,
    }))
    .sort((a, b) => RANG[a.schwere] - RANG[b.schwere]);

  const staerken = STAERKEN
    .filter((s) => { try { return s.trifft(p, k); } catch { return false; } })
    .map((s) => ({ titel: s.titel, text: s.text(p, k) }));

  return { name, tipps, staerken };
}

/** Coaching für alle Beteiligten. */
export function coachingAlle(k) {
  return k.namen.map((n) => coachen(k, n));
}
