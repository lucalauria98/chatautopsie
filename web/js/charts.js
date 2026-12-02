import { esc } from "./util.js";

/* SVG von Hand. Markenspezifikation bewusst eingehalten:
   dünne Marken, 4px gerundete Datenenden an der Grundlinie, 2px Linien,
   2px Flächenlücke zwischen gestapelten Segmenten, zurückhaltendes Gitter,
   und auf jedem Diagramm eine Hover-Ebene. */

const FARBEN = ["var(--s1)", "var(--s2)", "var(--s3)"];
export const serienFarbe = (i) => FARBEN[i % FARBEN.length];

const NS = "http://www.w3.org/2000/svg";
const mk = (name, attr = {}) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attr)) if (v != null) e.setAttribute(k, v);
  return e;
};

/* ---------- Wolke (Tooltip) ---------- */
/* Die Wolke liegt fest am Viewport, nicht im Diagramm: so schneidet kein
   Container sie ab und kein Scrollbalken verschiebt sie. */
let wolke;
function wolkeZeigen(x, y, html) {
  wolke ??= document.getElementById("wolke");
  wolke.innerHTML = html;
  wolke.style.position = "fixed";
  wolke.style.left = x + "px";
  wolke.style.top = y + "px";
  wolke.classList.add("an");
}
function wolkeWeg() { wolke?.classList.remove("an"); }

/** Hover-Ebene für eine einzelne Marke. */
function wolkeBinden(_svg, ziel, htmlFn) {
  ziel.addEventListener("pointerenter", () => {
    const z = ziel.getBoundingClientRect();
    wolkeZeigen(z.left + z.width / 2, z.top, htmlFn());
  });
  ziel.addEventListener("pointerleave", wolkeWeg);
}

const zeile = (farbe, name, wert) =>
  `<div class="zeile"><span>${farbe ? `<i style="background:${farbe}"></i>` : ""}${esc(name)}</span><span>${esc(wert)}</span></div>`;

/** Balkenpfad mit oben gerundeten Enden, unten an der Grundlinie verankert. */
function balkenPfad(x, y, b, h, r = 4) {
  const rad = Math.min(r, b / 2, Math.max(0, h));
  if (h <= 0.5) return "";
  return `M${x},${y + h} L${x},${y + rad} Q${x},${y} ${x + rad},${y} L${x + b - rad},${y} Q${x + b},${y} ${x + b},${y + rad} L${x + b},${y + h} Z`;
}

function gitterUndAchse(g, { links, oben, breite, hoehe, max, ticks = 4, einheit = "" }) {
  for (let i = 0; i <= ticks; i++) {
    const wert = (max / ticks) * i;
    const y = oben + hoehe - (hoehe * i) / ticks;
    g.appendChild(mk("line", { class: "gitterlinie", x1: links, x2: links + breite, y1: y, y2: y }));
    g.appendChild(mk("text", { class: "achsentext", x: links - 8, y: y + 3.5, "text-anchor": "end" }))
      .textContent = kurz(wert) + einheit;
  }
  g.appendChild(mk("line", { class: "achsenlinie", x1: links, x2: links + breite, y1: oben + hoehe, y2: oben + hoehe }));
}

const kurz = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",") + "k" : Math.round(n).toString());

function huelle(ziel, breite, hoehe) {
  ziel.innerHTML = "";
  ziel.classList.add("diagramm");
  const svg = mk("svg", { viewBox: `0 0 ${breite} ${hoehe}`, role: "img", preserveAspectRatio: "xMidYMid meet" });
  ziel.appendChild(svg);
  return svg;
}

/* ---------- Gestapelte Säulen ---------- */
/**
 * @param {{kategorien:string[], serien:{name:string, werte:number[]}[], titel?:string,
 *          jedes?:number, einheit?:string, labelFn?:(i:number)=>string}} opt
 */
