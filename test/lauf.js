#!/usr/bin/env node
/* Selbsttest ohne Testbibliothek: Behauptung, Prüfung, Zählung.
   Läuft in unter einer Sekunde, braucht kein Ollama und kein Internet.
   Für die Anbieter-Tests startet er kurz einen Server auf 127.0.0.1, der die
   Cloud-APIs nachspielt — es geht dabei keine Anfrage nach draußen. */
import { createServer } from "node:http";
import { analysieren } from "../core/analyze.js";
import { lesen } from "../core/adapters/index.js";
import { coachingPruefen, diagnosePruefen, belegSucher } from "../server/ai/pruefen.js";
import { textAusZip, istZip } from "../server/zip.js";
import { teileModell, herkunft, chat as anbieterChat, anbieterFuer, einstellungsSicht, zustand as anbieterZustand } from "../server/ai/anbieter/index.js";
import { konfigLaden, zugangAnlegen, zugangAendern, zugangEntfernen, eintraege, istLokal } from "../server/ai/anbieter/konfig.js";
import { jsonLesen } from "../server/ai/json.js";
import { lokalerHost } from "../server/index.js";
import { mkdtemp, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { behandeln } from "../mcp/protokoll.js";
import { berichtKurz } from "../mcp/werkzeuge.js";
import { mcpAktiv } from "../mcp/http.js";
import { baueChat } from "./fixture.js";

let bestanden = 0, gescheitert = 0;
const pruefe = (name, bedingung, zusatz = "") => {
  if (bedingung) { bestanden++; console.log(`  ✓ ${name}`); }
  else { gescheitert++; console.log(`  ✗ ${name}${zusatz ? " — " + zusatz : ""}`); }
};
const gruppe = (n) => console.log(`\n${n}`);

/* --- Parser --- */
gruppe("Parser");
const schief = analysieren({ name: "Ben.txt", text: baueChat({ muster: "schief" }) });
pruefe("liest WhatsApp-Export", schief.meta.gesamt > 1000, `${schief.meta.gesamt} Nachrichten`);
pruefe("erkennt beide Teilnehmer", schief.meta.teilnehmer.length === 2, schief.meta.teilnehmer.join());
pruefe("Zeitraum stimmt", schief.meta.spanneTage === 119, `${schief.meta.spanneTage} Tage`);
pruefe("verwirft Systemzeilen",
  !analysieren({ name: "x.txt", text: "[01.02.2024, 10:00:00] Nachrichten und Anrufe sind Ende-zu-Ende-verschlüsselt.\n[01.02.2024, 10:01:00] Anna: Hi\n[01.02.2024, 10:02:00] Ben: Hey" })
    .meta.teilnehmer.includes("Nachrichten und Anrufe sind Ende-zu-Ende-verschlüsselt"));

for (const [name, text] of [
  ["Android mit Punkten", "01.03.2024, 10:00 - Anna: Hallo\n01.03.2024, 10:05 - Ben: Hi"],
  ["iOS mit AM/PM", "[3/1/24, 10:00:00 AM] Anna: Hello\n[3/1/24, 2:00:00 PM] Ben: Hi"],
  ["ISO-Datum", "[2024-03-01, 10:00:00] Anna: Hallo\n[2024-03-01, 10:05:00] Ben: Hi"],
]) pruefe(name, lesen({ name: "x.txt", text }).nachrichten.length === 2);

pruefe("weist Unlesbares ab", (() => {
  try { analysieren({ name: "x.txt", text: "kein chat hier" }); return false; }
  catch (e) { return e.code === "FORMAT_UNBEKANNT"; }
})());

/* --- Kennzahlen --- */
gruppe("Kennzahlen");
const anna = schief.personen.find((p) => p.name === "Anna");
const ben = schief.personen.find((p) => p.name === "Ben");
pruefe("erkennt den Vielschreiber", anna.n > ben.n * 2, `${anna.n} zu ${ben.n}`);
pruefe("erkennt Einwort-Antworten", ben.trockenQuote > 0.9, `${Math.round(ben.trockenQuote * 100)} %`);
pruefe("erkennt Fragen", anna.fragenQuote > 0.9, `${Math.round(anna.fragenQuote * 100)} %`);
pruefe("Stundensumme = Nachrichtenzahl", anna.stunden.reduce((a, b) => a + b, 0) === anna.n);
pruefe("Antwort-Histogramm gefüllt", ben.antwortToepfe.reduce((a, b) => a + b, 0) === ben.antwortenAnzahl);
pruefe("Rohliste der Antwortzeiten verworfen", anna.antworten === undefined);

/* --- Scores --- */
gruppe("Scores");
pruefe("Aufwand höher beim Vielschreiber", anna.scores.aufwand.wert > ben.scores.aufwand.wert);
pruefe("Interesse höher beim Fragesteller", anna.scores.interesse.wert > ben.scores.interesse.wert);
pruefe("alle Scores in 0..99", schief.personen.every((p) =>
  Object.values(p.scores).every((s) => s.wert === null || (s.wert >= 0 && s.wert <= 99))));
pruefe("Scores zeigen ihre Bausteine", anna.scores.cringe.teile.length > 3);
pruefe("Gegenseitigkeit erkennt Schieflage", schief.gespraech.gegenseitigkeit.wert < 55,
  String(schief.gespraech.gegenseitigkeit.wert));

const paar = analysieren({ name: "x.txt", text: baueChat({ muster: "gleich" }) });
pruefe("Gegenseitigkeit erkennt Gleichgewicht", paar.gespraech.gegenseitigkeit.wert > 80,
  String(paar.gespraech.gegenseitigkeit.wert));

const gruppeChat = analysieren({ name: "g.txt", text:
  Array.from({ length: 200 }, (_, i) => `[0${(i % 9) + 1}.03.2024, 1${i % 9}:${String(i % 60).padStart(2, "0")}:00] ${["Anna", "Ben", "Cleo"][i % 3]}: Nachricht ${i} mit Text?`).join("\n") });
pruefe("Rizz im Gruppenchat unbestimmbar", gruppeChat.personen[0].scores.rizz.wert === null);
pruefe("Gruppenchat nennt den Grund", Boolean(gruppeChat.personen[0].scores.rizz.unbestimmbar));

/* --- Flaggen und Coaching --- */
gruppe("Flaggen und Coaching");
pruefe("findet rote Flaggen", schief.flaggen.rot.length > 0, `${schief.flaggen.rot.length}`);
pruefe("jede Flagge nennt einen Befund", schief.flaggen.rot.every((f) => f.befund?.length > 10));
pruefe("Coaching für jede Person", schief.coaching.length === 2);
pruefe("Tipps nennen konkrete Handlungen",
  schief.coaching.every((c) => c.tipps.every((t) => Array.isArray(t.tun) && t.tun.length > 0)));
pruefe("Tipps nach Wirkung sortiert", schief.coaching.every((c) => {
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  return c.tipps.every((t, i) => i === 0 || rang[c.tipps[i - 1].schwere] <= rang[t.schwere]);
}));

/* --- Nachkontrolle der KI-Antwort --- */
gruppe("Nachkontrolle der Modellantwort");
const faelle = [
  ["blockt weniger Fragen", { titel: "Weniger Fragen stellen", konkret: "Stell nicht so viele Fragen." }, 0],
  ["blockt gedämpfte Wärme", { titel: "Zeig Gefühle subtiler", konkret: "Drück deine Begeisterung subtiler aus." }, 0],
  ["blockt Erinnerungsverbot", { titel: "Vermeide alte Themen", konkret: "Vermeide es, frühere Aussagen aufzugreifen." }, 0],
  ["lässt Emoji-Rat durch", { titel: "Sei sparsamer mit Emojis", konkret: "Nutze weniger Emojis." }, 1],
  ["lässt Tempo-Rat durch", { titel: "Sag wann du dich meldest", konkret: "Gib kurz Bescheid." }, 1],
];
for (const [name, tipp, erwartet] of faelle)
  pruefe(name, coachingPruefen({ tipps: [tipp] }, 3).coaching.tipps.length === erwartet);

pruefe("verwirft „Besser: Nichts“",
  coachingPruefen({ tipps: [{ titel: "X", konkret: "y", umschreiben: { statt: "Hallo??", besser: "Nichts." } }] }, 3)
    .coaching.tipps[0].umschreiben === null);
pruefe("verwirft Frage-zu-Aussage-Umbau",
  coachingPruefen({ tipps: [{ titel: "X", konkret: "y", umschreiben: { statt: "Wie war dein Tag?", besser: "Ich hatte einen langen Tag." } }] }, 3)
    .coaching.tipps[0].umschreiben === null);
pruefe("behält Frage-zu-Frage-Umbau",
  coachingPruefen({ tipps: [{ titel: "X", konkret: "y", umschreiben: { statt: "Wie war dein Tag?", besser: "Wie lief die Präsentation?" } }] }, 3)
    .coaching.tipps[0].umschreiben !== null);
pruefe("begrenzt auf die gemessenen Befunde",
  coachingPruefen({ tipps: Array.from({ length: 6 }, (_, i) => ({ titel: "T" + i, konkret: "verschiedenes " + i })) }, 2)
    .coaching.tipps.length === 2);
pruefe("entfernt Dubletten derselben Verhaltensklasse",
  coachingPruefen({ tipps: [
    { titel: "Lass Hallo?? weg", konkret: "Nicht nachschieben." },
    { titel: "Warte auf die Antwort", konkret: "Warte, bevor du erneut schreibst." },
  ] }, 3).coaching.tipps.length === 1);

/* --- Belege gegen den Chat ---
   Im Testchat schreibt Anna immer denselben langen Satz, Ben einsilbig. */
gruppe("Belege gegen den Chat");
const steht = belegSucher(lesen({ name: "Ben.txt", text: baueChat({ muster: "schief" }) }).nachrichten);
pruefe("findet wörtliches Zitat trotz Satzzeichen und Großschreibung", steht("hey wie war DEIN tag"));
pruefe("findet Zitat mit Sprecher davor", steht("Anna: „Hey, wie war dein Tag?“"));
pruefe("findet mitten im Wort abgeschnittenes Zitat", steht("Ich hab den ganzen Nachmit"));
pruefe("findet Zitat mit Auslassung", steht("Hey, wie war dein Tag? … am Projekt gesessen"));
pruefe("toleriert ein geglättetes Wort in langem Zitat",
  steht("Hey, wie war denn dein Tag? Ich hab den ganzen Nachmittag am Projekt gesessen"));
pruefe("erkennt erfundenes Zitat", !steht("Du meldest dich nie, das nervt"));
pruefe("erkennt erfundenes Stück hinter einer Auslassung", !steht("Hey, wie war dein Tag? … du meldest dich nie"));
pruefe("lässt reine Emojis als unprüfbar durch", steht("😂😂"));
pruefe("prüft auf Wunsch nur eine Person", steht("Hm", { von: "Ben" }) && !steht("Hey, wie war dein Tag?", { von: "Ben" }));

const diag = diagnosePruefen({
  fazit: "x",
  redflags: [
    { titel: "Echt", warum: "y", beleg: "Ok" },
    { titel: "Erfunden", warum: "y", beleg: "Lass mich einfach in Ruhe" },
  ],
  greenflags: [{ titel: "Ohne Zitat", warum: "stützt sich auf Kennzahlen" }],
  momente: [{ was: "Erfunden", beleg: "Ich bin sowieso nie wichtig" }],
}, steht);
pruefe("Diagnose verwirft Flagge mit erfundenem Zitat",
  diag.diagnose.redflags.length === 1 && diag.diagnose.redflags[0].titel === "Echt");
pruefe("Diagnose behält Einträge ohne Zitat", diag.diagnose.greenflags.length === 1);
pruefe("Diagnose verwirft Moment mit erfundenem Zitat", diag.diagnose.momente.length === 0);
pruefe("Diagnose meldet, was sie verworfen hat", diag.verworfen.length === 2);

const umbau = (statt) => coachingPruefen(
  { tipps: [{ titel: "X", konkret: "y", umschreiben: { statt, besser: "Erzähl mal, wie war's?" } }] },
  3, { steht, name: "Ben" });
pruefe("Umformulierung behält echte Nachricht der Person", umbau("Hm").coaching.tipps[0].umschreiben !== null);
pruefe("Umformulierung verwirft Nachricht des Gegenübers",
  umbau("Hey, wie war dein Tag?").coaching.tipps[0].umschreiben === null);
pruefe("Umformulierung verwirft erfundene Nachricht und sagt es",
  umbau("Keine Zeit, später").verworfen.some((v) => v.includes("so nicht geschrieben")));

/* --- ZIP --- */
gruppe("ZIP");
pruefe("erkennt kein ZIP in reinem Text", !istZip(Buffer.from("[01.02.2024, 10:00:00] A: hi")));

/* --- Anbieterwahl ---
   Ein Modellname ist überall dieselbe Zeichenkette. Bricht diese Zuordnung,
   landen Chatausschnitte beim falschen Anbieter — oder gar im Netz, obwohl
   lokal gemeint war. Deshalb hier mehr Fälle als anderswo. */
gruppe("Anbieterwahl");
pruefe("Name ohne Kürzel bleibt lokal", teileModell("gemma3:12b").anbieter.id === "ollama");
pruefe("Ollama-Name mit Schrägstrich bleibt lokal", (() => {
  const t = teileModell("hf.co/nutzer/modell:q4");
  return t.anbieter.id === "ollama" && t.modell === "hf.co/nutzer/modell:q4";
})());
pruefe("anthropic/ geht an Claude", (() => {
  const t = teileModell("anthropic/claude-opus-5");
  return t.anbieter.id === "anthropic" && t.modell === "claude-opus-5";
})());
pruefe("openai/ geht an ChatGPT", teileModell("openai/gpt-4.1").anbieter.id === "openai");
pruefe("unbekanntes Kürzel geht nicht ins Netz", teileModell("irgendwas/modell").anbieter.cloud !== true);
pruefe("Herkunft weist Cloud als Cloud aus",
  herkunft("anthropic/claude-opus-5").cloud === true && herkunft("gemma3:12b").cloud === false);
pruefe("ohne Schlüssel ist kein Cloud-Anbieter erreichbar",
  anbieterFuer("anthropic").erreichbar() === Boolean(process.env.ANTHROPIC_API_KEY?.trim()) &&
  anbieterFuer("openai").erreichbar() === Boolean(process.env.OPENAI_API_KEY?.trim()));

/* --- Cloud-Anbieter gegen nachgebaute Endpunkte ---
   Kein echter Aufruf, kein Schlüssel, keine Kosten: ein Server auf 127.0.0.1
   spielt die API. Geprüft wird, was zwischen uns und der API passiert —
   Kopfzeilen, Felder, das Zusammensetzen des Zeichenstroms. */
gruppe("Cloud-Anbieter (nachgebaute Endpunkte)");
const umgebungVorher = {
  a: process.env.ANTHROPIC_BASE_URL, ak: process.env.ANTHROPIC_API_KEY,
  o: process.env.OPENAI_BASE_URL, ok: process.env.OPENAI_API_KEY,
};

async function stubServer(behandler) {
  const srv = createServer((req, res) => {
    let roh = "";
    req.on("data", (c) => (roh += c));
    req.on("end", () => behandler(req, res, roh ? JSON.parse(roh) : null));
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  return { srv, port: srv.address().port };
}
const sse = (res, stuecke) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const s of stuecke) res.write(`data: ${JSON.stringify(s)}\n\n`);
  res.end();
};

{
  let gesehen = null;
  const { srv, port } = await stubServer((req, res, koerper) => {
    gesehen = { weg: req.url, kopf: req.headers, koerper };
    sse(res, [
      { type: "message_start", message: { id: "m" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: '"fazit":"knapp' } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: ' und klar"}' } },
      { type: "message_delta", delta: { stop_reason: "end_turn" } },
    ]);
  });
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${port}`;
  process.env.ANTHROPIC_API_KEY = "sk-ant-test";

  const roh = await anbieterChat({ modell: "anthropic/claude-opus-5", system: "S", nutzer: "N", json: true });
  pruefe("Claude: richtiger Weg und Kopfzeilen",
    gesehen.weg === "/v1/messages" && gesehen.kopf["x-api-key"] === "sk-ant-test" && gesehen.kopf["anthropic-version"] === "2023-06-01");
  pruefe("Claude: Modellname ohne Kürzel im Körper", gesehen.koerper.model === "claude-opus-5");
  pruefe("Claude: offene Klammer wird vorgegeben",
    gesehen.koerper.messages.at(-1).role === "assistant" && gesehen.koerper.messages.at(-1).content === "{");
  pruefe("Claude: Zeichenstrom ergibt gültiges JSON", jsonLesen(roh).fazit === "knapp und klar", roh);
  /* Dass der Aufruf oben überhaupt beim Stub landete, beweist schon: Basis-URL
     und Schlüssel werden beim Aufruf gelesen. Beide wurden erst nach dem
     Import gesetzt. Hier bleibt nur noch die Erreichbarkeit nachzuziehen. */
  pruefe("Claude: Schlüssel aus der Umgebung macht den Anbieter erreichbar", anbieterFuer("anthropic").erreichbar() === true);
  srv.close();
}

{
  const gesehen = [];
  const { srv, port } = await stubServer((req, res, koerper) => {
    if (req.url.endsWith("/models")) {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ data: [{ id: "gpt-4.1" }, { id: "text-embedding-3-small" }, { id: "o3" }] }));
    }
    gesehen.push(koerper);
    /* Die neueren Reihen weisen temperature ab — genau das soll der zweite
       Anlauf abfangen, statt dem Nutzer einen 400er zu zeigen. */
    if ("temperature" in koerper) {
      res.writeHead(400, { "content-type": "application/json" });
      return res.end(JSON.stringify({ error: { message: "Unsupported parameter: temperature" } }));
    }
    sse(res, [
      { choices: [{ delta: { content: '{"kern":"eine' } }] },
      { choices: [{ delta: { content: ' Sache"}' } }] },
      { choices: [{ delta: {}, finish_reason: "stop" }] },
    ]);
  });
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${port}/v1`;
  process.env.OPENAI_API_KEY = "sk-test";

  const roh = await anbieterChat({ modell: "openai/gpt-4.1", system: "S", nutzer: "N", json: true, temperatur: 0.5 });
  pruefe("ChatGPT: Zeichenstrom ergibt gültiges JSON", jsonLesen(roh).kern === "eine Sache", roh);
  pruefe("ChatGPT: JSON-Vorgabe wird mitgeschickt", gesehen[0].response_format?.type === "json_object");
  pruefe("ChatGPT: bemängeltes Feld fällt im zweiten Anlauf weg",
    gesehen.length === 2 && "temperature" in gesehen[0] && !("temperature" in gesehen[1]));

  await anbieterChat({ modell: "openai/o3", system: "S", nutzer: "N", json: true, temperatur: 0.5 });
  pruefe("ChatGPT: neue Reihe wird gar nicht erst nach temperature gefragt",
    !("temperature" in gesehen.at(-1)) && gesehen.at(-1).max_completion_tokens > 0);

  const liste = (await anbieterFuer("openai").modelleAbrufen()).liste.map((m) => m.name);
  pruefe("ChatGPT: Einbettungsmodelle fliegen aus der Liste",
    liste.includes("gpt-4.1") && liste.includes("o3") && !liste.some((n) => n.includes("embedding")), liste.join(" "));
  srv.close();
}

