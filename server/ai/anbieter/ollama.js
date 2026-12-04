import { chat, erreichbar, modelle } from "../../ollama.js";

/* Ollama war der erste Anbieter und bleibt der voreingestellte: er rechnet auf
   diesem Rechner, kostet nichts und schickt nichts weg. Dieser Mantel bringt
   ihn nur in dieselbe Form wie die Cloud-Anbieter.

   Die Adresse ist einstellbar. Zeigt sie auf einen anderen Rechner, gilt
   Ollama wie ein Cloud-Anbieter: Dann verlassen Ausschnitte dieses Gerät, und
   die Oberfläche fragt vorher nach. */

export function ollamaZugang(e) {
  const host = (() => { try { return new URL(e.basis).host; } catch { return e.basis; } })();
  return {
    id: "ollama",
    art: "ollama",
    label: e.lokal ? "Ollama (dieser Rechner)" : `Ollama (${host})`,
    cloud: !e.lokal,
    hinweis: "Starten mit: ollama serve · Modell holen mit: ollama pull gemma3:12b",

    erreichbar: () => erreichbar(e.basis),

    async modelleAbrufen() {
      if (!(await erreichbar(e.basis)))
        return { liste: [], fehler: `Ollama antwortet unter ${e.basis} nicht. Läuft es? Starten mit: ollama serve` };
      try {
        const liste = (await modelle(e.basis)).map((m) => ({
          name: m.name,
          anzeige: m.name,
          /* In der Modellauswahl soll die Größe mitstehen, in den Einstellungen steht sie im Zusatz. */
          auswahlName: m.name + (m.parameter ? ` · ${m.parameter}` : ""),
          groesse: m.groesse,
          parameter: m.parameter,
          zusatz: m.parameter ? [m.parameter] : [],
        }));
        return { liste, fehler: liste.length ? null : "Ollama läuft, aber es ist kein Modell installiert. Holen mit: ollama pull gemma3:12b" };
      } catch (err) {
        return { liste: [], fehler: err.message };
      }
    },

    chat: (argumente) => chat({ ...argumente, basis: e.basis }),
  };
}
