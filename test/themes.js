'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { THEMES, THEME_IDS, isTheme, themeLabel } = require('../src/main/themes');

assert.deepEqual(THEMES.map((theme) => theme.id), ['light', 'dark', 'sepia', 'system']);
assert.equal(THEME_IDS.size, 4);
assert.equal(isTheme('dark'), true);
assert.equal(isTheme('sepia'), true);
assert.equal(isTheme('system'), true);
assert.equal(isTheme('neon'), false);
assert.equal(isTheme(null), false);
assert.equal(themeLabel('dark'), 'Oscuro');
assert.equal(themeLabel('desconocido'), 'Claro');

const ui = path.join(__dirname, '..', 'src', 'ui');
const palette = fs.readFileSync(path.join(ui, 'theme.css'), 'utf8');
for (const id of ['light', 'dark', 'sepia']) {
  assert.ok(palette.includes(`[data-theme="${id}"]`), `falta la paleta ${id}`);
}
for (const variable of ['--bg', '--panel', '--ink', '--muted', '--line', '--accent', '--field', '--danger']) {
  assert.ok(palette.includes(`${variable}:`), `falta la variable ${variable}`);
}

for (const page of ['index.html', 'newtab.html']) {
  const html = fs.readFileSync(path.join(ui, page), 'utf8');
  const themeAt = html.indexOf('href="theme.css"');
  const localAt = html.indexOf(page === 'index.html' ? 'href="styles.css"' : 'href="newtab.css"');
  assert.ok(themeAt !== -1, `${page} no carga theme.css`);
  assert.ok(themeAt < localAt, `${page} debe cargar theme.css antes que sus estilos`);
}

const uiScript = fs.readFileSync(path.join(ui, 'app.js'), 'utf8');
assert.ok(uiScript.includes('document.documentElement.dataset.theme'));
assert.ok(uiScript.includes("theme === 'system'"));

console.log('themes OK');
