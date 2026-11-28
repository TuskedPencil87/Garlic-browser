'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('garlic', {
  getState: () => ipcRenderer.invoke('state:get'),
  activateClove: (id) => ipcRenderer.invoke('clove:activate', id),
  newTab: (cloveId, url) => ipcRenderer.invoke('tab:new', cloveId, url),
  closeTab: (id) => ipcRenderer.invoke('tab:close', id),
  activateTab: (id) => ipcRenderer.invoke('tab:activate', id),
  moveTab: (id, cloveId) => ipcRenderer.invoke('tab:move', id, cloveId),
  navigate: (url) => ipcRenderer.invoke('nav:to', url),
  back: () => ipcRenderer.invoke('nav:back'),
  forward: () => ipcRenderer.invoke('nav:forward'),
  reload: () => ipcRenderer.invoke('nav:reload'),
  fsPanel: (open) => ipcRenderer.invoke('fs:panel', open),
  overlay: (name, open) => ipcRenderer.invoke('ui:overlay', name, open),
  fsRoots: () => ipcRenderer.invoke('fs:roots'),
  fsList: (dirPath) => ipcRenderer.invoke('fs:list', dirPath),
  fsOpen: (filePath) => ipcRenderer.invoke('fs:open', filePath),
  peel: (level) => ipcRenderer.invoke('peel:set', level),
  classify: (url) => ipcRenderer.invoke('classify:get', url),
  setOverride: (domain, cloveId) => ipcRenderer.invoke('override:set', domain, cloveId),
  removeOverride: (domain) => ipcRenderer.invoke('override:remove', domain),
  addRule: (domain, cloveId) => ipcRenderer.invoke('rules:add', domain, cloveId),
  updateRule: (id, domain, cloveId) => ipcRenderer.invoke('rules:update', id, domain, cloveId),
  removeRule: (id) => ipcRenderer.invoke('rules:remove', id),
  resetRules: () => ipcRenderer.invoke('rules:reset'),
  createClove: (name) => ipcRenderer.invoke('clove:create', name),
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
  }
});