for (const [k, v] of [["ANTHROPIC_BASE_URL", umgebungVorher.a], ["ANTHROPIC_API_KEY", umgebungVorher.ak],
  ["OPENAI_BASE_URL", umgebungVorher.o], ["OPENAI_API_KEY", umgebungVorher.ok]]) {
  if (v === undefined) delete process.env[k]; else process.env[k] = v;
}

/* --- Zugänge aus den Einstellungen ---
   Gegen eine Datei im Temp-Ordner, nie gegen ~/.chatautopsie. Der Venice-Stub
   liefert /models in der Form, die Venice dokumentiert (model_spec). */
gruppe("Zugänge aus den Einstellungen");
const tmp = await mkdtemp(join(tmpdir(), "ca-test-"));
const konfigDatei = join(tmp, "anbieter.json");
await konfigLaden(konfigDatei);

pruefe("Ollama steht immer zuerst", eintraege()[0].id === "ollama");
pruefe("Loopback-Adressen gelten als lokal",
  istLokal("http://127.0.0.1:1234/v1") && istLokal("http://localhost:11434") && istLokal("http://[::1]:8080")
  && !istLokal("https://api.venice.ai/api/v1"));

{
  let gesehen = {};
  const { srv, port } = await stubServer((req, res, koerper) => {
    if (req.url.startsWith("/api/v1/models")) {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ data: [
        { id: "llama-3.3-70b", type: "text", model_spec: { name: "Llama 3.3 70B", privacy: "private", availableContextTokens: 65536 } },
        { id: "claude-opus-45", type: "text", model_spec: { name: "Claude Opus 4.5", privacy: "anonymized" } },
        { id: "bge-m3", type: "embedding", model_spec: { name: "BGE M3" } },
      ] }));
    }
    gesehen = { weg: req.url, kopf: req.headers, koerper };
    sse(res, [
      { choices: [{ delta: { content: '<think>Erst {nachdenken}.</think>{"fazit":' } }] },
      { choices: [{ delta: { content: '"ok"}' } }] },
      { choices: [{ delta: {}, finish_reason: "stop" }] },
    ]);
  });

  const z = await zugangAnlegen({ vorlage: "venice", name: "Venice", basis: `http://127.0.0.1:${port}/api/v1/`, schluessel: "Bearer vn-test-schluessel-abcd" });
  pruefe("Kürzel kommt aus der Vorlage", z.id === "venice");
  pruefe("„Bearer“ vor dem Schlüssel fällt weg", z.schluessel === "vn-test-schluessel-abcd");
  pruefe("Schrägstrich am Ende der Adresse fällt weg", z.basis.endsWith("/api/v1"));
  pruefe("Datei ist nur für den Besitzer lesbar", ((await stat(konfigDatei)).mode & 0o777) === 0o600);

  const sicht = await einstellungsSicht({ frisch: true });
  const v = sicht.zugaenge.find((x) => x.id === "venice");
  pruefe("Einstellungsseite bekommt keinen Schlüssel",
    !JSON.stringify(sicht).includes("vn-test-schluessel") && v.schluesselDa && v.schluesselEnde === "abcd");
  pruefe("Venice: Name und Datenschutzstufe aus model_spec",
    v.verfuegbar.some((m) => m.anzeige === "Llama 3.3 70B" && m.zusatz.includes("privat")));
  pruefe("Venice: Einbettungsmodelle fliegen raus", !v.verfuegbar.some((m) => m.name === "bge-m3"));

  const t = teileModell("venice/llama-3.3-70b");
  pruefe("venice/ geht an den Venice-Zugang", t.anbieter.id === "venice" && t.modell === "llama-3.3-70b");

  const roh = await anbieterChat({ modell: "venice/llama-3.3-70b", system: "S", nutzer: "N", json: true });
  pruefe("Venice: eigener Systemprompt wird abgeschaltet",
    gesehen.koerper?.venice_parameters?.include_venice_system_prompt === false);
  pruefe("Venice: richtiger Weg und Schlüssel als Bearer",
    gesehen.weg === "/api/v1/chat/completions" && gesehen.kopf.authorization === "Bearer vn-test-schluessel-abcd");
  pruefe("Denkblock vor dem JSON stört nicht", jsonLesen(roh).fazit === "ok", roh);

  const venice = async () => (await anbieterZustand()).find((a) => a.id === "venice");
  pruefe("ohne Haken erscheinen alle Modelle", (await venice()).modelle.length === 2);
  await zugangAendern("venice", { auswahl: ["llama-3.3-70b"] });
  const nurEins = (await venice()).modelle;
  pruefe("mit Haken erscheinen nur die angehakten",
    nurEins.length === 1 && nurEins[0].name === "venice/llama-3.3-70b" && nurEins[0].anzeige.includes("privat"));

  await zugangAendern("venice", { schluessel: "" });
  pruefe("leeres Schlüsselfeld behält den Schlüssel",
    eintraege().find((e) => e.id === "venice").schluessel === "vn-test-schluessel-abcd");

  await zugangAendern("venice", { aktiv: false });
  pruefe("ausgeschalteter Zugang verschwindet aus der Auswahl", !(await venice()));
  pruefe("ausgeschalteter Zugang rechnet nicht",
    await anbieterChat({ modell: "venice/llama-3.3-70b", system: "S", nutzer: "N" }).then(() => false, (e) => /ausgeschaltet/.test(e.message)));

  await konfigLaden(konfigDatei);
  pruefe("Zugänge überstehen einen Neustart",
    eintraege().some((e) => e.id === "venice" && e.aktiv === false && e.auswahl.length === 1));

  await zugangEntfernen("venice");
  pruefe("entfernter Zugang schickt nichts mehr ins Netz", teileModell("venice/llama-3.3-70b").anbieter.id === "ollama");
  srv.close();
}

