# Rockbox themes

Custom Rockbox themes for the HiBy R1 (480x800).

`rockbox/` mirrors the player's `/.rockbox` folder, so installing a theme
is copying it on top: `mise run deploy:adb` over adb, or
`mise run deploy:sd` to the mounted SD card. Then pick the theme under
Settings → Theme Settings → Browse Theme Files.

## Themes

**OneBitMono**: "One Bit Mono" by chronicallyoffline / Cicumpunct Δ
(CC BY-SA; see the header of its files), with local changes:
- the clock follows the 12/24-hour Time Format setting
- the lock screen keeps the playback layout: album art, track info,
  volume and progress stay, and the touch controls give way to the date,
  a large clock and the battery

Its fonts (LanaPixel, squaredot, digital7mono) aren't committed: they came
with the original theme pack without a licence. Sazanami Mincho is in
Rockbox's font pack.

### RetroMusii

RetroMusii is OneBitMono's layout redone with the pixel fonts of
[picopadii](../picopadii)'s themes, scaled by whole numbers so the pixels
stay square. In every variant the track title is the largest text and uses
a different font from the artist and album. The icons are OneBitMono's
scaled 2x (`icons/modone32.bmp`, `icons/modone_viewer32.bmp`) to suit the
larger menu fonts, with a Bluetooth rune in the radio slot, which the R1
build uses for its Bluetooth menu.

| Theme | Track title | Artist, album | Menus | Top bar | Accent |
|---|---|---|---|---|---|
| RetroMusii-ModernB | PICO-8 30 | Cozette 26 | Cozette 39 | Spleen 24 | white |
| RetroMusii-ModernA | Tiny5 28 | Departure Mono 22 | Departure Mono 33 | Departure Mono 22 | Indigo 200 `9FA8DA` |
| RetroMusii-DOS | IBM BIOS 32 | IBM VGA 26 | IBM VGA 39 | IBM BIOS 16 | Amber 300 `FFD54F` |
| RetroMusii-Unix | misc-fixed 5x8 at 32 | misc-fixed 6x13B at 26 | 6x13B at 39 | 6x13B at 26 | Light Green 300 `AED581` |
| RetroMusii-Commodore | Arcade 32 | BESCII 24 | BESCII 32 | BESCII 16 | Indigo A100 `8C9EFF` |
| RetroMusii-Arcade | Arcade 32 | PICO-8 24 | Arcade 32 | Arcade 16 | Pink 200 `F48FB1` |
| RetroMusii-Kana | Galmuri11 32 | Ark Pixel 10 at 28 | Ark Pixel 12 at 32 | Galmuri9 24 | Deep Purple 200 `B39DDB` |
| RetroMusii-Fusion | Fusion Pixel 8 at 32 | Fusion Pixel 12 at 24 | Fusion Pixel 12 at 36 | Fusion Pixel 12 at 24 | Indigo 200 `9FA8DA` |

The accents are Material 200/300 tones, which keep their contrast on the
black background. They colour the track title, the progress and volume
bars, the peak meters, the LOCKED badge, the lock-screen clock and the
menu selection bar. The 1-bit images take the colour of their viewport.

RetroMusii-ModernB is written by hand; the other variants are generated
from it by `tools/variants.py` (`mise run variants`), which holds each
variant's fonts and accent and works out the layout from the font sizes.
Change a variant there, not in its generated files. Most of these fonts
cover ASCII only (Cozette, Spleen and misc-fixed go further), so accented
or Japanese titles show placeholder boxes in them. RetroMusii-Fusion and
RetroMusii-Kana are the ones for those: Fusion Pixel, Galmuri and Ark Pixel
cover Latin with accents, kana and kanji (Fusion Pixel 12: about 19,500;
Ark Pixel 12: about 18,700; Galmuri: about 6,400). Fusion's chunky 8 px
title is the closest to RetroMusii-ModernB's PICO-8 one.

#### Smooth fonts with Japanese

These variants use outline (TTF/OTF) fonts converted with Rockbox's
`convttf`, which renders them anti-aliased, instead of pixel fonts. Each
covers Latin with accents, kana and kanji, so Japanese titles show in the
same font as the rest.

