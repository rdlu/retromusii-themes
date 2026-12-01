---
title: Which Rockbox build
weight: 3
---

The themes are for the **HiBy R1** (480x800, touch screen). Two Rockbox builds run on it: upstream Rockbox, from [rockbox.org](https://www.rockbox.org), and the [R1 Bluetooth fork](https://github.com/rdlu/rockbox-hiby-r1), which adds Bluetooth headphones and other R1 work on top of it.

| Theme | Upstream Rockbox | R1 Bluetooth fork |
|---|---|---|
| From the builder, built for **R1 Bluetooth fork** (the default) | the play screen does not load | works, on a build that has the visualizer |
| From the builder, built for **Rockbox** | works | works, with peak meters in place of the visualizer |
| The `rockbox/` folder of the repository | the play screen does not load | works, on a build that has the visualizer |

## What differs

The fork has a **visualizer** that can draw over the album art or in its place, and a skin asks for it with a tag of its own, `%vz`. Upstream Rockbox does not know that tag, and Rockbox refuses a whole skin over one unknown tag. So on upstream a theme with `%vz` still sets its fonts, colours and menus, but the play screen is Rockbox's built-in one, not the theme's. The same happens on a fork build from before the visualizer.

Everything else the themes use is in upstream Rockbox: the touch areas, the album art, the fonts (including the anti-aliased ones), the lock screen, the list settings.

The builder's **Rockbox build** choice gives one of two play screens:

| | Built for Rockbox | Built for the R1 Bluetooth fork |
|---|---|---|
| Album art | 440 px, with a margin | as wide as the screen, with the visualizer over it if you turn it on |
| Codec and bitrate | beside the artist | in a row under the album, with the genre and the playlist's name |
| Bottom of the play screen | volume and progress, then peak meters with seek buttons either side | volume and progress |
| While the keys are locked | the date, a large clock and the battery take the meters' place | a LOCKED badge in the middle of the top bar, in place of shuffle and repeat |

The builder defaults to the fork, for the visualizer. A theme built for Rockbox works everywhere: pick that if you run upstream Rockbox or are not sure which build you have.

## Telling which build you have

The fork has a **Bluetooth** entry in the main menu; upstream does not. A fork build has the visualizer if **Settings > Theme Settings** has a **Visualizer** entry.

## Switching builds

A theme built for the fork stops showing its play screen when you go back to upstream. Build it again for Rockbox under the same name, extract it over the old one, and pick it again.

## Other players

The layout is drawn for 480x800 pixels and a touch screen, so the themes do not fit other players as they are.
