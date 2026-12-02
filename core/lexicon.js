/* Wortlisten und Muster. Deutsch zuerst, Englisch mitgedacht — die meisten
   Chats sind gemischt. Alles hier ist bewusst konservativ: lieber ein Muster
   weniger erkennen als einen Menschen falsch etikettieren. */

export const STOPP = new Set(
  ("der die das ich du er sie es wir ihr und oder aber ist bin bist sind war warst waren haben hat habe hast hatte hatten " +
   "ein eine einen einem einer eines nicht auch noch schon nur so wie was wer wo wann mal ja nein ok okay ne nee doch " +
   "mir mich dir dich uns euch dem den des zu zum zur in im an am auf aus bei mit von vor für über unter nach dass wenn " +
   "weil dann da denn wird werden wurde wollte will kann kannst könnte muss musst machen mach gemacht gehen geht gut " +
   "mehr sehr etwas immer wieder eigentlich halt eben ganz bisschen heute morgen gestern jetzt hier dort " +
   "the a an and or but is are was were i you he she it we they to of in on at for with my your me him her this that " +
   "be have has had do does did not no yes just so very there here now then them our their about would could should").split(" ")
);

/* --- Nachrichten-Typen aus dem Export --- */
export const MEDIEN = /(medien ausgeschlossen|media omitted|image omitted|video omitted|audio omitted|sticker omitted|gif omitted|document omitted|bild weggelassen|video weggelassen|audio weggelassen|sticker weggelassen|gif weggelassen|dokument weggelassen|angehängt:|attached:)/i;
export const SPRACHNACHRICHT = /(audio omitted|audio weggelassen|ptt-|sprachnachricht|voice message)/i;
export const GELOESCHT = /(nachricht wurde gelöscht|message was deleted|du hast diese nachricht gelöscht|this message was deleted)/i;
export const SYSTEM = /(ende-zu-ende-verschlüsselt|end-to-end encrypted|sicherheitsnummer|security code changed|hat die gruppe|created group|wurde hinzugefügt|hat .* hinzugefügt|verpasste[rn]? (sprach|video)anruf|missed (voice|video) call|hat den betreff|changed the subject|hat diese nachricht angepinnt|pinned a message|nachrichten und anrufe sind|messages and calls are)/i;

/* --- Inhaltliche Marker --- */
export const FRAGE = /\?/;
export const FLIRT = /(hübsch|süß|schön|sexy|vermisse|freu mich|freue mich|denk an dich|denke an dich|magst du|mag dich|kuss|küssen|schatz|😘|😍|🥰|❤️|😉|💕|🔥|😏)/i;
export const VORWURF = /(du immer|du nie|immer machst du|nie machst du|typisch (für )?dich|schon wieder|vergiss es|ist doch egal|mach was du willst|keine lust mehr|von mir aus|danke auch|lass es einfach|wie immer|du hast schon wieder|ständig)/i;
export const GROB = /(scheiß|kacke|arsch|idiot|blöd|dumm|halt die|fuck|shit|verpiss|nervst|nervig|dämlich|spinnst)/i;
export const LACHER = /(h[ae]h[ae]|hihi|lol|lmao|rofl|xd|😂|🤣|😅|😆)/i;
export const SORRY = /(sorry|sry|tut mir leid|entschuldig|mein fehler|verzeih)/i;
export const DANK = /(danke|dankeschön|thx|thanks|lieb von dir|nett von dir)/i;
export const ZUSAGE = /(klar|gerne|mach ich|bin dabei|passt|abgemacht|sehr gern|auf jeden)/i;
export const ABSAGE = /(kann nicht|schaff ich nicht|keine zeit|geht nicht|muss absagen|klappt nicht|leider nicht|ein andermal)/i;
export const PLANUNG = /(treffen|wann passt|hast du zeit|lass uns|wollen wir|termin|uhrzeit|bist du (da|frei)|kommst du)/i;
export const ICH_BEZUG = /\b(ich|mir|mich|mein|meine|meinem|meiner)\b/gi;
export const DU_BEZUG = /\b(du|dir|dich|dein|deine|deinem|deiner)\b/gi;

/* Gefühlswörter für den Stimmungsverlauf. Bewusst klein und eindeutig:
   ein Lexikon erkennt keine Ironie, also nehmen wir nur klare Fälle. */
export const POSITIV = new Set(
  ("liebe lieb schön toll super klasse freude freue freut glücklich glück dank danke herzlich gern gerne " +
   "perfekt großartig wunderbar spaß lachen lustig cool geil mega stolz vermisse kuss umarmung schatz " +
   "love happy great thanks thank nice awesome perfect fun glad wonderful sweet cute proud").split(" ")
);
export const NEGATIV = new Set(
  ("hass hasse traurig trauer wut wütend sauer genervt enttäuscht enttäuschung schlecht schlimm mies " +
   "streit problem sorge angst müde erschöpft egal sinnlos schade weinen verletzt allein einsam " +
   "sad angry hate tired upset hurt lonely annoyed disappointed awful terrible worried stressed").split(" ")
);

export const EMOJI = /\p{Extended_Pictographic}/gu;