| Theme | Track title | Artist, album | Menus | Top bar | Accent |
|---|---|---|---|---|---|
| RetroMusii-MonaJP | MonaJP Krypton Bold 40 | MonaJP Krypton 30 | MonaJP Krypton 40 | MonaJP Krypton 26 | Cyan 200 `80DEEA` |
| RetroMusii-MonaJP-Radon | MonaJP Radon Bold 40 | MonaJP Krypton 30 | MonaJP Krypton 40 | MonaJP Krypton 26 | Cyan 200 `80DEEA` |
| RetroMusii-ProtoJP | ProtoJP Bold 46 | ProtoJP 30 | ProtoJP 40 | ProtoJP 26 | Teal 200 `80CBC4` |
| RetroMusii-DuoJP | DuoJP Bold 40 | DuoJP 30 | DuoJP 40 | DuoJP 26 | Indigo 200 `9FA8DA` |
| RetroMusii-DuoJP-Proto | ProtoJP Bold 46 | DuoJP 30 | DuoJP 40 | DuoJP 26 | Indigo 200 `9FA8DA` |

The sizes are line heights in pixels: `tools/variants.py` picks the
`convttf` pixel size whose line height comes closest, since fonts differ a
lot in line spacing. MonaJP is Moralerspace HW (Monaspace with IBM Plex
Sans JP). ProtoJP (0xProto) and DuoJP (iA Writer Duo) are merged here:
`tools/mergejp.py` copies IBM Plex Sans JP's kana, kanji and full-width
forms into the Latin font with FontForge, and `variants.py` runs it when
a merged font is missing from `.fontcache/`. Rockbox can't fall back to a
second font for characters one lacks, so a font has to carry both scripts.

These fonts are large: every glyph is stored as a 4-bit bitmap, and with
about 13,000–20,000 CJK glyphs each size takes 1–12 MB (about 116 MB for
all five themes). Building them needs FontForge and a `convttf` built in
the Rockbox checkout (`make convttf` in `tools/`).

### Screenshots

`docs/screenshots/` has each theme's play screen and main menu, taken on
the R1 with `mise run screenshots`. Refresh them after changing a theme.

| | Play screen | Menu |
|---|---|---|
| RetroMusii-ModernB | ![](docs/screenshots/RetroMusii-ModernB-wps.png) | ![](docs/screenshots/RetroMusii-ModernB-menu.png) |
| RetroMusii-ModernA | ![](docs/screenshots/RetroMusii-ModernA-wps.png) | ![](docs/screenshots/RetroMusii-ModernA-menu.png) |
| RetroMusii-DOS | ![](docs/screenshots/RetroMusii-DOS-wps.png) | ![](docs/screenshots/RetroMusii-DOS-menu.png) |
| RetroMusii-Unix | ![](docs/screenshots/RetroMusii-Unix-wps.png) | ![](docs/screenshots/RetroMusii-Unix-menu.png) |
| RetroMusii-Commodore | ![](docs/screenshots/RetroMusii-Commodore-wps.png) | ![](docs/screenshots/RetroMusii-Commodore-menu.png) |
| RetroMusii-Arcade | ![](docs/screenshots/RetroMusii-Arcade-wps.png) | ![](docs/screenshots/RetroMusii-Arcade-menu.png) |
| RetroMusii-Kana | ![](docs/screenshots/RetroMusii-Kana-wps.png) | ![](docs/screenshots/RetroMusii-Kana-menu.png) |
| RetroMusii-Fusion | ![](docs/screenshots/RetroMusii-Fusion-wps.png) | ![](docs/screenshots/RetroMusii-Fusion-menu.png) |
| RetroMusii-MonaJP | ![](docs/screenshots/RetroMusii-MonaJP-wps.png) | ![](docs/screenshots/RetroMusii-MonaJP-menu.png) |
| RetroMusii-MonaJP-Radon | ![](docs/screenshots/RetroMusii-MonaJP-Radon-wps.png) | ![](docs/screenshots/RetroMusii-MonaJP-Radon-menu.png) |
| RetroMusii-ProtoJP | ![](docs/screenshots/RetroMusii-ProtoJP-wps.png) | ![](docs/screenshots/RetroMusii-ProtoJP-menu.png) |
| RetroMusii-DuoJP | ![](docs/screenshots/RetroMusii-DuoJP-wps.png) | ![](docs/screenshots/RetroMusii-DuoJP-menu.png) |
| RetroMusii-DuoJP-Proto | ![](docs/screenshots/RetroMusii-DuoJP-Proto-wps.png) | ![](docs/screenshots/RetroMusii-DuoJP-Proto-menu.png) |
| OneBitMono | ![](docs/screenshots/OneBitMono-wps.png) | ![](docs/screenshots/OneBitMono-menu.png) |

## Fonts

