'use strict';

// Bridge de cápsula. Solo se inyecta en paquetes con permiso read:dom y
// únicamente en los dientes declarados en su manifiesto. El proceso principal
// comprueba el permiso otra vez en cada llamada.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('garlicCapsule', Object.freeze({
  context: () => ipcRenderer.invoke('capsule:context'),
  readDom: (selector) => ipcRenderer.invoke('capsule:readDom', selector)
}));
