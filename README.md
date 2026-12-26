# Garlic

> A browser that strips away layers until only the essentials remain, organizes browsing by context, and runs your own content in a closed, verifiable space.

To continue in another session, see `ESTADO_SESION.txt`.

## Status

Phases 0 through 5 are complete: the contract, skeleton, peeling, classification, local blocking, and signed `.clove` installer. Also included: Braid (encrypted export), `read:dom` permissions with a per-capsule bridge, tab restoration, a rules editor, a file browser, and a download manager.

Persistence uses JSON in `userData`. SQLite is not used because the browser has no accounts or logins: there are no user sessions to manage.

## Run

Requires Node.js 18+ and an installed Electron. To open it by double-clicking, use **`Abrir Garlic.bat`** in the project root. If the compiled version exists (`dist\Garlic-win32-x64\Garlic.exe`), the `.bat` opens it and Windows shows it as **Garlic** with its icon; otherwise it starts in development mode.

`npm start` runs Electron directly, so it appears in the task manager as **Electron**. To make it appear with the Garlic name and icon, use the compiled executable.

From PowerShell (development mode):

```powershell
npm install
npm start
```

Quick classification check:

```powershell
npm test
```

Checks that will open Electron for a few seconds:

```powershell
node node_modules\electron\cli.js test\nav-check.js
node node_modules\electron\cli.js test\startup-check.js
node node_modules\electron\cli.js test\capsule-check.js
node node_modules\electron\cli.js test\overlay-check.js
node node_modules\electron\cli.js test\rules-check.js
node node_modules\electron\cli.js test\download-check.js
node node_modules\electron\cli.js test\radioyt-check.js
node node_modules\electron\cli.js test\doom-check.js
```

Pinned version: Electron 45.5.0.

## Top menu

Actions that are not basic navigation are grouped in the **Menu** button in the top bar: install `.clove` packages, add keys, classification rules, **add the current page to a clove**, the file browser, downloads, RadioYT, and export/import Braids. The menu opens over the page and keeps the bar uncluttered; `Ctrl+J` still opens the downloads panel directly.

The address bar follows the active tab's URL and updates on navigation, back, forward, or tab switches. While you type, the address bar respects what is in the field; `Esc` restores the real URL and `Enter` navigates and returns focus to the page.

## Themes

The **Theme** submenu in the **Menu** menu lets you choose between **Light**, **Dark**, **Sepia**, and **System**:

- **Light** is the original palette, with a paper background and green accent.
- **Dark** inverts the interface for low-light environments.
- **Sepia** uses warm tones for extended reading.
- **System** follows the Windows or Linux preference and changes live when the system switches modes.

The choice is saved in `state.json` (`theme`) and applied to the bar, the rail, the panels, reviews, and the new tab page. Palettes live in `src/ui/theme.css` and the shared logic in `src/main/themes.js`. The interface applies the theme by resolving `system` to light or dark with `prefers-color-scheme`.

## Language

The **Language** submenu in the app menu lets you choose between **English** and **Español**. English is the default. The choice is saved in `state.json` (`language`) and applies to the whole interface: buttons, dialogs, status messages, and the app menu. Switching language takes effect immediately, without restarting.

## RadioYT

The **RadioYT…** entry in the **Menu** opens a side panel with the web version of the YouTube audio player: it searches for tracks, shows the results as a queue, and plays audio only. Click a result to select it and press **▶**, `Space`, or double-click to play it; the `⏮`/`⏭` buttons walk the queue. It also has pause, ±10 s seek, volume, repeat (off / one track / all), and keyboard shortcuts (`/` search, `Space` pause, `←`/`→` seek, `+`/`-` volume, `N`/`P` track, `R` repeat, `Esc` close). Volume, repeat mode, and the last search are saved in `localStorage`.

It adds no npm dependencies and needs neither Python, the `radioYT` project, nor its `.venv`: Garlic bundles the official `yt-dlp` executables for Windows and Linux in `vendor/yt-dlp/` and packages them outside `app.asar`. `src/main/radioyt.js` starts an HTTP server bound only to `127.0.0.1:8751` that proxies the audio stream —with `Range` support for seeking within a track— and the thumbnails; it shuts down when Garlic closes. The interface uses Garlic's theme variables and has no Node permissions: all communication goes through the `garlic.radioyt*` bridge. If `YTDLP_PATH` is set, that executable is used instead of the bundled one.

Note: Electron cannot play HLS with the `<audio>` element. The resolver tries several yt-dlp clients to obtain direct URLs; streams that only offer an HLS manifest (for example some live radio stations) show a warning and should be opened with an external HLS player such as VLC.

## DOOM, built into the browser

Typing or searching **`DOOM day`** (case-insensitive, exact phrase) in the address bar or the new-tab search opens DOOM directly in a Garlic tab at `clove://doom/doom.html`. Nothing is downloaded and no external page is involved: the engine, the game data, and the UI are part of Garlic itself.

