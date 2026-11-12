/**
 * Đổi tên font nhúng trong PDF (PostScript name, vd. "ABCDEF+TimesNewRomanPS-BoldItalicMT")
 * thành tên font Word hiểu được ("Times New Roman") cùng kiểu đậm/nghiêng.
 */

export type FontStyle = { family: string; bold: boolean; italic: boolean };

/** Tên PostScript (đã bỏ tiền tố subset và hậu tố kiểu chữ) → tên font Windows/Office. */
const KNOWN_FAMILIES: Record<string, string> = {
  timesnewroman: "Times New Roman",
  timesnewromanps: "Times New Roman",
  times: "Times New Roman",
  timesroman: "Times New Roman",
  tinos: "Times New Roman",
  liberationserif: "Times New Roman",
  arial: "Arial",
  arialmt: "Arial",
  helvetica: "Arial",
  helveticaneue: "Arial",
  arimo: "Arial",
  liberationsans: "Arial",
  arialnarrow: "Arial Narrow",
  arialunicodems: "Arial Unicode MS",
  courier: "Courier New",
  couriernew: "Courier New",
  couriernewps: "Courier New",
  cousine: "Courier New",
  liberationmono: "Courier New",
  calibri: "Calibri",
  carlito: "Calibri",
  calibrilight: "Calibri Light",
  cambria: "Cambria",
  cambriamath: "Cambria Math",
  caladea: "Cambria",
  candara: "Candara",
  consolas: "Consolas",
  constantia: "Constantia",
  corbel: "Corbel",
  georgia: "Georgia",
  garamond: "Garamond",
  bookantiqua: "Book Antiqua",
  palatino: "Palatino Linotype",
  palatinolinotype: "Palatino Linotype",
  tahoma: "Tahoma",
  verdana: "Verdana",
  trebuchetms: "Trebuchet MS",
  segoeui: "Segoe UI",
  segoeuisemibold: "Segoe UI Semibold",
  segoeuisymbol: "Segoe UI Symbol",
  segoeuiemoji: "Segoe UI Emoji",
  century: "Century",
  centurygothic: "Century Gothic",
  franklingothic: "Franklin Gothic Book",
  gillsans: "Gill Sans MT",
  gillsansmt: "Gill Sans MT",
  lucidaconsole: "Lucida Console",
  lucidasans: "Lucida Sans",
  lucidasansunicode: "Lucida Sans Unicode",
  microsoftsansserif: "Microsoft Sans Serif",
  msgothic: "MS Gothic",
  mspgothic: "MS PGothic",
  msmincho: "MS Mincho",
  simsun: "SimSun",
  simhei: "SimHei",
  mingliu: "MingLiU",
  malgungothic: "Malgun Gothic",
  symbol: "Symbol",
  symbolmt: "Symbol",
  wingdings: "Wingdings",
  wingdingsregular: "Wingdings",
  zapfdingbats: "Wingdings",
  webdings: "Webdings",
  impact: "Impact",
  comicsansms: "Comic Sans MS",
  roboto: "Roboto",
  robotocondensed: "Roboto Condensed",
  opensans: "Open Sans",
  lato: "Lato",
  montserrat: "Montserrat",
  sourcesanspro: "Source Sans Pro",
  notosans: "Noto Sans",
  notoserif: "Noto Serif",
  inter: "Inter",
  dejavusans: "DejaVu Sans",
  dejavuserif: "DejaVu Serif",
  // Font VNI / TCVN3 hay gặp trong văn bản hành chính Việt Nam
  vntime: ".VnTime",
  vntimeh: ".VnTimeH",
  vnarial: ".VnArial",
  vnitimes: "VNI-Times",
};

const STYLE_TOKENS = /(?:[-_,\s]?)(bold|black|heavy|extrabold|ultrabold|semibold|demibold|demi|medium|light|extralight|ultralight|thin|book|regular|roman|normal|italic|oblique|inclined|condensed|cond|narrow|mt|ps|psmt|std|pro|lt|it|bd|bi|bdit|w\d+)$/i;

function stripSubsetPrefix(name: string) {
  return name.replace(/^[A-Z]{6}\+/, "");
}

function normalizeKey(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** "SegoeUI" → "Segoe UI", "OpenSans" → "Open Sans" */
function splitCamel(name: string) {
  return name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveFont(rawName: string | undefined, flags: { bold?: boolean; italic?: boolean; black?: boolean; serif?: boolean; monospace?: boolean } = {}): FontStyle {
  const name = stripSubsetPrefix(rawName ?? "").trim();
  const lower = name.toLowerCase();
  const bold = !!(flags.bold || flags.black || /bold|black|heavy|semibold|demibold|[-,]bd\b|bdit/i.test(lower));
  const italic = !!(flags.italic || /italic|oblique|inclined|[-,]it$|bdit|[-,]bi$/i.test(lower));

  // Bỏ dần các hậu tố kiểu chữ ("TimesNewRomanPS-BoldItalicMT" → "TimesNewRomanPS" → "TimesNewRoman"),
  // dừng ngay khi tra được tên trong bảng.
  let candidate = name.split(",")[0];
  for (let i = 0; i < 8; i += 1) {
    const known = KNOWN_FAMILIES[normalizeKey(candidate)];
    if (known) return { family: known, bold, italic };
    const next = candidate.replace(STYLE_TOKENS, "").replace(/[-_\s]+$/, "");
    if (next === candidate || next.length < 2) break;
    candidate = next;
  }

  // Font lạ: họ font là phần trước dấu "-" trong tên PostScript ("MyriadPro-Regular" → "Myriad Pro").
  const base = (name.includes("-") ? name.split("-")[0] : candidate).replace(/(PSMT|MT|PS)$/, "");
  if (!base || /^(f\d+|t\d+|font\d*|g_d\d+.*|cid.*)$/i.test(base)) {
    // Font không có tên (thường gặp ở PDF sinh tự động): đoán theo loại font.
    return { family: flags.monospace ? "Courier New" : flags.serif === false ? "Arial" : "Times New Roman", bold, italic };
  }

  return { family: splitCamel(base), bold, italic };
}
