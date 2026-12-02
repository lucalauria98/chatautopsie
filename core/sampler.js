import { VORWURF, GROB, FLIRT, DANK, MEDIEN } from "./lexicon.js";

/* Ein 12-B-Modell auf einem Laptop sieht nicht 40 000 Nachrichten. Es sieht
   das, was wir ihm zeigen. Zufällige Stichproben zeigen den Durchschnitt —
   und der Durchschnitt eines Chats ist langweilig und aussagelos.
   Also schneiden wir gezielt: gleichmäßig verteilt für den Gesamteindruck,
   plus die Stellen, an denen etwas passiert ist. */

const brauchbar = (m) => m.typ === "text" && m.txt.trim().length > 1 && !MEDIEN.test(m.txt);

function fenster(msgs, mitte, radius) {
  const von = Math.max(0, mitte - radius);
  const bis = Math.min(msgs.length, mitte + radius + 1);
  return msgs.slice(von, bis).filter(brauchbar);
}

function alsText(teil, maxZeichen = 140) {
  return teil
    .map((m) => `${m.von.split(" ")[0]}: ${m.txt.replace(/\s+/g, " ").slice(0, maxZeichen)}`)
    .join("\n");
}

function ohneDoppel(bloecke, maxAnzahl) {
  const gesehen = new Set(), raus = [];
  for (const b of bloecke) {
    const schluessel = b.slice(0, 60);
    if (gesehen.has(schluessel)) continue;
    gesehen.add(schluessel);
    raus.push(b);
    if (raus.length >= maxAnzahl) break;
  }
  return raus;
}

/* Weniger ist hier mehr. Ein 12-B-Modell mit 8k Kontext braucht Platz für
   seine Antwort: Wer den Prompt bis an den Rand füllt, bekommt abgeschnittenes
   JSON — und auf einem Rechner unter Speicherdruck bricht die Geschwindigkeit
   überproportional ein. Diese Zahlen halten das Material bei rund 8 KB. */

/** Gleichmäßig über den gesamten Zeitraum verteilte Ausschnitte. */
export function verteilt(msgs, anzahl = 12, laenge = 7) {
  const schritt = Math.max(1, Math.floor(msgs.length / anzahl));
  const raus = [];
  for (let i = 0; i < msgs.length && raus.length < anzahl; i += schritt) {
    const teil = msgs.slice(i, i + laenge).filter(brauchbar);
    if (teil.length < 3) continue;
    raus.push(alsText(teil));
  }
  return raus;
}

/** Ausschnitte rund um Reibung — dort steht, wie jemand unter Druck schreibt. */
export function konflikte(msgs, anzahl = 4) {
  const treffer = [];
  msgs.forEach((m, i) => {
    if (m.typ !== "text") return;
    const scharf = VORWURF.test(m.txt) || GROB.test(m.txt);
    const laut = /!{2,}/.test(m.txt) || (m.txt.replace(/[^A-Za-zÄÖÜäöüß]/g, "").length > 8 && m.txt === m.txt.toUpperCase());
    if (scharf || laut) treffer.push(i);
  });
  return ohneDoppel(
    treffer.map((i) => alsText(fenster(msgs, i, 4))).filter((t) => t.split("\n").length >= 3),
    anzahl
  );
}

/** Ausschnitte rund um Wärme — als Gegengewicht, sonst liest das Modell nur Scherben. */
export function warm(msgs, anzahl = 3) {
  const treffer = [];
  msgs.forEach((m, i) => {
    if (m.typ === "text" && (FLIRT.test(m.txt) || DANK.test(m.txt))) treffer.push(i);
  });
  const schritt = Math.max(1, Math.floor(treffer.length / anzahl));
  return ohneDoppel(
    treffer.filter((_, i) => i % schritt === 0).map((i) => alsText(fenster(msgs, i, 3))),
    anzahl
  );
}

/** Was unmittelbar vor der längsten Funkstille geschrieben wurde. */
export function vorDerStille(msgs, anzahl = 2) {
  const luecken = [];
  for (let i = 1; i < msgs.length; i++) luecken.push({ i, tage: (msgs[i].d - msgs[i - 1].d) / 86400000 });
  return ohneDoppel(
    luecken
      .sort((a, b) => b.tage - a.tage)
      .slice(0, anzahl)
      .filter((l) => l.tage > 2)
      .map((l) => `[Danach ${Math.round(l.tage)} Tage Stille]\n` + alsText(msgs.slice(Math.max(0, l.i - 6), l.i).filter(brauchbar))),
    anzahl
  );
}

/** Echte Nachrichten einer Person, die sich zum Umformulieren eignen. */
export function umschreibbar(msgs, name, anzahl = 8) {
  const kandidaten = msgs.filter(
    (m) => m.von === name && m.typ === "text" &&
      (VORWURF.test(m.txt) || /^(ok|okay|jo|hm+|joa|k|ja)\.?$/i.test(m.txt.trim()) ||
       /!{2,}/.test(m.txt) || m.txt.trim().split(/\s+/).length <= 2)
  );
  const schritt = Math.max(1, Math.floor(kandidaten.length / anzahl));
  return kandidaten
    .filter((_, i) => i % schritt === 0)
    .slice(0, anzahl)
    .map((m) => m.txt.replace(/\s+/g, " ").slice(0, 120));
}

/** Alles zusammen, fertig für den Prompt. */
export function ausschnitte(msgs, name = null) {
  return {
    verteilt: verteilt(msgs),
    konflikte: konflikte(msgs),
    warm: warm(msgs),
    vorDerStille: vorDerStille(msgs),
    umschreibbar: name ? umschreibbar(msgs, name) : [],
  };
}
