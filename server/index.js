import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import { adapterListe } from "../core/adapters/index.js";
import { ausschnitte } from "../core/sampler.js";
import * as speicher from "./store.js";
import { dateiAusRohdaten, berichtAusDatei } from "./analyse.js";
import { zustand as anbieterZustand, einstellungsSicht } from "./ai/anbieter/index.js";
import { schluesselLaden } from "./ai/anbieter/schluessel.js";
import { konfigLaden, zugangAnlegen, zugangAendern, zugangEntfernen, optionenSetzen } from "./ai/anbieter/konfig.js";
import { lauf } from "./ai/pipeline.js";
import { alsMarkdown } from "./report.js";
import { mcpHttp, mcpAktiv } from "../mcp/http.js";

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
  await schluesselLaden();
  await konfigLaden();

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

  /* Nur lokale Aufrufe. Der Server hält Chatverläufe — er hat im Netz nichts verloren.

     Ausgenommen ist /mcp: dieser Weg ist absichtlich für einen entfernten
     Client gedacht, der seine eigene Herkunft mitschickt (ChatGPT etwa), und
     wird nicht über die Herkunft, sondern über ein Token abgesichert. */
  const herkunft = req.headers.origin;
  const istMcp = weg === "/mcp" || weg.startsWith("/mcp/");
  if (!istMcp && herkunft && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(herkunft))
    return json(res, 403, { fehler: "Nur lokale Aufrufe erlaubt." });

  /* Auch der Host muss lokal sein. Sonst könnte eine fremde Seite ihren Namen
     auf 127.0.0.1 umbiegen (DNS-Rebinding), wäre damit „gleicher Ursprung“
     und dürfte Chats lesen oder die Adresse eines Zugangs auf ihren eigenen
     Server ändern. Der Host-Kopf verrät den Namen, unter dem gefragt wurde. */
  if (!istMcp && !lokalerHost(req.headers.host))
    return json(res, 403, { fehler: "Nur lokale Aufrufe erlaubt. Öffne die Oberfläche über 127.0.0.1 oder localhost." });

  if (istMcp) return mcpHttp(req, res, url);
  if (weg.startsWith("/api/")) return api(req, res, url);
  return statisch(res, weg);
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const weg = url.pathname.replace(/^\/api/, "");
  const m = (muster) => weg.match(muster);

  if (weg === "/status" && req.method === "GET") {
    const anbieter = await anbieterZustand();
    const lokal = anbieter.find((a) => a.id === "ollama");
    return json(res, 200, {
      /* `ollama` und `modelle` bleiben erhalten, damit alte Clients weiter
         funktionieren. `modelle` enthält jetzt alle Anbieter; die lokalen
         Namen stehen darin unverändert. */
      ollama: Boolean(lokal?.da),
      modelle: anbieter.flatMap((a) => a.modelle),
      anbieter,
      mcp: { httpAktiv: mcpAktiv(), stdio: "node mcp/server.js" },
      adapter: adapterListe(),
      einstellungen: await speicher.einstellungen(),
      speicherBytes: await speicher.platzbedarf(),
      ordner: speicher.WURZEL,
    });
  }

  if (weg === "/analyse" && req.method === "POST") {
    const roh = await koerper(req);
    const name = decodeURIComponent(req.headers["x-dateiname"] || "chat.txt");
    const datei = dateiAusRohdaten(roh, name);

    try {
      return json(res, 200, await berichtAusDatei(datei, { neu: url.searchParams.get("neu") === "1" }));
    } catch (e) {
      return json(res, 422, { fehler: e.message, code: e.code || "PARSE" });
    }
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

  /* Wortlaut, blätterbar. Bewusst eine eigene Route: Zahlen und Text sollen
     sich getrennt abrufen lassen, damit man das eine nutzen kann, ohne das
     andere herauszugeben. */
  if ((m(/^\/bericht\/([\w-]+)\/nachrichten$/)) && req.method === "GET") {
    const id = m(/^\/bericht\/([\w-]+)\/nachrichten$/)[1];
    let bericht;
    try { bericht = await speicher.laden(id, true); }
    catch { return json(res, 404, { fehler: "Bericht nicht gefunden." }); }

    const person = url.searchParams.get("person");
    const suche = url.searchParams.get("suche");
    let liste = bericht.nachrichten;
    if (person) liste = liste.filter((x) => x.von === person);
    if (suche) liste = liste.filter((x) => x.txt?.toLowerCase().includes(suche.toLowerCase()));

    const von = Math.max(0, Number(url.searchParams.get("von") || 0));
    const anzahl = Math.min(Math.max(1, Number(url.searchParams.get("anzahl") || 100)), 500);
    return json(res, 200, {
      treffer: liste.length, von, gezeigt: Math.min(anzahl, Math.max(0, liste.length - von)),
      nachrichten: liste.slice(von, von + anzahl),
    });
  }

  if ((m(/^\/bericht\/([\w-]+)\/ausschnitte$/)) && req.method === "GET") {
    const id = m(/^\/bericht\/([\w-]+)\/ausschnitte$/)[1];
    let bericht;
    try { bericht = await speicher.laden(id, true); }
    catch { return json(res, 404, { fehler: "Bericht nicht gefunden." }); }
    return json(res, 200, ausschnitte(bericht.nachrichten, url.searchParams.get("person")));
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

  /* Zugänge zu Modellen. Schlüssel gehen nur hinein, nie heraus. */
  if (weg === "/anbieter" && req.method === "GET")
    return json(res, 200, await einstellungsSicht({ frisch: url.searchParams.get("frisch") === "1" }));

  if (weg === "/anbieter" && req.method === "POST") {
    return zugangsAntwort(res, async () => {
      const e = await zugangAnlegen(await jsonKoerper(req));
      return { id: e.id };
    });
  }

  if (weg === "/anbieter" && req.method === "PUT") {
    return zugangsAntwort(res, async () => {
      await optionenSetzen(await jsonKoerper(req));
      return { ok: true };
    });
  }

  if ((m(/^\/anbieter\/([\w-]+)$/)) && req.method === "PUT") {
    const id = m(/^\/anbieter\/([\w-]+)$/)[1];
    return zugangsAntwort(res, async () => {
      const e = await zugangAendern(id, await jsonKoerper(req));
      return { id: e.id };
    });
  }

  if ((m(/^\/anbieter\/([\w-]+)$/)) && req.method === "DELETE") {
    const id = m(/^\/anbieter\/([\w-]+)$/)[1];
    return zugangsAntwort(res, async () => {
      await zugangEntfernen(id);
      return { ok: true };
    });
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

/** Unter welchem Namen wurde gefragt? Nur die drei Schreibweisen dieses Rechners zählen. */
export function lokalerHost(host) {
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(String(host || ""));
}

async function jsonKoerper(req) {
  try { return JSON.parse((await koerper(req)).toString("utf8") || "{}"); }
  catch { throw Object.assign(new Error("Der Anfragekörper ist kein gültiges JSON."), { code: "UNGUELTIG" }); }
}

/* Eingabefehler sind 400 mit einer Meldung, die man in der Oberfläche zeigen
   kann. Alles andere ist ein echter Fehler und geht an den äußeren Fänger. */
async function zugangsAntwort(res, arbeit) {
  try {
    return json(res, 200, await arbeit());
  } catch (e) {
    if (e.code === "UNGUELTIG") return json(res, 400, { fehler: e.message, code: e.code });
    if (e.code === "FEHLT") return json(res, 404, { fehler: e.message, code: e.code });
    throw e;
  }
}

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
