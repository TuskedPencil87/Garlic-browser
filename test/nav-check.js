'use strict';

const path = require('node:path');
const os = require('node:os');
const { app, BrowserWindow } = require('electron');
const BrowserManager = require('../src/main/browser');
const { searchUrl } = require('../src/main/config');

app.setPath('userData', path.join(os.tmpdir(), `garlic-nav-${Date.now()}`));

const state = {
  cloves: [{ id: 'sin-clasificar', name: 'Sin clasificar', order: 4, policy: { peelOnLoad: 0 } }],
  tabs: { 'sin-clasificar': [] },
  activeTab: { 'sin-clasificar': null },
  activeClove: 'sin-clasificar'
};

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 800, height: 600, show: false });
  win.loadFile(path.join(__dirname, '..', 'src', 'ui', 'newtab.html'));

  const manager = new BrowserManager(win, state, () => {});
  manager.setGeometry({ x: 0, y: 0, width: 800, height: 600 });

  function check(url, label, done) {
    const tab = manager.createTab('sin-clasificar', url);
    const webContents = manager.views.get(tab.id).view.webContents;
    let finished = false;

    webContents.on('did-finish-load', () => {
      if (finished) return;
      finished = true;
      console.log(`${label} OK ${webContents.getURL()} :: ${webContents.getTitle()}`);
      done();
    });

    setTimeout(() => {
      if (finished) return;
      finished = true;
      console.log(`${label} SIN RESPUESTA ${webContents.getURL()}`);
      done();
    }, 15000);
  }

  check('https://example.com', 'NAV', () => {
    check(searchUrl('ajo'), 'SEARCH', () => app.quit());
  });
});
