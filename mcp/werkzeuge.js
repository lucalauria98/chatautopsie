import * as speicher from "../server/store.js";
import { berichtAusPfad } from "../server/analyse.js";
import { alsMarkdown } from "../server/report.js";
import { ausschnitte } from "../core/sampler.js";
import { adapterListe } from "../core/adapters/index.js";

/* Die Werkzeuge, die ein Modell über MCP bekommt.

   Zwei Regeln halten das Ganze ehrlich:

   1. Getrennte Türen für Zahlen und für Text. `bericht_lesen` liefert
      ausschließlich Gerechnetes — kein Modell liest dabei mit, was jemand
      geschrieben hat. Wer den Wortlaut will, muss `chat_ausschnitte` oder
      `nachrichten_lesen` aufrufen, und das steht dann auch in der Freigabe,
      die Claude oder ChatGPT dem Nutzer zeigt.
   2. Nichts wird gelöscht. Ein Modell, das sich verrennt, soll die Bibliothek
      nicht ausräumen können — Löschen bleibt der Oberfläche vorbehalten. */

const PORT = Number(process.env.PORT || 4788);
const ADRESSE = `http://127.0.0.1:${PORT}`;

export const SERVER_HINWEIS = `Chatautopsie analysiert Chatexporte (WhatsApp, Telegram, Instagram, Signal) auf diesem Rechner.
Beginne immer mit "chats_auflisten" — alles andere braucht eine Bericht-Id daraus.
"bericht_lesen" gibt die gemessenen Zahlen ohne Nachrichtentexte; "chat_ausschnitte" und "nachrichten_lesen" geben echten Chattext.
Ein Chatexport enthält nur Zeitstempel, Absender und Text: keine Lesebestätigungen, keine Onlinezeiten, keine gelöschten Inhalte.
Behaupte nichts, was nicht in den Zahlen oder im Wortlaut steht, und stelle keine psychologischen Diagnosen.`;

const text = (wert) => ({
  content: [{ type: "text", text: typeof wert === "string" ? wert : JSON.stringify(wert, null, 2) }],
});

/* ---------------- Berichte zuschneiden ---------------- */

const scoreKurz = (s) => ({
  wert: s.wert,
  ...(s.unbestimmbar ? { unbestimmbar: s.unbestimmbar } : {}),
  teile: (s.teile || []).map((t) => ({ label: t.label, punkte: t.punkte, maximal: t.maximal })),
});

const besten = (liste, anzahl) =>
  Object.entries(liste || {}).sort((a, b) => b[1] - a[1]).slice(0, anzahl).map(([k, n]) => `${k} (${n})`);

/* Ein voller Bericht schleppt Wortlisten, Heatmap und Wochenreihen mit — in
   einem Modellkontext sind das tausende Token für Zahlen, die niemand liest.
   Diese Auswahl ist das, woraus sich tatsächlich argumentieren lässt. */
function personKurz(p, gesamt) {
  return {
    name: p.name,
    nachrichten: p.n,
    anteilProzent: gesamt ? Math.round((p.n / gesamt) * 100) : null,
    woerterJeNachricht: p.schnitt,
    antwortzeitMedianMin: p.medianAntwort,
    fragenQuote: p.fragenQuote,
    einwortQuote: p.trockenQuote,
    nachtQuote: p.nachtQuote,
    emojiDichte: p.emojiDichte,
    doppeltexte: p.doppel,
    laengsteSerie: p.serieMax,
    gespraechsstarts: p.starts,
    gespraechsenden: p.enden,
    liegenGelassen: p.liegenGelassen,
    ignoriert: p.ignoriert,
    entschuldigungen: p.sorry,
    danke: p.dank,
    vorwurfsmuster: p.vorwurf,
    grob: p.grob,
    flirt: p.flirt,
    lacher: p.lacher,
    ichZuDu: p.ichDu,
    medien: p.medien,
    sprachnachrichten: p.sprache,
    scores: Object.fromEntries(Object.entries(p.scores || {}).map(([k, s]) => [k, scoreKurz(s)])),
    haeufigsteWoerter: besten(p.woerterListe, 8),
    haeufigsteEmojis: besten(p.emojiListe, 5),
  };
}

