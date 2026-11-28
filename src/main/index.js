'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { app, BrowserWindow, dialog, ipcMain, protocol, session } = require('electron');
const trenza = require('./trenza');
const { allows } = require('./permissions');
const { cleanDomain, cleanClove, cleanCloveName, createCloveId, validCloveIds } = require('./validation');

const stateStore = require('./state');
const { classify, hostOf } = require('./classification');
const { setupBlocking } = require('./blocking');
const { createPackageManager } = require('./packages');
const files = require('./files');
const BrowserManager = require('./browser');
const { DEFAULT_RULES } = require('./config');
const peel = require('./peel');

const UI_PATH = path.join(__dirname, '..', 'ui', 'index.html');
const PRELOAD_PATH = path.join(__dirname, '..', 'preload', 'ui.js');
const CAPSULE_PRELOAD_PATH = path.join(__dirname, '..', 'preload', 'capsule.js');
const PAGE_PRELOAD_PATH = path.join(__dirname, '..', 'preload', 'page.js');
const RAIL_WIDTH = 176;
const TOP_HEIGHT = 48;
const STATUS_HEIGHT = 28;
const FILES_PANEL_WIDTH = 430;

let win = null;
// Paneles que se dibujan sobre el área de las pestañas. Las vistas nativas
// (WebContentsView) se pintan encima del DOM, hay que apartarlas mientras haya
// un panel abierto o el diálogo queda detrás de la página.
const overlays = { files: false, rules: false, review: false };
let manager = null;
let state = null;
let packages = null;
const pendingReviews = new Map();
let reviewCounter = 0;

function geometry() {
  const bounds = win ? win.getBounds() : { width: 1280, height: 800 };

  // Los diálogos centrados tapan el área de pestañas: la vista se reduce a un
  // píxel mientras están abiertos y vuelve a su tamaño al cerrarlos.
  if (overlays.rules || overlays.review) {
    return { x: RAIL_WIDTH, y: TOP_HEIGHT, width: 1, height: 1 };
  }

  // El explorador de archivos ocupa el lateral derecho; basta con estrechar
  // la vista para que no quede encima del panel.
  const panelWidth = overlays.files ? Math.min(FILES_PANEL_WIDTH, Math.round(bounds.width * 0.48)) : 0;
  return {
    x: RAIL_WIDTH,
    y: TOP_HEIGHT,
    width: Math.max(1, bounds.width - RAIL_WIDTH - panelWidth),
    height: Math.max(1, bounds.height - TOP_HEIGHT - STATUS_HEIGHT)
  };
}

function setOverlay(name, open) {
  if (!(name in overlays)) return;
  overlays[name] = Boolean(open);
  if (manager) manager.setGeometry(geometry());
}

function snapshot() {
  const tabs = {};
  const cloves = state.cloves.map((clove) => ({
    ...clove,
    tabCount: state.tabs[clove.id].length
  }));

  for (const clove of state.cloves) {
    tabs[clove.id] = state.tabs[clove.id].map((tab) => ({
      id: tab.id,
      title: tab.title,
      url: tab.url,
      active: state.activeTab[clove.id] === tab.id,
      peelLevel: tab.peelLevel
    }));
  }

  const active = manager ? manager.activeEntry() : null;
  return {
    activeClove: state.activeClove,
    cloves,
    tabs,
    classification: active ? classify(active.tab.url, state) : null,
    blocked: { ...state.blocked },
    rules: (state.rules || []).map((rule) => ({ ...rule })),
    userRules: (state.userRules || []).map((rule) => ({ ...rule })),
    overrides: { ...state.overrides },
    status: state.status,
    peelLevel: active ? active.tab.peelLevel : 0,
    peelInfo: peel.describe(active ? active.tab.peelLevel : 0),
    peelLevels: peel.levels(),
    packages: packages ? packages.list().map((item) => ({
      id: item.id,
      name: item.name,
      type: item.type,
      version: item.version,
      cloves: item.cloves
    })) : [],
    keys: packages ? packages.keys().map((key) => ({ id: key.id, name: key.name, fingerprint: key.fingerprint })) : []
  };
}

function pushState() {
  if (win && !win.isDestroyed()) win.webContents.send('state:update', snapshot());
}

