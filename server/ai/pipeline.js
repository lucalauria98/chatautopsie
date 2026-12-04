import { chat, herkunft } from "./anbieter/index.js";
import { jsonLesen } from "./json.js";
import { ausschnitte } from "../../core/sampler.js";
import { diagnosePrompt, coachingPrompt } from "./prompts.js";
import { coachingPruefen, diagnosePruefen, belegSucher } from "./pruefen.js";

/* Zwei Durchgänge statt einem. Ein lokales Modell, das gleichzeitig
   analysieren und coachen soll, macht beides halb. Getrennt bekommt jeder
   Durchgang die volle Aufmerksamkeit — und der zweite darf auf das Ergebnis
   des ersten aufbauen. */

const DURCHGAENGE = 2;

/**
 * Läuft die KI-Analyse und meldet unterwegs, was gerade passiert.
 * @yields {{art:'schritt'|'zeichen'|'teil'|'fertig'|'fehler', ...}}
 */
export async function* lauf({ bericht, nachrichten, modell, coachFuer, signal }) {
  const material = ausschnitte(nachrichten, coachFuer);
  /* Woher die Antwort kommt, gehört ins Ergebnis: ein Bericht soll später noch
     sagen können, ob dafür Ausschnitte den Rechner verlassen haben. */
  const ergebnis = { modell, anbieter: herkunft(modell), erstellt: new Date().toISOString(), coachFuer };
  /* Was die Nachkontrolle aussortiert, sammelt sich über beide Durchgänge.
     Die Oberfläche ersetzt die Liste bei jedem Ereignis, also geht immer die
     ganze hinaus. */
  const steht = belegSucher(nachrichten);
  const verworfen = [];

  /* --- 1. Diagnose --- */
  yield { art: "schritt", nummer: 1, von: DURCHGAENGE, titel: "Liest den Chat", text: "Das Modell verschafft sich einen Überblick über die Dynamik." };

  const d = diagnosePrompt(bericht, material);
  let diagnose = null;
  try {
    const roh = yield* mitWiederholung(
      { modell, ...d, signal, temperatur: 0.6, nummer: 1, titel: "Liest den Chat" }, true);
    const geprueft = diagnosePruefen(roh, steht);
    diagnose = geprueft.diagnose;
    ergebnis.diagnose = diagnose;
    yield { art: "teil", schluessel: "diagnose", inhalt: diagnose };
    if (geprueft.verworfen.length) {
      verworfen.push(...geprueft.verworfen);
      ergebnis.verworfen = verworfen;
      yield { art: "verworfen", liste: [...verworfen] };
    }
  } catch (e) {
    if (e.name === "AbortError") throw e;
    yield { art: "fehler", schritt: "diagnose", text: erklaeren(e) };
  }

  /* --- 2. Coaching --- */
  if (coachFuer) {
    yield { art: "schritt", nummer: 2, von: DURCHGAENGE, titel: `Erarbeitet Tipps für ${coachFuer}`, text: "Konkrete Handlungen und Umformulierungen aus echten Nachrichten." };
    const c = coachingPrompt(bericht, material, coachFuer, diagnose);
    try {
      const rohJson = yield* mitWiederholung(
        { modell, ...c, signal, temperatur: 0.5, nummer: 2, titel: `Erarbeitet Tipps für ${coachFuer}` }, true);
      const anker = (bericht.coaching.find((x) => x.name === coachFuer)?.tipps || []).length;
      const geprueft = coachingPruefen(rohJson, anker, { steht, name: coachFuer });
      ergebnis.coaching = geprueft.coaching;
      yield { art: "teil", schluessel: "coaching", inhalt: geprueft.coaching };
      if (geprueft.verworfen.length) {
        verworfen.push(...geprueft.verworfen);
        ergebnis.verworfen = verworfen;
        yield { art: "verworfen", liste: [...verworfen] };
      }
    } catch (e) {
      if (e.name === "AbortError") throw e;
      yield { art: "fehler", schritt: "coaching", text: erklaeren(e) };
    }
  }

  yield { art: "fertig", ergebnis };
}

