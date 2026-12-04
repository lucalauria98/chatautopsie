import { readFile, writeFile, rename, chmod, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { schluessel as ausUmgebung } from "./schluessel.js";

/* Welche Modellzugänge es gibt, legt man in der Oberfläche fest (Einstellungen).
   Gespeichert wird das in ~/.chatautopsie/anbieter.json.

   Schlüssel stehen darin im Klartext, so wie in ~/.npmrc oder
   ~/.aws/credentials. Deshalb bekommt die Datei Rechte 600, und keine Route
   gibt einen Schlüssel je wieder heraus: Die Oberfläche erfährt nur, ob einer
   da ist und auf welche vier Zeichen er endet.

   Umgebungsvariablen bleiben als Rückfall. Wer ANTHROPIC_API_KEY exportiert,
   hat Claude auch ohne Eintrag hier. Ein in der App eingetragener Schlüssel
   hat Vorrang, denn er ist die jüngere und ausdrücklichere Entscheidung. */

export const KONFIGDATEI = join(homedir(), ".chatautopsie", "anbieter.json");

/* Was man in der Oberfläche unter „Zugang hinzufügen" findet. Fast alle
   Dienste sprechen das Format der OpenAI-API; nur Claude hat ein eigenes. */
export const VORLAGEN = [
  {
    vorlage: "venice", art: "openai", name: "Venice", basis: "https://api.venice.ai/api/v1",
    hinweis: "Schlüssel erstellst du bei Venice unter Settings → API. Modelle mit „privat“ rechnet Venice nach eigener Aussage ohne Speicherung; „anonymisiert“ heißt, Venice reicht die Anfrage ohne deine Identität an den Modellanbieter weiter.",
  },
  { vorlage: "openai", art: "openai", name: "ChatGPT", basis: "https://api.openai.com/v1", hinweis: "Schlüssel unter platform.openai.com → API keys." },
  { vorlage: "anthropic", art: "anthropic", name: "Claude", basis: "https://api.anthropic.com", hinweis: "Schlüssel unter console.anthropic.com → API Keys." },
  { vorlage: "openrouter", art: "openai", name: "OpenRouter", basis: "https://openrouter.ai/api/v1", hinweis: "Ein Schlüssel für viele Modelle verschiedener Hersteller." },
  { vorlage: "lmstudio", art: "openai", name: "LM Studio", basis: "http://127.0.0.1:1234/v1", hinweis: "Läuft auf diesem Rechner und braucht keinen Schlüssel. In LM Studio den lokalen Server starten." },
  { vorlage: "eigen", art: "openai", name: "", basis: "", hinweis: "Jeder Dienst, der die Chat-Completions-Schnittstelle von OpenAI spricht: Adresse bis einschließlich /v1." },
];

/* Diese drei kennt das Programm schon immer. Ihre Kürzel stehen in alten
   Berichten und Einstellungen ("anthropic/claude-opus-5") und müssen auch
   dann noch richtig zugeordnet werden, wenn niemand sie eingetragen hat. */
const EINGEBAUT = {
  ollama: { art: "ollama", name: "Ollama", basisVar: "OLLAMA_HOST" },
  anthropic: { art: "anthropic", name: "Claude", schluesselVar: "ANTHROPIC_API_KEY", basisVar: "ANTHROPIC_BASE_URL" },
  openai: { art: "openai", name: "ChatGPT", schluesselVar: "OPENAI_API_KEY", basisVar: "OPENAI_BASE_URL" },
};

const STANDARD_BASIS = {
  ollama: "http://127.0.0.1:11434",
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com/v1",
};

export const ARTEN = ["ollama", "openai", "anthropic"];
export const ANTWORT_TOKEN_STANDARD = 4096;

let stand = { zugaenge: [], antwortToken: null };
/* Erst konfigLaden() legt fest, wohin geschrieben wird. Ohne diesen Schritt
   (etwa im Selbsttest) schreibt dieses Modul nirgendwohin. */
let datei = null;

export async function konfigLaden(pfad = KONFIGDATEI) {
  datei = pfad;
  try {
    stand = bereinigen(JSON.parse(await readFile(pfad, "utf8")));
  } catch (e) {
    if (e.code !== "ENOENT") console.warn(`[chatautopsie] ${pfad} ist nicht lesbar (${e.message}); starte ohne gespeicherte Zugänge.`);
    stand = { zugaenge: [], antwortToken: null };
  }
}

function bereinigen(j) {
  const zugaenge = (Array.isArray(j?.zugaenge) ? j.zugaenge : [])
    .filter((z) => z && typeof z.id === "string" && /^[a-z0-9-]{1,40}$/.test(z.id) && ARTEN.includes(z.art))
    .map((z) => ({
      id: z.id,
      art: z.art,
      ...(typeof z.name === "string" ? { name: z.name.slice(0, 40) } : {}),
      ...(typeof z.vorlage === "string" ? { vorlage: z.vorlage } : {}),
      ...(typeof z.basis === "string" ? { basis: z.basis } : {}),
      ...(typeof z.schluessel === "string" && z.schluessel ? { schluessel: z.schluessel } : {}),
      aktiv: z.aktiv !== false,
      auswahl: Array.isArray(z.auswahl) ? z.auswahl.filter((s) => typeof s === "string").slice(0, 300) : [],
    }));
  const t = Number(j?.antwortToken);
  return { zugaenge, antwortToken: Number.isFinite(t) && t > 0 ? t : null };
}

async function speichern() {
  if (!datei) throw new Error("Die Zugangsdaten wurden nicht geladen; Speichern ist deshalb gesperrt.");
  await mkdir(dirname(datei), { recursive: true });
  const zwischen = `${datei}.${process.pid}.neu`;
  await writeFile(zwischen, JSON.stringify({ version: 1, ...stand }, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  await rename(zwischen, datei);
  await chmod(datei, 0o600).catch(() => {});
}

/* ---------- Lesen ---------- */

const mitSchema = (s) => (/^https?:\/\//i.test(s) ? s : `http://${s}`);

/** Läuft unter dieser Adresse etwas auf diesem Rechner? Dann verlässt nichts das Gerät. */
export function istLokal(basis) {
  try {
    const h = new URL(basis).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return h === "localhost" || h === "::1" || /^127\./.test(h);
  } catch { return false; }
}

function aufloesen(z) {
  const eingebaut = EINGEBAUT[z.id] && EINGEBAUT[z.id].art === z.art ? EINGEBAUT[z.id] : null;
  const ausEnvBasis = eingebaut?.basisVar ? process.env[eingebaut.basisVar]?.trim() : "";
  const basis = (z.basis?.trim() || (ausEnvBasis ? mitSchema(ausEnvBasis) : "") || STANDARD_BASIS[z.art] || "")
    .replace(/\/+$/, "");
  const schluesselVar = eingebaut?.schluesselVar || null;
  const ausDatei = z.schluessel?.trim() || null;
  const ausEnv = schluesselVar ? ausUmgebung(schluesselVar) : null;

  return {
    id: z.id,
    art: z.art,
    name: z.name?.trim() || eingebaut?.name || z.id,
    vorlage: z.vorlage || null,
    basis,
    aktiv: z.aktiv !== false,
    auswahl: Array.isArray(z.auswahl) ? [...z.auswahl] : [],
    schluessel: ausDatei || ausEnv,
    schluesselQuelle: ausDatei ? "einstellungen" : ausEnv ? "umgebung" : null,
    schluesselVar,
    gespeichert: stand.zugaenge.some((x) => x.id === z.id),
    lokal: istLokal(basis),
  };
}

/**
 * Alle Zugänge, wie sie gerade gelten: Ollama zuerst, dann die gespeicherten,
 * dann Claude und ChatGPT, falls nur ein Schlüssel in der Umgebung steht.
 * Enthält die Schlüssel. Verlässt deshalb nie den Server: für die Oberfläche
 * gibt es oeffentlich().
 */
export function eintraege() {
  const gespeichert = stand.zugaenge;
  const liste = [aufloesen(gespeichert.find((z) => z.id === "ollama") || { id: "ollama", art: "ollama" })];
  for (const z of gespeichert) if (z.id !== "ollama") liste.push(aufloesen(z));
  for (const id of ["anthropic", "openai"]) {
    if (gespeichert.some((z) => z.id === id)) continue;
    if (ausUmgebung(EINGEBAUT[id].schluesselVar)) liste.push(aufloesen({ id, art: EINGEBAUT[id].art }));
  }
  return liste;
}

/** Ein Zugang nach Kürzel. Die eingebauten gibt es immer, notfalls ohne Schlüssel. */
export function eintrag(id) {
  return eintraege().find((e) => e.id === id)
    || (EINGEBAUT[id] ? aufloesen({ id, art: EINGEBAUT[id].art }) : null);
}

/** Was die Oberfläche über einen Zugang erfahren darf: alles außer dem Schlüssel. */
export function oeffentlich(e) {
  const { schluessel, ...rest } = e;
  return {
    ...rest,
    schluesselDa: Boolean(schluessel),
    schluesselEnde: schluessel && schluessel.length > 12 ? schluessel.slice(-4) : null,
    entfernbar: e.id !== "ollama" && e.gespeichert,
  };
}

export function antwortToken() {
  return stand.antwortToken || Number(process.env.CA_MAX_TOKEN) || ANTWORT_TOKEN_STANDARD;
}

/* ---------- Schreiben ---------- */

const ungueltig = (text) => Object.assign(new Error(text), { code: "UNGUELTIG" });

function adressePruefen(basis) {
  const b = String(basis ?? "").trim().replace(/\/+$/, "");
  if (!b) throw ungueltig("Die Adresse fehlt.");
  let url;
  try { url = new URL(b); } catch { throw ungueltig(`„${b}“ ist keine gültige Adresse. Beispiel: https://api.venice.ai/api/v1`); }
  if (!/^https?:$/.test(url.protocol)) throw ungueltig("Die Adresse muss mit http:// oder https:// beginnen.");
  if (url.username || url.password) throw ungueltig("Zugangsdaten gehören ins Schlüsselfeld, nicht in die Adresse.");
  return b;
}

function schluesselPruefen(s) {
  /* Wer den Schlüssel samt „Bearer“ aus einer Anleitung kopiert, meint trotzdem nur den Schlüssel. */
  const k = String(s ?? "").trim().replace(/^Bearer\s+/i, "");
  if (k.length > 500 || /\s/.test(k)) throw ungueltig("Der Schlüssel enthält Leerzeichen oder Zeilenumbrüche. Bitte nur den Schlüssel selbst einfügen.");
  return k;
}

function namePruefen(n) {
  const t = String(n ?? "").trim();
  if (!t) throw ungueltig("Der Name fehlt.");
  if (t.length > 40) throw ungueltig("Der Name ist zu lang (höchstens 40 Zeichen).");
  return t;
}

function kuerzelAus(name, vorlage) {
  const grund = (vorlage && vorlage !== "eigen" ? vorlage : name).toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "zugang";
  const belegt = new Set(eintraege().map((e) => e.id));
  belegt.add("ollama");
  let id = grund, n = 2;
  while (belegt.has(id)) id = `${grund}-${n++}`;
  return id;
}

/** Legt einen Cloud- oder lokalen OpenAI-/Claude-Zugang an. */
export async function zugangAnlegen({ vorlage = null, art, name, basis, schluessel }) {
  const v = VORLAGEN.find((x) => x.vorlage === vorlage);
  const a = v?.art || art;
  if (a !== "openai" && a !== "anthropic") throw ungueltig("Unbekannte Art von Zugang.");

  const neu = {
    id: kuerzelAus(namePruefen(name ?? v?.name), vorlage),
    art: a,
    name: namePruefen(name ?? v?.name),
    ...(vorlage ? { vorlage } : {}),
    basis: adressePruefen(basis ?? v?.basis),
    aktiv: true,
    auswahl: [],
  };
  const k = schluesselPruefen(schluessel);
  if (k) neu.schluessel = k;
  if (!k && !istLokal(neu.basis)) throw ungueltig("Für einen Dienst im Netz braucht es einen API-Schlüssel.");

  stand.zugaenge.push(neu);
  await speichern();
  return eintrag(neu.id);
}

/**
 * Ändert einen Zugang. Leere oder fehlende Felder bleiben, wie sie sind; ein
 * leeres Schlüsselfeld heißt also „behalten“. Zum Löschen gibt es
 * schluesselLoeschen.
 */
export async function zugangAendern(id, aenderung = {}) {
  let z = stand.zugaenge.find((x) => x.id === id);
  if (!z) {
    /* Ollama und die Umgebungszugänge stehen erst in der Datei, wenn man sie
       zum ersten Mal ändert. */
    const e = eintrag(id);
    if (!e) throw Object.assign(new Error("Diesen Zugang gibt es nicht."), { code: "FEHLT" });
    z = { id: e.id, art: e.art, aktiv: true, auswahl: [] };
    stand.zugaenge.push(z);
  }

  if (aenderung.name !== undefined && id !== "ollama") z.name = namePruefen(aenderung.name);
  if (aenderung.basis !== undefined && String(aenderung.basis).trim()) z.basis = adressePruefen(aenderung.basis);
  if (aenderung.schluesselLoeschen) delete z.schluessel;
  else if (aenderung.schluessel !== undefined && z.art !== "ollama") {
    const k = schluesselPruefen(aenderung.schluessel);
    if (k) z.schluessel = k;
  }
  if (aenderung.aktiv !== undefined) z.aktiv = Boolean(aenderung.aktiv);
  if (aenderung.auswahl !== undefined) {
    if (!Array.isArray(aenderung.auswahl)) throw ungueltig("Die Modellauswahl muss eine Liste sein.");
    z.auswahl = [...new Set(aenderung.auswahl.filter((s) => typeof s === "string" && s.length <= 200))].slice(0, 300);
  }

  await speichern();
  return eintrag(id);
}

export async function zugangEntfernen(id) {
  if (id === "ollama") throw ungueltig("Ollama lässt sich nicht entfernen, nur ausschalten.");
  const vorher = stand.zugaenge.length;
  stand.zugaenge = stand.zugaenge.filter((z) => z.id !== id);
  if (stand.zugaenge.length === vorher) throw Object.assign(new Error("Diesen Zugang gibt es nicht."), { code: "FEHLT" });
  await speichern();
}

export async function optionenSetzen({ antwortToken: t } = {}) {
  if (t !== undefined) {
    const n = Number(t);
    if (!Number.isInteger(n) || n < 512 || n > 128000)
      throw ungueltig("Die Antwortlänge muss eine ganze Zahl zwischen 512 und 128000 sein.");
    stand.antwortToken = n;
  }
  await speichern();
}
