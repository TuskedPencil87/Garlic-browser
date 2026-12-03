'use strict';

// Comprobación de edición/borrado de reglas y borrado de dientes.
// node node_modules\electron\cli.js test\rules-check.js

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');

const userData = path.join(os.tmpdir(), `garlic-rules-${Date.now()}`);
electron.app.setPath('userData', userData);

const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));
require('../src/main/index');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

electron.app.whenReady().then(async () => {
  await wait(1500);
  const win = electron.BrowserWindow.getAllWindows()[0];
  const run = (expression) => win.webContents.executeJavaScript(expression);

  let result = null;
  try {
    result = await run(`(async () => {
      const before = await garlic.getState();
      const rule = before.rules.find((item) => item.source === 'default' && item.domain === 'instagram.com');
      if (!rule) return { error: 'no se encontró la regla predeterminada' };

      await garlic.updateRule(rule.id, 'instagram-custom.test', 'trabajo');
      const afterUpdate = await garlic.getState();
      const updated = afterUpdate.rules.find((item) => item.id === rule.id);
      const oldInstagram = await garlic.classify('https://instagram.com/x');
      const newDomain = await garlic.classify('https://instagram-custom.test/x');

      const facebook = afterUpdate.rules.find((item) => item.source === 'default' && item.domain === 'facebook.com');
      if (facebook) await garlic.removeRule(facebook.id);
      const afterRemove = await garlic.getState();
      const facebookClass = await garlic.classify('https://facebook.com/x');

      const created = await garlic.createClove('Temporal prueba');
      if (!created || !created.ok) return { error: 'no se pudo crear el diente', created };
      const cloveId = created.id;
      await garlic.addRule('temporal.test', cloveId);
      await garlic.activateClove(cloveId);
      const beforeDelete = await garlic.getState();
      const removed = await garlic.removeClove(cloveId);
      const afterDelete = await garlic.getState();

      const builtIn = afterDelete.cloves.find((item) => item.builtIn);
      const builtInRemove = await garlic.removeClove(builtIn.id);
      const final = await garlic.getState();

      return {
        cloveId,
        updated: Boolean(updated && updated.domain === 'instagram-custom.test' && updated.clove === 'trabajo'),
        oldInstagram: oldInstagram.clove,
        newDomain: newDomain.clove,
        facebookGone: !afterRemove.rules.some((item) => item.domain === 'facebook.com'),
        facebookClass: facebookClass.clove,
        beforeDeleteActive: beforeDelete.activeClove === cloveId,
        removed: Boolean(removed && removed.ok),
        cloveGone: !afterDelete.cloves.some((item) => item.id === cloveId),
        tabsGone: !Object.prototype.hasOwnProperty.call(afterDelete.tabs, cloveId),
        ruleGone: !afterDelete.rules.some((item) => item.clove === cloveId),
        activeFallback: afterDelete.cloves.some((item) => item.id === afterDelete.activeClove),
        builtInRejected: Boolean(builtInRemove && !builtInRemove.ok),
        builtInStillThere: final.cloves.some((item) => item.id === builtIn.id)
      };
    })()`);
  } catch (error) {
    errors.push(error.message);
  }

  let saved = null;
  try {
    saved = JSON.parse(fs.readFileSync(path.join(userData, 'state.json'), 'utf8'));
  } catch (error) {
    errors.push(error.message);
  }

  const persisted = Boolean(saved
    && saved.defaultRules
    && !saved.defaultRules.some((item) => item.domain === 'instagram.com')
    && saved.defaultRules.some((item) => item.domain === 'instagram-custom.test' && item.clove === 'trabajo')
    && !saved.defaultRules.some((item) => item.domain === 'facebook.com')
    && !saved.cloves.some((item) => result && item.id === result.cloveId));

  const ok = Boolean(result
    && !result.error
    && result.updated
    && result.oldInstagram === 'sin-clasificar'
    && result.newDomain === 'trabajo'
    && result.facebookGone
    && result.facebookClass === 'sin-clasificar'
    && result.beforeDeleteActive
    && result.removed
    && result.cloveGone
    && result.tabsGone
    && result.ruleGone
    && result.activeFallback
    && result.builtInRejected
    && result.builtInStillThere
    && persisted
    && !errors.length);

  console.log({ ...result, persisted, errors });
  console.log(ok ? 'RULES CHECK OK' : 'RULES CHECK FAIL');
  if (!ok) process.exitCode = 1;
  electron.app.quit();
});
