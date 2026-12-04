# Chatautopsie

Chatverläufe analysieren und daraus lernen, besser zu kommunizieren .
Lokal mit Ollama oder APi mit dem Modell deiner Wahl.


Beispiel mit einem fiktiven dummy Chat : 

<img width="1098" height="696" alt="grafik" src="https://github.com/user-attachments/assets/d875211a-9437-4dae-82a1-4f9b27e87f21" />
<img width="817" height="934" alt="grafik" src="https://github.com/user-attachments/assets/ab018536-cd58-4db9-98da-a5b11468b2bb" />
<img width="807" height="1126" alt="grafik" src="https://github.com/user-attachments/assets/050327e8-b8f8-4641-903c-96e4fdea474d" />
<img width="804" height="378" alt="grafik" src="https://github.com/user-attachments/assets/77008fd9-27f9-4f1f-b98a-f67dd4953a1e" />
<img width="745" height="833" alt="grafik" src="https://github.com/user-attachments/assets/cbce1780-567c-4c11-a8c6-5cdb907c8e23" />
<img width="811" height="1149" alt="grafik" src="https://github.com/user-attachments/assets/51e6a2f3-8623-4e8d-9637-98686d63a2fa" />



Siehe [docs/anbieter.md](docs/anbieter.md).










```bash
npm start
```

Öffnet <http://127.0.0.1:4788>. Oder per Doppelklick auf `start.command`.

---

## Was das Programm macht

Du lädst einen Chatexport. Es rechnet daraus:

**Kennzahlen** — Redeanteil, Antwortzeiten und deren Schwankung, Wortanzahl,
Fragenquote, Einwort-Antworten, Doppeltexte, Gesprächsstarts, Nachtaktivität,
Ich-zu-Du-Verhältnis, Entwicklung über die Zeit.

**Diagramme** — Verlauf pro Woche, Tageszeit, Wochentag, Aktivitätskarte über
Stunde und Wochentag, Verteilung der Antwortzeiten, Stimmungsverlauf.

**Scores mit Herleitung** — Aufwand, Interesse, Rizz, Cringe, Konfliktmuster.
Jeder Score zeigt seine Bausteine einzeln. Eine Zahl ohne Herleitung ist ein
Urteil, eine Zahl mit Herleitung ist eine Beobachtung.

**Flaggen** — rote und grüne, jede mit der Zahl, aus der sie stammt.

**Coaching** — konkrete Tipps zum eigenen Schreibverhalten: Befund, Wirkung beim
Gegenüber, was stattdessen zu tun ist. Regelbasiert, also reproduzierbar.

**KI-Analyse (optional)** — ein Modell liest Ausschnitte des Chats und ergänzt
Dynamik, Schlüsselmomente und Umformulierungen echter Nachrichten:
„Statt *X* → besser *Y*". Voreingestellt ist ein lokales Modell über Ollama;
Claude und ChatGPT sind zuschaltbar.

**Anschluss nach außen (optional)** — eine HTTP-API für alles, was die
Oberfläche kann ([docs/api.md](docs/api.md)), und ein MCP-Server, über den
Claude oder ChatGPT die Berichte selbst abfragen können
([docs/mcp.md](docs/mcp.md)).

---

## Voraussetzungen

| | |
|---|---|
| Node.js 20+ | `brew install node` |
| Ollama *(optional)* | `brew install ollama` → `ollama serve` |
| Ein Modell *(optional)* | `ollama pull gemma3:12b` |
| Oder ein API-Schlüssel *(optional)* | `export ANTHROPIC_API_KEY=…` bzw. `OPENAI_API_KEY=…` |

Ohne Modell funktioniert alles außer der KI-Analyse.

**Modellempfehlung für Apple Silicon:** `gemma3:12b` liefert auf Deutsch die
besten Ergebnisse und braucht rund 8 GB. `llama3.1:8b` ist schneller und gröber.
Ein Durchlauf dauert auf einem M4 etwa ein bis zwei Minuten.

---

## Unterstützte Exporte

