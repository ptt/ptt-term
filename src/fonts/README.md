# Fonts

## `sarasa-twbbs.woff2` (Sarasa TWBBS)

- **Copyright**: Copyright (c) 2026, Hung-Te Lin (piaip, https://github.com/hungte)
- **License**: SIL Open Font License v1.1 (see [OFL-Sarasa.txt](OFL-Sarasa.txt))
- **Upstream**: Derived from `SarasaMonoTC-Regular.ttf` in [Sarasa Gothic](https://github.com/be5invis/Sarasa-Gothic) v1.0.44.

### Modifications from `SarasaMonoTC-Regular.ttf`

- **Subset (1,080 codepoints)** tailored for Taiwan BBS (Big5/UAO) 2:1 terminals:
  - Printable ASCII (`U+0020–U+007E`) and 5 narrow Latin signs (`U+00A2/A3/A5/AF/B5`) at `500 UPM` (`0.5em`).
  - Full Box Drawing (`U+2500–U+257F`), Block Elements (`U+2580–U+259F`), UAO halfwidth Katakana (`U+FF61–U+FF9F`), and Big5/UAO wide symbols at `1000 UPM` (`1.0em`).
- **Stripped layout/vertical tables** (`GSUB`, `GPOS`, `GDEF`, `VORG`, `vhea`, `vmtx`) to disable programming ligatures and keep WOFF2 compact.
- **Normalized vertical metrics** (`hhea`, `OS/2` typo, and `OS/2` win) to exact `1.000em` (`ascent=860`, `descent=-140`, `lineGap=0` at `UPM=1000`) for `line-height: 1.0`.
- **Direct `WWID` mapping & full-cell ANSI geometry**: remapped `WWID` full-width glyphs directly into `cmap`; fitted Box Drawing, Block Elements, and ANSI right triangles (`U+25E2–U+25E5`) edge-to-edge in `[0, 1000] x [-140, 860]`.
- **Widened narrow ambiguous symbols**: widened remaining narrow East Asian Ambiguous / UAO symbols horizontally to `1000 UPM` (centered, with curly quotes inner-aligned) while preserving full original vertical height.
- **Targeted half-width vertical tucking**: tucked only half-width tall ASCII punctuation (`$ ( ) / [ \ ] { | }`) into `[-70, 785]` and half-width descenders (`g j p q y , ; Q` and `U+00B5`) into `[-119, 0]` to avoid row-highlight clipping; normal ASCII letters and digits remain untouched at original size and TrueType hinting.

## `symmingliu.woff2` (SymMingLiu)

Legacy MingLiU-based ASCII and Big5 symbol font retained for backward compatibility with saved user font lists.
