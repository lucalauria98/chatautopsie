/* Telegram Desktop: "Chat exportieren" -> JSON ergibt result.json.
   Vorbereitet für Version 2.3 — schon jetzt nutzbar, wenn du die Datei hast. */
export default {
  id: "telegram",
  label: "Telegram",
  akzeptiert: [".json"],

  erkennt({ json }) {
    if (!json) return 0;
    const passt = Array.isArray(json.messages) && (json.type === "personal_chat" || json.type === "private_supergroup" || "name" in json);
    return passt ? 1 : 0;
  },

  lies({ json }) {
    const nachrichten = [];
    for (const m of json.messages || []) {
      if (m.type !== "message") continue;
      const von = m.from || m.actor;
      if (!von) continue;
      const txt = Array.isArray(m.text)
        ? m.text.map((t) => (typeof t === "string" ? t : t.text || "")).join("")
        : String(m.text ?? "");
      const typ = m.media_type === "voice_message" ? "sprache"
        : m.photo || m.file || m.media_type ? "medien"
        : "text";
      if (!txt.trim() && typ === "text") continue;
      nachrichten.push({ d: new Date(m.date), von: String(von).trim(), txt: txt || "[Medien]", typ });
    }
    return { nachrichten, titel: json.name || "Telegram-Chat" };
  },
};
