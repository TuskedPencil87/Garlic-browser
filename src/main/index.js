'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, protocol, session } = require('electron');
const trenza = require('./trenza');
const { allows } = require('./permissions');
const { cleanDomain, cleanClove, cleanCloveName, createCloveId, validCloveIds } = require('./validation');

const stateStore = require('./state');
const { classify, hostOf } = require('./classification');
const { localizeDoomUrl } = require('./config');
const { setupBlocking } = require('./blocking');
const { createPackageManager } = require('./packages');
const files = require('./files');
const { DownloadManager } = require('./downloads');
const radioyt = require('./radioyt');
const BrowserManager = require('./browser');
const peel = require('./peel');
const { THEMES, isTheme, themeLabel } = require('./themes');
const { LANGUAGES, isLanguage, setLanguage: setI18nLanguage, t } = require('./i18n');

// `clove://` sirve tanto paquetes firmados como el motor DOOM integrado.
// Registrar el esquema como estándar y seguro permite cargar scripts, WASM y
// recursos del mismo origen dentro de las cápsulas.
protocol.registerSchemesAsPrivileged([{
  scheme: 'clove',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}]);

// Windows usa el nombre y el AppUserModelID para agrupar la aplicación en el
// administrador de tareas, la barra de tareas y las notificaciones. Se fijan
// antes de crear ventanas.
const APP_NAME = 'Garlic';
const APP_ID = 'com.garlic.browser';
const LEGACY_USER_DATA = 'garlic-browser';

// Mantiene la carpeta de datos original aunque el nombre visible sea Garlic:
// cambiar app.name antes de resolver userData haría que Electron creara otra
// carpeta y el navegador parecería vacío. Solo se redirigen las rutas por
// defecto; los tests y un --user-data-dir personalizado no se tocan.
const appDataPath = app.getPath('appData');
const currentUserData = app.getPath('userData');
const defaultUserData = new Set([
  path.join(appDataPath, LEGACY_USER_DATA),
  path.join(appDataPath, APP_NAME),
  path.join(appDataPath, 'Electron')
]);
if (defaultUserData.has(currentUserData)) {
  app.setPath('userData', path.join(appDataPath, LEGACY_USER_DATA));
}

app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

const UI_PATH = path.join(__dirname, '..', 'ui', 'index.html');
const PRELOAD_PATH = path.join(__dirname, '..', 'preload', 'ui.js');
const CAPSULE_PRELOAD_PATH = path.join(__dirname, '..', 'preload', 'capsule.js');
const PAGE_PRELOAD_PATH = path.join(__dirname, '..', 'preload', 'page.js');
const RAIL_WIDTH = 176;
const RAIL_COLLAPSED_WIDTH = 30;
const TOP_HEIGHT = 48;
const STATUS_HEIGHT = 28;
const FILES_PANEL_WIDTH = 430;

let win = null;
// Paneles que se dibujan sobre el área de las pestañas. Las vistas nativas
// (WebContentsView) se pintan encima del DOM, hay que apartarlas mientras haya
// un panel abierto o el diálogo queda detrás de la página.
const overlays = { files: false, downloads: false, radioyt: false, rules: false, review: false };
let manager = null;
let state = null;
let packages = null;
let downloads = null;
let appMenu = null;
const pendingReviews = new Map();
let reviewCounter = 0;

function railWidth() {
  return state && state.railCollapsed ? RAIL_COLLAPSED_WIDTH : RAIL_WIDTH;
}

function geometry() {
  const bounds = win ? win.getBounds() : { width: 1280, height: 800 };
  const rail = railWidth();

  // Los diálogos centrados tapan el área de pestañas: la vista se reduce a un
  // píxel mientras están abiertos y vuelve a su tamaño al cerrarlos.
  if (overlays.rules || overlays.review) {
    return { x: rail, y: TOP_HEIGHT, width: 1, height: 1 };
  }

  // El explorador de archivos ocupa el lateral derecho; basta con estrechar
  // la vista para que no quede encima del panel.
  const panelOpen = overlays.files || overlays.downloads || overlays.radioyt;
  const panelWidth = panelOpen ? Math.min(FILES_PANEL_WIDTH, Math.round(bounds.width * 0.48)) : 0;
  return {
    x: rail,
    y: TOP_HEIGHT,
    width: Math.max(1, bounds.width - rail - panelWidth),
    height: Math.max(1, bounds.height - TOP_HEIGHT - STATUS_HEIGHT)
  };
}

