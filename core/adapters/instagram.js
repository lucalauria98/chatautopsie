/* Instagram: "Deine Informationen herunterladen" -> JSON.
   Instagram legt Texte in Latin-1-verpacktem UTF-8 ab; das drehen wir zurück. */
const reparieren = (s) => {
  try {
    return decodeURIComponent(escape(String(s)));
  } catch {
    return String(s);
  }
};

export default {
  id: "instagram",
  label: "Instagram",
  akzeptiert: [".json"],

  erkennt({ json }) {
    if (!json) return 0;
    return Array.isArray(json.messages) && Array.isArray(json.participants) ? 1 : 0;
  },

  lies({ json }) {
    const nachrichten = [];
    for (const m of json.messages || []) {
      if (!m.sender_name) continue;
      const typ = m.audio_files ? "sprache" : m.photos || m.videos || m.share ? "medien" : "text";
      const txt = m.content ? reparieren(m.content) : "[Medien]";
      if (!m.content && typ === "text") continue;
      nachrichten.push({ d: new Date(m.timestamp_ms), von: reparieren(m.sender_name).trim(), txt, typ });
    }
    nachrichten.reverse();                       // Instagram liefert neueste zuerst
    return { nachrichten, titel: reparieren(json.title || "Instagram-Chat") };
  },
};
