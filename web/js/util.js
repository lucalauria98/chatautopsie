/* Kleine DOM-Helfer. Kein Framework — die Oberfläche hat wenige Zustände,
   und ein Build-Schritt wäre hier eine Abhängigkeit ohne Gegenwert. */

export const $ = (s, wurzel = document) => wurzel.querySelector(s);

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function setzen(ziel, inhalt) {
  ziel.innerHTML = inhalt;
  return ziel;
}

/** Wochentage in der Reihenfolge, in der Menschen sie lesen. */
export const TAGE_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
/** Date#getDay() liefert Sonntag = 0. Diese Karte dreht das auf Montag = 0. */
export const TAG_INDEX = [6, 0, 1, 2, 3, 4, 5];

export function herunterladen(text, name, typ = "text/markdown") {
  const url = URL.createObjectURL(new Blob([text], { type: typ + ";charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const bytes = (n) => {
  if (n < 1024) return n + " B";
  if (n < 1048576) return Math.round(n / 1024) + " KB";
  return (n / 1048576).toFixed(1).replace(".", ",") + " MB";
};
