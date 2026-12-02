import {
  STOPP, MEDIEN, EMOJI, FLIRT, VORWURF, GROB, LACHER, SORRY, DANK,
  ZUSAGE, ABSAGE, PLANUNG, ICH_BEZUG, DU_BEZUG, POSITIV, NEGATIV,
} from "./lexicon.js";
import { median, quantil, tagesKey, wochenKey, anteil } from "./format.js";

const NACHTS_BIS = 5;          // 0–5 Uhr zählt als Nacht
const GESPRAECH_PAUSE = 6 * 60;      // Minuten Stille, die ein Gespräch beendet
const DOPPEL_MIN = 2;          // unter 2 Min ist es ein geteilter Satz, kein Doppeltext
const DOPPEL_MAX = 12 * 60;    // nach 12 Std ist es ein Neuanfang
const LIEGEN_GELASSEN = 48 * 60;     // 2 Tage unbeantwortet
const ANTWORT_FENSTER = 24 * 60;     // länger zählt nicht mehr als Antwort

/* Antwortzeiten werden als Histogramm gespeichert, nicht als Rohliste: die
   Oberfläche zeichnet ohnehin nur Töpfe, und ein langer Chat schleppt sonst
   Zehntausende Einzelwerte durch jede Datei. */
export const ANTWORT_TOEPFE = [
  { label: "< 1 Min", bis: 1 }, { label: "1–5 Min", bis: 5 }, { label: "5–15 Min", bis: 15 },
  { label: "15–60 Min", bis: 60 }, { label: "1–4 Std", bis: 240 }, { label: "4–12 Std", bis: 720 },
  { label: "> 12 Std", bis: Infinity },
];

function leerePerson(name) {
  return {
    name, n: 0, woerter: 0, zeichen: 0,
    emojis: 0, emojiListe: {}, woerterListe: {},
    fragen: 0, lacher: 0, sorry: 0, dank: 0, zusage: 0, absage: 0, planung: 0,
    rufzeichen: 0, caps: 0, nacht: 0, trocken: 0, lang: 0,
    doppel: 0, serieMax: 1, medien: 0, sprache: 0, geloescht: 0,
    flirt: 0, vorwurf: 0, grob: 0,
    ichWorte: 0, duWorte: 0,
    liegenGelassen: 0, ignoriert: 0,
    starts: 0, enden: 0,
    stunden: new Array(24).fill(0), wochentage: new Array(7).fill(0),
    antworten: [], stimmungen: [],
    erstesDrittel: 0, letztesDrittel: 0,
  };
}

/**
 * Rechnet aus der Nachrichtenliste alle Kennzahlen aus — pro Person und
 * für das Gespräch als Ganzes. Reine Funktion: gleiche Eingabe, gleiches
 * Ergebnis, keine Seiteneffekte.
 */
