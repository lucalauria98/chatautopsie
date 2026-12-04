#!/usr/bin/env node
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { starten } from "../server/index.js";
import { zustand as anbieterZustand } from "../server/ai/anbieter/index.js";
import { mcpAktiv } from "../mcp/http.js";
import { WURZEL } from "../server/store.js";

const PORT = Number(process.env.PORT || 4788);
const OEFFNEN = process.env.OPEN !== "0" && !process.argv.includes("--no-open");
const MCP_SERVER = fileURLToPath(new URL("../mcp/server.js", import.meta.url));

const f = {
  fett: (s) => `\x1b[1m${s}\x1b[0m`,
  gruen: (s) => `\x1b[32m${s}\x1b[0m`,
  gelb: (s) => `\x1b[33m${s}\x1b[0m`,
  grau: (s) => `\x1b[90m${s}\x1b[0m`,
};

/* `npm run dev` startet den Server bei jeder gespeicherten Datei neu. Ohne
   diese Sperre öffnet jeder Neustart einen weiteren Tab. Node markiert den
   Kindprozess von --watch mit WATCH_REPORT_DEPENDENCIES; der Watcher selbst
   ist der Elternprozess und bleibt über alle Neustarts derselbe. Also wird
   pro Watcher einmal geöffnet. */
function ersterStart() {
  if (!process.env.WATCH_REPORT_DEPENDENCIES) return true;
  const marke = join(tmpdir(), `chatautopsie-geoeffnet-${process.ppid}`);
  if (existsSync(marke)) return false;
  try { writeFileSync(marke, ""); } catch {}
  return true;
}

/* Eine Zeile je Fähigkeit, gleiche Breite: ● da, ○ nicht da. */
const zeile = (da, name, text) =>
  `  ${da ? f.gruen("●") : f.gelb("○")} ${name.padEnd(14)} ${da ? text : f.gelb(text)}`;

try {
  const { adresse } = await starten({ port: PORT });
  /* Nach starten(), weil erst dort die Schlüsseldatei gelesen wird. */
  const anbieter = await anbieterZustand();

  const zeilen = [
    `  ${f.fett("Chatautopsie")} ${f.grau("v1.1.0")}`,
    "",
    `  ${f.gruen("●")} ${"Oberfläche".padEnd(14)} ${f.fett(adresse)}`,
    ...anbieter.map((a) => {
      const name = a.label.split(" (")[0];
      const anzahl = `${a.modelle.length} Modell${a.modelle.length === 1 ? "" : "e"}`;
      if (a.id === "ollama")
        return zeile(a.da, name, a.da ? anzahl : "nicht erreichbar — starte es mit: ollama serve");
      return zeile(a.da, name, a.da ? `bereit · ${anzahl}` : "kein Schlüssel — in der App unter Einstellungen");
    }),
    ...(anbieter.some((a) => a.id !== "ollama") ? [] :
      [`  ${f.grau("○")} ${"Cloud".padEnd(14)} ${f.grau("keine — Venice, Claude & Co. in der App unter Einstellungen")}`]),
    zeile(true, "MCP", f.grau(`node ${MCP_SERVER}`)),
    zeile(mcpAktiv(), "MCP über HTTP", mcpAktiv() ? f.grau(`${adresse}/mcp`) : "aus — einschalten mit CA_MCP_TOKEN=…"),
    `  ${f.grau("●")} ${"Daten".padEnd(14)} ${f.grau(WURZEL)}`,
    "",
    `  ${f.grau("Kennzahlen rechnet dieses Programm selbst. Beenden mit Strg+C.")}`,
    "",
  ];
  console.log("\n" + zeilen.join("\n"));

  if (OEFFNEN && ersterStart()) spawn("open", [adresse], { stdio: "ignore", detached: true }).unref();
} catch (e) {
  console.error(`\n  ${f.gelb("Start fehlgeschlagen:")} ${e.message}\n`);
  process.exit(1);
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => { console.log("\n  Beendet.\n"); process.exit(0); });
}
