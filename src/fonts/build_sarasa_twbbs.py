#!/usr/bin/env python3
# Author: Hung-Te Lin (piaip, https://github.com/hungte/)
"""Build Sarasa TWBBS multi-weight WOFF2/TTF fonts from Sarasa Mono TC.

Default mode builds the 95 half-width ASCII glyphs that ptt-term uses; symbols
come from PieTTY TWBBS Symbols there. Pass --full (or -full) for a stand-alone
font, sarasa-twbbs-full*, that adds 415 Big5 and 570 UAO 2.50 / UTF-8 symbols
(1,080 total).

Requires: Python 3.9+, fonttools and brotli.

Examples:
    python3 build_sarasa_twbbs.py --sources-dir ./sarasa --out-dir ./out
    python3 build_sarasa_twbbs.py --sources-dir ./sarasa --out-dir ./out --full
    python3 build_sarasa_twbbs.py SarasaMonoTC-Light.ttf -o sarasa-twbbs-light.woff2
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path

from fontTools.misc.roundTools import otRound
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates, flagOverlapSimple

FAMILY = "Sarasa TWBBS"
VERSION = "1.0.44"
UPM = 1000
ASCENT = 860
DESCENT = -140
MID_Y = 360

WEIGHT_PRESETS = (
    ("SarasaMonoTC-ExtraLight.ttf", "sarasa-twbbs-extralight", "ExtraLight", 200),
    ("SarasaMonoTC-Light.ttf", "sarasa-twbbs-light", "Light", 300),
    ("SarasaMonoTC-Regular.ttf", "sarasa-twbbs", "Regular", 400),
    ("SarasaMonoTC-SemiBold.ttf", "sarasa-twbbs-semibold", "SemiBold", 600),
)

ASCII_RANGES = ((0x0020, 0x007E),)

# 415 Big5 BBS symbols (--full)
BIG5_RANGES = (
    (0x00A2, 0x00A3), (0x00A5, 0x00A5), (0x00A7, 0x00A8),
    (0x00AF, 0x00B1), (0x00B4, 0x00B5), (0x00B7, 0x00B8), (0x00D7, 0x00D7),
    (0x00F7, 0x00F7), (0x02C7, 0x02C7), (0x02C9, 0x02CB), (0x02CD, 0x02CD),
    (0x02D9, 0x02D9), (0x0391, 0x03A1), (0x03A3, 0x03A9), (0x03B1, 0x03C1),
    (0x03C3, 0x03C9), (0x2013, 0x2016), (0x2018, 0x2019), (0x201C, 0x201D),
    (0x2022, 0x2022), (0x2024, 0x2027), (0x2032, 0x2033), (0x2035, 0x2035),
    (0x203B, 0x203B), (0x203E, 0x203E), (0x2103, 0x2103), (0x2105, 0x2105),
    (0x2109, 0x2109), (0x2160, 0x2169), (0x2190, 0x2193), (0x2196, 0x2199),
    (0x2215, 0x2216), (0x2218, 0x221A), (0x221E, 0x2220), (0x2223, 0x2223),
    (0x2225, 0x2225), (0x2229, 0x222B), (0x222E, 0x222E), (0x2234, 0x2235),
    (0x2252, 0x2252), (0x2260, 0x2261), (0x2263, 0x2263), (0x2266, 0x2267),
    (0x2295, 0x2295), (0x2299, 0x2299), (0x22A5, 0x22A5), (0x22BF, 0x22BF),
    (0x2307, 0x2307), (0x2500, 0x2502), (0x250C, 0x250C), (0x2510, 0x2510),
    (0x2514, 0x2514), (0x2518, 0x2518), (0x251C, 0x251C), (0x2524, 0x2524),
    (0x252C, 0x252C), (0x2534, 0x2534), (0x253C, 0x253C), (0x2550, 0x2574),
    (0x2581, 0x258F), (0x2593, 0x2595), (0x25A0, 0x25A1), (0x25B2, 0x25B3),
    (0x25BC, 0x25BD), (0x25C6, 0x25C7), (0x25CB, 0x25CB), (0x25CE, 0x25CF),
    (0x25E2, 0x25E5), (0x2605, 0x2606), (0x2609, 0x2609), (0x2640, 0x2642),
    (0x3000, 0x3003), (0x3008, 0x3012), (0x3014, 0x3015), (0x301C, 0x301E),
    (0x3021, 0x3029), (0x3030, 0x3030), (0x32A3, 0x32A3), (0x338E, 0x338F),
    (0x339C, 0x339E), (0x33A1, 0x33A1), (0x33C4, 0x33C4), (0x33CE, 0x33CE),
    (0x33D1, 0x33D2), (0x33D5, 0x33D5), (0xFE30, 0xFE31), (0xFE33, 0xFE44),
    (0xFE49, 0xFE52), (0xFE54, 0xFE57), (0xFE59, 0xFE66), (0xFE68, 0xFE6B),
    (0xFF01, 0xFF5E), (0xFF64, 0xFF64), (0xFFE0, 0xFFE1), (0xFFE3, 0xFFE3),
    (0xFFE5, 0xFFE5),
)

# Additional 570 UAO 2.50 & UTF-8 box/block/symbol/halfwidth-katakana codepoints (--full)
EXTRA_RANGES = (
    (0x00A1, 0x00A1), (0x00A4, 0x00A4), (0x00AA, 0x00AA), (0x00AE, 0x00AE),
    (0x00B2, 0x00B3), (0x00B6, 0x00B6), (0x00B9, 0x00BA), (0x00BC, 0x00BF),
    (0x00C6, 0x00C6), (0x00D0, 0x00D0), (0x00D8, 0x00D8), (0x00DE, 0x00E1),
    (0x00E6, 0x00E6), (0x00E8, 0x00EA), (0x00EC, 0x00ED), (0x00F0, 0x00F0),
    (0x00F2, 0x00F3), (0x00F8, 0x00FA), (0x00FC, 0x00FC), (0x00FE, 0x00FE),
    (0x0101, 0x0101), (0x0111, 0x0111), (0x0113, 0x0113), (0x011B, 0x011B),
    (0x0126, 0x0127), (0x012B, 0x012B), (0x0131, 0x0133), (0x0138, 0x0138),
    (0x013F, 0x0142), (0x0144, 0x0144), (0x0148, 0x014B), (0x014D, 0x014D),
    (0x0152, 0x0153), (0x0166, 0x0167), (0x016B, 0x016B), (0x01CE, 0x01CE),
    (0x01D0, 0x01D0), (0x01D2, 0x01D2), (0x01D4, 0x01D4), (0x01D6, 0x01D6),
    (0x01D8, 0x01D8), (0x01DA, 0x01DA), (0x01DC, 0x01DC), (0x0251, 0x0251),
    (0x0261, 0x0261), (0x02C4, 0x02C4), (0x02D0, 0x02D0), (0x02D8, 0x02D8),
    (0x02DA, 0x02DB), (0x02DD, 0x02DD), (0x02DF, 0x02DF), (0x0401, 0x0401),
    (0x0410, 0x044F), (0x0451, 0x0451), (0x2010, 0x2010), (0x2020, 0x2021),
    (0x2030, 0x2030), (0x2074, 0x2074), (0x207F, 0x207F), (0x2081, 0x2084),
    (0x20AC, 0x20AC), (0x2113, 0x2113), (0x2116, 0x2116), (0x2121, 0x2122),
    (0x2126, 0x2126), (0x212B, 0x212B), (0x2153, 0x2154), (0x215B, 0x215E),
    (0x216A, 0x216B), (0x2170, 0x2179), (0x2194, 0x2195), (0x21B8, 0x21B9),
    (0x21D2, 0x21D2), (0x21D4, 0x21D4), (0x21E7, 0x21E7), (0x2200, 0x2200),
    (0x2202, 0x2203), (0x2207, 0x2208), (0x220B, 0x220B), (0x220F, 0x220F),
    (0x2211, 0x2211), (0x221D, 0x221D), (0x2227, 0x2228), (0x222C, 0x222C),
    (0x2236, 0x2237), (0x223C, 0x223D), (0x2248, 0x2248), (0x224C, 0x224C),
    (0x2264, 0x2265), (0x226A, 0x226B), (0x226E, 0x226F), (0x2282, 0x2283),
    (0x2286, 0x2287), (0x2312, 0x2312), (0x2460, 0x24E9), (0x24EB, 0x24FF),
    (0x2503, 0x250B), (0x250D, 0x250F), (0x2511, 0x2513), (0x2515, 0x2517),
    (0x2519, 0x251B), (0x251D, 0x2523), (0x2525, 0x252B), (0x252D, 0x2533),
    (0x2535, 0x253B), (0x253D, 0x254F), (0x2575, 0x2580), (0x2590, 0x2592),
    (0x2596, 0x259F), (0x25A3, 0x25A9), (0x25B6, 0x25B7), (0x25C0, 0x25C1),
    (0x25C8, 0x25C8), (0x25D0, 0x25D1), (0x25EF, 0x25EF), (0x260E, 0x260F),
    (0x261C, 0x261C), (0x261E, 0x261E), (0x2660, 0x2661), (0x2663, 0x2665),
    (0x2667, 0x266A), (0x266C, 0x266D), (0x266F, 0x266F), (0x273D, 0x273D),
    (0x2776, 0x277F), (0xFF61, 0xFF63), (0xFF65, 0xFF9F),
)

# Narrow non-ASCII signs kept at 500 UPM (0.5em) alongside ASCII 0x20-0x7E
NARROW_EXTRA = frozenset({0x00A2, 0x00A3, 0x00A5, 0x00AF, 0x00B5})

LINEAR_BOX_CPS = frozenset({
    0x2506, 0x2507, 0x250A, 0x250B, 0x254E, 0x254F,
    0x2571, 0x2572, 0x2573,
    0x2591, 0x2592, 0x2593,
})

TALL_PUNCT_CPS = frozenset({
    0x0024, 0x0028, 0x0029, 0x002F, 0x005B, 0x005C, 0x005D, 0x007B, 0x007C, 0x007D,
})
RECT_BRACKET_CPS = frozenset({0x005B, 0x005D, 0x007C})

ASCII_DY = 25
DESC_TARGET_RAW = -155  # lands at -130 after +25 (10 UPM clearance above -140)
GY_UPPER_LIFT = 65

# Geometric symbol targets matching PieTTY BBS Mono proportions inside [-140, 860]
GEOM_TARGETS = {
    0x25B2: (940, 814, 380, "uniform"),   # ▲
    0x25B3: (940, 814, 380, "hollow"),    # △
    0x25BC: (940, 814, 380, "uniform"),   # ▼
    0x25BD: (940, 814, 380, "hollow"),    # ▽
    0x25B6: (780, 900, 380, "uniform"),   # ▶
    0x25B7: (780, 900, 380, "hollow"),    # ▷
    0x25C0: (780, 900, 380, "uniform"),   # ◀
    0x25C1: (780, 900, 380, "hollow"),    # ◁
    0x25C6: (940, 940, 360, "uniform"),   # ◆
    0x25C7: (940, 940, 360, "hollow"),    # ◇
    0x25C8: (940, 940, 360, "diamond3"),  # ◈
    0x25CB: (880, 880, 380, "hollow"),    # ○
    0x25CE: (880, 880, 380, "bullseye"),  # ◎
    0x25CF: (880, 880, 380, "uniform"),   # ●
    0x25D0: (880, 880, 380, "uniform"),   # ◐
    0x25D1: (880, 880, 380, "uniform"),   # ◑
    0x25EF: (940, 940, 360, "hollow"),    # ◯
    0x2605: (924, None, 380, "uniform"),  # ★
    0x2606: (924, None, 380, "hollow"),   # ☆
    0x2660: (None, 780, 380, "uniform"),  # ♠
    0x2661: (None, 780, 380, "hollow"),   # ♡
    0x2663: (None, 780, 380, "uniform"),  # ♣
    0x2664: (None, 780, 380, "uniform"),  # ♤
    0x2665: (None, 780, 380, "uniform"),  # ♥
    0x2667: (None, 780, 380, "uniform"),  # ♧
}

CURLY_QUOTE_DX = {0x2018: 500, 0x201C: 450, 0x2019: 0, 0x201D: 50}


def expand_ranges(ranges) -> list[int]:
    out: list[int] = []
    for lo, hi in ranges:
        out.extend(range(lo, hi + 1))
    return sorted(set(out))


def get_repertoire(full: bool) -> tuple[list[int], set[int]]:
    ranges = ASCII_RANGES + BIG5_RANGES + EXTRA_RANGES if full else ASCII_RANGES
    cps = expand_ranges(ranges)
    wide = {cp for cp in cps if cp > 0x7E and cp not in NARROW_EXTRA}
    return cps, wide


def extract_wwid_map(font: TTFont) -> dict[str, str]:
    """Read GSUB WWID single-substitution mappings directly from Sarasa."""
    if "GSUB" not in font:
        return {}
    gsub = font["GSUB"].table
    lookups: set[int] = set()
    for rec in gsub.FeatureList.FeatureRecord:
        if rec.FeatureTag == "WWID":
            lookups.update(rec.Feature.LookupListIndex)
    mapping: dict[str, str] = {}
    for idx in lookups:
        for st in gsub.LookupList.Lookup[idx].SubTable:
            if hasattr(st, "mapping"):
                mapping.update(st.mapping)
    return mapping


def decompose_to_simple(font: TTFont, glyph_name: str):
    """Return a fresh, decomposed simple Glyph copy without touching components."""
    glyf = font["glyf"]
    g = glyf[glyph_name]
    if g.numberOfContours == 0:
        return g
    rec = DecomposingRecordingPen(font.getGlyphSet())
    font.getGlyphSet()[glyph_name].draw(rec)
    pen = TTGlyphPen(None)
    rec.replay(pen)
    simple = pen.glyph()
    simple.recalcBounds(glyf)
    return simple


def contours_from_glyph(glyph) -> list[list[tuple[float, float, bool]]]:
    if not glyph.numberOfContours or glyph.numberOfContours < 0:
        return []
    coords = list(glyph.coordinates)
    flags = list(glyph.flags)
    end_pts = list(glyph.endPtsOfContours)
    out = []
    start = 0
    for end in end_pts:
        out.append([(coords[i][0], coords[i][1], bool(flags[i] & 1)) for i in range(start, end + 1)])
        start = end + 1
    return out


def glyph_from_contours(contours: list[list[tuple[float, float, bool]]], glyf_table):
    valid = [c for c in contours if c]
    pen = TTGlyphPen(None)
    glyph = pen.glyph()
    if not valid:
        return glyph
    coords = []
    flags = []
    end_pts = []
    for c in valid:
        for x, y, on_curve in c:
            coords.append((otRound(x), otRound(y)))
            flags.append(1 if on_curve else 0)
        end_pts.append(len(coords) - 1)
    glyph.numberOfContours = len(valid)
    glyph.coordinates = GlyphCoordinates(coords)
    glyph.flags = bytearray(flags)
    glyph.endPtsOfContours = end_pts
    glyph.program = ttProgram.Program()
    glyph.recalcBounds(glyf_table)
    return glyph


def rect_contour(x0: float, y0: float, x1: float, y1: float):
    return [(x0, y0, True), (x0, y1, True), (x1, y1, True), (x1, y0, True)]


def build_analytic_block(cp: int):
    x0, x1, xm = 0, 1000, 500
    y0, y1, ym = DESCENT, ASCENT, MID_Y
    if cp == 0x2580:
        return [rect_contour(x0, ym, x1, y1)]
    if 0x2581 <= cp <= 0x2588:
        return [rect_contour(x0, y0, x1, y0 + (cp - 0x2580) * 125)]
    if 0x2589 <= cp <= 0x258F:
        return [rect_contour(x0, y0, (0x2590 - cp) * 125, y1)]
    if cp == 0x2590:
        return [rect_contour(xm, y0, x1, y1)]
    if cp == 0x2594:
        return [rect_contour(x0, y1 - 125, x1, y1)]
    if cp == 0x2595:
        return [rect_contour(x1 - 125, y0, x1, y1)]
    if cp == 0x2596:
        return [rect_contour(x0, y0, xm, ym)]
    if cp == 0x2597:
        return [rect_contour(xm, y0, x1, ym)]
    if cp == 0x2598:
        return [rect_contour(x0, ym, xm, y1)]
    if cp == 0x2599:
        return [[(x0, y0, True), (x0, y1, True), (xm, y1, True), (xm, ym, True), (x1, ym, True), (x1, y0, True)]]
    if cp == 0x259A:
        return [rect_contour(x0, ym, xm, y1), rect_contour(xm, y0, x1, ym)]
    if cp == 0x259B:
        return [[(x0, y0, True), (x0, y1, True), (x1, y1, True), (x1, ym, True), (xm, ym, True), (xm, y0, True)]]
    if cp == 0x259C:
        return [[(x0, ym, True), (x0, y1, True), (x1, y1, True), (x1, y0, True), (xm, y0, True), (xm, ym, True)]]
    if cp == 0x259D:
        return [rect_contour(xm, ym, x1, y1)]
    if cp == 0x259E:
        return [rect_contour(xm, ym, x1, y1), rect_contour(x0, y0, xm, ym)]
    if cp == 0x259F:
        return [[(x0, y0, True), (x0, ym, True), (xm, ym, True), (xm, y1, True), (x1, y1, True), (x1, y0, True)]]
    if cp == 0x25E2:
        return [[(x0, y0, True), (x1, y1, True), (x1, y0, True)]]
    if cp == 0x25E3:
        return [[(x0, y0, True), (x0, y1, True), (x1, y0, True)]]
    if cp == 0x25E4:
        return [[(x0, y0, True), (x0, y1, True), (x1, y1, True)]]
    if cp == 0x25E5:
        return [[(x0, y1, True), (x1, y1, True), (x1, y0, True)]]
    return None


def contour_bbox(contour):
    xs = [p[0] for p in contour]
    ys = [p[1] for p in contour]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    return min_x, min_y, max_x, max_y, (max_x - min_x) or 1.0, (max_y - min_y) or 1.0


def scale_contours_box(contours, target_w: float, target_h: float, target_cx: float, target_cy: float):
    all_pts = [p for c in contours for p in c]
    min_x = min(p[0] for p in all_pts)
    max_x = max(p[0] for p in all_pts)
    min_y = min(p[1] for p in all_pts)
    max_y = max(p[1] for p in all_pts)
    cx, cy = (min_x + max_x) / 2.0, (min_y + max_y) / 2.0
    sx = target_w / ((max_x - min_x) or 1.0)
    sy = target_h / ((max_y - min_y) or 1.0)
    return [[(target_cx + (x - cx) * sx, target_cy + (y - cy) * sy, on) for x, y, on in c] for c in contours]


def scale_hollow_pair(c0, c1, target_w: float, target_h: float, target_cx: float, target_cy: float):
    """Scale a 2-contour hollow shape preserving exact perpendicular stroke width."""
    min_x0, min_y0, max_x0, max_y0, w0, h0 = contour_bbox(c0)
    min_x1, min_y1, max_x1, max_y1, w1, h1 = contour_bbox(c1)
    dw, dh = w0 - w1, h0 - h1
    if dw <= 4 or dh <= 4 or target_w <= dw or target_h <= dh:
        return scale_contours_box([c0, c1], target_w, target_h, target_cx, target_cy)
    ox = (max_x0 * min_x1 - min_x0 * max_x1) / dw
    oy = (max_y0 * min_y1 - min_y0 * max_y1) / dh
    sx0, sy0 = target_w / w0, target_h / h0
    sx1, sy1 = (target_w - dw) / w1, (target_h - dh) / h1
    new_cx = ox + ((min_x0 + max_x0) / 2.0 - ox) * sx0
    new_cy = oy + ((min_y0 + max_y0) / 2.0 - oy) * sy0
    dx, dy = target_cx - new_cx, target_cy - new_cy
    return [
        [(ox + (x - ox) * sx0 + dx, oy + (y - oy) * sy0 + dy, on) for x, y, on in c0],
        [(ox + (x - ox) * sx1 + dx, oy + (y - oy) * sy1 + dy, on) for x, y, on in c1],
    ]


# Sarasa draws these at half width; redraw them at PieTTY BBS Mono size.
WIDE_MATH_CPS = frozenset(map(ord, "×÷±≦≧≠≡∩∪⊕⊙⊥∠∟⊿∴∵♀♁♂"))


def circle_contour(cx: float, cy: float, r: float, hole: bool = False):
    """Circle of 8 quadratic segments; holes run counter-clockwise."""
    k = r / math.cos(math.pi / 8)
    pts = []
    for i in range(8):
        a = math.pi / 4 * i
        b = a + math.pi / 8
        pts.append((cx + r * math.sin(a), cy + r * math.cos(a), True))
        pts.append((cx + k * math.sin(b), cy + k * math.cos(b), False))
    return pts[::-1] if hole else pts


def ring_contours(cx: float, cy: float, r: float, t: float):
    return [circle_contour(cx, cy, r), circle_contour(cx, cy, r - t, hole=True)]


def clockwise(points):
    area = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]))
    return [(x, y, True) for x, y in (points if area < 0 else points[::-1])]


def stroke_contour(points, t: float):
    """Outline an open polyline with butt ends and mitred corners."""
    normals = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        length = math.hypot(x1 - x0, y1 - y0)
        normals.append(((y0 - y1) / length, (x1 - x0) / length))
    left, right = [], []
    for i, (x, y) in enumerate(points):
        n0 = normals[max(i - 1, 0)]
        n1 = normals[min(i, len(normals) - 1)]
        k = t / 2 / (1 + n0[0] * n1[0] + n0[1] * n1[1])
        dx, dy = (n0[0] + n1[0]) * k, (n0[1] + n1[1]) * k
        left.append((x + dx, y + dy))
        right.append((x - dx, y - dy))
    return clockwise(left + right[::-1])


def plus_contour(cx: float, cy: float, rx: float, ry: float, t: float):
    h = t / 2
    return clockwise([
        (cx - rx, cy - h), (cx - h, cy - h), (cx - h, cy - ry), (cx + h, cy - ry),
        (cx + h, cy - h), (cx + rx, cy - h), (cx + rx, cy + h), (cx + h, cy + h),
        (cx + h, cy + ry), (cx - h, cy + ry), (cx - h, cy + h), (cx - rx, cy + h),
    ])


def arch_contour(cx: float, x0: float, y0: float, y1: float, t: float):
    """∩ from (x0, y0) up to y1."""
    r = cx - x0
    top = y1 - r
    arc = circle_contour(cx, top, r)
    outer = arc[12:] + arc[:5]  # left, over the top, to the right
    inner_arc = circle_contour(cx, top, r - t)
    inner = (inner_arc[12:] + inner_arc[:5])[::-1]
    x1 = 2 * cx - x0
    return [(x0, y0, True)] + outer + [(x1, y0, True), (x1 - t, y0, True)] + inner + [(x0 + t, y0, True)]


def flip_x(contours):
    return [[(1000 - x, y, on) for x, y, on in c][::-1] for c in contours]


def flip_y(contours, cy: float):
    return [[(x, 2 * cy - y, on) for x, y, on in c][::-1] for c in contours]


def build_wide_math(cp: int, t: float, dot: float):
    """t: stroke width, dot: dot diameter, both taken from the source weight."""
    ch = chr(cp)
    cy = 375  # centre of ＋ and －
    h = t / 2

    def bar(y, x0=130, x1=870):
        return rect_contour(x0, y - h, x1, y + h)

    if ch == "×":
        r = 306 - h / math.sqrt(2)
        a = plus_contour(0, 0, r * math.sqrt(2) + h / 2, r * math.sqrt(2) + h / 2, t)
        c = math.sqrt(0.5)
        return [[(500 + (x - y) * c, cy + (x + y) * c, on) for x, y, on in a]]
    if ch == "÷":
        return [bar(cy), circle_contour(500, cy + 270, dot / 2), circle_contour(500, cy - 270, dot / 2)]
    if ch == "±":
        return [plus_contour(500, 465, 370, 325, t), bar(17 + h)]
    if ch == "≦":
        # 2.8 = 1 / sin(half the apex angle): keeps the mitred tip at x=115.
        return [stroke_contour([(865, 770), (115 + h * 2.8, 500), (865, 230)], t), bar(95), bar(-50)]
    if ch == "≧":
        return flip_x(build_wide_math(ord("≦"), t, dot))
    if ch == "≡":
        return [bar(cy + 180, 150, 850), bar(cy, 150, 850), bar(cy - 180, 150, 850)]
    if ch == "≠":
        return [bar(cy + 95, 150, 850), bar(cy - 95, 150, 850), stroke_contour([(340, 40), (660, 710)], t)]
    if ch == "∩":
        return [arch_contour(500, 185, 15, 745, t)]
    if ch == "∪":
        return flip_y(build_wide_math(ord("∩"), t, dot), 380)
    if ch == "⊕":
        return ring_contours(500, 380, 370, t) + [plus_contour(500, 380, 370 - h, 370 - h, t)]
    if ch == "⊙":
        return ring_contours(500, 380, 370, t) + [circle_contour(500, 380, dot / 2)]
    if ch == "⊥":
        return [rect_contour(500 - h, 30 + h, 500 + h, 720), rect_contour(100, 30, 900, 30 + t)]
    if ch == "∠":
        return [stroke_contour([(810, 720), (90 + h * 2.3, 30 + h), (900, 30 + h)], t)]
    if ch == "∟":
        return [stroke_contour([(150 + h, 750), (150 + h, 25 + h), (875, 25 + h)], t)]
    if ch == "⊿":
        x0, y0, size = 125, 25, 750
        hole_x0, hole_y1 = x0 + t * (1 + math.sqrt(2)), y0 + size - t * (1 + math.sqrt(2))
        return [
            clockwise([(x0, y0), (x0 + size, y0 + size), (x0 + size, y0)]),
            clockwise([(hole_x0, y0 + t), (x0 + size - t, hole_y1), (x0 + size - t, y0 + t)])[::-1],
        ]
    if ch in "∴∵":
        up = 1 if ch == "∴" else -1
        return [
            circle_contour(500, cy + 245 * up, dot / 2),
            circle_contour(238, cy - 245 * up, dot / 2),
            circle_contour(762, cy - 245 * up, dot / 2),
        ]
    if ch in "♀♁":
        r = 200 + h
        contours = ring_contours(500, 800 - r, r, t) + [
            rect_contour(500 - h, -80, 500 + h, 800 - 2 * r + h),
            rect_contour(190, 170 - h, 810, 170 + h),
        ]
        return contours if ch == "♀" else flip_y(contours, 360)
    if ch == "♂":
        r, cx, cy = 235, 372, 236
        e = (r - h) * math.sqrt(0.5)
        tip = 727 - h
        return ring_contours(cx, cy, r, t) + [
            stroke_contour([(cx + e, cy + e), (863 - h, tip)], t),
            stroke_contour([(570, tip), (863 - h, tip), (863 - h, 434)], t),
        ]
    raise ValueError(f"No outline for U+{cp:04X}")


def tuck_tall_punct_y(y: float, cp: int) -> float:
    if cp in RECT_BRACKET_CPS:
        if y > 400:
            return y - 38
        if y < 200:
            return y + 103
        return y
    if cp == 0x0024:  # $
        ys = y + ASCII_DY
        if ys > 775:
            return 775 + (ys - 775) * 0.35
        if ys < -20:
            return -20 + (ys + 20) * 0.45
        return ys
    return 372.5 + ((y - 340.0) * 845.0) / 1002.0


def shape_halfwidth_descenders(contours, cp: int):
    pts = [p for c in contours for p in c]
    if not pts:
        return contours
    min_y = min(p[1] for p in pts)
    max_y = max(p[1] for p in pts)
    out = [list(c) for c in contours]

    if cp == 0x0079 and min_y < DESC_TARGET_RAW:  # y
        x_tr, y_tr = None, 520.0
        x_br, y_br = None, -215.0
        x_bl, y_bl = None, -215.0
        x_c = y_c = x_in = y_in = None
        for x, y, _ in pts:
            if y >= 500 and (x_tr is None or x > x_tr):
                x_tr, y_tr = x, y
            if y <= -200:
                if x_br is None or x > x_br:
                    x_br, y_br = x, y
                if x_bl is None or x < x_bl:
                    x_bl, y_bl = x, y
            if -60 < y < 30 and 180 < x < 260:
                x_c, y_c = x, y
            if 20 <= y < 200 and 230 < x < 270:
                x_in, y_in = x, y
        if None not in (x_tr, x_br, x_bl, x_c, x_in) and y_br < DESC_TARGET_RAW:
            slope = (x_tr - x_br) / (y_tr - y_br)
            dx = GY_UPPER_LIFT * slope
            new_xc, new_yc = x_c + dx, y_c + GY_UPPER_LIFT
            new_xin, new_yin = x_in + dx, y_in + GY_UPPER_LIFT
            new_xbr = x_tr + (DESC_TARGET_RAW - y_tr) * slope
            new_xbl = new_xbr - (x_br - x_bl)
            for c in out:
                for i, (x, y, on) in enumerate(c):
                    if abs(x - x_c) < 2 and abs(y - y_c) < 2:
                        c[i] = (new_xc, new_yc, on)
                    elif abs(x - x_in) < 2 and abs(y - y_in) < 2:
                        c[i] = (new_xin, new_yin, on)
                    elif abs(x - x_br) < 5 and abs(y - y_br) < 5:
                        c[i] = (new_xbr, DESC_TARGET_RAW, on)
                    elif y < y_c - 2:
                        t = (y - y_c) / (y_bl - y_c)
                        c[i] = (new_xc + t * (new_xbl - new_xc), new_yc + t * (DESC_TARGET_RAW - new_yc), on)
    elif cp == 0x0067 and min_y < DESC_TARGET_RAW:  # g
        split_y = -12.0
        new_split_y = split_y + GY_UPPER_LIFT
        hook_lift = DESC_TARGET_RAW - min_y
        knee = -130.0
        new_knee = knee + hook_lift
        for c in out:
            for i, (x, y, on) in enumerate(c):
                if y >= split_y:
                    t = (max_y - y) / (max_y - split_y)
                    c[i] = (x, max_y - t * (max_y - new_split_y), on)
                elif y <= knee:
                    c[i] = (x, y + hook_lift, on)
                else:
                    t = (y - split_y) / (knee - split_y)
                    c[i] = (x, new_split_y + t * (new_knee - new_split_y), on)
    elif cp == 0x006A and min_y < DESC_TARGET_RAW:  # j
        lift = DESC_TARGET_RAW - min_y
        knee, top_anchor = -130.0, -10.0
        new_knee = knee + lift
        for c in out:
            for i, (x, y, on) in enumerate(c):
                if y <= knee:
                    c[i] = (x, y + lift, on)
                elif y < top_anchor:
                    t = (y - top_anchor) / (knee - top_anchor)
                    c[i] = (x, top_anchor + t * (new_knee - top_anchor), on)
    elif cp in (0x0070, 0x0071, 0x00B5):  # p q µ
        for c in out:
            for i, (x, y, on) in enumerate(c):
                if y < DESC_TARGET_RAW:
                    c[i] = (x, DESC_TARGET_RAW, on)
    elif cp in (0x002C, 0x003B) and min_y < DESC_TARGET_RAW:  # , ;
        lift = DESC_TARGET_RAW - min_y
        for c in out:
            for i, (x, y, on) in enumerate(c):
                if y < 200:
                    c[i] = (x, y + lift, on)
    elif min_y < DESC_TARGET_RAW:
        for c in out:
            for i, (x, y, on) in enumerate(c):
                if y < -10:
                    c[i] = (x, -10 + ((y + 10) * (DESC_TARGET_RAW + 10)) / (min_y + 10), on)

    return [[(x, y + ASCII_DY, on) for x, y, on in c] for c in out]


def update_name_table(font: TTFont, style_name: str):
    full_name = FAMILY if style_name == "Regular" else f"{FAMILY} {style_name}"
    ps_name = f"SarasaTWBBS-{style_name.replace(' ', '')}"
    entries = {
        0: (
            "Copyright (c) 2026, Hung-Te Lin (piaip, https://github.com/hungte). "
            "Derived from Sarasa Gothic: Copyright (c) 2015-2025, Renzhi Li "
            "(aka. Belleve Invis, belleve@typeof.net). Portions Copyright (c) 2016 "
            "The Inter Project Authors. Portions Copyright (c) 2014-2021 Adobe "
            "Systems Incorporated (http://www.adobe.com/). Portions Copyright (c) "
            "2012 Google Inc."
        ),
        1: FAMILY,
        2: style_name,
        3: f"{FAMILY} {style_name} (v{VERSION}-twbbs-2026)",
        4: full_name,
        5: f"Version {VERSION}; {FAMILY} by Hung-Te Lin (piaip) 2026",
        6: ps_name,
        8: "Hung-Te Lin (piaip)",
        9: "Hung-Te Lin (piaip); Renzhi Li (Sarasa Gothic / Iosevka); Adobe / Google (Source Han Sans)",
        10: f"Derived from Sarasa Mono TC v{VERSION} for 1.0em 2:1 Taiwan BBS terminals.",
        11: "https://github.com/hungte",
        12: "https://github.com/hungte",
        13: "This Font Software is licensed under the SIL Open Font License, Version 1.1.",
        14: "https://scripts.sil.org/OFL",
        16: FAMILY,
        17: style_name,
    }
    name_table = font["name"]
    name_table.names = []
    for name_id, text in entries.items():
        name_table.setName(text, name_id, 3, 1, 0x0409)


def build_font(
    input_path: Path,
    output_path: Path,
    *,
    style_name: str = "Regular",
    weight_class: int | None = None,
    full: bool = False,
    drop_hints: bool = False,
):
    cps, wide_set = get_repertoire(full)
    font = TTFont(input_path, recalcTimestamp=False)

    # 1. Remap wide codepoints to WWID full-width glyphs directly in cmap
    wwid_map = extract_wwid_map(font)
    cmap_sub = font.getBestCmap()
    remapped = 0
    new_cmap = {}
    for cp in cps:
        gname = cmap_sub.get(cp)
        if not gname:
            raise ValueError(f"Missing codepoint U+{cp:04X} in {input_path}")
        if cp in wide_set and gname in wwid_map:
            gname = wwid_map[gname]
            remapped += 1
        new_cmap[cp] = gname

    for sub in font["cmap"].tables:
        if sub.isUnicode():
            sub.cmap = {cp: gn for cp, gn in new_cmap.items() if sub.format != 4 or cp <= 0xFFFF}

    # 2. Subset to target codepoints and drop layout/vertical tables (disables ligatures)
    opts = Options()
    opts.layout_features = []
    opts.drop_tables += ["GSUB", "GPOS", "GDEF", "VORG", "vhea", "vmtx"]
    opts.hinting = not drop_hints
    opts.glyph_names = False
    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=cps)
    subsetter.subset(font)

    # 3. Collect component references so modified glyphs never corrupt shared composites
    glyf = font["glyf"]
    hmtx = font["hmtx"]
    referenced: set[str] = set()
    for gn in font.getGlyphOrder():
        g = glyf[gn]
        if g.isComposite():
            for comp in g.components:
                referenced.add(comp.glyphName)

    cmap_after = font.getBestCmap()
    gname_to_cps: dict[str, list[int]] = {}
    for cp in cps:
        gn = cmap_after[cp]
        gname_to_cps.setdefault(gn, []).append(cp)

    def assign_glyph(orig_name: str, glyph_cps: list[int], new_glyph, adv: int):
        lsb = new_glyph.xMin if getattr(new_glyph, "numberOfContours", 0) else 0
        if orig_name in referenced:
            new_name = f"twbbs_{glyph_cps[0]:04X}"
            order = font.getGlyphOrder()
            order.append(new_name)
            font.setGlyphOrder(order)
            glyf[new_name] = new_glyph
            hmtx[new_name] = (adv, lsb)
            for sub in font["cmap"].tables:
                if sub.isUnicode():
                    for c in glyph_cps:
                        if c in sub.cmap:
                            sub.cmap[c] = new_name
        else:
            glyf[orig_name] = new_glyph
            hmtx[orig_name] = (adv, lsb)

    # Snapshot decomposed contours before mutating any glyph
    decomposed_cache = {gn: contours_from_glyph(decompose_to_simple(font, gn)) for gn in gname_to_cps}

    math_stroke = math_dot = None
    if full:
        div_parts = [contour_bbox(c) for c in decomposed_cache[cmap_after[0x00F7]]]
        math_stroke = min(box[5] for box in div_parts)
        math_dot = max(box[5] for box in div_parts)

    for gname, glyph_cps in list(gname_to_cps.items()):
        cp = glyph_cps[0]
        orig_contours = decomposed_cache[gname]
        orig_adv = hmtx[gname][0]

        # 3a. Square symbols (■ □ ▣-▩) -> 800x800 ([100,900] x [-20,780])
        if cp in (0x25A0, 0x25A1) or (0x25A3 <= cp <= 0x25A9):
            sx0, sx1, sy0, sy1 = 100, 900, -20, 780
            if cp == 0x25A0:
                contours = [rect_contour(sx0, sy0, sx1, sy1)]
            elif cp == 0x25A1:
                t = 50.0
                if len(orig_contours) >= 2:
                    diff = abs(min(p[0] for p in orig_contours[1]) - min(p[0] for p in orig_contours[0]))
                    if 20 <= diff <= 120:
                        t = diff
                contours = [
                    rect_contour(sx0, sy0, sx1, sy1),
                    [(sx1 - t, sy0 + t, True), (sx1 - t, sy1 - t, True),
                     (sx0 + t, sy1 - t, True), (sx0 + t, sy0 + t, True)],
                ]
            else:
                contours = scale_contours_box(orig_contours, sx1 - sx0, sy1 - sy0, 500, 380)
            assign_glyph(gname, glyph_cps, glyph_from_contours(contours, glyf), 1000)
            continue

        # 3b. Geometric & suit symbols matching PieTTY proportions
        if cp in GEOM_TARGETS and orig_contours:
            tw, th, tcy, mode = GEOM_TARGETS[cp]
            _, _, _, _, w0, h0 = contour_bbox(orig_contours[0])
            target_w = tw if tw is not None else round(w0 * (th / h0))
            target_h = th if th is not None else round(h0 * (tw / w0))
            if mode == "hollow" and len(orig_contours) == 2:
                contours = scale_hollow_pair(orig_contours[0], orig_contours[1], target_w, target_h, 500, tcy)
            elif mode == "bullseye" and len(orig_contours) == 4:
                contours = (
                    scale_hollow_pair(orig_contours[0], orig_contours[1], target_w, target_h, 500, tcy)
                    + scale_hollow_pair(orig_contours[2], orig_contours[3], 560, 560, 500, tcy)
                )
            elif mode == "diamond3" and len(orig_contours) == 3:
                outer = scale_hollow_pair(orig_contours[0], orig_contours[1], target_w, target_h, 500, tcy)
                _, _, _, _, w2, h2 = contour_bbox(orig_contours[2])
                s = target_w / w0
                inner = scale_contours_box([orig_contours[2]], round(w2 * s), round(h2 * s), 500, tcy)
                contours = outer + inner
            else:
                contours = scale_contours_box(orig_contours, target_w, target_h, 500, tcy)
            assign_glyph(gname, glyph_cps, glyph_from_contours(contours, glyf), 1000)
            continue

        # 3b'. Half-width math & gender signs redrawn at PieTTY proportions
        if cp in WIDE_MATH_CPS:
            glyph = glyph_from_contours(build_wide_math(cp, math_stroke, math_dot), glyf)
            glyph.flags[0] |= flagOverlapSimple
            assign_glyph(gname, glyph_cps, glyph, 1000)
            continue

        # 3c. Analytic full-cell blocks & ANSI triangles ([0,1000] x [-140,860])
        analytic = build_analytic_block(cp)
        if analytic is not None:
            assign_glyph(gname, glyph_cps, glyph_from_contours(analytic, glyf), 1000)
            continue

        # 3d. Box drawing & shades -> exact [-140, 860]
        if (0x2500 <= cp <= 0x257F) or (0x2591 <= cp <= 0x2593):
            use_linear = cp in LINEAR_BOX_CPS
            contours = [
                [
                    (
                        x,
                        (MID_Y + ((y - 340.0) * 1000.0) / 1250.0)
                        if use_linear
                        else max(DESCENT, min(ASCENT, y + 20.0)),
                        on,
                    )
                    for x, y, on in c
                ]
                for c in orig_contours
            ]
            assign_glyph(gname, glyph_cps, glyph_from_contours(contours, glyf), 1000)
            continue

        # 3e. Half-width ASCII & narrow signs (500 UPM)
        is_wide = any(c in wide_set for c in glyph_cps)
        if not is_wide and orig_adv == 500:
            if not orig_contours:
                continue
            if cp in TALL_PUNCT_CPS:
                contours = [[(x, tuck_tall_punct_y(y, cp), on) for x, y, on in c] for c in orig_contours]
            else:
                contours = shape_halfwidth_descenders(orig_contours, cp)
            assign_glyph(gname, glyph_cps, glyph_from_contours(contours, glyf), 500)
            continue

        # 3f. Remaining wide symbols originally < 950 UPM -> widen horizontally to 1000 UPM
        if is_wide and orig_adv < 950:
            dx = CURLY_QUOTE_DX.get(cp, round((1000 - orig_adv) / 2))
            if orig_contours:
                contours = [[(x + dx, y, on) for x, y, on in c] for c in orig_contours]
                assign_glyph(gname, glyph_cps, glyph_from_contours(contours, glyf), 1000)
            else:
                hmtx[gname] = (1000, 0)

    # 4. Normalize vertical metrics to exact 1.000em (ascent=860, descent=-140, lineGap=0)
    hhea = font["hhea"]
    hhea.ascent = ASCENT
    hhea.descent = DESCENT
    hhea.lineGap = 0

    os2 = font["OS/2"]
    os2.xAvgCharWidth = 500
    if weight_class is not None:
        os2.usWeightClass = weight_class
    os2.sTypoAscender = ASCENT
    os2.sTypoDescender = DESCENT
    os2.sTypoLineGap = 0
    os2.usWinAscent = ASCENT
    os2.usWinDescent = -DESCENT

    update_name_table(font, style_name)

    # 5. Verify repertoire & advance widths before saving
    final_cmap = font.getBestCmap()
    for cp in cps:
        gn = final_cmap.get(cp)
        if not gn:
            raise RuntimeError(f"Post-build missing U+{cp:04X}")
        expected_adv = 1000 if cp in wide_set else 500
        got_adv = hmtx[gn][0]
        if got_adv != expected_adv:
            raise RuntimeError(f"U+{cp:04X} adv={got_adv}, expected {expected_adv}")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    font.flavor = "woff2" if output_path.suffix.lower() == ".woff2" else None
    font.save(output_path)
    print(
        f"[{style_name}] {output_path.name}: {output_path.stat().st_size:,} bytes "
        f"({len(cps)} codepoints, {len(font.getGlyphOrder())} glyphs, {remapped} WWID)"
    )


def infer_weight(path: Path) -> tuple[str, int]:
    lower = path.stem.lower()
    if "extralight" in lower:
        return "ExtraLight", 200
    if "light" in lower:
        return "Light", 300
    if "semibold" in lower:
        return "SemiBold", 600
    return "Regular", 400


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", nargs="?", type=Path, help="Single SarasaMonoTC-*.ttf input file")
    parser.add_argument("-o", "--output", type=Path, help="Output .woff2 or .ttf path (single-file mode)")
    parser.add_argument("--sources-dir", type=Path, help="Directory containing SarasaMonoTC-*.ttf weights")
    parser.add_argument("--out-dir", type=Path, default=Path("."), help="Output directory (batch mode)")
    parser.add_argument("--format", choices=("woff2", "ttf"), default="woff2", help="Output format")
    parser.add_argument("--style", help="Override style name (single-file mode)")
    parser.add_argument("--weight", type=int, help="Override OS/2 usWeightClass (single-file mode)")
    parser.add_argument("-full", "--full", action="store_true", help="Include the Big5 and UAO/UTF-8 symbols (1,080 codepoints)")
    parser.add_argument("--drop-hints", action="store_true", help="Strip TrueType hinting tables for smaller output")
    args = parser.parse_args()

    if args.input:
        style, weight = infer_weight(args.input)
        style = args.style or style
        weight = args.weight or weight
        out = args.output or args.out_dir / f"{args.input.stem.lower()}-twbbs.{args.format}"
        build_font(
            args.input,
            out,
            style_name=style,
            weight_class=weight,
            full=args.full,
            drop_hints=args.drop_hints,
        )
        return

    src_dir = args.sources_dir or Path(".")
    built = 0
    for src_name, out_stem, style, weight in WEIGHT_PRESETS:
        src_path = src_dir / src_name
        if not src_path.exists():
            continue
        if args.full:
            out_stem = out_stem.replace("sarasa-twbbs", "sarasa-twbbs-full")
        out_path = args.out_dir / f"{out_stem}.{args.format}"
        build_font(
            src_path,
            out_path,
            style_name=style,
            weight_class=weight,
            full=args.full,
            drop_hints=args.drop_hints,
        )
        built += 1
    if built == 0:
        parser.error(f"No SarasaMonoTC-*.ttf files found in {src_dir}. Pass an input file or --sources-dir.")


if __name__ == "__main__":
    main()
