import { $, esc, setzen, bytes } from "./util.js";
import * as api from "./api.js";
import { datum, zahl } from "/core/format.js";
import { importAnsicht } from "./views/import.js";
import { ueberblickAnsicht, ueberblickZeichnen } from "./views/overview.js";
import { personenAnsicht } from "./views/people.js";
import { flaggenAnsicht } from "./views/flags.js";
import { coachingAnsicht } from "./views/coach.js";
import { kiAnsicht, ergebnisAnsicht } from "./views/ai.js";
import { einstellungenAnsicht, standardKarte, zaehlerText } from "./views/einstellungen.js";

/* Ein Zustandsobjekt, eine zeichnen()-Funktion. Bei so wenigen Ansichten
   ist das übersichtlicher als jede Zustandsbibliothek. */
const Z = {
  bericht: null,
  bibliothek: [],
  tab: "ueberblick",
  ich: null,
  ollamaDa: false,
  modelle: [],
  anbieter: [],
  modell: null,
  ordner: "",
  speicherBytes: 0,
  fehler: null,
  laeuft: null,
  kiLauf: null,
  /* "bericht" zeigt Import oder den offenen Bericht, "einstellungen" die Zugänge. */
  ansicht: "bericht",
  einst: { daten: null, fehler: null, offen: new Set() },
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
      anbieter: s.anbieter || [],
      mcp: s.mcp || null,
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

const istCloud = (name) => Boolean(Z.modelle.find((m) => m.name === name)?.cloud);
const anbieterVon = (name) => Z.anbieter.find((a) => a.id === Z.modelle.find((m) => m.name === name)?.anbieter) || null;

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

/* Ein Cloud-Modell wird nie von allein gewählt: es kostet Geld und schickt
   Ausschnitte weg. Beides gehört in eine Entscheidung, nicht in eine Vorgabe.
   Nur wenn gar kein lokales Modell da ist, steht es als Vorschlag im Feld —
   gestartet wird es trotzdem erst nach ausdrücklicher Bestätigung. */
function bestesModell(modelle) {
  const chatfaehig = modelle.filter((m) => !m.cloud && !EINBETTUNG.test(m.name));
  const stufe = (m) => {
    const i = STUFEN.findIndex((r) => r.test(m.name));
    return i < 0 ? STUFEN.length : i;
  };
  const lokal = chatfaehig
    .sort((a, b) => stufe(a) - stufe(b) || (b.groesse || 0) - (a.groesse || 0))[0]?.name;
  return lokal || modelle.find((m) => m.cloud)?.name || null;
}

async function bibliothekLaden() {
  try { Z.bibliothek = await api.bibliothek(); } catch { Z.bibliothek = []; }
  bibliothekZeichnen();
}

/* ---------------- Zeichnen ---------------- */
function zeichnen() {
  const kopf = $("#kopf"), bahn = $("#bahn");
  $("#einstellungenKnopf")?.setAttribute("aria-current", String(Z.ansicht === "einstellungen"));

  if (Z.ansicht === "einstellungen") {
    kopf.hidden = true;
    setzen(bahn, einstellungenAnsicht(Z.einst.daten, {
      anbieter: Z.anbieter, modell: Z.modell, offen: Z.einst.offen,
      fehler: Z.einst.fehler, ordner: Z.ordner, zurueck: Z.bericht?.meta.titel || null,
    }));
    einstellungenVerdrahten();
    return;
  }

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
    setzen(bahn, kiAnsicht(b, { ollamaDa: Z.ollamaDa, modelle: Z.modelle, anbieter: Z.anbieter, gewaehltesModell: Z.modell, ich }));
    kiVerdrahten();
  }
}

