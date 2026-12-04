import { readFile } from "node:fs/promises";
import { basename } from "node:path";

import { analysieren } from "../core/analyze.js";
import { istZip, textAusZip } from "./zip.js";
import * as speicher from "./store.js";

/* Ein Chatexport wird auf zwei Wegen hereingetragen: über die Oberfläche
   (Upload) und über den MCP-Server (Pfad auf der Platte). Beide sollen
   dasselbe Ergebnis liefern — also liegt der Weg hier an einer Stelle. */

/** Rohbytes → {name, text}. Löst ZIPs auf und findet den sprechenden Namen. */
export function dateiAusRohdaten(roh, name = "chat.txt") {
  if (!istZip(roh)) return { name, text: roh.toString("utf8") };

  const drin = textAusZip(roh);
  /* WhatsApp nennt die Datei im Archiv immer "_chat.txt". Der ZIP-Name
     trägt dagegen den Chatnamen — den will man im Titel sehen. */
  const nichtssagend = /^_chat\.(txt|json)$/i.test(drin.name || "");
  return {
    name: nichtssagend ? name.replace(/\.zip$/i, ".txt") : drin.name || name,
    text: drin.text,
  };
}

/**
 * Analysiert eine Datei und legt den Bericht ab. Dieselbe Datei zweimal
 * liefert denselben Bericht, statt die Bibliothek zu verdoppeln.
 * @returns {Promise<{id:string, bekannt:boolean}>}
 */
export async function berichtAusDatei(datei, { neu = false } = {}) {
  const fp = speicher.fingerabdruck(datei.text);
  const vorhanden = await speicher.findeNachFingerabdruck(fp);
  if (vorhanden && !neu) return { id: vorhanden, bekannt: true };

  const bericht = analysieren(datei);
  bericht.meta.fingerabdruck = fp;
  const id = await speicher.sichern(bericht);
  return { id, bekannt: false };
}

/** Wie oben, nur von der Festplatte — der Weg, den der MCP-Server nimmt. */
export async function berichtAusPfad(pfad, optionen = {}) {
  let roh;
  try { roh = await readFile(pfad); }
  catch (e) {
    throw Object.assign(new Error(`Datei nicht lesbar: ${pfad} (${e.code || e.message})`), { code: "PFAD" });
  }
  return berichtAusDatei(dateiAusRohdaten(roh, basename(pfad)), optionen);
}
