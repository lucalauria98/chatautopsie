# HTTP-API

Alles, was die Oberfläche kann, geht über diese Schnittstelle — und damit auch
über `curl`, ein Skript oder ein anderes Programm.

- Basis: `http://127.0.0.1:4788/api`
- Der Server nimmt nur Verbindungen von `127.0.0.1` an.
- Anfragen mit fremdem `Origin` werden abgewiesen (403). Ausnahme: `/mcp`,
  siehe [mcp.md](mcp.md).
- Kein Schlüssel, kein Token: wer auf dem Rechner ist, darf. Die Grenze ist die
  Maschine, nicht ein Passwort.
- Antworten sind JSON mit deutschen Feldnamen. Fehler: `{"fehler": "…"}`,
  manche zusätzlich mit `code`.

---

## Zustand

### `GET /api/status`

```jsonc
{
  "ollama": true,
  "modelle": [{ "name": "gemma3:12b", "anzeige": "gemma3:12b · 12B", "cloud": false, "anbieter": "ollama" }],
  "anbieter": [
    { "id": "ollama", "label": "Ollama (dieser Rechner)", "cloud": false, "da": true, "modelle": [] },
    { "id": "anthropic", "label": "Claude (Anthropic API)", "cloud": true, "da": false,
      "schluesselVar": "ANTHROPIC_API_KEY", "schluesselDa": false, "modelle": [] }
  ],
  "mcp": { "httpAktiv": false, "stdio": "node mcp/server.js" },
  "adapter": [{ "id": "whatsapp", "label": "WhatsApp", "akzeptiert": [".txt", ".zip"] }],
  "einstellungen": { "modell": "gemma3:12b", "theme": "auto" },
  "speicherBytes": 1234567,
  "ordner": "/Users/du/.chatautopsie"
}
```

API-Schlüssel gibt diese Route nie heraus — nur, ob einer da ist.

---

## Berichte

### `POST /api/analyse`

Rohbytes der Exportdatei im Körper.

| | |
|---|---|
| Kopfzeile | `X-Dateiname: WhatsApp%20Chat%20mit%20Ben.zip` (URL-kodiert) |
| Abfrage | `?neu=1` erzwingt einen neuen Bericht, auch wenn die Datei bekannt ist |
| Grenze | 200 MB |

```bash
curl -s -X POST http://127.0.0.1:4788/api/analyse \
  -H 'Content-Type: application/octet-stream' \
  -H "X-Dateiname: $(python3 -c 'import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))' chat.txt)" \
  --data-binary @chat.txt
```

→ `{"id": "b84f…", "bekannt": false}`

`bekannt: true` heißt: diese Datei lag schon vor, du bekommst den vorhandenen
Bericht. Erkannt wird das über einen SHA-256 des Textes.

Fehler: `422` mit `code: "FORMAT_UNBEKANNT"` (kein Adapter zuständig) oder
`code: "LEER"` (Format erkannt, keine lesbaren Nachrichten).

### `GET /api/bibliothek`

Alle Berichte, neueste zuerst — ohne Kennzahlen, als Liste für eine Übersicht.

### `GET /api/bericht/:id`

Der vollständige Bericht: `meta`, `personen` (Kennzahlen und Scores mit ihren
Bausteinen), `gespraech` (Zeitreihen, Heatmap), `flaggen`, `coaching` und,
falls gerechnet, `ki`. **Ohne** Nachrichtentexte.

### `DELETE /api/bericht/:id`

Löscht Bericht und gespeicherten Verlauf. `{"ok": true}`

### `POST /api/bericht/:id/ich`

```json
{ "name": "Anna" }
```

Legt fest, wer „ich" in diesem Chat ist — davon hängt ab, für wen das Coaching
gilt. `400`, wenn der Name im Chat nicht vorkommt.

### `GET /api/bericht/:id/markdown`

Der Bericht als Markdown-Datei, mit `Content-Disposition: attachment`.

---

## Wortlaut

Bewusst eigene Routen: Zahlen und Text sollen getrennt abrufbar sein, damit man
das eine nutzen kann, ohne das andere herauszugeben.

### `GET /api/bericht/:id/nachrichten`

| Parameter | Vorgabe | |
|---|---|---|
| `von` | `0` | Startindex |
| `anzahl` | `100` | höchstens 500 |
| `person` | – | nur Nachrichten dieser Person |
| `suche` | – | nur Nachrichten, die den Text enthalten |

```jsonc
{ "treffer": 1406, "von": 0, "gezeigt": 100,
  "nachrichten": [{ "d": "2024-01-08T08:00:00.000Z", "von": "Anna", "txt": "…", "typ": "text" }] }
```

### `GET /api/bericht/:id/ausschnitte`

Die vom Sampler gewählten Ausschnitte — dasselbe Material, das ein Modell
bekommt. Mit `?person=Anna` zusätzlich Kandidaten zum Umformulieren.

```jsonc
{ "verteilt": ["Anna: …\nBen: …"], "konflikte": [], "warm": [],
  "vorDerStille": [], "umschreibbar": [] }
```

---

## KI-Analyse

### `GET /api/ki/:id?modell=…&coach=…`

Server-Sent-Events, nicht JSON. Jede Zeile `data: {…}`:

| `art` | Bedeutung |
|---|---|
| `schritt` | neuer Durchgang: `nummer`, `von`, `titel`, `text` |
| `zeichen` | Rohtext des Modells, Stück für Stück |
| `teil` | ein fertiger Abschnitt: `schluessel` (`diagnose`/`coaching`), `inhalt` |
| `verworfen` | Liste der von der Nachkontrolle aussortierten Vorschläge |
| `fehler` | `schritt`, `text` — der Lauf geht weiter, wenn er kann |
| `fertig` | `ergebnis` mit allem; wird gleichzeitig im Bericht gespeichert |

`modell` ist der Name aus `/api/status`, inklusive Anbieterkürzel:
`gemma3:12b` (lokal), `anthropic/claude-opus-5`, `openai/gpt-4.1`.
Ein Cloud-Modell hier anzugeben, sendet Chatausschnitte an den Anbieter —
siehe [anbieter.md](anbieter.md).

Verbindung schließen bricht den Lauf ab.

```bash
curl -N "http://127.0.0.1:4788/api/ki/b84f…?modell=gemma3:12b&coach=Anna"
```

---

## Einstellungen

### `POST /api/einstellungen`

```json
{ "modell": "anthropic/claude-opus-5", "theme": "dark" }
```

Wird mit dem Vorhandenen zusammengeführt und liegt in
`~/.chatautopsie/einstellungen.json`.
