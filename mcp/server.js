#!/usr/bin/env node
/* MCP über stdin/stdout — der Weg, den Claude Desktop und Claude Code nehmen.

   Einrichten (Claude Code):
     claude mcp add chatautopsie -- node /PFAD/ZU/Chatautopsie/mcp/server.js

   Einrichten (Claude Desktop, ~/Library/Application Support/Claude/claude_desktop_config.json):
     { "mcpServers": { "chatautopsie": {
         "command": "node", "args": ["/PFAD/ZU/Chatautopsie/mcp/server.js"] } } }

   Eiserne Regel dieses Transportwegs: auf stdout steht ausschließlich
   JSON-RPC, eine Nachricht je Zeile. Alles Erklärende geht nach stderr —
   ein console.log an der falschen Stelle legt die Verbindung lahm. */

import { createInterface } from "node:readline";
import { vorbereiten } from "../server/store.js";
import { behandeln, parseFehler, NAME, VERSION } from "./protokoll.js";

await vorbereiten();
process.stderr.write(`[${NAME} ${VERSION}] MCP-Server über stdio bereit.\n`);

const schreiben = (antwort) => {
  if (antwort) process.stdout.write(JSON.stringify(antwort) + "\n");
};

const zeilen = createInterface({ input: process.stdin, crlfDelay: Infinity });

/* Was noch rechnet, wenn stdin zugeht. Ohne diese Menge beendet sich der
   Prozess beim Schließen der Leitung mitten im Werkzeugaufruf — und die
   letzten Antworten fallen still unter den Tisch. */
const laufend = new Set();

zeilen.on("line", (zeile) => {
  const t = zeile.trim();
  if (!t) return;

  let nachricht;
  try { nachricht = JSON.parse(t); }
  catch { return schreiben(parseFehler()); }

  /* Mehrere Anfragen dürfen gleichzeitig laufen; das Protokoll ordnet sie
     über die Id zu. Deshalb hier kein await auf die Vorgängerzeile. */
  const arbeit = (Array.isArray(nachricht)
    ? Promise.all(nachricht.map(behandeln)).then((a) => a.filter(Boolean)).then((a) => (a.length ? a : null))
    : behandeln(nachricht))
    .then(schreiben)
    .catch((e) => process.stderr.write(`[${NAME}] ${e.stack || e.message}\n`))
    .finally(() => laufend.delete(arbeit));

  laufend.add(arbeit);
});

zeilen.on("close", async () => {
  while (laufend.size) await Promise.allSettled([...laufend]);
  process.exit(0);
});
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(0));
