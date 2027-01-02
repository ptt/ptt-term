import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  parseFontList,
  serializeFontList,
  PRESET_FONTS,
  PRESET_CJK_FONTS,
  PRESET_ASCII_FONTS,
  SYMBOL_FONT_OPTIONS,
  WELL_KNOWN_ZH_TW_FONT_NAMES,
  isBbsSymbolFont,
  isBbsSymbolCodePoint,
  isBbsSymbolChar,
  resolveFontStacks,
  extractFontSlotsFromFontFace,
  replaceSymMingLiu,
  resetMissingFontSlots,
  getFontStyleSlots,
  isFontAvailable,
  filterAvailableFonts,
  hasCjkGlyphs,
  hasAsciiGlyphs,
  filterCjkFonts,
  filterAsciiFonts,
  parseSfntLocalizedNames,
  inspectFontBlob,
  inspectFontBlobCoverage,
  classifyLocalFonts,
  getLocalizedFontName,
  formatFontOptionLabels,
  getAsciiWidthRatio,
  getAsciiLetterSpacingEm,
  getAutoCjkFontName,
  getDefaultCjkFallback,
  wrapAsciiHtml,
} from "../src/js/font_util.js";
import { DEFAULT_PREFS } from "../src/js/pref.js";

test("parseFontList correctly handles quoted and unquoted font names", () => {
  const input =
    "MingLiu,SymMingLiu,'Noto Sans Mono CJK TC',\"PingFang TC\",monospace";
  const expected = [
    "MingLiu",
    "SymMingLiu",
    "Noto Sans Mono CJK TC",
    "PingFang TC",
    "monospace",
  ];
  assert.deepEqual(parseFontList(input), expected);
});

test("parseFontList handles spaces and empty segments gracefully", () => {
  const input = "  MingLiu , ,  'Noto Sans' ,   monospace  ";
  const expected = ["MingLiu", "Noto Sans", "monospace"];
  assert.deepEqual(parseFontList(input), expected);
});

test("parseFontList handles empty or non-string inputs", () => {
  assert.deepEqual(parseFontList(""), []);
  assert.deepEqual(parseFontList(null), []);
  assert.deepEqual(parseFontList(undefined), []);
  assert.deepEqual(parseFontList(123), []);
});

test("symbol font covers wide symbols but never ASCII or full-width letters", () => {
  // Older symbol choices all become the shared symbol font.
  for (const old of ["Sarasa TWBBS", "PieTTY BBS Mono", "SymMingLiu"]) {
    assert.equal(
      extractFontSlotsFromFontFace(`Consolas, '${old}', MingLiu`).fontSymbol,
      "PieTTY TWBBS Symbols",
    );
  }
  // Following the CJK font for ASCII must survive a round trip.
  const stacks = resolveFontStacks({
    fontCjk: "MingLiu",
    fontAscii: "",
    fontSymbol: "PieTTY TWBBS Symbols",
  });
  assert.equal(parseFontList(stacks.asciiFont)[0], "MingLiu");
  assert.deepEqual(extractFontSlotsFromFontFace(stacks.fontFace), {
    fontCjk: "MingLiu",
    fontAscii: "",
    fontSymbol: "PieTTY TWBBS Symbols",
  });

  const css = fs.readFileSync(path.resolve("src/css/main.css"), "utf-8");
  const face = css.match(/@font-face \{\s*font-family: "PieTTY TWBBS Symbols"[^}]*\}/)[0];
  assert.match(face, /U\+0020,/, "U+0020 makes its own metrics set the baseline");
  const ranges = [...face.matchAll(/U\+([0-9A-F]+)-([0-9A-F]+)/g)].map((m) => [
    parseInt(m[1], 16),
    parseInt(m[2], 16),
  ]);
  const covered = (ch) =>
    ranges.some(([lo, hi]) => ch.codePointAt(0) >= lo && ch.codePointAt(0) <= hi);
  for (const ch of "─█■※×αⅣ℃，！：＜＿｛～￥") assert(covered(ch), ch);
  for (const ch of "A~０９ＡＺａｚ中") assert(!covered(ch), ch);
});

test("serializeFontList quotes names with spaces and preserves existing quotes", () => {
  const list = [
    "MingLiu",
    "Noto Sans Mono CJK TC",
    '"PingFang TC"',
    "monospace",
  ];
  const expected =
    "MingLiu, 'Noto Sans Mono CJK TC', \"PingFang TC\", monospace";
  assert.equal(serializeFontList(list), expected);
});

test("serializeFontList handles empty or non-array inputs", () => {
  assert.equal(serializeFontList([]), "");
  assert.equal(serializeFontList(null), "");
  assert.equal(serializeFontList(undefined), "");
});

test("parseFontList and serializeFontList round-trip without data loss", () => {
  const original = [
    "MingLiu",
    "SymMingLiu",
    "Noto Sans Mono CJK TC",
    "PingFang TC",
    "monospace",
  ];
  const serialized = serializeFontList(original);
  const reParsed = parseFontList(serialized);
  assert.deepEqual(reParsed, original);
});

test("PRESET_FONTS includes standard terminal fonts", () => {
  assert(PRESET_FONTS.includes("Sarasa TWBBS"));
  assert(PRESET_FONTS.includes("PieTTY BBS Mono"));
  assert(PRESET_FONTS.includes("MingLiu"));
  assert(!PRESET_FONTS.includes("SymMingLiu"));
  assert(PRESET_FONTS.includes("Noto Sans Mono CJK TC"));
  assert(PRESET_FONTS.includes("Noto Sans CJK TC"));
  assert(PRESET_FONTS.includes("monospace"));
});

