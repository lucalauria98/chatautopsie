/* Zahlen- und Zeitformate. Eine Quelle der Wahrheit, damit Server, KI-Prompts
   und Oberfläche dieselben Werte gleich aussprechen. */

export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const anteil = (a, b) => (b ? a / b : 0);
export const komma = (n) => Number(n).toFixed(1).replace(".", ",");
export const zahl = (n) => new Intl.NumberFormat("de-DE").format(Math.round(n));

/** Minuten -> lesbare Dauer ("3 Min", "2,4 Std", "1,2 Tage") */
export function dauer(min) {
  if (min == null || !isFinite(min)) return "—";
  if (min < 1) return "unter 1 Min";
  if (min < 60) return Math.round(min) + " Min";
  if (min < 1440) return komma(min / 60) + " Std";
  return komma(min / 1440) + " Tage";
}

export function datum(d) {
  const x = d instanceof Date ? d : new Date(d);
  return x.toLocaleDateString("de-DE", { day: "2-digit", month: "short", year: "numeric" });
}

export function tagesKey(d) {
  return (
    d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

/** ISO-Wochenanfang (Montag) als Key, für die Zeitreihe. */
export function wochenKey(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const versatz = (x.getDay() + 6) % 7; // Montag = 0
  x.setDate(x.getDate() - versatz);
  return tagesKey(x);
}

export const median = (arr) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const quantil = (arr, q) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
};

/** Auf 0..1 begrenzter Anteil — die Grundlage aller Score-Bausteine. */
export const norm = (x, max) => Math.min(1, Math.max(0, x / max));
