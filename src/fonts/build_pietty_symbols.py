#!/usr/bin/env python3
# Author: Hung-Te Lin (piaip, https://github.com/hungte/)
"""Split PieTTY BBS Mono into PieTTY TWBBS Symbols and an ASCII-only webfont.

Reads the four pietty-bbs-mono*.woff2 weights made by build_pietty_bbs.py and
writes:
  - pietty-twbbs-symbols*: 415 full-width Big5 symbols without ASCII, meant to
    be listed before any CJK font, in ptt-term or elsewhere.
  - pietty-bbs-mono-ascii*: half-width ASCII only, for ptt-term.
With --full it also writes pietty-bbs-mono-full*, the stand-alone font with
ASCII and symbols.

Requires: Python 3.9+, fonttools and brotli.

Examples:
    python3 build_pietty_symbols.py
    python3 build_pietty_symbols.py --full --format ttf --out-dir ./ttf
"""
from __future__ import annotations

import argparse
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates

from build_pietty_bbs import CODEPAGE_BIG5, CODEPAGE_LATIN1

ROOT = Path(__file__).resolve().parent
MONO_FAMILY = "PieTTY BBS Mono"
FAMILY = "PieTTY TWBBS Symbols"
VERSION = "1.000"
WEIGHTS = (("-extralight", "ExtraLight"), ("-light", "Light"), ("", "Regular"), ("-semibold", "SemiBold"))
ASCII = range(0x20, 0x7F)
TOP, BOTTOM = 800, -200
# How far joining glyphs reach past the cell, to hide seams between rows when
# the baseline is not on a whole pixel.
BLEED = 30
# Box drawing, blocks and triangles; not the diagonals or the hatched shade.
JOINING = (set(range(0x2500, 0x25A0)) | set(range(0x25E2, 0x25E6))) - {0x2571, 0x2572, 0x2573, 0x2591, 0x2592, 0x2593}
# Line feed, and a combining overline that only makes sense with ASCII bases.
NOT_SYMBOLS = {0x000A, 0x0305}

AUTHORS = (
    "Copyright (c) 2026, priv@.\n"
    "Copyright (c) 2026, Hung-Te Lin (piaip, https://github.com/hungte)."
)
LICENSE = "This Font Software is licensed under the SIL Open Font License, Version 1.1."
LICENSE_URL = "https://openfontlicense.org"
DESCRIPTION = (
    "415 full-width Taiwan BBS (Big5) symbols derived from PieTTY BBS Mono. "
    "Every glyph is 1 em wide; box drawing, blocks and triangles fill the whole cell."
)


def set_names(font, entries):
    table = font["name"]
    for name_id, text in entries.items():
        table.removeNames(nameID=name_id)
        if text is not None:
            table.setName(text, name_id, 3, 1, 0x0409)


def upstream_notices(font):
    lines = font["name"].getDebugName(0).splitlines()
    return [line for line in lines if line not in AUTHORS.splitlines()]


def subset(font, codepoints):
    options = Options()
    options.drop_tables += ["GSUB", "GPOS", "GDEF"]
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.notdef_outline = True
    options.recalc_timestamp = False
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)


def rename_symbols(font, style):
    regular = style == "Regular"
    postscript = f"{FAMILY.replace(' ', '')}-{style}"
    notices = "\n".join(n for n in upstream_notices(font) if "Inconsolata" not in n)
    font["name"].names = []
    set_names(font, {
        0: f"{AUTHORS}\n{notices}",
        # Windows groups at most four styles under name ID 1.
        1: FAMILY if regular else f"{FAMILY} {style}",
        2: "Regular",
        3: f"{VERSION};PieTTY;{postscript}",
        4: FAMILY if regular else f"{FAMILY} {style}",
        5: f"Version {VERSION}",
        6: postscript,
        9: "priv@; Hung-Te Lin (piaip); Adobe; Google (Noto)",
        10: DESCRIPTION,
        13: LICENSE,
        14: LICENSE_URL,
        16: FAMILY,
        17: style,
    })
    font["head"].fontRevision = float(VERSION)
    font["OS/2"].xAvgCharWidth = 1000
    # The subsetter drops Big5 because no Han is left.
    font["OS/2"].ulCodePageRange1 = CODEPAGE_LATIN1 | CODEPAGE_BIG5


def add_bleed(font):
    """Extend flat edges on the cell's top and bottom; slopes keep their angle."""
    glyf, cmap = font["glyf"], font.getBestCmap()
    for name in {cmap[cp] for cp in JOINING if cp in cmap}:
        glyph = glyf[name]
        coords, flags, ends, start = [], bytearray(), [], 0
        for end in glyph.endPtsOfContours:
            points = [(*glyph.coordinates[i], glyph.flags[i]) for i in range(start, end + 1)]
            start = end + 1
            for (x0, y0, on0), (x1, y1, on1) in zip(points, points[1:] + points[:1]):
                coords.append((x0, y0))
                flags.append(on0)
                if y0 == y1 and y0 in (TOP, BOTTOM) and on0 & on1 & 1:
                    y = TOP + BLEED if y0 == TOP else BOTTOM - BLEED
                    coords += [(x0, y), (x1, y)]
                    flags += bytes([1, 1])
            ends.append(len(coords) - 1)
        glyph.coordinates, glyph.flags, glyph.endPtsOfContours = GlyphCoordinates(coords), flags, ends
        glyph.recalcBounds(glyf)


def check_symbols(font, bleed):
    glyf, hmtx = font["glyf"], font["hmtx"]
    for cp, name in font.getBestCmap().items():
        glyph = glyf[name]
        if hmtx[name][0] != 1000:
            raise ValueError(f"U+{cp:04X} is not 1 em wide")
        if glyph.numberOfContours and not (
            0 <= glyph.xMin and glyph.xMax <= 1000 and BOTTOM - bleed <= glyph.yMin and glyph.yMax <= TOP + bleed
        ):
            raise ValueError(f"U+{cp:04X} exceeds the cell")


def save(font, path):
    font.recalcTimestamp = False
    font.flavor = "woff2" if path.suffix == ".woff2" else None
    font.save(path)
    print(f"{path.name}: {path.stat().st_size:,} bytes, {len(font.getBestCmap())} codepoints")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sources-dir", type=Path, default=ROOT)
    parser.add_argument("--out-dir", type=Path, default=ROOT)
    parser.add_argument("--format", choices=("woff2", "ttf"), default="woff2")
    parser.add_argument("--bleed", action=argparse.BooleanOptionalAction, default=True,
                        help="let joining glyphs overlap the next row by 0.03 em")
    parser.add_argument("--full", action="store_true", help="also write the complete PieTTY BBS Mono")
    args = parser.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    for suffix, style in WEIGHTS:
        source = args.sources_dir / f"pietty-bbs-mono{suffix}.woff2"
        font = TTFont(source)
        subset(font, [cp for cp in font.getBestCmap() if cp not in ASCII and cp not in NOT_SYMBOLS])
        rename_symbols(font, style)
        if args.bleed:
            add_bleed(font)
        check_symbols(font, BLEED if args.bleed else 0)
        save(font, args.out_dir / f"pietty-twbbs-symbols{suffix}.{args.format}")

        font = TTFont(source)
        subset(font, ASCII)
        save(font, args.out_dir / f"pietty-bbs-mono-ascii{suffix}.{args.format}")

        if args.full:
            font = TTFont(source)
            if args.bleed:
                add_bleed(font)
            save(font, args.out_dir / f"pietty-bbs-mono-full{suffix}.{args.format}")


if __name__ == "__main__":
    main()