test("isFontAvailable verifies whether a font family is installed via canvas measureText", () => {
  const installedSet = new Set(["Cubic 11", "細明體", "DFKai-SB"]);
  let currentFont = "";
  const mockCanvas = {
    getContext: () => ({
      set font(val) {
        currentFont = val;
      },
      get font() {
        return currentFont;
      },
      measureText: () => {
        for (const inst of installedSet) {
          if (currentFont.includes(`"${inst}"`)) {
            return { width: 250 };
          }
        }
        if (currentFont.endsWith("monospace")) return { width: 100 };
        if (currentFont.endsWith("sans-serif")) return { width: 110 };
        if (currentFont.endsWith("serif")) return { width: 120 };
        return { width: 100 };
      },
    }),
  };

  assert.equal(isFontAvailable("Cubic 11", mockCanvas), true);
  assert.equal(isFontAvailable("細明體", mockCanvas), true);
  assert.equal(isFontAvailable("NonExistentFont123", mockCanvas), false);
  assert.equal(isFontAvailable("monospace", mockCanvas), true);
  assert.equal(isFontAvailable("PieTTY BBS Mono", mockCanvas), true);
  assert.equal(isFontAvailable("Sarasa TWBBS", mockCanvas), true);
  assert.equal(isFontAvailable("SymMingLiu", mockCanvas), false);
  assert.equal(isFontAvailable("", mockCanvas), false);

  let capturedFonts = [];
  const captureCanvas = {
    getContext: () => ({
      set font(val) {
        capturedFonts.push(val);
      },
      measureText: () => ({ width: 100 }),
    }),
  };
  isFontAvailable('Test\\Font"Name', captureCanvas);
  assert(
    capturedFonts.some((f) => f.includes('"Test\\\\Font\\"Name"')),
    "Backslashes and double quotes should both be escaped in canvas font string",
  );

  const filtered = filterAvailableFonts(
    ["MingLiu", "Cubic 11", "NonExistentFont123", "PieTTY BBS Mono", "monospace"],
    mockCanvas,
  );
  assert.deepEqual(filtered, ["Cubic 11", "PieTTY BBS Mono", "monospace"]);
});

test("FontManager renders 3-slot selectors, live preview, device font query, and custom font validation", () => {
  const fontManagerPath = path.resolve(
    "src/components/Settings/FontManager.js",
  );
  const src = fs.readFileSync(fontManagerPath, "utf-8");

  assert(
    src.includes('"queryLocalFonts" in window'),
    "FontManager should check queryLocalFonts in window",
  );
  assert(
    src.includes("!canQueryLocalFonts") && src.includes('value="__custom__"'),
    "FontManager select should show custom font option only when queryLocalFonts is unsupported",
  );
  assert(
    src.includes("PRESET_CJK_FONTS") &&
      src.includes("PRESET_ASCII_FONTS") &&
      src.includes("SYMBOL_FONT_OPTIONS") &&
      src.includes("filterAvailableFonts(presetFonts)"),
    "FontManager should filter CJK/ASCII preset fonts by availability and render symbol options",
  );
  assert(
    src.includes("FontManager__PreviewBox") &&
      src.includes("isFontAvailable(target)") &&
      src.includes("options_fontList_notFound"),
    "FontManager should render unified live preview and validate custom font existence",
  );
  assert(
    src.includes("this.handleQueryLocalFonts") &&
      src.includes("this.handleRestoreDefault"),
    "FontManager should expose query local fonts and restore default actions",
  );

  const zhMessages = JSON.parse(
    fs.readFileSync(path.resolve("src/_locales/zh_TW/messages.json"), "utf-8"),
  );
  const enMessages = JSON.parse(
    fs.readFileSync(path.resolve("src/_locales/en/messages.json"), "utf-8"),
  );
  for (const key of [
    "options_fontStyle",
    "options_fontStyle_sans",
    "options_fontStyle_serif",
    "options_fontCjk",
    "options_fontCjk_auto",
    "options_fontAscii",
    "options_fontAscii_piettyBbsMono",
    "options_fontAscii_sarasaTwbbs",
    "options_fontAscii_followCjk",
    "options_fontSymbol",
    "options_fontSymbol_none",
    "options_fontWeight",
    "options_fontWeight_200",
    "options_fontWeight_300",
    "options_fontWeight_400",
    "options_fontWeight_600",
    "options_fontList_customOption",
    "options_fontList_customPlaceholder",
    "options_fontList_backToSelect",
    "options_fontList_notFound",
  ]) {
    assert(zhMessages[key]?.message, `Missing zh_TW key ${key}`);
    assert(enMessages[key]?.message, `Missing en key ${key}`);
  }
});