export function kennzahlen(msgs) {
  const namen = [...new Set(msgs.map((m) => m.von))];
  const P = Object.fromEntries(namen.map((n) => [n, leerePerson(n)]));

  const stunden = new Array(24).fill(0);
  const wochentage = new Array(7).fill(0);
  const proTag = {};
  const proWoche = {};
  const stimmungsVerlauf = {};

  const drittel = Math.floor(msgs.length / 3);
  const letztesAb = msgs.length - drittel;

  let serie = 0, vorherige = null;

  msgs.forEach((m, i) => {
    const p = P[m.von];
    const txt = m.txt;
    p.n++;
    stunden[m.d.getHours()]++;
    wochentage[m.d.getDay()]++;
    p.stunden[m.d.getHours()]++;
    p.wochentage[m.d.getDay()]++;

    const tk = tagesKey(m.d), wk = wochenKey(m.d);
    (proTag[tk] ??= { gesamt: 0 }).gesamt++;
    proTag[tk][m.von] = (proTag[tk][m.von] || 0) + 1;
    (proWoche[wk] ??= { gesamt: 0 }).gesamt++;
    proWoche[wk][m.von] = (proWoche[wk][m.von] || 0) + 1;

    if (m.d.getHours() < NACHTS_BIS) p.nacht++;
    if (i < drittel) p.erstesDrittel++;
    if (i >= letztesAb) p.letztesDrittel++;

    if (m.typ === "medien" || m.typ === "sprache") {
      p.medien++;
      if (m.typ === "sprache") p.sprache++;
    } else if (m.typ === "geloescht") {
      p.geloescht++;
    } else {
      inhaltMessen(p, txt);
      const s = stimmungVon(txt);
      if (s !== null) {
        p.stimmungen.push(s);
        const e = (stimmungsVerlauf[wk] ??= { summe: 0, n: 0 });
        e.summe += s; e.n++;
      }
    }

    /* Serien und Doppeltexte */
    if (vorherige && vorherige.von === m.von) {
      serie++;
      const luecke = (m.d - vorherige.d) / 60000;
      if (luecke > DOPPEL_MIN && luecke < DOPPEL_MAX) p.doppel++;
      if (luecke > LIEGEN_GELASSEN) {
        P[vorherige.von].ignoriert++;                       // wurde ignoriert
        namen.forEach((o) => { if (o !== vorherige.von) P[o].liegenGelassen++; });
      }
      p.serieMax = Math.max(p.serieMax, serie + 1);
    } else {
      serie = 0;
    }

    /* Gesprächsgrenzen */
    if (!vorherige || (m.d - vorherige.d) / 60000 > GESPRAECH_PAUSE) {
      p.starts++;
      if (vorherige) P[vorherige.von].enden++;
    }
    vorherige = m;
  });
  if (vorherige) P[vorherige.von].enden++;

  /* Antwortzeiten: nur echte Sprecherwechsel innerhalb eines Tages */
  for (let i = 1; i < msgs.length; i++) {
    if (msgs[i].von === msgs[i - 1].von) continue;
    const luecke = (msgs[i].d - msgs[i - 1].d) / 60000;
    if (luecke < ANTWORT_FENSTER) P[msgs[i].von].antworten.push(luecke);
  }

  namen.forEach((n) => abschliessen(P[n]));

  return {
    namen, P,
    gesamt: msgs.length,
    von: msgs[0].d, bis: msgs[msgs.length - 1].d,
    ...gespraechsEbene(msgs, proTag, proWoche, stimmungsVerlauf),
    stunden, wochentage,
    heatmap: heatmapBauen(msgs),
  };
}

function inhaltMessen(p, txt) {
  const worte = txt.trim().split(/\s+/).filter(Boolean);
  p.woerter += worte.length;
  p.zeichen += txt.length;
  if (worte.length <= 2) p.trocken++;
  if (worte.length >= 30) p.lang++;

  const emo = txt.match(EMOJI) || [];
  p.emojis += emo.length;
  emo.forEach((e) => (p.emojiListe[e] = (p.emojiListe[e] || 0) + 1));

  if (txt.includes("?")) p.fragen++;
  if (LACHER.test(txt)) p.lacher++;
  if (SORRY.test(txt)) p.sorry++;
  if (DANK.test(txt)) p.dank++;
  if (ZUSAGE.test(txt)) p.zusage++;
  if (ABSAGE.test(txt)) p.absage++;
  if (PLANUNG.test(txt)) p.planung++;
  if (FLIRT.test(txt)) p.flirt++;
  if (VORWURF.test(txt)) p.vorwurf++;
  if (GROB.test(txt)) p.grob++;
  if (/!{2,}/.test(txt)) p.rufzeichen++;

  p.ichWorte += (txt.match(ICH_BEZUG) || []).length;
  p.duWorte += (txt.match(DU_BEZUG) || []).length;

  const buchstaben = txt.replace(/[^A-Za-zÄÖÜäöüß]/g, "");
  if (buchstaben.length > 6 && buchstaben === buchstaben.toUpperCase()) p.caps++;

  for (const w of worte) {
    const c = w.toLowerCase().replace(/[^a-zäöüß]/g, "");
    if (c.length > 3 && !STOPP.has(c)) p.woerterListe[c] = (p.woerterListe[c] || 0) + 1;
  }
}

