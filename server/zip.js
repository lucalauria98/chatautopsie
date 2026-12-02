import { inflateRawSync } from "node:zlib";

/* WhatsApp verschickt Exporte als ZIP. Statt einer Bibliothek lesen wir das
   Central Directory selbst — ein ZIP ist an dieser Stelle ein sehr einfaches
   Format, und eine Abhängigkeit weniger ist eine Fehlerquelle weniger. */

const EOCD = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;

export function istZip(buf) {
  return buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50;
}

/**
 * Holt die größte enthaltene .txt oder .json aus einem ZIP.
 * @returns {{name:string, text:string}}
 */
export function textAusZip(buf) {
  const eocd = eocdSuchen(buf);
  if (eocd < 0) throw fehler("Das ZIP hat kein lesbares Inhaltsverzeichnis.");
  if (buf.readUInt32LE(eocd - 20) === ZIP64_LOCATOR)
    throw fehler("ZIP64-Archive werden nicht unterstützt. Entpacke die Datei und lade die .txt direkt.");

  const anzahl = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const eintraege = [];

  for (let i = 0; i < anzahl && p + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const verfahren = buf.readUInt16LE(p + 10);
    const groesse = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28);
    const el = buf.readUInt16LE(p + 30);
    const cl = buf.readUInt16LE(p + 32);
    const versatz = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nl).toString("utf8");
    if (/\.(txt|json)$/i.test(name) && !name.startsWith("__MACOSX")) {
      eintraege.push({ name, verfahren, groesse, versatz });
    }
    p += 46 + nl + el + cl;
  }

  if (!eintraege.length) throw fehler("Im ZIP liegt keine .txt- oder .json-Datei.");

  const datei = eintraege.sort((a, b) => b.groesse - a.groesse)[0];
  const kopf = datei.versatz;
  if (buf.readUInt32LE(kopf) !== 0x04034b50) throw fehler("Das ZIP ist beschädigt.");
  const start = kopf + 30 + buf.readUInt16LE(kopf + 26) + buf.readUInt16LE(kopf + 28);
  const roh = buf.subarray(start, start + datei.groesse);

  const inhalt = datei.verfahren === 0 ? roh : inflateRawSync(roh);
  return { name: datei.name.split("/").pop(), text: inhalt.toString("utf8") };
}

function eocdSuchen(buf) {
  const ende = Math.max(0, buf.length - 66000);
  for (let i = buf.length - 22; i >= ende; i--) if (buf.readUInt32LE(i) === EOCD) return i;
  return -1;
}

function fehler(nachricht) {
  const e = new Error(nachricht);
  e.code = "ZIP";
  return e;
}
