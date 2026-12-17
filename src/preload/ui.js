'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('garlic', {
  getState: () => ipcRenderer.invoke('state:get'),
  setTheme: (theme) => ipcRenderer.invoke('theme:set', theme),
  setLanguage: (language) => ipcRenderer.invoke('language:set', language),
  t: (text, vars) => ipcRenderer.sendSync('i18n:t', text, vars || {}),
  openMenu: (anchor) => ipcRenderer.invoke('menu:open', anchor),
  activateClove: (id) => ipcRenderer.invoke('clove:activate', id),
  newTab: (cloveId, url) => ipcRenderer.invoke('tab:new', cloveId, url),
  closeTab: (id) => ipcRenderer.invoke('tab:close', id),
  activateTab: (id) => ipcRenderer.invoke('tab:activate', id),
  moveTab: (id, cloveId) => ipcRenderer.invoke('tab:move', id, cloveId),
  addPageToClove: (cloveId) => ipcRenderer.invoke('page:addToClove', cloveId),
  navigate: (url) => ipcRenderer.invoke('nav:to', url),
  back: () => ipcRenderer.invoke('nav:back'),
  forward: () => ipcRenderer.invoke('nav:forward'),
  reload: () => ipcRenderer.invoke('nav:reload'),
  fsPanel: (open) => ipcRenderer.invoke('fs:panel', open),
  overlay: (name, open) => ipcRenderer.invoke('ui:overlay', name, open),
  fsRoots: () => ipcRenderer.invoke('fs:roots'),
  fsList: (dirPath) => ipcRenderer.invoke('fs:list', dirPath),
  fsOpen: (filePath) => ipcRenderer.invoke('fs:open', filePath),
  toggleRail: () => ipcRenderer.invoke('rail:toggle'),
  downloadsPanel: (open) => ipcRenderer.invoke('downloads:panel', open),
  downloadsChooseDir: () => ipcRenderer.invoke('downloads:chooseDir'),
  downloadsOpen: (id) => ipcRenderer.invoke('downloads:open', id),
  downloadsShow: (id) => ipcRenderer.invoke('downloads:show', id),
  downloadsCancel: (id) => ipcRenderer.invoke('downloads:cancel', id),
  downloadsTogglePause: (id) => ipcRenderer.invoke('downloads:togglePause', id),
  downloadsRetry: (id) => ipcRenderer.invoke('downloads:retry', id),
  downloadsRemove: (id) => ipcRenderer.invoke('downloads:remove', id),
  downloadsClear: () => ipcRenderer.invoke('downloads:clear'),
  radioytStatus: () => ipcRenderer.invoke('radioyt:status'),
  radioytStart: () => ipcRenderer.invoke('radioyt:start'),
  radioytInfo: (id) => ipcRenderer.invoke('radioyt:info', id),
  radioytSearch: (query, limit) => ipcRenderer.invoke('radioyt:search', query, limit),
  peel: (level) => ipcRenderer.invoke('peel:set', level),
  classify: (url) => ipcRenderer.invoke('classify:get', url),
  setOverride: (domain, cloveId) => ipcRenderer.invoke('override:set', domain, cloveId),
  removeOverride: (domain) => ipcRenderer.invoke('override:remove', domain),
  addRule: (domain, cloveId) => ipcRenderer.invoke('rules:add', domain, cloveId),
  updateRule: (id, domain, cloveId) => ipcRenderer.invoke('rules:update', id, domain, cloveId),
  removeRule: (id) => ipcRenderer.invoke('rules:remove', id),
  resetRules: () => ipcRenderer.invoke('rules:reset'),
  createClove: (name) => ipcRenderer.invoke('clove:create', name),
  removeClove: (id) => ipcRenderer.invoke('clove:remove', id),
  requestExport: () => ipcRenderer.invoke('trenza:requestExport'),
  requestImport: () => ipcRenderer.invoke('trenza:requestImport'),
  requestInstall: () => ipcRenderer.invoke('package:requestInstall'),
  requestKey: () => ipcRenderer.invoke('key:requestAdd'),
  resolveReview: (token, accepted, passphrase) => ipcRenderer.invoke('review:resolve', token, accepted, passphrase),
  removePackage: (id) => ipcRenderer.invoke('package:remove', id),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  onState: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('state:update', listener);
    return () => ipcRenderer.removeListener('state:update', listener);
  },
  onReview: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('review:open', listener);
    return () => ipcRenderer.removeListener('review:open', listener);
  },
  onDownloadsToggle: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('downloads:toggle', listener);
    return () => ipcRenderer.removeListener('downloads:toggle', listener);
  },
  onRailToggle: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('rail:toggle', listener);
    return () => ipcRenderer.removeListener('rail:toggle', listener);
  },
  onMenuAction: (callback) => {
    const listener = (_event, action) => callback(action);
    ipcRenderer.on('menu:action', listener);
    return () => ipcRenderer.removeListener('menu:action', listener);
  }
});
