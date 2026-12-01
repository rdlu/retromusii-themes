---
title: The font sets
weight: 4
---

RetroMusii is one layout in thirteen font sets. The layout is One Bit Mono by chronicallyoffline / Cicumpunct, redone with pixel fonts scaled by whole numbers so their pixels stay square. In every set the track title is the largest text on the play screen and in a different font from the artist and album.

Each set has a stock accent colour; the [builder](../../builder/) lets you change it, and the size. The accent colours the track title, the progress and volume bars, the visualizer, the LOCKED badge and the menu's selection bar (and, in themes built for upstream Rockbox, the peak meters and the lock-screen clock).

## Pixel and smooth

**Pixel fonts** are bitmap fonts (BDF), drawn at 2x, 3x or 4x. Most cover ASCII only, so accented or Japanese titles show boxes; Kana and Fusion cover Latin with accents, kana and kanji.

**Smooth fonts** are outline fonts (TrueType), drawn anti-aliased. All five cover Latin with accents, kana and kanji in one font. Rockbox can't fall back to a second font for characters one lacks, so ProtoJP and DuoJP are 0xProto and iA Writer Duo with IBM Plex Sans JP's Japanese merged in. Their font files are large: 1 to 12 MB each, since every one of some 13,000 to 20,000 glyphs is stored as a bitmap.

## Sizes

| Size | Pixel fonts | Smooth fonts | Menus |
|---|---|---|---|
| Small | one scale step down (3x becomes 2x) | 75% | tighter lines, more on screen |
| Comfortable | as tuned on the player | 100% | finger-sized lines |
| Extra | one scale step up (3x becomes 4x) | 125% | finger-sized lines |

A size changes the texts you read: the track title, the artist and album, and the menus. The top bar, the badges and the lock-screen clock stay as they are. The title always stays taller than the artist and album, so at some sizes it grows a step more. At the extra size the album art shrinks to make room for the taller rows.

## Screenshots

From the player, at the comfortable size with the stock colours, built for the R1 Bluetooth fork (visualizer over the art). The sets without Japanese play tracks by Rameses B; the sets with it, a Japanese title by DE DE MOUSE.

| Font set | Covers | Play screen | Menu |
|---|---|---|---|
| **Modern B** | ASCII, some accents | ![RetroMusii-ModernB play screen](../../screenshots/RetroMusii-ModernB-wps.png) | ![RetroMusii-ModernB menu](../../screenshots/RetroMusii-ModernB-menu.png) |
| **Modern A** | ASCII | ![RetroMusii-ModernA play screen](../../screenshots/RetroMusii-ModernA-wps.png) | ![RetroMusii-ModernA menu](../../screenshots/RetroMusii-ModernA-menu.png) |
| **DOS** | ASCII | ![RetroMusii-DOS play screen](../../screenshots/RetroMusii-DOS-wps.png) | ![RetroMusii-DOS menu](../../screenshots/RetroMusii-DOS-menu.png) |
| **Unix** | Latin with accents | ![RetroMusii-Unix play screen](../../screenshots/RetroMusii-Unix-wps.png) | ![RetroMusii-Unix menu](../../screenshots/RetroMusii-Unix-menu.png) |
| **Commodore** | ASCII | ![RetroMusii-Commodore play screen](../../screenshots/RetroMusii-Commodore-wps.png) | ![RetroMusii-Commodore menu](../../screenshots/RetroMusii-Commodore-menu.png) |
| **Arcade** | ASCII | ![RetroMusii-Arcade play screen](../../screenshots/RetroMusii-Arcade-wps.png) | ![RetroMusii-Arcade menu](../../screenshots/RetroMusii-Arcade-menu.png) |
| **Kana** | Latin, kana, kanji | ![RetroMusii-Kana play screen](../../screenshots/RetroMusii-Kana-wps.png) | ![RetroMusii-Kana menu](../../screenshots/RetroMusii-Kana-menu.png) |
| **Fusion** | Latin, kana, kanji | ![RetroMusii-Fusion play screen](../../screenshots/RetroMusii-Fusion-wps.png) | ![RetroMusii-Fusion menu](../../screenshots/RetroMusii-Fusion-menu.png) |
| **MonaJP** | Latin, kana, kanji | ![RetroMusii-MonaJP play screen](../../screenshots/RetroMusii-MonaJP-wps.png) | ![RetroMusii-MonaJP menu](../../screenshots/RetroMusii-MonaJP-menu.png) |
| **MonaJP Radon** | Latin, kana, kanji | ![RetroMusii-MonaJP-Radon play screen](../../screenshots/RetroMusii-MonaJP-Radon-wps.png) | ![RetroMusii-MonaJP-Radon menu](../../screenshots/RetroMusii-MonaJP-Radon-menu.png) |
| **ProtoJP** | Latin, kana, kanji | ![RetroMusii-ProtoJP play screen](../../screenshots/RetroMusii-ProtoJP-wps.png) | ![RetroMusii-ProtoJP menu](../../screenshots/RetroMusii-ProtoJP-menu.png) |
| **DuoJP** | Latin, kana, kanji | ![RetroMusii-DuoJP play screen](../../screenshots/RetroMusii-DuoJP-wps.png) | ![RetroMusii-DuoJP menu](../../screenshots/RetroMusii-DuoJP-menu.png) |
| **DuoJP Proto** | Latin, kana, kanji | ![RetroMusii-DuoJP-Proto play screen](../../screenshots/RetroMusii-DuoJP-Proto-wps.png) | ![RetroMusii-DuoJP-Proto menu](../../screenshots/RetroMusii-DuoJP-Proto-menu.png) |