export function saeulenGestapelt(ziel, opt) {
  const { kategorien, serien, einheit = "", jedes = 1, beschriftung } = opt;
  const B = 720, H = 240, links = 42, rechts = 8, oben = 12, unten = 28;
  const breite = B - links - rechts, hoehe = H - oben - unten;
  const summen = kategorien.map((_, i) => serien.reduce((s, r) => s + (r.werte[i] || 0), 0));
  const max = Math.max(1, ...summen);
  const svg = huelle(ziel, B, H);
  svg.setAttribute("aria-label", opt.titel || "Gestapeltes Säulendiagramm");

  gitterUndAchse(svg, { links, oben, breite, hoehe, max, einheit });

  const spalte = breite / kategorien.length;
  const bB = Math.max(3, Math.min(spalte - 4, spalte * 0.72));

  kategorien.forEach((kat, i) => {
    const x = links + spalte * i + (spalte - bB) / 2;
    let unterkante = oben + hoehe;

    serien.forEach((r, si) => {
      const wert = r.werte[i] || 0;
      if (!wert) return;
      const h = (wert / max) * hoehe;
      /* 2px Lücke zwischen den Segmenten: die Fläche darunter darf durchscheinen. */
      const luecke = si > 0 ? 2 : 0;
      const y = unterkante - h;
      const pfad = mk("path", {
        class: "mark",
        d: balkenPfad(x, y, bB, h - luecke, si === serien.length - 1 || summen[i] === wert ? 4 : 2),
        fill: serienFarbe(si),
      });
      svg.appendChild(pfad);
      wolkeBinden(svg, pfad, () =>
        `<b>${esc(kat)}</b>` + serien.map((s, k) => zeile(serienFarbe(k), s.name, kurz(s.werte[i] || 0) + einheit)).join("") +
        (serien.length > 1 ? zeile(null, "Gesamt", kurz(summen[i]) + einheit) : ""));
      unterkante = y;
    });

    if (i % jedes === 0) {
      const t = mk("text", { class: "achsentext", x: links + spalte * i + spalte / 2, y: oben + hoehe + 17, "text-anchor": "middle" });
      t.textContent = beschriftung ? beschriftung(i) : kat;
      svg.appendChild(t);
    }
  });
  return svg;
}

/* ---------- Gruppierte Säulen ---------- */
export function saeulenGruppiert(ziel, opt) {
  const { kategorien, serien, einheit = "" } = opt;
  const B = 720, H = 240, links = 42, rechts = 8, oben = 12, unten = 34;
  const breite = B - links - rechts, hoehe = H - oben - unten;
  const max = Math.max(1, ...serien.flatMap((s) => s.werte));
  const svg = huelle(ziel, B, H);
  svg.setAttribute("aria-label", opt.titel || "Gruppiertes Säulendiagramm");

  gitterUndAchse(svg, { links, oben, breite, hoehe, max, einheit });

  const gruppe = breite / kategorien.length;
  const bB = Math.max(3, (gruppe * 0.74) / serien.length - 2);

  kategorien.forEach((kat, i) => {
    const startX = links + gruppe * i + (gruppe - (bB + 2) * serien.length) / 2;
    serien.forEach((r, si) => {
      const wert = r.werte[i] || 0;
      const h = (wert / max) * hoehe;
      const x = startX + si * (bB + 2);
      const pfad = mk("path", { class: "mark", d: balkenPfad(x, oben + hoehe - h, bB, h), fill: serienFarbe(si) });
      svg.appendChild(pfad);
      wolkeBinden(svg, pfad, () =>
        `<b>${esc(kat)}</b>` + serien.map((s, k) => zeile(serienFarbe(k), s.name, kurz(s.werte[i] || 0) + einheit)).join(""));
    });
    const t = mk("text", { class: "achsentext", x: links + gruppe * i + gruppe / 2, y: oben + hoehe + 17, "text-anchor": "middle" });
    t.textContent = kat;
    svg.appendChild(t);
  });
  return svg;
}

