# KI-Anbieter — lokal, Claude oder ChatGPT

Die Kennzahlen, Scores, Flaggen und das regelbasierte Coaching rechnet
Chatautopsie immer selbst. Davon geht nichts weg, egal was hier eingestellt ist.

Nur der eine optionale Schritt — die KI-Analyse — braucht ein Sprachmodell.
Dafür gibt es drei Wege:

| Anbieter | Modellname in der Auswahl | Was den Rechner verlässt |
|---|---|---|
| Ollama *(Vorgabe)* | `gemma3:12b` | nichts |
| Claude | `anthropic/claude-opus-5` | ~8 KB Chatausschnitte |
| ChatGPT | `openai/gpt-4.1` | ~8 KB Chatausschnitte |

Ohne API-Schlüssel tauchen die beiden Cloud-Anbieter nirgends auf. Es gibt
keinen Weg, sie versehentlich zu benutzen: sie werden nie von allein gewählt,
und vor dem Start fragt die Oberfläche einmal ausdrücklich nach.

---

## Schlüssel setzen

Für eine Sitzung:

```bash
export ANTHROPIC_API_KEY=sk-ant-…
export OPENAI_API_KEY=sk-…
npm start
```

Dauerhaft — in `~/.chatautopsie/.env`, also außerhalb des Projektverzeichnisses:

```bash
ANTHROPIC_API_KEY=sk-ant-…
OPENAI_API_KEY=sk-…
```

```bash
chmod 600 ~/.chatautopsie/.env
```

Diese Datei wird nur gelesen, nie geschrieben. Werte aus der Shell haben
Vorrang. Im Projektverzeichnis hat ein Schlüssel nichts zu suchen — `.env` ist
dort zwar in `.gitignore`, aber ein Versehen reicht.

Nach dem Setzen den Server neu starten: Schlüssel werden beim Start gelesen.
Ob es geklappt hat, zeigt die Startmeldung:

```
  ● Claude       bereit · 9 Modelle
  ○ ChatGPT      kein OPENAI_API_KEY gesetzt
```

---

## Was dabei gesendet wird

Genau das Material, das auch ein lokales Modell bekommt — zusammengestellt von
`core/sampler.js`, rund 8 KB:

- zwölf Ausschnitte, gleichmäßig über den Zeitraum verteilt
- bis zu vier Stellen mit Reibung, drei mit Wärme
- was vor den beiden längsten Pausen geschrieben wurde
- die Kennzahlen (Zahlen, keine Texte)
- beim Coaching: bis zu acht echte Nachrichten der gecoachten Person

Nicht gesendet wird der ganze Chatverlauf. Was gesendet wurde, steht hinterher
im Bericht und im Markdown-Export: „Für die KI-Analyse gingen Chatausschnitte an
Claude (Anthropic API)."

Was die Anbieter mit Eingaben machen, steht in deren Bedingungen, nicht hier.
Wer das nicht will, bleibt bei Ollama — der Vorgabe.

---

## Stellschrauben

| Variable | Vorgabe | Wirkung |
|---|---|---|
| `CA_MAX_TOKEN` | `4096` | Platz für die Antwort. Bei „abgeschnitten" erhöhen. |
| `CA_CLOUD_STILLE_SEK` | `60` | Abbruch, wenn so lange kein Zeichen kommt. |
| `CA_CLOUD_GESAMT_SEK` | `300` | Abbruch nach dieser Gesamtdauer. |
| `ANTHROPIC_BASE_URL` | API von Anthropic | anderer Endpunkt, etwa ein Proxy |
| `OPENAI_BASE_URL` | API von OpenAI | alles, was dieses Format spricht |

`OPENAI_BASE_URL` macht den OpenAI-Anbieter für jeden Dienst nutzbar, der die
Chat-Completions-Form spricht — Groq, OpenRouter, LM Studio, vLLM. Die
Modellliste kommt dann von dort.

---

## Modelle

Die Liste wird beim Start vom Anbieter geholt und zehn Minuten gemerkt; es ist
also immer die, die dein Schlüssel wirklich sehen darf. Fällt der Abruf aus,
bleibt bei Claude eine kleine feste Auswahl (`claude-opus-5`, `claude-sonnet-5`,
`claude-haiku-4-5-20251001`).

Zum Gegenlesen eines Berichts reicht ein mittleres Modell. Für die
Umformulierungen im Coaching lohnt das stärkste — das ist die Stelle, an der
sich Modellgüte am deutlichsten zeigt.