function zustandZeichnen() {
  /* Eine Zeile je eingeschaltetem Zugang wäre zu viel für die Seitenleiste.
     Also: grüner Punkt, sobald irgendein Modell wählbar ist, dahinter wer. */
  const teile = Z.anbieter.map((a) => {
    const name = esc(a.label.split(" (")[0]);
    if (!a.da) return a.id === "ollama" ? `${name} nicht erreichbar` : `${name} ohne Schlüssel`;
    return a.modelle.length ? `${name} · ${a.modelle.length}` : `${name} ohne Modelle`;
  });
  $("#ollamaZustand").innerHTML = `<span class="punkt ${Z.modelle.length ? "an" : "aus"}"></span>`
    + (teile.length ? teile.join(" · ") : "Kein Zugang eingeschaltet");

  const wahl = $("#modellWahl");
  const gruppen = Z.anbieter.filter((a) => a.modelle?.length);
  const option = (m) =>
    `<option value="${esc(m.name)}"${m.name === Z.modell ? " selected" : ""}>${esc(m.anzeige || m.name)}</option>`;

  wahl.innerHTML = gruppen.length
    ? gruppen.map((a) => `<optgroup label="${esc(a.label)}">${a.modelle.map(option).join("")}</optgroup>`).join("")
    : Z.modelle.length ? Z.modelle.map(option).join("") : `<option>kein Modell</option>`;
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
    <button class="eintrag" data-id="${esc(e.id)}" aria-current="${Z.ansicht === "bericht" && Z.bericht?.meta.id === e.id}">
      <b>${esc(e.titel || "Ohne Titel")}</b>
      <small>${esc(e.plattformLabel || e.plattform)} · ${zahl(e.gesamt)} Nachrichten${e.hatKi ? " · KI ✓" : ""}</small>
    </button>`).join("");
  n.querySelectorAll("[data-id]").forEach((k) => {
    k.onclick = () => berichtOeffnen(k.dataset.id);
  });
}

/* ---------------- Aktionen ---------------- */
async function berichtOeffnen(id) {
  Z.ansicht = "bericht";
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
  Z.ansicht = "bericht";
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

function hinweisEinblenden(text, art = "info") {
  const b = document.createElement("div");
  b.className = `hinweisBox ${art === "fehler" ? "fehler" : "info"}`;
  b.style.cssText = "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:50;box-shadow:var(--schatten);border:1px solid var(--line2)";
  b.setAttribute("role", art === "fehler" ? "alert" : "status");
  b.innerHTML = `<span>${art === "fehler" ? "⚠" : "ℹ"}</span><div>${esc(text)}</div>`;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), art === "fehler" ? 9000 : 5000);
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
  $("#bahn").querySelectorAll('[data-aktion="einstellungenOeffnen"]').forEach((k) => { k.onclick = einstellungenOeffnen; });
  const start = $("#kiStart");
  if (!start) return;

  $("#kiModell")?.addEventListener("change", async (e) => {
    Z.modell = e.target.value;
    await api.einstellungen({ modell: Z.modell }).catch(() => {});
    zustandZeichnen();
    /* Neu zeichnen, damit der Hinweis zum gewählten Anbieter stimmt. */
    if (!Z.kiLauf) zeichnen();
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

/* Einmal je Anbieter und Sitzung fragen. Öfter wäre Gängelei, nie wäre
   unaufrichtig: das Versprechen dieses Programms ist, dass nichts den Rechner
   verlässt — wer es bricht, soll es gewollt haben. */
const cloudBestaetigt = new Set();

function kiStarten() {
  const modell = $("#kiModell").value;
  const coach = $("#kiIch").value;

  if (istCloud(modell)) {
    const a = anbieterVon(modell);
    const wer = a?.label || "einen Cloud-Anbieter";
    if (!cloudBestaetigt.has(a?.id || modell)) {
      const ok = confirm(
        `Ausschnitte aus „${Z.bericht.meta.titel}" werden an ${wer} gesendet.\n\n`
        + `Das sind rund 8 KB echter Chattext: verteilte Ausschnitte, Stellen mit Reibung und mit Wärme, `
        + `dazu Nachrichten von ${coach} zum Umformulieren. Die Kennzahlen bleiben hier, der Wortlaut nicht.\n\n`
        + `Fortfahren?`);
      if (!ok) return;
      cloudBestaetigt.add(a?.id || modell);
    }
  }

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

/* ---------------- Einstellungen ---------------- */
async function einstellungenOeffnen() {
  Z.ansicht = "einstellungen";
  bibliothekZeichnen();
  zeichnen();
  $("#buehne").scrollTop = 0;
  await einstellungenLaden();
}

/* Erst die Zugänge (mit frischer Modellliste, falls verlangt), dann der
   Zustand für Seitenleiste und Modellauswahl. In dieser Reihenfolge trifft der
   zweite Abruf schon die frisch gemerkte Liste. */