export function berichtKurz(b) {
  return {
    id: b.meta.id,
    meta: {
      titel: b.meta.titel,
      plattform: b.meta.plattformLabel || b.meta.plattform,
      zeitraum: { von: b.meta.von, bis: b.meta.bis, tage: b.meta.spanneTage },
      nachrichten: b.meta.gesamt,
      teilnehmer: b.meta.teilnehmer,
      ich: b.meta.ich || null,
      erstellt: b.meta.erstellt,
    },
    personen: b.personen.map((p) => personKurz(p, b.meta.gesamt)),
    gespraech: {
      aktiveTage: b.gespraech.aktiveTage,
      stilleTage: b.gespraech.stilleTage,
      stilleAb: b.gespraech.stilleAb,
      stilleBis: b.gespraech.stilleBis,
      aktivsterTag: b.gespraech.aktivsterTag,
      gegenseitigkeit: b.gespraech.gegenseitigkeit,
    },
    flaggen: b.flaggen,
    coaching: b.coaching,
    ki: b.ki
      ? { modell: b.ki.modell, anbieter: b.ki.anbieter?.label || null, erstellt: b.ki.erstellt, coachFuer: b.ki.coachFuer }
      : null,
    hinweis: "Scores sind gewichtete Summen benannter Bausteine, keine Messwerte. Sie beschreiben Muster im Text, nicht Menschen.",
  };
}

/* ---------------- Werkzeuge ---------------- */

