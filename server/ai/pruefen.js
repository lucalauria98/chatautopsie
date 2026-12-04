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

/* ---------- Belege gegen den Chat ----------

   „Jede Aussage mit wörtlichem Zitat" steht im Prompt. Ob das Zitat wirklich
   so geschrieben wurde, prüft dort niemand, und ein erfundenes Zitat ist
   schlimmer als gar keins: Es leiht einer erfundenen Aussage die
   Glaubwürdigkeit des echten Chats.

   Verglichen wird nach Buchstaben und Ziffern. Satzzeichen, Emojis,
   Anführungszeichen und Groß- und Kleinschreibung zählen nicht, denn die
   ändert ein Modell beim Abschreiben gern, ohne etwas zu erfinden. Ein „…"
   im Zitat trennt Stücke, die jedes für sich im Chat stehen müssen.
   Längere Zitate dürfen leicht abweichen (vier von fünf Wörtern aus einer
   einzigen Nachricht), weil Modelle beim Abschreiben Tippfehler glätten. */

const normal = (s) => String(s ?? "").normalize("NFKC").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/* "Anna: hey" — so steht es im Material. Ob das Modell den Namen mitzitiert,
   ist Zufall; beides muss gehen. */
const ohneSprecher = (s) => s.replace(/^\s*[^:\n]{1,30}:\s+/, "");

const NAEHE_AB_WOERTERN = 4;
const NAEHE_ANTEIL = 0.8;

/**
 * Baut eine Suche über alle Nachrichten eines Chats.
 * @param {Array<{von:string, txt:string}>} nachrichten
 * @returns {(beleg:string, optionen?:{von?:string}) => boolean}
 *   true, wenn das Zitat so im Chat steht. Ein Zitat ohne Buchstaben und
 *   Ziffern (nur Emojis) ist nicht prüfbar und gilt als gefunden.
 */
export function belegSucher(nachrichten) {
  const zeilen = (nachrichten || []).filter((m) => typeof m?.txt === "string" && m.txt.trim());
  const texte = zeilen.map((m) => normal(m.txt));
  const umschliessen = (liste) => " " + liste.join(" ") + " ";

  const alle = {
    texte,
    ohne: umschliessen(texte),
    mit: umschliessen(texte.map((t, i) => `${normal(String(zeilen[i].von).split(" ")[0])} ${t}`)),
  };
  const proPerson = new Map();
  const bereich = (von) => {
    if (!von) return alle;
    if (!proPerson.has(von)) {
      const eigene = texte.filter((_, i) => zeilen[i].von === von);
      proPerson.set(von, { texte: eigene, ohne: umschliessen(eigene), mit: null });
    }
    return proPerson.get(von);
  };

  const nahe = (stueck, b) => {
    const woerter = stueck.split(" ");
    if (woerter.length < NAEHE_AB_WOERTERN) return false;
    const noetig = Math.ceil(woerter.length * NAEHE_ANTEIL);
    return b.texte.some((t) => {
      const h = " " + t + " ";
      let treffer = 0;
      for (const w of woerter) if (h.includes(" " + w)) treffer++;
      return treffer >= noetig;
    });
  };

  const gefunden = (stueck, b) =>
    b.ohne.includes(" " + stueck) || (b.mit?.includes(" " + stueck) ?? false) || nahe(stueck, b);

  return (beleg, { von = null } = {}) => {
    const b = bereich(von);
    const stuecke = String(beleg ?? "")
      .split(/…|\.{3,}|\n|\s\/\s/)
      .map((s) => [normal(s), normal(ohneSprecher(s))])
      .filter(([s]) => s);
    if (!stuecke.length) return true;
    return stuecke.every((varianten) => varianten.some((v) => v && gefunden(v, b)));
  };
}

/**
 * Räumt die Diagnose auf: Flaggen und Momente mit einem Zitat, das so nicht im
 * Chat steht, fliegen raus. Einträge ganz ohne Zitat bleiben; die stützen
 * sich auf Kennzahlen oder sagen nichts Nachprüfbares.
 * @returns {{diagnose:object, verworfen:string[]}}
 */
export function diagnosePruefen(roh, steht) {
  if (!roh || typeof roh !== "object" || !steht) return { diagnose: roh, verworfen: [] };
  const verworfen = [];
  const sieben = (liste, art) => (Array.isArray(liste) ? liste : []).filter((e) => {
    if (!e?.beleg || steht(e.beleg)) return true;
    verworfen.push(`${art} „${kuerzen(e.titel || e.was)}" — das Zitat „${kuerzen(e.beleg)}" steht so nicht im Chat.`);
    return false;
  });
  return {
    diagnose: {
      ...roh,
      redflags: sieben(roh.redflags, "Red Flag"),
      greenflags: sieben(roh.greenflags, "Green Flag"),
      momente: sieben(roh.momente, "Moment"),
    },
    verworfen,
  };
}

const kuerzen = (s, n = 70) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

/**
 * Räumt die Coaching-Antwort auf und meldet, was entfernt wurde.
 *
 * @param {object} roh       Antwort des Modells
 * @param {number} anker     Wie viele Ansatzpunkte die Regel-Engine gefunden hat.
 *   Das ist die Obergrenze: Sprachmodelle füllen eine Quote lieber, als eine
 *   kurze Liste abzugeben, und erfinden dafür Probleme. Hat die Engine nichts
 *   gefunden, darf das Modell bis zu drei eigene Beobachtungen beisteuern.
 * @param {object} [pruefung]
 * @param {Function} [pruefung.steht]  aus belegSucher(); ohne sie wird nicht gegen den Chat geprüft
 * @param {string}   [pruefung.name]   wessen Nachrichten umformuliert werden dürfen
 * @returns {{coaching:object, verworfen:string[]}}
 */
export function coachingPruefen(roh, anker = 0, { steht = null, name = null } = {}) {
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

    t.umschreiben = umschreibungPruefen(t.umschreiben, t.titel, verworfen, steht, name);
    if (klasse) belegteKlassen.add(klasse);
    behalten.push(t);
  }

  return {
    coaching: { ...roh, tipps: behalten, staerken: (roh.staerken || []).filter(Boolean).slice(0, 3) },
    verworfen,
  };
}

/** Eine Umformulierung darf die Nachricht nie ärmer machen. */
function umschreibungPruefen(u, titel, verworfen, steht, name) {
  if (!u || u.besser == null) return null;

  const statt = String(u.statt || "").trim();
  const besser = String(u.besser).trim();

  if (!statt || besser.length < 6 || ENTGLEIST.some((r) => r.test(besser))) return null;

  /* "Statt X" muss eine Nachricht der gecoachten Person sein, nicht die
     des Gegenübers und keine, die das Modell sich ausgedacht hat. */
  if (steht && !steht(statt, { von: name })) {
    verworfen.push(`Umformulierung bei „${titel}" — „${kuerzen(statt)}" hat ${name || "diese Person"} so nicht geschrieben.`);
    return null;
  }

  if (fragen(statt) > 0 && fragen(besser) === 0) {
    verworfen.push(`Umformulierung bei „${titel}" — hätte eine Frage in eine Aussage verwandelt.`);
    return null;
  }
  return { statt, besser };
}
