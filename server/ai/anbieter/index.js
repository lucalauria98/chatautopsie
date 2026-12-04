import { ollamaZugang } from "./ollama.js";
import { anthropicZugang } from "./anthropic.js";
import { openaiZugang } from "./openai.js";
import { eintraege, eintrag, oeffentlich, antwortToken, VORLAGEN } from "./konfig.js";

/* Ein Modell wird überall als eine Zeichenkette gehandelt: in den
   Einstellungen, in der URL der KI-Route, im gespeicherten Bericht.

     gemma3:12b                     → Ollama
     venice/llama-3.3-70b           → der Zugang "venice" aus den Einstellungen
     anthropic/claude-opus-5        → Claude

   Vor dem Schrägstrich steht das Kürzel eines Zugangs. Der Schrägstrich allein
   entscheidet aber nicht: Ollama-Namen dürfen selbst einen enthalten
   (hf.co/user/modell:q4). Erkannt wird nur ein Kürzel, das es als Zugang
   wirklich gibt; alles andere geht an Ollama. Damit bleiben alte
   Einstellungen und Berichte gültig, und ein Tippfehler schickt nichts ins Netz. */

const FABRIK = { ollama: ollamaZugang, anthropic: anthropicZugang, openai: openaiZugang };

const zugang = (e) => FABRIK[e.art](e);

/** Der Anbieter zu einem Kürzel, oder null. */
export function anbieterFuer(id) {
  const e = eintrag(id);
  return e ? zugang(e) : null;
}

export function anbieterListe() {
  return eintraege().map(zugang);
}

export function teileModell(voll) {
  const text = String(voll || "");
  const schnitt = text.indexOf("/");
  if (schnitt > 0) {
    const id = text.slice(0, schnitt);
    const e = id !== "ollama" ? eintrag(id) : null;
    if (e) return { anbieter: zugang(e), eintrag: e, modell: text.slice(schnitt + 1) };
  }
  const e = eintrag("ollama");
  return { anbieter: zugang(e), eintrag: e, modell: text };
}

export function vollerName(anbieter, modell) {
  return anbieter.id === "ollama" ? modell : `${anbieter.id}/${modell}`;
}

/* Wer Modelle angehakt hat, sieht nur die. Wer nichts angehakt hat, sieht alle,
   damit ein frisch eingetragener Zugang sofort benutzbar ist. Angehakte
   Modelle bleiben sichtbar, auch wenn die Liste gerade nicht abrufbar ist. */
function gezeigt(e, liste) {
  if (!e.auswahl.length) return liste;
  return e.auswahl.map((n) => liste.find((m) => m.name === n) || { name: n, anzeige: n, zusatz: [] });
}

/* In der Modellauswahl zählt bei Cloud-Modellen vor allem eins: ob der Dienst
   mitliest. Venice sagt es pro Modell, also steht es dort mit dran. */
const auswahlName = (m) => {
  if (m.auswahlName) return m.auswahlName;
  const stufe = (m.zusatz || []).find((z) => z === "privat" || z === "anonymisiert");
  return stufe ? `${m.anzeige} · ${stufe}` : m.anzeige;
};

/** Was gerade zur Auswahl steht: nur eingeschaltete Zugänge, nur ihre gewählten Modelle. */
export async function zustand() {
  return Promise.all(eintraege().filter((e) => e.aktiv).map(async (e) => {
    const a = zugang(e);
    const da = await Promise.resolve(a.erreichbar()).catch(() => false);
    const { liste } = da ? await a.modelleAbrufen().catch(() => ({ liste: [] })) : { liste: [] };
    return {
      id: a.id,
      label: a.label,
      cloud: a.cloud,
      da,
      hinweis: a.hinweis,
      schluesselVar: e.schluesselVar,
      schluesselDa: e.art === "ollama" ? null : Boolean(e.schluessel),
      modelle: gezeigt(e, liste).map((m) => ({
        ...m,
        name: vollerName(a, m.name),
        anzeige: auswahlName(m),
        anbieter: a.id,
        cloud: a.cloud,
      })),
    };
  }));
}

/** Alle Modelle quer über die Anbieter, in einer Liste. */
export async function alleModelle() {
  return (await zustand()).flatMap((a) => a.modelle);
}

/**
 * Für die Einstellungsseite: jeder Zugang, auch ausgeschaltete, mit allen
 * Modellen, die er anbietet, und dem Fehler, falls er keine liefern kann.
 * Ohne Schlüssel.
 */
export async function einstellungsSicht({ frisch = false } = {}) {
  const zugaenge = await Promise.all(eintraege().map(async (e) => {
    const a = zugang(e);
    const { liste, fehler } = await a.modelleAbrufen({ frisch }).catch((err) => ({ liste: [], fehler: err.message }));
    return { ...oeffentlich(e), label: a.label, cloud: a.cloud, verfuegbar: liste, fehler };
  }));
  return { zugaenge, vorlagen: VORLAGEN, antwortToken: antwortToken() };
}

/**
 * Ein Durchgang gegen das gewählte Modell. Gleiche Form für alle Anbieter.
 * @returns {Promise<string>} vollständige Antwort
 */
export async function chat({ modell, ...rest }) {
  const { anbieter, eintrag: e, modell: name } = teileModell(modell);
  if (!name) throw new Error("Kein Modell angegeben.");
  if (!e.aktiv) throw new Error(`${anbieter.label} ist in den Einstellungen ausgeschaltet.`);
  return anbieter.chat({ modell: name, maxToken: antwortToken(), ...rest });
}

/** Kurzform für Bericht und Oberfläche: wer hat gerechnet, und lag das außer Haus? */
export function herkunft(modell) {
  const { anbieter, modell: name } = teileModell(modell);
  return { id: anbieter.id, label: anbieter.label, cloud: Boolean(anbieter.cloud), modell: name };
}
