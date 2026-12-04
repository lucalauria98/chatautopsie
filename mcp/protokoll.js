import {
  SERVER_HINWEIS, werkzeugListe, werkzeugRufen, ressourcenListe, ressourceLesen,
} from "./werkzeuge.js";

/* Das Model-Context-Protocol ist JSON-RPC 2.0 mit festgelegten Methodennamen.
   Das passt in eine Datei, und genau deshalb steht hier kein SDK: Chatautopsie
   hat keine Abhängigkeiten, und das soll so bleiben.

   Diese Datei kennt keinen Transportweg. Sie nimmt eine Nachricht und gibt eine
   Antwort — über stdin/stdout (mcp/server.js) oder über HTTP (mcp/http.js). */

export const NAME = "chatautopsie";
export const VERSION = "1.1.0";

/* Neueste zuerst. Spricht ein Client eine ältere Fassung, die wir kennen,
   antworten wir in seiner — sonst in unserer. */
const PROTOKOLLE = ["2025-06-18", "2025-03-26", "2024-11-05"];

const ergebnis = (id, result) => ({ jsonrpc: "2.0", id, result });
const fehler = (id, code, message, data) => ({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } });

/**
 * Behandelt genau eine Nachricht.
 * @returns {Promise<object|null>} null bei Benachrichtigungen — darauf
 *          antwortet man im JSON-RPC nicht.
 */
export async function behandeln(nachricht) {
  if (!nachricht || typeof nachricht !== "object" || Array.isArray(nachricht))
    return fehler(null, -32600, "Keine gültige JSON-RPC-Nachricht.");

  const { id = null, method, params = {} } = nachricht;
  const istAnfrage = id !== null && id !== undefined;

  /* Antworten auf unsere eigenen Anfragen stellen wir keine — also ignorieren. */
  if (!method) return null;

  try {
    switch (method) {
      case "initialize": {
        const gewuenscht = params.protocolVersion;
        return ergebnis(id, {
          protocolVersion: PROTOKOLLE.includes(gewuenscht) ? gewuenscht : PROTOKOLLE[0],
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false, subscribe: false },
          },
          serverInfo: { name: NAME, title: "Chatautopsie", version: VERSION },
          instructions: SERVER_HINWEIS,
        });
      }

      case "ping":
        return istAnfrage ? ergebnis(id, {}) : null;

      case "tools/list":
        return ergebnis(id, { tools: werkzeugListe() });

      case "tools/call": {
        const name = params.name;
        if (!name) return fehler(id, -32602, "Es fehlt der Name des Werkzeugs.");
        try {
          return ergebnis(id, await werkzeugRufen(name, params.arguments));
        } catch (e) {
          /* Ein Werkzeug, das scheitert, ist kein Protokollfehler: das Modell
             soll den Grund lesen und es anders versuchen können. */
          if (e.code === -32602) return fehler(id, -32602, e.message);
          return ergebnis(id, { content: [{ type: "text", text: `Fehler: ${e.message}` }], isError: true });
        }
      }

      case "resources/list":
        return ergebnis(id, { resources: await ressourcenListe() });

      case "resources/templates/list":
        return ergebnis(id, { resourceTemplates: [] });

      case "resources/read":
        return ergebnis(id, await ressourceLesen(params.uri));

      case "logging/setLevel":
        return ergebnis(id, {});

      default:
        /* Benachrichtigungen (notifications/initialized, .../cancelled) brauchen
           keine Antwort — auch unbekannte nicht. */
        if (!istAnfrage || method.startsWith("notifications/")) return null;
        return fehler(id, -32601, `Unbekannte Methode: ${method}`);
    }
  } catch (e) {
    if (!istAnfrage) return null;
    return fehler(id, e.code === -32602 ? -32602 : -32603, e.message || "Unbekannter Fehler");
  }
}

/** Eine Nachricht oder ein Stapel davon. Antworten auf Benachrichtigungen fallen heraus. */
export async function behandelnStapel(roh) {
  if (Array.isArray(roh)) {
    const antworten = (await Promise.all(roh.map(behandeln))).filter(Boolean);
    return antworten.length ? antworten : null;
  }
  return behandeln(roh);
}

export const parseFehler = (id = null) => fehler(id, -32700, "Kein gültiges JSON.");
