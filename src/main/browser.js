'use strict';

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { WebContentsView, BrowserView, session, nativeTheme } = require('electron');
const { normalizeUrl, localizeDoomUrl, doomUrlFromSearchUrl } = require('./config');
const { classify } = require('./classification');
const { allows } = require('./permissions');
const peel = require('./peel');
const { t } = require('./i18n');

const NEWTAB_I18N_KEYS = [
  'Nueva pestaña',
  'Lo esencial, sin envoltorio.',
  'Buscar en DuckDuckGo',
  'Buscar',
  'Escribe un término para buscar, o una dirección para navegar.',
  'Ir a DuckDuckGo'
];

const ViewClass = WebContentsView || BrowserView;
const NEWTAB_URL = pathToFileURL(path.join(__dirname, '..', 'ui', 'newtab.html')).href;
// Mantiene viva la pestaña actual y la anterior para cambios rápidos. El resto
// se duerme: cada vista es un renderizador completo de Electron.
const MAX_LIVE_VIEWS = 2;

class BrowserManager {
  constructor(win, state, save) {
    this.win = win;
    this.state = state;
    this.save = save;
    this.views = new Map();
    this.geometry = { x: 176, y: 48, width: 100, height: 100 };
    this.attachedId = null;
    this.onChange = () => {};
    this.peelCssProvider = () => '';
    this.packageProvider = () => null;
    this.pagePreload = null;
    this.capsulePreload = null;
    this.cloveProtocolHandler = null;
    this.downloadSessionHook = () => {};
    this.capsuleSessions = new Set();
    this.liveCounter = 0;
    this.theme = 'light';
    this.language = 'en';
  }

  sessionFor(cloveId) {
    const cloveSession = session.fromPartition(`persist:clove-${cloveId}`);
    this.downloadSessionHook(cloveSession);
    return cloveSession;
  }

  policyFor(cloveId) {
    const clove = this.state.cloves.find((item) => item.id === cloveId);
    return clove ? clove.policy : {};
  }

