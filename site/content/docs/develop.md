---
title: Working on the themes
weight: 7
---

The repository holds the themes as they sit on the player, the tools that generate them, and this site.

| Path | What |
|---|---|
| `rockbox/` | Mirrors the player's `/.rockbox`: `themes/`, `wps/`, `fonts/`, `icons/`. Deploying copies it on top. |
| `fonts-src/` | Font sources (BDF, TTF, OTF), each with its licence. |
| `tools/variants.json` | The fonts and the variants: which font plays which role at what size, and the accent. |
| `tools/variants.py` | Generates each variant's `.cfg`, `.wps`, `.sbs` and fonts from RetroMusii-ModernB. |
| `tools/ttf2fnt/` | The Rust crate behind the builder's smooth fonts. |
| `site/` | This site: Hugo with the Hextra theme. |
| `site/assets/js/lib/` | The builder's library: font conversion, the generator, the preview renderer, the zip writer. |
| `docs/screenshots/` | Screenshots from the player. |

RetroMusii-ModernB is written by hand. Every other variant is generated from it, so a change to a generated file is lost at the next run: change `tools/variants.json`, or the template.

## Tasks

`mise tasks` lists them.

| Task | Does |
|---|---|
| `mise run build` | Regenerates the base fonts, then the variants. |
| `mise run variants` | Regenerates the variants only. |
| `mise run check` | Checks offline that each theme names files that exist and each skin loads only fonts and images in the repository. |
| `mise run deploy:adb`, `deploy:sd` | Copies `rockbox/` onto the player over adb, or onto the mounted card (`SDCARD=...`). |
| `mise run apply <theme>` | Switches the R1 to a theme over adb. |
| `mise run preview <theme>` | Check, deploy, apply, and save a screenshot to `shots/`. |
| `mise run screenshots` | Refreshes `docs/screenshots/`. |
| `mise run site:assets` | Gathers what the builder downloads into `site/static/builder/` and builds the WebAssembly module. |
| `mise run site:test` | Runs the builder's tests. |
| `mise run site:serve` | Serves the site at `http://localhost:1313/`. |
| `mise run site:build` | Builds the site into `site/public/`. |

Building the themes needs Rockbox's `convbdf` and `convttf` from a built checkout (`RB_TOOLS`, by default `../rockbox/tools`), and FontForge for the merged Japanese fonts. The site needs Hugo, Node.js, and Rust with the `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`).

## One generator, twice

`tools/variants.py` generates the themes in the repository; `site/assets/js/lib/theme.js` generates them in the browser. They are the same algorithm in two languages, reading the same `tools/variants.json` and the same template, and the tests hold them together:

- `bdf.test.mjs` rebuilds every pixel font in `rockbox/fonts/` and compares it byte for byte with `convbdf`'s.
- `theme.test.mjs` regenerates every variant in `rockbox/` and compares the `.cfg`, `.wps` and `.sbs` with `variants.py`'s.
- `package.test.mjs` builds whole packages, for every font set and size, and checks that each names only files it contains and that the zip is valid.

So a layout change goes in both `make()` in `variants.py` and `generate()` in `theme.js`, and `mise run site:test` says whether they still agree.

## Tags of the fork

The template uses `%vz`, the visualizer tag of the R1 Bluetooth fork, so the themes in `rockbox/` need that fork. The builder takes such tags out unless the theme is built for the fork: they are listed in `FORK_TAG` in `site/assets/js/lib/build.js`. A new fork-only tag in the template goes there too, and in the preview's tag table in `skin.js`.

The play screens differ more than by that tag: the fork's has the album art across the whole width and volume and progress at the bottom, upstream's has peak meters between seek buttons there instead, and a date and clock strip while locked. So upstream's is a template of its own, `tools/upstream/RetroMusii-ModernB.wps`, with its own layout in `theme.js` (`upstreamLayout()`; the fork's is `forkLayout()`, the same rule as `make()` in `variants.py`). `variants.py` only makes fork themes. A change to what both share, such as the top bar, goes in both templates; `package.test.mjs` checks both builds.

## Adding a variant

1. Put the font and its licence in `fonts-src/<name>/`.
2. Add the font to `fonts` and the variant to `variants` in `tools/variants.json`. The file's header explains the fields.
3. `mise run variants`, `mise run check`, then `mise run preview <theme>` to see it on the player.
4. `mise run screenshots` for the docs, and `mise run site:test`.

The builder picks the new variant up from `variants.json`; there is no list to update on the site. If the skin uses a tag the preview renderer doesn't know yet, add it to `site/assets/js/lib/skin.js`.

## Looking at the preview without a browser

```sh
cd site
node scripts/render.mjs RetroMusii-DOS extra 80CBC4 shots
```

writes the play screen, lock screen and menu as PNG files, drawn by the same renderer as the site.

## Publishing the site

`mise run site:build` writes a static site to `site/public/` (about 65 MB, most of it font sources). It can be served from any static host. Under a sub-path, pass the address: `hugo -s site --minify --baseURL https://example.org/retromusii/`.
