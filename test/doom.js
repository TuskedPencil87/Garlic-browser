'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {
  DOOM_URL, normalizeUrl, isDoomQuery, doomLanguageUrl, localizeDoomUrl, doomUrlFromSearchUrl
} = require('../src/main/config');

const doomRoot = path.join(__dirname, '..', 'vendor', 'doom');
const webRoot = path.join(doomRoot, 'web');

function main() {
  assert.equal(isDoomQuery('DOOM day'), true);
  assert.equal(isDoomQuery('  doom   DAY  '), true);
  assert.equal(isDoomQuery('DOOM day!'), false);
  assert.equal(isDoomQuery('doom'), false);
  assert.equal(isDoomQuery('jugar doom day'), false);
  assert.equal(isDoomQuery(''), false);

  assert.equal(normalizeUrl('DOOM day'), DOOM_URL);
  assert.equal(normalizeUrl('doom day'), DOOM_URL);
  assert.equal(normalizeUrl('DOOM'), 'https://duckduckgo.com/?q=DOOM');
  assert.equal(normalizeUrl('example.com'), 'https://example.com');

  assert.equal(doomLanguageUrl('es'), 'clove://doom/doom.html?lang=es');
  assert.equal(doomLanguageUrl('en'), 'clove://doom/doom.html?lang=en');
  assert.equal(localizeDoomUrl(DOOM_URL, 'es'), 'clove://doom/doom.html?lang=es');
  assert.equal(localizeDoomUrl('https://example.com', 'es'), 'https://example.com');

  assert.equal(doomUrlFromSearchUrl('https://duckduckgo.com/?q=DOOM+day', 'en'), 'clove://doom/doom.html?lang=en');
  assert.equal(doomUrlFromSearchUrl('https://duckduckgo.com/?q=doom+day', 'es'), 'clove://doom/doom.html?lang=es');
  assert.equal(doomUrlFromSearchUrl('https://duckduckgo.com/?q=doom', 'en'), null);
  assert.equal(doomUrlFromSearchUrl('https://example.com/?q=DOOM+day', 'en'), null);
  assert.equal(doomUrlFromSearchUrl('clove://doom/doom.html', 'en'), null);

  for (const asset of [
    'LICENSE.TXT', 'README.md', 'build.js',
    path.join('src', 'd_main.c'), path.join('src', 'w_wad.c'),
    path.join('shims', 'i_video.c'), path.join('shims', 'i_sound.c'), path.join('shims', 'i_system.c'),
    path.join('web', 'doom.html'), path.join('web', 'doom.js'), path.join('web', 'doom.wasm'),
    path.join('web', 'doom-loader.js'), path.join('web', 'freedoom1.wad.gz'),
    path.join('web', 'FREEDOOM-COPYING.txt')
  ]) {
    assert.ok(fs.existsSync(path.join(doomRoot, asset)), `falta ${asset}`);
  }

  const wasm = fs.readFileSync(path.join(webRoot, 'doom.wasm'));
  assert.equal(wasm.subarray(0, 4).toString('ascii'), '\0asm', 'doom.wasm no es WebAssembly');

  const wad = zlib.gunzipSync(fs.readFileSync(path.join(webRoot, 'freedoom1.wad.gz')));
  assert.equal(wad.subarray(0, 4).toString('ascii'), 'IWAD', 'el WAD incluido no es un IWAD');
  assert.ok(wad.length > 20 * 1024 * 1024, 'el WAD incluido está incompleto');

  const loader = fs.readFileSync(path.join(webRoot, 'doom-loader.js'), 'utf8');
  assert.match(loader, /_I_GetFramebuffer/);
  assert.match(loader, /_I_PostKey/);
  assert.match(loader, /DecompressionStream/);
  assert.match(loader, /createStereoPanner|AudioContext/);

  const html = fs.readFileSync(path.join(webRoot, 'doom.html'), 'utf8');
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /doom\.js/);
  assert.match(html, /doom-loader\.js/);

  const packager = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'package.js'), 'utf8');
  assert.match(packager, /vendor\/\{yt-dlp,doom\}\/\*\*/);
  assert.match(packager, /'freedoom1\.wad\.gz'/);

  console.log('doom OK');
}

main();
