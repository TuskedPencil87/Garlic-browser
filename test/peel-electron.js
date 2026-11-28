'use strict';

/* Comprobación real con Electron de que el pelado se aplica y se revierte. */

const path = require('node:path');
const os = require('node:os');
const { app, BrowserWindow } = require('electron');
const BrowserManager = require('../src/main/browser');

app.setPath('userData', path.join(os.tmpdir(), `garlic-peel-${Date.now()}`));

const state = {
  cloves: [{ id: 'sin-clasificar', name: 'Sin clasificar', order: 4, policy: { peelOnLoad: 0 } }],
  tabs: { 'sin-clasificar': [] },
  activeTab: { 'sin-clasificar': null },
  activeClove: 'sin-clasificar'
};

const html = `<!doctype html><html><head><style>
  @keyframes giro { to { transform: rotate(360deg); } }
  h1 { animation: giro 2s infinite; color: rgb(1, 2, 3); }
  .caja { box-shadow: 0 0 20px #000; }
</style></head><body><h1>Hola</h1><div class="caja">Caja</div></body></html>`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 800, height: 600, show: false });
  win.loadFile(path.join(__dirname, '..', 'src', 'ui', 'newtab.html'));

  const manager = new BrowserManager(win, state, () => {});
  manager.setGeometry({ x: 0, y: 0, width: 800, height: 600 });
  manager.pagePreload = path.join(__dirname, '..', 'src', 'preload', 'page.js');

  const tab = manager.createTab('sin-clasificar', `data:text/html,${encodeURIComponent(html)}`);
  const wc = manager.views.get(tab.id).view.webContents;
  await new Promise((resolve) => wc.once('did-finish-load', resolve));

  const evaluate = (expression) => wc.executeJavaScript(expression);
  const original = await evaluate(`getComputedStyle(document.querySelector('h1')).animationName`);
  const initialLevel = await evaluate('window.__garlicPeelLevel');

  manager.applyPeel(tab.id, 1, false);
  const level1 = await evaluate(`getComputedStyle(document.querySelector('h1')).animationName`);
  const shadow1 = await evaluate(`getComputedStyle(document.querySelector('.caja')).boxShadow`);

  manager.applyPeel(tab.id, 2, false);
  const timer = await evaluate(`typeof window.setTimeout(() => {}, 0)`);
  const level2 = await evaluate('window.__garlicPeelLevel');

  manager.applyPeel(tab.id, 3, false);
  const color3 = await evaluate(`getComputedStyle(document.querySelector('h1')).color`);
  const level3 = await evaluate('window.__garlicPeelLevel');

  manager.applyPeel(tab.id, 0, false);
  const restored = await evaluate(`(void document.body.offsetHeight, getComputedStyle(document.querySelector('h1')).animationName)`);
  const finalLevel = await evaluate('window.__garlicPeelLevel');

  if (initialLevel !== 0 || level1 !== 'none' || shadow1 !== 'none' || timer !== 'undefined' || level2 !== 2 ||
      level3 !== 3 || color3 !== 'rgb(0, 0, 0)' || restored !== original || finalLevel !== 0) {
    console.error('PEEL ELECTRON: falló');
    app.exit(1);
    return;
  }
  console.log('PEEL ELECTRON OK: capas aplicadas y revertidas.');
  app.quit();
});
