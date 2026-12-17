# `.clove` page creator

A dependency-free visual tool for creating web pages and turning them into signed Garlic capsules.

## Open

Double-click `index.html` (or open it in your browser). It needs no server and no `npm install`.

On startup, **two modes** are offered:

| Mode | What it is for |
| --- | --- |
| **Pure code** | HTML editor for the body, CSS, and JS with line numbers, autocomplete, and live preview. |
| **Drag and drop** | Canvas of pieces with a **+ Add piece** menu, properties, reordering, and direct text editing. |

You can switch modes at any time with the selector in the top bar:
HTML is converted into blocks and the canvas into HTML. The choice
can be remembered for the next session.

## Drag-and-drop mode

1. Press **+ Add piece** and choose a piece from the menu. It is added to the end of
   the canvas; you can then drag it to place it exactly where you want.
2. Click a piece to select it. Its `⚙` button (or a double-click) opens its
   **Properties**. Titles, paragraphs, lists, quotes, and buttons can also be
   edited by typing directly on the canvas.
3. Reorder with the `⠿` handle or the arrow buttons. You can duplicate (`⧉`) and
   delete (`×`). Containers (section, card, columns, form) accept nested pieces.
4. You can also drop images or videos from your system: they are embedded as data.
5. To write **CSS** and **JS**, switch to **Code** mode: the HTML, CSS, and JS tabs
   are there. The right sidebar now contains only the package settings.
6. **.clove settings** is a collapsible panel with id, version, type, permissions,
   and the `peel:structure` hook CSS. You can collapse it from its header or with
   the **⚙ Settings** button in the top bar.
7. **Preview** shows the result; you can toggle mobile width and open it in
   another tab.

Available pieces: H1–H3, intro, paragraph, quote, list, numbered list,
code block, callout, table, button, link, image, video, form, fields,
select, checkbox, section, columns (2 and 3), card, divider, spacer, and
free HTML.

Each piece has advanced settings: CSS class, HTML id, inline style,
alignment, and colors.

## Pure-code mode

- **HTML**, **CSS**, and **JS** tabs with line numbers and `Tab` indentation.
- The HTML editor contains the page body. The preview shows only
  your HTML, CSS, and JS: it does not apply the creator's base CSS, so an `<h1>` or
  any other element looks as it would in a browser with no added styles. The final
  exported document does include the base CSS to preserve the look of the pieces.
- **VS Code-style autocomplete** in HTML, CSS, and JS:
  - **HTML**: tags, attributes, classes, and ids from the document.
  - **CSS**: properties, values, `--…` variables, functions (`calc`, `var`,
    `rgb`…), pseudo-classes (`:hover`, `:focus`…), and `@media`, `@supports` rules…
  - **JS**: keywords, global objects, and methods based on the object:
    `console.` suggests `log`, `warn`…; `document.` suggests `querySelector`…;
    also `Math.`, `JSON.`, `localStorage.`, and the DOM API.
  - It also suggests words from the document itself and is navigated with `↑`/`↓`.
    Accept with `Tab` or `Enter`; `Ctrl`+`Space` opens it manually and `Esc`
    closes it.
- **Format** cleans up HTML indentation; **Download HTML** saves only the
  body.
- If you paste a complete document (`<!doctype html>`), its `<style>` and
  `<script>` are imported into the CSS and JS tabs when switching back to blocks.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl`+`Z` / `Ctrl`+`Y` | Undo / redo |
| `Ctrl`+`D` | Duplicate piece |
| `Delete` | Delete piece |
| `Alt`+`↑` / `Alt`+`↓` | Reorder piece |
| `Esc` | Deselect or close dialog/autocomplete |
| `Ctrl`+`Space` | Open editor autocomplete |
| `Ctrl`+`S` | Download project |
| `Ctrl`+`Enter` | Refresh preview |

There is undo/redo, an automatic draft in `localStorage`, and a **New** button
to start from scratch.

### JavaScript inside Garlic

A capsule opens with JavaScript disabled *unless* its manifest
declares `read:dom` in the clove where it opens. Check **Enable JavaScript in
Garlic** in the settings to add that permission (and declare at least one clove).

Uploaded images and videos are embedded as data, so they do not need
`network`. If you use external URLs, add the `network` permission (the editor warns you).

### Package cloves

The creator always declares the `sin-clasificar` clove, which is enough to test the
capsule. Older projects that already include other cloves keep them when
opened and exported, but that list is no longer edited from the interface.

## Generate the `.clove`

### From the browser (recommended)

Press **Generate .clove**, choose your Ed25519 private key in PEM format
(`keys/dev-private.pem`), and confirm. The tool computes the hashes, signs the
manifest with WebCrypto, creates the ZIP with `zip.js`, and downloads
`<id>.clove`. The key can optionally be saved in this browser.

If the browser does not support Ed25519, an error appears and you can use Node.

### From Node

```powershell
npm run creador -- "C:\Users\PC-2\Downloads\mi-capsula.proyecto.json"
```

Or directly:

```powershell
node tools\creador\build-clove.js "<proyecto.json>" "<salida.clove>" "<clave-privada.pem>"
node tools\creador\build-clove.js --help
```

- Default output: `<id>.clove` next to the project.
- Default key: `keys/dev-private.pem` (generated with `npm run keygen`).
- The result is a ZIP with `manifest.json`, `signature.sig` (Ed25519), and the
  files with their SHA-256 hashes, just like `npm run pack`.

To use it in Garlic:

1. Button **Key** → select `keys/dev-public.pem`.
2. Button **Install** → select the generated `.clove`.
3. Type `clove://<id>/` in the address bar.

If the public key is already added, there is no need to repeat step 1. A
package installed with the same id is replaced when reinstalled.

## Files

- `index.html` — interface, mode selector, and dialogs.
- `styles.css` — editor interface.
- `app.js` — models, HTML ↔ blocks conversion, preview, and history.
- `zip.js` — dependency-free ZIP writer for browser signing.
- `build-clove.js` — alternative Node packager and signer.
- `README.md` — this guide.

## Exported project format

```json
{
  "format": "garlic-creador",
  "version": 1,
  "config": {
    "id": "mi-capsula", "type": "capsule", "version": "1.0.0",
    "name": "Mi cápsula", "cloves": ["sin-clasificar"],
    "permissions": [], "entry": "index.html", "hooks": {}
  },
  "files": { "index.html": "<!doctype html>…" },
  "css": "", "js": "", "peelCss": "", "elements": [],
  "code": { "html": "", "css": "", "js": "" }, "mode": "visual"
}
```

`build-clove.js` only reads `config` and `files`; the rest is for reopening and
continuing to edit the project (and for converting between the two modes).
