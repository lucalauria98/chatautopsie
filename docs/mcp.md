# MCP — Chatautopsie an Claude oder ChatGPT anschließen

Chatautopsie bringt einen eigenen MCP-Server mit. Damit kann Claude oder
ChatGPT die gerechneten Berichte selbst abfragen, statt dass du sie
hineinkopierst.

Es gibt zwei Transportwege. Nimm den ersten, wenn es geht.

| | Transport | Für wen | Netz |
|---|---|---|---|
| **1** | stdio | Claude Desktop, Claude Code, MCP Inspector | nichts offen |
| **2** | HTTP | ChatGPT und alles, was nur eine URL kennt | Tunnel nach draußen |

---

## Weg 1: stdio — Claude Desktop und Claude Code

Der Client startet den Server selbst als Unterprozess. Nichts hört auf einem
Port, nichts ist von außen erreichbar.

**Claude Code:**

```bash
claude mcp add chatautopsie -- node /Users/DU/Daten/Github/Chatautopsie/mcp/server.js
```

**Claude Desktop** — in `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "chatautopsie": {
      "command": "node",
      "args": ["/Users/DU/Daten/Github/Chatautopsie/mcp/server.js"]
    }
  }
}
```

Danach Claude Desktop neu starten. Der Server muss nicht laufen; der Client
startet ihn. Die Oberfläche (`npm start`) ist dafür nicht nötig — beide lesen
denselben Ordner `~/.chatautopsie`.

Selbst prüfen, ohne Client:

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node mcp/server.js
```

---

## Weg 2: HTTP — ChatGPT

ChatGPT kann keinen Prozess auf deinem Rechner starten. Es braucht eine
erreichbare HTTPS-Adresse. Das heißt: ein Tunnel von außen auf diesen Rechner,
der vollständige Chatverläufe hält. Entsprechend ist dieser Weg **standardmäßig
aus** und geht nur mit Token auf.

**1. Server mit Token starten**

```bash
CA_MCP_TOKEN=$(openssl rand -hex 32) npm start
```

Das Token steht dann in deiner Shell-Umgebung; zum Nachsehen `echo $CA_MCP_TOKEN`.
Dauerhaft gehört es in `~/.chatautopsie/.env` (siehe [anbieter.md](anbieter.md)),
nicht ins Projektverzeichnis.

**2. Tunnel aufmachen**

```bash
cloudflared tunnel --url http://127.0.0.1:4788
```

Du bekommst eine Adresse wie `https://zufall-worte.trycloudflare.com`.
Dein MCP-Endpunkt ist dann `https://…/mcp`.

**3. In ChatGPT als eigenen Connector eintragen**

Unter Einstellungen → Connectors lässt sich ein eigener MCP-Server hinzufügen
(je nach Plan und Oberfläche heißt der Schalter „Developer mode" oder
„Erweitert"; in manchen Tarifen fehlt er). Trage dort die Tunnel-Adresse ein.

Kann der Client eigene Kopfzeilen schicken, nimm das:

```
Authorization: Bearer <dein Token>
```

Kann er das nicht, hänge das Token an den Pfad:

```
https://zufall-worte.trycloudflare.com/mcp/<dein Token>
```

Das ist bequem und schlechter: ein Token im Pfad landet in Protokolldateien
unterwegs. Nur nehmen, wenn es anders nicht geht — und danach wechseln.

**4. Tunnel wieder zumachen.** Solange er offen ist, hängt ein Weg von außen an
deinem Rechner. `Strg+C` im Tunnel-Fenster reicht.

Für ChatGPTs Rechercheflow liegen die beiden Werkzeuge `search` und `fetch`
bereit, die dort erwartet werden: `search` findet Berichte, `fetch` holt einen
davon als Markdown.

---

## Was das Modell damit tun kann

| Werkzeug | Liefert | Wortlaut aus dem Chat? |
|---|---|---|
| `chats_auflisten` | alle Berichte mit Id, Titel, Teilnehmern, Zeitraum | nein |
| `bericht_lesen` | Kennzahlen, Scores samt Bausteinen, Flaggen, Coaching | nein |
| `bericht_markdown` | den ganzen Bericht als Markdown | nur belegte Zitate |
| `chat_ausschnitte` | die Ausschnitte, die auch das lokale Modell sieht (~8 KB) | **ja** |
| `nachrichten_lesen` | Nachrichten blättern, suchen, nach Person filtern | **ja** |
| `chat_analysieren` | liest einen Export von der Platte und legt den Bericht ab | nein |

Die Trennung ist der Zweck: `bericht_lesen` gibt Zahlen heraus, ohne dass
jemand mitliest, was geschrieben wurde. Wer den Wortlaut will, muss ein anderes
Werkzeug aufrufen — und das steht dann in der Freigabe, die der Client dir vor
dem Aufruf zeigt.

**Kein Werkzeug löscht etwas.** Ein Modell, das sich verrennt, kann die
Bibliothek nicht ausräumen. Löschen bleibt der Oberfläche.

Zusätzlich liegt jeder Bericht als Ressource bereit
(`chatautopsie://bericht/<id>`), in Claude Desktop also auch per @-Erwähnung
greifbar.

---

## Fehlersuche

**Claude zeigt den Server nicht an** — Pfad in der Konfiguration muss absolut
sein. Prüf ihn mit `node /DEIN/PFAD/mcp/server.js` von Hand: es muss eine Zeile
auf stderr kommen und der Prozess offen bleiben.

**„not connected" nach einem Update** — Client neu starten, der hält den
Unterprozess.

**HTTP antwortet 404 mit „Die MCP-HTTP-Schnittstelle ist aus"** — `CA_MCP_TOKEN`
war beim Serverstart nicht gesetzt. Neu starten.

**HTTP antwortet 401** — Token stimmt nicht. Vergleiche mit `echo $CA_MCP_TOKEN`
in derselben Shell, aus der der Server gestartet wurde.

**ChatGPT findet keine Werkzeuge** — prüf den Endpunkt von Hand:

```bash
curl -s -X POST http://127.0.0.1:4788/mcp \
  -H "Authorization: Bearer $CA_MCP_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | head -c 300
```
