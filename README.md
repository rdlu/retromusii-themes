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

**OneBitModernB**: OneBitMono with the fonts of the Modern B theme of
[picopadii](../picopadii):

| Use | OneBitMono | OneBitModernB |
|---|---|---|
| Track title | squaredot 29 | PICO-8 30 (5x; ASCII only) |
| Menus | Terminus 32 | Cozette 39 (3x) |
| Artist, album, menus' now-playing line | LanaPixel 14 | Cozette 26 (2x) |
| Lock-screen date | LanaPixel 14 | Cozette 13 |
| Top bar | Sazanami 12, digital7mono 20 | Spleen 24 |
| Format badges, volume, times | Sazanami 12 | Spleen 12 |
| Small labels | LanaPixel 7 | Spleen 8 |
| Lock-screen clock, battery | LanaPixel 21 | Spleen 32 |

It shares OneBitMono's images (copied into `wps/OneBitModernB/`).
Its icons are OneBitMono's scaled 2x (`icons/modone32.bmp`,
`icons/modone_viewer32.bmp`, 32 px tall to match the menu font), with a
Bluetooth rune in the radio slot, which the R1 build uses for its
Bluetooth menu.

## Fonts

`fonts-src/` holds the BDF sources, each with its licence:
- [Cozette](https://github.com/the-moonwitch/Cozette) 1.30.0 by Ines (MIT)
- [Spleen](https://github.com/fcambus/spleen) 2.2.0 by Frederic Cambus
  (BSD 2-Clause)
- PICO-8 font by Lexaloffle Games (CC0), as converted by picopadii

`mise run fonts` regenerates the `.fnt` files with Rockbox's `convbdf`
(from a built checkout at `../rockbox`, or set `RB_TOOLS`).
`tools/bdfscale.py` makes the exact 2x Cozette and 5x PICO-8. The 5x
PICO-8 is 20 px wide and monospaced, which older `convbdf` builds garble;
use one with the glyph-offset fix (rockbox-hiby-r1, `r1-bt`).

## Other tasks

- `mise run restart`: restart Rockbox cleanly (SIGINT) so it reloads
  skins and fonts
- `mise run shot`: screenshot the R1 into `shots/`
