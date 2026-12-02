/* Signal (signal-export / sigtop, Textformat).
   Zeilen der Form: 2024-05-03 14:22 Name: Text */
const ZEILE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s+([^:]{1,64}):\s?([\s\S]*)$/;

export default {
  id: "signal",
  label: "Signal",
  akzeptiert: [".txt"],

  erkennt({ text }) {
    if (!text) return 0;
    const zeilen = text.split(/\r?\n/, 200);
    return Math.min(1, zeilen.filter((z) => ZEILE.test(z)).length / 12);
  },

  lies({ text, name }) {
    const nachrichten = [];
    let offen = null;
    for (const z of text.split(/\r?\n/)) {
      const m = z.match(ZEILE);
      if (m) {
        if (offen) nachrichten.push(offen);
        offen = { d: new Date(m[1] + "T" + (m[2].length === 5 ? m[2] + ":00" : m[2])), von: m[3].trim(), txt: m[4], typ: "text" };
      } else if (offen && z.trim()) offen.txt += "\n" + z;
    }
    if (offen) nachrichten.push(offen);
    return { nachrichten: nachrichten.filter((m) => !isNaN(m.d)), titel: (name || "Signal-Chat").replace(/\.txt$/i, "") };
  },
};
