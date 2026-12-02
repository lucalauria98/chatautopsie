import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import { analysieren } from "../core/analyze.js";
import { adapterListe } from "../core/adapters/index.js";
import { textAusZip, istZip } from "./zip.js";
import * as speicher from "./store.js";
import { erreichbar, modelle } from "./ollama.js";
import { lauf } from "./ai/pipeline.js";
import { alsMarkdown } from "./report.js";

const WEB = fileURLToPath(new URL("../web/", import.meta.url));
const CORE = fileURLToPath(new URL("../core/", import.meta.url));
const MAX_UPLOAD = 200 * 1024 * 1024;

const TYPEN = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

export async function starten({ port = 4788, host = "127.0.0.1" } = {}) {
  await speicher.vorbereiten();

  const server = createServer((req, res) => {
    behandeln(req, res).catch((e) => {
      console.error("[chatautopsie]", e);
      if (!res.headersSent) json(res, 500, { fehler: e.message || "Unbekannter Fehler" });
      else res.end();
    });
  });

  return new Promise((aufloesen, ablehnen) => {
    server.on("error", (e) => {
      if (e.code === "EADDRINUSE") {
        ablehnen(new Error(`Port ${port} ist belegt. Läuft Chatautopsie schon? Sonst: PORT=4789 npm start`));
      } else ablehnen(e);
    });
    server.listen(port, host, () => aufloesen({ server, adresse: `http://${host}:${port}` }));
  });
}

async function behandeln(req, res) {
  const url = new URL(req.url, "http://localhost");
  const weg = url.pathname;

  /* Nur lokale Aufrufe. Der Server hält Chatverläufe — er hat im Netz nichts verloren. */
  const herkunft = req.headers.origin;
  if (herkunft && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(herkunft))
    return json(res, 403, { fehler: "Nur lokale Aufrufe erlaubt." });

  if (weg.startsWith("/api/")) return api(req, res, url);
  return statisch(res, weg);
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const weg = url.pathname.replace(/^\/api/, "");
  const m = (muster) => weg.match(muster);

  if (weg === "/status" && req.method === "GET") {
    const da = await erreichbar();
    return json(res, 200, {
      ollama: da,
      modelle: da ? await modelle().catch(() => []) : [],
      adapter: adapterListe(),
      einstellungen: await speicher.einstellungen(),
      speicherBytes: await speicher.platzbedarf(),
      ordner: speicher.WURZEL,
    });
  }

  if (weg === "/analyse" && req.method === "POST") {
    const roh = await koerper(req);
    const name = decodeURIComponent(req.headers["x-dateiname"] || "chat.txt");

    let datei;
    if (istZip(roh)) {
      const drin = textAusZip(roh);
      /* WhatsApp nennt die Datei im Archiv immer "_chat.txt". Der ZIP-Name
         trägt dagegen den Chatnamen — den will man im Titel sehen. */
      const nichtssagend = /^_chat\.(txt|json)$/i.test(drin.name || "");
      datei = { name: nichtssagend ? name.replace(/\.zip$/i, ".txt") : drin.name || name, text: drin.text };
    } else {
      datei = { name, text: roh.toString("utf8") };
    }

    const fp = speicher.fingerabdruck(datei.text);
    const vorhanden = await speicher.findeNachFingerabdruck(fp);
    if (vorhanden && url.searchParams.get("neu") !== "1") {
      return json(res, 200, { id: vorhanden, bekannt: true });
    }

    let bericht;
    try {
      bericht = analysieren(datei);
    } catch (e) {
      return json(res, 422, { fehler: e.message, code: e.code || "PARSE" });
    }
    bericht.meta.fingerabdruck = fp;
    const id = await speicher.sichern(bericht);
    return json(res, 200, { id, bekannt: false });
  }

  if (weg === "/bibliothek" && req.method === "GET")
    return json(res, 200, await speicher.bibliothek());

  if ((m(/^\/bericht\/([\w-]+)$/)) && req.method === "GET") {
    try {
      return json(res, 200, await speicher.laden(m(/^\/bericht\/([\w-]+)$/)[1]));
    } catch { return json(res, 404, { fehler: "Bericht nicht gefunden." }); }
  }

  if ((m(/^\/bericht\/([\w-]+)$/)) && req.method === "DELETE") {
    await speicher.loeschen(m(/^\/bericht\/([\w-]+)$/)[1]);
    return json(res, 200, { ok: true });
  }

  /* Perspektive wechseln: wer bin ich in diesem Chat? */
  if ((m(/^\/bericht\/([\w-]+)\/ich$/)) && req.method === "POST") {
    const id = m(/^\/bericht\/([\w-]+)\/ich$/)[1];
    const { name } = JSON.parse((await koerper(req)).toString("utf8"));
    const bericht = await speicher.laden(id, true);
    if (!bericht.meta.teilnehmer.includes(name))
      return json(res, 400, { fehler: "Diese Person kommt im Chat nicht vor." });
    bericht.meta.ich = name;
    await speicher.sichern(bericht);
    return json(res, 200, { ok: true, ich: name });
  }

  if ((m(/^\/bericht\/([\w-]+)\/markdown$/)) && req.method === "GET") {
    const bericht = await speicher.laden(m(/^\/bericht\/([\w-]+)\/markdown$/)[1]);
    res.writeHead(200, {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${dateiName(bericht.meta.titel)}.md"`,
    });
    return res.end(alsMarkdown(bericht));
  }

  if ((m(/^\/ki\/([\w-]+)$/)) && req.method === "GET") {
    return kiStream(req, res, m(/^\/ki\/([\w-]+)$/)[1], url);
  }

  if (weg === "/einstellungen" && req.method === "POST") {
    const neu = JSON.parse((await koerper(req)).toString("utf8"));
    return json(res, 200, await speicher.einstellungenSchreiben(neu));
  }

  return json(res, 404, { fehler: "Unbekannte Route." });
}