/* ---------- Linien mit Fadenkreuz ---------- */
export function linien(ziel, opt) {
  const { punkte, serien, einheit = "", nulllinie = false } = opt;
  const B = 720, H = 230, links = 44, rechts = 10, oben = 12, unten = 28;
  const breite = B - links - rechts, hoehe = H - oben - unten;
  const alle = serien.flatMap((s) => s.werte).filter((v) => v != null);
  const max = Math.max(1e-9, ...alle);
  const min = nulllinie ? Math.min(0, ...alle) : 0;
  const spanne = max - min || 1;
  const svg = huelle(ziel, B, H);
  svg.setAttribute("aria-label", opt.titel || "Liniendiagramm");

  const y = (w) => oben + hoehe - ((w - min) / spanne) * hoehe;
  const x = (i) => links + (punkte.length === 1 ? breite / 2 : (breite * i) / (punkte.length - 1));

  for (let i = 0; i <= 4; i++) {
    const wert = min + (spanne / 4) * i;
    const yy = y(wert);
    svg.appendChild(mk("line", { class: "gitterlinie", x1: links, x2: links + breite, y1: yy, y2: yy }));
    svg.appendChild(mk("text", { class: "achsentext", x: links - 8, y: yy + 3.5, "text-anchor": "end" })).textContent = kurz(wert) + einheit;
  }
  if (nulllinie && min < 0)
    svg.appendChild(mk("line", { class: "achsenlinie", x1: links, x2: links + breite, y1: y(0), y2: y(0) }));

  serien.forEach((r, si) => {
    const d = r.werte.map((w, i) => (i ? "L" : "M") + x(i) + "," + y(w ?? 0)).join(" ");
    svg.appendChild(mk("path", { d, fill: "none", stroke: serienFarbe(si), "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
  });

  /* Fadenkreuz-Ebene: eine unsichtbare Fläche fängt den Zeiger, statt jeden Punkt einzeln. */
  const marke = mk("line", { class: "achsenlinie", y1: oben, y2: oben + hoehe, opacity: 0 });
  svg.appendChild(marke);
  const koepfe = serien.map((_, si) =>
    svg.appendChild(mk("circle", { r: 4.5, fill: serienFarbe(si), stroke: "var(--paper)", "stroke-width": 2, opacity: 0 })));

  const flaeche = mk("rect", { x: links, y: oben, width: breite, height: hoehe, fill: "transparent" });
  svg.appendChild(flaeche);
  flaeche.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    const rel = ((e.clientX - box.left) / box.width) * B;
    const i = Math.max(0, Math.min(punkte.length - 1, Math.round(((rel - links) / breite) * (punkte.length - 1))));
    marke.setAttribute("x1", x(i)); marke.setAttribute("x2", x(i)); marke.setAttribute("opacity", 1);
    koepfe.forEach((k, si) => {
      k.setAttribute("cx", x(i)); k.setAttribute("cy", y(serien[si].werte[i] ?? 0)); k.setAttribute("opacity", 1);
    });
    wolkeZeigen(
      box.left + (x(i) / B) * box.width,
      box.top + (oben / H) * box.height,
      `<b>${esc(punkte[i])}</b>` + serien.map((s, k) => zeile(serienFarbe(k), s.name, kurz(s.werte[i] ?? 0) + einheit)).join("")
    );
  });
  flaeche.addEventListener("pointerleave", () => {
    marke.setAttribute("opacity", 0);
    koepfe.forEach((k) => k.setAttribute("opacity", 0));
    wolkeWeg();
  });
  return svg;
}

/* ---------- Aktivitätskarte ---------- */
const RAMPE = ["var(--ramp0)", "var(--ramp1)", "var(--ramp2)", "var(--ramp3)", "var(--ramp4)", "var(--ramp5)", "var(--ramp6)", "var(--ramp7)"];

export function aktivitaetskarte(ziel, { raster, tageKurz }) {
  const B = 720, zellH = 22, links = 30, oben = 18;
  const H = oben + zellH * 7 + 8;
  const zellB = (B - links - 8) / 24;
  const max = Math.max(1, ...raster.flat());
  const svg = huelle(ziel, B, H);
  svg.setAttribute("aria-label", "Aktivität nach Wochentag und Uhrzeit");

  for (let s = 0; s < 24; s += 3) {
    const t = mk("text", { class: "achsentext", x: links + zellB * (s + 0.5), y: 11, "text-anchor": "middle" });
    t.textContent = String(s).padStart(2, "0");
    svg.appendChild(t);
  }
  raster.forEach((reihe, r) => {
    const t = mk("text", { class: "achsentext", x: links - 7, y: oben + zellH * r + 15, "text-anchor": "end" });
    t.textContent = tageKurz[r];
    svg.appendChild(t);

    reihe.forEach((wert, s) => {
      const stufe = wert === 0 ? 0 : Math.min(7, 1 + Math.floor((wert / max) * 6.99));
      const z = mk("rect", {
        class: "mark", x: links + zellB * s + 1, y: oben + zellH * r + 1,
        width: zellB - 2, height: zellH - 2, rx: 3, fill: RAMPE[stufe],
      });
      svg.appendChild(z);
      wolkeBinden(svg, z, () =>
        `<b>${tageKurz[r]}, ${String(s).padStart(2, "0")}:00</b>` + zeile(null, "Nachrichten", kurz(wert)));
    });
  });
  return svg;
}

/** Legende für die Aktivitätskarte — eine Rampe ohne Maßstab ist Dekoration. */
export function rampenLegende(max) {
  return `<div class="legende" style="align-items:center;gap:7px">
    <span class="marker" style="color:var(--muted)">0</span>
    ${RAMPE.map((f) => `<i style="background:${f};width:17px;height:9px;border-radius:2px;display:inline-block"></i>`).join("")}
    <span class="marker" style="color:var(--muted)">${max}</span>
    <span class="marker" style="color:var(--muted);margin-left:4px">Nachrichten pro Stunde-und-Wochentag</span>
  </div>`;
}

/* ---------- 100%-Anteilsbalken ---------- */
export function anteilsbalken(ziel, { teile, einheit = "" }) {
  const B = 720, H = 44, hoehe = 26;
  const summe = teile.reduce((s, t) => s + t.wert, 0) || 1;
  const svg = huelle(ziel, B, H);
  svg.setAttribute("aria-label", "Verteilung");
  let x = 0;
  teile.forEach((t, i) => {
    const b = (t.wert / summe) * B;
    const luecke = i > 0 ? 2 : 0;
    const r = mk("rect", {
      class: "mark", x: x + luecke, y: 0, width: Math.max(0, b - luecke), height: hoehe,
      rx: 4, fill: serienFarbe(i),
    });
    svg.appendChild(r);
    wolkeBinden(svg, r, () => `<b>${esc(t.name)}</b>` + zeile(serienFarbe(i), "Anteil", Math.round((t.wert / summe) * 100) + " %") + zeile(null, "Absolut", kurz(t.wert) + einheit));
    /* Direktbeschriftung: bei nur zwei Serien liest man das lieber am Balken ab als in der Legende. */
    if (b > 62) {
      const txt = mk("text", { class: "wertlabel", x: x + b / 2, y: hoehe + 15, "text-anchor": "middle" });
      txt.textContent = `${t.name} · ${Math.round((t.wert / summe) * 100)} %`;
      svg.appendChild(txt);
    }
    x += b;
  });
  return svg;
}

/** Legende: bei zwei oder mehr Serien immer vorhanden, Identität nie nur über Farbe. */
export function legende(namen) {
  return `<div class="legende">${namen.map((n, i) =>
    `<span class="marker"><i style="background:${serienFarbe(i)}"></i>${esc(n)}</span>`).join("")}</div>`;
}