test("resolveFontStacks, extractFontSlotsFromFontFace, and isBbsSymbolChar separate CJK/ASCII/Symbol cleanly", () => {
  assert(PRESET_CJK_FONTS.includes("Heiti TC"));
  assert(PRESET_CJK_FONTS.includes("BiauKaiTC"));
  assert(PRESET_ASCII_FONTS.includes("Sarasa TWBBS"));
  assert(PRESET_ASCII_FONTS.includes("Menlo"));
  assert.deepEqual(SYMBOL_FONT_OPTIONS, [
    "PieTTY TWBBS Symbols",
    "none",
  ]);

  // The symbol slot falls back directly to CJK without chaining Sarasa TWBBS
  const piettyStacks = resolveFontStacks({
    fontCjk: "Heiti TC",
    fontAscii: "PieTTY BBS Mono",
    fontSymbol: "PieTTY TWBBS Symbols",
  });
  assert.equal(parseFontList(piettyStacks.asciiFont)[0], "PieTTY BBS Mono");
  assert(!parseFontList(piettyStacks.asciiFont).includes("Sarasa TWBBS"));
  assert.deepEqual(parseFontList(piettyStacks.symbolFont).slice(0, 2), [
    "PieTTY TWBBS Symbols",
    "Heiti TC",
  ]);
  assert(!parseFontList(piettyStacks.symbolFont).includes("Sarasa TWBBS"));
  assert.deepEqual(
    extractFontSlotsFromFontFace(piettyStacks.fontFace),
    { fontCjk: "Heiti TC", fontAscii: "PieTTY BBS Mono", fontSymbol: "PieTTY TWBBS Symbols" },
  );

  // Distinct CJK + ASCII + Symbol slots
  const stacks = resolveFontStacks({
    fontCjk: "Heiti TC",
    fontAscii: "Menlo",
    fontSymbol: "PieTTY TWBBS Symbols",
  });
  assert.equal(parseFontList(stacks.cjkFont)[0], "Heiti TC");
  assert(!parseFontList(stacks.cjkFont).includes("Menlo"));
  assert(!parseFontList(stacks.cjkFont).includes("Sarasa TWBBS"));
  assert.equal(parseFontList(stacks.asciiFont)[0], "Menlo");
  assert.equal(parseFontList(stacks.symbolFont)[0], "PieTTY TWBBS Symbols");

  // Follow CJK / none symbol
  const follow = resolveFontStacks({
    fontCjk: "PingFang TC",
    fontAscii: "",
    fontSymbol: "none",
  });
  assert.equal(follow.asciiFont, follow.cjkFont);
  assert.equal(follow.symbolFont, follow.cjkFont);

  // Extract slots from legacy fontFace strings
  assert.deepEqual(
    extractFontSlotsFromFontFace(
      "'Sarasa TWBBS', 'Microsoft JhengHei', 'PingFang TC', MingLiu, monospace",
    ),
    { fontCjk: "", fontAscii: "Sarasa TWBBS", fontSymbol: "PieTTY TWBBS Symbols" },
  );
  assert.deepEqual(
    extractFontSlotsFromFontFace("Consolas, SymMingLiu, 'Heiti TC', monospace"),
    { fontCjk: "Heiti TC", fontAscii: "Consolas", fontSymbol: "PieTTY TWBBS Symbols" },
  );
  assert.deepEqual(
    extractFontSlotsFromFontFace("SymMingLiu, 'Heiti TC', monospace"),
    { fontCjk: "Heiti TC", fontAscii: "PieTTY BBS Mono", fontSymbol: "PieTTY TWBBS Symbols" },
  );
  assert.deepEqual(
    extractFontSlotsFromFontFace("Consolas, 'PieTTY BBS Mono', 'Heiti TC', monospace"),
    { fontCjk: "Heiti TC", fontAscii: "Consolas", fontSymbol: "PieTTY TWBBS Symbols" },
  );
  assert.deepEqual(
    extractFontSlotsFromFontFace("'Heiti TC', monospace"),
    { fontCjk: "Heiti TC", fontAscii: "", fontSymbol: "none" },
  );

  // BBS symbol classification
  assert.equal(isBbsSymbolChar("─"), true);
  assert.equal(isBbsSymbolChar("★"), true);
  assert.equal(isBbsSymbolChar("①"), true);
  assert.equal(isBbsSymbolChar("α"), true);
  assert.equal(isBbsSymbolChar("中"), false);
  assert.equal(isBbsSymbolChar("A"), false);
  assert.equal(isBbsSymbolCodePoint(0x2502), true);
  assert.equal(isBbsSymbolCodePoint(0x4e2d), false);
});

