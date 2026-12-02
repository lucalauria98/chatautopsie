# Chatautopsie

Chatverläufe analysieren und daraus lernen, besser zu kommunizieren — vollständig
auf dem eigenen Rechner. Kein Upload, keine Cloud, kein Konto.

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

**KI-Analyse (optional)** — ein lokales Modell über Ollama liest Ausschnitte des
Chats und ergänzt Dynamik, Schlüsselmomente und Umformulierungen echter
Nachrichten: „Statt *X* → besser *Y*".

---

## Voraussetzungen

| | |
|---|---|
| Node.js 20+ | `brew install node` |
| Ollama *(optional)* | `brew install ollama` → `ollama serve` |
| Ein Modell *(optional)* | `ollama pull gemma3:12b` |

Ohne Ollama funktioniert alles außer der KI-Analyse.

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
└── einstellungen.json Modellwahl, Thema
```

Der Server nimmt nur Verbindungen von `127.0.0.1` an und spricht selbst nur mit
Ollama auf demselben Rechner. Es gibt keinen ausgehenden Netzverkehr, keine
Telemetrie und keine Fehlerberichte. Die einzige Ausnahme sind die Schriftarten
von Google Fonts — wer auch die vermeiden will, entfernt die beiden `<link>`-Tags
in `web/index.html`; die Oberfläche fällt dann auf die Systemschrift zurück.

Löschen: den Ordner löschen. Oder in der App pro Chat auf *Löschen*.

---

## Was das Programm nicht kann

Ein Chatexport enthält **nur** Zeitstempel, Absender und Text. Nicht enthalten
sind: Gelesen-Status, Onlinezeiten, gelöschte Inhalte, Reaktionen, Antwortbezüge,
Anrufdauern. Was nicht drinsteht, wird hier auch nicht behauptet.

Die KI-Analyse bekommt diese Leitplanken als harte Regeln mit — keine Diagnosen,
keine psychologischen Etiketten, kein Rat zum Beenden von Beziehungen, jede
Aussage mit Beleg. Zusätzlich läuft eine Nachkontrolle über die Modellantwort
(`server/ai/pruefen.js`), die Vorschläge aussortiert, die gesundes Verhalten zum
Problem erklären — etwa „stell weniger Fragen". Was aussortiert wurde, zeigt die
Oberfläche an, statt es zu verschweigen.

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

server/          HTTP, Speicher, Ollama
  ai/prompts.js  die Prompts samt Leitplanken
  ai/pruefen.js  Nachkontrolle der Modellantwort
  report.js      Markdown-Export

web/             Oberfläche, ohne Build-Schritt
```

`core/` kennt weder Netz noch Dateisystem: dieselben Module laufen im Server und
im Browser. Zahlen werden dadurch überall gleich formatiert.

Kein Build, kein Bundler, keine Abhängigkeiten. `npm install` ist nicht nötig.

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

**Richtung 2.3** — mehrere Chats nebeneinander vergleichen, Entwicklung über die
Zeit verfolgen, direkter Anschluss an Beeper/Matrix statt Dateiexport, laufende
Auswertung statt Momentaufnahme.

Die Adapter-Registry ist dafür schon da: was heute eine Datei liest, kann morgen
eine Verbindung abfragen. Die Analyse dahinter bleibt dieselbe.

---

## Fehlersuche

**„Port 4788 ist belegt"** — läuft schon eine Instanz. Sonst: `PORT=4789 npm start`

**„Ollama nicht erreichbar"** — `ollama serve` starten. Prüfen mit
`curl localhost:11434/api/tags`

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
