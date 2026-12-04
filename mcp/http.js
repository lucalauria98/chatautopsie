import { timingSafeEqual } from "node:crypto";
import { behandelnStapel, parseFehler, NAME, VERSION } from "./protokoll.js";

/* MCP über HTTP — der Weg für Clients, die keinen Prozess starten können;
   ChatGPT ist der Hauptfall.

   Standardmäßig AUS. Dieser Weg wird erst geöffnet, wenn ein Token gesetzt ist:

     CA_MCP_TOKEN=$(openssl rand -hex 32) npm start

   Das ist kein Zierrat. Der Server hält vollständige Chatverläufe, und wer
   ihn für ChatGPT erreichbar macht, führt einen Tunnel von außen auf diesen
   Rechner. Ohne Token gibt es diese Route nicht.

   Erlaubt sind drei Wege, das Token mitzuschicken:
     Authorization: Bearer <token>     — der saubere Weg
     X-API-Key: <token>
     POST /mcp/<token>                 — für Clients, die keine eigenen
                                         Kopfzeilen erlauben. Bequem, aber das
                                         Token landet in jedem Protokoll
                                         unterwegs; nur nehmen, wenn es sein muss. */

const MAX_KOERPER = 4 * 1024 * 1024;

export const mcpToken = () => process.env.CA_MCP_TOKEN?.trim() || null;
export const mcpAktiv = () => Boolean(mcpToken());

/** Zeichenweise gleich lange Prüfung — ein Vergleich soll nicht verraten, wie weit er kam. */
function gleich(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  if (!x.length || x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

function antwortJson(res, status, daten, kopf = {}) {
  const text = JSON.stringify(daten);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...kopf });
  res.end(text);
}

function koerper(req) {
  return new Promise((aufloesen, ablehnen) => {
    const teile = [];
    let laenge = 0;
    req.on("data", (c) => {
      laenge += c.length;
      if (laenge > MAX_KOERPER) { ablehnen(new Error("Anfrage zu groß.")); req.destroy(); return; }
      teile.push(c);
    });
    req.on("end", () => aufloesen(Buffer.concat(teile)));
    req.on("error", ablehnen);
  });
}

/**
 * Behandelt alles unter /mcp. Der Aufrufer hat nur zu entscheiden, dass der
 * Pfad hierher gehört — Methode, Token und Protokoll regelt diese Datei.
 */
export async function mcpHttp(req, res, url) {
  const erwartet = mcpToken();
  if (!erwartet) {
    return antwortJson(res, 404, {
      fehler: "Die MCP-HTTP-Schnittstelle ist aus.",
      hinweis: "Mit einem Token einschalten: CA_MCP_TOKEN=$(openssl rand -hex 32) npm start",
    });
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204, { Allow: "POST, DELETE, OPTIONS" });
    return res.end();
  }

  /* Token aus Kopfzeile oder aus dem Pfad. */
  const kopf = req.headers.authorization || "";
  const ausKopf = /^Bearer\s+(.+)$/i.exec(kopf)?.[1]?.trim() || req.headers["x-api-key"] || null;
  const ausPfad = url.pathname.replace(/^\/mcp\/?/, "") || null;

  if (!gleich(ausKopf, erwartet) && !gleich(ausPfad, erwartet)) {
    return antwortJson(res, 401, { fehler: "Token fehlt oder passt nicht." }, { "WWW-Authenticate": 'Bearer realm="chatautopsie"' });
  }

  /* Ein Serverstrom von sich aus (GET) gehört nicht zu diesem Server: alles,
     was er sagt, sagt er als Antwort. */
  if (req.method === "GET") {
    return antwortJson(res, 405, { fehler: "Dieser Server eröffnet keinen eigenen Strom. Schick JSON-RPC per POST." }, { Allow: "POST, DELETE, OPTIONS" });
  }

  /* Sitzung beenden: wir führen keine, also ist das immer schon erledigt. */
  if (req.method === "DELETE") return antwortJson(res, 200, {});

  if (req.method !== "POST") {
    return antwortJson(res, 405, { fehler: `${req.method} ist hier nicht vorgesehen.` }, { Allow: "POST, DELETE, OPTIONS" });
  }

  let roh;
  try { roh = (await koerper(req)).toString("utf8"); }
  catch (e) { return antwortJson(res, 413, { fehler: e.message }); }

  let nachricht;
  try { nachricht = JSON.parse(roh); }
  catch { return antwortJson(res, 400, parseFehler()); }

  const antwort = await behandelnStapel(nachricht);

  /* Nur Benachrichtigungen drin? Dann gibt es nichts zu antworten. */
  if (!antwort) {
    res.writeHead(202, { "Content-Length": "0" });
    return res.end();
  }

  return antwortJson(res, 200, antwort, { "MCP-Protocol-Version": req.headers["mcp-protocol-version"] || "2025-06-18" });
}

export const mcpKennung = `${NAME} ${VERSION}`;
