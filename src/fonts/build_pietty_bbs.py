"""Build PieTTY BBS Serif, Mono or Sans from the 512-codepoint BBS repertoire.

ptt-term uses the four Mono weights. Put the upstream fonts listed in README.md
in one directory, then run:
    python3 build_pietty_bbs.py --mono-weights --sources-dir ./sources
    python3 build_pietty_symbols.py

The other families need the extra inputs of the PieTTY project.
"""
# Contributed by priv@.
from argparse import ArgumentParser
from collections import Counter
from hashlib import sha256
from pathlib import Path
from typing import NamedTuple

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.misc.bezierTools import splitLine, splitQuadratic
from fontTools.misc.roundTools import otRound
from fontTools.misc.transform import Transform
from fontTools.pens.basePen import BasePen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

from build_sarasa_twbbs import ASCII_RANGES, BIG5_RANGES, expand_ranges

ROOT = Path(__file__).resolve().parent
CJK = Path("/usr/share/fonts/opentype/noto")
SOURCES = {
    "ascii": (ROOT / "sources/Inconsolata-Regular.ttf", -1),
    "serif": (ROOT / "sources/NotoSerifCJK-Regular.ttc", 3),
    "mono": (ROOT / "sources/NotoSansMono-Regular.ttf", -1),
    "math": (ROOT / "sources/NotoSansMath-Regular.ttf", -1),
}
FAMILY = "PieTTY BBS Serif"
FILENAME = "PieTTY-BBS-Serif-Regular.ttf"
VERSION = "1.001"
SERIF_PREVIOUS_VERSION = "1.00"
SERIF_VERSION = "1.001"
SERIF_FILENAME = f"PieTTY-BBS-Serif-Regular-{SERIF_VERSION}.ttf"
SERIF_SOURCES = {key: SOURCES[key] for key in ("serif", "mono", "math")}
MONO_FAMILY = "PieTTY BBS Mono"
MONO_FILENAME = "PieTTY-BBS-Mono-Regular.ttf"
MONO_LEGACY_VERSION = "1.002"
MONO_LEGACY_FILENAME = "PieTTY-BBS-Mono-Regular-1.002.ttf"
MONO_TABLE_VERSION = "1.003"
MONO_TABLE_FILENAME = "PieTTY-BBS-Mono-Regular-1.003.ttf"
MONO_LICENSE = "OFL-PieTTY-BBS-Mono.txt"
MONO_WEIGHTS = (("ExtraLight", 200, "-extralight"), ("Light", 300, "-light"),
                ("Regular", 400, ""), ("SemiBold", 600, "-semibold"))
SANS_FAMILY = "PieTTY BBS Sans"
SANS_VERSION = "1.000"
SANS_FILENAME = f"PieTTY-BBS-Sans-Regular-{SANS_VERSION}.ttf"
SANS2_FAMILY = "PieTTY BBS Sans 2"
SANS2_PREVIOUS_VERSION = "2.000"
SANS2_VERSION = "2.001"
SANS2_FILENAME = f"PieTTY-BBS-Sans-2-Regular-{SANS2_VERSION}.ttf"
SANS_CJK_SOURCE = (ROOT / "sources/NotoSansCJK-Regular.ttc", 8)
SANS2_SOURCES = {"sans": SANS_CJK_SOURCE, "mono": SOURCES["mono"], "math": SOURCES["math"]}
SANS_SOURCES = {"ascii": SOURCES["ascii"], **SANS2_SOURCES}
SQUARE_UNITS = range(0x338E, 0x33D6)
FULLWIDTH_LATIN = (*range(0xFF21, 0xFF3B), *range(0xFF41, 0xFF5B))
AUTHORS = ("Copyright (c) 2026, priv@.\n"
           "Copyright (c) 2026, Hung-Te Lin (piaip, https://github.com/hungte).")
UPM = 1000
ASCENT = 800
DESCENT = ASCENT - UPM
LINE_FEED = 0x000A
# Shared least-squares fit of the two faces' 62 ASCII letter/digit tops
# to Inconsolata Regular 3.100, rounded to the nearest 0.1 percent.
ASCII_HEIGHT_SCALE = 0.843
SANS_DESCENDERS = frozenset(map(ord, "pqyjg"))
UNIFORM_PUNCTUATION = frozenset(map(ord, "()[]{}/\\"))
OVERLINE = 0x0305
CENTERED_TONE_MARKS = {0x02C7, 0x02CA, 0x02CB}
MONO_OUTLINE_SOURCES = {0x2225: 0x2016}
MONO_ADJUSTED = CENTERED_TONE_MARKS.union(MONO_OUTLINE_SOURCES)
SOURCE_X_SYMBOLS = {0x00B0, 0x00B8, 0xFF64}
FULLWIDTH_LOW_LINE = 0xFF3F
MONO_BASELINE_OUTLINE_SOURCES = {0x00AF: 0xFFE3, 0x02CD: FULLWIDTH_LOW_LINE}
MONO_BASELINE_SYMBOLS = SOURCE_X_SYMBOLS.union(MONO_BASELINE_OUTLINE_SOURCES, {FULLWIDTH_LOW_LINE})


