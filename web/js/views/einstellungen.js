import { esc } from "../util.js";

/* Einstellungen: welche Modelle die KI-Analyse benutzen darf.

   Ein Zugang ist eine Adresse plus Schlüssel. Fast jeder Dienst (Venice,
   ChatGPT, OpenRouter, LM Studio) spricht dieselbe Schnittstelle, deshalb
   gibt es dafür ein Formular mit Vorlagen statt je eine eigene Seite.

   Schlüssel kommen vom Server nie zurück. Das Feld bleibt leer und sagt nur,
   ob einer gespeichert ist; wer etwas hineinschreibt, ersetzt ihn. */

export function einstellungenAnsicht(d, { anbieter = [], modell = null, offen = new Set(), fehler = null, ordner = "", zurueck = null }) {
  const kopf = `
    ${zurueck ? `<button class="linkKnopf" type="button" data-aktion="zurueck">← Zurück zu „${esc(zurueck)}“</button>` : ""}
    <h1 class="seitenUeberschrift">Einstellungen</h1>
    <p class="einleitung">Welche Modelle die KI-Analyse benutzen darf. Kennzahlen, Scores, Flaggen und das
       Regel-Coaching rechnet das Programm immer selbst, ganz ohne Modell.</p>`;

  if (!d) return `
  <div class="einstellungen">
    ${kopf}
    ${fehler
      ? `<div class="hinweisBox fehler abstand"><span>⚠</span><div>${esc(fehler)}</div></div>`
      : `<div class="laden abstand"><div class="kreisel"></div><span>Fragt die Zugänge ab …</span></div>`}
  </div>`;

  return `
  <div class="einstellungen">
    ${kopf}

    ${standardKarte(anbieter, modell)}

    <h2 class="abschnitt">Zugänge</h2>
    ${d.zugaenge.map((z) => zugangKarte(z, offen.has(z.id))).join("")}

    ${neuKarte(d.vorlagen)}

    <h2 class="abschnitt">Erweitert</h2>
    <section class="karte abstand">
      <h2>Antwortlänge</h2>
      <form class="formular" data-form="optionen">
        <label>Höchstens so viele Token schreibt ein Modell pro Durchgang
          <input name="antwortToken" type="number" min="512" max="128000" step="512" value="${esc(d.antwortToken)}" style="max-width:160px">
        </label>
        <p class="hinweis" style="margin:0">Gilt für alle Zugänge außer Ollama. Meldet die Analyse „abgeschnitten“, hier erhöhen.
           Modelle, die vor dem Antworten nachdenken, brauchen eher 8000 bis 16000.</p>
        <div class="knopfReihe"><button class="knopf" type="submit">Übernehmen</button></div>
      </form>
    </section>

    <p class="hinweis abstand">Zugänge und Schlüssel liegen in <code>${esc(ordner ? ordner + "/anbieter.json" : "~/.chatautopsie/anbieter.json")}</code>,
       nur für dein Benutzerkonto lesbar. Die Oberfläche bekommt einen gespeicherten Schlüssel nie zurück.</p>
  </div>`;
}

/* ---------- Vorauswahl ---------- */
/** Einzeln exportiert: Nach einem Haken bei den Modellen wird nur diese Karte neu gezeichnet. */
export function standardKarte(anbieter, modell) {
  const gruppen = anbieter.filter((a) => a.modelle?.length);
  const option = (m) => `<option value="${esc(m.name)}"${m.name === modell ? " selected" : ""}>${esc(m.anzeige || m.name)}</option>`;
  return `
  <section class="karte abstand" id="stdKarte">
    <h2>Modell für die KI-Analyse</h2>
    <p class="hinweis">Die Vorauswahl. In der KI-Analyse lässt es sich vor jedem Lauf wechseln.
       Dort erscheinen nur die Modelle, die du unten bei einem Zugang angehakt hast.</p>
    ${gruppen.length ? `
    <div class="formular" style="margin-top:0">
      <select class="feld" id="stdModell" aria-label="Vorausgewähltes Modell">
        ${gruppen.map((a) => `<optgroup label="${esc(a.label)}">${a.modelle.map(option).join("")}</optgroup>`).join("")}
      </select>
    </div>` : `<p class="leerText">Noch kein Modell verfügbar. Schalte Ollama ein oder füge unten einen Zugang hinzu.</p>`}
  </section>`;
}