/* ---------------- KI als Server-Sent-Events ---------------- */
async function kiStream(req, res, id, url) {
  const modell = url.searchParams.get("modell");
  const coachFuer = url.searchParams.get("coach") || null;
  if (!modell) return json(res, 400, { fehler: "Kein Modell angegeben." });

  let bericht;
  try { bericht = await speicher.laden(id, true); }
  catch { return json(res, 404, { fehler: "Bericht nicht gefunden." }); }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  /* Abbrechen nur, wenn der Browser wirklich weggeht — also am RESPONSE
     lauschen, nicht am Request. Bei einem GET ohne Körper meldet `req` sein
     "close" schon, sobald der leere Anfragekörper gelesen ist; daran zu hängen
     würde jede Analyse nach wenigen Sekunden abwürgen. */
  const abbruch = new AbortController();
  res.on("close", () => { if (!res.writableFinished) abbruch.abort(); });
  const senden = (d) => res.write(`data: ${JSON.stringify(d)}\n\n`);

  try {
    for await (const e of lauf({ bericht, nachrichten: bericht.nachrichten, modell, coachFuer, signal: abbruch.signal })) {
      senden(e);
      if (e.art === "fertig") {
        bericht.ki = e.ergebnis;
        await speicher.sichern(bericht);
      }
    }
  } catch (e) {
    if (e.name !== "AbortError") senden({ art: "fehler", text: e.message });
  }
  res.end();
}

/* ---------------- Statische Dateien ---------------- */
async function statisch(res, weg) {
  /* /core/ zeigt auf die Analyse-Module. Die Oberfläche formatiert Zahlen mit
     genau demselben Code wie der Server — sonst driften die Angaben auseinander. */
  const ausCore = weg.startsWith("/core/");
  const wurzel = ausCore ? CORE : WEB;
  const roh = ausCore ? weg.slice("/core".length) : weg === "/" ? "/index.html" : weg;
  const sauber = normalize(roh).replace(/^(\.\.[/\\])+/, "");
  const datei = join(wurzel, sauber);
  if (!datei.startsWith(wurzel)) return json(res, 403, { fehler: "Verboten." });

  try {
    const inhalt = await readFile(datei);
    res.writeHead(200, {
      "Content-Type": TYPEN[extname(datei)] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(inhalt);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Nicht gefunden");
  }
}

/* ---------------- Werkzeug ---------------- */
function json(res, status, daten) {
  const text = JSON.stringify(daten);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(text);
}

function koerper(req) {
  return new Promise((aufloesen, ablehnen) => {
    const teile = [];
    let laenge = 0;
    req.on("data", (c) => {
      laenge += c.length;
      if (laenge > MAX_UPLOAD) { ablehnen(new Error("Datei zu groß (max. 200 MB).")); req.destroy(); return; }
      teile.push(c);
    });
    req.on("end", () => aufloesen(Buffer.concat(teile)));
    req.on("error", ablehnen);
  });
}

const dateiName = (s) => String(s).replace(/[^\w äöüÄÖÜß-]/g, "").trim().slice(0, 60) || "chatautopsie";