# OS/2 values that font menus and matching rely on.
FS_REGULAR = 1 << 6
FS_USE_TYPO_METRICS = 1 << 7
CODEPAGE_LATIN1 = 1 << 0
CODEPAGE_BIG5 = 1 << 20
PANOSE_WEIGHTS = {200: 3, 300: 4, 400: 5, 600: 7}


def is_adjoining(cp):
    return 0x2500 <= cp <= 0x259F or 0x25E2 <= cp <= 0x25E5


def mono_sources(directory, style):
    """The rules and the Noto Sans fallbacks keep the Regular weight."""
    return {
        "ascii": (directory / f"Inconsolata-{style}.ttf", -1),
        "serif": (directory / f"NotoSerifCJKtc-{style}.otf", -1),
        "rules": (directory / "NotoSerifCJKtc-Regular.otf", -1),
        "mono": (directory / "NotoSansMono-Regular.ttf", -1),
        "math": (directory / "NotoSansMath-Regular.ttf", -1),
    }


def codepoints():
    if not (ROOT / "bbs-symbols-80x24.txt").exists():
        return sorted([*expand_ranges(ASCII_RANGES + BIG5_RANGES), OVERLINE])
    text = (ROOT / "bbs-symbols-80x24.txt").read_text(encoding="utf-8")
    chars = sorted(set(map(ord, text)) - {LINE_FEED})
    if chr(LINE_FEED) not in text or len(chars) != 511 or chars[:95] != list(range(32, 127)):
        raise ValueError("Unexpected reference repertoire in bbs-symbols-80x24.txt")
    return chars


def sources_for(chars, cmaps, cjk="serif"):
    selected = {}
    ascii_source = "ascii" if "ascii" in cmaps else cjk
    for cp in chars:
        keys = (ascii_source,) if cp < 127 else (cjk, "mono", "math")
        for key in keys:
            if cp in cmaps[key]:
                selected[cp] = key
                break
        else:
            raise ValueError(f"No source glyph for U+{cp:04X}")
    return selected


def serif_halfwidth_cmap(font):
    """Use the Noto Serif CJK TC hwid alternates for printable ASCII."""
    cmap = font.getBestCmap().copy()
    gsub = font["GSUB"].table
    lookups = {i for record in gsub.FeatureList.FeatureRecord if record.FeatureTag == "hwid"
               for i in record.Feature.LookupListIndex}
    alternates = {src: dst for i in lookups for subtable in gsub.LookupList.Lookup[i].SubTable
                  for src, dst in subtable.mapping.items()}
    for cp in range(32, 127):
        name = alternates[cmap[cp]]
        if 2 * font["hmtx"][name][0] != font["head"].unitsPerEm:
            raise ValueError(f"Expected half-em hwid alternate for U+{cp:04X}")
        cmap[cp] = name
    return cmap


def initial_x(advance, width, mark):
    if mark:
        return -250  # An unshaped mark follows its base.
    return (width - advance) / 2 if width is not None else 0


def outline(font, glyph_set, source_name, width, mark=False):
    """Use the source's x origin when no centring width is supplied."""
    scale = UPM / font["head"].unitsPerEm
    dx = initial_x(glyph_set[source_name].width * scale, width, mark)
    recording = DecomposingRecordingPen(glyph_set)
    glyph_set[source_name].draw(recording)
    pen = TTGlyphPen(None)
    output = Cu2QuPen(pen, 0.5, reverse_direction=True) if "CFF " in font else pen
    recording.replay(TransformPen(output, Transform(scale, 0, 0, scale, dx, 0)))
    glyph = pen.glyph()
    glyph.recalcBounds(None)
    return glyph


