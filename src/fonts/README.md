# Fonts

## Rebuilding

Every font here can be rebuilt with Python 3.9+, `fonttools` and `brotli`. Put the upstream fonts below in `sources/`, then run:

```bash
python3 build_pietty_bbs.py --mono-weights --sources-dir sources
python3 build_pietty_symbols.py
python3 build_sarasa_twbbs.py --sources-dir sources --out-dir .
```

Use `--format ttf --out-dir DIR` for installable fonts.

`build_font_probe.py` prints the tiny font embedded in `src/js/font_util.js`, which detects whether a font is installed.

| Upstream | Files | Version |
| --- | --- | --- |
| [Inconsolata](https://github.com/googlefonts/Inconsolata/tree/39212f90dae56b526abc65121a7039a542eb11f9/fonts/ttf) | `Inconsolata-{ExtraLight,Light,Regular,SemiBold}.ttf` | 3.100 |
| [Noto Serif CJK TC](https://github.com/notofonts/noto-cjk/tree/Serif2.003/Serif/OTF/TraditionalChinese) | `NotoSerifCJKtc-{ExtraLight,Light,Regular,SemiBold}.otf` | 2.003 |
| [Noto Sans Mono](https://github.com/googlefonts/noto-fonts/tree/v20201206-phase3/hinted/ttf/NotoSansMono) | `NotoSansMono-Regular.ttf` | v20201206-phase3 |
| [Noto Sans Math](https://github.com/googlefonts/noto-fonts/tree/v20201206-phase3/hinted/ttf/NotoSansMath) | `NotoSansMath-Regular.ttf` | v20201206-phase3 |
| [Sarasa Mono TC](https://github.com/be5invis/Sarasa-Gothic/releases/tag/v1.0.44) | `SarasaMonoTC-{ExtraLight,Light,Regular,SemiBold}.ttf` | 1.0.44 |

## `sarasa-twbbs*.woff2` (Sarasa TWBBS)

- **Files / Weights**:
  - `sarasa-twbbs-extralight.woff2` (`font-weight: 200`, ExtraLight)
  - `sarasa-twbbs-light.woff2` (`font-weight: 300`, Light)
  - `sarasa-twbbs.woff2` (`font-weight: 400`, Regular)
  - `sarasa-twbbs-semibold.woff2` (`font-weight: 600`, SemiBold)
- **Copyright**: Copyright (c) 2026, Hung-Te Lin (piaip, https://github.com/hungte)
- **License**: SIL Open Font License v1.1 (see [OFL-Sarasa.txt](OFL-Sarasa.txt))
- **Upstream**: Derived from `SarasaMonoTC-{ExtraLight,Light,Regular,SemiBold}.ttf` in [Sarasa Gothic](https://github.com/be5invis/Sarasa-Gothic) v1.0.44.

### Modifications from `SarasaMonoTC-*.ttf`

- **Subset**: the bundled files hold only printable ASCII (`U+0020–U+007E`), because ptt-term takes symbols from `PieTTY TWBBS Symbols`. Run `build_sarasa_twbbs.py --full` for a stand-alone font (`sarasa-twbbs-full*`) with 1,080 codepoints; the symbol notes below apply to that build:
  - ASCII and 5 narrow Latin signs (`U+00A2/A3/A5/AF/B5`) at `500 UPM` (`0.5em`).
  - 415 Big5 and 570 UAO/UTF-8 symbols, including Box Drawing, Block Elements, ANSI right triangles (`U+25E2–U+25E5`), at `1000 UPM` (`1.0em`).
- **Stripped layout/vertical tables** (`GSUB`, `GPOS`, `GDEF`, `VORG`, `vhea`, `vmtx`) to disable programming ligatures and keep WOFF2 compact.
- **Normalized vertical metrics** (`hhea`, `OS/2` typo, and `OS/2` win) to exact `1.000em` (`ascent=860`, `descent=-140`, `lineGap=0` at `UPM=1000`) for `line-height: 1.0`.
- **Direct `WWID` mapping & full-cell ANSI geometry**: remapped `WWID` full-width glyphs directly into `cmap`; fitted Box Drawing, Block Elements, and ANSI right triangles (`U+25E2–U+25E5`) edge-to-edge in `[0, 1000] x [-140, 860]`.
- **Enlarged geometric & suit symbols**: scaled `■ □ ▣–▩` (`U+25A0–U+25A9`, `800×800`), `▲ △ ▼ ▽` (`940×814`), `▶ ▷ ◀ ◁` (`780×900`), `◆ ◇ ◈` (`940×940`), `○ ◎ ● ◐ ◑` (`880×880`), `◯` (`940×940`), `★ ☆` (`924×880`), and poker suits (`♠ ♡ ♣ ♤ ♥ ♧`) to match `PieTTY BBS Mono` proportions while preserving each weight's native stroke thickness on hollow shapes.
- **Redrawn half-width math & gender signs**: `× ÷ ± ≦ ≧ ≠ ≡ ∩ ∪ ⊕ ⊙ ⊥ ∠ ∟ ⊿ ∴ ∵ ♀ ♁ ♂` are drawn at `PieTTY BBS Mono` size, using the stroke width and dot size of each source weight.
- **Widened narrow ambiguous symbols**: widened remaining narrow East Asian Ambiguous / UAO symbols horizontally to `1000 UPM` (centered, with curly quotes inner-aligned) while preserving full original vertical height.
- **Targeted half-width baseline & descender shaping**: lifted half-width ASCII baseline by `+25` UPM (for visual alignment with CJK and `165` UPM of descender clearance inside `[-140, 860]`), preserved full stroke thickness on `g`/`j` hooks (rigidly lifting the lower curve rather than squashing it), shortened `y` along its exact diagonal slopes and `p`/`q`/`µ` stems to `-130`, rigidly lifted `,`/`;`, and tucked tall punctuation (`$ ( ) / [ \ ] { | }`) into `[-50, 795]` to avoid row-highlight clipping while keeping letters and digits full size.

## `pietty-bbs-mono*.woff2` (PieTTY BBS Mono)

- **Files / Weights**:
  - `pietty-bbs-mono-extralight.woff2` (`font-weight: 200`, ExtraLight)
  - `pietty-bbs-mono-light.woff2` (`font-weight: 300`, Light)
  - `pietty-bbs-mono.woff2` (`font-weight: 400`, Regular — WOFF2 conversion of `PieTTY-BBS-Mono-Regular.ttf` v1.003)
  - `pietty-bbs-mono-semibold.woff2` (`font-weight: 600`, SemiBold)
- **Copyright**: Copyright (c) 2026, priv@; Copyright (c) 2026, Hung-Te Lin (piaip, https://github.com/hungte); upstream notices in the license file
- **License**: SIL Open Font License v1.1 (see [OFL-PieTTY-BBS-Mono.txt](OFL-PieTTY-BBS-Mono.txt))
- **Description**: 512-codepoint BBS companion font (`500 UPM` half-width ASCII from Inconsolata + `1000 UPM` full-width Big5 symbols from Noto Serif CJK TC, Noto Sans Mono, and Noto Sans Math, with 32-UPM box drawing). Built with `build_pietty_bbs.py --mono-weights`: each weight uses the matching Inconsolata and Noto Serif CJK TC, while box drawing, blocks and triangles stay at the Regular weight.
- These full fonts are the source for the two sets below and are not shipped by ptt-term. `build_pietty_symbols.py --full` exports them as `pietty-bbs-mono-full*`.

## `pietty-bbs-mono-ascii*.woff2` (PieTTY BBS Mono, ASCII only)

The 95 half-width ASCII glyphs of `PieTTY BBS Mono`, served by ptt-term under the same family name. Built with `build_pietty_symbols.py`.

## `pietty-twbbs-symbols*.woff2` (PieTTY TWBBS Symbols)

415 full-width Big5 symbols of `PieTTY BBS Mono` in the same four weights, usable in any program. Built with `build_pietty_symbols.py`; add `--format ttf` for installable fonts.

- **No ASCII**, so it can be listed before other fonts without replacing their letters.
- **Full-cell art**: box drawing, blocks and triangles reach every edge of the `[0, 1000] x [-200, 800]` cell, and join when the line height is `1.0`. Their flat top and bottom edges reach another `0.03em` past the cell to hide seams between rows; build with `--no-bleed` for exact cells.
- **Terminals** must treat East Asian Ambiguous characters as wide.
- ptt-term leaves out the full-width letters and digits with `unicode-range`, so they match the CJK font.