| Plattform | Format | So kommst du dran |
|---|---|---|
| WhatsApp | `.txt`, `.zip` | Chat → Name antippen → *Chat exportieren* → *Ohne Medien* |
| Telegram | `.json` | Desktop-App → Chat → ⋮ → *Chatverlauf exportieren* → JSON |
| Instagram | `.json` | Einstellungen → *Deine Informationen herunterladen* → JSON |
| Signal | `.txt` | Textexport aus `sigtop` oder `signal-export` |

WhatsApp-Exporte werden in jedem Datumsformat gelesen — deutsch, amerikanisch,
ISO, 12- und 24-Stunden, iOS wie Android. Welches Format vorliegt, wird aus dem
Bestand erschlossen, nicht geraten.

---

## Wo die Daten liegen

Alles unter `~/.chatautopsie`:

```
~/.chatautopsie/
├── berichte/          fertige Analysen (JSON)
├── rohtexte/          die geparsten Nachrichten
├── einstellungen.json Modellwahl, Thema
└── .env               API-Schlüssel, falls du welche nutzt (wird nur gelesen)
```

Der Server nimmt nur Verbindungen von `127.0.0.1` an. In der Voreinstellung
spricht er selbst nur mit Ollama auf demselben Rechner: kein ausgehender
Netzverkehr, keine Telemetrie, keine Fehlerberichte. Die einzige Ausnahme sind
die Schriftarten von Google Fonts — wer auch die vermeiden will, entfernt die
beiden `<link>`-Tags in `web/index.html`; die Oberfläche fällt dann auf die
Systemschrift zurück.

Zwei Dinge kann man ausdrücklich zuschalten, und beide sind aus, solange man das
nicht tut:

- **Ein Cloud-Modell für die KI-Analyse.** Nur verfügbar, wenn ein API-Schlüssel
  in der Umgebung steht; wird nie von allein gewählt; fragt vor dem Start einmal
  nach. Dann gehen rund 8 KB Chatausschnitte an den Anbieter, und Bericht wie
  Markdown-Export schreiben hin, an wen.
- **MCP über HTTP.** Nur offen, wenn `CA_MCP_TOKEN` gesetzt ist, und dann nur
  mit diesem Token. Der stdio-Weg zu Claude braucht keinen offenen Port.

Löschen: den Ordner löschen. Oder in der App pro Chat auf *Löschen*.

---

## Was das Programm nicht kann

Ein Chatexport enthält **nur** Zeitstempel, Absender und Text. Nicht enthalten
sind: Gelesen-Status, Onlinezeiten, gelöschte Inhalte, Reaktionen, Antwortbezüge,
Anrufdauern. Was nicht drinsteht, wird hier auch nicht behauptet.

Die KI-Analyse bekommt diese Leitplanken als harte Regeln mit — keine Diagnosen,
keine psychologischen Etiketten, kein Rat zum Beenden von Beziehungen, jede
Aussage mit Beleg. Zusätzlich läuft eine Nachkontrolle über die Modellantwort
(`server/ai/pruefen.js`). Sie sortiert Vorschläge aus, die gesundes Verhalten zum
Problem erklären — etwa „stell weniger Fragen". Und sie sucht jedes Zitat im
Chat: Eine Flagge, deren Beleg so nie geschrieben wurde, fliegt raus, ebenso
eine Umformulierung, deren „Statt" nicht von der gecoachten Person stammt. Was
aussortiert wurde, zeigt die Oberfläche an, statt es zu verschweigen.

Ein lokales Modell irrt sich trotzdem. Die Belege stehen dabei, damit man
nachprüfen kann.

**Scores beschreiben Muster im Text, nicht Menschen.** Sie sind gewichtete Summen
benannter Bausteine, keine Messwerte, und die Gewichte sind eine Setzung. Wer
ihnen widersprechen will, findet in `core/scores.js` genau die Zeile dafür.

---

## Aufbau