def fit_to_cell(glyph, left, right, offset_y=0):
    if not glyph.numberOfContours:
        return 1, 0, 0

    # Leave room for rounding when the original outline is larger than the cell.
    width = glyph.xMax - glyph.xMin
    height = glyph.yMax - glyph.yMin
    scale = 1
    if width > right - left or height > UPM:
        scale = min((right - left - 1) / width, (UPM - 1) / height)
        glyph.coordinates.transform(((scale, 0), (0, scale)))
        glyph.coordinates.toInt()
        glyph.recalcBounds(None)

    dx = min(max(0, left - glyph.xMin), right - glyph.xMax)
    dy = min(max(offset_y, DESCENT - glyph.yMin), ASCENT - glyph.yMax)
    glyph.coordinates.translate((dx, dy))
    glyph.recalcBounds(None)
    if not (left <= glyph.xMin <= glyph.xMax <= right and
            DESCENT <= glyph.yMin <= glyph.yMax <= ASCENT):
        raise ValueError("Glyph outline exceeds the terminal cell")
    return scale, dx, dy


def fit_preserving_baseline(glyph, x_height, width=UPM):
    """Shorten only the overflowing ends while retaining the source baseline."""
    if glyph.yMin >= DESCENT and glyph.yMax <= ASCENT and 0 <= glyph.xMin <= glyph.xMax <= width:
        return
    # Keep the body, including the first 0.1 em below the baseline, at its original height.
    tail_start = DESCENT // 2
    for i, (x, y) in enumerate(glyph.coordinates):
        if glyph.yMin < DESCENT and y < tail_start:
            y = otRound(tail_start + (y - tail_start) * (DESCENT - tail_start) / (glyph.yMin - tail_start))
        elif glyph.yMax > ASCENT and y > x_height:
            y = otRound(x_height + (y - x_height) * (ASCENT - x_height) / (glyph.yMax - x_height))
        # Trim horizontal overhang without changing the bearing of in-cell points.
        glyph.coordinates[i] = (max(0, min(width, x)), y)
    glyph.recalcBounds(None)


def fit_punctuation(glyph, width, bottom, top):
    """Fit the original outline to the reference ink height, about the half-cell centre."""
    scale = (top - bottom) / (glyph.yMax - glyph.yMin)
    dx = (1 - scale) * width / 2
    dy = bottom - scale * glyph.yMin
    for i, (x, y) in enumerate(glyph.coordinates):
        glyph.coordinates[i] = otRound(x * scale + dx), otRound(y * scale + dy)
    glyph.recalcBounds(None)
    return scale, dx, dy


class HalfwidthHeightPen(BasePen):
    """Scale each side of y=0 independently, splitting crossing segments there."""

    def __init__(self, output, lower_scale):
        super().__init__(None)
        self.output = output
        self.lower_scale = lower_scale

    def point(self, p):
        x, y = p
        return x, y * (ASCII_HEIGHT_SCALE if y > 0 else self.lower_scale)

    def _moveTo(self, p):
        self.start = p
        self.output.moveTo(self.point(p))

    def _lineTo(self, end):
        start = self._getCurrentPoint()
        if start[1] * end[1] < 0:
            crossing = splitLine(start, end, 0, True)[0][-1]
            self.output.lineTo((crossing[0], 0))
        self.output.lineTo(self.point(end))

    def _qCurveToOne(self, control, end):
        points = (self._getCurrentPoint(), control, end)
        ys = [p[1] for p in points]
        pieces = splitQuadratic(*points, 0, True) if min(ys) < 0 < max(ys) else [points]
        for start, (cx, cy), stop in pieces:
            if start == (cx, cy) == stop:
                continue
            # The curve midpoint determines the side, even if a control
            # point is on the other side of the baseline.
            above = start[1] + 2 * cy + stop[1] > 0
            scale = ASCII_HEIGHT_SCALE if above else self.lower_scale
            self.output.qCurveTo((cx, cy * scale), self.point(stop))

    def _closePath(self):
        if self._getCurrentPoint() != self.start:
            self._lineTo(self.start)
        self.output.closePath()


class Adjustment(NamedTuple):
    cp: int
    source: str
    original_cp: int
    initial: float
    scale: float
    dx: int
    dy: int
    edits: str
    bounds: tuple


