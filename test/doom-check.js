'use strict';

// Comprobación con Electron real (no entra en npm test), como theme-check.js.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-doom-check-'));
electron.app.setPath('userData', path.join(root, 'userData'));

const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));
process.on('unhandledRejection', (error) => errors.push(String(error && error.message || error)));

require('../src/main/index');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const inspect = (wc) => wc.executeJavaScript(`(() => {
  const c = document.getElementById('screen');
  const data = c.getContext('2d').getImageData(0, 0, 320, 200).data;
  let nonBlack = 0;
  let hash = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] || data[i + 1] || data[i + 2]) nonBlack++;
    hash = (hash * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7) | 0;
  }
  return {
    ready: Boolean(window.garlicDoomAudio && window.garlicDoomUI),
    overlayHidden: document.getElementById('overlay').hidden,
    status: document.getElementById('status').textContent,
    error: document.getElementById('error').textContent,
    nonBlack,
    hash,
    title: document.title
  };
})()`);

electron.app.whenReady().then(async () => {
  try {
    await wait(1500);
    const win = electron.BrowserWindow.getAllWindows()[0];
    assert.ok(win, 'sin ventana principal');

    await win.webContents.executeJavaScript('garlic.navigate("DOOM day")');

    let doomWC = null;
    for (let i = 0; i < 60; i += 1) {
      doomWC = electron.webContents.getAllWebContents().find((wc) => /^clove:\/\/doom\/doom\.html/.test(wc.getURL()));
      if (doomWC) break;
      await wait(250);
    }
    assert.ok(doomWC, 'no se abrió clove://doom/doom.html al buscar "DOOM day"');
    assert.match(doomWC.getURL(), /lang=en/);

    let info = null;
    for (let i = 0; i < 60; i += 1) {
      info = await inspect(doomWC);
      if (info.ready && info.nonBlack > 1000) break;
      await wait(250);
    }
    assert.ok(info && info.ready, 'el cargador de DOOM no se inicializó');
    assert.equal(info.error, '', info.error);
    assert.ok(info.nonBlack > 1000, 'la pantalla de DOOM quedó en negro');

    // El bucle de 35 Hz sigue vivo mientras la vista esté visible.
    const advancing = await doomWC.executeJavaScript('window.garlicDoomModule._garlic_doom_frame()');
    assert.equal(advancing, 1, 'el motor dejó de avanzar');

    // Cambiar el idioma debe actualizar también la URL de la cápsula integrada.
    await win.webContents.executeJavaScript('garlic.setLanguage("es")');
    let spanish = null;
    for (let i = 0; i < 40; i += 1) {
      spanish = electron.webContents.getAllWebContents().find((wc) => /^clove:\/\/doom\/doom\.html\?lang=es/.test(wc.getURL()));
      if (spanish) break;
      await wait(250);
    }
    assert.ok(spanish, 'el cambio de idioma no actualizó la URL de DOOM');

    const ok = !errors.length;
    console.log({ ok, url: doomWC.getURL(), spanishUrl: spanish.getURL(), info, errors });
    if (!ok) process.exitCode = 1;
  } catch (error) {
    console.error('doom-check failed:', error, 'errors:', errors);
    process.exitCode = 1;
  } finally {
    for (const wc of electron.webContents.getAllWebContents()) {
      try { wc.close(); } catch (_) {}
    }
    electron.app.quit();
  }
});
