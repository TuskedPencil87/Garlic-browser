'use strict';

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { WebContentsView, BrowserView, session } = require('electron');
const { normalizeUrl } = require('./config');
const { classify } = require('./classification');
const { allows } = require('./permissions');
const peel = require('./peel');

const ViewClass = WebContentsView || BrowserView;
const NEWTAB_URL = pathToFileURL(path.join(__dirname, '..', 'ui', 'newtab.html')).href;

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
    this.capsuleSessions = new Set();
  }

  sessionFor(cloveId) {
    return session.fromPartition(`persist:clove-${cloveId}`);
  }

  policyFor(cloveId) {
    const clove = this.state.cloves.find((item) => item.id === cloveId);
    return clove ? clove.policy : {};
  }

  ensureCapsuleSession(capsuleId) {
    if (this.capsuleSessions.has(capsuleId)) return;
    this.capsuleSessions.add(capsuleId);

    const capsuleSession = session.fromPartition(`persist:capsule-${capsuleId}`);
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
    if (!entry || entry.view.webContents.isDestroyed()) return;
    entry.view.setBounds({ ...this.geometry });
  }

  detachActive() {
    if (!this.attachedId) return;
    const entry = this.views.get(this.attachedId);
    if (entry) {
      try {
        this.detach(entry.view);
      } catch {}
    }
    this.attachedId = null;
  }

  activeEntry() {
    return this.attachedId ? this.views.get(this.attachedId) || null : null;
  }

  entryForWebContents(webContentsId) {
    for (const entry of this.views.values()) {
      if (entry.view.webContents.id === webContentsId) return entry;
    }
    return null;
  }

  createTab(cloveId, url = null, options = {}) {
    const id = `t${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
    const targetUrl = url ? normalizeUrl(url) : NEWTAB_URL;
    const capsule = /^clove:\/\/([^/]+)/i.exec(targetUrl);
    const capsuleId = capsule ? capsule[1].toLowerCase() : null;
    let usedSession = this.sessionFor(cloveId);
    if (capsule) {
      usedSession = session.fromPartition(`persist:capsule-${capsuleId}`);
      this.ensureCapsuleSession(capsuleId);
    }

    // Una cápsula solo ejecuta scripts si su manifiesto declara read:dom
    // en este diente. El bridge se inyecta únicamente en ese caso.
    const pkg = capsule ? this.packageProvider(capsuleId) : null;
    const canReadDom = allows(pkg, 'read:dom', cloveId);

    const policy = this.policyFor(cloveId);
    const initialPeel = peel.clamp(Number.isInteger(options.peelLevel) ? options.peelLevel : policy.peelOnLoad || 0);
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

    const tab = {
      id,
      cloveId,
      url: targetUrl,
      title: options.title || 'Nueva pestaña',
      peelLevel: initialPeel,
      peelKeys: [],
      peelApplied: []
    };

    this.views.set(id, { view, tab });
    this.state.tabs[cloveId].push(tab);

    view.webContents.on('did-start-navigation', () => {
      tab.peelKeys = [];
      tab.peelApplied = [];
    });

    view.webContents.on('did-finish-load', () => {
      this.applyPeel(id, tab.peelLevel, false);
      this.save();
      this.onChange();
    });

    view.webContents.on('did-navigate', (_event, navigatedUrl) => {
      tab.url = navigatedUrl;
      this.save();
      this.onChange();
    });

    view.webContents.on('page-title-updated', (_event, title) => {
      tab.title = title || tab.url;
      this.save();
      this.onChange();
    });

    const maybeMoveForUrl = (event, navigatedUrl) => {
      if (!/^https?:/i.test(navigatedUrl)) return;
      const result = classify(navigatedUrl, this.state);
      if (result.clove !== tab.cloveId && this.state.cloves.some((clove) => clove.id === result.clove)) {
        event.preventDefault();
        this.moveTabToClove(id, result.clove, navigatedUrl);
        this.state.status = `${result.reason} · movida a ${result.clove}`;
        this.save();
        this.onChange();
      }
    };

    view.webContents.on('will-navigate', maybeMoveForUrl);
    view.webContents.on('will-redirect', (event, navigatedUrl) => {
      if (!/^https?:/i.test(navigatedUrl)) return;
      const result = classify(navigatedUrl, this.state);
      if (result.clove !== tab.cloveId && this.state.cloves.some((clove) => clove.id === result.clove)) {
        event.preventDefault();
        this.moveTabToClove(id, result.clove, navigatedUrl);
        this.state.status = `${result.reason} · movida a ${result.clove}`;
        this.save();
        this.onChange();
      }
    });

    view.webContents.setWindowOpenHandler(({ url: target }) => {
      const result = classify(target, this.state);
      this.createTab(result.clove, target);
      this.state.status = result.reason;
      this.save();
      this.onChange();
      return { action: 'deny' };
    });

    view.webContents.loadURL(targetUrl);
    if (options.activate !== false) this.activateTab(id);
    return tab;
  }

  activateTab(id) {
    const entry = this.views.get(id);
    if (!entry) return;

    if (this.attachedId && this.attachedId !== id) this.detachActive();

    this.state.activeTab[entry.tab.cloveId] = id;
    this.state.activeClove = entry.tab.cloveId;
    this.attach(entry.view);
    this.attachedId = id;
    this.layout();

    this.save();
    this.onChange();
  }

  closeTab(id) {
    const entry = this.views.get(id);
    if (!entry) return;

    const cloveId = entry.tab.cloveId;
    if (this.attachedId === id) this.detachActive();

    try {
      entry.view.webContents.close();
    } catch {}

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

  moveTabToClove(id, cloveId, urlOverride = null) {
    const entry = this.views.get(id);
    if (!entry || entry.tab.cloveId === cloveId) return null;

    const url = urlOverride ? normalizeUrl(urlOverride) : entry.tab.url;
    const peelLevel = entry.tab.peelLevel;
    this.closeTab(id);
    const tab = this.createTab(cloveId, url, { peelLevel });
    this.state.status = `pestaña movida a ${cloveId}`;
    this.save();
    this.onChange();
    return tab;
  }

  loadURL(id, url) {
    const entry = this.views.get(id);
    if (!entry) return;
    entry.tab.url = normalizeUrl(url);
    entry.view.webContents.loadURL(entry.tab.url);
    this.save();
  }

  navigation(method) {
    const entry = this.activeEntry();
    if (!entry) return;

    const wc = entry.view.webContents;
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

    const wc = entry.view.webContents;
    const safeLevel = peel.clamp(level);
    const wanted = [];
    for (let n = 1; n <= safeLevel; n += 1) wanted.push(peel.keyFor(id, n));
    if (safeLevel >= 2) wanted.push(peel.keyFor(id, 'clove'));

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
