import { wache, wacheFehler, sseDaten, fehlerMeldung } from "./wache.js";

/* Claude über die Messages-API. Kein SDK: ein fetch, ein SSE-Strom, fertig.
   Das Projekt bleibt ohne Abhängigkeiten.

   ACHTUNG, das ist der Punkt, an dem Chatausschnitte den Rechner verlassen.
   Ohne Schlüssel (in den Einstellungen oder als ANTHROPIC_API_KEY) taucht
   dieser Anbieter in keiner Auswahl auf. */

const VERSION = () => process.env.ANTHROPIC_VERSION || "2023-06-01";

/* Fällt die Modellliste aus, weil das Netz fehlt, bleibt diese Auswahl. Die
   Liste vom Server ist immer die genauere, deshalb wird sie zuerst gefragt und
   das hier nur als Netz darunter gespannt. */
const FALLBACK = [
  { name: "claude-opus-5", anzeige: "Claude Opus 5 · stärkste Analyse" },
  { name: "claude-sonnet-5", anzeige: "Claude Sonnet 5 · guter Mittelweg" },
  { name: "claude-haiku-4-5-20251001", anzeige: "Claude Haiku 4.5 · schnell und günstig" },
];

const merker = new Map();

export function anthropicZugang(e) {
  const label = e.name;

  return {
    id: e.id,
    art: "anthropic",
    label,
    cloud: !e.lokal,
    hinweis: `In der App unter Einstellungen → ${label}`,

    erreichbar() {
      return Boolean(e.schluessel);
    },

    async modelleAbrufen({ frisch = false } = {}) {
      if (!e.schluessel) return { liste: [], fehler: "Kein API-Schlüssel eingetragen." };

      const merkname = `${e.id}|${e.basis}|${e.schluessel.slice(-8)}`;
      const alt = merker.get(merkname);
      if (!frisch && alt && Date.now() - alt.zeit < 600000) return alt.ergebnis;

      let ergebnis;
      try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 8000);
        const r = await fetch(`${e.basis}/v1/models?limit=100`, {
          signal: ctl.signal,
          headers: { "x-api-key": e.schluessel, "anthropic-version": VERSION() },
        });
        clearTimeout(t);
        if (!r.ok) {
          ergebnis = { liste: [], fehler: (await fehlerMeldung(r, label)).message };
        } else {
          const j = await r.json();
          const gefunden = (j.data || [])
            .filter((m) => typeof m.id === "string")
            .map((m) => ({ name: m.id, anzeige: m.display_name || m.id }));
          ergebnis = { liste: gefunden.length ? gefunden : FALLBACK, fehler: null };
        }
      } catch {
        /* Kein Netz: die feste Auswahl zeigen, damit man trotzdem wählen kann.
           Ein abgelehnter Schlüssel landet dagegen oben als Fehler. */
        return { liste: FALLBACK, fehler: `${label} war gerade nicht erreichbar; gezeigt wird eine feste Auswahl.` };
      }
      if (!ergebnis.fehler) merker.set(merkname, { zeit: Date.now(), ergebnis });
      return ergebnis;
    },

    async chat({ modell, system, nutzer, json = true, temperatur = 0.6, beiZeichen, signal, maxToken = 4096 }) {
      if (!e.schluessel) throw new Error(`Für ${label} ist kein API-Schlüssel eingetragen. Einstellungen → ${label}.`);

      const w = wache({ signal });
      try {
        const antwort = await fetch(`${e.basis}/v1/messages`, {
          method: "POST",
          signal: w.signal,
          headers: {
            "content-type": "application/json",
            accept: "text/event-stream",
            "x-api-key": e.schluessel,
            "anthropic-version": VERSION(),
          },
          body: JSON.stringify({
            model: modell,
            max_tokens: maxToken,
            temperature: temperatur,
            stream: true,
            system,
            /* Die vorgeschriebene offene Klammer ist der zuverlässigste Weg zu
               reinem JSON: danach schreibt das Modell keine Einleitung mehr. */
            messages: json
              ? [{ role: "user", content: nutzer }, { role: "assistant", content: "{" }]
              : [{ role: "user", content: nutzer }],
          }),
        });

        if (!antwort.ok) throw await fehlerMeldung(antwort, label);

        let gesamt = json ? "{" : "";
        let abgeschnitten = false;

        for await (const d of sseDaten(antwort)) {
          let stueck;
          try { stueck = JSON.parse(d); } catch { continue; }
          if (stueck.type === "error") throw new Error(`${label} meldet: ${stueck.error?.message || stueck.error?.type || "Fehler"}`);
          w.stilleNeu();
          if (stueck.type === "content_block_delta" && stueck.delta?.type === "text_delta") {
            gesamt += stueck.delta.text;
            beiZeichen?.(stueck.delta.text, gesamt.length);
          }
          if (stueck.type === "message_delta" && stueck.delta?.stop_reason === "max_tokens") abgeschnitten = true;
        }

        if (abgeschnitten)
          throw new Error(`Die Antwort war nach ${maxToken} Token noch nicht fertig und wurde abgeschnitten. Mehr Platz geben: Einstellungen → Antwortlänge.`);

        return gesamt;
      } catch (err) {
        throw wacheFehler(w, err, label);
      } finally {
        w.schliessen();
      }
    },
  };
}