pruefe("Dienst im Netz ohne Schlüssel wird abgewiesen",
  await zugangAnlegen({ vorlage: "openrouter" }).then(() => false, (e) => e.code === "UNGUELTIG"));
pruefe("Adresse ohne http(s) wird abgewiesen",
  await zugangAnlegen({ vorlage: "eigen", name: "X", basis: "ftp://x", schluessel: "k" }).then(() => false, (e) => e.code === "UNGUELTIG"));
pruefe("lokaler Dienst braucht keinen Schlüssel",
  await zugangAnlegen({ vorlage: "lmstudio" }).then((e) => e.id === "lmstudio" && !e.schluessel && e.lokal, () => false));
pruefe("Ollama lässt sich nicht entfernen",
  await zugangEntfernen("ollama").then(() => false, (e) => e.code === "UNGUELTIG"));
await rm(tmp, { recursive: true, force: true });

gruppe("Nur lokale Aufrufe");
pruefe("127.0.0.1, localhost und ::1 sind erlaubt",
  lokalerHost("127.0.0.1:4788") && lokalerHost("localhost:4788") && lokalerHost("[::1]:4788"));
pruefe("fremder Host wird abgewiesen (DNS-Rebinding)",
  !lokalerHost("boese.example:4788") && !lokalerHost("127.0.0.1.boese.example") && !lokalerHost(undefined));