def thin_table_rules(glyph, cp):
    # Light rules are about 31/1000 em. Keep the Noto contours and their
    # terminal-cell endpoints. Heavy and diagonal rules already match the
    # reference weight.
    if 0x256D <= cp <= 0x2570:
        adjustment = "圓角細線 40 → 32"
        # The two arcs of each Noto corner share the corner of the cell
        # as their centre. Scale their radii from 480/520 to 484/516.
        cx = UPM if cp in (0x256D, 0x2570) else 0
        cy = DESCENT if cp in (0x256D, 0x256E) else ASCENT
        for i, (x, y) in enumerate(glyph.coordinates):
            dx, dy = x - cx, y - cy
            scale = 484/480 if dx*dx + dy*dy < 500**2 else 516/520
            glyph.coordinates[i] = cx + otRound(dx * scale), cy + otRound(dy * scale)
    elif cp == 0x2574 or (0x2500 <= cp <= 0x256C and cp != 0x2501):
        adjustment = "細線 40 → 32"
        if 0x2550 <= cp <= 0x256C:
            adjustment += "、雙線間距 40 → 120"
        # An axis is either single or double even at a mixed junction.
        # Map all its shared contour coordinates with the same rule.
        for axis, centre in enumerate((500, 300)):
            double = any(abs(p[axis] - centre) == 60 for p in glyph.coordinates)
            offsets = {20: 60, 60: 92} if double else {20: 16}
            for i, point in enumerate(glyph.coordinates):
                d = point[axis] - centre
                if abs(d) in offsets:
                    xy = list(point)
                    xy[axis] = centre + (offsets[abs(d)] if d > 0 else -offsets[abs(d)])
                    glyph.coordinates[i] = tuple(xy)
    else:
        return ""
    glyph.recalcBounds(None)
    return adjustment


