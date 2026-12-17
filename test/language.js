'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  LANGUAGES,
  LANGUAGE_IDS,
  isLanguage,
  getLanguage,
  setLanguage,
  t
} = require('../src/main/i18n');

assert.deepEqual(LANGUAGES.map((language) => language.id), ['en', 'es']);
assert.deepEqual(LANGUAGES.map((language) => language.label), ['English', 'Español']);
assert.equal(LANGUAGE_IDS.size, 2);
assert.equal(isLanguage('en'), true);
assert.equal(isLanguage('es'), true);
assert.equal(isLanguage('fr'), false);
assert.equal(isLanguage(null), false);

setLanguage('en');
assert.equal(getLanguage(), 'en');
assert.equal(t('Nueva pestaña'), 'New tab');
assert.equal(t('tema: {theme}', { theme: 'Claro' }), 'theme: Claro');
assert.equal(t('Sin traducir'), 'Sin traducir');

setLanguage('es');
assert.equal(getLanguage(), 'es');
assert.equal(t('Nueva pestaña'), 'Nueva pestaña');
assert.equal(t('tema: {theme}', { theme: 'Claro' }), 'tema: Claro');

setLanguage('fr');
assert.equal(getLanguage(), 'en', 'un idioma no soportado vuelve a inglés');

const root = path.join(__dirname, '..');
const stateSource = fs.readFileSync(path.join(root, 'src', 'main', 'state.js'), 'utf8');
assert.ok(stateSource.includes("language: 'en'"), 'el estado por defecto debe ser inglés');
assert.ok(stateSource.includes('isLanguage(raw.language)'), 'el idioma guardado debe validarse');

const mainSource = fs.readFileSync(path.join(root, 'src', 'main', 'index.js'), 'utf8');
assert.ok(mainSource.includes("ipcMain.handle('language:set'"), 'falta el handler de idioma');
assert.ok(mainSource.includes('Language'), 'falta el submenú de idioma');

const bridge = fs.readFileSync(path.join(root, 'src', 'preload', 'ui.js'), 'utf8');
assert.ok(bridge.includes('setLanguage:'), 'falta el puente de idioma');
assert.ok(bridge.includes('t: (text, vars)'), 'falta el traductor en el puente');

const ui = path.join(root, 'src', 'ui');
for (const page of ['index.html', 'newtab.html']) {
  const html = fs.readFileSync(path.join(ui, page), 'utf8');
  assert.ok(html.includes('<html lang="en">'), `${page} debe arrancar en inglés`);
}

const app = fs.readFileSync(path.join(ui, 'app.js'), 'utf8');
assert.ok(app.includes('garlic.t'), 'la UI debe traducir cadenas dinámicas');
assert.ok(app.includes('applyI18n()'), 'la UI debe aplicar etiquetas data-i18n');

console.log('language OK');
