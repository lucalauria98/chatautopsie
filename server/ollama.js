/* Schmaler Mantel um die Ollama-HTTP-Schnittstelle. Läuft alles auf
   127.0.0.1 — der Server hier spricht mit Ollama, nicht der Browser.
   Damit entfällt der ganze CORS-Zirkus, und das Modell braucht kein
   OLLAMA_ORIGINS. */

const BASIS = process.env.OLLAMA_HOST?.replace(/\/$/, "") || "http://127.0.0.1:11434";

/* Zwei Uhren statt einer.

   Ein lokales Modell darf langsam sein — auf einem ausgelasteten Rechner
   dauert ein Durchgang auch mal fünf Minuten, und das ist kein Fehler.
   Es darf aber nicht stumm sein: Kommt über längere Zeit kein einziges
   Zeichen, rechnet nichts mehr, und der Nutzer soll das erfahren statt
   einen Kreisel anzustarren. */
const STILLE_MAX = Number(process.env.CA_STILLE_SEK || 150) * 1000;
const GESAMT_MAX = Number(process.env.CA_GESAMT_SEK || 900) * 1000;

const spanne = (ms) => {
  if (ms < 90000) return `${Math.round(ms / 1000)} Sekunden`;
  const min = ms / 60000;
  return `${(Number.isInteger(min) ? min : min.toFixed(1).replace(".", ","))} Minuten`;
};

export async function erreichbar() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2000);
    const r = await fetch(BASIS + "/api/tags", { signal: ctl.signal });
    clearTimeout(t);
    return r.ok;
  } catch { return false; }
}

export async function modelle() {
  const r = await fetch(BASIS + "/api/tags");
  if (!r.ok) throw new Error("Ollama antwortet nicht (" + r.status + ")");
  const j = await r.json();
  return (j.models || [])
    .map((m) => ({
      name: m.name,
      groesse: m.size,
      parameter: m.details?.parameter_size || null,
      familie: m.details?.family || null,
      geaendert: m.modified_at,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Ein Durchgang gegen das Modell. Streamt Zeichen an `beiZeichen`, damit die
 * Oberfläche zeigen kann, dass etwas passiert — lokale Modelle brauchen auf
 * einem Laptop gern eine Minute, und eine stumme Minute fühlt sich kaputt an.
 *
 * @returns {Promise<string>} vollständige Antwort
 */
export async function chat({ modell, system, nutzer, json = true, temperatur = 0.6, kontext = 8192, wiederholStrafe = 1.1, beiZeichen, signal }) {
  const uhr = new AbortController();
  const grund = { art: null };
  signal?.addEventListener("abort", () => { grund.art = "abbruch"; uhr.abort(); }, { once: true });

  let stilleUhr;
  const stilleNeu = () => {
    clearTimeout(stilleUhr);
    stilleUhr = setTimeout(() => { grund.art = "stille"; uhr.abort(); }, STILLE_MAX);
  };
  const gesamtUhr = setTimeout(() => { grund.art = "gesamt"; uhr.abort(); }, GESAMT_MAX);
  stilleNeu();

  /* Der Aufrufer darf nicht davon abhängen, dass abort() die Verbindung
     wirklich losreißt: Hängt der Rechner, kann ein fetch den Abbruch minutenlang
     überleben. Also läuft die Uhr als eigenes Rennen neben dem Durchgang — wer
     zuerst fertig ist, entscheidet. Die abgehängte Verbindung räumt Node selbst auf. */
  const wecker = new Promise((_, ablehnen) => {
    const pruefen = setInterval(() => {
      if (grund.art && grund.art !== "abbruch") { clearInterval(pruefen); ablehnen(new Error(grund.art)); }
    }, 500);
    pruefen.unref?.();
  });

  try {
    return await Promise.race([durchgang(), wecker]);
  } catch (e) {
    if (grund.art === "stille")
      throw new Error(`Das Modell hat ${spanne(STILLE_MAX)} lang kein Zeichen geliefert. Das passiert, wenn sich der Modellprozess verkeilt hat — lade ihn neu:\n\nollama stop ${modell}\n\nHilft das nicht, ist meist der Arbeitsspeicher knapp: speicherhungrige Programme schließen oder ein kleineres Modell nehmen.`);
    if (grund.art === "gesamt")
      throw new Error(`Der Durchgang hat länger als ${spanne(GESAMT_MAX)} gebraucht und wurde beendet. Lade den Modellprozess neu (ollama stop ${modell}) oder nimm ein kleineres Modell wie llama3.1:8b.`);
    throw e;
  } finally {
    clearTimeout(stilleUhr);
    clearTimeout(gesamtUhr);
  }

  async function durchgang() {
  const antwort = await fetch(BASIS + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: uhr.signal,
    body: JSON.stringify({
      model: modell,
      stream: true,
      ...(json ? { format: "json" } : {}),
      /* repeat_penalty gegen Endlosschleifen: mit format:"json" rutschen
         kleinere Modelle sonst gern in wiederholte Schlüssel und Ollama
         bricht mit "token repeat limit reached" ab. */
      options: { temperature: temperatur, num_ctx: kontext, repeat_penalty: wiederholStrafe, top_p: 0.9 },
      messages: [
        { role: "system", content: system },
        { role: "user", content: nutzer },
      ],
    }),
  });

  if (!antwort.ok) {
    const txt = await antwort.text().catch(() => "");
    throw new Error(`Ollama meldet ${antwort.status}. ${txt.slice(0, 200)}`);
  }

  const leser = antwort.body.getReader();
  const decoder = new TextDecoder();
  let puffer = "", gesamt = "";

  while (true) {
    const { done, value } = await leser.read();
    if (done) break;
    puffer += decoder.decode(value, { stream: true });
    const zeilen = puffer.split("\n");
    puffer = zeilen.pop() ?? "";
    for (const z of zeilen) {
      if (!z.trim()) continue;
      let stueck;
      try { stueck = JSON.parse(z); } catch { continue; }
      if (stueck.error) throw new Error(stueck.error);
      const c = stueck.message?.content;
      if (c) { gesamt += c; stilleNeu(); beiZeichen?.(c, gesamt.length); }
    }
  }
  return gesamt;
  }
}

/** Modelle schreiben gern ```json davor. Das hier räumt hinterher auf. */
export function jsonLesen(roh) {
  let t = String(roh).replace(/```json|```/g, "").trim();
  const von = t.search(/[{[]/);
  if (von > 0) t = t.slice(von);
  const bis = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (bis > -1) t = t.slice(0, bis + 1);
  return JSON.parse(t);
}
