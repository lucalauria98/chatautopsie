import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";

/* API-Schlüssel kommen aus der Umgebung.

   Zusätzlich — und ausschließlich LESEND — aus ~/.chatautopsie/.env, damit man
   sie nicht bei jedem Start exportieren muss. Diese Datei legt das Programm
   niemals selbst an und schreibt sie nie: Schlüssel gehören dem Nutzer, nicht
   der Anwendung. Wer sie anlegt, sollte sie auch abdichten:

     chmod 600 ~/.chatautopsie/.env

   Werte aus der Umgebung haben Vorrang — ein Export in der Shell soll die
   Datei überstimmen können, nicht umgekehrt. */

const DATEI = join(homedir(), ".chatautopsie", ".env");
let geladen = false;

export async function schluesselLaden() {
  if (geladen) return;
  geladen = true;
  let text;
  try { text = await readFile(DATEI, "utf8"); } catch { return; }

  for (const zeile of text.split(/\r?\n/)) {
    const t = zeile.trim();
    if (!t || t.startsWith("#")) continue;
    const m = t.replace(/^export\s+/, "").match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    const name = m[1];
    const wert = m[2].trim().replace(/^(['"])(.*)\1$/, "$2");
    if (!process.env[name] && wert) process.env[name] = wert;
  }
}

/** Nie den Wert weitergeben — nur hier drin wird er benutzt. */
export function schluessel(name) {
  const w = process.env[name];
  return w && w.trim() ? w.trim() : null;
}

export const SCHLUESSELDATEI = DATEI;
