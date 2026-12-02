/* Erzeugt einen Chatverlauf mit bekannten Eigenschaften, damit die Tests
   prüfen können, ob die Engine findet, was nachweislich drinsteht. */
const zwei = (n) => String(n).padStart(2, "0");

export function baueChat({ tage = 120, muster = "schief" } = {}) {
  const zeilen = [];
  const start = new Date(2024, 0, 8, 9, 0, 0);
  const lang = "Hey, wie war dein Tag? Ich hab den ganzen Nachmittag am Projekt gesessen";
  const kurz = ["Ok", "Jo", "Hm", "ja"];

  for (let tag = 0; tag < tage; tag++) {
    const t = new Date(start);
    t.setDate(start.getDate() + tag);
    for (let i = 0; i < 8; i++) {
      t.setHours(9 + (i % 10), (i * 7) % 60, 0);
      const stempel = `[${zwei(t.getDate())}.${zwei(t.getMonth() + 1)}.${t.getFullYear()}, ${zwei(t.getHours())}:${zwei(t.getMinutes())}:00]`;
      if (muster === "schief") {
        /* Anna trägt alles, Ben antwortet einsilbig. */
        zeilen.push(`${stempel} Anna: ${lang}`);
        if (i % 3 === 0) zeilen.push(`${stempel} Ben: ${kurz[i % kurz.length]}`);
      } else {
        /* Wer den Tag eröffnet, wechselt — sonst sammelt eine Seite alle
           Gesprächsstarts ein und das Gespräch ist gar nicht ausgeglichen. */
        const zuerst = tag % 2 ? "Anna" : "Ben";
        const dann = zuerst === "Anna" ? "Ben" : "Anna";
        zeilen.push(`${stempel} ${i % 2 ? dann : zuerst}: ${lang}`);
      }
    }
  }
  return zeilen.join("\n");
}
