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
 * Quotes font names that contain spaces or special characters if not already quoted.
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
      if (/[ \t\r\n]/.test(trimmed)) {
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

export const PRESET_CJK_FONTS = [
  "Microsoft JhengHei",
  "PingFang TC",
  "Heiti TC",
  "Noto Sans Mono CJK TC",
  "Noto Sans CJK TC",
  "Noto Sans TC",
  "Source Han Sans TC",
  "Sarasa Mono TC",
  "BiauKaiTC",
  "BiauKai",
  "Kaiti TC",
  "DFKai-SB",
  "Songti TC",
  "Noto Serif CJK TC",
  "Noto Serif TC",
  "LiHei Pro",
  "LiSong Pro",
  "MingLiu",
  "PMingLiU",
];

export const PRESET_ASCII_FONTS = [
  "Sarasa TWBBS",
  "SymMingLiu",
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

export const SYMBOL_FONT_OPTIONS = ["Sarasa TWBBS", "SymMingLiu", "none"];

/**
 * Curated preset fonts popular for terminal rendering.
 */
export const PRESET_FONTS = [
  "Sarasa TWBBS",
  "Microsoft JhengHei",
  "PingFang TC",
  "Noto Sans Mono CJK TC",
  "Noto Sans CJK TC",
  "Heiti TC",
  "SymMingLiu",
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

export const BBS_SYMBOL_FONTS = new Set(["symmingliu", "sarasa twbbs"]);

export function isBbsSymbolFont(fontName) {
  if (!fontName || typeof fontName !== "string") return false;
  return BBS_SYMBOL_FONTS.has(fontName.trim().replace(/^['"]|['"]$/g, "").toLowerCase());
}

/**
 * Returns true if a Unicode code point (of a wide/DBCS character) belongs to
 * the Taiwan BBS symbol ranges covered by Sarasa TWBBS / SymMingLiu.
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
  fontAscii = "Sarasa TWBBS",
  fontSymbol = "Sarasa TWBBS",
  nav,
} = {}) {
  const cjk = (fontCjk || "").trim();
  const ascii = (fontAscii || "").trim();
  const sym =
    fontSymbol === "SymMingLiu"
      ? "SymMingLiu"
      : fontSymbol === "none"
        ? "none"
        : "Sarasa TWBBS";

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
      fontAscii: "Sarasa TWBBS",
      fontSymbol: "Sarasa TWBBS",
    };
  }

  let fontSymbol = "none";
  for (const f of list) {
    const lower = f.toLowerCase();
    if (lower === "sarasa twbbs") {
      fontSymbol = "Sarasa TWBBS";
      break;
    }
    if (lower === "symmingliu") {
      fontSymbol = "SymMingLiu";
      break;
    }
  }

  const first = list[0];
  const firstLower = first.toLowerCase();
  const fontAscii =
    isBbsSymbolFont(first) ||
    KNOWN_LATIN_MONO_FONTS.has(firstLower) ||
    firstLower === "sarasa mono tc"
      ? first
      : "";

  let fontCjk = "";
  const nonSymbolNonLatin = list.filter((f) => {
    const l = f.toLowerCase();
    return !isBbsSymbolFont(f) && !KNOWN_LATIN_MONO_FONTS.has(l);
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

const LEGACY_MINGLIU_FONTS = new Set([
  "mingliu",
  "pmingliu",
  "細明體",
  "新細明體",
]);

/**
 * One-off migration from legacy SymMingLiu / MingLiu / PMingLiU font stacks
 * to Sarasa TWBBS + Microsoft JhengHei (when available).
 * Returns null if no change is needed.
 */
export function migrateLegacyFontFace(
  fontFace,
  { checkFontAvailable = isFontAvailable } = {},
) {
  if (!fontFace || typeof fontFace !== "string") {
    return null;
  }
  const list = parseFontList(fontFace);
  if (list.length === 0) {
    return null;
  }

  const hasSym = list.some((f) => f.toLowerCase() === "symmingliu");
  const hasMing = list.some((f) => LEGACY_MINGLIU_FONTS.has(f.toLowerCase()));
  if (!hasSym && !hasMing) {
    return null;
  }

  const hasJhengHei = hasMing && Boolean(checkFontAvailable("Microsoft JhengHei"));
  let changed = false;
  const result = [];
  const seen = new Set();
  const movedMing = [];
  let firstMingResultIdx = -1;
  const mingWasFirst = LEGACY_MINGLIU_FONTS.has(list[0].toLowerCase());

  const pushUnique = (name) => {
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(name);
    }
  };

  for (const font of list) {
    const lower = font.toLowerCase();
    if (lower === "symmingliu") {
      pushUnique("Sarasa TWBBS");
      changed = true;
    } else if (hasJhengHei && LEGACY_MINGLIU_FONTS.has(lower)) {
      if (firstMingResultIdx === -1) {
        firstMingResultIdx = result.length;
      }
      if (!movedMing.some((m) => m.toLowerCase() === lower)) {
        movedMing.push(font);
      }
      changed = true;
    } else {
      pushUnique(font);
    }
  }

  if (!changed) {
    return null;
  }

  if (hasJhengHei) {
    const existingJhIdx = result.findIndex(
      (f) => f.toLowerCase() === "microsoft jhenghei",
    );
    if (existingJhIdx !== -1) {
      result.splice(existingJhIdx, 1);
      if (existingJhIdx < firstMingResultIdx) {
        firstMingResultIdx--;
      }
    }

    if (seen.has("sarasa twbbs")) {
      const sarasaIdx = result.findIndex(
        (f) => f.toLowerCase() === "sarasa twbbs",
      );
      result.splice(sarasaIdx + 1, 0, "Microsoft JhengHei");
    } else if (mingWasFirst) {
      // Avoid leaving proportional Microsoft JhengHei at index 0 with no monospace ahead of it
      result.unshift("Sarasa TWBBS", "Microsoft JhengHei");
      seen.add("sarasa twbbs");
    } else {
      // Custom non-MingLiu font precedes MingLiu (e.g. Consolas, MingLiu): replace in-place
      const insertAt = firstMingResultIdx >= 0 ? firstMingResultIdx : 0;
      result.splice(insertAt, 0, "Microsoft JhengHei");
    }
    seen.add("microsoft jhenghei");

    // Keep legacy MingLiu/PMingLiU right before monospace as CJK fallback
    const monoIdx = result.findIndex((f) => f.toLowerCase() === "monospace");
    const insertAt = monoIdx !== -1 ? monoIdx : result.length;
    result.splice(insertAt, 0, ...movedMing);
  }

  const migrated = serializeFontList(result);
  return migrated !== fontFace ? migrated : null;
}

/**
 * Checks whether a font family is available on the system using 2D Canvas
 * text measurement comparison against CSS generic fallback families.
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
      "symmingliu",
      "sarasa twbbs",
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

/**
 * Reads only the SFNT table directory and cmap table from a FontData Blob
 * (via blob.slice) to check exact Traditional Chinese and ASCII glyph coverage.
 */
export async function inspectFontBlobCoverage(blob) {
  if (!blob || typeof blob.slice !== "function") {
    return null;
  }
  try {
    const hdrBuf = await blob.slice(0, 4096).arrayBuffer();
    if (hdrBuf.byteLength < 12) return null;
    let view = new DataView(hdrBuf);
    let sfntOff = 0;
    const tag = view.getUint32(0, false);
    if (tag === 0x74746366) {
      // 'ttcf' collection header
      if (hdrBuf.byteLength < 16) return null;
      sfntOff = view.getUint32(12, false);
    }
    if (sfntOff + 12 > hdrBuf.byteLength) {
      const extBuf = await blob.slice(sfntOff, sfntOff + 4096).arrayBuffer();
      if (extBuf.byteLength < 12) return null;
      view = new DataView(extBuf);
      sfntOff = 0;
    }
    const numTables = view.getUint16(sfntOff + 4, false);
    const dirEnd = sfntOff + 12 + numTables * 16;
    if (dirEnd > view.byteLength) {
      const fullDir = await blob.slice(0, dirEnd).arrayBuffer();
      if (fullDir.byteLength < dirEnd) return null;
      view = new DataView(fullDir);
    }
    let cmapOff = -1;
    let cmapLen = 0;
    for (let i = 0; i < numTables; i++) {
      const rec = sfntOff + 12 + i * 16;
      if (view.getUint32(rec, false) === 0x636d6170) {
        cmapOff = view.getUint32(rec + 8, false);
        cmapLen = view.getUint32(rec + 12, false);
        break;
      }
    }
    if (cmapOff < 0 || cmapLen < 4 || cmapLen > 8 * 1024 * 1024) {
      return { hasCjk: false, hasAscii: false };
    }
    const cmapBuf = await blob.slice(cmapOff, cmapOff + cmapLen).arrayBuffer();
    const cmapView = new DataView(cmapBuf);
    return {
      hasCjk: TC_PROBE_CODEPOINTS.every((cp) => cmapHasCodePoint(cmapView, 0, cp)),
      hasAscii: ASCII_PROBE_CODEPOINTS.every((cp) =>
        cmapHasCodePoint(cmapView, 0, cp),
      ),
    };
  } catch (e) {
    return null;
  }
}

/**
 * Classifies FontData entries from window.queryLocalFonts() into CJK and ASCII
 * font family lists by reading each font's exact OpenType cmap table.
 */
export async function classifyLocalFonts(fontDataList, customCanvas) {
  if (!Array.isArray(fontDataList) || fontDataList.length === 0) {
    return { cjkFonts: [], asciiFonts: [], totalCount: 0 };
  }
  const byFamily = new Map();
  for (const fd of fontDataList) {
    const fam = fd && typeof fd.family === "string" ? fd.family.trim() : "";
    if (!fam) continue;
    const prev = byFamily.get(fam);
    if (!prev) {
      byFamily.set(fam, fd);
    } else if (/regular|normal|light/i.test(fd.style || "") && !/regular|normal/i.test(prev.style || "")) {
      byFamily.set(fam, fd);
    }
  }

  const entries = [...byFamily.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], undefined, { sensitivity: "base" }),
  );
  const cjkFonts = [];
  const asciiFonts = [];
  const fallbackNames = [];

  const BATCH_SIZE = 20;
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async ([fam, fd]) => {
        if (typeof fd.blob === "function") {
          try {
            const blob = await fd.blob();
            const cov = await inspectFontBlobCoverage(blob);
            if (cov) return { fam, cov };
          } catch (e) {}
        }
        return { fam, cov: null };
      }),
    );
    for (const { fam, cov } of results) {
      if (cov) {
        if (cov.hasCjk && !isBbsSymbolFont(fam)) cjkFonts.push(fam);
        if (cov.hasAscii) asciiFonts.push(fam);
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

  return { cjkFonts, asciiFonts, totalCount: entries.length };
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
  "symmingliu",
  "sarasa twbbs",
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

  const fonts = parseFontList(fontFace);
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