`fonts-src/` holds the font sources (BDF, and TTF/OTF for the smooth
fonts), each with its licence:
- [Cozette](https://github.com/the-moonwitch/Cozette) 1.30.0 by Ines (MIT)
- [Spleen](https://github.com/fcambus/spleen) 2.2.0 by Frederic Cambus
  (BSD 2-Clause)
- PICO-8 font by Lexaloffle Games (CC0), as converted by picopadii
- BmPlus IBM VGA 8x14 and IBM BIOS 8x8, from VileR's Ultimate Oldschool
  PC Font Pack (CC BY-SA 4.0): the RetroMusii-DOS skins and fonts that use
  them are adaptations under the same licence
- misc-fixed 6x13B and 5x8 (public domain)
- Departure Mono by Helena Zhang, and Tiny5 by the Tiny5 Project Authors
  (both SIL OFL 1.1, no Reserved Font Name)
- BESCII Mono by Damian Vila (CC0)
- [Ark Pixel](https://github.com/TakWolf/ark-pixel-font) 2026.11.10 by
  TakWolf, 10 and 12 px proportional, Japanese build (SIL OFL 1.1)
- [Galmuri](https://github.com/quiple/galmuri) 2.40.4 by Lee Minseo, 7, 9
  and 11 px (SIL OFL 1.1)
- [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font) 2026.11.10
  by TakWolf, 8 and 12 px monospaced, Japanese build (SIL OFL 1.1). It
  merges glyphs from other fonts; their licences are in
  `fonts-src/fusion-pixel/LICENSES-8px` and `LICENSES-12px`
- Arcade: picopadii's ASCII conversion of Press Start 2P by CodeMan38
  (SIL OFL 1.1). Press Start 2P is a Reserved Font Name, so the modified
  version is called Arcade; see `fonts-src/arcade/Arcade-OFL.txt`
- [Moralerspace](https://github.com/yuru7/moralerspace) HW 2.0.0 by Yuko
  Otawara, Krypton and Radon (SIL OFL 1.1). Moralerspace is a Reserved
  Font Name, so the converted fonts are called MonaJP
- [0xProto](https://github.com/0xType/0xProto) 2.502 by the 0xType
  Project Authors (SIL OFL 1.1)
- [iA Writer Duo](https://github.com/iaolo/iA-Fonts) by Information
  Architects, based on IBM Plex Mono (SIL OFL 1.1, Reserved Font Names
  "iA Writer" and "Plex")
- [IBM Plex Sans JP](https://github.com/IBM/plex) 3.0.0 by IBM (SIL OFL
  1.1, Reserved Font Name "Plex")

ProtoJP and DuoJP, the merges of 0xProto and iA Writer Duo with IBM Plex
Sans JP, are modified versions under the SIL OFL 1.1; they are renamed
because of the Reserved Font Names.

The BDF files of the picopadii fonts come from picopadii's
`tools/screen-preview/fonts/bdf/`, with the licence files from its
`crates/padii-screen/fonts-licences/`.

`mise run fonts` regenerates the `.fnt` files with Rockbox's `convbdf`
(from a built checkout at `../rockbox`, or set `RB_TOOLS`).
`tools/bdfscale.py` makes the exact scaled sizes (`mise run variants`
builds the variants' own). The 5x
PICO-8 is 20 px wide and monospaced, which older `convbdf` builds garble;
use one with the glyph-offset fix (rockbox-hiby-r1, `r1-bt`).

## Tasks

`mise tasks` lists them all. For a theme change:

1. Edit the skins (`rockbox/wps/`), the theme `.cfg` files or, for a
   generated variant, `tools/variants.py`.
2. `mise run build`: regenerate the fonts and the variants (or
   `mise run variants` for the variants only).
3. `mise run check`: offline check that each theme's `.cfg` names files
   that exist, and each skin loads only fonts and images in the repo.
4. `mise run preview RetroMusii-DOS`: check, deploy over adb, switch to
   the theme and save a screenshot to `shots/`.
5. `mise run screenshots`: refresh `docs/screenshots/` before
   committing.

Others:
- `mise run deploy:adb`, `SDCARD=/run/media/… mise run deploy:sd`: copy
  `rockbox/` onto the player
- `mise run apply <theme>`: switch the R1 to a theme over adb (merges the
  theme's `.cfg` into `config.cfg` and restarts Rockbox)
- `mise run restart`: restart Rockbox cleanly (SIGINT) so it reloads
  skins and fonts
- `mise run shot`: screenshot the R1 into `shots/`

Every apply restarts Rockbox, and restarting it in quick succession once
wedged the R1's USB gadget until a reboot; the screenshot task waits
between restarts for that reason.