export const WERKZEUGE = [
  {
    name: "chats_auflisten",
    title: "Gespeicherte Chats auflisten",
    description:
      "Listet alle in Chatautopsie gespeicherten Berichte mit Id, Titel, Plattform, Teilnehmern, Zeitraum und Nachrichtenzahl. Der Einstieg: jedes andere Werkzeug braucht eine Id von hier.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async fuehren() {
      const liste = await speicher.bibliothek();
      return text({
        anzahl: liste.length,
        chats: liste,
        ...(liste.length ? {} : { hinweis: `Noch kein Bericht gespeichert. Mit "chat_analysieren" einen Export einlesen oder ${ADRESSE} öffnen.` }),
      });
    },
  },

  {
    name: "bericht_lesen",
    title: "Gemessene Zahlen eines Berichts",
    description:
      "Liefert die gerechneten Werte eines Berichts: Kennzahlen je Person, Scores mit ihren Bausteinen, rote und grüne Flaggen, regelbasiertes Coaching. Enthält KEINE Nachrichtentexte. umfang='voll' ergänzt die Zeitreihen (Wochen, Stunden, Heatmap, Stimmungsverlauf) und wird dadurch deutlich länger.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Bericht-Id aus chats_auflisten" },
        umfang: { type: "string", enum: ["kompakt", "voll"], default: "kompakt" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async fuehren({ id, umfang = "kompakt" }) {
      const b = await laden(id);
      return text(umfang === "voll" ? b : berichtKurz(b));
    },
  },

  {
    name: "chat_ausschnitte",
    title: "Ausschnitte im Wortlaut",
    description:
      "Liefert echten Chattext: gleichmäßig über den Zeitraum verteilte Ausschnitte, Stellen mit Reibung, Stellen mit Wärme, und was vor den längsten Pausen geschrieben wurde. Dasselbe Material, das auch das lokale Modell bekommt — rund 8 KB. Mit 'person' kommen zusätzlich echte Nachrichten dieser Person, die sich zum Umformulieren eignen. ACHTUNG: Hier verlässt Wortlaut aus dem Chat die Datenbank.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Bericht-Id aus chats_auflisten" },
        person: { type: "string", description: "Name genau wie in meta.teilnehmer; für Umformulierungs-Kandidaten" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async fuehren({ id, person = null }) {
      const b = await laden(id, true);
      if (person && !b.meta.teilnehmer.includes(person))
        throw new Error(`"${person}" kommt in diesem Chat nicht vor. Teilnehmer: ${b.meta.teilnehmer.join(", ")}`);
      if (!b.nachrichten.length) throw new Error("Zu diesem Bericht ist kein Chatverlauf mehr gespeichert.");

      const a = ausschnitte(b.nachrichten, person);
      return text({
        titel: b.meta.titel,
        teilnehmer: b.meta.teilnehmer,
        ausschnitteUeberDenZeitraum: a.verteilt,
        ausschnitteMitReibung: a.konflikte,
        ausschnitteMitWaerme: a.warm,
        vorDenLaengstenPausen: a.vorDerStille,
        ...(person ? { zumUmformulieren: a.umschreibbar } : {}),
      });
    },
  },

  {
    name: "nachrichten_lesen",
    title: "Nachrichten blättern",
    description:
      "Blättert durch die gespeicherten Nachrichten eines Chats im Wortlaut, chronologisch. Höchstens 200 Stück je Aufruf. Mit 'person' nur deren Nachrichten, mit 'suche' nur Nachrichten, die den Text enthalten. ACHTUNG: Hier verlässt Wortlaut aus dem Chat die Datenbank.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Bericht-Id aus chats_auflisten" },
        von: { type: "integer", minimum: 0, default: 0, description: "Startindex, 0 = erste Nachricht" },
        anzahl: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        person: { type: "string", description: "Nur Nachrichten dieser Person" },
        suche: { type: "string", description: "Nur Nachrichten, die diesen Text enthalten (ohne Groß-/Kleinschreibung)" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async fuehren({ id, von = 0, anzahl = 50, person = null, suche = null }) {
      const b = await laden(id, true);
      let liste = b.nachrichten;
      if (person) liste = liste.filter((m) => m.von === person);
      if (suche) {
        const s = String(suche).toLowerCase();
        liste = liste.filter((m) => m.txt?.toLowerCase().includes(s));
      }
      const grenze = Math.min(Math.max(1, Number(anzahl) || 50), 200);
      const start = Math.max(0, Number(von) || 0);
      const teil = liste.slice(start, start + grenze);

      return text({
        titel: b.meta.titel,
        treffer: liste.length,
        von: start,
        gezeigt: teil.length,
        weitereVorhanden: start + teil.length < liste.length,
        nachrichten: teil.map((m) => ({
          zeit: new Date(m.d).toISOString(),
          von: m.von,
          typ: m.typ,
          text: String(m.txt || "").slice(0, 500),
        })),
      });
    },
  },

  {
    name: "bericht_markdown",
    title: "Vollständiger Bericht als Markdown",
    description:
      "Der komplette Bericht als Markdown — Kennzahlen-Tabelle, Flaggen, Coaching und, falls vorhanden, die gespeicherte KI-Analyse. Dieselbe Datei, die die Oberfläche exportiert. Enthält Zitate aus dem Chat, soweit sie in Flaggen und Coaching belegt sind.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Bericht-Id aus chats_auflisten" } },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async fuehren({ id }) {
      return text(alsMarkdown(await laden(id)));
    },
  },

  {
    name: "chat_analysieren",
    title: "Chatexport von der Festplatte einlesen",
    description:
      `Liest einen Chatexport von der Festplatte, rechnet alle Kennzahlen und legt den Bericht in der Bibliothek ab. Akzeptiert: ${adapterListe().map((a) => `${a.label} (${a.akzeptiert.join(", ")})`).join(" · ")}. Gibt die Id und eine Kurzfassung zurück. Dieselbe Datei zweimal erzeugt keinen zweiten Bericht.`,
    inputSchema: {
      type: "object",
      properties: {
        pfad: { type: "string", description: "Absoluter Pfad zur Exportdatei, z. B. /Users/du/Downloads/WhatsApp Chat mit Ben.zip" },
        neu: { type: "boolean", default: false, description: "true erzwingt einen neuen Bericht, auch wenn die Datei bekannt ist" },
      },
      required: ["pfad"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    async fuehren({ pfad, neu = false }) {
      const { id, bekannt } = await berichtAusPfad(pfad, { neu });
      const b = await speicher.laden(id);
      return text({ id, bekannt, bericht: berichtKurz(b) });
    },
  },

  /* ---- Der Vertrag, den ChatGPTs Connector-Rechercheflow erwartet ---- */
  {
    name: "search",
    title: "Berichte durchsuchen",
    description:
      "Sucht in den gespeicherten Berichten nach Titel, Plattform oder Teilnehmernamen und gibt Treffer mit Id zurück. Leere Suche listet alles. Danach 'fetch' mit der Id aufrufen.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Suchbegriff, z. B. ein Name" } },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async fuehren({ query = "" }) {
      const s = String(query).toLowerCase().trim();
      const liste = await speicher.bibliothek();
      const treffer = liste.filter((e) =>
        !s ||
        [e.titel, e.plattformLabel, e.plattform, ...(e.teilnehmer || [])]
          .filter(Boolean).some((f) => String(f).toLowerCase().includes(s)));

      return text({
        results: treffer.map((e) => ({
          id: e.id,
          title: `${e.titel} — ${e.plattformLabel || e.plattform}, ${e.gesamt} Nachrichten`,
          url: `${ADRESSE}/api/bericht/${e.id}/markdown`,
        })),
      });
    },
  },

  {
    name: "fetch",
    title: "Bericht abrufen",
    description: "Holt einen Bericht als Volltext (Markdown) über die Id aus 'search'.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Bericht-Id aus search" } },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async fuehren({ id }) {
      const b = await laden(id);
      return text({
        id,
        title: b.meta.titel,
        text: alsMarkdown(b),
        url: `${ADRESSE}/api/bericht/${id}/markdown`,
        metadata: {
          plattform: b.meta.plattformLabel || b.meta.plattform,
          teilnehmer: b.meta.teilnehmer.join(", "),
          nachrichten: String(b.meta.gesamt),
        },
      });
    },
  },
];