/** −1 bis +1, oder null wenn die Nachricht kein Gefühlswort enthält. */
function stimmungVon(txt) {
  let plus = 0, minus = 0;
  for (const w of txt.toLowerCase().split(/[^a-zäöüß]+/)) {
    if (!w) continue;
    if (POSITIV.has(w)) plus++;
    else if (NEGATIV.has(w)) minus++;
  }
  if (!plus && !minus) return null;
  return (plus - minus) / (plus + minus);
}

function abschliessen(p) {
  p.medianAntwort = median(p.antworten);
  p.schnitt = anteil(p.woerter, p.n);
  p.emojiDichte = anteil(p.emojis, p.n);
  p.trockenQuote = anteil(p.trocken, p.n);
  p.fragenQuote = anteil(p.fragen, p.n);
  p.nachtQuote = anteil(p.nacht, p.n);
  p.doppelQuote = anteil(p.doppel, p.n);
  p.sprachQuote = anteil(p.sprache, p.n);
  p.ichDu = p.duWorte ? p.ichWorte / p.duWorte : p.ichWorte ? 9 : 1;

  if (p.antworten.length > 8) {
    p.q1 = quantil(p.antworten, 0.25);
    p.q3 = quantil(p.antworten, 0.75);
    p.launisch = p.q3 / Math.max(1, p.q1);
  } else {
    p.q1 = p.q3 = null;
    p.launisch = 1;
  }

  p.antwortenAnzahl = p.antworten.length;
  p.antwortToepfe = ANTWORT_TOEPFE.map(() => 0);
  for (const a of p.antworten) {
    const i = ANTWORT_TOEPFE.findIndex((t) => a < t.bis);
    p.antwortToepfe[i < 0 ? p.antwortToepfe.length - 1 : i]++;
  }
  delete p.antworten;

  p.trend = p.erstesDrittel ? p.letztesDrittel / p.erstesDrittel : 1;
  p.stimmung = p.stimmungen.length ? p.stimmungen.reduce((a, b) => a + b, 0) / p.stimmungen.length : 0;
  p.topEmojis = Object.entries(p.emojiListe).sort((a, b) => b[1] - a[1]).slice(0, 8);
  p.topWoerter = Object.entries(p.woerterListe).sort((a, b) => b[1] - a[1]).slice(0, 12);

  delete p.emojiListe;
  delete p.woerterListe;
}

function gespraechsEbene(msgs, proTag, proWoche, stimmungsVerlauf) {
  let laengsteStille = 0, stilleAb = null, stilleBis = null;
  for (let i = 1; i < msgs.length; i++) {
    const l = msgs[i].d - msgs[i - 1].d;
    if (l > laengsteStille) { laengsteStille = l; stilleAb = msgs[i - 1].d; stilleBis = msgs[i].d; }
  }

  const tage = Object.entries(proTag).sort((a, b) => b[1].gesamt - a[1].gesamt);
  const wochen = Object.entries(proWoche)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([woche, v]) => ({ woche, ...v }));

  const stimmung = Object.entries(stimmungsVerlauf)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .filter(([, v]) => v.n >= 3)
    .map(([woche, v]) => ({ woche, wert: v.summe / v.n, n: v.n }));

  return {
    aktiveTage: tage.length,
    aktivsterTag: tage[0] ? { tag: tage[0][0], anzahl: tage[0][1].gesamt } : null,
    stilleTage: laengsteStille / 86400000,
    stilleAb, stilleBis,
    wochen, stimmung,
    spanneTage: Math.max(1, Math.round((msgs.at(-1).d - msgs[0].d) / 86400000)),
  };
}

/** 7 × 24 Raster für die Aktivitätskarte. */
function heatmapBauen(msgs) {
  const raster = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const m of msgs) raster[m.d.getDay()][m.d.getHours()]++;
  return raster;
}
