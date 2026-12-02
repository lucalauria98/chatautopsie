import { $, esc, setzen, bytes } from "./util.js";
import * as api from "./api.js";
import { datum, zahl } from "/core/format.js";
import { importAnsicht } from "./views/import.js";
import { ueberblickAnsicht, ueberblickZeichnen } from "./views/overview.js";
import { personenAnsicht } from "./views/people.js";
import { flaggenAnsicht } from "./views/flags.js";
import { coachingAnsicht } from "./views/coach.js";
import { kiAnsicht, ergebnisAnsicht } from "./views/ai.js";

/* Ein Zustandsobjekt, eine zeichnen()-Funktion. Bei so wenigen Ansichten
   ist das übersichtlicher als jede Zustandsbibliothek. */
const Z = {
  bericht: null,
  bibliothek: [],
  tab: "ueberblick",
  ich: null,
  ollamaDa: false,
  modelle: [],
  modell: null,
  ordner: "",
  speicherBytes: 0,
  fehler: null,
  laeuft: null,
  kiLauf: null,
};

const TABS = [
  { id: "ueberblick", label: "Überblick" },
  { id: "personen", label: "Personen" },
  { id: "flaggen", label: "Flaggen" },
  { id: "coaching", label: "Coaching" },
  { id: "ki", label: "KI-Analyse" },
];

/* ---------------- Start ---------------- */
themaAnwenden(localStorage.getItem("thema") || "auto");
await zustandLaden();
await bibliothekLaden();
zeichnen();

async function zustandLaden() {
  try {
    const s = await api.status();
    Object.assign(Z, {
      ollamaDa: s.ollama,
      modelle: s.modelle,
      ordner: s.ordner,
      speicherBytes: s.speicherBytes,
      modell: s.einstellungen?.modell && s.modelle.some((m) => m.name === s.einstellungen.modell)
        ? s.einstellungen.modell
        : bestesModell(s.modelle),
      adapter: s.adapter,
    });
  } catch { Z.ollamaDa = false; }
  zustandZeichnen();
}

/* Größeres Modell = bessere Analyse. Ohne Vorgabe nehmen wir das größte
   installierte Chatmodell — auf einem M-Mac ist das meist die richtige Wahl.
   Einbettungsmodelle fliegen vorher raus: die können nicht antworten. */
const EINBETTUNG = /^(bge-|nomic-embed|all-minilm|mxbai-embed|snowflake-arctic-embed|paraphrase-)/i;

/* Eignung schlägt Dateigröße: ein neueres 12-B-Modell liefert auf Deutsch
   bessere Ergebnisse als ein älteres 14-B-Modell, obwohl es kleiner ist.
   Innerhalb einer Stufe entscheidet dann doch die Größe. */
const STUFEN = [
  /gemma3/i, /qwen3/i, /llama3\.[123]/i, /phi4/i, /mistral-nemo|mixtral/i,
  /qwen2|qwen:.*14/i, /llama3/i, /mistral/i,
];

function bestesModell(modelle) {
  const chatfaehig = modelle.filter((m) => !EINBETTUNG.test(m.name));
  const stufe = (m) => {
    const i = STUFEN.findIndex((r) => r.test(m.name));
    return i < 0 ? STUFEN.length : i;
  };
  return chatfaehig
    .sort((a, b) => stufe(a) - stufe(b) || (b.groesse || 0) - (a.groesse || 0))[0]?.name || null;
}

async function bibliothekLaden() {
  try { Z.bibliothek = await api.bibliothek(); } catch { Z.bibliothek = []; }
  bibliothekZeichnen();
}

/* ---------------- Zeichnen ---------------- */
function zeichnen() {
  const kopf = $("#kopf"), bahn = $("#bahn");

  if (!Z.bericht) {
    kopf.hidden = true;
    setzen(bahn, importAnsicht({ adapter: Z.adapter || [], fehler: Z.fehler, laeuft: Z.laeuft }));
    ablageVerdrahten();
    return;
  }

  const b = Z.bericht, m = b.meta;
  kopf.hidden = false;
  $("#kopfTitel").textContent = m.titel;
  $("#kopfMeta").textContent =
    `${m.plattformLabel} · ${m.teilnehmer.join(" und ")} · ${zahl(m.gesamt)} Nachrichten · ${datum(m.von)} bis ${datum(m.bis)}`;

  setzen($("#tabs"), TABS.map((t) =>
    `<button class="tab" role="tab" data-tab="${t.id}" aria-selected="${t.id === Z.tab}">${esc(t.label)}</button>`).join(""));
  $("#tabs").onclick = (e) => {
    const t = e.target.closest("[data-tab]");
    if (!t) return;
    Z.tab = t.dataset.tab;
    zeichnen();
    $("#buehne").scrollTop = 0;
  };

  const ich = Z.ich || m.ich || m.teilnehmer[0];

  if (Z.tab === "ueberblick") {
    setzen(bahn, ueberblickAnsicht(b));
    ueberblickZeichnen(b, bahn);
  } else if (Z.tab === "personen") {
    setzen(bahn, personenAnsicht(b));
  } else if (Z.tab === "flaggen") {
    setzen(bahn, flaggenAnsicht(b));
  } else if (Z.tab === "coaching") {
    setzen(bahn, coachingAnsicht(b, ich));
    bahn.querySelectorAll("[data-ich]").forEach((k) => {
      k.onclick = () => { ichSetzen(k.dataset.ich); };
    });
  } else if (Z.tab === "ki") {
    setzen(bahn, kiAnsicht(b, { ollamaDa: Z.ollamaDa, modelle: Z.modelle, gewaehltesModell: Z.modell, ich }));
    kiVerdrahten();
  }
}

