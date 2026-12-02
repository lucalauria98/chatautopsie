import { MEDIEN, SPRACHNACHRICHT, GELOESCHT, SYSTEM } from "../lexicon.js";

/* WhatsApp exportiert zwei Zeilenformate — iOS mit Klammern, Android mit
   Gedankenstrich — in jeder Kombination aus Datums- und Zeitschreibweise, die
   das Telefon gerade eingestellt hatte. */
const K_IOS = /^\[(\d{1,4}[./\-]\d{1,2}[./\-]\d{1,4}),\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*([APap]\.?\s?[Mm]\.?)?\]\s*([\s\S]*)$/;
const K_AND = /^(\d{1,4}[./\-]\d{1,2}[./\-]\d{1,4}),\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*([APap]\.?\s?[Mm]\.?)?\s+[-–]\s+([\s\S]*)$/;

/* Ob "03.04." der 3. April oder der 4. März ist, steht nirgends im Export.
   Also lesen wir es aus dem Bestand ab: sobald irgendwo eine Zahl über 12
   an erster Stelle steht, ist die erste Stelle der Tag. */
function datumsLeser(proben) {
  let tagErst = true, jahrErst = false, ersteUeber12 = 0, zweiteUeber12 = 0;
  for (const s of proben) {
    const t = s.split(/[./\-]/).map(Number);
    if (t[0] > 31) { jahrErst = true; break; }
    if (t[0] > 12) ersteUeber12++;
    if (t[1] > 12) zweiteUeber12++;
  }
  if (!jahrErst) {
    if (zweiteUeber12 > 0 && ersteUeber12 === 0) tagErst = false;      // US-Format
    else if (ersteUeber12 > 0) tagErst = true;
    else tagErst = proben[0].includes(".");                             // Punkt = deutsch
  }
  return (ds, ts, ampm) => {
    const t = ds.split(/[./\-]/).map(Number);
    let jahr, monat, tag;
    if (jahrErst) { [jahr, monat, tag] = t; }
    else if (tagErst) { [tag, monat, jahr] = t; }
    else { [monat, tag, jahr] = t; }
    if (jahr < 100) jahr += 2000;
    const z = ts.split(":").map(Number);
    let std = z[0];
    if (ampm) {
      const nachmittags = /p/i.test(ampm);
      if (nachmittags && std < 12) std += 12;
      if (!nachmittags && std === 12) std = 0;
    }
    return new Date(jahr, monat - 1, tag, std, z[1] || 0, z[2] || 0);
  };
}

function typVon(txt) {
  if (GELOESCHT.test(txt)) return "geloescht";
  if (SPRACHNACHRICHT.test(txt) && MEDIEN.test(txt)) return "sprache";
  if (MEDIEN.test(txt)) return "medien";
  return "text";
}

export default {
  id: "whatsapp",
  label: "WhatsApp",
  akzeptiert: [".txt", ".zip"],

  erkennt({ text }) {
    if (!text) return 0;
    const zeilen = text.split(/\r?\n/, 300);
    const treffer = zeilen.filter((z) => K_IOS.test(z) || K_AND.test(z)).length;
    return Math.min(1, treffer / 12);
  },

  lies({ text, name }) {
    const zeilen = text.replace(/[‎‏﻿]/g, "").split(/\r?\n/);

    const proben = [];
    for (const z of zeilen) {
      const m = z.match(K_IOS) || z.match(K_AND);
      if (m) { proben.push(m[1]); if (proben.length > 400) break; }
    }
    if (!proben.length) return { nachrichten: [] };

    const lies = datumsLeser(proben);
    const raus = [];
    let offen = null;

    for (const z of zeilen) {
      const m = z.match(K_IOS) || z.match(K_AND);
      if (m) {
        if (offen) raus.push(offen);
        offen = null;
        const rest = m[4];
        const na = rest.match(/^([^:]{1,64}):\s?([\s\S]*)$/);
        if (!na || SYSTEM.test(rest)) continue;           // Systemzeile, kein Mensch
        offen = { d: lies(m[1], m[2], m[3]), von: na[1].trim(), txt: na[2] };
      } else if (offen && z.trim()) {
        offen.txt += "\n" + z;                            // mehrzeilige Nachricht
      }
    }
    if (offen) raus.push(offen);

    const nachrichten = raus
      .filter((m) => !isNaN(m.d) && !SYSTEM.test(m.txt))
      .map((m) => ({ ...m, typ: typVon(m.txt) }));

    return {
      nachrichten,
      titel: (name || "").replace(/\.(txt|zip)$/i, "").replace(/^WhatsApp Chat (mit|with) /i, "").trim(),
    };
  },
};
