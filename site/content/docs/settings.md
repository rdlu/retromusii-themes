---
title: Rockbox settings
weight: 2
---

Picking a theme applies the settings in its `.cfg`. A few others belong to you, and a theme leaves them alone; check those once.

## Settings to check

| Setting | Value | Where |
|---|---|---|
| Touchscreen Mode | **Absolute Point** | Settings > General Settings > Display > Touchscreen Settings |
| Show Icons | **Yes** | Settings > Theme Settings |
| Time Format | 12 or 24 hours | System > Time & Date |
| Glyphs To Cache | 1000 or more for Japanese | Settings > General Settings > System > Limits |

**Touchscreen Mode.** The play screen has touch areas: volume down and up at the ends of the volume bar, the bar itself to set the volume, the track title for track info, the album art for the playlist, the play icon to pause (hold to stop), and SHUF and REPEAT in the top bar. Themes built for upstream Rockbox also have previous and next (hold to seek) at the bottom corners. They only answer in Absolute Point mode, which is the R1's default. In 3x3 Grid mode the screen is nine large buttons instead.

**Show Icons.** The themes come with their own menu icons; with this off the menus are text only.

**Time Format.** The clocks in the top bar and on the lock screen follow it.

**Glyphs To Cache.** Rockbox keeps the characters it has drawn in memory and reads the rest from the card. The default of 250 is plenty for Latin text. With kana and kanji a screen of titles can need more than that, and the list stutters while it loads them; 1000 or more is comfortable. This only matters with the font sets that cover Japanese.

## What a theme sets

These are in the `.cfg`, so they change when you pick the theme and change again with the next one.

| Setting | Value |
|---|---|
| Font | the font set's menu font |
| Play screen and status bar skins | the theme's `.wps` and `.sbs` |
| Colours | white on black; the line selector is a bar in the accent colour with black text |
| Icons | `modone32.bmp` and `modone_viewer32.bmp` |
| Status Bar, Scroll Bar | off: the skin draws its own top bar |
| Line Padding in Lists | automatic (finger-sized lines, about 77 px on the R1); a few pixels at the small size, so more lines fit |
| Line Separator | automatic: a thin line under each item |
| Backdrop, UI viewport, file type colours | none |

Themes generated in this repository (rather than by the builder) leave Line Padding and Line Separator as you have them.

## The lock screen

In themes built for the R1 Bluetooth fork, locking the keys only puts a LOCKED badge in the middle of the top bar, in place of the shuffle and repeat labels. In themes built for upstream Rockbox (see [Which Rockbox build](../compatibility/)), the play screen becomes a lock screen: the same album art and track, but the touch controls give way to the date, a large clock and the battery level, and the LOCKED badge sits in the middle of the top bar.

The R1 has no lock switch, and Rockbox's keys for it have no Key Lock among them. To get one, bind a button to Key Lock for the play screen with Rockbox's Keyremap plugin (Plugins > Applications); a short press of the power button suits it.

## Album art

Themes built for the R1 Bluetooth fork show the art as wide as the screen, 480x480; themes built for upstream Rockbox at 440x440. Either is smaller at the extra size of some font sets, where the text takes some of its room. Rockbox uses art embedded in the track, or a `cover.jpg` next to it.