async function einstellungenLaden(frisch = false) {
  try {
    Z.einst.daten = await api.anbieter(frisch);
    Z.einst.fehler = null;
  } catch (e) {
    Z.einst.fehler = e.message;
  }
  await zustandLaden();
  if (Z.ansicht === "einstellungen") zeichnen();
}

function einstellungenVerdrahten() {
  const wurzel = $(".einstellungen");
  if (!wurzel) return;
  wurzel.querySelector('[data-aktion="zurueck"]')?.addEventListener("click", () => { Z.ansicht = "bericht"; bibliothekZeichnen(); zeichnen(); });
  if (!Z.einst.daten) return;

  const zugangVon = (el) => el.closest("[data-id]")?.dataset.id;
  const datenVon = (id) => Z.einst.daten.zugaenge.find((z) => z.id === id);

  /* Ein Knopf, der arbeitet, sagt es und lässt sich nicht doppelt drücken. */
  const beschaeftigt = async (knopf, text, arbeit) => {
    const vorher = knopf?.textContent;
    if (knopf) { knopf.disabled = true; knopf.textContent = text; }
    try { return await arbeit(); }
    catch (e) { hinweisEinblenden(e.message, "fehler"); }
    finally { if (knopf?.isConnected) { knopf.disabled = false; knopf.textContent = vorher; } }
  };

  /* Haken setzen soll nicht die ganze Seite neu aufbauen: Filtertext und
     Scrollstand der Liste blieben sonst auf der Strecke. */
  const auswahlSichern = async (karte) => {
    const id = karte.dataset.id;
    const kaestchen = [...karte.querySelectorAll('[data-aktion="modell"]')];
    const auswahl = kaestchen.filter((c) => c.checked).map((c) => c.value);
    try {
      await api.zugangAendern(id, { auswahl });
      datenVon(id).auswahl = auswahl;
      karte.querySelector("[data-zaehler]").textContent = zaehlerText(auswahl.length, kaestchen.length);
      karte.querySelector('[data-aktion="auswahlLeeren"]').hidden = !auswahl.length;
      await zustandLaden();
      const std = $("#stdKarte");
      if (std) std.outerHTML = standardKarte(Z.anbieter, Z.modell);
    } catch (e) {
      hinweisEinblenden(e.message, "fehler");
    }
  };

  wurzel.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.target;
    const felder = Object.fromEntries(new FormData(form));
    const knopf = form.querySelector('[type="submit"]');

    if (form.dataset.form === "zugang") {
      const id = zugangVon(form);
      const aenderung = { basis: felder.basis };
      if ("name" in felder) aenderung.name = felder.name;
      if (felder.schluessel?.trim()) aenderung.schluessel = felder.schluessel;
      await beschaeftigt(knopf, "Speichert …", async () => {
        await api.zugangAendern(id, aenderung);
        await einstellungenLaden(true);
        const z = datenVon(id);
        hinweisEinblenden(z?.fehler ? `Gespeichert, aber: ${z.fehler}` : "Gespeichert und verbunden.", z?.fehler ? "fehler" : "info");
      });
    } else if (form.dataset.form === "neu") {
      await beschaeftigt(knopf, "Verbindet …", async () => {
        const { id } = await api.zugangAnlegen(felder);
        Z.einst.offen.add(id);
        await einstellungenLaden(true);
        const z = datenVon(id);
        hinweisEinblenden(z?.fehler
          ? `${z.name} ist gespeichert, aber: ${z.fehler}`
          : `${z?.name || "Zugang"} ist eingerichtet. Hak die Modelle an, die du in der KI-Analyse sehen willst.`,
          z?.fehler ? "fehler" : "info");
        document.querySelector(`.zugang[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else if (form.dataset.form === "optionen") {
      await beschaeftigt(knopf, "Speichert …", async () => {
        await api.optionenSetzen({ antwortToken: Number(felder.antwortToken) });
        Z.einst.daten.antwortToken = Number(felder.antwortToken);
        hinweisEinblenden("Übernommen.");
      });
    }
  });

  wurzel.addEventListener("click", async (ev) => {
    const k = ev.target.closest("[data-aktion]");
    if (!k || k.tagName === "INPUT") return;
    const id = zugangVon(k);
    const z = id ? datenVon(id) : null;

    if (k.dataset.aktion === "testen") {
      await beschaeftigt(k, "Prüft …", () => einstellungenLaden(true));
    } else if (k.dataset.aktion === "entfernen") {
      if (!confirm(`„${z.name}“ entfernen? Der gespeicherte Schlüssel wird dabei gelöscht.`)) return;
      await beschaeftigt(k, "Entfernt …", async () => {
        await api.zugangEntfernen(id);
        Z.einst.offen.delete(id);
        await einstellungenLaden();
      });
    } else if (k.dataset.aktion === "schluesselWeg") {
      if (!confirm(`Den gespeicherten Schlüssel für „${z.name}“ löschen?`)) return;
      await beschaeftigt(k, "Löscht …", async () => {
        await api.zugangAendern(id, { schluesselLoeschen: true });
        await einstellungenLaden(true);
      });
    } else if (k.dataset.aktion === "auswahlLeeren") {
      const karte = k.closest(".zugang");
      karte.querySelectorAll('[data-aktion="modell"]').forEach((c) => { c.checked = false; });
      await auswahlSichern(karte);
    }
  });

  wurzel.addEventListener("change", async (ev) => {
    const el = ev.target;
    if (el.id === "stdModell") {
      Z.modell = el.value;
      await api.einstellungen({ modell: Z.modell }).catch(() => {});
      zustandZeichnen();
      return;
    }
    if (el.name === "vorlage") return vorlageEinsetzen(el.form, el.value);

    const id = zugangVon(el);
    if (el.dataset.aktion === "aktiv") {
      try {
        await api.zugangAendern(id, { aktiv: el.checked });
        datenVon(id).aktiv = el.checked;
        await zustandLaden();
        zeichnen();
      } catch (e) {
        el.checked = !el.checked;
        hinweisEinblenden(e.message, "fehler");
      }
    } else if (el.dataset.aktion === "modell") {
      await auswahlSichern(el.closest(".zugang"));
    }
  });

  wurzel.addEventListener("input", (ev) => {
    const f = ev.target.closest("[data-filter]");
    if (!f) return;
    const q = f.value.trim().toLowerCase();
    f.closest(".modellWahl").querySelectorAll(".modellZeile").forEach((zeile) => {
      zeile.hidden = Boolean(q) && !zeile.dataset.suche.includes(q);
    });
  });

  /* "toggle" steigt nicht auf, deshalb in der Einfangphase. */
  wurzel.addEventListener("toggle", (ev) => {
    const d = ev.target;
    if (!d.matches?.("details.modellWahl")) return;
    if (d.open) Z.einst.offen.add(d.dataset.id); else Z.einst.offen.delete(d.dataset.id);
  }, true);
}

function vorlageEinsetzen(form, wert) {
  const v = Z.einst.daten?.vorlagen.find((x) => x.vorlage === wert);
  if (!v) return;
  form.elements.name.value = v.name;
  form.elements.basis.value = v.basis;
  form.elements.schluessel.placeholder = /^http:\/\/(127\.|localhost)/.test(v.basis) ? "nicht nötig, läuft lokal" : "Schlüssel einfügen";
  form.querySelector("[data-vorlagenhinweis]").textContent = v.hinweis || "";
  (v.name ? form.elements.schluessel : form.elements.name).focus();
}

/* ---------------- Kopf- und Fußleiste ---------------- */
$("#neuerChat").onclick = () => { Z.ansicht = "bericht"; Z.bericht = null; Z.fehler = null; bibliothekZeichnen(); zeichnen(); };
$("#einstellungenKnopf").onclick = () => einstellungenOeffnen();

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

/* Ein offener MCP-Port gehört nicht nur in die Startmeldung im Terminal —
   die scrollt weg. Hier ist er nachschaubar, solange er offen ist. */
$("#ordnerZeigen").onclick = () =>
  hinweisEinblenden(`Alle Daten liegen in ${Z.ordner} · derzeit ${bytes(Z.speicherBytes)}`
    + (Z.mcp?.httpAktiv ? " · MCP über HTTP ist offen, nur mit Token erreichbar" : ""));

function themaAnwenden(wert) {
  if (wert === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = wert;
}
