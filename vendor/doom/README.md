# DOOM in Garlic

This directory contains the **Linux DOOM 1.10** source code (1997, id Software)
compiled to WebAssembly so that searching **`DOOM day`** in Garlic's address bar
or new-tab search opens the game inside a Garlic tab, served locally through
`clove://doom/doom.html`. No external page or network connection is required.

## Layout

- `src/` — original `linuxdoom-1.10` C sources (only `d_main.c`, `w_wad.c` and `strupr` renamed for Emscripten compatibility).
- `shims/` — Emscripten replacements for `i_main.c`, `i_system.c`, `i_video.c`, `i_sound.c`, `i_net.c` (canvas framebuffer, Web Audio SFX, single-player loop).
- `web/doom.js`, `web/doom.wasm` — compiled engine (`350 KB` WASM).
- `web/freedoom1.wad.gz` — bundled **Freedoom Phase 1** v0.13.0 (~10 MB compressed), a free/libre IWAD.
- `web/doom.html`, `web/doom-loader.js` — canvas renderer, keyboard/pointer-lock input, Web Audio engine and WAD loader.
- `LICENSE.TXT` — DOOM Source Code License / GPL-2.0 (verbatim).
- `web/FREEDOOM-COPYING.txt` — Freedoom BSD-3-Clause license (verbatim).

## Rebuild the WebAssembly engine

Requires [Emscripten](https://emscripten.org/) (`emcc`). On this machine the SDK
lives at `C:/Users/PC-2/AppData/Local/emsdk`; `build.js` detects it automatically,
otherwise put `emcc` on `PATH`.

```powershell
npm.cmd run build:doom
```

## Controls

`WASD` / arrows move, `Ctrl` or `Space` fire, `E` use, `Tab` automap, `Esc` menu
(releases pointer lock). Click the canvas to capture the mouse.

## Custom WADs

Use **Load your WAD…** inside the game page to pick an `.wad` file from disk:

- An `IWAD` replaces Freedoom as the main game data (automatically mapped to `/doom/doom.wad` or `/doom/doom2.wad` by detecting `E1M1` / `MAP01`).
- A `PWAD` is loaded as an add-on with `-file /doom/pwad.wad` on top of the bundled Freedoom.
- **Use Freedoom** resets to the bundled WAD.

WAD files stay in memory for the current tab session; they are never uploaded.

## Known limitations

- Original Linux DOOM 1.10 has no music playback (only SFX are supported by the Web Audio shim).
- Single-player only; the UDP/IPX network code is replaced by a local `doomcom` shim.
- Savegames are written to Emscripten's in-memory filesystem and last until the tab is closed.

## Licensing

The DOOM engine and `LICENSE.TXT` are distributed as a separate component under
the DOOM Source Code License (GPL-2.0); Garlic itself remains MIT-licensed.
Freedoom data is BSD-3-Clause (see `web/FREEDOOM-COPYING.txt`).
