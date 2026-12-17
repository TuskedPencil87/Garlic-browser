'use strict';

// Comprobacion manual con Electron real (no entra en npm test), como
// theme-check.js o download-check.js.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-radioyt-check-'));
electron.app.setPath('userData', path.join(root, 'userData'));

const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));

require('../src/main/index');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

electron.app.whenReady().then(async () => {
  await wait(1500);
  const win = electron.BrowserWindow.getAllWindows()[0];
  assert.ok(win, 'sin ventana principal');

  const started = await win.webContents.executeJavaScript('garlic.radioytStart()');
  assert.equal(started.ok, true, started.error || ' servidor no iniciado');

  const engine = await win.webContents.executeJavaScript('garlic.radioytStatus()');
  assert.equal(engine.ok, true, engine.error || ' yt-dlp no detectado');

  win.webContents.send('menu:action', 'radioyt');
  await wait(500);
  const state = await win.webContents.executeJavaScript(`(() => ({
    open: !document.getElementById('radioyt-panel').classList.contains('hidden'),
    focus: document.activeElement && document.activeElement.id,
    csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,
    panelTitle: document.querySelector('#radioyt-panel strong').textContent
  }))()`);

  const ok = state.open && state.focus === 'radioyt-query' && state.panelTitle === 'RadioYT'
    && state.csp.includes('http://127.0.0.1:8751') && !errors.length;

  console.log({ ok, started, engine, state, errors });
  win.close();
  electron.app.quit();
  if (!ok) process.exit(1);
});