/* ---------- Ein Zugang ---------- */
function zugangKarte(z, offen) {
  const istOllama = z.art === "ollama";
  const art = istOllama ? "Ollama" : z.art === "anthropic" ? "Claude-Schnittstelle" : "OpenAI-kompatibel";
  const ort = z.cloud
    ? `<span class="etikett raus" title="Bei einer Analyse gehen Chatausschnitte an diese Adresse">verlässt den Rechner</span>`
    : `<span class="etikett lokal">auf diesem Rechner</span>`;

  const zustand = z.fehler
    ? `<span class="punkt aus"></span><span>${esc(z.fehler)}</span>`
    : `<span class="punkt an"></span><span>verbunden · ${z.verfuegbar.length} Modell${z.verfuegbar.length === 1 ? "" : "e"} verfügbar</span>`;

  const platzhalter = z.schluesselQuelle === "einstellungen"
    ? `gespeichert${z.schluesselEnde ? ` · endet auf …${z.schluesselEnde}` : ""} · zum Ersetzen neuen einfügen`
    : z.schluesselQuelle === "umgebung"
      ? `aus der Umgebungsvariable ${z.schluesselVar} · zum Ersetzen hier einfügen`
      : z.cloud ? "API-Schlüssel einfügen" : "nicht nötig, läuft lokal";

  return `
  <section class="karte abstand zugang${z.aktiv ? "" : " aus"}" data-id="${esc(z.id)}">
    <div class="zugangKopf">
      <div style="min-width:0">
        <h2>${esc(istOllama ? "Ollama" : z.name)}</h2>
        <div class="zugangMeta">${ort}<span>${esc(art)}</span>${z.aktiv ? "" : `<span class="etikett">ausgeschaltet</span>`}</div>
      </div>
      <label class="schalter" title="Ausgeschaltete Zugänge erscheinen in keiner Modellauswahl">
        <input type="checkbox" data-aktion="aktiv"${z.aktiv ? " checked" : ""}> eingeschaltet
      </label>
    </div>

    <div class="zustandZeile">${zustand}</div>

    <form class="formular" data-form="zugang" autocomplete="off">
      <div class="${istOllama ? "" : "zweiSpalten"}">
        ${istOllama ? "" : `<label>Name <input name="name" value="${esc(z.name)}" maxlength="40" required></label>`}
        <label>Adresse <input name="basis" value="${esc(z.basis)}" spellcheck="false" inputmode="url" required></label>
      </div>
      ${istOllama ? "" : `
      <label>API-Schlüssel
        <input name="schluessel" type="password" placeholder="${esc(platzhalter)}" spellcheck="false" autocomplete="new-password">
      </label>`}
      <div class="knopfReihe">
        <button class="knopf voll" type="submit">Speichern</button>
        <button class="knopf" type="button" data-aktion="testen">Verbindung prüfen</button>
        ${z.schluesselQuelle === "einstellungen" ? `<button class="knopf" type="button" data-aktion="schluesselWeg">Schlüssel löschen</button>` : ""}
        ${z.entfernbar ? `<button class="knopf gefahr" type="button" data-aktion="entfernen" style="margin-left:auto">Zugang entfernen</button>` : ""}
      </div>
    </form>

    ${modellWahl(z, offen)}
  </section>`;
}

function modellWahl(z, offen) {
  const angehakt = new Set(z.auswahl);
  const fehlend = z.auswahl
    .filter((n) => !z.verfuegbar.some((m) => m.name === n))
    .map((n) => ({ name: n, anzeige: n, zusatz: ["gerade nicht abrufbar"] }));
  const alle = [...z.verfuegbar, ...fehlend];
  if (!alle.length) return "";

  /* Angehakte zuerst: Bei OpenRouter sind es Hunderte, und man will sehen, was gilt. */
  const sortiert = [...alle].sort((a, b) => Number(angehakt.has(b.name)) - Number(angehakt.has(a.name)));

  return `
  <details class="modellWahl" data-id="${esc(z.id)}"${offen ? " open" : ""}>
    <summary>Modelle in der Auswahl · <span data-zaehler>${zaehlerText(angehakt.size, alle.length)}</span></summary>
    <div class="modellWerkzeug">
      ${alle.length > 12 ? `<input type="search" data-filter placeholder="Modelle filtern, z. B. llama oder privat" aria-label="Modelle filtern">` : ""}
      <button class="linkKnopf" type="button" data-aktion="auswahlLeeren"${angehakt.size ? "" : " hidden"}>Haken entfernen</button>
    </div>
    <div class="modellListe">
      ${sortiert.map((m) => {
        const unter = [m.name !== m.anzeige ? m.name : null, ...(m.zusatz || [])].filter(Boolean).join(" · ");
        return `
        <label class="modellZeile" data-suche="${esc(`${m.anzeige} ${m.name} ${(m.zusatz || []).join(" ")}`.toLowerCase())}">
          <input type="checkbox" data-aktion="modell" value="${esc(m.name)}"${angehakt.has(m.name) ? " checked" : ""}>
          <span><b>${esc(m.anzeige)}</b>${unter ? `<small>${esc(unter)}</small>` : ""}</span>
        </label>`;
      }).join("")}
    </div>
    <p class="hinweis" style="margin:8px 0 0">Nichts angehakt heißt: Alle Modelle dieses Zugangs erscheinen in der Auswahl.</p>
  </details>`;
}

export function zaehlerText(angehakt, gesamt) {
  return angehakt ? `${angehakt} von ${gesamt} angehakt` : `alle ${gesamt}`;
}

/* ---------- Neuer Zugang ---------- */
function neuKarte(vorlagen) {
  const erste = vorlagen[0];
  return `
  <section class="karte abstand" id="neuZugang">
    <h2>Zugang hinzufügen</h2>
    <p class="hinweis">Venice, ChatGPT, OpenRouter und die meisten anderen Dienste sprechen dieselbe Schnittstelle.
       Wähl eine Vorlage oder trag eine eigene Adresse ein.</p>
    <form class="formular" data-form="neu" autocomplete="off">
      <label>Vorlage
        <select name="vorlage">
          ${vorlagen.map((v) => `<option value="${esc(v.vorlage)}">${esc(v.vorlage === "eigen" ? "Eigene Adresse (OpenAI-kompatibel)" : v.name)}</option>`).join("")}
        </select>
      </label>
      <p class="hinweis" data-vorlagenhinweis style="margin:0">${esc(erste?.hinweis || "")}</p>
      <div class="zweiSpalten">
        <label>Name <input name="name" value="${esc(erste?.name || "")}" maxlength="40" required></label>
        <label>Adresse <input name="basis" value="${esc(erste?.basis || "")}" spellcheck="false" inputmode="url" required></label>
      </div>
      <label>API-Schlüssel
        <input name="schluessel" type="password" placeholder="Schlüssel einfügen" spellcheck="false" autocomplete="new-password">
      </label>
      <div class="knopfReihe"><button class="knopf voll" type="submit">Hinzufügen und Modelle laden</button></div>
    </form>
  </section>`;
}
