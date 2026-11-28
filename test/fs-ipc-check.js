'use strict';

// Comprobación manual de los IPC del explorador con Electron real.
// node node_modules\electron\cli.js test\fs-ipc-check.js

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const userData = path.join(os.tmpdir(), `garlic-fs-${Date.now()}`);
const fixture = path.join(os.tmpdir(), `garlic-fs-fixture-${Date.now()}`);
fs.mkdirSync(fixture, { recursive: true });
fs.writeFileSync(path.join(fixture, 'pagina.html'), '<h1>hola</h1>');
fs.writeFileSync(path.join(fixture, 'programa.exe'), 'no abrir');
app.setPath('userData', userData);

const errors = [];
process.on('uncaughtException', (error) => errors.push(error.message));

require('../src/main/index');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 900,
    height: 600,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'src', 'preload', 'ui.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await win.loadFile(path.join(__dirname, '..', 'src', 'ui', 'index.html'));

  const run = (script) => win.webContents.executeJavaScript(script);
  const quoted = JSON.stringify(fixture);
  const results = {};
  results.roots = await run('garlic.fsRoots()');
  results.list = await run(`garlic.fsList(${quoted})`);
  results.open = await run(`garlic.fsOpen(${quoted} + '\\\\pagina.html')`);
  results.reject = await run(`garlic.fsOpen(${quoted} + '\\\\programa.exe')`);
  results.badPath = await run('garlic.fsList("ruta/relativa")');

  const ok = results.roots.length > 0
    && results.list.ok && results.list.entries.length === 2
    && results.open.ok && /^file:/.test(results.open.url)
    && !results.reject.ok && /compatible/.test(results.reject.error)
    && !results.badPath.ok && /absoluta/.test(results.badPath.error)
    && errors.length === 0;

  console.log(ok ? 'FS IPC OK' : `FS IPC FAIL ${JSON.stringify({ results, errors })}`);
  win.destroy();
  fs.rmSync(fixture, { recursive: true, force: true });
  app.quit();
});