/* Ein Durchgang, bei bekannten Ausrutschern einmal wiederholt.

   Zwei Fehler treten regelmäßig auf und sind beide vorübergehend: das Modell
   rutscht in eine Wiederholungsschleife, oder es liefert angeschnittenes JSON.
   Beim zweiten Versuch mit anderer Zufallslage geht es meist durch — das ist
   allemal freundlicher, als den Nutzer den Knopf noch einmal drücken zu lassen. */
const VORUEBERGEHEND = /token repeat limit|repeat limit reached|Unexpected token|Unexpected end of JSON|JSON/i;

async function* mitWiederholung(argumente, jsonPruefen) {
  try {
    const roh = yield* streamen(argumente);
    return jsonPruefen ? jsonLesen(roh) : roh;
  } catch (e) {
    if (e.name === "AbortError" || !VORUEBERGEHEND.test(String(e.message))) throw e;

    yield { art: "schritt", nummer: argumente.nummer, von: DURCHGAENGE,
      titel: argumente.titel + " (zweiter Versuch)",
      text: "Das Modell hat sich verhakt. Noch einmal mit anderer Zufallslage." };

    /* Etwas mehr Temperatur und härtere Wiederholungsstrafe brechen die Schleife auf. */
    const roh = yield* streamen({ ...argumente, temperatur: Math.min(0.95, argumente.temperatur + 0.25), wiederholStrafe: 1.25 });
    return jsonPruefen ? jsonLesen(roh) : roh;
  }
}

/* Ollama streamt per Callback, der Aufrufer will einen Generator.
   Diese Brücke sammelt Zeichen in eine Warteschlange und gibt sie weiter. */
async function* streamen({ modell, system, nutzer, signal, temperatur, wiederholStrafe }) {
  const warteschlange = [];
  let wecken = null;
  let fertig = false, fehler = null, gesamt = "";

  const versprechen = chat({
    modell, system, nutzer, signal, temperatur, wiederholStrafe, json: true, kontext: 8192,
    beiZeichen: (c) => { warteschlange.push(c); wecken?.(); },
  }).then((t) => { gesamt = t; fertig = true; wecken?.(); })
    .catch((e) => { fehler = e; fertig = true; wecken?.(); });

  while (!fertig || warteschlange.length) {
    if (!warteschlange.length) {
      await new Promise((r) => { wecken = r; });
      wecken = null;
      continue;
    }
    yield { art: "zeichen", text: warteschlange.splice(0).join("") };
  }
  await versprechen;
  if (fehler) throw fehler;
  return gesamt;
}

function erklaeren(e) {
  const m = String(e.message || e);
  if (/token repeat limit|repeat limit reached/i.test(m))
    return "Das Modell ist zweimal in eine Wiederholungsschleife gelaufen. Ein anderes Modell hilft meistens — gemma3:12b ist dafür robust.";
  if (/Unexpected token|Unexpected end|JSON/i.test(m))
    return "Das Modell hat auch im zweiten Versuch kein sauberes JSON geliefert. Ein größeres Modell (z. B. gemma3:12b) löst das meistens.";
  if (/model .* not found|no such model/i.test(m))
    return "Dieses Modell ist nicht installiert. Hol es mit: ollama pull <name>";
  if (/API-Schlüssel abgelehnt|kein API-Schlüssel eingetragen|ausgeschaltet/i.test(m)) return m;
  if (/Ratenlimit|überlastet/i.test(m)) return m;
  if (/ECONNREFUSED/i.test(m))
    return "Ollama ist nicht erreichbar. Starte es mit: ollama serve";
  if (/fetch failed/i.test(m))
    return "Keine Verbindung zum Modell. Bei Ollama: ollama serve starten. Bei einem Cloud-Zugang: Netzverbindung und die Adresse unter Einstellungen prüfen.";
  return m;
}
