/* Nachkontrolle der Modellausgabe.

   Ein Prompt ist eine Bitte, keine Garantie. Ein 12-B-Modell auf einem Laptop
   rutscht verlässlich in drei Fallen:
     · Es füllt die Tipp-Quote, indem es gesundes Verhalten zum Problem erklärt.
     · Es beantwortet "formuliere das um" mit "gar nicht schreiben" — oder es
       streicht beim Umformulieren die Frage heraus, die den Wert ausmachte.
     · Es schreibt dasselbe Verhalten zweimal auf, unter anderem Namen.
   Alle drei fangen wir hier ab, statt sie anzuzeigen. */

/* Verhalten, die ein Gespräch tragen. Wer dazu rät, davon weniger zu tun,
   gibt schlechten Rat — egal wie überzeugt das Modell klingt. */
const DAEMPFEN = "(weniger|nicht mehr|nicht so viele?|vermeide|verzichte auf|lass .{0,14}(weg|bleiben|sein)|unterlass|streich|reduzier|seltener|spar dir|hör auf)";
const TRAGEND = "(frag|nachfrag|interesse|neugier|zuneigung|wärme|gefühl|fühl|empfind|begeisterung|freude|komplimente|dank)";
const ERINNERN = "(bezug|beziehen|erinner|zurückkomm|aufgreif|erwähn|frühere|letzte woche|gesagt hast|wiederholte themen|alte themen)";

const GESCHUETZT = [
  new RegExp(`${DAEMPFEN}[^.!?]{0,40}${TRAGEND}`, "i"),
  new RegExp(`${TRAGEND}[^.!?]{0,40}${DAEMPFEN}`, "i"),
  new RegExp(`${DAEMPFEN}[^.!?]{0,40}${ERINNERN}`, "i"),
  new RegExp(`${ERINNERN}[^.!?]{0,40}${DAEMPFEN}`, "i"),
  /(subtiler|zurückhaltender|dezenter|dosierter|weniger offen)[^.!?]{0,50}(gefühl|fühl|empfind|zuneigung|wärme|begeisterung|freude|interesse)/i,
  /(gefühl|zuneigung|begeisterung|freude|wärme)[^.!?]{0,50}(zurückhalt|dämpf|abschwäch|runterfahr|verberg|zurück\b)/i,
];

/* Eine Neufassung, die keine Nachricht ist. */
const ENTGLEIST = [
  /^(nichts|nix|gar nichts|keine nachricht|nicht schreiben|leer|—|-|\.)\.?$/i,
  /^(warte|schweig|schick|sende|schreib)\b[^.!?]{0,40}(nicht|ab|gar)/i,
  /^\s*$/,
];

/* Ein Tipp gehört zu genau einer Verhaltensklasse. Pro Klasse zeigen wir
   einen Tipp — "Lass Hallo?? weg" und "Warte auf die Antwort" sind derselbe
   Rat in zwei Sätzen, und zweimal derselbe Rat wirkt wie Nörgeln. */
const KLASSEN = [
  ["nachschieben", /doppelt|nachschieb|nachhak|hallo\?\?|mehrfach (schreib|senden)|warte[^.]{0,20}antwort|bevor .{0,20}antwort|hinterherschreib/i],
  ["fragen", /\bfrage|nachfrag|interesse zeig/i],
  ["tempo", /antwortzeit|melde? dich|bescheid|erreichbar|reaktionszeit|liegen (lassen|geblieben)/i],
  ["ton", /emoji|rufzeichen|ausrufezeichen|großbuchstab|caps|schreien|lautstärk/i],
  ["konflikt", /vorwurf|vorwürfe|\bimmer\b.{0,12}\bnie\b|ich-botschaft|ich-satz|beschimpf|derb|streit/i],
  ["laenge", /einwort|zu kurz|knapp|ausführlich|ganze sätze|trocken/i],
  ["zeitpunkt", /nachts|uhrzeit|mitternacht|spät/i],
  ["balance", /allein trag|einseitig|gleichgewicht|ungleich|investier|rückzug|zurückzieh/i],
  ["sprachnachricht", /sprachnachricht|voice|audio/i],
  ["entschuldigung", /entschuldig|sorry/i],
];

const klasseVon = (text) => KLASSEN.find(([, r]) => r.test(text))?.[0] ?? null;

const fragen = (s) => (String(s).match(/\?/g) || []).length;

/**
 * Räumt die Coaching-Antwort auf und meldet, was entfernt wurde.
 *
 * @param {object} roh       Antwort des Modells
 * @param {number} anker     Wie viele Ansatzpunkte die Regel-Engine gefunden hat.
 *   Das ist die Obergrenze: Sprachmodelle füllen eine Quote lieber, als eine
 *   kurze Liste abzugeben, und erfinden dafür Probleme. Hat die Engine nichts
 *   gefunden, darf das Modell bis zu drei eigene Beobachtungen beisteuern.
 * @returns {{coaching:object, verworfen:string[]}}
 */
export function coachingPruefen(roh, anker = 0) {
  if (!roh || typeof roh !== "object") return { coaching: roh, verworfen: [] };
  const hoechstens = Math.min(4, anker > 0 ? anker : 3);

  const verworfen = [];
  const behalten = [];
  const belegteKlassen = new Set();

  for (const t of roh.tipps || []) {
    if (!t?.titel) continue;
    const text = `${t.titel} ${t.konkret || ""} ${t.warum || ""} ${t.beobachtung || ""}`;

    if (GESCHUETZT.some((r) => r.test(text))) {
      verworfen.push(`„${t.titel}" — rät dazu, ein Verhalten zu reduzieren, das Gespräche trägt.`);
      continue;
    }

    const klasse = klasseVon(text);
    if (klasse && belegteKlassen.has(klasse)) {
      verworfen.push(`„${t.titel}" — behandelt dasselbe Verhalten wie ein vorheriger Tipp.`);
      continue;
    }

    if (behalten.length >= hoechstens) {
      verworfen.push(`„${t.titel}" — über die ${hoechstens} gemessenen Ansatzpunkte hinaus hinzugedichtet.`);
      continue;
    }

    t.umschreiben = umschreibungPruefen(t.umschreiben, t.titel, verworfen);
    if (klasse) belegteKlassen.add(klasse);
    behalten.push(t);
  }

  return {
    coaching: { ...roh, tipps: behalten, staerken: (roh.staerken || []).filter(Boolean).slice(0, 3) },
    verworfen,
  };
}

/** Eine Umformulierung darf die Nachricht nie ärmer machen. */
function umschreibungPruefen(u, titel, verworfen) {
  if (!u || u.besser == null) return null;

  const statt = String(u.statt || "").trim();
  const besser = String(u.besser).trim();

  if (!statt || besser.length < 6 || ENTGLEIST.some((r) => r.test(besser))) return null;

  if (fragen(statt) > 0 && fragen(besser) === 0) {
    verworfen.push(`Umformulierung bei „${titel}" — hätte eine Frage in eine Aussage verwandelt.`);
    return null;
  }
  return { statt, besser };
}