test("hasCjkGlyphs, filterCjkFonts, and filterAsciiFonts distinguish CJK vs pure-Latin vs non-Latin fonts", () => {
  // Mock canvas rendering distinct alpha patterns for CJK vs Latin vs Arabic-only fonts
  const makeProbeCanvas = () => {
    let curFont = "";
    let curText = "";
    return {
      width: 0,
      height: 0,
      getContext: () => ({
        set font(v) {
          curFont = v;
        },
        clearRect() {},
        fillText(t) {
          curText = t;
        },
        getImageData(_x, _y, w, h) {
          const data = new Uint8ClampedArray(w * h * 4);
          const isCjkText = curText.includes("永");
          let sig = 1; // sans-serif default
          if (curFont.includes("serif") && !curFont.includes("sans-serif")) {
            sig = 2;
          } else if (curFont.includes("monospace")) {
            sig = 3;
          }
          if (isCjkText) {
            if (curFont.includes('"Heiti TC"')) sig = 10;
            else if (curFont.includes('"PingFang TC"')) sig = 1; // matches sans-serif, differs from serif!
            else if (curFont.includes('"BiauKaiTC"')) sig = 11;
            // Menlo / Arial / Geeza Pro fall back to sans-serif/serif/monospace
          } else {
            if (curFont.includes('"Menlo"')) sig = 20;
            else if (curFont.includes('"Heiti TC"')) sig = 21;
            else if (curFont.includes('"PingFang TC"')) sig = 1; // matches sans-serif, differs from serif!
            // Geeza Pro (Arabic-only) has no ASCII -> falls back to generic
          }
          data[3] = sig;
          return { data };
        },
      }),
    };
  };

  const c = makeProbeCanvas();
  assert.equal(hasCjkGlyphs("Heiti TC", c), true);
  assert.equal(hasCjkGlyphs("PingFang TC", c), true);
  assert.equal(hasCjkGlyphs("BiauKaiTC", c), true);
  assert.equal(hasCjkGlyphs("Menlo", c), false);
  assert.equal(hasCjkGlyphs("Arial", c), false);
  assert.equal(hasCjkGlyphs("Sarasa TWBBS", c), false);

  assert.deepEqual(
    filterCjkFonts(["Menlo", "Heiti TC", "PingFang TC", "Arial", "Sarasa TWBBS", "BiauKaiTC"], c),
    ["Heiti TC", "PingFang TC", "BiauKaiTC"],
  );

  assert.equal(hasAsciiGlyphs("Menlo", c), true);
  assert.equal(hasAsciiGlyphs("Sarasa TWBBS", c), true);
  assert.equal(hasAsciiGlyphs("Geeza Pro", c), false);
  assert.deepEqual(
    filterAsciiFonts(["Menlo", "Geeza Pro", "Heiti TC", "Sarasa TWBBS"], c),
    ["Menlo", "Heiti TC", "Sarasa TWBBS"],
  );

  // getAutoCjkFontName & resolveFontStacks pick native CJK font per OS (Apple/Windows/Linux)
  const allFontsCanvas = {
    getContext: () => ({
      _font: "",
      set font(v) { this._font = v; },
      measureText() {
        const has =
          this._font.includes('"PingFang TC"') ||
          this._font.includes('"Microsoft JhengHei"') ||
          this._font.includes('"Noto Sans Mono CJK TC"');
        return { width: has ? 555 : 500 };
      },
    }),
  };
  const macNav = { platform: "MacIntel", userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)" };
  const winNav = { platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" };
  const linuxNav = { platform: "Linux x86_64", userAgent: "Mozilla/5.0 (X11; Linux x86_64)" };
  assert.equal(getDefaultCjkFallback(macNav)[0], "PingFang TC");
  assert.equal(getDefaultCjkFallback(winNav)[0], "Microsoft JhengHei");
  assert.equal(getDefaultCjkFallback(linuxNav)[0], "Noto Sans Mono CJK TC");
  assert.equal(getAutoCjkFontName(allFontsCanvas, macNav), "PingFang TC");
  assert.equal(getAutoCjkFontName(allFontsCanvas, winNav), "Microsoft JhengHei");
  assert.equal(getAutoCjkFontName(allFontsCanvas, linuxNav), "Noto Sans Mono CJK TC");
  assert.equal(parseFontList(resolveFontStacks({ nav: macNav }).cjkFont)[0], "PingFang TC");
  assert.equal(parseFontList(resolveFontStacks({ nav: winNav }).cjkFont)[0], "Microsoft JhengHei");
  assert.equal(parseFontList(resolveFontStacks({ nav: linuxNav }).cjkFont)[0], "Noto Sans Mono CJK TC");
  assert.equal(getAutoCjkFontName(), null);
});

test("inspectFontBlobCoverage and classifyLocalFonts inspect real SFNT cmap tables accurately", async () => {
  // Build minimal valid SFNT buffers with format-4 cmap for TC+ASCII vs ASCII-only vs non-Latin
  function makeMockSfntBlob(codepoints) {
    const sorted = [...codepoints].sort((a, b) => a - b);
    const segs = sorted.map((cp, idx) => ({ start: cp, end: cp, delta: (idx + 1 - cp) & 0xffff }));
    segs.push({ start: 0xffff, end: 0xffff, delta: 1 });
    const segCount = segs.length;
    const segCountX2 = segCount * 2;
    const subLen = 14 + 2 + segCount * 8;
    const cmapLen = 4 + 8 + subLen;
    const total = 12 + 16 + cmapLen;
    const buf = new ArrayBuffer(total);
    const v = new DataView(buf);
    v.setUint32(0, 0x00010000, false);
    v.setUint16(4, 1, false); // numTables = 1
    v.setUint32(12, 0x636d6170, false); // 'cmap'
    v.setUint32(20, 28, false); // offset
    v.setUint32(24, cmapLen, false); // length
    // cmap header
    v.setUint16(28, 0, false);
    v.setUint16(30, 1, false); // 1 subtable
    v.setUint16(32, 3, false); // platform 3 (Windows)
    v.setUint16(34, 1, false); // encoding 1 (Unicode BMP)
    v.setUint32(36, 12, false); // subtable offset from cmap start
    const s = 40;
    v.setUint16(s, 4, false); // format 4
    v.setUint16(s + 2, subLen, false);
    v.setUint16(s + 6, segCountX2, false);
    let p = s + 14;
    for (const seg of segs) { v.setUint16(p, seg.end, false); p += 2; }
    p += 2; // reservedPad
    for (const seg of segs) { v.setUint16(p, seg.start, false); p += 2; }
    for (const seg of segs) { v.setInt16(p, seg.delta, false); p += 2; }
    for (const seg of segs) { v.setUint16(p, 0, false); p += 2; }
    return new Blob([buf]);
  }

  const tcBlob = makeMockSfntBlob([0x41, 0x67, 0x30, 0x570b, 0x9ad4, 0x9019, 0x9ebc]);
  const latinBlob = makeMockSfntBlob([0x41, 0x67, 0x30]);
  const scOnlyBlob = makeMockSfntBlob([0x41, 0x67, 0x30, 0x56fd, 0x4f53, 0x8fd9, 0x4e48]); // 国体这么 (no TC!)
  const arabicBlob = makeMockSfntBlob([0x0627, 0x0628]);

  assert.deepEqual(await inspectFontBlobCoverage(tcBlob), { hasCjk: true, hasAscii: true });
  assert.deepEqual(await inspectFontBlobCoverage(latinBlob), { hasCjk: false, hasAscii: true });
  assert.deepEqual(await inspectFontBlobCoverage(scOnlyBlob), { hasCjk: false, hasAscii: true });
  assert.deepEqual(await inspectFontBlobCoverage(arabicBlob), { hasCjk: false, hasAscii: false });

  const classified = await classifyLocalFonts([
    { family: "Heiti TC", style: "Light", blob: async () => tcBlob },
    { family: "Menlo", style: "Regular", blob: async () => latinBlob },
    { family: "SimHei", style: "Regular", blob: async () => scOnlyBlob },
    { family: "Geeza Pro", style: "Regular", blob: async () => arabicBlob },
    { family: "Sarasa TWBBS", style: "Regular", blob: async () => latinBlob },
  ]);
  assert.deepEqual(classified.cjkFonts, ["Heiti TC"]);
  assert.deepEqual(classified.asciiFonts, ["Heiti TC", "Menlo", "Sarasa TWBBS", "SimHei"]);
  assert.equal(classified.totalCount, 5);
});

test("font name localization resolves SFNT name table and well-known zh_TW names", async () => {
  // Every preset CJK font has a Traditional Chinese display name
  for (const font of PRESET_CJK_FONTS) {
    assert(
      WELL_KNOWN_ZH_TW_FONT_NAMES[font.toLowerCase()],
      `Missing well-known zh_TW name for preset CJK font: ${font}`,
    );
  }

  assert.equal(getLocalizedFontName("MingLiu", { locale: "zh_tw" }), "細明體");
  assert.equal(getLocalizedFontName("PMingLiU", { locale: "zh_tw" }), "新細明體");
  assert.equal(getLocalizedFontName("Microsoft JhengHei", { locale: "zh_tw" }), "微軟正黑體");
  assert.equal(getLocalizedFontName("PingFang TC", { locale: "zh_tw" }), "蘋方-繁");
  assert.equal(getLocalizedFontName("Heiti TC", { locale: "zh_tw" }), "黑體-繁");
  assert.equal(getLocalizedFontName("DFKai-SB", { locale: "zh_tw" }), "標楷體");
  assert.equal(getLocalizedFontName("BiauKaiTC", { locale: "zh_tw" }), "標楷體-繁");
  assert.equal(getLocalizedFontName("Sarasa Mono TC", { locale: "zh_tw" }), "等距更紗黑體 TC");
  assert.equal(getLocalizedFontName("monospace", { locale: "zh_tw" }), "系統等寬字型");
  assert.equal(getLocalizedFontName("Consolas", { locale: "zh_tw" }), "Consolas");
  assert.equal(getLocalizedFontName("MingLiu", { locale: "en_us" }), "MingLiu");
  assert.equal(getLocalizedFontName("PingFang TC", { locale: "en" }), "PingFang TC");

  // Priority: SFNT zh-TW (non-ASCII) > well-known zh-TW > SFNT zh-CN > canonical
  const localNames = {
    "my custom tc": { zhTw: "自訂黑體" },
    "noto sans cjk tc": { zhTw: "Noto Sans CJK TC" }, // ASCII-only -> falls back to well-known
    "some sc font": { zhCn: "某种字体" },
    "microsoft yahei": { zhCn: "微软雅黑" }, // well-known TC beats SFNT SC
  };
  assert.equal(
    getLocalizedFontName("My Custom TC", { locale: "zh_tw", localFontNames: localNames }),
    "自訂黑體",
  );
  assert.equal(
    getLocalizedFontName("Noto Sans CJK TC", { locale: "zh_tw", localFontNames: localNames }),
    "Noto 思源黑體 CJK",
  );
  assert.equal(
    getLocalizedFontName("Some SC Font", { locale: "zh_tw", localFontNames: localNames }),
    "某种字体",
  );
  assert.equal(
    getLocalizedFontName("Microsoft YaHei", { locale: "zh_tw", localFontNames: localNames }),
    "微軟雅黑體",
  );

  // Disambiguate colliding display names in the same select dropdown
  const labels = formatFontOptionLabels(["BiauKai", "DFKai-SB", "MingLiu"], {
    locale: "zh_tw",
  });
  assert.equal(labels.get("BiauKai"), "標楷體 (BiauKai)");
  assert.equal(labels.get("DFKai-SB"), "標楷體 (DFKai-SB)");
  assert.equal(labels.get("MingLiu"), "細明體");

  // Build minimal SFNT with a `name` table (Name ID 16 preferred over Name ID 1)
  function encodeUtf16Be(str) {
    const out = new Uint8Array(str.length * 2);
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      out[i * 2] = (code >> 8) & 0xff;
      out[i * 2 + 1] = code & 0xff;
    }
    return out;
  }
  function makeNameTable(records) {
    const encoded = records.map((r) => ({ ...r, bytes: encodeUtf16Be(r.str) }));
    const strBase = 6 + encoded.length * 12;
    const strBytesLen = encoded.reduce((sum, r) => sum + r.bytes.length, 0);
    const buf = new ArrayBuffer(strBase + strBytesLen);
    const v = new DataView(buf);
    const u8 = new Uint8Array(buf);
    v.setUint16(0, 0, false);
    v.setUint16(2, encoded.length, false);
    v.setUint16(4, strBase, false);
    let sPos = 0;
    for (let i = 0; i < encoded.length; i++) {
      const r = encoded[i];
      const off = 6 + i * 12;
      v.setUint16(off, r.plat ?? 3, false);
      v.setUint16(off + 2, r.enc ?? 1, false);
      v.setUint16(off + 4, r.lang, false);
      v.setUint16(off + 6, r.nameId, false);
      v.setUint16(off + 8, r.bytes.length, false);
      v.setUint16(off + 10, sPos, false);
      u8.set(r.bytes, strBase + sPos);
      sPos += r.bytes.length;
    }
    return new Uint8Array(buf);
  }

  const nameTbl = makeNameTable([
    { lang: 0x0404, nameId: 1, str: "微軟正黑體 Light" },
    { lang: 0x0404, nameId: 16, str: "微軟正黑體" },
    { lang: 0x0804, nameId: 16, str: "微软正黑体" },
    { lang: 0x0409, nameId: 16, str: "Microsoft JhengHei" },
  ]);
  const parsed = parseSfntLocalizedNames(new DataView(nameTbl.buffer), 0);
  assert.deepEqual(parsed, {
    zhTw: "微軟正黑體",
    zhCn: "微软正黑体",
    en: "Microsoft JhengHei",
  });

  // Wrap name table into SFNT blob and verify inspectFontBlob extracts localizedNames
  const sfntTotal = 12 + 16 + nameTbl.length;
  const sfntBuf = new ArrayBuffer(sfntTotal);
  const sv = new DataView(sfntBuf);
  sv.setUint32(0, 0x00010000, false);
  sv.setUint16(4, 1, false);
  sv.setUint32(12, 0x6e616d65, false); // 'name'
  sv.setUint32(20, 28, false);
  sv.setUint32(24, nameTbl.length, false);
  new Uint8Array(sfntBuf).set(nameTbl, 28);
  const info = await inspectFontBlob(new Blob([sfntBuf]), "Microsoft JhengHei");
  assert.deepEqual(info.localizedNames, { zhTw: "微軟正黑體", zhCn: "微软正黑体" });
});

