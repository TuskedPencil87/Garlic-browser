'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-download-check-'));
const downloadDir = path.join(root, 'descargas');
fs.mkdirSync(downloadDir, { recursive: true });

electron.app.setPath('userData', path.join(root, 'userData'));
electron.app.setPath('downloads', downloadDir);

const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));

const server = http.createServer((request, response) => {
  if (request.url === '/archivo.txt') {
    response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('descarga de prueba');
    return;
  }
  response.writeHead(404);
  response.end();
});

require('../src/main/index');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

electron.app.whenReady().then(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await wait(1500);

  const win = electron.BrowserWindow.getAllWindows()[0];
  win.webContents.downloadURL(`http://127.0.0.1:${port}/archivo.txt`);

  let snapshot = null;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    snapshot = await win.webContents.executeJavaScript('garlic.getState()');
    if (snapshot.downloads.some((item) => item.status === 'completed')) break;
    await wait(250);
  }

  const record = snapshot && snapshot.downloads.find((item) => item.name === 'archivo.txt');
  const ok = Boolean(record && record.status === 'completed' && fs.existsSync(record.file));
  if (ok) assert.equal(fs.readFileSync(record.file, 'utf8'), 'descarga de prueba');

  console.log({ ok, record, errors });
  server.close();
  electron.app.quit();
  if (!ok || errors.length) process.exit(1);
});
