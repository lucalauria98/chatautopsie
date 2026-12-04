/* Zwei Uhren für Cloud-Anbieter — dieselbe Idee wie bei Ollama, nur knapper:
   eine Antwort darf lange brauchen, aber nicht stumm sein. Bleibt der Strom
   stehen (hängende Verbindung, Proxy dazwischen), soll der Nutzer eine Meldung
   sehen statt einen Kreisel. */

const ZAHL = (name, fallback) => Number(process.env[name] || fallback);

export function wache({ signal, stilleSek = ZAHL("CA_CLOUD_STILLE_SEK", 60), gesamtSek = ZAHL("CA_CLOUD_GESAMT_SEK", 300) }) {
  const uhr = new AbortController();
  let grund = null;
  const abbrechen = (g) => { grund ??= g; uhr.abort(); };

  signal?.addEventListener("abort", () => abbrechen("abbruch"), { once: true });
  if (signal?.aborted) abbrechen("abbruch");

  let stilleUhr;
  const stilleNeu = () => {
    clearTimeout(stilleUhr);
    stilleUhr = setTimeout(() => abbrechen("stille"), stilleSek * 1000);
  };
  const gesamtUhr = setTimeout(() => abbrechen("gesamt"), gesamtSek * 1000);
  stilleNeu();

  return {
    signal: uhr.signal,
    stilleNeu,
    schliessen() { clearTimeout(stilleUhr); clearTimeout(gesamtUhr); },
    grund: () => grund,
    stilleSek, gesamtSek,
  };
}

/** Macht aus einem abgewürgten fetch eine Meldung, die erklärt, was los war. */
export function wacheFehler(w, e, label) {
  const grund = w.grund();
  if (grund === "abbruch") return Object.assign(new Error("Abgebrochen."), { name: "AbortError" });
  if (grund === "stille")
    return new Error(`${label} hat ${w.stilleSek} Sekunden lang kein Zeichen geliefert. Prüf die Netzverbindung; mit CA_CLOUD_STILLE_SEK lässt sich länger warten.`);
  if (grund === "gesamt")
    return new Error(`Der Durchgang bei ${label} hat länger als ${Math.round(w.gesamtSek / 60)} Minuten gebraucht und wurde beendet. Mit CA_CLOUD_GESAMT_SEK lässt sich die Grenze verschieben.`);
  return e;
}

/** Liest einen Server-Sent-Events-Strom und gibt die data:-Zeilen heraus. */
export async function* sseDaten(antwort) {
  const leser = antwort.body.getReader();
  const decoder = new TextDecoder();
  let puffer = "";

  while (true) {
    const { done, value } = await leser.read();
    if (done) break;
    puffer += decoder.decode(value, { stream: true });
    const zeilen = puffer.split("\n");
    puffer = zeilen.pop() ?? "";
    for (const z of zeilen) {
      const t = z.trim();
      if (!t || t.startsWith(":") || t.startsWith("event:") || t.startsWith("id:") || t.startsWith("retry:")) continue;
      if (t.startsWith("data:")) yield t.slice(5).trim();
    }
  }
}

/** Fehlerkörper der beiden APIs sehen gleich genug aus, um sie gleich zu lesen. */
export async function fehlerMeldung(antwort, label) {
  const roh = await antwort.text().catch(() => "");
  let text = roh.slice(0, 300);
  try {
    const j = JSON.parse(roh);
    text = j.error?.message || j.message || text;
  } catch {}

  if (antwort.status === 401 || antwort.status === 403)
    return new Error(`${label} hat den API-Schlüssel abgelehnt (${antwort.status}). Prüf den Schlüssel unter Einstellungen → ${label}. ${text}`);
  if (antwort.status === 429)
    return new Error(`${label} bremst die Anfragen (Ratenlimit). Versuch es in einer Minute erneut. ${text}`);
  if (antwort.status === 402 || /credit|quota|billing/i.test(text))
    return new Error(`${label} meldet ein Guthaben- oder Abrechnungsproblem. ${text}`);
  if (antwort.status >= 500)
    return new Error(`${label} ist gerade überlastet (${antwort.status}). ${text}`);
  return new Error(`${label} meldet ${antwort.status}. ${text}`);
}