def write_adjustments(path, dest, rows, x_height, family, version, protected_units):
    scaled = sum(row.scale != 1 for row in rows)
    local = sum(bool(row.edits) and row.cp in FULLWIDTH_LATIN for row in rows)
    unit_edits = {row.cp: row.edits for row in rows if row.cp in protected_units}
    unit_count = sum(bool(edits) for edits in unit_edits.values())
    table_count = sum(0x2500 <= row.cp <= 0x257F and bool(row.edits) for row in rows)
    if family == FAMILY:
        number = "08" if version == SERIF_PREVIOUS_VERSION else "10"
        links = (f"[{version} 字型](PieTTY-BBS-Serif-Regular-{version}.ttf) · "
                 f"[第 {number} 張字格例圖]({number}-pietty-bbs-serif-{version}.png)")
        latin_note = "半形 ASCII 取自 Noto Serif CJK TC 的 hwid 字形，依半形 x 高度與半格寬度修整越界筆畫。"
    elif family == SANS2_FAMILY:
        number = "07" if version == SANS2_PREVIOUS_VERSION else "09"
        links = (f"[{version} 字型](PieTTY-BBS-Sans-2-Regular-{version}.ttf) · "
                 f"[第 {number} 張字格例圖]({number}-pietty-bbs-sans-2-{version}.png)")
        latin_note = ""
    elif family == SANS_FAMILY:
        links = (f"[{version} 字型]({SANS_FILENAME}) · [第 05 張字格例圖](05-pietty-bbs-sans-{version}.png)"
                 " · [第 06 張原始輪廓](06-pietty-bbs-sans-raw-source.png)"
                 f" · [Mono {MONO_TABLE_VERSION} 明細](PIETTY-BBS-MONO-{MONO_TABLE_VERSION}-GLYPH-ADJUSTMENTS.md)")
        latin_note = ""
    else:
        links = (f"[{version} 字型]({MONO_TABLE_FILENAME}) · [第 04 張字格例圖](04-pietty-bbs-mono-{version}.png)"
                 " · [1.002 明細](PIETTY-BBS-MONO-GLYPH-ADJUSTMENTS.md)")
        latin_note = "全形 Ｗ 僅收短右上襯線。"
    lines = [
        f"# {family} {version} 字形調整明細", "",
        f"下表列出 {len(rows)} 個碼位的取形與定位規則。"
        f"其中 {scaled} 個字形等比縮小，{local} 個全形英文字母及 {unit_count} 個單位符號只做局部修整。", "",
        "1 em 為 1000 單位，字框上界 +800、下界 −200，來源與成品的基線均為 y = 0。"
        "表內的 X、Y 正值向右、向上。整字縮放與貼格位移依序套用。", "",
        "全形英文沿用來源字幅與基線。需要縮尾時，保留基線至 −100 的輪廓點，將 −100 以下的尾部壓到 −200。"
        f"需要縮頭時以全形 ｘ 的頂部（y = {x_height}）為界，壓縮上方筆畫到 +800。"
        f"{latin_note}「局部字形調整」記錄該方向的原始與成品邊界。", "",
        f"{table_count} 個表格線字形的細線由 40 調為 32 單位，雙線間距由 40 加寬至 120 單位。"
        "相鄰字格的單線及雙線共用接點。", "",
        links, "",
        "U+FF3F ＿ 的下緣貼齊字格底部（y = −200）。U+00B0 °、U+00B8 ¸ 與 U+FF64 ､ 保留來源輪廓的 X，前進寬皆為 1 em。"
        "U+00AF ¯ 採用 U+FFE3 ￣ 的字形與位置。U+02CD ˍ 採用貼底後的 U+FF3F ＿。", "",
        "## 單位符號", "",
        f"U+338E–U+33D5 已收錄 {len(protected_units)} 字，其中 {unit_count} 字有局部修整。"
        f"各字保留來源基線與 1000 單位字寬。y = −100 至 +{x_height} 的輪廓點保留來源高度。", "",
        "| 碼位 | 字元 | 來源輪廓的局部修整 |", "| --- | --- | --- |",
    ]
    for cp in protected_units:
        lines.append(f"| U+{cp:04X} | {chr(cp)} | {unit_edits.get(cp) or '沿用來源輪廓'} |")
    lines.extend([
        "", "## 全字型調整明細", "",
        "| Unicode | 字元 | 輪廓來源 | 初始 X | 整字縮放 | 貼格 X | 貼格 Y | 局部字形調整 | 成品邊界 |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |",
    ])
    def signed(value):
        return f"{value:+g}" if value else "0"
    for cp, source, original_cp, initial, scale, dx, dy, edits, bounds in rows:
        if original_cp != cp:
            source += f" 的 U+{original_cp:04X}"
        char = "◌̅" if cp == OVERLINE else chr(cp)
        ratio = "100%" if scale == 1 else f"**{100 * scale:.2f}%**"
        limits = f"({bounds[0]}, {bounds[1]})–({bounds[2]}, {bounds[3]})"
        lines.append(f"| U+{cp:04X} | `{char}` | {source} | {signed(initial)} | {ratio} | "
                     f"{signed(dx)} | {signed(dy)} | {edits or '—'} | `{limits}` |")
    lines.extend(["", "U+0305 為零寬組合上橫線，表內的虛線圓圈僅供辨識。U+2225 沿用 U+2016 的輪廓。", "",
                  f"成品 TTF SHA-256 為 `{sha256(Path(dest).read_bytes()).hexdigest()}`。"])
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def build(dest, mono=False, mono_version=MONO_TABLE_VERSION, report_path=None, *,
          sans=False, sans2=False, serif=False, baseline_reference=False,
          sources=SOURCES, style="Regular", weight=400):
    cjk = "serif"
    sans = sans or sans2
    if sans:
        cjk = "sans"
        if sans2:
            family, version, sources = SANS2_FAMILY, SANS2_VERSION, SANS2_SOURCES
        else:
            family, version, sources = SANS_FAMILY, SANS_VERSION, SANS_SOURCES
    elif serif:
        family, version, sources = FAMILY, SERIF_VERSION, SERIF_SOURCES
    elif mono:
        family, version = MONO_FAMILY, mono_version
    else:
        family, version = FAMILY, VERSION
    if baseline_reference:
        version = SERIF_PREVIOUS_VERSION if serif else SANS2_PREVIOUS_VERSION
    postscript_name = f"{family.replace(' ', '')}-{style}"
    chars = codepoints()
    fonts = {k: TTFont(p, fontNumber=i) for k, (p, i) in sources.items()}
    cjk_name = fonts[cjk]["name"].getDebugName(1)
    if sans and cjk_name != "Noto Sans Mono CJK TC":
        raise ValueError(f"Expected Noto Sans Mono CJK TC, found {cjk_name}")
    cmaps = {k: f.getBestCmap() for k, f in fonts.items()}
    if serif:
        if cjk_name != "Noto Serif CJK TC":
            raise ValueError(f"Expected Noto Serif CJK TC, found {cjk_name}")
        cmaps[cjk] = serif_halfwidth_cmap(fonts[cjk])
    sets = {k: f.getGlyphSet() for k, f in fonts.items()}
    adjust_ascii_height = (sans2 or serif) and not baseline_reference
    punctuation_bounds = {}
    if adjust_ascii_height:
        with TTFont(SOURCES["ascii"][0]) as reference:
            ref_set = reference.getGlyphSet()
            ref_cmap = reference.getBestCmap()
            for cp in UNIFORM_PUNCTUATION:
                ref = outline(reference, ref_set, ref_cmap[cp], UPM // 2)
                punctuation_bounds[cp] = (ref.yMin, ref.yMax)
    selected = sources_for(chars, cmaps, cjk)
    if "rules" in sources:
        selected.update({cp: "rules" for cp in chars if is_adjoining(cp)})
    preserve_baseline = serif or sans or (mono and version == MONO_TABLE_VERSION)
    outline_sources = dict(MONO_OUTLINE_SOURCES) if mono or preserve_baseline else {}
    if preserve_baseline:
        outline_sources.update(MONO_BASELINE_OUTLINE_SOURCES)
    selected.update({cp: selected[donor] for cp, donor in outline_sources.items()})
    protected_units = [cp for cp in chars if cp in SQUARE_UNITS]
    protected = set(FULLWIDTH_LATIN).union(protected_units) if preserve_baseline else set()
    rows = []
    if report_path and not preserve_baseline:
        raise ValueError(f"The adjustment report requires {MONO_FAMILY} {MONO_TABLE_VERSION} or {SANS_FAMILY}")
    if preserve_baseline:
        source = selected[0xFF58]  # Fullwidth x defines the fixed top of the lowercase body.
        x_height = outline(fonts[source], sets[source], cmaps[source][0xFF58], UPM).yMax
    if serif:
        ascii_x_height = outline(fonts[cjk], sets[cjk], cmaps[cjk][ord("x")], UPM // 2).yMax
    cmap = {cp: f"uni{cp:04X}" for cp in [LINE_FEED, *chars]}
    if preserve_baseline:
        # One glyph ID gives both low lines the same rasterizer hinting.
        cmap[0x02CD] = cmap[FULLWIDTH_LOW_LINE]
    ascii_source = selected[0x20]
    missing = outline(fonts[ascii_source], sets[ascii_source], ".notdef", 500)
    fit_to_cell(missing, 0, 500)
    glyphs = {".notdef": missing, cmap[LINE_FEED]: TTGlyphPen(None).glyph()}
    metrics = {".notdef": (500, missing.xMin), cmap[LINE_FEED]: (0, 0)}
    for cp in chars:
        outline_cp = outline_sources.get(cp, cp)
        key = selected[cp]
        width = 0 if cp == OVERLINE else 500 if cp < 127 else 1000
        centring_width = None if preserve_baseline and cp in SOURCE_X_SYMBOLS else width
        glyph = outline(fonts[key], sets[key], cmaps[key][outline_cp], centring_width, cp == OVERLINE)
        # Translate adjoining box, block and triangle outlines together.
        # Their CJK source cell runs from -120 to 880 at 1000 units per em.
        offset_y = DESCENT + 120 if is_adjoining(cp) else 0
        if (mono or preserve_baseline) and cp in CENTERED_TONE_MARKS:
            offset_y = round((ASCENT + DESCENT - glyph.yMin - glyph.yMax) / 2)
        elif preserve_baseline and outline_cp == FULLWIDTH_LOW_LINE:
            offset_y = DESCENT - glyph.yMin
        native_halfwidth = serif and cp < 127
        lower_scale = 1
        if cp in punctuation_bounds:
            scale, dx, dy = fit_punctuation(glyph, width, *punctuation_bounds[cp])
            edits = ["整字等比縮放至 Inconsolata 同字的上下界"]
        elif sans2 and adjust_ascii_height and cp in SANS_DESCENDERS:
            # Keep the source baseline; fit the descender before rounding the outline.
            lower_scale = min(1, DESCENT / glyph.yMin)
            scale, dx, dy = 1, 0, 0
            edits = [f"基線以下縮尾 {glyph.yMin} → {otRound(glyph.yMin * lower_scale)}"]
        elif cp in protected or native_halfwidth:
            x_min, x_max, y_min, y_max = glyph.xMin, glyph.xMax, glyph.yMin, glyph.yMax
            fit_preserving_baseline(glyph, ascii_x_height if native_halfwidth else x_height, width)
            edits = []
            if glyph.yMax != y_max:
                edits.append(f"縮頭 {y_max} → {glyph.yMax}")
            if glyph.yMin != y_min:
                edits.append(f"縮尾 {y_min} → {glyph.yMin}")
            if glyph.xMin != x_min:
                edits.append(f"收左緣 {x_min} → {glyph.xMin}")
            if glyph.xMax != x_max:
                edits.append(f"收右緣 {x_max} → {glyph.xMax}")
            scale, dx, dy = 1, 0, 0
        else:
            edits = []
            scale, dx, dy = fit_to_cell(glyph, -500 if cp == OVERLINE else 0, width, offset_y)
        if cp == ord("x"):
            original_ascii_x_height = glyph.yMax
        if adjust_ascii_height and cp < 127 and cp not in punctuation_bounds and glyph.yMax > 0:
            pen = TTGlyphPen(None)
            glyph.draw(HalfwidthHeightPen(pen, lower_scale), None)
            glyph = pen.glyph(dropImpliedOnCurves=True)
            glyph.recalcBounds(None)
            edits.append(f"基線以上字高縮為 {ASCII_HEIGHT_SCALE:.1%}")
        if preserve_baseline:
            adjustment = thin_table_rules(glyph, cp)
            if adjustment:
                edits.append(adjustment)
        if report_path and glyph.numberOfContours:
            advance = sets[key][cmaps[key][outline_cp]].width * UPM / fonts[key]["head"].unitsPerEm
            initial = initial_x(advance, centring_width, cp == OVERLINE)
            if initial or scale != 1 or dx or dy or edits or cp != outline_cp or centring_width is None:
                source = fonts[key]["name"].getDebugName(1)
                bounds = glyph.xMin, glyph.yMin, glyph.xMax, glyph.yMax
                rows.append(Adjustment(cp, source, outline_cp, initial, scale, dx, dy, "、".join(edits), bounds))
        if cp == outline_cp or cmap[cp] != cmap[outline_cp]:
            glyphs[cmap[cp]] = glyph
            metrics[cmap[cp]] = (width, glyph.xMin)

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=0)
    fb.setupOS2(version=4, fsSelection=FS_REGULAR | FS_USE_TYPO_METRICS,
                ulCodePageRange1=CODEPAGE_LATIN1 | CODEPAGE_BIG5, ulCodePageRange2=0,
                sTypoAscender=ASCENT, sTypoDescender=DESCENT, sTypoLineGap=0,
                usWinAscent=ASCENT, usWinDescent=-DESCENT, fsType=0, usWeightClass=weight,
                sxHeight=glyphs[cmap[ord("x")]].yMax, sCapHeight=glyphs[cmap[ord("H")]].yMax)
    if serif:
        license_file = f"PieTTY-BBS-Serif-{version}-OFL.txt"
    elif sans2:
        license_file = "PieTTY-BBS-Sans-2-OFL.txt"
    else:
        license_file = "PieTTY-BBS-Sans-OFL.txt" if sans else "PieTTY-BBS-Serif-OFL.txt"
    if "rules" in sources:
        notice = (ROOT / MONO_LICENSE).read_text(encoding="utf-8").partition("\n-----")[0].rstrip()
    else:
        notice = (ROOT / license_file).read_text(encoding="utf-8")
    if sans2 and baseline_reference:
        notice = notice.replace(f"Regular, version {SANS2_VERSION}", f"Regular, version {version}", 1)
    if mono:
        notice = notice.replace(f"{FAMILY} Regular, version {VERSION}",
                                f"{family} Regular, version {version}", 1)
    credits = "\n".join([AUTHORS, *dict.fromkeys(f["name"].getDebugName(0) for f in fonts.values())])
    ascii_name = fonts[ascii_source]["name"].getDebugName(1)
    description = {
        "en": f"BBS terminal supplement with 512 Unicode codepoints, including line feed. ASCII from {ascii_name}, symbols from {cjk_name}, and additional glyphs from Noto Sans Mono and Noto Sans Math. One-em line metrics and a zero-advance combining overline.",
        "zh-TW": f"供 BBS 終端補字的字型，包含換行在內共 512 個 Unicode 碼位。半形 ASCII 採 {ascii_name}，符號優先採 {cjk_name}，其餘由 Noto Sans Mono 與 Noto Sans Math 補足。行度量為 1 em，組合上橫線疊在前一個字元上。"
    }
    unique_id = f"{version};PieTTY;{postscript_name}"
    if serif and version == VERSION:
        # The archived Inconsolata-based Serif also used version 1.001.
        unique_id += ";NotoTC"
    fb.setupNameTable({
        # Windows groups at most four styles under one family name.
        "familyName": family if style == "Regular" else f"{family} {style}",
        "styleName": "Regular", "fullName": f"{family} {style}",
        "psName": postscript_name, "uniqueFontIdentifier": unique_id,
        "version": f"Version {version}", "typographicFamily": family, "typographicSubfamily": style,
        "copyright": credits, "description": description, "licenseDescription": notice,
        "licenseInfoURL": "https://openfontlicense.org/open-font-license-official-text/",
    }, mac=False)
    fb.setupPost(isFixedPitch=int(preserve_baseline), underlinePosition=-100, underlineThickness=50)
    if preserve_baseline:
        panose = fb.font["OS/2"].panose
        panose.bFamilyType = 2  # Latin Text
        panose.bProportion = 9  # Monospaced
        panose.bWeight = PANOSE_WEIGHTS[weight]
        # Terminals take the cell width from here; the mean of both widths is useless.
        fb.font["OS/2"].xAvgCharWidth = UPM // 2
    fb.setupMaxp()
    mark_name = cmap[OVERLINE]
    mark = glyphs[mark_name]
    features = ["languagesystem DFLT dflt;", "languagesystem latn dflt;",
                f"markClass {mark_name} <anchor -250 {mark.yMin}> @OVER;", "feature mark {"]
    for name in dict.fromkeys(cmap[cp] for cp in chars if cp != OVERLINE):
        x = metrics[name][0] // 2
        # The smaller ASCII x-height affects marks on half cells only.
        anchor_floor = glyphs[cmap[ord("x")]].yMax if metrics[name][0] == UPM // 2 else original_ascii_x_height
        y = max(glyphs[name].yMax, anchor_floor) + 55
        y = min(y, ASCENT - (mark.yMax - mark.yMin))
        if not (0 <= x + mark.xMin + 250 <= x + mark.xMax + 250 <= metrics[name][0] and
                DESCENT <= y <= y + mark.yMax - mark.yMin <= ASCENT):
            raise ValueError(f"Combining overline exceeds the cell of U+{cp:04X}")
        features.append(f"pos base {name} <anchor {x} {y}> mark @OVER;")
    features.append("} mark;")
    addOpenTypeFeaturesFromString(fb.font, "\n".join(features))
    # Keep the same inputs reproducible (OpenType timestamp, 2026-01-01 UTC).
    fb.font.recalcTimestamp = False
    fb.font["head"].created = fb.font["head"].modified = 3850070400
    fb.font["head"].fontRevision = float(version)
    fb.font.flavor = "woff2" if Path(dest).suffix == ".woff2" else None
    fb.save(dest)
    if report_path:
        write_adjustments(report_path, dest, rows, x_height, family, version, protected_units)
    print(dest, dict(Counter(selected.values())))
    return selected


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    families = cli.add_mutually_exclusive_group()
    families.add_argument("--serif", action="store_true", help=f"build {FAMILY} {SERIF_VERSION} with native halfwidth ASCII")
    families.add_argument("--mono", nargs="?", const=MONO_TABLE_VERSION, choices=(MONO_LEGACY_VERSION, MONO_TABLE_VERSION),
                          help=f"build PieTTY BBS Mono (default {MONO_TABLE_VERSION})")
    families.add_argument("--sans", action="store_true", help=f"build {SANS_FAMILY} {SANS_VERSION}")
    families.add_argument("--sans-2", action="store_true", help=f"build {SANS2_FAMILY} {SANS2_VERSION}")
    families.add_argument("--mono-weights", action="store_true",
                          help=f"build all four {MONO_FAMILY} {MONO_TABLE_VERSION} weights")
    cli.add_argument("--sources-dir", type=Path, default=ROOT / "sources", help="upstream fonts for --mono-weights")
    cli.add_argument("--out-dir", type=Path, default=ROOT, help="output directory for --mono-weights")
    cli.add_argument("--format", choices=("woff2", "ttf"), default="woff2", help="output format for --mono-weights")
    cli.add_argument("--output", type=Path)
    cli.add_argument("--previous-version", "--baseline-reference", dest="baseline_reference", action="store_true",
                     help="rebuild Sans 2.000 or Serif 1.00 for the historical specimens")
    cli.add_argument("--adjustments", type=Path, help="write the per-glyph Markdown report for this version")
    args = cli.parse_args()
    if args.baseline_reference and not (args.output and (args.serif or args.sans_2)):
        cli.error("--previous-version requires --output and either --serif or --sans-2")
    if args.adjustments and not (args.serif or args.sans or args.sans_2 or args.mono == MONO_TABLE_VERSION):
        cli.error(f"--adjustments requires --mono {MONO_TABLE_VERSION}, --serif, --sans or --sans-2")
    if args.mono_weights:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        for style, weight, suffix in MONO_WEIGHTS:
            build(args.out_dir / f"pietty-bbs-mono{suffix}.{args.format}", mono=True,
                  sources=mono_sources(args.sources_dir, style), style=style, weight=weight)
        raise SystemExit
    names = {None: FILENAME, MONO_LEGACY_VERSION: MONO_LEGACY_FILENAME, MONO_TABLE_VERSION: MONO_TABLE_FILENAME}
    filename = SANS_FILENAME if args.sans else names[args.mono]
    if args.sans_2:
        filename = SANS2_FILENAME
    elif args.serif:
        filename = SERIF_FILENAME
    build(args.output or ROOT / filename, mono=args.mono is not None,
          mono_version=args.mono, report_path=args.adjustments, sans=args.sans, sans2=args.sans_2,
          serif=args.serif, baseline_reference=args.baseline_reference)
    if args.mono == MONO_TABLE_VERSION and not args.output:
        (ROOT / MONO_FILENAME).write_bytes((ROOT / MONO_TABLE_FILENAME).read_bytes())
