'use strict';

/* Explorador de archivos local.
 *
 * Toda la lógica de sistema de archivos vive en el proceso principal: la UI
 * solo recibe rutas absolutas ya resueltas y nunca obtiene acceso directo a fs.
 * La raíz es todo el equipo (unidades de Windows o '/' en Unix), tal como
 * pidió el usuario; el alcance está limitado por los permisos del proceso.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { t } = require('./i18n');

const MAX_ENTRIES = 2000;

// Solo se abren formatos que Electron puede mostrar. Los ejecutables y
// secuencias de comandos quedan fuera incluso si el usuario hace doble clic.
const OPENABLE = new Set([
  '.html', '.htm', '.xhtml', '.svg',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico', '.avif',
  '.pdf',
  '.mp4', '.webm', '.ogv', '.ogg', '.mov', '.m4v',
  '.txt', '.md', '.json', '.js', '.css', '.csv', '.log', '.xml',
  '.yml', '.yaml', '.ini', '.rtf', '.epub', '.m3u8'
]);

function roots() {
  const result = [];
  if (process.platform === 'win32') {
    for (let code = 65; code <= 90; code += 1) {
      const drive = `${String.fromCharCode(code)}:\\`;
      try {
        if (fs.statSync(drive).isDirectory()) result.push({ path: drive, name: drive, kind: 'drive' });
      } catch {}
    }
  } else {
    const root = path.parse(path.sep).root || '/';
    result.push({ path: root, name: root, kind: 'root' });
  }

  const home = os.homedir();
  if (home) result.push({ path: home, name: t('Inicio ({path})', { path: home }), kind: 'home' });
  return result;
}

function resolvePath(input) {
  const value = String(input == null ? '' : input).trim();
  if (!value) throw new Error(t('Ruta vacía'));
  if (!path.isAbsolute(value)) throw new Error(t('La ruta debe ser absoluta'));
  // Resuelve enlaces y '..' antes de tocar el sistema de archivos, de modo
  // que la ruta devuelta a la UI siempre es la real.
  return fs.realpathSync(value);
}

function describeEntry(name, full) {
  let stat;
  let link = false;
  try {
    stat = fs.statSync(full); // sigue enlaces simbólicos
  } catch {
    try {
      stat = fs.lstatSync(full);
    } catch {
      return { name, path: full, type: 'unknown', size: null, link: false };
    }
  }
  try {
    link = fs.lstatSync(full).isSymbolicLink();
  } catch {}
  return {
    name,
    path: full,
    type: stat.isDirectory() ? 'dir' : stat.isFile() ? 'file' : 'other',
    size: stat.isFile() ? stat.size : null,
    link
  };
}

function list(dirPath) {
  const target = resolvePath(dirPath);
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) throw new Error(t('La ruta no es una carpeta'));

  const entries = fs.readdirSync(target).map((name) => describeEntry(name, path.join(target, name)));
  entries.sort((a, b) => {
    if ((a.type === 'dir') !== (b.type === 'dir')) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });

  const parent = path.dirname(target);
  return {
    path: target,
    parent: parent === target ? null : parent,
    entries: entries.slice(0, MAX_ENTRIES),
    total: entries.length,
    truncated: entries.length > MAX_ENTRIES
  };
}

function isOpenable(fileName) {
  return OPENABLE.has(path.extname(String(fileName || '')).toLowerCase());
}

function fileForOpen(filePath) {
  const target = resolvePath(filePath);
  const stat = fs.statSync(target);
  if (!stat.isFile()) throw new Error(t('La ruta no es un archivo'));
  return {
    path: target,
    name: path.basename(target),
    size: stat.size,
    url: pathToFileURL(target).href
  };
}

function formatSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '';
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let amount = value / 1024;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  return `${amount >= 10 ? Math.round(amount) : amount.toFixed(1)} ${units[unit]}`;
}

module.exports = { roots, list, isOpenable, fileForOpen, formatSize, MAX_ENTRIES, OPENABLE };