function zustandZeichnen() {
  const z = $("#ollamaZustand");
  z.innerHTML = Z.ollamaDa
    ? `<span class="punkt an"></span>Ollama läuft · ${Z.modelle.length} Modell${Z.modelle.length === 1 ? "" : "e"}`
    : `<span class="punkt aus"></span>Ollama nicht erreichbar`;

  const wahl = $("#modellWahl");
  wahl.innerHTML = Z.modelle.length
    ? Z.modelle.map((m) => `<option value="${esc(m.name)}"${m.name === Z.modell ? " selected" : ""}>${esc(m.name)}</option>`).join("")
    : `<option>kein Modell</option>`;
  wahl.disabled = !Z.modelle.length;
  wahl.onchange = async () => {
    Z.modell = wahl.value;
    await api.einstellungen({ modell: Z.modell }).catch(() => {});
    if (Z.tab === "ki") zeichnen();
  };
}

function bibliothekZeichnen() {
  const n = $("#bibliothek");
  if (!Z.bibliothek.length) {
    n.innerHTML = `<p class="leerBib">Noch nichts gespeichert. Lade deinen ersten Chat.</p>`;
    return;
  }
  n.innerHTML = Z.bibliothek.map((e) => `
    <button class="eintrag" data-id="${esc(e.id)}" aria-current="${Z.bericht?.meta.id === e.id}">
      <b>${esc(e.titel || "Ohne Titel")}</b>
      <small>${esc(e.plattformLabel || e.plattform)} · ${zahl(e.gesamt)} Nachrichten${e.hatKi ? " · KI ✓" : ""}</small>
    </button>`).join("");
  n.querySelectorAll("[data-id]").forEach((k) => {
    k.onclick = () => berichtOeffnen(k.dataset.id);
  });
}

/* ---------------- Aktionen ---------------- */
async function berichtOeffnen(id) {
  try {
    Z.bericht = await api.bericht(id);
    Z.ich = Z.bericht.meta.ich || null;
    Z.tab = "ueberblick";
    Z.fehler = null;
  } catch (e) {
    Z.fehler = e.message;
    Z.bericht = null;
  }
  bibliothekZeichnen();
  zeichnen();
  $("#buehne").scrollTop = 0;
}

async function dateiVerarbeiten(datei) {
  if (!datei) return;
  Z.fehler = null;
  Z.laeuft = `Liest ${datei.name} (${bytes(datei.size)}) …`;
  Z.bericht = null;
  zeichnen();

  try {
    const { id, bekannt } = await api.hochladen(datei);
    await bibliothekLaden();
    Z.laeuft = null;
    await berichtOeffnen(id);
    if (bekannt) hinweisEinblenden("Diesen Chat gab es schon — der gespeicherte Bericht ist geöffnet.");
  } catch (e) {
    Z.laeuft = null;
    Z.fehler = e.code === "FORMAT_UNBEKANNT"
      ? "Dieses Format kenne ich nicht. Erwartet wird eine WhatsApp-.txt oder -.zip, oder ein JSON-Export aus Telegram oder Instagram."
      : e.message;
    zeichnen();
  }
}

async function ichSetzen(name) {
  Z.ich = name;
  zeichnen();
  if (Z.bericht) {
    await api.ichSetzen(Z.bericht.meta.id, name).catch(() => {});
    Z.bericht.meta.ich = name;
  }
}

function hinweisEinblenden(text) {
  const b = document.createElement("div");
  b.className = "hinweisBox info";
  b.style.cssText = "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:50;box-shadow:var(--schatten);border:1px solid var(--line2)";
  b.innerHTML = `<span>ℹ</span><div>${esc(text)}</div>`;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 5000);
}

/* ---------------- Import-Verdrahtung ---------------- */
function ablageVerdrahten() {
  const ablage = $("#ablage");
  if (!ablage) return;
  const wahl = $("#dateiWahl");

  ablage.onclick = () => wahl.click();
  ablage.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); wahl.click(); } };
  wahl.onchange = () => { dateiVerarbeiten(wahl.files[0]); wahl.value = ""; };

  ["dragenter", "dragover"].forEach((t) =>
    ablage.addEventListener(t, (e) => { e.preventDefault(); ablage.classList.add("drueber"); }));
  ["dragleave", "drop"].forEach((t) =>
    ablage.addEventListener(t, (e) => { e.preventDefault(); ablage.classList.remove("drueber"); }));
  ablage.addEventListener("drop", (e) => dateiVerarbeiten(e.dataTransfer.files[0]));
}

