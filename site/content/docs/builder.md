---
title: How the builder works
weight: 6
---

The [builder](../../builder/) runs in your browser. The site only serves files: the font sources, the hand-written RetroMusii-ModernB skin, and the code. Nothing you choose is sent anywhere.

## What happens when you build

1. **Fonts.** The font sources of the chosen set are downloaded: a few kilobytes for an ASCII pixel font, up to 29 MB for a smooth set with Japanese (each card shows its size).
2. **Layout.** The generator takes the RetroMusii-ModernB skin and rewrites it for the fonts: font names, the accent colour, and every position that depends on a font's height or width. The top bar packs its labels by character width; the artist, title and album rows stack by height; rows too tall for their space take it from the album art.
3. **Preview.** A small skin renderer draws the generated `.wps` and `.sbs` with the generated glyphs. It reads the files that go in the zip, so it shows what they say.
4. **Conversion.** Each font is converted to Rockbox's `.fnt` at each size the theme uses.
5. **Rockbox build.** Built for the R1 Bluetooth fork (the default), the skin has the fork's visualizer over the album art; the preview animates it with made-up music. Built for Rockbox, the skin leaves out the one tag that only the R1 Bluetooth fork has, the visualizer's, and gets the peak meters and seek buttons at the bottom of the play screen, which the fork's template no longer has: see [Which Rockbox build](../compatibility/).
6. **Zip.** The theme files, fonts, icons, licences and a README are packed and handed to the browser as a download.

## Pixel fonts: JavaScript

BDF fonts are parsed, scaled by a whole number (each pixel becomes a 2x2, 3x3, ... block) and written as 1-bit `.fnt` files. The converter is a port of Rockbox's `convbdf`, and the repository's tests compare its output byte for byte with the fonts `convbdf` built.

One difference is deliberate. In `convbdf`, a glyph whose left bearing is 17 px or more after scaling comes out blank; a few do at 3x and 4x, such as `〈` in Cozette. The builder draws them.

## Smooth fonts: Rust in WebAssembly

Outline fonts need a rasteriser, so this part is a 100 kB WebAssembly module written in Rust (`tools/ttf2fnt`): a port of Rockbox's `convttf`, with `ttf-parser` reading the font and `ab_glyph_rasterizer` drawing it. It writes the same 4-bit anti-aliased `.fnt` format with the same line metrics, and packs glyphs the same way.

It differs from `convttf` in one respect: `convttf` uses FreeType, which hints glyphs (nudges their outlines onto the pixel grid), and the module draws them unhinted. Line heights are identical; glyph widths are within a pixel; edges are slightly softer, mostly visible at the smallest sizes (the 14 to 17 px badges and times). The themes in the repository are built with `convttf`, so a smooth theme from the builder is not bit-identical to the repository's.

## Limits

- **The preview is a model, not the player.** It implements the skin tags RetroMusii uses and the list drawing of the R1 build. Scrolling text, the peak meters' movement and your own settings aren't simulated.
- **Font sets are fixed pairings.** Each has been checked on the player; the builder varies their size and colour, not which font goes where.
- **Pixel sizes move in whole steps,** so small and extra are a bigger jump for pixel fonts than for smooth ones.
- **Only the Basic Multilingual Plane.** Rockbox can't store characters above U+FFFF, so emoji and rare kanji are left out.
