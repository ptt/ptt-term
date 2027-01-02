#!/usr/bin/env python3
# Author: Hung-Te Lin (piaip, https://github.com/hungte/)
"""Print FONT_PROBE_TTF of src/js/font_util.js.

The font holds two empty glyphs, "A" and U+6C38, that are 3 em wide. Listed
after another font, that width shows up only if the other font lacks them.

Requires: Python 3.9+ and fonttools.
"""
import base64
import io

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

EPOCH_2026 = 3850070400

fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder([".notdef", "wide"])
fb.setupCharacterMap({0x41: "wide", 0x6C38: "wide"})
empty = TTGlyphPen(None).glyph()
fb.setupGlyf({".notdef": empty, "wide": empty})
fb.setupHorizontalMetrics({".notdef": (3000, 0), "wide": (3000, 0)})
fb.setupHorizontalHeader(ascent=800, descent=-200)
fb.setupOS2()
fb.setupNameTable({"familyName": "probe", "styleName": "Regular"})
fb.setupPost(keepGlyphNames=False)
fb.font.recalcTimestamp = False
fb.font["head"].created = fb.font["head"].modified = EPOCH_2026
out = io.BytesIO()
fb.save(out)
print(base64.b64encode(out.getvalue()).decode())
