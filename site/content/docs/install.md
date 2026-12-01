---
title: Install a theme
weight: 1
---

A theme from the [builder](../../builder/) is a zip whose `.rockbox` folder mirrors the one on the player's SD card. Installing it is extracting it onto the card; the same steps are in the zip's README.

The builder makes themes for the R1 Bluetooth fork by default, with its visualizer; those need that fork. For upstream Rockbox, set **Rockbox build** to Rockbox: see [Which Rockbox build](../compatibility/).

{{% steps %}}

### Reach the SD card

Connect the R1 over USB, or put its card in a reader, so the card shows up as a drive. Its top folder already has a `.rockbox` folder: that is Rockbox itself.

### Extract the zip into the card's top folder

Let the zip's `.rockbox` folder merge with the one on the card. The theme only adds files of its own, so nothing of yours is replaced.

`.rockbox` starts with a dot, and file managers hide such folders by default. Show hidden files to see it: `Ctrl+H` on Linux, `Cmd+Shift+.` on macOS, **View > Hidden items** on Windows. If your unzip tool made a folder named after the zip, copy what is inside that folder to the card instead.

### Eject, then pick the theme

Eject the card safely. On the player, open **Settings > Theme Settings > Browse Theme Files** and choose the theme by the name you gave it.

{{% /steps %}}

From a terminal, with the card mounted at `/run/media/you/CARD`:

```sh
unzip RetroMusii-DOS.zip -d /run/media/you/CARD
sync
```

## What ends up on the card

{{< filetree/container >}}
  {{< filetree/folder name=".rockbox" >}}
    {{< filetree/folder name="themes" >}}
      {{< filetree/file name="RetroMusii-DOS.cfg" >}}
    {{< /filetree/folder >}}
    {{< filetree/folder name="wps" >}}
      {{< filetree/file name="RetroMusii-DOS.wps" >}}
      {{< filetree/file name="RetroMusii-DOS.sbs" >}}
      {{< filetree/folder name="RetroMusii-DOS" state="closed" >}}
        {{< filetree/file name="battery.bmp, seek.bmp, ..." >}}
      {{< /filetree/folder >}}
    {{< /filetree/folder >}}
    {{< filetree/folder name="fonts" >}}
      {{< filetree/file name="39-IBMVGA.fnt, 32-IBMBIOS.fnt, ..." >}}
    {{< /filetree/folder >}}
    {{< filetree/folder name="icons" >}}
      {{< filetree/file name="modone32.bmp" >}}
      {{< filetree/file name="modone_viewer32.bmp" >}}
    {{< /filetree/folder >}}
    {{< filetree/folder name="docs" >}}
      {{< filetree/folder name="RetroMusii-DOS" state="closed" >}}
        {{< filetree/file name="README.txt" >}}
        {{< filetree/folder name="licenses" state="closed" >}}{{< /filetree/folder >}}
      {{< /filetree/folder >}}
    {{< /filetree/folder >}}
  {{< /filetree/folder >}}
  {{< filetree/file name="RetroMusii-DOS-README.txt" >}}
{{< /filetree/container >}}

| File | What it is |
|---|---|
| `themes/<name>.cfg` | The theme: the file you pick. It names the others and sets the colours. |
| `wps/<name>.wps` | The play screen (and, while the keys are locked, the lock screen). |
| `wps/<name>.sbs` | The bars around the menus: title and clock above, now-playing line below. |
| `wps/<name>/` | Their images. |
| `fonts/*.fnt` | The fonts, named by line height: `39-IBMVGA.fnt` is 39 px tall. |
| `icons/*.bmp` | The menu icons. |
| `docs/<name>/` | The README and the fonts' licences. |

Fonts and icons are shared: two RetroMusii themes that use the same font at the same size use the same file.

## Several themes

Give each build its own name in the builder and install them side by side; they appear together under **Browse Theme Files**. Building again with a name already on the card replaces that theme: pick it again afterwards so Rockbox reloads it.

## Remove a theme

Pick another theme first, then delete `themes/<name>.cfg`, `wps/<name>.wps`, `wps/<name>.sbs` and the folders `wps/<name>/` and `docs/<name>/`. Delete the fonts and icons when the last RetroMusii theme goes.

## If something looks wrong

| What you see | Why |
|---|---|
| The theme isn't listed | The files went into a folder next to `.rockbox` instead of into it. `themes/<name>.cfg` must be at `.rockbox/themes/` on the card. |
| Text in Rockbox's built-in small font | A font file is missing from `.rockbox/fonts/`. Extract the zip again. |
| Boxes or gaps in titles | The font set doesn't have those characters. Kana, Fusion and the JP sets cover Latin with accents, kana and kanji. |
| The menus have the theme's fonts, but the play screen is plain text | The theme was built for the R1 Bluetooth fork and this is another build: see [Which Rockbox build](../compatibility/). |
| Buttons on the play screen don't react | Touchscreen mode isn't Absolute Point: see [Rockbox settings](../settings/). |
| Japanese titles draw slowly | Raise Glyphs To Cache: see [Rockbox settings](../settings/). |