const NACH_NAME = new Map(WERKZEUGE.map((w) => [w.name, w]));

/** Nur das, was das Protokoll sehen darf — `fuehren` bleibt hier. */
export function werkzeugListe() {
  return WERKZEUGE.map(({ name, title, description, inputSchema, annotations }) =>
    ({ name, title, description, inputSchema, annotations }));
}

export async function werkzeugRufen(name, argumente = {}) {
  const w = NACH_NAME.get(name);
  if (!w) throw Object.assign(new Error(`Unbekanntes Werkzeug: ${name}`), { code: -32602 });
  return w.fuehren(argumente || {});
}

/* ---------------- Berichte als Ressourcen ---------------- */

export const RESSOURCE_PRAEFIX = "chatautopsie://bericht/";

export async function ressourcenListe() {
  const liste = await speicher.bibliothek();
  return liste.map((e) => ({
    uri: RESSOURCE_PRAEFIX + e.id,
    name: e.titel || "Ohne Titel",
    title: `${e.titel} (${e.plattformLabel || e.plattform})`,
    description: `${e.gesamt} Nachrichten · ${(e.teilnehmer || []).join(", ")}`,
    mimeType: "text/markdown",
  }));
}

export async function ressourceLesen(uri) {
  if (!String(uri).startsWith(RESSOURCE_PRAEFIX))
    throw Object.assign(new Error(`Unbekannte Ressource: ${uri}`), { code: -32602 });
  const id = String(uri).slice(RESSOURCE_PRAEFIX.length);
  const b = await laden(id);
  return { contents: [{ uri, mimeType: "text/markdown", text: alsMarkdown(b) }] };
}

/* ---------------- Werkzeug ---------------- */

async function laden(id, mitNachrichten = false) {
  if (!id || !/^[\w-]+$/.test(String(id))) throw new Error("Keine gültige Bericht-Id.");
  try {
    return await speicher.laden(String(id), mitNachrichten);
  } catch {
    throw new Error(`Kein Bericht mit der Id ${id}. Mit "chats_auflisten" die vorhandenen Ids holen.`);
  }
}
