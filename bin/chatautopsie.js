#!/usr/bin/env node
import { spawn } from "node:child_process";
import { starten } from "../server/index.js";
import { erreichbar } from "../server/ollama.js";
import { WURZEL } from "../server/store.js";

const PORT = Number(process.env.PORT || 4788);
const OEFFNEN = process.env.OPEN !== "0" && !process.argv.includes("--no-open");

const f = {
  fett: (s) => `\x1b[1m${s}\x1b[0m`,
  gruen: (s) => `\x1b[32m${s}\x1b[0m`,
  gelb: (s) => `\x1b[33m${s}\x1b[0m`,
  grau: (s) => `\x1b[90m${s}\x1b[0m`,
};

try {
  const { adresse } = await starten({ port: PORT });
  const ollamaDa = await erreichbar();

  console.log(`
  ${f.fett("Chatautopsie")} ${f.grau("v1.0.0")}

  ${f.gruen("●")} Oberfläche   ${f.fett(adresse)}
  ${ollamaDa ? f.gruen("●") : f.gelb("○")} Ollama       ${ollamaDa ? "erreichbar" : f.gelb("nicht erreichbar — starte es mit: ollama serve")}
  ${f.grau("●")} Daten        ${f.grau(WURZEL)}

  ${f.grau("Alles bleibt auf diesem Rechner. Beenden mit Strg+C.")}
`);

  if (OEFFNEN) spawn("open", [adresse], { stdio: "ignore", detached: true }).unref();
} catch (e) {
  console.error(`\n  ${f.gelb("Start fehlgeschlagen:")} ${e.message}\n`);
  process.exit(1);
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => { console.log("\n  Beendet.\n"); process.exit(0); });
}