test("getAsciiWidthRatio and getAsciiLetterSpacingEm compute letter-spacing compensation for Courier and wide monospace fonts", () => {
  // 1. Canvas measurement simulation: Courier (60px per 100px = 0.6em) vs MingLiu (50px per 100px = 0.5em)
  const courierCanvas = {
    getContext: () => ({
      measureText: (str) => ({ width: str.length * 60 }),
    }),
  };
  const mingliuCanvas = {
    getContext: () => ({
      measureText: (str) => ({ width: str.length * 50 }),
    }),
  };

  assert.equal(getAsciiWidthRatio("Courier, MingLiu", courierCanvas), 0.6);
  assert.equal(getAsciiLetterSpacingEm("Courier, MingLiu", courierCanvas), -0.1);

  assert.equal(getAsciiWidthRatio("MingLiu, monospace", mingliuCanvas), 0.5);
  assert.equal(getAsciiLetterSpacingEm("MingLiu, monospace", mingliuCanvas), 0);

  // 2. Fallback heuristic when canvas is unavailable
  assert.equal(getAsciiWidthRatio("Courier, 'Sarasa TWBBS', MingLiu", null), 0.6);
  assert.equal(getAsciiLetterSpacingEm("Courier, 'Sarasa TWBBS', MingLiu", null), -0.1);
  assert.equal(getAsciiLetterSpacingEm("'Courier New', MingLiu", null), -0.1);
  assert.equal(getAsciiLetterSpacingEm("Consolas, MingLiu", null), -0.05);
  assert.equal(getAsciiLetterSpacingEm("MingLiu, 'Sarasa TWBBS', monospace", null), 0);
  assert.equal(getAsciiWidthRatio("'PieTTY BBS Mono', monospace", null), 0.5);
});

