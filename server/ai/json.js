/** Modelle schreiben gern ```json davor. Das hier räumt hinterher auf.

    Denkende Modelle (DeepSeek R1, Qwen3 und andere) stellen ihre Überlegungen
    in <think>…</think> voran. Darin stehen oft selbst geschweifte Klammern,
    also muss der Block weg, bevor nach dem ersten { gesucht wird. */
export function jsonLesen(roh) {
  let t = String(roh)
    .replace(/<(think|thinking)>[\s\S]*?<\/\1>/gi, "")
    .replace(/^[\s\S]*<\/(think|thinking)>/i, "")
    .replace(/```json|```/g, "").trim();
  const von = t.search(/[{[]/);
  if (von > 0) t = t.slice(von);
  const bis = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (bis > -1) t = t.slice(0, bis + 1);
  return JSON.parse(t);
}