  ensureCapsuleSession(capsuleId) {
    if (this.capsuleSessions.has(capsuleId)) return;
    this.capsuleSessions.add(capsuleId);

    const capsuleSession = session.fromPartition(`persist:capsule-${capsuleId}`);
    this.downloadSessionHook(capsuleSession);
    // El protocolo clove: hay que registrarlo también en la sesión aislada;
    // el registro global solo afecta a defaultSession.
    if (this.cloveProtocolHandler
      && typeof capsuleSession.protocol.isProtocolRegistered === 'function'
      && !capsuleSession.protocol.isProtocolRegistered('clove')) {
      capsuleSession.protocol.registerFileProtocol('clove', this.cloveProtocolHandler);
    }
    capsuleSession.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
      if (/^(clove:|data:|about:)/i.test(details.url)) return callback({});
      const pkg = this.packageProvider(capsuleId);
      if (pkg && pkg.permissions.includes('network')) return callback({});
      callback({ cancel: true });
    });
  }

  setGeometry(geometry) {
    this.geometry = geometry;
    this.layout();
  }

  attach(view) {
    if (this.win.contentView && typeof this.win.contentView.addChildView === 'function') {
      this.win.contentView.addChildView(view);
    } else {
      this.win.addBrowserView(view);
    }
  }

  detach(view) {
    if (this.win.contentView && typeof this.win.contentView.removeChildView === 'function') {
      this.win.contentView.removeChildView(view);
    } else {
      this.win.removeBrowserView(view);
    }
  }

  layout() {
    if (!this.attachedId) return;
    const entry = this.views.get(this.attachedId);
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) return;
    entry.view.setBounds({ ...this.geometry });
  }

  hibernateEntry(entry) {
    const view = entry.view;
    entry.view = null;
    entry.tab.peelKeys = [];
    entry.tab.peelApplied = [];
    if (!view) return;

    const wc = view.webContents;
    if (!wc || wc.isDestroyed()) return;

    // Conserva la última dirección real antes de apagar el renderizador.
    // `about:blank` se ignora para no perder la URL original de una pestaña
    // que aún no había terminado de cargar.
    try {
      const currentUrl = wc.getURL();
      if (currentUrl && !/^about:blank$/i.test(currentUrl)) entry.tab.url = currentUrl;
      const title = wc.getTitle();
      if (title) entry.tab.title = title;
    } catch {}

    // Guarda el historial de la pestaña para que atrás/adelante siga
    // funcionando cuando se vuelva a despertar.
    if (wc.navigationHistory && typeof wc.navigationHistory.getAllEntries === 'function') {
      try {
        const entries = wc.navigationHistory.getAllEntries();
        if (entries && entries.length) {
          entry.history = {
            entries,
            index: wc.navigationHistory.getActiveIndex()
          };
        }
      } catch {}
    }

    try {
      wc.close();
    } catch {}
  }

  touch(entry) {
    entry.lastActive = ++this.liveCounter;
  }

  detachActive(hibernate = false) {
    if (!this.attachedId) return;
    const id = this.attachedId;
    const entry = this.views.get(id);
    this.attachedId = null;
    if (!entry || !entry.view) return;
    try {
      this.detach(entry.view);
    } catch {}
    if (hibernate) this.hibernateEntry(entry);
  }

  enforceViewLimit(keepId = null) {
    const live = [];
    for (const [id, entry] of this.views) {
      if (!entry.view || entry.view.webContents.isDestroyed()) continue;
      live.push([id, entry]);
    }
    let excess = live.length - MAX_LIVE_VIEWS;
    if (excess <= 0) return;

    live.sort((a, b) => (a[1].lastActive || 0) - (b[1].lastActive || 0));
    for (const [id, entry] of live) {
      if (excess <= 0) break;
      if (id === keepId || id === this.attachedId) continue;
      this.hibernateEntry(entry);
      excess -= 1;
    }
  }

  activeEntry() {
    return this.attachedId ? this.views.get(this.attachedId) || null : null;
  }

  entryForWebContents(webContentsId) {
    for (const entry of this.views.values()) {
      if (!entry.view || entry.view.webContents.isDestroyed()) continue;
      if (entry.view.webContents.id === webContentsId) return entry;
    }
    return null;
  }

  isNewTab(entry) {
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) return false;
    return entry.view.webContents.getURL() === NEWTAB_URL || entry.tab.url === NEWTAB_URL;
  }

  resolvedTheme() {
    if (this.theme === 'system') return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    return this.theme === 'dark' || this.theme === 'sepia' ? this.theme : 'light';
  }

  applyThemeToEntry(entry) {
    if (!this.isNewTab(entry)) return;
    const theme = this.resolvedTheme();
    entry.view.webContents.executeJavaScript(
      `document.documentElement.dataset.theme = ${JSON.stringify(theme)};`
    ).catch(() => {});
  }

  applyTranslationsToEntry(entry) {
    if (!this.isNewTab(entry)) return;
    const strings = {};
    for (const key of NEWTAB_I18N_KEYS) strings[key] = t(key);
    const script = `(() => {
      const strings = ${JSON.stringify(strings)};
      document.documentElement.lang = ${JSON.stringify(this.language)};
      document.title = strings['Nueva pestaña'];
      document.querySelectorAll('[data-i18n]').forEach((node) => {
        const value = strings[node.dataset.i18n];
        if (value !== undefined) node.textContent = value;
      });
      document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
        const value = strings[node.dataset.i18nPlaceholder];
        if (value !== undefined) node.placeholder = value;
      });
    })();`;
    entry.view.webContents.executeJavaScript(script).catch(() => {});
  }

  setTheme(theme) {
    this.theme = theme === 'dark' || theme === 'sepia' || theme === 'system' ? theme : 'light';
    for (const entry of this.views.values()) this.applyThemeToEntry(entry);
  }

  setLanguage(language) {
    this.language = language === 'es' ? 'es' : 'en';
    for (const entry of this.views.values()) this.applyTranslationsToEntry(entry);
  }

  buildView(entry) {
    const tab = entry.tab;
    const previousHistory = entry.history;
    entry.history = null;
    const id = tab.id;
    const targetUrl = tab.url || NEWTAB_URL;
    const capsule = /^clove:\/\/([^/]+)/i.exec(targetUrl);
    const capsuleId = capsule ? capsule[1].toLowerCase() : null;
    let usedSession = this.sessionFor(tab.cloveId);
    if (capsule) {
      usedSession = session.fromPartition(`persist:capsule-${capsuleId}`);
      this.ensureCapsuleSession(capsuleId);
    }

    // Una cápsula solo ejecuta scripts si su manifiesto declara read:dom
    // en este diente. El bridge se inyecta únicamente en ese caso.
    // `doom` es una cápsula integrada en el propio navegador.
    const pkg = capsule ? this.packageProvider(capsuleId) : null;
    const canReadDom = capsuleId === 'doom' || allows(pkg, 'read:dom', tab.cloveId);

    const initialPeel = peel.clamp(Number.isInteger(tab.peelLevel) ? tab.peelLevel : 0);
    const peelSource = peel.preloadScript().replace('__GARLIC_INITIAL_LEVEL__', String(initialPeel));
    const argumentsForView = [
      `--garlic-peel-script=${Buffer.from(peelSource, 'utf8').toString('base64')}`
    ];
    if (canReadDom) argumentsForView.push('--garlic-capsule-bridge');

    const view = new ViewClass({
      webPreferences: {
        session: usedSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        javascript: capsule ? canReadDom : true,
        preload: this.pagePreload || null,
        additionalArguments: argumentsForView
      }
    });

    const wc = view.webContents;
    // Una vista antigua puede seguir emitiendo eventos durante su cierre.
    // Solo la vista que sigue registrada en la pestaña puede modificar su estado.
    const isLive = () => {
      if (wc.isDestroyed()) return false;
      const entry = this.views.get(id);
      return Boolean(entry && entry.view === view);
    };

    wc.on('did-start-navigation', () => {
      if (!isLive()) return;
      tab.peelKeys = [];
      tab.peelApplied = [];
    });

    wc.on('did-finish-load', () => {
      if (!isLive()) return;
      this.applyPeel(id, tab.peelLevel, false);
      this.applyThemeToEntry(entry);
      this.applyTranslationsToEntry(entry);
      this.save();
      this.onChange();
    });

    wc.on('did-navigate', (_event, navigatedUrl) => {
      if (!isLive()) return;
      tab.url = navigatedUrl;
      this.save();
      this.onChange();
    });

    wc.on('did-navigate-in-page', (_event, navigatedUrl, isMainFrame) => {
      if (!isLive() || isMainFrame === false) return;
      tab.url = navigatedUrl;
      this.save();
      this.onChange();
    });

    wc.on('page-title-updated', (_event, title) => {
      if (!isLive()) return;
      tab.title = title || tab.url;
      this.save();
      this.onChange();
    });

    const maybeMoveForUrl = (event, navigatedUrl) => {
      if (!isLive()) return;
      const doomTarget = doomUrlFromSearchUrl(navigatedUrl, this.state.language);
      if (doomTarget) {
        event.preventDefault();
        entry.tab.url = doomTarget;
        wc.loadURL(doomTarget);
        this.save();
        this.onChange();
        return;
      }
      if (!/^https?:/i.test(navigatedUrl)) return;
      const result = classify(navigatedUrl, this.state);
      if (result.clove !== tab.cloveId && this.state.cloves.some((clove) => clove.id === result.clove)) {
        event.preventDefault();
        this.moveTabToClove(id, result.clove, navigatedUrl);
        this.state.status = t('{reason} · movida a {clove}', { reason: result.reason, clove: t(result.clove) });
        this.save();
        this.onChange();
      }
    };

    wc.on('will-navigate', maybeMoveForUrl);
    wc.on('will-redirect', maybeMoveForUrl);

    wc.setWindowOpenHandler(({ url: target }) => {
      if (!isLive()) return { action: 'deny' };
      const result = classify(target, this.state);
      this.createTab(result.clove, target);
      this.state.status = result.reason;
      this.save();
      this.onChange();
      return { action: 'deny' };
    });

    const canRestoreHistory = previousHistory
      && Array.isArray(previousHistory.entries)
      && previousHistory.entries.length
      && wc.navigationHistory
      && typeof wc.navigationHistory.restore === 'function';

    if (canRestoreHistory) {
      wc.navigationHistory.restore(previousHistory).catch(() => {
        if (!wc.isDestroyed()) wc.loadURL(targetUrl);
      });
    } else {
      wc.loadURL(targetUrl);
    }
    return view;
  }

  ensureView(id) {
    const entry = this.views.get(id);
    if (!entry) return null;
    if (entry.view && !entry.view.webContents.isDestroyed()) return entry.view;

    entry.view = null;
    entry.tab.peelKeys = [];
    entry.tab.peelApplied = [];
    entry.view = this.buildView(entry);
    this.touch(entry);
    return entry.view;
  }

  createTab(cloveId, url = null, options = {}) {
    const id = `t${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
    const targetUrl = url ? localizeDoomUrl(normalizeUrl(url), this.state.language) : NEWTAB_URL;
    const policy = this.policyFor(cloveId);
    const initialPeel = peel.clamp(Number.isInteger(options.peelLevel) ? options.peelLevel : policy.peelOnLoad || 0);

    const tab = {
      id,
      cloveId,
      url: targetUrl,
      title: options.title || t('Nueva pestaña'),
      peelLevel: initialPeel,
      peelKeys: [],
      peelApplied: []
    };

    // La pestaña nace dormida: no crea un renderizador hasta que se activa.
    // Esto evita tener una página viva por cada pestaña restaurada.
    this.views.set(id, { view: null, tab });
    if (!this.state.tabs[cloveId]) this.state.tabs[cloveId] = [];
    this.state.tabs[cloveId].push(tab);

    if (options.activate !== false) this.activateTab(id);
    return tab;
  }

  activateTab(id) {
    const entry = this.views.get(id);
    if (!entry) return;

    const cloveId = entry.tab.cloveId;
    const hasLiveView = entry.view && !entry.view.webContents.isDestroyed();
    if (this.attachedId !== id || !hasLiveView) {
      if (this.attachedId) this.detachActive();
      this.ensureView(id);
      const current = this.views.get(id);
      if (current && current.view) {
        this.attach(current.view);
        this.attachedId = id;
      }
    }

    this.touch(entry);
    this.state.activeTab[cloveId] = id;
    this.state.activeClove = cloveId;
    if (this.attachedId === id) this.layout();
    this.enforceViewLimit(id);

    this.save();
    this.onChange();
  }

  closeTab(id) {
    const entry = this.views.get(id);
    if (!entry) return;

    const cloveId = entry.tab.cloveId;
    if (this.attachedId === id) this.detachActive();
    if (entry.view) this.hibernateEntry(entry);

    this.views.delete(id);
    this.state.tabs[cloveId] = this.state.tabs[cloveId].filter((tab) => tab.id !== id);

    if (this.state.activeTab[cloveId] === id) {
      const remaining = this.state.tabs[cloveId];
      this.state.activeTab[cloveId] = remaining.length ? remaining[remaining.length - 1].id : null;
    }

    const nextId = this.state.activeTab[cloveId];
    if (nextId && this.views.has(nextId)) this.activateTab(nextId);

    this.save();
    this.onChange();
  }

  closeCloveTabs(cloveId) {
    for (const [id, entry] of [...this.views]) {
      if (!entry || entry.tab.cloveId !== cloveId) continue;
      if (this.attachedId === id) this.detachActive();
      if (entry.view) this.hibernateEntry(entry);
      this.views.delete(id);
    }
  }

  moveTabToClove(id, cloveId, urlOverride = null) {
    const entry = this.views.get(id);
    if (!entry || entry.tab.cloveId === cloveId) return null;

    const url = urlOverride ? localizeDoomUrl(normalizeUrl(urlOverride), this.state.language) : entry.tab.url;
    const peelLevel = entry.tab.peelLevel;
    this.closeTab(id);
    const tab = this.createTab(cloveId, url, { peelLevel });
    this.state.status = t('pestaña movida a {clove}', { clove: t(cloveId) });
    this.save();
    this.onChange();
    return tab;
  }

  loadURL(id, url) {
    const entry = this.views.get(id);
    if (!entry) return;
    entry.tab.url = localizeDoomUrl(normalizeUrl(url), this.state.language);
    const view = this.ensureView(id);
    if (!view) return;
    view.webContents.loadURL(entry.tab.url);
    this.save();
  }

  navigation(method) {
    const entry = this.activeEntry();
    if (!entry) return;

    const view = this.ensureView(entry.tab.id);
    if (!view) return;
    const wc = view.webContents;
    try {
      if (method === 'back') {
        if (wc.navigationHistory && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
        else if (wc.canGoBack()) wc.goBack();
      }
      if (method === 'forward') {
        if (wc.navigationHistory && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
        else if (wc.canGoForward()) wc.goForward();
      }
      if (method === 'reload') wc.reload();
    } catch {}
  }

  setPeelLayer(wc, key, css) {
    if (wc.isDestroyed()) return;
    const escapedKey = JSON.stringify(key);
    const escapedCss = JSON.stringify(css);
    const script = `(()=>{const s=document.getElementById(${escapedKey})||document.createElement('style');`
      + `s.id=${escapedKey};s.textContent=${escapedCss};`
      + `(document.head||document.documentElement).appendChild(s);})()`;
    wc.executeJavaScript(script).catch(() => {});
  }

  removePeelLayer(wc, key) {
    if (wc.isDestroyed()) return;
    const script = `(()=>{const s=document.getElementById(${JSON.stringify(key)});if(s)s.remove();})()`;
    wc.executeJavaScript(script).catch(() => {});
  }

  applyPeel(id, level, notify = true) {
    const entry = this.views.get(id);
    if (!entry) return;

    const safeLevel = peel.clamp(level);
    const wanted = [];
    for (let n = 1; n <= safeLevel; n += 1) wanted.push(peel.keyFor(id, n));
    if (safeLevel >= 2) wanted.push(peel.keyFor(id, 'clove'));

    entry.tab.peelKeys = wanted;
    entry.tab.peelLevel = safeLevel;

    // La pestaña dormida conserva el nivel; las capas se aplicarán al
    // despertarla, sin mantener vivo un renderizador solo por el pelado.
    if (!entry.view || entry.view.webContents.isDestroyed()) {
      entry.tab.peelApplied = [];
      if (notify) {
        this.save();
        this.onChange();
      }
      return;
    }

    const wc = entry.view.webContents;

    // Quitar solo las capas que ya no corresponden: cada nivel es reversible.
    const applied = entry.tab.peelApplied || [];
    for (const key of applied) {
      if (wanted.includes(key)) continue;
      this.removePeelLayer(wc, key);
    }
    const stillApplied = applied.filter((key) => wanted.includes(key));

    for (let n = 1; n <= safeLevel; n += 1) {
      const key = peel.keyFor(id, n);
      if (stillApplied.includes(key)) continue;
      this.setPeelLayer(wc, key, peel.cssFor(n));
      stillApplied.push(key);
    }
    if (safeLevel >= 2) {
      const key = peel.keyFor(id, 'clove');
      const extra = String(this.peelCssProvider(entry.tab.cloveId) || '').trim();
      if (extra && !stillApplied.includes(key)) {
        this.setPeelLayer(wc, key, extra);
        stillApplied.push(key);
      }
    }

    entry.tab.peelKeys = wanted;
    entry.tab.peelApplied = stillApplied;
    entry.tab.peelLevel = safeLevel;
    if (!wc.isDestroyed()) {
      wc.executeJavaScript(`window.__garlicSetPeel && window.__garlicSetPeel(${safeLevel})`).catch(() => {});
    }
    if (notify) {
      this.save();
      this.onChange();
    }
  }
}

module.exports = BrowserManager;