function setOverlay(name, open) {
  if (!(name in overlays)) return;
  overlays[name] = Boolean(open);
  if (manager) manager.setGeometry(geometry());
}

function translatePeel(level) {
  if (!level || typeof level !== 'object') return level;
  return {
    ...level,
    short: t(level.short),
    description: t(level.description)
  };
}

function snapshot() {
  const tabs = {};
  const cloves = state.cloves.map((clove) => ({
    ...clove,
    name: t(clove.name),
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
    activeTab: active ? active.tab.id : null,
    activeUrl: active ? active.tab.url : '',
    railCollapsed: Boolean(state.railCollapsed),
    theme: state.theme,
    themes: THEMES.map((theme) => ({ ...theme, label: t(theme.label) })),
    language: state.language,
    languages: LANGUAGES,
    cloves,
    tabs,
    classification: active ? classify(active.tab.url, state) : null,
    blocked: { ...state.blocked },
    rules: (state.rules || []).map((rule) => ({ ...rule })),
    userRules: (state.userRules || []).map((rule) => ({ ...rule })),
    overrides: { ...state.overrides },
    downloads: (state.downloads || []).map((item) => ({ ...item })),
    downloadDir: downloads ? downloads.root() : (state.downloadDir || ''),
    status: state.status,
    peelLevel: active ? active.tab.peelLevel : 0,
    peelInfo: translatePeel(peel.describe(active ? active.tab.peelLevel : 0)),
    peelLevels: peel.levels().map(translatePeel),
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

function sendMenuAction(action) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('menu:action', action);
}

function resolveTheme(theme) {
  if (theme === 'system') return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  return theme === 'dark' || theme === 'sepia' ? theme : 'light';
}

function backgroundColorFor(theme) {
  const resolved = resolveTheme(theme);
  if (resolved === 'dark') return '#1b1f1b';
  if (resolved === 'sepia') return '#f2e5c9';
  return '#f4f1ea';
}

function setTheme(theme) {
  if (!isTheme(theme)) return false;
  state.theme = theme;
  if (manager) manager.setTheme(theme);
  if (win && !win.isDestroyed()) win.setBackgroundColor(backgroundColorFor(theme));
  state.status = t('tema: {theme}', { theme: t(themeLabel(theme)).toLowerCase() });
  stateStore.saveState();
  pushState();
  return true;
}

function changeLanguage(language) {
  if (!isLanguage(language)) return false;
  state.language = language;
  setI18nLanguage(language);
  if (manager) {
    manager.setLanguage(language);
    const active = manager.activeEntry();
    for (const entry of manager.views.values()) {
      if (entry && entry.tab) entry.tab.url = localizeDoomUrl(entry.tab.url, language);
    }
    if (active && /^clove:\/\/doom\/doom\.html/i.test(active.tab.url)) {
      manager.loadURL(active.tab.id, active.tab.url);
    }
  }
  const label = language === 'en' ? 'English' : 'Español';
  state.status = t('idioma: {language}', { language: label });
  stateStore.saveState();
  pushState();
  return true;
}

function appMenuTemplate() {
  const activeDownloads = (state.downloads || []).filter((item) => (
    item && (item.status === 'downloading' || item.status === 'paused')
  )).length;

  return [
    { label: t('Instalar paquete .clove…'), click: () => sendMenuAction('install') },
    { label: t('Añadir clave de firma…'), click: () => sendMenuAction('key') },
    { type: 'separator' },
    { label: t('Reglas de clasificación…'), click: () => sendMenuAction('rules') },
    {
      label: t('Añadir página actual a…'),
      submenu: state.cloves.map((clove) => ({
        label: t(clove.name),
        click: () => addActivePageToClove(clove.id)
      }))
    },
    {
      label: t('Tema'),
      submenu: THEMES.map((theme) => ({
        label: t(theme.label),
        type: 'radio',
        checked: state.theme === theme.id,
        click: () => setTheme(theme.id)
      }))
    },
    {
      label: state.language === 'es' ? t('Idioma') : 'Language',
      submenu: LANGUAGES.map((language) => ({
        label: language.label,
        type: 'radio',
        checked: state.language === language.id,
        click: () => changeLanguage(language.id)
      }))
    },
    { label: t('Explorador de archivos…'), click: () => sendMenuAction('files') },
    {
      label: activeDownloads ? t('Descargas ({count})…', { count: activeDownloads }) : t('Descargas…'),
      click: () => sendMenuAction('downloads')
    },
    { label: 'RadioYT…', click: () => sendMenuAction('radioyt') },
    { type: 'separator' },
    { label: t('Exportar diente…'), click: () => sendMenuAction('export') },
    { label: t('Importar Trenza…'), click: () => sendMenuAction('import') }
  ];
}

function activateClove(cloveId) {
  if (!state.cloves.some((clove) => clove.id === cloveId)) return;
  state.activeClove = cloveId;

  const tabId = state.activeTab[cloveId];
  if (tabId && manager.views.has(tabId)) manager.activateTab(tabId);
  else manager.detachActive(true);

  stateStore.saveState();
  pushState();
}

function addActivePageToClove(cloveId) {
  if (!manager) return false;
  const clove = state.cloves.find((item) => item.id === cloveId);
  if (!clove) {
    state.status = t('diente no válido');
    stateStore.saveState();
    pushState();
    return false;
  }

  const active = manager.activeEntry();
  if (!active) {
    state.status = t('no hay página activa');
    stateStore.saveState();
    pushState();
    return false;
  }

  if (active.tab.cloveId === cloveId) {
    state.status = t('la página ya está en {clove}', { clove: t(clove.name) });
    stateStore.saveState();
    pushState();
    return true;
  }

  manager.moveTabToClove(active.tab.id, cloveId, active.tab.url);
  state.status = t('página añadida a {clove}', { clove: t(clove.name) });
  stateStore.saveState();
  pushState();
  return true;
}

function cloveRequest(request, callback) {
  let parsed;
  try {
    parsed = new URL(request.url);
  } catch {
    return callback({ statusCode: 400, mimeType: 'text/plain; charset=utf-8', data: t('Dirección clove:// inválida') });
  }

  const id = parsed.hostname || 'local';
  const relative = decodeURIComponent(parsed.pathname || '/index.html').replace(/^[/\\]+/, '');
  // DOOM lives inside Garlic itself, not in an installed clove package.
  const base = id === 'doom'
    ? path.join(__dirname, '..', '..', 'vendor', 'doom', 'web')
    : path.join(packages.packagesDir, id);
  const file = path.join(base, relative || (id === 'doom' ? 'doom.html' : 'index.html'));

  if (!file.startsWith(base)) {
    return callback({ statusCode: 403, mimeType: 'text/plain; charset=utf-8', data: t('Ruta fuera del paquete') });
  }

  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return callback({
      statusCode: 404,
      mimeType: 'text/plain; charset=utf-8',
      data: t('clove://{id} no encontrado. Instala el paquete firmado correspondiente.', { id })
    });
  }

  callback({ path: file });
}

function registerCloveProtocol() {
  protocol.registerFileProtocol('clove', cloveRequest);
}

function syncPackageRules() {
  const cloveIds = new Set(state.cloves.map((clove) => clove.id));
  const rules = [];
  for (const rule of state.userRules || []) {
    if (rule && cloveIds.has(rule.clove)) rules.push({ ...rule, source: 'user' });
  }
  for (const rule of state.defaultRules || []) {
    if (rule && cloveIds.has(rule.clove)) rules.push({ ...rule, source: 'default' });
  }
  for (const rule of packages.rules()) {
    if (rule && cloveIds.has(rule.clove)) rules.push(rule);
  }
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
  const permissions = (manifest.permissions || []).join(', ') || t('ninguno');
  const reviewState = inspection.errors.length
    ? t('ERRORES: {errors}', { errors: inspection.errors.map((error) => t(error)).join('; ') })
    : t('Firma verificada y archivos íntegros');
  return [
    t('Id: {id}', { id: manifest.id }),
    t('Tipo: {type}', { type: manifest.type }),
    t('Versión: {version}', { version: manifest.version || '0.0.0' }),
    t('Dientes: {cloves}', { cloves: (manifest.cloves || []).join(', ') || t('ninguno') }),
    t('Permisos: {permissions}', { permissions }),
    t('Archivos: {count}', { count: Object.keys(manifest.files || {}).length }),
    t('Estado: {state}', { state: reviewState })
  ].join('\n');
}

function handleInput(event, input) {
  if (!input.control && !input.meta) return;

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
      state.status = t('pelado: {name}', { name: t(peel.describe(next).name) });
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
      state.status = t('pelado: {name}', { name: t(peel.describe(next).name) });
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
    state.status = t('nueva pestaña');
    stateStore.saveState();
    pushState();
    return;
  }

  if ((input.control || input.meta) && (key === 'j' || key === 'b')) {
    event.preventDefault();
    if (win && !win.isDestroyed()) {
      win.webContents.send(key === 'j' ? 'downloads:toggle' : 'rail:toggle');
    }
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', process.platform === 'win32' ? 'garlic.ico' : 'garlic.png');
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    frame: false,
    backgroundColor: backgroundColorFor(state.theme),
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
  manager.setTheme(state.theme);
  manager.setLanguage(state.language);

  downloads = new DownloadManager({
    state,
    save: stateStore.saveState,
    notify: pushState,
    getWindow: () => win,
    cloveForWebContents: (webContentsId) => {
      const entry = manager.entryForWebContents(webContentsId);
      return entry ? entry.tab.cloveId : state.activeClove;
    }
  });
  manager.downloadSessionHook = (targetSession) => downloads.setupSession(targetSession);
  downloads.setupSession(session.defaultSession);
  for (const clove of state.cloves) {
    downloads.setupSession(session.fromPartition(`persist:clove-${clove.id}`));
  }
  manager.setGeometry(geometry());

  // Restauración: recupera los metadatos de todas las pestañas, pero solo
  // crea el renderizador de la pestaña activa. Las demás quedan dormidas.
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
  ipcMain.handle('theme:set', (_event, theme) => setTheme(theme));
  ipcMain.handle('language:set', (_event, language) => changeLanguage(language));
  ipcMain.on('i18n:t', (event, text, vars) => {
    event.returnValue = t(text, vars);
  });

  ipcMain.handle('clove:activate', (_event, id) => {
    activateClove(id);
  });

  ipcMain.handle('tab:new', (_event, cloveId, url) => {
    let tab;
    if (url) {
      if (/^clove:\/\//i.test(url)) {
        tab = manager.createTab(cloveId || state.activeClove, url);
        state.status = t('paquete local: {host}', { host: hostOf(url) });
      } else {
        const result = classify(url, state);
        const target = cloveId || result.clove;
        tab = manager.createTab(target, url);
        state.status = cloveId ? t('pestaña creada') : t(result.reason);
      }
    } else {
      tab = manager.createTab(cloveId || state.activeClove);
      state.status = t('nueva pestaña');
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

  ipcMain.handle('page:addToClove', (_event, cloveId) => addActivePageToClove(cloveId));

  ipcMain.handle('nav:to', (_event, url) => {
    const active = manager.activeEntry();
    if (!active) {
      const result = /^clove:\/\//i.test(url)
        ? { clove: state.activeClove, reason: t('paquete local: {host}', { host: hostOf(url) }) }
        : classify(url, state);
      manager.createTab(result.clove, url);
      state.status = t(result.reason);
      stateStore.saveState();
      pushState();
      return;
    }

    if (/^clove:\/\//i.test(url)) {
      manager.loadURL(active.tab.id, url);
      state.status = t('paquete local: {host}', { host: hostOf(url) });
      stateStore.saveState();
      pushState();
      return;
    }

    const result = classify(url, state);
    if (result.clove !== active.tab.cloveId && state.cloves.some((clove) => clove.id === result.clove)) {
      manager.moveTabToClove(active.tab.id, result.clove, url);
      state.status = t('{reason} · movida a {clove}', { reason: t(result.reason), clove: t(result.clove) });
      stateStore.saveState();
      pushState();
      return;
    }

    state.status = t(result.reason);
    manager.loadURL(active.tab.id, url);
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('nav:back', () => manager.navigation('back'));
  ipcMain.handle('nav:forward', () => manager.navigation('forward'));
  ipcMain.handle('nav:reload', () => manager.navigation('reload'));

  ipcMain.handle('ui:overlay', (_event, name, open) => setOverlay(name, open));

  ipcMain.handle('menu:open', (_event, anchor) => {
    if (!win || win.isDestroyed() || !Menu) return false;
    const bounds = typeof win.getContentBounds === 'function' ? win.getContentBounds() : win.getBounds();
    const x = bounds.x + Math.max(0, Math.round(Number(anchor && anchor.x) || 0));
    const y = bounds.y + Math.max(0, Math.round(Number(anchor && anchor.y) || 0));
    appMenu = Menu.buildFromTemplate(appMenuTemplate());
    appMenu.popup({ window: win, x, y });
    return true;
  });

  ipcMain.handle('rail:toggle', () => {
    state.railCollapsed = !state.railCollapsed;
    state.status = t(state.railCollapsed ? 'panel de pestañas oculto' : 'panel de pestañas visible');
    if (manager) manager.setGeometry(geometry());
    stateStore.saveState();
    pushState();
    return state.railCollapsed;
  });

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
        throw new Error(t('Formato no compatible: {ext}', { ext: path.extname(file.name) || t('sin extensión') }));
      }
      // Los archivos locales no tienen dominio: van a Sin clasificar.
      const cloveId = state.cloves.some((clove) => clove.id === 'sin-clasificar')
        ? 'sin-clasificar'
        : state.cloves[0].id;
      const tab = manager.createTab(cloveId, file.url);
      tab.title = file.name;
      state.status = t('archivo local: {name}', { name: file.name });
      stateStore.saveState();
      pushState();
      return { ok: true, id: tab.id, url: file.url, name: file.name };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('downloads:panel', (_event, open) => setOverlay('downloads', open));

  ipcMain.handle('radioyt:status', () => radioyt.check());

  ipcMain.handle('radioyt:start', () => radioyt.ensureServer());

  ipcMain.handle('radioyt:info', (_event, id) => radioyt.info(id));

  ipcMain.handle('radioyt:search', async (_event, query, limit) => {
    try {
      return { ok: true, tracks: await radioyt.search(query, limit) };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('downloads:chooseDir', async () => {
    if (!downloads) return false;
    return downloads.chooseDir();
  });

  ipcMain.handle('downloads:open', async (_event, id) => {
    if (!downloads) return false;
    return downloads.open(id);
  });

  ipcMain.handle('downloads:show', (_event, id) => {
    if (!downloads) return false;
    return downloads.show(id);
  });

  ipcMain.handle('downloads:cancel', (_event, id) => {
    if (!downloads) return false;
    return downloads.cancel(id);
  });

  ipcMain.handle('downloads:togglePause', (_event, id) => {
    if (!downloads) return false;
    return downloads.togglePause(id);
  });

  ipcMain.handle('downloads:retry', (_event, id) => {
    if (!downloads) return false;
    return downloads.retry(id);
  });

  ipcMain.handle('downloads:remove', (_event, id) => {
    if (!downloads) return false;
    return downloads.remove(id);
  });

  ipcMain.handle('downloads:clear', () => {
    if (!downloads) return 0;
    return downloads.clearFinished();
  });

  ipcMain.handle('peel:set', (_event, level) => {
    const active = manager.activeEntry();
    if (active) {
      manager.applyPeel(active.tab.id, level);
      state.status = t('pelado: {name}', { name: t(peel.describe(active.tab.peelLevel).name) });
      stateStore.saveState();
    }
    pushState();
  });

  ipcMain.handle('classify:get', (_event, url) => classify(url, state));

  ipcMain.handle('override:set', (_event, domain, cloveId) => {
    const host = hostOf(domain);
    state.overrides[host] = cloveId;
    state.status = t('override guardado: {host} → {clove}', { host, clove: t(cloveId) });
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('override:remove', (_event, domain) => {
    delete state.overrides[cleanDomain(domain)];
    state.status = t('override eliminado: {domain}', { domain });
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
        ? t('regla guardada: {clean} → {clove} · pestaña movida', { clean, clove: t(clove) })
        : t('regla guardada: {clean} → {clove}', { clean, clove: t(clove) });
    } catch (error) {
      state.status = t('regla no guardada: {error}', { error: t(error.message) });
    }
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('rules:update', (_event, id, domain, cloveId) => {
    try {
      const clean = cleanDomain(domain);
      const clove = cleanClove(cloveId, state);
      let rule = (state.userRules || []).find((item) => item.id === id);
      let source = 'user';
      if (!rule) {
        rule = (state.defaultRules || []).find((item) => item.id === id);
        source = 'default';
      }
      if (!rule) throw new Error(t('regla no encontrada'));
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
      const label = t(source === 'default' ? 'regla predeterminada' : 'regla');
      state.status = moved
        ? t('{label} actualizada: {clean} → {clove} · pestaña movida', { label, clean, clove: t(clove) })
        : t('{label} actualizada: {clean} → {clove}', { label, clean, clove: t(clove) });
    } catch (error) {
      state.status = t('regla no actualizada: {error}', { error: t(error.message) });
    }
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('rules:remove', (_event, id) => {
    const userRules = state.userRules || [];
    const defaultRules = state.defaultRules || [];
    const nextUser = userRules.filter((rule) => rule.id !== id);
    const nextDefault = defaultRules.filter((rule) => rule.id !== id);
    const removed = nextUser.length !== userRules.length || nextDefault.length !== defaultRules.length;
    state.userRules = nextUser;
    state.defaultRules = nextDefault;
    syncPackageRules();
    state.status = t(removed ? 'regla eliminada' : 'regla no encontrada');
    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('rules:reset', () => {
    state.userRules = [];
    state.defaultRules = stateStore.baseDefaultRules();
    state.overrides = {};
    syncPackageRules();
    state.status = t('reglas restablecidas');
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
      state.status = t('diente creado: {name}', { name: cleanName });
      stateStore.saveState();
      pushState();
      return { ok: true, id };
    } catch (error) {
      state.status = t('no se pudo crear diente: {error}', { error: t(error.message) });
      stateStore.saveState();
      pushState();
      return { ok: false, error: t(error.message) };
    }
  });

  ipcMain.handle('clove:remove', (_event, id) => {
    try {
      const clove = state.cloves.find((item) => item.id === id);
      if (!clove) throw new Error(t('Diente no encontrado'));
      if (clove.builtIn) throw new Error(t('los dientes del sistema no se pueden eliminar'));

      const wasActive = state.activeClove === clove.id;
      manager.closeCloveTabs(clove.id);
      state.cloves = state.cloves.filter((item) => item.id !== clove.id);
      delete state.tabs[clove.id];
      delete state.activeTab[clove.id];
      delete state.blocked[clove.id];
      state.userRules = (state.userRules || []).filter((rule) => rule.clove !== clove.id);
      state.defaultRules = (state.defaultRules || []).filter((rule) => rule.clove !== clove.id);
      for (const [domain, target] of Object.entries(state.overrides || {})) {
        if (target === clove.id) delete state.overrides[domain];
      }

      if (wasActive || !manager.activeEntry()) {
        state.activeClove = state.cloves[0].id;
        const fallbackId = state.activeClove;
        let tabId = state.activeTab[fallbackId];
        if (!tabId || !manager.views.has(tabId)) {
          const tab = manager.createTab(fallbackId, null, { activate: false });
          tabId = tab.id;
          state.activeTab[fallbackId] = tabId;
        }
        manager.activateTab(tabId);
      }

      syncPackageRules();
      state.status = t('diente eliminado: {name}', { name: t(clove.name) });
      stateStore.saveState();
      pushState();
      return { ok: true };
    } catch (error) {
      state.status = t('no se pudo borrar diente: {error}', { error: t(error.message) });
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
    sendReview('export', t('Exportar {name}', { name: t(clove.name) }), [
      t('Diente: {name}', { name: t(clove.name) }),
      t('Pestañas: {count}', { count: bundle.tabs.length }),
      t('Reglas: {count}', { count: bundle.rules.length }),
      t('Overrides: {count}', { count: Object.keys(bundle.overrides).length }),
      t('Se guardará como un archivo cifrado .trenza.')
    ].join('\n'), {
      cloveId,
      input: { label: t('Contraseña (mínimo 8 caracteres)'), placeholder: '••••••••' }
    });
  });

  ipcMain.handle('trenza:requestImport', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: t('Importar Trenza'),
      filters: [{ name: t('Trenza cifrada'), extensions: ['trenza'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return;

    const file = result.filePaths[0];
    try {
      if (fs.statSync(file).size > 2 * 1024 * 1024) throw new Error(t('archivo demasiado grande'));
      const archive = fs.readFileSync(file);
      const header = JSON.parse(archive.toString('utf8'));
      if (!header || header.magic !== trenza.MAGIC) throw new Error(t('no es una Trenza'));
      sendReview('import', t('Importar Trenza'), [
        t('Archivo: {name}', { name: path.basename(file) }),
        t('Versión: {version}', { version: header.version }),
        t('Se fusionará con el estado actual del diente.')
      ].join('\n'), {
        archive,
        input: { label: t('Contraseña de la Trenza'), placeholder: '••••••••' }
      });
    } catch (error) {
      state.status = t('no se pudo importar: {error}', { error: t(error.message) });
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
      throw new Error(t('Lectura de DOM no permitida en este diente'));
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
      title: t('Instalar paquete .clove'),
      filters: [{ name: t('Paquete Garlic'), extensions: ['clove'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return;

    try {
      const inspection = packages.inspectFile(result.filePaths[0]);
      sendReview('package', t('Instalar {name}', { name: inspection.manifest.name || t('paquete') }), describePackage(inspection), {
        filePath: result.filePaths[0],
        blocked: inspection.errors.length > 0
      });
    } catch (error) {
      state.status = t('error al leer paquete: {error}', { error: t(error.message) });
      pushState();
    }
  });

  ipcMain.handle('key:requestAdd', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: t('Añadir clave pública Ed25519'),
      filters: [{ name: t('Clave PEM'), extensions: ['pem', 'pub'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return;

    try {
      const file = result.filePaths[0];
      const pem = fs.readFileSync(file, 'utf8');
      const info = packages.inspectKey(pem, path.basename(file));
      sendReview('key', t('Añadir clave de firma'), [
        t('Nombre: {name}', { name: info.name }),
        t('Id: {id}', { id: info.id }),
        t('Huella SHA-256: {fingerprint}', { fingerprint: info.fingerprint })
      ].join('\n'), { pem, name: info.name });
    } catch (error) {
      state.status = t('error al leer clave: {error}', { error: t(error.message) });
      pushState();
    }
  });

  ipcMain.handle('review:resolve', async (_event, token, accepted, passphrase) => {
    const review = pendingReviews.get(token);
    if (!review) return;
    pendingReviews.delete(token);

    if (!accepted || review.blocked) {
      state.status = review.blocked
        ? t('paquete rechazado: firma o archivos inválidos')
        : t(review.kind === 'export' || review.kind === 'import' ? 'Trenza cancelada' : 'instalación cancelada');
    } else if (review.kind === 'package') {
      try {
        const installed = packages.install(review.filePath);
        syncPackageRules();
        state.status = t('paquete instalado: {name}', { name: installed.name });
      } catch (error) {
        state.status = t('error al instalar: {error}', { error: t(error.message) });
      }
    } else if (review.kind === 'key') {
      packages.addKey(review.pem, review.name);
      state.status = t('clave añadida');
    } else if (review.kind === 'export') {
      try {
        const secret = String(passphrase || '');
        if (secret.length < trenza.MIN_PASSPHRASE) throw new Error(t('contraseña demasiado corta'));
        const result = await dialog.showSaveDialog(win, {
          title: t('Guardar Trenza'),
          defaultPath: `${review.cloveId}.trenza`,
          filters: [{ name: t('Trenza cifrada'), extensions: ['trenza'] }]
        });
        if (result.canceled || !result.filePath) {
          state.status = t('Trenza cancelada');
        } else {
          fs.writeFileSync(result.filePath, trenza.seal(trenza.buildBundle(state, review.cloveId), secret));
          state.status = t('Trenza guardada: {name}', { name: path.basename(result.filePath) });
        }
      } catch (error) {
        state.status = t('no se pudo exportar: {error}', { error: t(error.message) });
      }
    } else if (review.kind === 'import') {
      try {
        const payload = trenza.open(review.archive, passphrase);
        const summary = trenza.applyBundle(state, payload);
        syncPackageRules();
        state.status = t('Trenza importada en {clove}: {tabs} pestañas, {rules} reglas, {overrides} overrides', { clove: t(summary.cloveId), tabs: summary.tabsAdded, rules: summary.rulesAdded, overrides: summary.overridesAdded });
      } catch (error) {
        state.status = t('no se pudo importar: {error}', { error: t(error.message) });
      }
    }

    stateStore.saveState();
    pushState();
  });

  ipcMain.handle('package:remove', (_event, id) => {
    packages.remove(id);
    syncPackageRules();
    state.status = t('paquete eliminado: {id}', { id });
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
  setI18nLanguage(state.language);
  packages = createPackageManager(app.getPath('userData'));
  syncPackageRules();
  stateStore.saveState();
  registerCloveProtocol();
  registerIpc();
  createWindow();
});

nativeTheme.on('updated', () => {
  if (!state || state.theme !== 'system') return;
  if (manager) manager.setTheme('system');
  if (win && !win.isDestroyed()) win.setBackgroundColor(backgroundColorFor('system'));
  pushState();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  radioyt.stopServer();
});
