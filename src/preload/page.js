'use strict';

/* Preload común para las vistas de contenido.
 *
 * El DOM se comparte entre el mundo aislado del preload y el mundo principal,
 * así que insertar un <script> inline ejecuta el código en la página antes de
 * cualquier script propio. Eso permite limitar temporizadores y medios desde
 * el primer instante y, al bajar de nivel, volver a habilitarlos sin recargar.
 *
 * El código se recibe codificado en additionalArguments para que el preload
 * funcione también con sandbox: true (donde no se pueden requerir módulos
 * locales). Solo se usa el módulo `electron`, permitido en ese entorno.
 */

const { contextBridge, ipcRenderer } = require('electron');

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function inject(source) {
  try {
    const script = document.createElement('script');
    script.textContent = source;
    (document.head || document.documentElement || document).appendChild(script);
    script.remove();
  } catch (_) {
    // El proceso principal aplica las capas CSS aunque falle la inyección.
  }
}

const scriptArg = process.argv.find((arg) => arg.startsWith('--garlic-peel-script='));
if (scriptArg) inject(decodeBase64(scriptArg.slice('--garlic-peel-script='.length)));

// El bridge de cápsula solo se activa cuando el proceso principal lo autoriza.
if (process.argv.includes('--garlic-capsule-bridge')) {
  contextBridge.exposeInMainWorld('garlicCapsule', Object.freeze({
    context: () => ipcRenderer.invoke('capsule:context'),
    readDom: (selector) => ipcRenderer.invoke('capsule:readDom', selector)
  }));
}
