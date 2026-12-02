import { mkdir, readFile, writeFile, readdir, unlink, stat } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash, randomUUID } from "node:crypto";

/* Alles liegt unter ~/.chatautopsie. Nichts verlässt den Rechner; es gibt
   keine Synchronisierung, keinen Cloud-Pfad und keine Telemetrie. */
export const WURZEL = join(homedir(), ".chatautopsie");
const BERICHTE = join(WURZEL, "berichte");
const ROHTEXTE = join(WURZEL, "rohtexte");
const EINSTELLUNGEN = join(WURZEL, "einstellungen.json");

export async function vorbereiten() {
  await mkdir(BERICHTE, { recursive: true });
  await mkdir(ROHTEXTE, { recursive: true });
}

const pfad = (ordner, id) => join(ordner, id.replace(/[^a-z0-9-]/gi, "") + ".json");

/** Speichert Bericht und Rohnachrichten getrennt — die Bibliothek bleibt schlank. */
export async function sichern(bericht) {
  const id = bericht.meta.id || randomUUID();
  bericht.meta.id = id;
  const { nachrichten, ...ohne } = bericht;
  await writeFile(pfad(BERICHTE, id), JSON.stringify(ohne), "utf8");
  if (nachrichten) {
    await writeFile(pfad(ROHTEXTE, id), JSON.stringify(nachrichten), "utf8");
  }
  return id;
}

export async function laden(id, mitNachrichten = false) {
  const bericht = JSON.parse(await readFile(pfad(BERICHTE, id), "utf8"));
  if (mitNachrichten) {
    try {
      bericht.nachrichten = JSON.parse(await readFile(pfad(ROHTEXTE, id), "utf8"))
        .map((m) => ({ ...m, d: new Date(m.d) }));
    } catch { bericht.nachrichten = []; }
  }
  return bericht;
}

export async function bibliothek() {
  const dateien = (await readdir(BERICHTE).catch(() => [])).filter((f) => f.endsWith(".json"));
  const eintraege = await Promise.all(dateien.map(async (f) => {
    try {
      const b = JSON.parse(await readFile(join(BERICHTE, f), "utf8"));
      return {
        id: b.meta.id,
        titel: b.meta.titel,
        plattform: b.meta.plattform,
        plattformLabel: b.meta.plattformLabel,
        teilnehmer: b.meta.teilnehmer,
        gesamt: b.meta.gesamt,
        von: b.meta.von, bis: b.meta.bis,
        erstellt: b.meta.erstellt,
        hatKi: Boolean(b.ki),
      };
    } catch { return null; }
  }));
  return eintraege.filter(Boolean).sort((a, b) => new Date(b.erstellt) - new Date(a.erstellt));
}

export async function loeschen(id) {
  await unlink(pfad(BERICHTE, id)).catch(() => {});
  await unlink(pfad(ROHTEXTE, id)).catch(() => {});
}

/** Gleiche Datei zweimal geladen? Dann den vorhandenen Bericht nehmen. */
export function fingerabdruck(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

export async function findeNachFingerabdruck(fp) {
  for (const e of await bibliothek()) {
    try {
      const b = JSON.parse(await readFile(pfad(BERICHTE, e.id), "utf8"));
      if (b.meta.fingerabdruck === fp) return e.id;
    } catch {}
  }
  return null;
}

export async function einstellungen() {
  try { return JSON.parse(await readFile(EINSTELLUNGEN, "utf8")); }
  catch { return { modell: null, theme: "auto" }; }
}

export async function einstellungenSchreiben(neu) {
  const alt = await einstellungen();
  const zusammen = { ...alt, ...neu };
  await writeFile(EINSTELLUNGEN, JSON.stringify(zusammen, null, 2), "utf8");
  return zusammen;
}

export async function platzbedarf() {
  let bytes = 0;
  for (const ordner of [BERICHTE, ROHTEXTE]) {
    for (const f of await readdir(ordner).catch(() => [])) {
      bytes += (await stat(join(ordner, f)).catch(() => ({ size: 0 }))).size;
    }
  }
  return bytes;
}