/* --- MCP --- */
gruppe("MCP-Protokoll");
const anfrage = (method, params, id = 1) => behandeln({ jsonrpc: "2.0", id, method, params });

const init = await anfrage("initialize", { protocolVersion: "2025-06-18", capabilities: {} });
pruefe("initialize nennt Server und Werkzeugfähigkeit",
  init.result.serverInfo.name === "chatautopsie" && Boolean(init.result.capabilities.tools));
pruefe("antwortet in der Protokollfassung des Clients",
  (await anfrage("initialize", { protocolVersion: "2024-11-05" })).result.protocolVersion === "2024-11-05");
pruefe("fällt bei unbekannter Fassung auf die eigene zurück",
  (await anfrage("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion === "2025-06-18");

const werkzeuge = (await anfrage("tools/list")).result.tools;
pruefe("bietet Werkzeuge an", werkzeuge.length >= 6, `${werkzeuge.length}`);
pruefe("jedes Werkzeug ist beschrieben und hat ein Schema",
  werkzeuge.every((w) => w.description?.length > 30 && w.inputSchema?.type === "object"));
pruefe("search und fetch für ChatGPT vorhanden",
  ["search", "fetch"].every((n) => werkzeuge.some((w) => w.name === n)));
pruefe("kein Werkzeug löscht etwas",
  !werkzeuge.some((w) => w.annotations?.destructiveHint || /loesch|delete/i.test(w.name)));
pruefe("Werkzeuge mit Wortlaut warnen davor",
  ["chat_ausschnitte", "nachrichten_lesen"].every((n) =>
    /ACHTUNG/.test(werkzeuge.find((w) => w.name === n).description)));

pruefe("Benachrichtigung bleibt unbeantwortet",
  (await behandeln({ jsonrpc: "2.0", method: "notifications/initialized" })) === null);
pruefe("ping antwortet leer", JSON.stringify((await anfrage("ping")).result) === "{}");
pruefe("unbekannte Methode ergibt -32601", (await anfrage("foo/bar")).error.code === -32601);
pruefe("Aufruf ohne Werkzeugnamen ergibt -32602", (await anfrage("tools/call", {})).error.code === -32602);
pruefe("unbekanntes Werkzeug ergibt -32602",
  (await anfrage("tools/call", { name: "gibtsnicht" })).error.code === -32602);

const verfehlt = await anfrage("tools/call", { name: "bericht_lesen", arguments: { id: "kennichnicht" } });
pruefe("Werkzeugfehler kommt als Inhalt, nicht als Protokollfehler",
  verfehlt.result?.isError === true && /chats_auflisten/.test(verfehlt.result.content[0].text));

const aufgelistet = await anfrage("tools/call", { name: "chats_auflisten" });
pruefe("chats_auflisten liefert lesbares JSON",
  Number.isInteger(JSON.parse(aufgelistet.result.content[0].text).anzahl));

/* Die Trennung von Zahlen und Wortlaut ist der Kern der Freigabe, die
   Claude dem Nutzer zeigt. Rutscht Text in den Kurzbericht, ist sie wertlos. */
const kurz = JSON.stringify(berichtKurz(schief));
pruefe("Kurzbericht enthält keinen Nachrichtenwortlaut",
  !kurz.includes("Hey, wie war dein Tag? Ich hab den ganzen Nachmittag"));
pruefe("Kurzbericht enthält die Kennzahlen", (() => {
  const k = berichtKurz(schief);
  return k.personen.length === 2 && k.personen[0].scores.aufwand.teile.length > 0 && k.flaggen.rot.length > 0;
})());
/* Zeitreihen sind im Modellkontext tausende Token für Zahlen, die niemand
   liest. Wer sie wirklich braucht, ruft umfang:"voll" auf. */
pruefe("Kurzbericht lässt die Zeitreihen weg", (() => {
  const k = berichtKurz(schief);
  return !("heatmap" in k.gespraech) && !("wochen" in k.gespraech) && !("stimmung" in k.gespraech)
    && !("stunden" in k.personen[0]) && !("antwortToepfe" in k.personen[0]);
})());

pruefe("MCP über HTTP ist ohne Token aus", (() => {
  const vorher = process.env.CA_MCP_TOKEN;
  delete process.env.CA_MCP_TOKEN;
  const aus = mcpAktiv();
  process.env.CA_MCP_TOKEN = "nur-fuer-den-test";
  const an = mcpAktiv();
  if (vorher === undefined) delete process.env.CA_MCP_TOKEN; else process.env.CA_MCP_TOKEN = vorher;
  return aus === false && an === true;
})());

console.log(`\n${bestanden} bestanden, ${gescheitert} gescheitert\n`);
process.exit(gescheitert ? 1 : 0);