- **Engine:** Linux DOOM 1.10 (id Software, 1997) compiled to WebAssembly with Emscripten, with custom shims for canvas rendering, Web Audio sound effects, and keyboard/pointer-lock input. Source, build script, and licenses live in `vendor/doom/`.
- **Game data:** bundled Freedoom Phase 1 v0.13.0 (`freedoom1.wad.gz`, BSD-3-Clause) decompressed in memory on load. You can also use **Load your WAD…** to play an `IWAD` of your own or add a `PWAD` on top of Freedoom, and **Use Freedoom** to go back. Files stay in memory and are never uploaded.
- **Controls:** `WASD`/arrows move, `Ctrl` or `Space` fire, `E` use, `Tab` automap, `Esc` menu and release the mouse. Click the canvas to capture the pointer.
- **Limitations:** single-player; no music (Linux DOOM 1.10 only had SFX support), and savegames last until the tab is closed.

The game page follows the **Language** setting (English/Spanish). To rebuild the WebAssembly engine after changing C sources, run `npm.cmd run build:doom` (requires Emscripten). Garlic itself remains MIT-licensed; the DOOM engine is distributed as a separate component under the DOOM Source Code License / GPL-2.0 (`vendor/doom/LICENSE.TXT`) and Freedoom under BSD-3-Clause (`vendor/doom/web/FREEDOOM-COPYING.txt`).

## Build (Windows and Linux)

Produces **standalone executables**, with no installer, using `@electron/packager`:

```powershell
npm install
npm run package            # Windows x64 and Linux x64
npm run package:win        # Windows x64 only
npm run package:linux      # Linux x64 only
node scripts\package.js linux arm64   # another architecture
```

Output:

- `dist/Garlic-win32-x64/Garlic.exe`
- `dist/Garlic-linux-x64/Garlic` (on Linux: `chmod +x Garlic`)

The `app.asar` includes only `src/`, `package.json`, `scripts/`, `LICENSE`, `vendor/yt-dlp/`, and `vendor/doom/` (the executables and the DOOM WebAssembly/WAD assets outside the asar, in `resources/app.asar.unpacked/`, along with their licenses). It does not include keys, `.clove` packages, Braids, tests, or the creator. The first build downloads the Electron binary for each platform (~100 MB). To distribute, simply compress the corresponding folder: RadioYT and DOOM work without installing Python, Emscripten, or the `radioYT` project. macOS is not configured yet.

## `.clove` packages

A package is a ZIP with `manifest.json`, `signature.sig`, and the package files. The manifest includes the SHA-256 hashes of every file and is signed with Ed25519.

```powershell
npm run keygen
npm run pack -- examples/manifiesto manifiesto.clove keys/dev-private.pem
npm run pack -- examples/lectura-limpia lectura-limpia.clove keys/dev-private.pem
```

In Garlic:

1. In **Menu**, choose **Add signing key** and select `keys/dev-public.pem`.
2. In **Menu**, choose **Install .clove package** and select `manifiesto.clove` or `lectura-limpia.clove`.
3. Review the permissions and confirm.
4. Open `clove://manifiesto/` in the address bar.

The review blocks installation if the signature is unrecognized or if any file does not match its hash. Capsules without the `network` permission cannot make external requests.

The known permissions are `network`, `peel:structure`, `read:dom`, and `classify`. An unknown permission blocks installation. `read:dom` only applies in the cloves declared by the manifest: a capsule without that permission opens with JavaScript disabled; with the permission, the `garlicCapsule` bridge is injected, which the main process re-authorizes on every DOM read.

## Braid

Braid exports a clove (tabs, policy, rules, and overrides) to an encrypted `.trenza` file using scrypt + AES-256-GCM. It uses no network and never saves the password.

1. Select the active clove.
2. In **Menu**, choose **Export clove** and enter a password of at least 8 characters.
3. Save the `.trenza` file.
4. On another machine, choose **Import Braid** in **Menu**, select the file, and enter the password.

Import merges the data with the current state: it does not duplicate tabs by URL or rules by domain. An incorrect password or a modified file is rejected by GCM authentication.

## Layered peeling

The **0–3** button in the top bar applies a peel level to the active tab. Each level inherits the restrictions of the previous one and can be removed without reloading: the main process removes only the stylesheets it injected with its own key, and a script inserted before the page restores timers and media when peeling back down.

| Level | What it limits |
|---|---|
| 0 | Nothing: the original page. |
| 1 | **Complex CSS:** animations, transitions, filters, shadows, gradients, transforms, downloaded fonts, and ad banners. |
| 2 | **JS animation:** pauses video and audio, hides carousels and canvas, and blocks timers, `requestAnimationFrame`, and motion events. |
| 3 | **Essential HTML + JS only:** all author CSS is neutralized (`all: revert`), leaving semantic content and controls with their default appearance. |

The level is saved per tab and restored on restart. The status bar always shows the active level. A capsule's `peel:structure` hook CSS is applied as an extra layer from level 2 onward and is also removed when returning to 0.

## Rules and restoration

The **Classification rules** option in the **Menu** menu opens the editor for rules and per-domain overrides. Rules created there are saved as user rules and take priority over the default rules. Every rule, default or custom, can be edited with `✎` or deleted with `×`; **Reset** restores the default rules and clears user rules and overrides.

