'use strict';

// Comprobación manual del bridge read:dom en una cápsula real.
// node node_modules\electron\cli.js test\capsule-check.js

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const BrowserManager = require('../src/main/browser');
const { createPackageManager } = require('../src/main/packages');
const { allows } = require('../src/main/permissions');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-capsule-'));
app.setPath('userData', root);

const packageDir = path.join(root, 'packages', 'demo');
fs.mkdirSync(packageDir, { recursive: true });
fs.writeFileSync(path.join(packageDir, 'index.html'), [
  '<!doctype html><html><body>',
  '<h1 id="title">SIN SCRIPT</h1>',
  '<script>document.getElementById("title").textContent = "CON SCRIPT";</script>',
  '</body></html>'
].join(''));
fs.writeFileSync(path.join(root, 'packages.json'), JSON.stringify([{
  id: 'demo',
  type: 'capsule',
  name: 'Demo',
  version: '1.0.0',
  cloves: ['lectura'],
  permissions: ['read:dom'],
  entry: 'index.html'
}]));

const packages = createPackageManager(root);
const state = {
  cloves: [
    { id: 'lectura', name: 'Lectura', policy: { peelOnLoad: 0 } },
    { id: 'trabajo', name: 'Trabajo', policy: { peelOnLoad: 0 } }
  ],
  tabs: { lectura: [], trabajo: [] },
  activeTab: { lectura: null, trabajo: null },
  activeClove: 'lectura'
};

let readDomHandler = null;

function loadTab(manager, cloveId) {
  return new Promise((resolve) => {
    const tab = manager.createTab(cloveId, 'clove://demo/');
    const wc = manager.views.get(tab.id).view.webContents;
    let done = false;
    const finish = (label) => {
      if (done) return;
      done = true;
      if (label) console.log(`CARGA ${cloveId}: ${label}`);
      resolve(wc);
    };
    wc.once('did-finish-load', () => finish());
    wc.once('did-fail-load', (_event, code, description) => finish(`${code} ${description}`));
    setTimeout(() => finish('timeout'), 5000);
  });
}

app.whenReady().then(async () => {
  const cloveHandler = (_request, callback) => {
    callback({ path: path.join(packageDir, 'index.html') });
  };
  protocol.registerFileProtocol('clove', cloveHandler);

  const win = new BrowserWindow({ width: 800, height: 600, show: false });
  win.loadFile(path.join(__dirname, '..', 'src', 'ui', 'newtab.html'));

  const manager = new BrowserManager(win, state, () => {});
  manager.packageProvider = (id) => packages.get(id);
  manager.capsulePreload = path.join(__dirname, '..', 'src', 'preload', 'capsule.js');
  manager.cloveProtocolHandler = cloveHandler;

  readDomHandler = async (event, selector) => {
    const entry = manager.entryForWebContents(event.sender.id);
    const capsule = entry && /^clove:\/\/([^/]+)/i.exec(entry.tab.url);
    const pkg = capsule ? packages.get(capsule[1].toLowerCase()) : null;
    console.log('DEBUG handler', event.sender.id, Boolean(entry), entry && entry.tab.cloveId, capsule && capsule[1], pkg && pkg.permissions);
    if (!entry || !allows(pkg, 'read:dom', entry.tab.cloveId)) {
      throw new Error('Lectura de DOM no permitida en este diente');
    }
    const safe = JSON.stringify(String(selector || 'body').slice(0, 200));
    return event.sender.executeJavaScript(
      `(() => { const el = document.querySelector(${safe}); return el ? el.innerText : null; })()`,
      true
    );
  };
  ipcMain.handle('capsule:readDom', readDomHandler);

  let allowedType;
  let deniedType;
  let allowedText;
  let deniedText;
  let bridgeText;
  let deniedBridge = false;

  try {
    const allowed = await loadTab(manager, 'lectura');
    const denied = await loadTab(manager, 'trabajo');
    console.log('DEBUG allowed destroyed', allowed.isDestroyed());
    console.log('DEBUG allowed url', allowed.getURL());
    console.log('DEBUG views', manager.views.size, manager.attachedId);
    for (const [id, entry] of manager.views) {
      console.log('DEBUG view', id, Boolean(entry.view), entry.view && entry.view.webContents.isDestroyed(), entry.tab.url);
    }

    console.log('DEBUG step allowedType');
    allowedType = await allowed.executeJavaScript('typeof window.garlicCapsule');
    console.log('DEBUG step deniedType');
    // executeJavaScript también se bloquea cuando javascript=false: eso confirma la política.
    deniedType = await denied.executeJavaScript('typeof window.garlicCapsule').catch(() => 'bloqueado');
    console.log('DEBUG step allowedText');
    allowedText = await allowed.executeJavaScript('document.getElementById("title").textContent');
    console.log('DEBUG step deniedText');
    deniedText = await denied.executeJavaScript('document.getElementById("title").textContent').catch(() => 'sin-js');
    console.log('DEBUG step bridgeText');
    bridgeText = await allowed.executeJavaScript('window.garlicCapsule.readDom("#title")');
    console.log('DEBUG step deniedBridge');
    try {
      await readDomHandler({ sender: denied }, '#title');
    } catch {
      deniedBridge = true;
    }
  } catch (error) {
    console.log(`CAPSULE CHECK ERROR: ${error.message}`);
    app.quit();
    return;
  }

  const ok = allowedType === 'object'
    && (deniedType === 'undefined' || deniedType === 'bloqueado')
    && allowedText === 'CON SCRIPT'
    && (deniedText === 'SIN SCRIPT' || deniedText === 'sin-js')
    && bridgeText === 'CON SCRIPT'
    && deniedBridge;

  console.log(ok ? 'CAPSULE PERMISSIONS OK' : `CAPSULE PERMISSIONS FAIL ${JSON.stringify({
    allowedType, deniedType, allowedText, deniedText, bridgeText, deniedBridge
  })}`);
  app.quit();
});