/* Ziehen aufs ganze Fenster funktioniert auch, wenn schon ein Bericht offen ist. */
["dragover", "drop"].forEach((t) =>
  window.addEventListener(t, (e) => {
    e.preventDefault();
    if (t === "drop" && e.dataTransfer.files[0]) dateiVerarbeiten(e.dataTransfer.files[0]);
  }));

/* ---------------- KI-Verdrahtung ---------------- */
function kiVerdrahten() {
  const start = $("#kiStart");
  if (!start) return;

  $("#kiModell")?.addEventListener("change", async (e) => {
    Z.modell = e.target.value;
    await api.einstellungen({ modell: Z.modell }).catch(() => {});
    zustandZeichnen();
  });
  $("#kiIch")?.addEventListener("change", (e) => { Z.ich = e.target.value; });

  start.onclick = () => {
    if (Z.kiLauf) { Z.kiLauf.abbrechen(); Z.kiLauf = null; kiZuruecksetzen(); return; }
    kiStarten();
  };
}

function kiZuruecksetzen() {
  $("#kiStart").textContent = Z.bericht?.ki ? "Neu analysieren" : "Analyse starten";
  $("#kiFortschritt").hidden = true;
}

function kiStarten() {
  const modell = $("#kiModell").value;
  const coach = $("#kiIch").value;
  Z.modell = modell; Z.ich = coach;

  $("#kiStart").textContent = "Abbrechen";
  $("#kiFortschritt").hidden = false;
  $("#kiRoh").textContent = "";
  $("#kiSchritt").textContent = "Startet …";
  $("#kiBalken").style.width = "4%";
  $("#kiErgebnis").innerHTML = "";

  let roh = "", schritt = 0;
  const VON = 2;

  Z.kiLauf = api.kiStarten({
    id: Z.bericht.meta.id, modell, coach,
    beiEreignis: (e) => {
      if (e.art === "schritt") {
        schritt = e.nummer;
        roh = "";
        $("#kiSchritt").textContent = `Schritt ${e.nummer} von ${e.von} · ${e.titel}`;
        $("#kiBalken").style.width = Math.round(((e.nummer - 1) / VON) * 100 + 6) + "%";
      } else if (e.art === "zeichen") {
        roh += e.text;
        $("#kiRoh").textContent = roh.slice(-1400);
        const anteil = Math.min(0.95, roh.length / 2600);
        $("#kiBalken").style.width = Math.round(((schritt - 1 + anteil) / VON) * 100) + "%";
      } else if (e.art === "teil") {
        /* Zwischenergebnis sofort zeigen, statt bis zum Ende zu warten. */
        Z.bericht.ki = { ...(Z.bericht.ki || {}), modell, coachFuer: coach, [e.schluessel]: e.inhalt };
        $("#kiErgebnis").innerHTML = ergebnisAnsicht(Z.bericht.ki);
      } else if (e.art === "verworfen") {
        Z.bericht.ki = { ...(Z.bericht.ki || {}), verworfen: e.liste };
        $("#kiErgebnis").innerHTML = ergebnisAnsicht(Z.bericht.ki);
      } else if (e.art === "fehler") {
        $("#kiSchritt").textContent = "Fehler: " + e.text;
        $("#kiFortschritt").querySelector(".kreisel")?.remove();
      } else if (e.art === "fertig") {
        Z.bericht.ki = e.ergebnis;
        Z.kiLauf = null;
        $("#kiFortschritt").hidden = true;
        $("#kiStart").textContent = "Neu analysieren";
        $("#kiErgebnis").innerHTML = ergebnisAnsicht(e.ergebnis);
        bibliothekLaden();
      } else if (e.art === "abbruch") {
        Z.kiLauf = null;
        kiZuruecksetzen();
      }
    },
  });
}

/* ---------------- Kopf- und Fußleiste ---------------- */
$("#neuerChat").onclick = () => { Z.bericht = null; Z.fehler = null; bibliothekZeichnen(); zeichnen(); };

$("#exportMd").onclick = () => {
  if (Z.bericht) window.location.href = api.markdownUrl(Z.bericht.meta.id);
};

$("#loeschen").onclick = async () => {
  if (!Z.bericht) return;
  if (!confirm(`„${Z.bericht.meta.titel}" endgültig löschen? Der Bericht und der gespeicherte Chatverlauf werden vom Rechner entfernt.`)) return;
  await api.loeschen(Z.bericht.meta.id);
  Z.bericht = null;
  await bibliothekLaden();
  zeichnen();
};

$("#themeWechsel").onclick = () => {
  const jetzt = document.documentElement.dataset.theme;
  const naechstes = jetzt === "dark" ? "light" : jetzt === "light" ? "auto" : "dark";
  themaAnwenden(naechstes);
  localStorage.setItem("thema", naechstes);
};

$("#ordnerZeigen").onclick = () =>
  hinweisEinblenden(`Alle Daten liegen in ${Z.ordner} · derzeit ${bytes(Z.speicherBytes)}`);

function themaAnwenden(wert) {
  if (wert === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = wert;
}