**Custom cloves** lists cloves created from this panel. The `×` button deletes one: it closes its tabs and removes the rules and overrides pointing to that clove. System cloves cannot be deleted.

On startup, saved tabs in each clove are restored along with the active tab. Only the visible tab keeps a page process: the rest are hibernated and reload when activated, preserving their address, title, and peel level. Identifiers are regenerated so they do not collide with the previous session.

## Tab panel

The left rail with cloves and tabs can be collapsed with the `⟨` button in the top bar, the `⟩` arrow at the edge, or `Ctrl+B`. When collapsed, a narrow strip remains, page views take the freed space, and the state is preserved on restart.

## File browser

The **File browser** option in the **Menu** menu opens a side panel for browsing the computer and opening files in tabs:

- **Roots:** Windows drives (`C:\`, `D:\`…) or `/` on Linux, plus a shortcut to the home folder. The bar selector jumps between roots.
- **Navigation:** click a folder to enter it, the `↑` button to go up, `←`/`→` to walk the panel history, and `Esc` to close it.
- **Opening:** select a file and press **Open** (or double-click / `Enter`). It opens as `file://` in a tab in the **Unclassified** clove, because a local file has no domain.
- **Formats:** HTML, images, PDF, video, SVG, and plain text. Executables and scripts are rejected with a visible message; the panel never executes a file.
- **Limits:** the listing is sorted with folders first and capped at 2000 entries so the interface does not freeze. Paths are resolved in the main process (`realpath`), so the interface only sees real absolute paths and never gets direct `fs` access.

Opening the panel reduces the width of tab views, because Electron draws them over the DOM; closing it restores the full area.

All the logic lives in `src/main/files.js`; the interface uses the bridge methods `garlic.fsPanel()`, `garlic.fsRoots()`, `garlic.fsList()`, and `garlic.fsOpen()`.

## Downloads

The **Downloads** option in the **Menu** menu opens a side panel with the history of downloaded files. `Ctrl+J` opens and closes the same panel. Downloads are saved to the system downloads folder or to the folder chosen with **Folder**; if a file with the same name already exists, Garlic adds `(1)`, `(2)`, etc., without overwriting it.

Each entry shows name, status, bytes received, and a progress bar. Depending on the status, entries allow **Pause/Resume**, **Cancel**, **Retry**, **Open**, **View** in its folder, or **Remove from history**. **Clear** only removes finished downloads; it never deletes files from disk.

The history is saved in `state.json` (up to 100 entries) and is captured in all browser sessions, including capsules and custom cloves. The logic lives in `src/main/downloads.js`; the interface uses the bridge methods `garlic.downloadsPanel()`, `garlic.downloadsChooseDir()`, `garlic.downloadsOpen()` and their companions.

## Structure

```
src/main/      state, classification, blocking, tabs, packages, permissions, Braid, files, downloads, themes, i18n
src/shared/    dependency-free ZIP reader and writer
src/preload/   secure bridges for the interface and capsules
src/ui/        minimal interface (bar, rail, review, rules, browser, downloads, theme palettes)
scripts/       key generation and signed packaging
tools/creador/ visual editor for .clove pages and signer (standalone)
vendor/doom/   Linux DOOM 1.10 WebAssembly engine, Freedoom WAD, shims and licenses
vendor/yt-dlp/ bundled yt-dlp executables for RadioYT
examples/      example packages
test/          automated checks and startup check
```

## Decisions

- **Cloves:** Social, Reading, Work, and Unclassified. Each with its own session and policy.
- **Classification:** local domain rules with a visible reason and a per-domain override.
- **Transfer:** moving a tab carries the URL; the session stays in its clove.
- **Peeling:** three cumulative, reversible layers. `Ctrl+Shift+P` advances and
  `Ctrl+Shift+O` goes back; the `0`–`3` buttons jump to a specific level.
  Level 1 removes complex CSS, level 2 stops JS animations and timers,
  level 3 leaves only HTML with default styles and essential JS.
- **Blocking:** local lists per clove; no browser network requests.
- **`clove://`:** self-contained local pages; no DNS. The protocol is
  registered in every isolated capsule session as well, not just the default
  session.
- **New tab:** start page with DuckDuckGo search; the address bar also searches when the text is not a URL.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+1..4` | Switch clove |
| `Ctrl+Shift+1..4` | Move the active tab to the clove |
| `Ctrl+Shift+P` | Advance one peel layer |
| `Ctrl+Shift+O` | Go back one peel layer |
| `Ctrl+T` | New tab |
| `Ctrl+L` | Focus the address bar |
| `Ctrl+J` | Open/close the downloads panel |
| `Ctrl+B` | Collapse/show the tab panel |

## Out of scope

Cloud sync, a package store, automatic updates, network anonymity, a peer-to-peer network, identity profiles, machine learning, and theme learning. Braid replaces sync with an encrypted file that the user transports manually.

MIT — Copyright (c) 2026 Garlic contributors.