function activateClove(cloveId) {
  if (!state.cloves.some((clove) => clove.id === cloveId)) return;
  state.activeClove = cloveId;

  const tabId = state.activeTab[cloveId];
  if (tabId && manager.views.has(tabId)) manager.activateTab(tabId);
  else manager.detachActive();

  stateStore.saveState();
  pushState();
}

function cloveRequest(request, callback) {
  let parsed;
  try {
    parsed = new URL(request.url);
  } catch {
    return callback({ statusCode: 400, mimeType: 'text/plain; charset=utf-8', data: 'Dirección clove:// inválida' });
  }

  const id = parsed.hostname || 'local';
  const relative = decodeURIComponent(parsed.pathname || '/index.html').replace(/^[/\\]+/, '');
  const base = path.join(packages.packagesDir, id);
  const file = path.join(base, relative || 'index.html');

  if (!file.startsWith(base)) {
    return callback({ statusCode: 403, mimeType: 'text/plain; charset=utf-8', data: 'Ruta fuera del paquete' });
  }

  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return callback({
      statusCode: 404,
      mimeType: 'text/plain; charset=utf-8',
      data: `clove://${id} no encontrado. Instala el paquete firmado correspondiente.`
    });
  }

  callback({ path: file });
}

function registerCloveProtocol() {
  protocol.registerFileProtocol('clove', cloveRequest);
}

function syncPackageRules() {
  const userRules = (state.userRules || []).map((rule) => ({ ...rule, source: 'user' }));
  const rules = [...userRules, ...DEFAULT_RULES.map((rule) => ({ ...rule, source: 'default' }))];
  for (const rule of packages.rules()) rules.push(rule);
  state.rules = rules;
  stateStore.saveState();
}

function sendReview(kind, title, body, extra = {}) {
  const token = `r${++reviewCounter}`;
  pendingReviews.set(token, { kind, ...extra });
  win.webContents.send('review:open', {
    token,
    kind,
    title,
    body,
    blocked: Boolean(extra.blocked),
    input: extra.input || null
  });
}

function describePackage(inspection) {
  const manifest = inspection.manifest;
  const permissions = (manifest.permissions || []).join(', ') || 'ninguno';
  const reviewState = inspection.errors.length ? `ERRORES: ${inspection.errors.join('; ')}` : 'Firma verificada y archivos íntegros';
  return [
    `Id: ${manifest.id}`,
    `Tipo: ${manifest.type}`,
    `Versión: ${manifest.version || '0.0.0'}`,
    `Dientes: ${(manifest.cloves || []).join(', ') || 'ninguno'}`,
    `Permisos: ${permissions}`,
    `Archivos: ${Object.keys(manifest.files || {}).length}`,
    `Estado: ${reviewState}`
  ].join('\n');
}