test("wrapAsciiHtml wraps printable ASCII runs outside HTML tags in .term-ascii spans", () => {
  const input = '<span class="q1 b7"> [好讀模式] </span><span class="q2 b7">(100%) </span>';
  const output = wrapAsciiHtml(input);
  assert.equal(
    output,
    '<span class="q1 b7"><span class="term-ascii"> [</span>好讀模式<span class="term-ascii">] </span></span><span class="q2 b7"><span class="term-ascii">(100%) </span></span>',
  );
});

test("TermView, EasyReading, ColorSegmentBuilder, and main.css prevent Courier width overflow and clipping", () => {
  const mainCss = fs.readFileSync(path.resolve("src/css/main.css"), "utf-8");
  const termViewSrc = fs.readFileSync(path.resolve("src/js/term_view.js"), "utf-8");
  const easyReadingSrc = fs.readFileSync(
    path.resolve("src/plugins/easy_reading/EasyReading.js"),
    "utf-8",
  );
  const wordBuilderSrc = fs.readFileSync(
    path.resolve("src/components/Row/WordSegmentBuilder/index.js"),
    "utf-8",
  );

  // 1. CSS defines .term-ascii letter-spacing using --term-ascii-ls
  assert(
    mainCss.includes(".term-ascii") &&
      mainCss.includes("letter-spacing: var(--term-ascii-ls, 0px)"),
    "main.css must define .term-ascii with letter-spacing: var(--term-ascii-ls, 0px)",
  );

  // 2. WordSegmentBuilder wraps 1-column ASCII runs in .term-ascii spans
  assert(
    wordBuilderSrc.includes('className="term-ascii"'),
    "WordSegmentBuilder must wrap non-DBCS ASCII characters in .term-ascii spans",
  );

  // 3. TermView sets --term-ascii-ls on termWin and emits asciiLetterSpacing
  assert(
    termViewSrc.includes("getAsciiLetterSpacingEm(this.fontFace)") &&
      termViewSrc.includes("setProperty('--term-ascii-ls', this.asciiLetterSpacing)"),
    "TermView must calculate asciiLetterSpacing and set --term-ascii-ls on termWin",
  );

  // 4. EasyReading sets --term-ascii-ls on overlay and scales --term-chw when container is narrow
  assert(
    easyReadingSrc.includes("setProperty('--term-ascii-ls', ls)") &&
      easyReadingSrc.includes("wrapAsciiHtml"),
    "EasyReading must set --term-ascii-ls on overlay and wrap prompt ASCII runs",
  );

  // 5. TermView initializes chw/chh/fixedResize in constructor and refreshes on document.fonts ready/loadingdone
  assert(
    termViewSrc.includes("this.fixedResize(this.fontSizePx)") &&
      termViewSrc.includes("document.fonts.ready") &&
      termViewSrc.includes("loadingdone"),
    "TermView must initialize fixedResize in constructor and listen to document.fonts for DOM mode",
  );
});