```
core/            Analyse-Engine — rein, ohne Ein- und Ausgabe
  adapters/      je Plattform ein Adapter + Registry
  lexicon.js     Wortlisten und Muster
  metrics.js     Nachrichten → Kennzahlen
  scores.js      Kennzahlen → Scores mit Bausteinen
  flags.js       Kennzahlen → rote und grüne Flaggen
  coach.js       Kennzahlen → Coaching-Regeln
  sampler.js     wählt die Ausschnitte für das Modell
  analyze.js     der eine Eingang

server/          HTTP, Speicher, Modellanbindung
  ai/prompts.js  die Prompts samt Leitplanken
  ai/pruefen.js  Nachkontrolle der Modellantwort
  ai/anbieter/   Ollama, Claude, ChatGPT — gleiche Form, eine Registry
  analyse.js     Datei → Bericht, für Oberfläche und MCP derselbe Weg
  report.js      Markdown-Export

mcp/             MCP-Server, ohne SDK
  protokoll.js   JSON-RPC, kennt keinen Transportweg
  werkzeuge.js   was ein Modell abfragen darf
  server.js      über stdio (Claude Desktop, Claude Code)
  http.js        über HTTP, nur mit Token (ChatGPT)

web/             Oberfläche, ohne Build-Schritt
```

`core/` kennt weder Netz noch Dateisystem: dieselben Module laufen im Server und
im Browser. Zahlen werden dadurch überall gleich formatiert.

Kein Build, kein Bundler, keine Abhängigkeiten. `npm install` ist nicht nötig —
auch der MCP-Server bringt kein SDK mit.

---

## An Claude oder ChatGPT anschließen

Zwei verschiedene Dinge, die man einzeln haben kann:

**Ein Cloud-Modell für die KI-Analyse.** Schlüssel setzen, Server neu starten,
in der Modellauswahl erscheint der Anbieter:

```bash
export ANTHROPIC_API_KEY=sk-ant-…      # oder OPENAI_API_KEY=sk-…
npm start
```

→ Einzelheiten, Stellschrauben und was genau gesendet wird: [docs/anbieter.md](docs/anbieter.md)

**Claude oder ChatGPT fragen die Berichte selbst ab (MCP).** Für Claude ohne
offenen Port:

```bash
claude mcp add chatautopsie -- node "$PWD/mcp/server.js"
```

Für ChatGPT braucht es eine erreichbare Adresse, also einen Tunnel und ein
Token — standardmäßig ist dieser Weg aus:

```bash
CA_MCP_TOKEN=$(openssl rand -hex 32) npm start
```

Die Werkzeuge trennen Zahlen und Wortlaut: `bericht_lesen` gibt Kennzahlen,
Scores und Coaching heraus, ohne eine einzige Nachricht mitzuschicken. Wer den
Wortlaut will, ruft `chat_ausschnitte` oder `nachrichten_lesen` auf — und das
steht dann in der Freigabe, die der Client vorher zeigt. Löschen kann kein
Werkzeug.

→ Einrichtung für Claude Desktop, Claude Code und ChatGPT, Werkzeugliste,
Fehlersuche: [docs/mcp.md](docs/mcp.md)

**Oder direkt über HTTP**, ohne Modell dazwischen: `curl` reicht.

```bash
curl -s localhost:4788/api/bibliothek
```

→ Alle Routen: [docs/api.md](docs/api.md)

---

## Neue Plattform anschließen

Eine Datei in `core/adapters/`, zwei Funktionen:

```js
export default {
  id: "meineplattform",
  label: "Meine Plattform",
  akzeptiert: [".json"],

  erkennt(roh) { return roh.json?.foo ? 1 : 0; },   // 0..1
  lies(roh) {
    return {
      titel: "…",
      nachrichten: [{ d: new Date(…), von: "…", txt: "…", typ: "text" }],
    };
  },
};
```

In `core/adapters/index.js` eintragen — fertig. Kennzahlen, Scores, Flaggen und
Coaching sind plattformunabhängig und greifen sofort.

`typ` ist `"text"`, `"medien"`, `"sprache"` oder `"geloescht"`.

---

## Fahrplan

