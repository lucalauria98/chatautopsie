import { wache, wacheFehler, sseDaten, fehlerMeldung } from "./wache.js";

/* Alles, was die Chat-Completions-Schnittstelle von OpenAI spricht: ChatGPT
   selbst, Venice, OpenRouter, LM Studio, vLLM. Ein Zugang ist ein Eintrag aus
   den Einstellungen (Name, Adresse, Schlüssel); diese Fabrik macht daraus
   einen Anbieter.

   Liegt die Adresse nicht auf diesem Rechner, verlassen hier Chatausschnitte
   das Gerät. */

/* Die neueren OpenAI-Reihen rechnen vor dem Antworten und nehmen deshalb weder
   `temperature` noch `max_tokens`. Wer hier falsch rät, bekommt 400. Also
   fragen wir gar nicht erst danach und räumen zusätzlich auf, wenn die API
   trotzdem ein Feld bemängelt. */
const NEUE_REIHE = /^(o[1345]|gpt-5|gpt-6)/i;

/* OpenAI listet unter /models auch Einbettungs-, Bild- und Sprachmodelle. Bei
   OpenAI selbst wissen wir, wie Chatmodelle heißen; bei anderen Diensten
   fliegt nur heraus, was sicher keins ist. */
const OPENAI_CHAT = /^(gpt-|o[134]|chatgpt-)/i;
const OPENAI_KEIN_CHAT = /embed|whisper|tts|dall-e|audio|realtime|image|transcribe|moderation|rerank|instruct/i;
const KEIN_CHAT = /embed|whisper|tts|dall-e|transcribe|moderation|rerank/i;
const KEIN_CHAT_TYP = new Set(["embedding", "embeddings", "image", "tts", "asr", "audio", "rerank", "moderation", "upscale", "inpaint", "video", "music"]);

const host = (basis) => { try { return new URL(basis).hostname.toLowerCase(); } catch { return ""; } };
const istOpenAI = (e) => /(^|\.)openai\.com$/.test(host(e.basis));
/* Venice hängt sonst seinen eigenen Systemprompt vor unseren. Der verwässert
   die Leitplanken (keine Diagnosen, nur Belegtes), also schalten wir ihn ab. */
const istVenice = (e) => e.vorlage === "venice" || /(^|\.)venice\.ai$/.test(host(e.basis));

const merker = new Map();

export function openaiZugang(e) {
  const label = e.name;
  const kopf = () => (e.schluessel ? { authorization: `Bearer ${e.schluessel}` } : {});
  const ohneSchluessel = () => !e.lokal && !e.schluessel;

  return {
    id: e.id,
    art: "openai",
    label,
    cloud: !e.lokal,
    hinweis: `In der App unter Einstellungen → ${label}`,

    erreichbar() {
      return Boolean(e.basis) && !ohneSchluessel();
    },

    /** @returns {Promise<{liste:object[], fehler:string|null}>} */
    async modelleAbrufen({ frisch = false } = {}) {
      if (!e.basis) return { liste: [], fehler: "Keine Adresse eingetragen." };
      if (ohneSchluessel()) return { liste: [], fehler: "Kein API-Schlüssel eingetragen." };

      const merkname = `${e.id}|${e.basis}|${(e.schluessel || "").slice(-8)}`;
      const alt = merker.get(merkname);
      if (!frisch && alt && Date.now() - alt.zeit < 600000) return alt.ergebnis;

      let ergebnis;
      try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 8000);
        const r = await fetch(`${e.basis}/models`, { signal: ctl.signal, headers: kopf() });
        clearTimeout(t);
        if (!r.ok) ergebnis = { liste: [], fehler: (await fehlerMeldung(r, label)).message };
        else ergebnis = { liste: modellListe(await r.json(), e), fehler: null };
      } catch (err) {
        ergebnis = {
          liste: [],
          fehler: err.name === "AbortError"
            ? `${label} hat nicht rechtzeitig geantwortet (${e.basis}).`
            : `${label} ist nicht erreichbar (${err.cause?.code || err.message}). Stimmt die Adresse?`,
        };
      }
      if (!ergebnis.fehler) merker.set(merkname, { zeit: Date.now(), ergebnis });
      return ergebnis;
    },

    async chat({ modell, system, nutzer, json = true, temperatur = 0.6, beiZeichen, signal, maxToken = 4096 }) {
      if (ohneSchluessel()) throw new Error(`Für ${label} ist kein API-Schlüssel eingetragen. Einstellungen → ${label}.`);

      const neu = NEUE_REIHE.test(modell);
      let koerper = {
        model: modell,
        stream: true,
        messages: [{ role: "system", content: system }, { role: "user", content: nutzer }],
        ...(json ? { response_format: { type: "json_object" } } : {}),
        ...(neu ? { max_completion_tokens: maxToken } : { max_tokens: maxToken, temperature: temperatur }),
        ...(istVenice(e) ? { venice_parameters: { include_venice_system_prompt: false, strip_thinking_response: true } } : {}),
      };

      const w = wache({ signal });
      try {
        let antwort;
        /* Höchstens drei Anläufe: jeder streicht genau das Feld, das die API
           gerade bemängelt hat. Danach ist es ein echter Fehler. */
        for (let versuch = 0; ; versuch++) {
          antwort = await fetch(`${e.basis}/chat/completions`, {
            method: "POST",
            signal: w.signal,
            headers: { "content-type": "application/json", accept: "text/event-stream", ...kopf() },
            body: JSON.stringify(koerper),
          });
          if (antwort.ok) break;

          const gekuerzt = versuch < 2 ? await ohneBemaengeltesFeld(antwort, koerper, maxToken) : null;
          if (!gekuerzt) throw await fehlerMeldung(antwort, label);
          koerper = gekuerzt;
        }

        let gesamt = "";
        for await (const d of sseDaten(antwort)) {
          if (d === "[DONE]") break;
          let stueck;
          try { stueck = JSON.parse(d); } catch { continue; }
          if (stueck.error) throw new Error(`${label} meldet: ${stueck.error.message || stueck.error.type}`);
          /* Denkende Modelle schicken lange nur Gedanken (reasoning_content),
             noch keinen Antworttext. Das ist kein Stillstand. */
          w.stilleNeu();
          const c = stueck.choices?.[0];
          const text = c?.delta?.content;
          if (text) {
            gesamt += text;
            beiZeichen?.(text, gesamt.length);
          }
          if (c?.finish_reason === "length")
            throw new Error(`Die Antwort war nach ${maxToken} Token noch nicht fertig und wurde abgeschnitten. Mehr Platz geben: Einstellungen → Antwortlänge.`);
        }
        return gesamt;
      } catch (err) {
        throw wacheFehler(w, err, label);
      } finally {
        w.schliessen();
      }
    },
  };
}