test("getAsciiWidthRatio and getAsciiLetterSpacingEm prevent squished text in DOM mode at startup before bundled webfonts load or with proportional fonts", () => {
  // 1. Proportional font simulation (e.g. PingFang TC where 'M' is 85px and 'i' is 25px)
  const pingfangCanvas = {
    getContext: () => ({
      measureText: (str) => ({
        width: str.includes("M") ? str.length * 85 : str.length * 25,
      }),
    }),
  };
  assert.equal(
    getAsciiWidthRatio("'PingFang TC', sans-serif", pingfangCanvas),
    0.5,
    "Proportional fonts where width('M') !== width('i') must not return 0.85 ratio",
  );
  assert.equal(
    getAsciiLetterSpacingEm("'PingFang TC', sans-serif", pingfangCanvas),
    0,
    "Proportional fonts must receive 0 letter-spacing instead of -0.35em squishing",
  );

  // 2. Browser startup simulation where MingLiu is not installed and SymMingLiu woff2 is not yet loaded in Canvas
  const origDoc = globalThis.document;
  try {
    globalThis.document = {
      createElement: (tag) => {
        if (tag === "canvas") {
          return {
            getContext: () => ({
              font: "",
              measureText(str) {
                // Simulate macOS without MingLiu: only PingFang TC / monospace are installed in Canvas
                if (this.font.includes("MingLiu") && !this.font.includes("PingFang")) {
                  // Uninstalled font falls back to default in isFontAvailable check
                  return { width: str.length * 50 };
                }
                // If Canvas falls back to proportional PingFang TC for M vs i
                if (str === "MMMMMMMMMM") return { width: 850 };
                if (str === "iiiiiiiiii") return { width: 250 };
                return { width: str.length * 50 };
              },
            }),
          };
        }
        return null;
      },
    };

    const defaultStack =
      "MingLiu,'Sarasa TWBBS','Noto Sans Mono CJK TC','PingFang TC',monospace";
    assert.equal(
      getAsciiWidthRatio(defaultStack),
      0.5,
      "Default font stack with Sarasa TWBBS must resolve to 0.5em even before webfont loads in Canvas",
    );
    assert.equal(
      getAsciiLetterSpacingEm(defaultStack),
      0,
      "Default font stack must have 0 letter-spacing at startup in DOM mode",
    );
  } finally {
    globalThis.document = origDoc;
  }
});

test("Sarasa TWBBS and PieTTY BBS Mono bundled multi-weight webfonts are valid WOFF2", () => {
  const weightFiles = [
    "sarasa-twbbs-extralight.woff2",
    "sarasa-twbbs-light.woff2",
    "sarasa-twbbs.woff2",
    "sarasa-twbbs-semibold.woff2",
    "pietty-bbs-mono-ascii-extralight.woff2",
    "pietty-bbs-mono-ascii-light.woff2",
    "pietty-bbs-mono-ascii.woff2",
    "pietty-bbs-mono-ascii-semibold.woff2",
    "pietty-twbbs-symbols-extralight.woff2",
    "pietty-twbbs-symbols-light.woff2",
    "pietty-twbbs-symbols.woff2",
    "pietty-twbbs-symbols-semibold.woff2",
  ];
  const licensePath = path.resolve("src/fonts/OFL-Sarasa.txt");
  const piettyLicensePath = path.resolve("src/fonts/OFL-PieTTY-BBS-Mono.txt");
  const mainCss = fs.readFileSync(path.resolve("src/css/main.css"), "utf-8");

  for (const file of weightFiles) {
    const buf = fs.readFileSync(path.resolve("src/fonts", file));
    assert.equal(
      buf.subarray(0, 4).toString("ascii"),
      "wOF2",
      `${file} must have valid WOFF2 signature`,
    );
    assert(
      mainCss.includes(`../fonts/${file}`),
      `main.css must declare @font-face for ${file}`,
    );
  }
  assert(fs.existsSync(licensePath), "OFL-Sarasa.txt license must accompany the font");
  assert(fs.existsSync(piettyLicensePath), "OFL-PieTTY-BBS-Mono.txt license must accompany the font");
  assert(!fs.existsSync(path.resolve("src/fonts/symmingliu.woff2")), "symmingliu.woff2 should be removed");

  const defaultList = parseFontList(DEFAULT_PREFS.fontFace);
  assert.equal(defaultList[0], "PieTTY BBS Mono");
  assert.equal(defaultList[1], "PieTTY TWBBS Symbols");
  assert.equal(defaultList[2], "Microsoft JhengHei");
  assert.equal(defaultList[3], "PingFang TC");
  assert(!defaultList.includes("Sarasa TWBBS"));
  assert.deepEqual(defaultList.slice(-2), ["MingLiu", "monospace"]);
  assert(!defaultList.includes("PMingLiU"));
  assert.equal(DEFAULT_PREFS.fontAscii, "PieTTY BBS Mono");
  assert.equal(DEFAULT_PREFS.fontSymbol, "PieTTY TWBBS Symbols");
  assert.equal(DEFAULT_PREFS.fontCjk, "");

  assert.equal(getAsciiWidthRatio(DEFAULT_PREFS.fontFace, null), 0.5);
  assert.equal(getAsciiLetterSpacingEm(DEFAULT_PREFS.fontFace, null), 0);

  assert.equal(isBbsSymbolFont("Sarasa TWBBS"), true);
  assert.equal(isBbsSymbolFont("PieTTY BBS Mono"), true);
  assert.equal(isBbsSymbolFont("SymMingLiu"), false);
  assert.equal(isBbsSymbolFont("Microsoft JhengHei"), false);
});

