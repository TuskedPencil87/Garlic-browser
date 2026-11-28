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

  const rulesBefore = await run("document.getElementById('panel').classList.contains('hidden')");
  await run("document.getElementById('rules').click()");
  await wait(400);
  const rulesOpen = await run("!document.getElementById('panel').classList.contains('hidden')");
  await run("document.getElementById('panel-close').click()");
  await wait(400);
  const rulesClosed = await run("document.getElementById('panel').classList.contains('hidden')");

  await run("document.getElementById('export').click()");
  await wait(400);
  const exportOpen = await run("!document.getElementById('modal').classList.contains('hidden')");
  await run("document.getElementById('modal-cancel').click()");
  await wait(400);
  const exportClosed = await run("document.getElementById('modal').classList.contains('hidden')");

  await run("document.getElementById('files').click()");
  await wait(1500);
  const filesOpen = await run("!document.getElementById('files-panel').classList.contains('hidden')");
  await run("document.getElementById('files-close').click()");
  await wait(400);
  const filesClosed = await run("document.getElementById('files-panel').classList.contains('hidden')");

  console.log({ rulesBefore, rulesOpen, rulesClosed, exportOpen, exportClosed, filesOpen, filesClosed, errors });
  const ok = rulesBefore && rulesOpen && rulesClosed && exportOpen && exportClosed && filesOpen && filesClosed && !errors.length;
  console.log(ok ? 'OVERLAY CHECK OK' : 'OVERLAY CHECK FAIL');
  electron.app.quit();
  if (!ok) process.exit(1);
});
