/* Alle Serveraufrufe an einer Stelle. Die Oberfläche kennt keine URLs. */

async function j(weg, optionen) {
  const r = await fetch(weg, optionen);
  const text = await r.text();
  let daten;
  try { daten = text ? JSON.parse(text) : {}; } catch { daten = { fehler: text }; }
  if (!r.ok) throw Object.assign(new Error(daten.fehler || `Fehler ${r.status}`), { code: daten.code, status: r.status });
  return daten;
}

export const status = () => j("/api/status");
export const bibliothek = () => j("/api/bibliothek");
export const bericht = (id) => j(`/api/bericht/${id}`);
export const loeschen = (id) => j(`/api/bericht/${id}`, { method: "DELETE" });
export const ichSetzen = (id, name) =>
  j(`/api/bericht/${id}/ich`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
export const einstellungen = (neu) =>
  j("/api/einstellungen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(neu) });

/* Zugänge zu Modellen. Schlüssel gehen nur hinein; zurück kommt nie einer. */
const senden = (methode, weg, daten) =>
  j(weg, { method: methode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten) });
export const anbieter = (frisch = false) => j(`/api/anbieter${frisch ? "?frisch=1" : ""}`);
export const zugangAnlegen = (daten) => senden("POST", "/api/anbieter", daten);
export const zugangAendern = (id, daten) => senden("PUT", `/api/anbieter/${encodeURIComponent(id)}`, daten);
export const zugangEntfernen = (id) => j(`/api/anbieter/${encodeURIComponent(id)}`, { method: "DELETE" });
export const optionenSetzen = (daten) => senden("PUT", "/api/anbieter", daten);

export const hochladen = (datei, neu = false) =>
  j(`/api/analyse${neu ? "?neu=1" : ""}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream", "X-Dateiname": encodeURIComponent(datei.name) },
    body: datei,
  });

export const markdownUrl = (id) => `/api/bericht/${id}/markdown`;

/**
 * Startet die KI-Analyse und meldet jedes Ereignis.
 * @returns {{abbrechen:()=>void}}
 */
export function kiStarten({ id, modell, coach, beiEreignis }) {
  const url = `/api/ki/${id}?modell=${encodeURIComponent(modell)}${coach ? `&coach=${encodeURIComponent(coach)}` : ""}`;
  const quelle = new EventSource(url);

  quelle.onmessage = (e) => {
    let daten;
    try { daten = JSON.parse(e.data); } catch { return; }
    beiEreignis(daten);
    if (daten.art === "fertig") quelle.close();
  };
  quelle.onerror = () => {
    quelle.close();
    beiEreignis({ art: "abbruch" });
  };

  return { abbrechen: () => quelle.close() };
}
