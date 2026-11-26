'use strict';

// Comprobación manual de arranque real y restauración de pestañas.
// node node_modules\electron\cli.js test\startup-check.js

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');
const { CLOVES, DEFAULT_RULES } = require('../src/main/config');

const userData = path.join(os.tmpdir(), `garlic-start-${Date.now()}`);
electron.app.setPath('userData', userData);

const tabs = {};
const activeTab = {};
const blocked = {};
for (const clove of CLOVES) {
  tabs[clove.id] = [];
  activeTab[clove.id] = null;
  blocked[clove.id] = 0;
}
tabs.lectura = [
  { id: 'old1', cloveId: 'lectura', url: 'https://example.com/uno', title: 'Uno', peelLevel: 0 },
  { id: 'old2', cloveId: 'lectura', url: 'https://example.com/dos', title: 'Dos', peelLevel: 1 }
];
activeTab.lectura = 'old2';

fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(path.join(userData, 'state.json'), JSON.stringify({
  version: 1,
  activeClove: 'lectura',
  cloves: CLOVES,
  rules: DEFAULT_RULES,
  userRules: [],
  overrides: {},
  tabs,
  activeTab,
  blocked,
  status: ''
}));

const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));

require('../src/main/index');

electron.app.whenReady()
  .then(() => new Promise((resolve) => setTimeout(resolve, 3000)))
  .then(() => {
    let restored = null;
    try {
      restored = JSON.parse(fs.readFileSync(path.join(userData, 'state.json'), 'utf8'));
    } catch {}

    const okTabs = restored && restored.tabs.lectura.length === 2;
    const okActive = restored && Boolean(restored.activeTab.lectura);
    const okIds = restored && !restored.tabs.lectura.some((tab) => tab.id === 'old1' || tab.id === 'old2');

    if (errors.length) console.log(`STARTUP FAIL: ${errors.join('; ')}`);
    else if (!okTabs || !okActive) console.log('STARTUP FAIL: no se restauraron las pestañas');
    else if (!okIds) console.log('STARTUP FAIL: los ids no se regeneraron');
    else console.log('STARTUP + RESTORE OK');
    electron.app.quit();
  });
