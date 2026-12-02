import { lesen } from "./adapters/index.js";
import { kennzahlen } from "./metrics.js";
import { scoresRechnen } from "./scores.js";
import { flaggen } from "./flags.js";
import { coachingAlle } from "./coach.js";

/**
 * Der eine Eingang in die Analyse.
 * Datei rein, vollständiger Bericht raus — ohne Netz, ohne Datenträger.
 *
 * @param {{name:string, text:string}} datei
 * @returns {object} Bericht
 */
export function analysieren(datei) {
  const { nachrichten, titel, plattform, plattformLabel } = lesen(datei);

  const k = scoresRechnen(kennzahlen(nachrichten));
  const f = flaggen(k);

  return {
    version: 1,
    meta: {
      titel,
      plattform,
      plattformLabel,
      quelle: datei.name,
      erstellt: new Date().toISOString(),
      von: k.von, bis: k.bis,
      spanneTage: k.spanneTage,
      gesamt: k.gesamt,
      teilnehmer: k.namen,
    },
    personen: k.namen.map((n) => k.P[n]),
    gespraech: {
      stunden: k.stunden,
      wochentage: k.wochentage,
      heatmap: k.heatmap,
      wochen: k.wochen,
      stimmung: k.stimmung,
      aktiveTage: k.aktiveTage,
      aktivsterTag: k.aktivsterTag,
      stilleTage: k.stilleTage,
      stilleAb: k.stilleAb,
      stilleBis: k.stilleBis,
      gegenseitigkeit: k.gegenseitigkeit,
    },
    flaggen: f,
    coaching: coachingAlle(k),
    nachrichten,        // bleibt lokal; die Oberfläche bekommt es nur auf Anfrage
  };
}