test("replaceSymMingLiu only swaps SymMingLiu and leaves other fonts alone", () => {
  assert.equal(
    replaceSymMingLiu("MingLiu,SymMingLiu,'PingFang TC',monospace"),
    "MingLiu, 'PieTTY TWBBS Symbols', 'PingFang TC', monospace",
  );
  assert.equal(
    replaceSymMingLiu("'PieTTY TWBBS Symbols', SymMingLiu, monospace"),
    "'PieTTY TWBBS Symbols', monospace",
  );
  assert.equal(
    replaceSymMingLiu("PMingLiU,MingLiu,monospace"),
    "PMingLiU,MingLiu,monospace",
  );
});

test("isFontAvailable trusts the probe font over width comparison", () => {
  const original = { document: globalThis.document, FontFace: globalThis.FontFace };
  const glyphs = { "CJK Only": "\u6c38", "ASCII Only": "A" };
  const ctx = {
    font: "",
    measureText(ch) {
      const [first] = parseFontList(this.font.replace(/^\S+ /, ""));
      return { width: glyphs[first] === ch ? 100 : 300 };
    },
  };
  try {
    globalThis.FontFace = class {
      constructor(family) {
        this.family = family;
        this.status = "loaded";
      }
    };
    globalThis.document = {
      fonts: new Set(),
      createElement: () => ({ getContext: () => ctx }),
    };
    assert.equal(isFontAvailable("CJK Only"), true);
    assert.equal(isFontAvailable("ASCII Only"), true);
    assert.equal(isFontAvailable("Missing"), false);
    assert.deepEqual(filterAvailableFonts(["Missing", "CJK Only"]), ["CJK Only"]);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

test("resetMissingFontSlots resets missing fonts and whatever followed them", () => {
  const defaults = {
    fontCjk: "",
    fontAscii: "PieTTY BBS Mono",
    fontSymbol: "PieTTY TWBBS Symbols",
  };
  const reset = (fontCjk, fontAscii, fontSymbol, ...installed) =>
    Object.values(
      resetMissingFontSlots({ fontCjk, fontAscii, fontSymbol }, defaults, {
        checkFontAvailable: (f) => installed.includes(f),
      }),
    );
  const all = Object.values(defaults);

  assert.deepEqual(reset("MingLiu", "", "none", "MingLiu"), ["MingLiu", "", "none"]);
  assert.deepEqual(reset("MingLiu", "", "none"), all);
  // An installed ASCII font was not following, so it stays.
  assert.deepEqual(reset("MingLiu", "Menlo", "none", "Menlo"), ["", "Menlo", all[2]]);
  assert.deepEqual(reset("Heiti TC", "Consolas", "none", "Heiti TC"), ["Heiti TC", all[1], "none"]);
  // Following the automatic CJK font is a valid choice.
  assert.deepEqual(reset("", "", "none"), ["", "", "none"]);
});

test("getFontStyleSlots needs both MingLiu and a preset sans font", () => {
  const nav = { platform: "Win32", userAgent: "Windows" };
  const slotsWith = (...fonts) =>
    getFontStyleSlots({ checkFontAvailable: (f) => fonts.includes(f), nav });

  assert.equal(slotsWith("Microsoft JhengHei"), null);
  assert.equal(slotsWith("MingLiu", "DFKai-SB"), null);

  const both = slotsWith("MingLiu", "Microsoft JhengHei");
  assert.deepEqual(both.sans, {
    fontCjk: "",
    fontAscii: "Sarasa TWBBS",
    fontSymbol: "PieTTY TWBBS Symbols",
  });
  assert.deepEqual(both.serif, {
    fontCjk: "MingLiu",
    fontAscii: "",
    fontSymbol: "PieTTY TWBBS Symbols",
  });

  // Not in the auto fallback chain, so it must be named explicitly.
  assert.equal(
    slotsWith("MingLiu", "Sarasa Mono TC").sans.fontCjk,
    "Sarasa Mono TC",
  );
});

test("serializeFontList quotes names that are not CSS identifiers", () => {
  assert.equal(
    serializeFontList(["jf-openhuninn-2.1", "細明體", "MingLiu", "3270"]),
    "'jf-openhuninn-2.1', 細明體, MingLiu, '3270'",
  );
});

test("symbol font has a Traditional Chinese display name", () => {
  const [font] = SYMBOL_FONT_OPTIONS;
  assert.equal(getLocalizedFontName(font, { locale: "zh_TW" }), "PieTTY台灣BBS符號");
  assert.equal(getLocalizedFontName(font, { locale: "en" }), "PieTTY TWBBS Symbols");
});