function handleInput(event, input) {
  if (!input.control) return;

  const digit = /^Digit([1-4])$/.exec(input.code || '') || /^[1-4]$/.exec(input.key || '');
  if (digit) {
    event.preventDefault();
    const clove = state.cloves.find((item) => item.order === Number(digit[1]));
    if (!clove) return;
    if (input.shift) {
      const active = manager && manager.activeEntry();
      if (active) manager.moveTabToClove(active.tab.id, clove.id);
    } else {
      activateClove(clove.id);
    }
    return;
  }

  const key = String(input.key || '').toLowerCase();
  if (input.shift && key === 'p') {
    event.preventDefault();
    const active = manager && manager.activeEntry();
    if (active) {
      const next = active.tab.peelLevel >= 3 ? 0 : active.tab.peelLevel + 1;
      manager.applyPeel(active.tab.id, next);
      state.status = `pelado: ${peel.describe(next).name}`;
      stateStore.saveState();
      pushState();
    }
    return;
  }

  if (input.shift && key === 'o') {
    event.preventDefault();
    const active = manager && manager.activeEntry();
    if (active) {
      const next = active.tab.peelLevel <= 0 ? 3 : active.tab.peelLevel - 1;
      manager.applyPeel(active.tab.id, next);
      state.status = `pelado: ${peel.describe(next).name}`;
      stateStore.saveState();
      pushState();
    }
    return;
  }

  if (key === 'l') {
    event.preventDefault();
    win.webContents.focus();
    win.webContents.executeJavaScript("document.getElementById('address')?.focus()").catch(() => {});
    return;
  }

  if (key === 't') {
    event.preventDefault();
    manager.createTab(state.activeClove);
    state.status = 'nueva pestaña';
    stateStore.saveState();
    pushState();
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', process.platform === 'win32' ? 'garlic.ico' : 'garlic.png');
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#f4f1ea',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.loadFile(UI_PATH);

  manager = new BrowserManager(win, state, stateStore.saveState);
  manager.onChange = pushState;
  manager.peelCssProvider = (cloveId) => packages.peelCssFor(cloveId);
  manager.packageProvider = (id) => packages.get(id);
  manager.capsulePreload = CAPSULE_PRELOAD_PATH;
  manager.pagePreload = PAGE_PRELOAD_PATH;
  manager.cloveProtocolHandler = cloveRequest;
  manager.setGeometry(geometry());

  // Restauración: recrea las vistas guardadas y conserva la pestaña activa.
  const restorePlan = {};
  for (const clove of state.cloves) {
    restorePlan[clove.id] = {
      tabs: (state.tabs[clove.id] || []).map((tab) => ({ ...tab })),
      active: state.activeTab[clove.id]
    };
    state.tabs[clove.id] = [];
    state.activeTab[clove.id] = null;
  }

  for (const clove of state.cloves) {
    const plan = restorePlan[clove.id];
    const idMap = new Map();
    for (const saved of plan.tabs) {
      const tab = manager.createTab(clove.id, saved.url, {
        activate: false,
        peelLevel: saved.peelLevel,
        title: saved.title
      });
      idMap.set(saved.id, tab.id);
    }
    state.activeTab[clove.id] = plan.active && idMap.has(plan.active) ? idMap.get(plan.active) : null;
  }

  for (const clove of state.cloves) {
    if (!state.tabs[clove.id].length) manager.createTab(clove.id, null, { activate: false });
    if (!state.activeTab[clove.id] && state.tabs[clove.id][0]) state.activeTab[clove.id] = state.tabs[clove.id][0].id;
  }

  if (!state.cloves.some((clove) => clove.id === state.activeClove)) {
    state.activeClove = state.cloves[0].id;
  }
  const activeId = state.activeTab[state.activeClove];
  if (activeId && manager.views.has(activeId)) manager.activateTab(activeId);
  else manager.createTab(state.activeClove);

  for (const clove of state.cloves) {
    const partition = session.fromPartition(`persist:clove-${clove.id}`);
    setupBlocking(partition, clove.policy.blockLevel, () => {
      state.blocked[clove.id] += 1;
    });
  }

  win.on('resize', () => {
    if (manager) manager.setGeometry(geometry());
  });

  win.on('closed', () => {
    stateStore.saveState();
    win = null;
    manager = null;
  });

  win.webContents.on('before-input-event', (event, input) => handleInput(event, input));
  pushState();
}

function registerIpc() {
  ipcMain.handle('state:get', () => snapshot());

  ipcMain.handle('clove:activate', (_event, id) => {
    activateClove(id);
  });

  ipcMain.handle('tab:new', (_event, cloveId, url) => {
    let tab;
    if (url) {
      if (/^clove:\/\//i.test(url)) {
        tab = manager.createTab(cloveId || state.activeClove, url);
        state.status = `paquete local: ${hostOf(url)}`;
      } else {
        const result = classify(url, state);
        const target = cloveId || result.clove;
        tab = manager.createTab(target, url);
        state.status = cloveId ? 'pestaña creada' : result.reason;
      }
    } else {
      tab = manager.createTab(cloveId || state.activeClove);
      state.status = 'nueva pestaña';
    }
    stateStore.saveState();
    pushState();
    return tab.id;
  });

  ipcMain.handle('tab:close', (_event, id) => {
    manager.closeTab(id);
    pushState();
  });

  ipcMain.handle('tab:activate', (_event, id) => {
    manager.activateTab(id);
    pushState();
  });

  ipcMain.handle('tab:move', (_event, id, cloveId) => {
    manager.moveTabToClove(id, cloveId);
    pushState();
  });

  ipcMain.handle('nav:to', (_event, url) => {
    const active = manager.activeEntry();
    if (!active) {
      const result = /^clove:\/\//i.test(url)
        ? { clove: state.activeClove, reason: `paquete local: ${hostOf(url)}` }
        : classify(url, state);
      manager.createTab(result.clove, url);
      state.status = result.reason;
      stateStore.saveState();
      pushState();
      return;
    }

    if (/^clove:\/\//i.test(url)) {
      manager.loadURL(active.tab.id, url);
      state.status = `paquete local: ${hostOf(url)}`;
      stateStore.saveState();
      pushState();
      return;
    }

    const result = classify(url, state);
    if (result.clove !== active.tab.cloveId && state.cloves.some((clove) => clove.id === result.clove)) {
      manager.moveTabToClove(active.tab.id, result.clove, url);
      state.status = `${result.reason} · movida a ${result.clove}`;
      stateStore.saveState();
      pushState();
      return;
    }

    state.status = result.reason;
    manager.loadURL(active.tab.id, url);
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('nav:back', () => manager.navigation('back'));
  ipcMain.handle('nav:forward', () => manager.navigation('forward'));
  ipcMain.handle('nav:reload', () => manager.navigation('reload'));

  ipcMain.handle('ui:overlay', (_event, name, open) => setOverlay(name, open));

  ipcMain.handle('fs:panel', (_event, open) => setOverlay('files', open));

  ipcMain.handle('fs:roots', () => files.roots());

  ipcMain.handle('fs:list', (_event, dirPath) => {
    try {
      return { ok: true, ...files.list(dirPath) };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('fs:open', (_event, filePath) => {
    try {
      const file = files.fileForOpen(filePath);
      if (!files.isOpenable(file.name)) {
        throw new Error(`Formato no compatible: ${path.extname(file.name) || 'sin extensión'}`);
      }
      // Los archivos locales no tienen dominio: van a Sin clasificar.
      const cloveId = state.cloves.some((clove) => clove.id === 'sin-clasificar')
        ? 'sin-clasificar'
        : state.cloves[0].id;
      const tab = manager.createTab(cloveId, file.url);
      tab.title = file.name;
      state.status = `archivo local: ${file.name}`;
      stateStore.saveState();
      pushState();
      return { ok: true, id: tab.id, url: file.url, name: file.name };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('peel:set', (_event, level) => {
    const active = manager.activeEntry();
    if (active) {
      manager.applyPeel(active.tab.id, level);
      state.status = `pelado: ${peel.describe(active.tab.peelLevel).name}`;
      stateStore.saveState();
    }
    pushState();
  });

  ipcMain.handle('classify:get', (_event, url) => classify(url, state));

  ipcMain.handle('override:set', (_event, domain, cloveId) => {
    const host = hostOf(domain);
    state.overrides[host] = cloveId;
    state.status = `override guardado: ${host} → ${cloveId}`;
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('override:remove', (_event, domain) => {
    delete state.overrides[cleanDomain(domain)];
    state.status = `override eliminado: ${domain}`;
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('rules:add', (_event, domain, cloveId) => {
    try {
      const clean = cleanDomain(domain);
      const clove = cleanClove(cloveId, state);
      const userRules = state.userRules || (state.userRules = []);
      if (!userRules.some((rule) => rule.domain === clean && rule.clove === clove)) {
        userRules.push({ id: `u${crypto.randomBytes(6).toString('hex')}`, domain: clean, clove });
      }
      syncPackageRules();
      const active = manager.activeEntry();
      let moved = false;
      if (active && active.tab.cloveId !== clove) {
        const host = hostOf(active.tab.url);
        const match = host === clean || host.endsWith(`.${clean}`);
        if (match) {
          manager.moveTabToClove(active.tab.id, clove, active.tab.url);
          moved = true;
        }
      }
      state.status = moved
        ? `regla guardada: ${clean} → ${clove} · pestaña movida`
        : `regla guardada: ${clean} → ${clove}`;
    } catch (error) {
      state.status = `regla no guardada: ${error.message}`;
    }
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('rules:update', (_event, id, domain, cloveId) => {
    try {
      const clean = cleanDomain(domain);
      const clove = cleanClove(cloveId, state);
      const rule = (state.userRules || []).find((item) => item.id === id);
      if (!rule) throw new Error('regla no encontrada');
      rule.domain = clean;
      rule.clove = clove;
      syncPackageRules();
      const active = manager.activeEntry();
      let moved = false;
      if (active && active.tab.cloveId !== clove) {
        const host = hostOf(active.tab.url);
        if (host === clean || host.endsWith(`.${clean}`)) {
          manager.moveTabToClove(active.tab.id, clove, active.tab.url);
          moved = true;
        }
      }
      state.status = moved
        ? `regla actualizada: ${clean} → ${clove} · pestaña movida`
        : `regla actualizada: ${clean} → ${clove}`;
    } catch (error) {
      state.status = `regla no actualizada: ${error.message}`;
    }
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('rules:remove', (_event, id) => {
    state.userRules = (state.userRules || []).filter((rule) => rule.id !== id);
    syncPackageRules();
    state.status = 'regla eliminada';
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('rules:reset', () => {
    state.userRules = [];
    state.overrides = {};
    syncPackageRules();
    state.status = 'reglas restablecidas';
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('clove:create', (_event, name) => {
    try {
      const cleanName = cleanCloveName(name);
      const id = createCloveId(cleanName, state);
      const order = state.cloves.reduce((max, clove) => Math.max(max, clove.order || 0), 0) + 1;
      const clove = {
        id,
        name: cleanName,
        order,
        builtIn: false,
        policy: { blockLevel: 'moderate', peelOnLoad: 0, notifications: false }
      };
      state.cloves.push(clove);
      state.tabs[id] = [];
      state.activeTab[id] = null;
      state.blocked[id] = 0;
      const partition = session.fromPartition(`persist:clove-${id}`);
      setupBlocking(partition, clove.policy.blockLevel, () => {
        state.blocked[id] += 1;
      });
      manager.createTab(id, null, { activate: false });
      state.status = `diente creado: ${cleanName}`;
      stateStore.saveState();
      pushState();
      return { ok: true, id };
    } catch (error) {
      state.status = `no se pudo crear diente: ${error.message}`;
      stateStore.saveState();
      pushState();
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('trenza:requestExport', () => {
    const active = manager.activeEntry();
    const cloveId = active ? active.tab.cloveId : state.activeClove;
    const clove = state.cloves.find((item) => item.id === cloveId);
    if (!clove) return;

    const bundle = trenza.buildBundle(state, cloveId);
    sendReview('export', `Exportar ${clove.name}`, [
      `Diente: ${clove.name}`,
      `Pestañas: ${bundle.tabs.length}`,
      `Reglas: ${bundle.rules.length}`,
      `Overrides: ${Object.keys(bundle.overrides).length}`,
      'Se guardará como un archivo cifrado .trenza.'
    ].join('\n'), {
      cloveId,
      input: { label: 'Contraseña (mínimo 8 caracteres)', placeholder: '••••••••' }
    });
  });

  ipcMain.handle('trenza:requestImport', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: 'Importar Trenza',
      filters: [{ name: 'Trenza cifrada', extensions: ['trenza'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return;

    const file = result.filePaths[0];
    try {
      if (fs.statSync(file).size > 2 * 1024 * 1024) throw new Error('archivo demasiado grande');
      const archive = fs.readFileSync(file);
      const header = JSON.parse(archive.toString('utf8'));
      if (!header || header.magic !== trenza.MAGIC) throw new Error('no es una Trenza');
      sendReview('import', 'Importar Trenza', [
        `Archivo: ${path.basename(file)}`,
        `Versión: ${header.version}`,
        'Se fusionará con el estado actual del diente.'
      ].join('\n'), {
        archive,
        input: { label: 'Contraseña de la Trenza', placeholder: '••••••••' }
      });
    } catch (error) {
      state.status = `no se pudo importar: ${error.message}`;
      pushState();
    }
  });

  ipcMain.handle('capsule:context', (event) => {
    const entry = manager.entryForWebContents(event.sender.id);
    if (!entry) return null;
    const capsule = /^clove:\/\/([^/]+)/i.exec(entry.tab.url);
    const pkg = capsule ? packages.get(capsule[1].toLowerCase()) : null;
    return {
      id: pkg ? pkg.id : null,
      cloveId: entry.tab.cloveId,
      permissions: pkg ? pkg.permissions : [],
      canReadDom: allows(pkg, 'read:dom', entry.tab.cloveId)
    };
  });

  ipcMain.handle('capsule:readDom', async (event, selector) => {
    const entry = manager.entryForWebContents(event.sender.id);
    const capsule = entry && /^clove:\/\/([^/]+)/i.exec(entry.tab.url);
    const pkg = capsule ? packages.get(capsule[1].toLowerCase()) : null;
    if (!entry || !allows(pkg, 'read:dom', entry.tab.cloveId)) {
      throw new Error('Lectura de DOM no permitida en este diente');
    }

    const safeSelector = JSON.stringify(String(selector || 'body').slice(0, 200));
    const expression = `(() => {
      const element = document.querySelector(${safeSelector});
      return element ? element.innerText.slice(0, 20000) : null;
    })()`;
    return event.sender.executeJavaScript(expression, true);
  });

  ipcMain.handle('package:requestInstall', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: 'Instalar paquete .clove',
      filters: [{ name: 'Paquete Garlic', extensions: ['clove'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return;

    try {
      const inspection = packages.inspectFile(result.filePaths[0]);
      sendReview('package', `Instalar ${inspection.manifest.name || 'paquete'}`, describePackage(inspection), {
        filePath: result.filePaths[0],
        blocked: inspection.errors.length > 0
      });
    } catch (error) {
      state.status = `error al leer paquete: ${error.message}`;
      pushState();
    }
  });

  ipcMain.handle('key:requestAdd', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: 'Añadir clave pública Ed25519',
      filters: [{ name: 'Clave PEM', extensions: ['pem', 'pub'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return;

    try {
      const file = result.filePaths[0];
      const pem = fs.readFileSync(file, 'utf8');
      const info = packages.inspectKey(pem, path.basename(file));
      sendReview('key', 'Añadir clave de firma', [
        `Nombre: ${info.name}`,
        `Id: ${info.id}`,
        `Huella SHA-256: ${info.fingerprint}`
      ].join('\n'), { pem, name: info.name });
    } catch (error) {
      state.status = `error al leer clave: ${error.message}`;
      pushState();
    }
  });

  ipcMain.handle('review:resolve', async (_event, token, accepted, passphrase) => {
    const review = pendingReviews.get(token);
    if (!review) return;
    pendingReviews.delete(token);

    if (!accepted || review.blocked) {
      state.status = review.blocked
        ? 'paquete rechazado: firma o archivos inválidos'
        : review.kind === 'export' || review.kind === 'import' ? 'Trenza cancelada' : 'instalación cancelada';
    } else if (review.kind === 'package') {
      try {
        const installed = packages.install(review.filePath);
        syncPackageRules();
        state.status = `paquete instalado: ${installed.name}`;
      } catch (error) {
        state.status = `error al instalar: ${error.message}`;
      }
    } else if (review.kind === 'key') {
      packages.addKey(review.pem, review.name);
      state.status = 'clave añadida';
    } else if (review.kind === 'export') {
      try {
        const secret = String(passphrase || '');
        if (secret.length < trenza.MIN_PASSPHRASE) throw new Error('contraseña demasiado corta');
        const result = await dialog.showSaveDialog(win, {
          title: 'Guardar Trenza',
          defaultPath: `${review.cloveId}.trenza`,
          filters: [{ name: 'Trenza cifrada', extensions: ['trenza'] }]
        });
        if (result.canceled || !result.filePath) {
          state.status = 'Trenza cancelada';
        } else {
          fs.writeFileSync(result.filePath, trenza.seal(trenza.buildBundle(state, review.cloveId), secret));
          state.status = `Trenza guardada: ${path.basename(result.filePath)}`;
        }
      } catch (error) {
        state.status = `no se pudo exportar: ${error.message}`;
      }
    } else if (review.kind === 'import') {
      try {
        const payload = trenza.open(review.archive, passphrase);
        const summary = trenza.applyBundle(state, payload);
        syncPackageRules();
        state.status = `Trenza importada en ${summary.cloveId}: ${summary.tabsAdded} pestañas, ${summary.rulesAdded} reglas, ${summary.overridesAdded} overrides`;
      } catch (error) {
        state.status = `no se pudo importar: ${error.message}`;
      }
    }

    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('package:remove', (_event, id) => {
    packages.remove(id);
    syncPackageRules();
    state.status = `paquete eliminado: ${id}`;
    pushState();
  });

  ipcMain.handle('window:minimize', () => win && win.minimize());
  ipcMain.handle('window:toggle-maximize', () => {
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.handle('window:close', () => win && win.close());
}

app.whenReady().then(() => {
  state = stateStore.loadState();
  packages = createPackageManager(app.getPath('userData'));
  syncPackageRules();
  stateStore.saveState();
  registerCloveProtocol();
  registerIpc();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
