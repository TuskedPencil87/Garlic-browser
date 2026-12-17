'use strict';

// Comprobación manual de temas en Electron:
// node node_modules\electron\cli.js test\theme-check.js

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');

const userData = path.join(os.tmpdir(), `garlic-theme-${Date.now()}`);
electron.app.setPath('userData', userData);

const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));
process.on('unhandledRejection', (error) => errors.push(String(error && error.message ? error.message : error)));
require('../src/main/index');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const finish = () => {
  electron.app.quit();
  setTimeout(() => process.exit(0), 1000);
};
setTimeout(() => {
  console.log('THEMES ELECTRON FAIL (tiempo agotado)');
  finish();
}, 30000).unref();

electron.app.whenReady().then(async () => {
  try {
    await wait(1500);
    const win = electron.BrowserWindow.getAllWindows()[0];
    const run = (expression) => win.webContents.executeJavaScript(`(async () => (${expression}))()`);

    const initial = await run("document.documentElement.dataset.theme");
    const defaultTheme = await run("(await garlic.getState()).theme");

    await run("garlic.setTheme('dark')");
    await wait(400);
    const dark = await run("document.documentElement.dataset.theme === 'dark'");
    const darkState = await run("(await garlic.getState()).theme === 'dark'");

    await run("garlic.setTheme('sepia')");
    await wait(400);
    const sepia = await run("document.documentElement.dataset.theme === 'sepia'");

    await run("garlic.setTheme('system')");
    await wait(400);
    const expectedSystem = electron.nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    const system = await run(`document.documentElement.dataset.theme === '${expectedSystem}'`);

    await run("garlic.setTheme('dark')");
    await wait(300);
    await run("garlic.newTab()");
    await wait(1200);

    let newtabTheme = null;
    for (const child of win.contentView.children) {
      if (!child.webContents) continue;
      const url = child.webContents.getURL();
      if (!/newtab\.html$/i.test(url)) continue;
      newtabTheme = await child.webContents.executeJavaScript("document.documentElement.dataset.theme");
    }

    let persisted = null;
    try {
      persisted = JSON.parse(fs.readFileSync(path.join(userData, 'state.json'), 'utf8')).theme;
    } catch {}

    const checks = [
      ['tema inicial claro', initial === 'light'],
      ['estado inicial light', defaultTheme === 'light'],
      ['aplica oscuro', dark],
      ['persiste oscuro', darkState],
      ['aplica sepia', sepia],
      ['sistema resuelve', system],
      ['nueva pestaña hereda tema', newtabTheme === 'dark'],
      ['state.json guarda tema', persisted === 'dark'],
      ['sin errores', errors.length === 0]
    ];

    for (const [name, ok] of checks) console.log(`${ok ? 'ok' : 'FALLO'} — ${name}`);
    if (errors.length) console.log(`errores: ${errors.join('; ')}`);
    console.log(checks.every(([, ok]) => ok) ? 'THEMES ELECTRON OK' : 'THEMES ELECTRON FAIL');
  } catch (error) {
    console.log(`THEMES ELECTRON FAIL: ${error.message}`);
  } finally {
    finish();
  }
});
