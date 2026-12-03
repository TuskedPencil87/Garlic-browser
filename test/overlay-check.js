'use strict';
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');

electron.app.setPath('userData', path.join(os.tmpdir(), `garlic-overlay-${Date.now()}`));
const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));
require('../src/main/index');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

electron.app.whenReady().then(async () => {
  await wait(1500);
  const win = electron.BrowserWindow.getAllWindows()[0];
  const run = (expression) => win.webContents.executeJavaScript(expression);

  const menuButton = await run("Boolean(document.getElementById('menu'))");
  const legacyButtonsGone = await run("['install','addkey','rules','files','downloads','export','import'].every((id) => !document.getElementById(id))");

  await run("(() => { const address = document.getElementById('address'); address.focus(); address.value = 'about:blank'; address.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()");
  await wait(600);
  const addressFollows = await run("document.getElementById('address').value === 'about:blank'");
  const addressBlurRestores = await run("(() => { const address = document.getElementById('address'); address.value = 'sin guardar'; address.dispatchEvent(new FocusEvent('blur')); return address.value === 'about:blank'; })()");
  const targetClove = await run("(async () => { const state = await garlic.getState(); return state.activeClove === 'social' ? 'trabajo' : 'social'; })()");
  const pageAdded = await run(`(async () => {
    const ok = await garlic.addPageToClove('${targetClove}');
    const state = await garlic.getState();
    return Boolean(ok && state.activeClove === '${targetClove}' && /añadida/.test(state.status));
  })()`);

  const rulesBefore = await run("document.getElementById('panel').classList.contains('hidden')");
  win.webContents.send('menu:action', 'rules');
  await wait(400);
  const rulesOpen = await run("!document.getElementById('panel').classList.contains('hidden')");
  const ruleActions = await run("Boolean(document.querySelector('#rules-list [title=\"Editar regla\"]') && document.querySelector('#rules-list [title=\"Eliminar regla\"]'))");
  const ruleEditStarts = await run("(() => { const button = document.querySelector('#rules-list [title=\"Editar regla\"]'); if (!button) return false; button.click(); return document.querySelector('#rule-form button[type=\"submit\"]').textContent === 'Guardar'; })()");
  const clovesManager = await run("Boolean(document.getElementById('cloves-list'))");
  const createdClove = await run("(async () => { const result = await garlic.createClove('Borrar desde UI'); return result && result.ok ? result.id : null; })()");
  await wait(400);
  const cloveDeleteButton = await run(`Boolean(document.querySelector('[data-clove-id="${createdClove}"] [title="Eliminar diente"]'))`);
  const cloveDeleted = await run(`(async () => {
    window.confirm = () => true;
    const button = document.querySelector('[data-clove-id="${createdClove}"] [title="Eliminar diente"]');
    if (!button) return false;
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return (await garlic.getState()).cloves.every((clove) => clove.id !== '${createdClove}');
  })()`);
  await run("document.getElementById('panel-close').click()");
  await wait(400);
  const rulesClosed = await run("document.getElementById('panel').classList.contains('hidden')");

  await run("runMenuAction('export')");
  await wait(400);
  const exportOpen = await run("!document.getElementById('modal').classList.contains('hidden')");
  await run("document.getElementById('modal-cancel').click()");
  await wait(400);
  const exportClosed = await run("document.getElementById('modal').classList.contains('hidden')");

  await run("runMenuAction('files')");
  await wait(1500);
  const filesOpen = await run("!document.getElementById('files-panel').classList.contains('hidden')");
  await run("document.getElementById('files-close').click()");
  await wait(400);
  const filesClosed = await run("document.getElementById('files-panel').classList.contains('hidden')");

  await run("runMenuAction('downloads')");
  await wait(400);
  const downloadsOpen = await run("!document.getElementById('downloads-panel').classList.contains('hidden')");
  await run("document.getElementById('downloads-close').click()");
  await wait(400);
  const downloadsClosed = await run("document.getElementById('downloads-panel').classList.contains('hidden')");

  await run("document.getElementById('rail-toggle').click()");
  await wait(400);
  const railCollapsed = await run("document.body.classList.contains('rail-collapsed') && !document.getElementById('rail-expand').classList.contains('hidden')");
  const railCollapsedWidth = await run("Math.round(document.getElementById('rail').getBoundingClientRect().width)");
  await run("document.getElementById('rail-expand').click()");
  await wait(400);
  const railExpanded = await run("!document.body.classList.contains('rail-collapsed') && document.getElementById('rail-expand').classList.contains('hidden')");
  const railExpandedWidth = await run("Math.round(document.getElementById('rail').getBoundingClientRect().width)");

  console.log({ menuButton, legacyButtonsGone, addressFollows, addressBlurRestores, pageAdded, rulesBefore, rulesOpen, ruleActions, ruleEditStarts, clovesManager, cloveDeleteButton, cloveDeleted, rulesClosed, exportOpen, exportClosed, filesOpen, filesClosed, downloadsOpen, downloadsClosed, railCollapsed, railCollapsedWidth, railExpanded, railExpandedWidth, errors });
  const ok = menuButton && legacyButtonsGone && addressFollows && addressBlurRestores && pageAdded && rulesBefore && rulesOpen && ruleActions && ruleEditStarts && clovesManager && cloveDeleteButton && cloveDeleted && rulesClosed && exportOpen && exportClosed && filesOpen && filesClosed && downloadsOpen && downloadsClosed && railCollapsed && railCollapsedWidth === 30 && railExpanded && railExpandedWidth === 176 && !errors.length;
  console.log(ok ? 'OVERLAY CHECK OK' : 'OVERLAY CHECK FAIL');
  electron.app.quit();
  if (!ok) process.exit(1);
});