/* /models sieht je nach Dienst etwas anders aus. Venice legt Name und
   Datenschutzstufe in model_spec ab, OpenRouter Name und Kontextlänge oben. */
function modellListe(j, e) {
  const roh = (Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : [])
    .filter((m) => typeof m?.id === "string");

  let liste;
  if (istOpenAI(e)) {
    const chat = roh.filter((m) => OPENAI_CHAT.test(m.id) && !OPENAI_KEIN_CHAT.test(m.id));
    liste = chat.length ? chat : roh;
  } else {
    liste = roh.filter((m) => !KEIN_CHAT.test(m.id) && !KEIN_CHAT_TYP.has(String(m.type || "").toLowerCase()));
  }

  return liste.map((m) => {
    const spec = m.model_spec || {};
    const zusatz = [];
    if (spec.privacy === "private") zusatz.push("privat");
    else if (spec.privacy === "anonymized") zusatz.push("anonymisiert");
    const kontext = Number(m.context_length || spec.availableContextTokens);
    if (kontext > 0) zusatz.push(`${Math.round(kontext / 1000)}k Kontext`);
    if (spec.capabilities?.supportsReasoning) zusatz.push("denkt nach");
    if (spec.offline) zusatz.push("offline");
    const name = typeof spec.name === "string" ? spec.name : typeof m.name === "string" ? m.name : m.id;
    return { name: m.id, anzeige: name, zusatz };
  }).sort((a, b) => a.anzeige.localeCompare(b.anzeige, "de"));
}

/* Liest aus einer 400er-Antwort heraus, welches Feld gestört hat, und gibt den
   Körper ohne dieses Feld zurück, oder null, wenn es nichts zu streichen gibt. */
async function ohneBemaengeltesFeld(antwort, koerper, maxToken) {
  if (antwort.status !== 400) return null;
  const roh = await antwort.clone().text().catch(() => "");
  let meldung = roh;
  try { meldung = JSON.parse(roh).error?.message || roh; } catch {}
  if (!/unsupported|unrecognized|not supported|invalid.*parameter|unknown/i.test(meldung)) return null;

  const neu = { ...koerper };
  if (/temperature/i.test(meldung) && "temperature" in neu) { delete neu.temperature; return neu; }
  if (/max_tokens/i.test(meldung) && "max_tokens" in neu) {
    delete neu.max_tokens;
    neu.max_completion_tokens = maxToken;
    return neu;
  }
  if (/max_completion_tokens/i.test(meldung) && "max_completion_tokens" in neu) {
    delete neu.max_completion_tokens;
    neu.max_tokens = maxToken;
    return neu;
  }
  if (/response_format|json/i.test(meldung) && "response_format" in neu) { delete neu.response_format; return neu; }
  if (/venice_parameters/i.test(meldung) && "venice_parameters" in neu) { delete neu.venice_parameters; return neu; }
  return null;
}