**1.0** — WhatsApp, Telegram, Instagram, Signal · Kennzahlen, Diagramme, Scores,
Flaggen, regelbasiertes Coaching, KI-Analyse über Ollama, Markdown-Export.

**1.1** — Anbieter-Registry: Claude und ChatGPT neben Ollama, zuschaltbar über
einen Schlüssel. MCP-Server über stdio und über HTTP. HTTP-API dokumentiert,
Wortlaut auf eigenen Routen.

**Richtung 2.3** — mehrere Chats nebeneinander vergleichen, Entwicklung über die
Zeit verfolgen, direkter Anschluss an Beeper/Matrix statt Dateiexport, laufende
Auswertung statt Momentaufnahme.

Zwei Registries tragen das: die Adapter-Registry für Quellen, die
Anbieter-Registry für Modelle. Was heute eine Datei liest, kann morgen eine
Verbindung abfragen; was heute lokal rechnet, kann morgen woanders rechnen. Die
Analyse dazwischen bleibt dieselbe.

---

## Fehlersuche

**„Port 4788 ist belegt"** — läuft schon eine Instanz. Sonst: `PORT=4789 npm start`

**„Ollama nicht erreichbar"** — `ollama serve` starten. Prüfen mit
`curl localhost:11434/api/tags`

**Claude oder ChatGPT fehlt in der Modellauswahl** — Schlüssel war beim
Serverstart nicht in der Umgebung. Die Startmeldung im Terminal sagt, was
gefunden wurde; danach Seite neu laden. Einzelheiten: [docs/anbieter.md](docs/anbieter.md)

**Claude findet den MCP-Server nicht** — der Pfad in der Clientkonfiguration
muss absolut sein, und der Client muss neu gestartet werden. Von Hand prüfen:
`echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node mcp/server.js`

**„Das Modell hat kein sauberes JSON geliefert"** — kleinere Modelle brechen bei
Formatvorgaben ein. `gemma3:12b` oder größer nehmen.

**„Das Modell hat … lang kein Zeichen geliefert"** — der Modellprozess von Ollama
kann sich festfahren: Er nimmt Anfragen an, antwortet aber nicht mehr. Erkennbar
daran, dass auch ein direkter Aufruf hängt, während ein winziger Prompt noch
sofort durchgeht:

```bash
# kurzer Prompt — muss in Sekunden antworten
curl -s localhost:11434/api/chat \
  -d '{"model":"gemma3:12b","stream":false,"messages":[{"role":"user","content":"Sag Hallo"}]}'
```

Abhilfe — den Modellprozess neu laden:

```bash
ollama stop gemma3:12b
```

Hilft das nicht, liegt es meist am Arbeitsspeicher. Ein Zwölf-Milliarden-Modell
braucht rund 8 GB am Stück; sobald macOS auslagert, bricht das Tempo um den
Faktor 20 und mehr ein. Speicherhungrige Programme schließen (Cloud-Synchronisierer
sind typische Übeltäter) oder auf `llama3.1:8b` wechseln.

Ob es am Rechner oder am Modell liegt, zeigt dieser Vergleich:

```bash
# sollte auf einem M4 über 500 Token/s Promptauswertung melden
curl -s localhost:11434/api/chat \
  -d '{"model":"gemma3:12b","stream":false,"messages":[{"role":"user","content":"Sag Hallo"}]}' \
  | python3 -c "import json,sys; d=json.load(sys.stdin); \
      print(round(d['prompt_eval_count']/(d['prompt_eval_duration']/1e9)), 'Token/s')"
```

Die Analyse bricht in so einem Fall nach zweieinhalb Minuten Stille mit einer
Meldung ab, statt endlos zu drehen. Die Grenzen lassen sich verschieben:
`CA_STILLE_SEK=300 CA_GESAMT_SEK=1800 npm start`

**„Kein Adapter erkennt dieses Format"** — bei WhatsApp *Ohne Medien* exportieren.
Aus einem ZIP wird die größte enthaltene `.txt` gelesen.
