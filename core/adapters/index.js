import whatsapp from "./whatsapp.js";
import telegram from "./telegram.js";
import instagram from "./instagram.js";
import signal from "./signal.js";

/* Die Registry ist die einzige Stelle, an der neue Plattformen andocken.
   Ein Adapter muss nur zwei Fragen beantworten können:
     erkennt(rohdaten) -> 0..1   "bist du dafür zuständig?"
     lies(rohdaten)    -> {nachrichten, titel}
   Alles danach — Kennzahlen, Scores, Coaching — ist plattformunabhängig. */
export const ADAPTER = [whatsapp, telegram, instagram, signal];

export const adapterListe = () =>
  ADAPTER.map((a) => ({ id: a.id, label: a.label, akzeptiert: a.akzeptiert }));

/**
 * Wählt den passenden Adapter und liest die Datei.
 * @param {{name:string, text:string}} datei
 * @returns {{nachrichten:Array, titel:string, plattform:string}}
 */
export function lesen(datei) {
  const roh = { ...datei, json: alsJson(datei.text) };

  const rangliste = ADAPTER
    .map((a) => ({ adapter: a, punkte: sicher(() => a.erkennt(roh), 0) }))
    .filter((x) => x.punkte > 0)
    .sort((a, b) => b.punkte - a.punkte);

  if (!rangliste.length) {
    const e = new Error("Kein Adapter erkennt dieses Format.");
    e.code = "FORMAT_UNBEKANNT";
    throw e;
  }

  const { adapter } = rangliste[0];
  const ergebnis = adapter.lies(roh);
  if (!ergebnis.nachrichten?.length) {
    const e = new Error(`${adapter.label} erkannt, aber keine lesbaren Nachrichten gefunden.`);
    e.code = "LEER";
    throw e;
  }

  return {
    nachrichten: ergebnis.nachrichten.sort((a, b) => a.d - b.d),
    titel: ergebnis.titel || datei.name || "Chat",
    plattform: adapter.id,
    plattformLabel: adapter.label,
  };
}

function alsJson(text) {
  if (!text || !/^[\s﻿]*[{[]/.test(text)) return null;
  try { return JSON.parse(text); } catch { return null; }
}
function sicher(fn, fallback) {
  try { return fn(); } catch { return fallback; }
}
