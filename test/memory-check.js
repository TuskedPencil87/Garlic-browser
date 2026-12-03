'use strict';

// Comprobación de pestañas dormidas: al restaurar solo debe existir un
// renderizador de pestaña (la activa), y la navegación debe mantener como
// máximo dos vistas vivas sin perder título, dirección, pelado ni historial.
// node node_modules\electron\cli.js test\memory-check.js

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');
const { CLOVES, DEFAULT_RULES } = require('../src/main/config');

const userData = path.join(os.tmpdir(), `garlic-memory-${Date.now()}`);
electron.app.setPath('userData', userData);

const CLOVE_ID = 'sin-clasificar';
const tabs = {};
const activeTab = {};
const blocked = {};
for (const clove of CLOVES) {
  tabs[clove.id] = [];
  activeTab[clove.id] = null;
  blocked[clove.id] = 0;
}
tabs[CLOVE_ID] = [
  { id: 'sleep1', cloveId: CLOVE_ID, url: 'about:blank#uno', title: 'Uno', peelLevel: 0 },
  { id: 'sleep2', cloveId: CLOVE_ID, url: 'about:blank#dos', title: 'Dos', peelLevel: 1 },
  { id: 'sleep3', cloveId: CLOVE_ID, url: 'about:blank#tres', title: 'Tres', peelLevel: 2 }
];
activeTab[CLOVE_ID] = 'sleep2';

fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(path.join(userData, 'state.json'), JSON.stringify({
  version: 2,
  activeClove: CLOVE_ID,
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const liveContents = () => electron.webContents.getAllWebContents().filter((contents) => !contents.isDestroyed());

function memoryReport() {
  return electron.app.getAppMetrics().map((item) => ({
    type: item.type,
    workingSet: item.memory ? item.memory.workingSetSize : 0
  }));
}

electron.app.whenReady()
  .then(() => wait(2500))
  .then(async () => {
    const win = electron.BrowserWindow.getAllWindows()[0];
    const run = (expression) => win.webContents.executeJavaScript(expression);

    const initial = await run('garlic.getState()');
    const initialContents = liveContents().length;

    // Crea una entrada más en el historial antes de dormir la pestaña.
    await run("garlic.navigate('about:blank#dos-extra')");
    await wait(700);
    const prepared = await run('garlic.getState()');
    const activeBefore = prepared.tabs[CLOVE_ID].find((tab) => tab.active);
    const first = prepared.tabs[CLOVE_ID].find((tab) => !tab.active);

    await run(`garlic.activateTab(${JSON.stringify(first.id)})`);
    await wait(900);
    const afterSwitch = await run('garlic.getState()');
    const afterContents = liveContents().length;
    const activeAfter = afterSwitch.tabs[CLOVE_ID].find((tab) => tab.active);

    await run(`garlic.activateTab(${JSON.stringify(activeBefore.id)})`);
    await wait(900);
    const afterReturn = await run('garlic.getState()');
    const returnContents = liveContents().length;
    const returned = afterReturn.tabs[CLOVE_ID].find((tab) => tab.active);

    // El historial debe sobrevivir al ciclo de dormir/despertar.
    await run('garlic.back()');
    await wait(700);
    const afterBack = await run('garlic.getState()');
    const backed = afterBack.tabs[CLOVE_ID].find((tab) => tab.active);

    // Una tercera pestaña debe dormir la más antigua y mantener el límite.
    const third = afterBack.tabs[CLOVE_ID].find((tab) => !tab.active && tab.id !== returned.id);
    await run(`garlic.activateTab(${JSON.stringify(third.id)})`);
    await wait(900);
    const afterThird = await run('garlic.getState()');
    const thirdContents = liveContents().length;
    const activeThird = afterThird.tabs[CLOVE_ID].find((tab) => tab.active);

    const ok = Boolean(
      initialContents === 2
      && activeBefore
      && first
      && activeAfter
      && activeAfter.id === first.id
      && activeAfter.url === first.url
      && activeAfter.title === first.title
      && afterContents === 3
      && returned
      && returned.id === activeBefore.id
      && returned.url === activeBefore.url
      && returnContents === 3
      && backed
      && backed.id === returned.id
      && backed.url === 'about:blank#dos'
      && third
      && activeThird
      && activeThird.id === third.id
      && thirdContents === 3
      && !errors.length
    );

    console.log(JSON.stringify({
      initialContents,
      initialActive: initial.tabs[CLOVE_ID].find((tab) => tab.active),
      initialTabs: initial.tabs[CLOVE_ID],
      afterContents,
      returnContents,
      thirdContents,
      activeBefore: activeBefore && activeBefore.id,
      activeAfter: activeAfter && activeAfter.id,
      returned: returned && returned.id,
      third: activeThird && activeThird.id,
      preservedUrl: Boolean(activeAfter && activeAfter.url === first.url),
      preservedPeel: Boolean(returned && returned.peelLevel === activeBefore.peelLevel),
      historyBefore: activeBefore && activeBefore.url,
      historyAfterBack: backed && backed.url,
      memory: memoryReport(),
      errors
    }, null, 2));
    console.log(ok ? 'MEMORY CHECK OK' : 'MEMORY CHECK FAIL');
    if (!ok) process.exitCode = 1;
    electron.app.quit();
  })
  .catch((error) => {
    console.log(`MEMORY CHECK FAIL: ${error.message}`);
    process.exitCode = 1;
    electron.app.quit();
  });
