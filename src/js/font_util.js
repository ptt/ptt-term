/**
 * Parses a CSS font-family string into an array of clean font names.
 * Supports single-quoted, double-quoted, and unquoted font names.
 *
 * @param {string} fontFaceStr - e.g. "MingLiu, 'Noto Sans Mono CJK TC', monospace"
 * @returns {string[]} Array of font family names
 */
export function parseFontList(fontFaceStr) {
  if (!fontFaceStr || typeof fontFaceStr !== "string") {
    return [];
  }
  const result = [];
  const regex = /\s*(?:['"]([^'"]+)['"]|([^,]+))\s*(?:,|$)/g;
  let match;
  while ((match = regex.exec(fontFaceStr)) !== null) {
    const font = (match[1] !== undefined ? match[1] : match[2] || "").trim();
    if (font) {
      result.push(font);
    }
  }
  return result;
}

/**
 * Serializes an array of font names into a valid CSS font-family string.
 * Quotes font names that are not plain CSS identifiers.
 *
 * @param {string[]} fontList - e.g. ["MingLiu", "Noto Sans Mono CJK TC", "monospace"]
 * @returns {string} e.g. "MingLiu, 'Noto Sans Mono CJK TC', monospace"
 */
export function serializeFontList(fontList) {
  if (!Array.isArray(fontList)) {
    return "";
  }
  return fontList
    .map((f) => {
      const trimmed = (f || "").trim();
      if (!trimmed) return "";
      if (
        (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
        (trimmed.startsWith('"') && trimmed.endsWith('"'))
      ) {
        return trimmed;
      }
      // Names like "jf-openhuninn-2.1" are invalid CSS unless quoted.
      if (!/^-?[a-z_\u0080-\uffff][\w\u0080-\uffff-]*$/i.test(trimmed)) {
        return `'${trimmed}'`;
      }
      return trimmed;
    })
    .filter(Boolean)
    .join(", ");
}

export const DEFAULT_CJK_FALLBACK = [
  "Microsoft JhengHei",
  "PingFang TC",
  "Noto Sans Mono CJK TC",
  "Noto Sans CJK TC",
  "Noto Sans TC",
  "Heiti TC",
  "MingLiu",
  "monospace",
];

export const APPLE_CJK_FALLBACK = [
  "PingFang TC",
  "Heiti TC",
  "Noto Sans Mono CJK TC",
  "Noto Sans CJK TC",
  "Noto Sans TC",
  "Microsoft JhengHei",
  "MingLiu",
  "monospace",
];

export const LINUX_CJK_FALLBACK = [
  "Noto Sans Mono CJK TC",
  "Noto Sans CJK TC",
  "Noto Sans TC",
  "Source Han Sans TC",
  "Microsoft JhengHei",
  "PingFang TC",
  "Heiti TC",
  "MingLiu",
  "monospace",
];

export function detectFontPlatform(
  nav = typeof navigator !== "undefined" ? navigator : null,
) {
  if (!nav) return "default";
  const info = `${nav.platform || ""} ${nav.userAgent || ""}`;
  if (/Mac|iPhone|iPad|iPod/i.test(info)) return "apple";
  if (/Win/i.test(info)) return "windows";
  return "linux";
}

export function getDefaultCjkFallback(nav) {
  const plat = detectFontPlatform(nav);
  if (plat === "apple") return APPLE_CJK_FALLBACK;
  if (plat === "linux") return LINUX_CJK_FALLBACK;
  return DEFAULT_CJK_FALLBACK;
}

/**
 * Returns the first available concrete CJK font name from the platform's
 * default CJK fallback chain, or null if running headless or none are installed.
 */
export function getAutoCjkFontName(customCanvas, nav) {
  if (!customCanvas && (typeof document === "undefined" || !document.createElement)) {
    return null;
  }
  const candidates = getDefaultCjkFallback(nav).filter((f) => f !== "monospace");
  const available = filterAvailableFonts(candidates, customCanvas);
  return available.length > 0 ? available[0] : null;
}

export const CJK_FONT_PRESETS = [
  { name: "Microsoft JhengHei", style: "sans-serif" },
  { name: "PingFang TC", style: "sans-serif" },
  { name: "Heiti TC", style: "sans-serif" },
  { name: "Noto Sans Mono CJK TC", style: "sans-serif" },
  { name: "Noto Sans CJK TC", style: "sans-serif" },
  { name: "Noto Sans TC", style: "sans-serif" },
  { name: "Source Han Sans TC", style: "sans-serif" },
  { name: "Sarasa Mono TC", style: "sans-serif" },
  { name: "BiauKaiTC", style: "serif" },
  { name: "BiauKai", style: "serif" },
  { name: "Kaiti TC", style: "serif" },
  { name: "DFKai-SB", style: "serif" },
  { name: "Songti TC", style: "serif" },
  { name: "Noto Serif CJK TC", style: "serif" },
  { name: "Noto Serif TC", style: "serif" },
  { name: "LiHei Pro", style: "sans-serif" },
  { name: "LiSong Pro", style: "serif" },
  { name: "MingLiu", style: "serif" },
  { name: "PMingLiU", style: "serif" },
];

export const PRESET_CJK_FONTS = CJK_FONT_PRESETS.map((f) => f.name);

const MINGLIU_FONT = "MingLiu";

/**
 * Slot values for the Sans-Serif / Serif buttons, or null unless both
 * MingLiu and a preset sans font are installed.
 */
export function getFontStyleSlots({
  checkFontAvailable = isFontAvailable,
  nav,
} = {}) {
  if (!checkFontAvailable(MINGLIU_FONT)) return null;
  const sansFonts = CJK_FONT_PRESETS.filter(
    (f) => f.style === "sans-serif" && checkFontAvailable(f.name),
  ).map((f) => f.name);
  if (sansFonts.length === 0) return null;

  // "" (auto) only reaches a sans font if the fallback chain has one installed.
  const autoIsSans = getDefaultCjkFallback(nav).some((f) =>
    sansFonts.includes(f),
  );
  return {
    sans: {
      fontCjk: autoIsSans ? "" : sansFonts[0],
      fontAscii: "Sarasa TWBBS",
      fontSymbol: SYMBOL_FONT,
    },
    serif: { fontCjk: MINGLIU_FONT, fontAscii: "", fontSymbol: SYMBOL_FONT },
  };
}

export const PRESET_ASCII_FONTS = [
  "PieTTY BBS Mono",
  "Sarasa TWBBS",
  "Sarasa Mono TC",
  "Iosevka",
  "Cascadia Code",
  "Cascadia Mono",
  "Consolas",
  "Menlo",
  "Monaco",
  "SF Mono",
  "Andale Mono",
  "Courier New",
  "Fira Code",
  "JetBrains Mono",
  "IBM Plex Mono",
  "Roboto Mono",
  "Hack",
  "Ubuntu Mono",
  "DejaVu Sans Mono",
  "Liberation Mono",
  "Source Code Pro",
  "monospace",
];

export const SYMBOL_FONT = "PieTTY TWBBS Symbols";

export const SYMBOL_FONT_OPTIONS = [SYMBOL_FONT, "none"];

export const WELL_KNOWN_ZH_TW_FONT_NAMES = {
  // Bundled
  [SYMBOL_FONT.toLowerCase()]: "PieTTY台灣BBS符號",

  // Windows built-in
  "microsoft jhenghei": "微軟正黑體",
  "microsoft jhenghei ui": "微軟正黑體 UI",
  mingliu: "細明體",
  "mingliu-extb": "細明體-ExtB",
  mingliu_hkscs: "細明體_HKSCS",
  "mingliu_hkscs-extb": "細明體_HKSCS-ExtB",
  pmingliu: "新細明體",
  "pmingliu-extb": "新細明體-ExtB",
  "dfkai-sb": "標楷體",
  "microsoft yahei": "微軟雅黑體",
  "microsoft yahei ui": "微軟雅黑體 UI",
  simsun: "中易宋體",
  nsimsun: "新宋體",
  simhei: "中易黑體",
  kaiti: "楷體",
  fangsong: "仿宋體",

  // Apple macOS / iOS built-in
  "pingfang tc": "蘋方-繁",
  "pingfang sc": "蘋方-簡",
  "pingfang hk": "蘋方-港",
  "heiti tc": "黑體-繁",
  "heiti sc": "黑體-簡",
  stheiti: "華文黑體",
  stheititc: "黑體-繁",
  biaukaitc: "標楷體-繁",
  biaukai: "標楷體",
  biaukaihk: "標楷體-港",
  "kaiti tc": "楷體-繁",
  "kaiti sc": "楷體-簡",
  "songti tc": "宋體-繁",
  "songti sc": "宋體-簡",
  "lihei pro": "儷黑 Pro",
  "lisong pro": "儷宋 Pro",
  "apple ligothic": "蘋果儷中黑",
  "apple lisung": "蘋果儷細宋",
  "yuanti tc": "圓體-繁",
  "yuanti sc": "圓體-簡",
  "lantinghei tc": "蘭亭黑-繁",
  "lantinghei sc": "蘭亭黑-簡",
  stsong: "華文宋體",
  stkaiti: "華文楷體",
  stfangsong: "華文仿宋",
  "xingkai tc": "行楷-繁",
  "wawati tc": "娃娃體-繁",
  "weibei tc": "魏碑-繁",
  "baoli tc": "報隸-繁",
  "hannotate tc": "手札體-繁",
  "hanzipen tc": "翩翩體-繁",
  "hiragino sans cns": "冬青黑體繁體中文",
  "hiragino sans gb": "冬青黑體簡體中文",

  // Google Noto / Adobe Source Han
  "noto sans mono cjk tc": "Noto 思源等寬黑體",
  "noto sans cjk tc": "Noto 思源黑體 CJK",
  "noto sans tc": "Noto 思源黑體",
  "noto serif cjk tc": "Noto 思源宋體 CJK",
  "noto serif tc": "Noto 思源宋體",
  "source han sans tc": "思源黑體",
  "source han sans tw": "思源黑體 TW",
  "source han serif tc": "思源宋體",
  "source han serif tw": "思源宋體 TW",
  "source han mono tc": "思源等寬",

  // Sarasa / Linux / Open-source TC fonts
  "sarasa mono tc": "等距更紗黑體 TC",
  "sarasa fixed tc": "等寬更紗黑體 TC",
  "sarasa gothic tc": "更紗黑體 TC",
  "sarasa term tc": "更紗終端黑體 TC",
  "ar pl uming tw": "文鼎 PL 細上海宋",
  "ar pl ukai tw": "文鼎 PL 中楷",
  "wenquanyi micro hei": "文泉驛微米黑",
  "wenquanyi micro hei mono": "文泉驛等寬微米黑",
  "wenquanyi zen hei": "文泉驛正黑",
  "wenquanyi zen hei mono": "文泉驛等寬正黑",
  "taipei sans tc beta": "台北黑體",
  iansui: "芫荽",
  "lxgw wenkai tc": "霞鶩文楷 TC",
  "lxgw wenkai mono tc": "霞鶩文楷等寬 TC",
  "chiron hei hk": "昭源黑體",
  "chiron sung hk": "昭源宋體",
  "gensenrounded tw": "源泉圓體",
  "gensenrounded2 tw": "源泉圓體",
  "genyogothic tw": "源樣黑體",
  "genyogothic2 tw": "源樣黑體",
  "genyomin tw": "源樣明體",
  "genyomin2 tw": "源樣明體",
  genjyuugothic: "源柔黑體",
  "tw-kai": "全字庫正楷體",
  "tw-sung": "全字庫正宋體",

  // Generic CSS family
  monospace: "系統等寬字型",
};

function hasNonAscii(str) {
  return typeof str === "string" && /[^\x00-\x7f]/.test(str);
}

/**
 * Resolves a localized display name for a font family in the active locale.
 * Prefers SFNT zh-TW name from scanned local fonts, then well-known map, then
 * SFNT zh-CN name, falling back to the canonical family name.
 */
export function getLocalizedFontName(
  fontName,
  { locale = "", localFontNames = null } = {},
) {
  if (!fontName || typeof fontName !== "string") return "";
  const trimmed = fontName.trim().replace(/^['"]|['"]$/g, "");
  if (!trimmed) return "";

  let rawLocale = locale;
  if (!rawLocale && typeof document !== "undefined" && document.documentElement?.lang) {
    rawLocale = document.documentElement.lang;
  }
  const normLocale = String(rawLocale || "").toLowerCase().replace("-", "_");
  if (!normLocale.startsWith("zh")) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  const localEntry =
    localFontNames instanceof Map
      ? localFontNames.get(lower)
      : localFontNames && typeof localFontNames === "object"
        ? localFontNames[lower]
        : null;

  if (localEntry?.zhTw && hasNonAscii(localEntry.zhTw)) {
    return localEntry.zhTw;
  }
  if (WELL_KNOWN_ZH_TW_FONT_NAMES[lower]) {
    return WELL_KNOWN_ZH_TW_FONT_NAMES[lower];
  }
  if (localEntry?.zhCn && hasNonAscii(localEntry.zhCn)) {
    return localEntry.zhCn;
  }
  return trimmed;
}

/**
 * Builds a canonical-name -> display-label map for a dropdown, disambiguating
 * collisions (e.g. two installed fonts sharing "標楷體") with "(canonical)".
 */
export function formatFontOptionLabels(fontList, options = {}) {
  const labels = new Map();
  if (!Array.isArray(fontList) || fontList.length === 0) return labels;

  const counts = new Map();
  for (const f of fontList) {
    if (!f || labels.has(f)) continue;
    const label = getLocalizedFontName(f, options);
    labels.set(f, label);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  for (const [f, label] of labels.entries()) {
    if (counts.get(label) > 1 && label.toLowerCase() !== f.toLowerCase()) {
      labels.set(f, `${label} (${f})`);
    }
  }
  return labels;
}

/**
 * Curated preset fonts popular for terminal rendering.
 */
export const PRESET_FONTS = [
  "PieTTY BBS Mono",
  "Sarasa TWBBS",
  "Microsoft JhengHei",
  "PingFang TC",
  "Noto Sans Mono CJK TC",
  "Noto Sans CJK TC",
  "Heiti TC",
  "MingLiu",
  "PMingLiU",
  "DFKai-SB",
  "BiauKaiTC",
  "Kaiti TC",
  "Sarasa Mono TC",
  "Iosevka",
  "Cascadia Code",
  "Consolas",
  "Menlo",
  "Monaco",
  "SF Mono",
  "Courier New",
  "Fira Code",
  "JetBrains Mono",
  "Ubuntu Mono",
  "DejaVu Sans Mono",
  "Liberation Mono",
  "Source Code Pro",
  "monospace",
];

export const BBS_SYMBOL_FONTS = new Set([
  "sarasa twbbs",
  "pietty bbs mono",
  SYMBOL_FONT.toLowerCase(),
]);

export function isBbsSymbolFont(fontName) {
  if (!fontName || typeof fontName !== "string") return false;
  return BBS_SYMBOL_FONTS.has(fontName.trim().replace(/^['"]|['"]$/g, "").toLowerCase());
}

/**
 * Returns true if a Unicode code point (of a wide/DBCS character) belongs to
 * the Taiwan BBS symbol ranges covered by PieTTY TWBBS Symbols.
 */
export function isBbsSymbolCodePoint(cp) {
  return (
    (cp >= 0x00a1 && cp <= 0x04ff) ||
    (cp >= 0x2010 && cp <= 0x27bf) ||
    (cp >= 0x3000 && cp <= 0x303f) ||
    (cp >= 0x3200 && cp <= 0x33ff) ||
    (cp >= 0xfe30 && cp <= 0xff9f) ||
    (cp >= 0xffe0 && cp <= 0xffe6)
  );
}

export function isBbsSymbolChar(str) {
  if (!str || typeof str !== "string") return false;
  const cp = str.codePointAt(0);
  return cp !== undefined && isBbsSymbolCodePoint(cp);
}

const KNOWN_LATIN_MONO_FONTS = new Set([
  "iosevka",
  "cascadia code",
  "cascadia mono",
  "consolas",
  "menlo",
  "monaco",
  "sf mono",
  "courier",
  "courier new",
  "fira code",
  "jetbrains mono",
  "ubuntu mono",
  "dejavu sans mono",
  "liberation mono",
  "source code pro",
  "monospace",
  "sans-serif",
  "serif",
  "system-ui",
]);

function dedupeFontStack(list) {
  const result = [];
  const seen = new Set();
  for (const raw of list) {
    const f = (raw || "").trim().replace(/^['"]|['"]$/g, "");
    if (!f) continue;
    const key = f.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(f);
    }
  }
  return result;
}

/**
 * Resolves the 3 font slots (CJK, ASCII, BBS Symbol) into CSS font-family
 * strings for Canvas and DOM rendering, plus a combined legacy fontFace stack.
 */
export function resolveFontStacks({
  fontCjk = "",
  fontAscii = "PieTTY BBS Mono",
  fontSymbol = SYMBOL_FONT,
  nav,
} = {}) {
  const cjk = (fontCjk || "").trim();
  const ascii = (fontAscii || "").trim();
  const sym = SYMBOL_FONT_OPTIONS.includes(fontSymbol)
    ? fontSymbol
    : SYMBOL_FONT;

  const cjkList = dedupeFontStack([cjk, ...getDefaultCjkFallback(nav)]);
  const asciiList = ascii ? dedupeFontStack([ascii, ...cjkList]) : cjkList;
  const symbolList =
    sym !== "none" ? dedupeFontStack([sym, ...cjkList]) : cjkList;

  const combinedList = dedupeFontStack([
    ...(ascii ? [ascii] : []),
    ...(sym !== "none" ? [sym] : []),
    ...cjkList,
  ]);

  return {
    cjkFont: serializeFontList(cjkList),
    asciiFont: serializeFontList(asciiList),
    symbolFont: serializeFontList(symbolList),
    fontFace: serializeFontList(combinedList),
  };
}

/**
 * Extracts { fontCjk, fontAscii, fontSymbol } from a legacy flat fontFace stack.
 */
export function extractFontSlotsFromFontFace(fontFace) {
  const list = parseFontList(fontFace);
  if (list.length === 0) {
    return {
      fontCjk: "",
      fontAscii: "PieTTY BBS Mono",
      fontSymbol: SYMBOL_FONT,
    };
  }

  const fontSymbol = list.some(
    (f) => isBbsSymbolFont(f) || f.toLowerCase() === "symmingliu",
  )
    ? SYMBOL_FONT
    : "none";

  const first = list.find((f) => f !== SYMBOL_FONT) || "";
  const firstLower = first.toLowerCase();
  const fontAscii =
    firstLower === "symmingliu"
      ? "PieTTY BBS Mono"
      : isBbsSymbolFont(first) ||
          KNOWN_LATIN_MONO_FONTS.has(firstLower) ||
          firstLower === "sarasa mono tc"
        ? first
        : "";

  let fontCjk = "";
  const nonSymbolNonLatin = list.filter((f) => {
    const l = f.toLowerCase();
    return (
      l !== "symmingliu" && !isBbsSymbolFont(f) && !KNOWN_LATIN_MONO_FONTS.has(l)
    );
  });
  if (nonSymbolNonLatin.length > 0) {
    // Check if the remaining CJK chain is just the built-in default stack -> "" (auto)
    const defaultChain = [
      "microsoft jhenghei",
      "pingfang tc",
      "noto sans mono cjk tc",
      "noto sans cjk tc",
      "mingliu",
    ];
    const isBuiltInDefault =
      nonSymbolNonLatin.length >= 2 &&
      nonSymbolNonLatin[0].toLowerCase() === "microsoft jhenghei" &&
      nonSymbolNonLatin.every((f) => defaultChain.includes(f.toLowerCase()));
    if (!isBuiltInDefault) {
      fontCjk = nonSymbolNonLatin[0];
    }
  }

  return { fontCjk, fontAscii, fontSymbol };
}

/**
 * Resets slots whose font is missing on this device to the defaults. Slots that
 * followed a missing CJK font are reset too, as they have nothing to follow.
 */
export function resetMissingFontSlots(
  { fontCjk, fontAscii, fontSymbol },
  defaults,
  { checkFontAvailable = isFontAvailable } = {},
) {
  const isMissing = (font) => Boolean(font) && !checkFontAvailable(font);
  const cjkMissing = isMissing(fontCjk);
  return {
    fontCjk: cjkMissing ? defaults.fontCjk : fontCjk,
    fontAscii:
      isMissing(fontAscii) || (cjkMissing && !fontAscii)
        ? defaults.fontAscii
        : fontAscii,
    fontSymbol:
      cjkMissing && fontSymbol === "none" ? defaults.fontSymbol : fontSymbol,
  };
}

/** SymMingLiu is no longer bundled; the symbol font takes its place. */
export function replaceSymMingLiu(fontFace) {
  const list = parseFontList(fontFace);
  if (!list.some((f) => f.toLowerCase() === "symmingliu")) return fontFace;
  return serializeFontList(
    dedupeFontStack(
      list.map((f) =>
        f.toLowerCase() === "symmingliu" ? SYMBOL_FONT : f,
      ),
    ),
  );
}

// Built by src/fonts/build_font_probe.py: "A" and U+6C38, both 3em wide.
const FONT_PROBE_TTF =
  "AAEAAAAKAIAAAwAgT1MvMkE4vzQAAAEoAAAAYGNtYXDYQJSmAAABkAAAADxnbHlmAAAAAA" +
  "AAAdQAAAABaGVhZCoNE+AAAACsAAAANmhoZWEDIgryAAAA5AAAACRobXR4C7gAAAAAAYgA" +
  "AAAGbG9jYQAAAAAAAAHMAAAABm1heHAAAwACAAABCAAAACBuYW1lOQxV8QAAAdgAAABacG" +
  "9zdAADAAAAAAI0AAAAIAABAAAAAQAAjrMLzF8PPPUAAwPoAAAAAOV7aYAAAAAA5XtpgAAA" +
  "AAAAAAAAAAAAAwACAAAAAAAAAAEAAAMg/zgAAAu4AAAAAAAAAAEAAAAAAAAAAAAAAAAAAA" +
  "ABAAEAAAACAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwu4AZAABQAEAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABCAAAAAAAAAAAAAAAPz8/PwAAAEFsOAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAALuAAAAAAAAAAAAAIAAAADAAAAFAADAAEAAAAU" +
  "AAQAKAAAAAYABAABAAIAQWw4//8AAABBbDj////Ak8kAAQAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAQANgABAAAAAAABAAUAAAABAAAAAAACAAcABQADAAEECQABAAoADAADAAEECQACAA4A" +
  "FnByb2JlUmVndWxhcgBwAHIAbwBiAGUAUgBlAGcAdQBsAGEAcgAAAAMAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAA=";
const FONT_PROBE_FAMILY = "ptt-term-font-probe";
let fontProbe = null;

/**
 * Exact check: the probe's width shows up only when the font lacks the glyph.
 * Returns null if the browser has not loaded the probe font.
 */
function probeFont(escapedName, ctx) {
  if (typeof FontFace === "undefined" || !document.fonts?.add) return null;
  try {
    if (!fontProbe) {
      const bytes = Uint8Array.from(atob(FONT_PROBE_TTF), (c) =>
        c.charCodeAt(0),
      );
      fontProbe = new FontFace(FONT_PROBE_FAMILY, bytes.buffer);
      document.fonts.add(fontProbe);
    }
    if (fontProbe.status !== "loaded") return null;
    ctx.font = `100px "${escapedName}", "${FONT_PROBE_FAMILY}"`;
    return ["A", "\u6c38"].some((ch) => ctx.measureText(ch).width < 250);
  } catch (e) {
    return null;
  }
}

/**
 * Checks whether a font family is available on the system with a probe font, or
 * by comparing text widths with the CSS generic families if that fails.
 *
 * @param {string} fontName - Font family name to check
 * @param {HTMLCanvasElement} [customCanvas] - Optional canvas element for testing
 * @returns {boolean} True if the font is installed/available
 */
export function isFontAvailable(fontName, customCanvas) {
  if (!fontName || typeof fontName !== "string") {
    return false;
  }
  const trimmed = fontName.trim().replace(/^['"]|['"]$/g, "");
  if (!trimmed) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  if (
    [
      "monospace",
      "sans-serif",
      "serif",
      "system-ui",
      "cursive",
      "fantasy",
      "sarasa twbbs",
      "pietty bbs mono",
      SYMBOL_FONT.toLowerCase(),
    ].includes(lower)
  ) {
    return true;
  }

  if (typeof document !== "undefined" && document.fonts) {
    try {
      for (const fontFace of document.fonts) {
        const family = (fontFace.family || "")
          .trim()
          .replace(/^['"]|['"]$/g, "")
          .toLowerCase();
        if (family === lower) {
          return true;
        }
      }
    } catch (e) {
      // Ignore iteration errors if any
    }
  }

  let canvas = customCanvas;
  if (!canvas) {
    if (typeof document === "undefined" || !document.createElement) {
      return true;
    }
    canvas = document.createElement("canvas");
  }
  const ctx =
    canvas && typeof canvas.getContext === "function"
      ? canvas.getContext("2d")
      : null;
  if (!ctx) {
    return true;
  }

  const fallbacks = ["monospace", "sans-serif", "serif"];
  const testString = "mmmmmmmmmmlliWW10中文字體測試繁體";
  const fontSize = "72px";
  const escaped = trimmed.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

  const probed = typeof document === "undefined" ? null : probeFont(escaped, ctx);
  if (probed !== null) return probed;

  for (const fb of fallbacks) {
    ctx.font = `${fontSize} ${fb}`;
    const baseWidth = ctx.measureText(testString).width;
    ctx.font = `${fontSize} "${escaped}", ${fb}`;
    const testWidth = ctx.measureText(testString).width;
    if (testWidth !== baseWidth) {
      return true;
    }
  }

  return false;
}

const TC_PROBE_CODEPOINTS = [0x570b, 0x9ad4, 0x9019, 0x9ebc]; // 國 體 這 麼
const ASCII_PROBE_CODEPOINTS = [0x41, 0x67, 0x30]; // A g 0

function cmapHasCodePoint(view, offset, cp) {
  if (offset + 4 > view.byteLength) return false;
  const numSubtables = view.getUint16(offset + 2, false);
  let bestF12 = -1;
  let bestF4 = -1;
  for (let i = 0; i < numSubtables; i++) {
    const rec = offset + 4 + i * 8;
    if (rec + 8 > view.byteLength) break;
    const plat = view.getUint16(rec, false);
    const enc = view.getUint16(rec + 2, false);
    const subOff = offset + view.getUint32(rec + 4, false);
    if (subOff + 2 > view.byteLength) continue;
    const fmt = view.getUint16(subOff, false);
    if (fmt === 12 && ((plat === 3 && enc === 10) || plat === 0)) {
      bestF12 = subOff;
    } else if (fmt === 4 && ((plat === 3 && enc === 1) || plat === 0)) {
      bestF4 = subOff;
    }
  }
  if (bestF12 >= 0 && bestF12 + 16 <= view.byteLength) {
    const nGroups = view.getUint32(bestF12 + 12, false);
    let lo = 0;
    let hi = nGroups - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const g = bestF12 + 16 + mid * 12;
      if (g + 12 > view.byteLength) break;
      const start = view.getUint32(g, false);
      const end = view.getUint32(g + 4, false);
      if (cp < start) hi = mid - 1;
      else if (cp > end) lo = mid + 1;
      else {
        const startGid = view.getUint32(g + 8, false);
        return startGid + (cp - start) !== 0;
      }
    }
    return false;
  }
  if (bestF4 >= 0 && bestF4 + 14 <= view.byteLength && cp <= 0xffff) {
    const segCountX2 = view.getUint16(bestF4 + 6, false);
    const segCount = segCountX2 >>> 1;
    const endOff = bestF4 + 14;
    const startOff = endOff + segCountX2 + 2;
    const deltaOff = startOff + segCountX2;
    const rangeOff = deltaOff + segCountX2;
    if (rangeOff + segCountX2 > view.byteLength) return false;
    let lo = 0;
    let hi = segCount - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const end = view.getUint16(endOff + mid * 2, false);
      if (cp > end) {
        lo = mid + 1;
      } else {
        const start = view.getUint16(startOff + mid * 2, false);
        if (cp < start) {
          hi = mid - 1;
        } else {
          const ro = view.getUint16(rangeOff + mid * 2, false);
          if (ro === 0) {
            const delta = view.getInt16(deltaOff + mid * 2, false);
            return ((cp + delta) & 0xffff) !== 0;
          }
          const idxOff = rangeOff + mid * 2 + ro + (cp - start) * 2;
          if (idxOff + 2 > view.byteLength) return false;
          const gid = view.getUint16(idxOff, false);
          if (gid === 0) return false;
          const delta = view.getInt16(deltaOff + mid * 2, false);
          return ((gid + delta) & 0xffff) !== 0;
        }
      }
    }
  }
  return false;
}

function decodeNameBytes(bytes, encoding) {
  if (typeof TextDecoder === "undefined") {
    if (encoding === "utf-16be") {
      let out = "";
      for (let i = 0; i + 1 < bytes.length; i += 2) {
        out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
      }
      return out;
    }
    return "";
  }
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch (e) {
    return "";
  }
}

/**
 * Extracts localized Traditional/Simplified Chinese and English family names
 * from an OpenType SFNT `name` table, preferring Name ID 16 over Name ID 1.
 */
export function parseSfntLocalizedNames(view, offset = 0) {
  const result = { zhTw: "", zhCn: "", en: "" };
  if (!view || offset + 6 > view.byteLength) return result;
  const count = view.getUint16(offset + 2, false);
  const strBase = offset + view.getUint16(offset + 4, false);
  if (strBase > view.byteLength) return result;

  const best = {
    zhTw: { rank: 99, val: "" },
    zhCn: { rank: 99, val: "" },
    en: { rank: 99, val: "" },
  };
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);

  for (let i = 0; i < count; i++) {
    const rec = offset + 6 + i * 12;
    if (rec + 12 > view.byteLength) break;
    const plat = view.getUint16(rec, false);
    const enc = view.getUint16(rec + 2, false);
    const lang = view.getUint16(rec + 4, false);
    const nameId = view.getUint16(rec + 6, false);
    if (nameId !== 16 && nameId !== 1) continue;

    let slot = null;
    let rank = 99;
    let decoderEnc = null;

    if (plat === 3 && (enc === 1 || enc === 10)) {
      decoderEnc = "utf-16be";
      if (lang === 0x0404) {
        slot = "zhTw";
        rank = nameId === 16 ? 1 : 2;
      } else if (lang === 0x0c04 || lang === 0x1404) {
        slot = "zhTw";
        rank = nameId === 16 ? 3 : 4;
      } else if (lang === 0x0804 || lang === 0x1004) {
        slot = "zhCn";
        rank = nameId === 16 ? 1 : 2;
      } else if (lang === 0x0409) {
        slot = "en";
        rank = nameId === 16 ? 1 : 2;
      }
    } else if (plat === 1) {
      if (enc === 2 && lang === 19) {
        slot = "zhTw";
        rank = nameId === 16 ? 5 : 6;
        decoderEnc = "big5";
      } else if (enc === 25 && lang === 33) {
        slot = "zhCn";
        rank = nameId === 16 ? 3 : 4;
        decoderEnc = "gb18030";
      } else if (enc === 0 && lang === 0) {
        slot = "en";
        rank = nameId === 16 ? 3 : 4;
        decoderEnc = "latin1";
      }
    }

    if (!slot || rank >= best[slot].rank) continue;

    const len = view.getUint16(rec + 8, false);
    const sOff = strBase + view.getUint16(rec + 10, false);
    if (len === 0 || sOff + len > view.byteLength) continue;
    const raw = decodeNameBytes(bytes.subarray(sOff, sOff + len), decoderEnc)
      .replace(/\0/g, "")
      .trim();
    if (!raw) continue;
    best[slot] = { rank, val: raw };
  }

  result.zhTw = best.zhTw.val;
  result.zhCn = best.zhCn.val;
  result.en = best.en.val;
  return result;
}

async function readSfntTableOffsets(blob, sfntOff) {
  const hdrBuf = await blob.slice(sfntOff, sfntOff + 4096).arrayBuffer();
  if (hdrBuf.byteLength < 12) return null;
  let view = new DataView(hdrBuf);
  const numTables = view.getUint16(4, false);
  const dirEnd = 12 + numTables * 16;
  if (dirEnd > view.byteLength) {
    const fullDir = await blob.slice(sfntOff, sfntOff + dirEnd).arrayBuffer();
    if (fullDir.byteLength < dirEnd) return null;
    view = new DataView(fullDir);
  }
  const tables = {};
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = view.getUint32(rec, false);
    if (tag === 0x636d6170 || tag === 0x6e616d65) {
      tables[tag === 0x636d6170 ? "cmap" : "name"] = {
        off: view.getUint32(rec + 8, false),
        len: view.getUint32(rec + 12, false),
      };
    }
  }
  return tables;
}

/**
 * Reads the SFNT table directory, `cmap`, and `name` tables from a FontData
 * Blob (via blob.slice) for exact TC/ASCII coverage and localized family names.
 */
export async function inspectFontBlob(blob, expectedFamily = "") {
  if (!blob || typeof blob.slice !== "function") {
    return null;
  }
  try {
    const hdrBuf = await blob.slice(0, 4096).arrayBuffer();
    if (hdrBuf.byteLength < 12) return null;
    const hdrView = new DataView(hdrBuf);
    let sfntOff = 0;
    const tag = hdrView.getUint32(0, false);

    if (tag === 0x74746366) {
      // 'ttcf' collection header
      if (hdrBuf.byteLength < 16) return null;
      const numFonts = Math.min(hdrView.getUint32(8, false), 32);
      sfntOff = hdrView.getUint32(12, false);
      const targetLower = (expectedFamily || "").trim().toLowerCase();
      if (targetLower && numFonts > 1) {
        for (let f = 0; f < numFonts; f++) {
          if (12 + (f + 1) * 4 > hdrBuf.byteLength) break;
          const off = hdrView.getUint32(12 + f * 4, false);
          const tbls = await readSfntTableOffsets(blob, off);
          if (!tbls?.name || tbls.name.len < 6 || tbls.name.len > 512 * 1024) {
            continue;
          }
          const nb = await blob
            .slice(tbls.name.off, tbls.name.off + tbls.name.len)
            .arrayBuffer();
          const names = parseSfntLocalizedNames(new DataView(nb), 0);
          if (names.en && names.en.toLowerCase() === targetLower) {
            sfntOff = off;
            break;
          }
        }
      }
    }

    const tables = await readSfntTableOffsets(blob, sfntOff);
    if (!tables) return null;

    const cmapInfo = tables.cmap;
    const nameInfo = tables.name;
    const [cmapBuf, nameBuf] = await Promise.all([
      cmapInfo && cmapInfo.len >= 4 && cmapInfo.len <= 8 * 1024 * 1024
        ? blob.slice(cmapInfo.off, cmapInfo.off + cmapInfo.len).arrayBuffer()
        : Promise.resolve(null),
      nameInfo && nameInfo.len >= 6 && nameInfo.len <= 512 * 1024
        ? blob.slice(nameInfo.off, nameInfo.off + nameInfo.len).arrayBuffer()
        : Promise.resolve(null),
    ]);

    let hasCjk = false;
    let hasAscii = false;
    if (cmapBuf) {
      const cmapView = new DataView(cmapBuf);
      hasCjk = TC_PROBE_CODEPOINTS.every((cp) => cmapHasCodePoint(cmapView, 0, cp));
      hasAscii = ASCII_PROBE_CODEPOINTS.every((cp) =>
        cmapHasCodePoint(cmapView, 0, cp),
      );
    }

    let localizedNames = null;
    if (nameBuf) {
      const parsed = parseSfntLocalizedNames(new DataView(nameBuf), 0);
      if (parsed.zhTw || parsed.zhCn) {
        localizedNames = {};
        if (parsed.zhTw) localizedNames.zhTw = parsed.zhTw;
        if (parsed.zhCn) localizedNames.zhCn = parsed.zhCn;
      }
    }

    return { hasCjk, hasAscii, localizedNames };
  } catch (e) {
    return null;
  }
}

/**
 * Reads only the SFNT table directory and cmap table from a FontData Blob
 * (via blob.slice) to check exact Traditional Chinese and ASCII glyph coverage.
 */
export async function inspectFontBlobCoverage(blob) {
  const info = await inspectFontBlob(blob);
  if (!info) return null;
  return { hasCjk: info.hasCjk, hasAscii: info.hasAscii };
}

function getFontStylePriority(style) {
  const s = (style || "").toLowerCase();
  if (/\b(regular|normal|book)\b/.test(s)) return 3;
  if (/\b(light|medium)\b/.test(s)) return 2;
  return 1;
}

/**
 * Classifies FontData entries from window.queryLocalFonts() into CJK and ASCII
 * font family lists by reading each font's exact OpenType cmap/name tables.
 */
export async function classifyLocalFonts(fontDataList, customCanvas) {
  if (!Array.isArray(fontDataList) || fontDataList.length === 0) {
    return { cjkFonts: [], asciiFonts: [], localizedNames: {}, totalCount: 0 };
  }
  const byFamily = new Map();
  for (const fd of fontDataList) {
    const fam = fd && typeof fd.family === "string" ? fd.family.trim() : "";
    if (!fam) continue;
    const prev = byFamily.get(fam);
    if (!prev || getFontStylePriority(fd.style) > getFontStylePriority(prev.style)) {
      byFamily.set(fam, fd);
    }
  }

  const entries = [...byFamily.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], undefined, { sensitivity: "base" }),
  );
  const cjkFonts = [];
  const asciiFonts = [];
  const localizedNames = {};
  const fallbackNames = [];

  const BATCH_SIZE = 20;
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async ([fam, fd]) => {
        if (typeof fd.blob === "function") {
          try {
            const blob = await fd.blob();
            const info = await inspectFontBlob(blob, fam);
            if (info) return { fam, info };
          } catch (e) {}
        }
        return { fam, info: null };
      }),
    );
    for (const { fam, info } of results) {
      if (info) {
        if (info.hasCjk && !isBbsSymbolFont(fam)) cjkFonts.push(fam);
        if (info.hasAscii) asciiFonts.push(fam);
        if (info.localizedNames) {
          localizedNames[fam.toLowerCase()] = info.localizedNames;
        }
      } else {
        fallbackNames.push(fam);
      }
    }
  }

  if (fallbackNames.length > 0) {
    for (const fam of filterCjkFonts(fallbackNames, customCanvas)) {
      cjkFonts.push(fam);
    }
    for (const fam of filterAsciiFonts(fallbackNames, customCanvas)) {
      asciiFonts.push(fam);
    }
    cjkFonts.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    asciiFonts.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  return { cjkFonts, asciiFonts, localizedNames, totalCount: entries.length };
}

const CJK_PROBE_TEXT = "永國鬱體";
const ASCII_PROBE_TEXT = "Ag0@";
const PROBE_WIDTH = 128;
const PROBE_HEIGHT = 40;
const PROBE_FONT_SIZE = 26;

function createGlyphProbeSession(testText, customCanvas) {
  let canvas = customCanvas;
  if (!canvas) {
    if (typeof document === "undefined" || !document.createElement) {
      return null;
    }
    canvas = document.createElement("canvas");
  }
  if (!canvas || typeof canvas.getContext !== "function") {
    return null;
  }
  canvas.width = PROBE_WIDTH;
  canvas.height = PROBE_HEIGHT;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (
    !ctx ||
    typeof ctx.fillText !== "function" ||
    typeof ctx.getImageData !== "function" ||
    typeof ctx.clearRect !== "function"
  ) {
    return null;
  }

  const renderAlpha = (fontStr) => {
    ctx.clearRect(0, 0, PROBE_WIDTH, PROBE_HEIGHT);
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "alphabetic";
    ctx.font = fontStr;
    ctx.fillText(testText, 4, Math.round(PROBE_HEIGHT * 0.78));
    const data = ctx.getImageData(0, 0, PROBE_WIDTH, PROBE_HEIGHT).data;
    const alpha = new Uint8Array(data.length >> 2);
    for (let i = 0, j = 3; i < alpha.length; i++, j += 4) {
      alpha[i] = data[j];
    }
    return alpha;
  };

  const differs = (a, b) => {
    if (!a || !b || a.length !== b.length) return true;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return true;
    }
    return false;
  };

  const fallbacks = ["sans-serif", "serif", "monospace"];
  const baselines = fallbacks.map((fb) =>
    renderAlpha(`${PROBE_FONT_SIZE}px ${fb}`),
  );

  return {
    test(fontName) {
      const trimmed = (fontName || "").trim().replace(/^['"]|['"]$/g, "");
      if (!trimmed) return false;
      const escaped = trimmed.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      for (let i = 0; i < fallbacks.length; i++) {
        const rendered = renderAlpha(
          `${PROBE_FONT_SIZE}px "${escaped}", ${fallbacks[i]}`,
        );
        if (differs(rendered, baselines[i])) {
          return true;
        }
      }
      return false;
    },
  };
}

/**
 * Detects whether a font contains Traditional Chinese (CJK) glyphs by
 * comparing rendered pixels against sans-serif, serif, and monospace
 * fallbacks. Pure-Latin fonts match all fallbacks pixel-for-pixel.
 */
export function hasCjkGlyphs(fontName, customCanvas) {
  if (!fontName || typeof fontName !== "string") return false;
  const trimmed = fontName.trim().replace(/^['"]|['"]$/g, "");
  if (!trimmed) return false;
  if (isBbsSymbolFont(trimmed)) return false;

  const session = createGlyphProbeSession(CJK_PROBE_TEXT, customCanvas);
  if (!session) {
    return isFontAvailable(trimmed, customCanvas);
  }
  return session.test(trimmed);
}

/**
 * Detects whether a font contains printable ASCII glyphs.
 */
export function hasAsciiGlyphs(fontName, customCanvas) {
  if (!fontName || typeof fontName !== "string") return false;
  const trimmed = fontName.trim().replace(/^['"]|['"]$/g, "");
  if (!trimmed) return false;
  if (
    isBbsSymbolFont(trimmed) ||
    ["monospace", "sans-serif", "serif", "system-ui"].includes(
      trimmed.toLowerCase(),
    )
  ) {
    return true;
  }

  const session = createGlyphProbeSession(ASCII_PROBE_TEXT, customCanvas);
  if (!session) {
    return isFontAvailable(trimmed, customCanvas);
  }
  return session.test(trimmed);
}

/**
 * Filters a list of font names to only those containing CJK glyphs, reusing
 * one offscreen canvas and pre-rendered baselines across the whole list.
 */
export function filterCjkFonts(fontList, customCanvas) {
  if (!Array.isArray(fontList)) return [];
  const session = createGlyphProbeSession(CJK_PROBE_TEXT, customCanvas);
  if (!session) {
    return filterAvailableFonts(fontList, customCanvas).filter(
      (f) => !isBbsSymbolFont(f),
    );
  }
  return fontList.filter((f) => !isBbsSymbolFont(f) && session.test(f));
}

/**
 * Filters a list of font names to only those containing printable ASCII glyphs.
 */
export function filterAsciiFonts(fontList, customCanvas) {
  if (!Array.isArray(fontList)) return [];
  const session = createGlyphProbeSession(ASCII_PROBE_TEXT, customCanvas);
  if (!session) {
    return filterAvailableFonts(fontList, customCanvas);
  }
  return fontList.filter((f) => {
    const lower = (f || "").trim().replace(/^['"]|['"]$/g, "").toLowerCase();
    if (
      isBbsSymbolFont(lower) ||
      ["monospace", "sans-serif", "serif", "system-ui"].includes(lower)
    ) {
      return true;
    }
    return session.test(f);
  });
}

/**
 * Filters an array of font names, returning only those available on the system.
 * Reuses a single canvas context for efficiency.
 *
 * @param {string[]} fontList - List of font names to filter
 * @param {HTMLCanvasElement} [customCanvas] - Optional canvas element for testing
 * @returns {string[]} Filtered array of available font names
 */
export function filterAvailableFonts(fontList, customCanvas) {
  if (!Array.isArray(fontList)) {
    return [];
  }
  let canvas = customCanvas;
  if (!canvas && typeof document !== "undefined" && document.createElement) {
    canvas = document.createElement("canvas");
  }
  return fontList.filter((f) => isFontAvailable(f, canvas));
}

const KNOWN_HALF_WIDTH_ASCII_FONTS = new Set([
  "sarasa twbbs",
  "pietty bbs mono",
  "mingliu",
  "pmingliu",
  "dfkai-sb",
  "sarasa mono tc",
  "iosevka",
  "noto sans mono cjk tc",
]);

function getHeuristicAsciiWidthRatio(fontName) {
  const lower = (fontName || "").toLowerCase();
  if (
    lower === "courier" ||
    lower === "courier new" ||
    lower === "nimbus mono l" ||
    lower === "freemono" ||
    lower === "liberation mono" ||
    lower === "dejavu sans mono" ||
    lower === "menlo" ||
    lower === "monaco" ||
    lower === "sf mono" ||
    lower === "fira code" ||
    lower === "jetbrains mono" ||
    lower === "source code pro"
  ) {
    return 0.6;
  }
  if (
    lower === "consolas" ||
    lower === "cascadia code" ||
    lower === "cascadia mono" ||
    lower === "ubuntu mono"
  ) {
    return 0.55;
  }
  if (KNOWN_HALF_WIDTH_ASCII_FONTS.has(lower)) {
    return 0.5;
  }
  return null;
}

/**
 * Measures or estimates the advance width ratio (width / fontSize) of ASCII
 * characters for a given font-family stack.
 * In traditional CJK BBS fonts (MingLiu, SymMingLiu), ASCII width ratio is 0.5 (1 column = 0.5em).
 * In Western monospace fonts (Courier, Consolas, Menlo, Monaco), ASCII width ratio is ~0.55-0.6em.
 *
 * @param {string} fontFace - CSS font-family string
 * @param {HTMLCanvasElement} [customCanvas] - Optional canvas for testing
 * @returns {number} Advance width ratio in em (e.g. 0.5 for MingLiu, 0.6 for Courier)
 */
export function getAsciiWidthRatio(fontFace, customCanvas) {
  if (!fontFace || typeof fontFace !== "string") {
    return 0.5;
  }
  let canvas = customCanvas;
  if (!canvas && typeof document !== "undefined" && document.createElement) {
    canvas = document.createElement("canvas");
  }
  const ctx =
    canvas && typeof canvas.getContext === "function"
      ? canvas.getContext("2d")
      : null;

  const testSize = 100;

  if (customCanvas && ctx) {
    ctx.font = `${testSize}px ${fontFace}`;
    const widthM = ctx.measureText("MMMMMMMMMM").width / 10;
    const widthI = ctx.measureText("iiiiiiiiii").width / 10;
    if (widthM > 0) {
      if (Math.abs(widthM - widthI) <= testSize * 0.02) {
        return widthM / testSize;
      }
      return 0.5;
    }
  }

  // The symbol font has no ASCII to measure.
  const fonts = parseFontList(fontFace).filter((f) => f !== SYMBOL_FONT);
  for (const f of fonts) {
    if (
      typeof document !== "undefined" &&
      !customCanvas &&
      !isFontAvailable(f, canvas)
    ) {
      continue;
    }

    const lower = f.toLowerCase();
    if (KNOWN_HALF_WIDTH_ASCII_FONTS.has(lower)) {
      return 0.5;
    }

    if (ctx) {
      const escaped = f.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      ctx.font = `${testSize}px "${escaped}", monospace`;
      const widthM = ctx.measureText("MMMMMMMMMM").width / 10;
      const widthI = ctx.measureText("iiiiiiiiii").width / 10;
      if (widthM > 0) {
        if (Math.abs(widthM - widthI) <= testSize * 0.02) {
          return widthM / testSize;
        }
        return 0.5;
      }
    }

    const heuristic = getHeuristicAsciiWidthRatio(f);
    if (heuristic !== null) {
      return heuristic;
    }
  }

  return 0.5;
}

/**
 * Computes the CSS letter-spacing adjustment (in em) needed for ASCII characters
 * so that each ASCII character occupies exactly 0.5em (1 BBS column = chw).
 *
 * @param {string} fontFace - CSS font-family string
 * @param {HTMLCanvasElement} [customCanvas] - Optional canvas for testing
 * @returns {number} Letter-spacing offset in em (e.g. -0.1 for Courier, 0 for MingLiu)
 */
export function getAsciiLetterSpacingEm(fontFace, customCanvas) {
  const ratio = getAsciiWidthRatio(fontFace, customCanvas);
  if (ratio > 0.501) {
    return Number((0.5 - ratio).toFixed(4));
  }
  return 0;
}

/**
 * Wraps contiguous printable ASCII characters outside of HTML tags in
 * `<span class="term-ascii">...</span>` so that `--term-ascii-ls` letter-spacing
 * compensation applies to raw HTML prompt strings.
 *
 * @param {string} htmlStr - HTML string
 * @returns {string} HTML string with ASCII runs wrapped
 */
export function wrapAsciiHtml(htmlStr) {
  if (!htmlStr || typeof htmlStr !== "string") {
    return htmlStr;
  }
  return htmlStr.replace(
    /(<[^>]*>)|([\x20-\x3b\x3d\x3f-\x7e]+)/g,
    (match, tag, ascii) => {
      if (tag) return tag;
      return `<span class="term-ascii">${ascii}</span>`;
    }
  );
}



