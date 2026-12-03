'use strict';

/* Gestor de descargas.
 *
 * El proceso principal intercepta `will-download` en cada sesión, elige una
 * ruta segura dentro de la carpeta configurada y mantiene un historial corto
 * en el estado persistido. La interfaz solo ve registros y rutas absolutas;
 * nunca recibe acceso directo a fs ni a los objetos DownloadItem.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, dialog, shell } = require('electron');

const MAX_RECORDS = 100;
const STATUSES = new Set(['downloading', 'paused', 'completed', 'cancelled', 'interrupted']);

function safeFileName(raw) {
  let name = String(raw == null ? '' : raw).replace(/\\/g, '/').split('/').pop().trim();
  name = name.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').replace(/\s+/g, ' ');
  if (!name || name === '.' || name === '..') name = 'descarga';
  if (name.length > 180) {
    const extension = path.extname(name).slice(0, 20);
    const stem = path.basename(name, extension).slice(0, 180 - extension.length) || 'descarga';
    name = `${stem}${extension}`;
  }
  return name;
}

function safeBytes(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
}

function normalizeDownload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const file = typeof raw.file === 'string' ? raw.file.trim() : '';
  if (!id || !file || !path.isAbsolute(file)) return null;

  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 180) : path.basename(file),
    file,
    url: typeof raw.url === 'string' ? raw.url.slice(0, 4000) : '',
    cloveId: typeof raw.cloveId === 'string' ? raw.cloveId : '',
    status: STATUSES.has(raw.status) ? raw.status : 'completed',
    totalBytes: safeBytes(raw.totalBytes),
    receivedBytes: safeBytes(raw.receivedBytes),
    startedAt: Number.isFinite(Number(raw.startedAt)) ? Number(raw.startedAt) : Date.now(),
    finishedAt: Number.isFinite(Number(raw.finishedAt)) && Number(raw.finishedAt) > 0 ? Number(raw.finishedAt) : null
  };
}

function resolveDownloadPath(root, fileName, reserved = new Set()) {
  const base = path.resolve(root);
  const clean = safeFileName(fileName);
  const extension = path.extname(clean);
  const stem = path.basename(clean, extension) || 'descarga';
  const candidate = (suffix) => {
    if (!suffix) return path.join(base, clean);
    const maxStem = Math.max(1, 180 - suffix.length - extension.length);
    return path.join(base, `${stem.slice(0, maxStem)}${suffix}${extension}`);
  };

  let target = candidate('');
  let counter = 1;
  while (fs.existsSync(target) || reserved.has(path.resolve(target))) {
    target = candidate(` (${counter})`);
    counter += 1;
  }
  return target;
}

function statusFromItem(item, done = false) {
  let value = '';
  try {
    value = typeof item.getState === 'function' ? item.getState() : '';
  } catch {}
  if (value === 'completed' || value === 'cancelled' || value === 'interrupted') return value;
  if (done) return 'interrupted';
  let paused = false;
  try {
    paused = typeof item.isPaused === 'function' ? item.isPaused() : false;
  } catch {}
  return paused ? 'paused' : 'downloading';
}

class DownloadManager {
  constructor(options = {}) {
    this.state = options.state || { downloads: [] };
    this.save = options.save || (() => {});
    this.notify = options.notify || (() => {});
    this.getWindow = options.getWindow || (() => null);
    this.cloveForWebContents = options.cloveForWebContents || (() => '');
    this.sessions = new WeakSet();
    this.active = new Map();
    this.reserved = new Set();
  }

  records() {
    if (!Array.isArray(this.state.downloads)) this.state.downloads = [];
    return this.state.downloads;
  }

  find(id) {
    return this.records().find((record) => record && record.id === id) || null;
  }

  defaultDir() {
    try {
      return app.getPath('downloads');
    } catch {
      return os.homedir();
    }
  }

  root() {
    const configured = typeof this.state.downloadDir === 'string' ? this.state.downloadDir.trim() : '';
    if (configured) {
      try {
        if (fs.statSync(configured).isDirectory()) return fs.realpathSync(configured);
      } catch {}
    }
    const fallback = this.defaultDir();
    try {
      fs.mkdirSync(fallback, { recursive: true });
    } catch {}
    return fallback;
  }

  setupSession(targetSession) {
    if (!targetSession || (typeof targetSession !== 'object' && typeof targetSession !== 'function')) return;
    if (typeof targetSession.on !== 'function' || this.sessions.has(targetSession)) return;
    this.sessions.add(targetSession);
    targetSession.on('will-download', (event, item, webContents) => {
      this.start(event, item, webContents);
    });
  }

  start(event, item, webContents) {
    let savePath = '';
    try {
      savePath = resolveDownloadPath(this.root(), item.getFilename(), this.reserved);
      item.setSavePath(savePath);
    } catch (error) {
      event.preventDefault();
      this.state.status = `descarga cancelada: ${error.message}`;
      this.notify();
      return;
    }

    const id = `d${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
    const cloveId = this.cloveForWebContents(webContents && webContents.id);
    const record = normalizeDownload({
      id,
      name: path.basename(savePath),
      file: savePath,
      url: typeof item.getURL === 'function' ? item.getURL() : '',
      cloveId: cloveId || '',
      status: statusFromItem(item),
      totalBytes: item.getTotalBytes ? item.getTotalBytes() : 0,
      receivedBytes: 0,
      startedAt: Date.now(),
      finishedAt: null
    });

    this.reserved.add(path.resolve(savePath));
    this.active.set(id, { item, webContents, savePath });
    this.records().unshift(record);
    this.trim();
    this.state.status = `descargando: ${record.name}`;
    this.save();
    this.notify();

    item.on('updated', () => this.update(id));
    item.on('done', () => this.finish(id, statusFromItem(item, true)));
    item.on('destroyed', () => {
      const current = this.find(id);
      if (!current || current.finishedAt) return;
      this.finish(id, 'interrupted');
    });
  }

  update(id) {
    const entry = this.active.get(id);
    const record = this.find(id);
    if (!entry || !record || record.finishedAt) return;

    record.receivedBytes = safeBytes(entry.item.getReceivedBytes ? entry.item.getReceivedBytes() : 0);
    const total = safeBytes(entry.item.getTotalBytes ? entry.item.getTotalBytes() : 0);
    if (total) record.totalBytes = total;
    record.status = statusFromItem(entry.item);
    this.notify();
  }

  finish(id, finalStatus) {
    const entry = this.active.get(id);
    const record = this.find(id);
    if (!record || record.finishedAt) return;

    if (entry) {
      record.receivedBytes = safeBytes(entry.item.getReceivedBytes ? entry.item.getReceivedBytes() : 0);
      const total = safeBytes(entry.item.getTotalBytes ? entry.item.getTotalBytes() : 0);
      if (total) record.totalBytes = total;
      this.reserved.delete(path.resolve(entry.savePath));
    }
    record.status = STATUSES.has(finalStatus) ? finalStatus : 'interrupted';
    record.finishedAt = Date.now();

    const labels = {
      completed: `descarga completada: ${record.name}`,
      cancelled: `descarga cancelada: ${record.name}`,
      interrupted: `descarga interrumpida: ${record.name}`,
      downloading: `descarga finalizada: ${record.name}`,
      paused: `descarga pausada: ${record.name}`
    };
    this.state.status = labels[record.status];
    this.save();
    this.notify();
  }

  trim() {
    const records = this.records();
    if (records.length <= MAX_RECORDS) return;
    for (const record of records.slice(MAX_RECORDS)) {
      this.active.delete(record.id);
      this.reserved.delete(path.resolve(record.file));
    }
    records.length = MAX_RECORDS;
  }

  drop(id) {
    const record = this.find(id);
    if (!record) return false;
    this.state.downloads = this.records().filter((item) => item.id !== id);
    this.active.delete(id);
    this.reserved.delete(path.resolve(record.file));
    return true;
  }

  remove(id) {
    if (!this.drop(id)) return false;
    this.state.status = 'descarga quitada del historial';
    this.save();
    this.notify();
    return true;
  }

  clearFinished() {
    const active = this.records().filter((record) => (
      record && (record.status === 'downloading' || record.status === 'paused')
    ));
    const removed = this.records().filter((record) => !active.includes(record));
    for (const record of removed) {
      this.active.delete(record.id);
      this.reserved.delete(path.resolve(record.file));
    }
    this.state.downloads = active;
    this.state.status = removed.length
      ? `historial limitado a ${active.length} descarga(s) activa(s)`
      : 'no hay descargas terminadas para limpiar';
    this.save();
    this.notify();
    return removed.length;
  }

  cancel(id) {
    const entry = this.active.get(id);
    const record = this.find(id);
    if (!entry || !record || record.finishedAt) return false;
    try {
      entry.item.cancel();
    } catch {}
    record.status = 'cancelled';
    this.state.status = `cancelando descarga: ${record.name}`;
    this.notify();
    return true;
  }

  togglePause(id) {
    const entry = this.active.get(id);
    const record = this.find(id);
    if (!entry || !record || record.finishedAt) return false;

    try {
      if (entry.item.isPaused && entry.item.isPaused()) {
        entry.item.resume();
        record.status = 'downloading';
        this.state.status = `descarga reanudada: ${record.name}`;
      } else {
        entry.item.pause();
        record.status = 'paused';
        this.state.status = `descarga pausada: ${record.name}`;
      }
    } catch (error) {
      this.state.status = `no se pudo cambiar la descarga: ${error.message}`;
    }
    this.save();
    this.notify();
    return true;
  }

  retry(id) {
    const entry = this.active.get(id);
    const record = this.find(id);
    if (!record || (record.status !== 'interrupted' && record.status !== 'cancelled')) return false;

    if (entry && typeof entry.item.retry === 'function') {
      try {
        if (!entry.item.canRetry || entry.item.canRetry()) {
          entry.item.retry();
          record.status = 'downloading';
          record.finishedAt = null;
          record.startedAt = Date.now();
          this.reserved.add(path.resolve(record.file));
          this.state.status = `reintentando descarga: ${record.name}`;
          this.save();
          this.notify();
          return true;
        }
      } catch {}
    }

    const webContents = entry && entry.webContents && !entry.webContents.isDestroyed()
      ? entry.webContents
      : null;
    if (!record.url || !webContents) {
      this.state.status = 'no se puede reintentar esa descarga';
      this.notify();
      return false;
    }

    const url = record.url;
    this.drop(id);
    webContents.downloadURL(url);
    this.state.status = `reintentando descarga: ${record.name}`;
    this.save();
    this.notify();
    return true;
  }

  async chooseDir() {
    if (!dialog || typeof dialog.showOpenDialog !== 'function') {
      this.state.status = 'no se pudo abrir el selector de carpeta';
      this.notify();
      return false;
    }

    try {
      const result = await dialog.showOpenDialog(this.getWindow(), {
        title: 'Carpeta de descargas',
        properties: ['openDirectory', 'createDirectory']
      });
      if (result.canceled || !result.filePaths || !result.filePaths.length) return false;
      const chosen = result.filePaths[0];
      if (!fs.statSync(chosen).isDirectory()) throw new Error('la ruta no es una carpeta');
      this.state.downloadDir = fs.realpathSync(chosen);
      this.state.status = `carpeta de descargas: ${this.state.downloadDir}`;
    } catch (error) {
      this.state.status = `no se pudo cambiar la carpeta: ${error.message}`;
    }
    this.save();
    this.notify();
    return true;
  }

  async open(id) {
    const record = this.find(id);
    if (!record) return false;
    if (!fs.existsSync(record.file)) {
      this.state.status = `archivo no encontrado: ${record.name}`;
      this.notify();
      return false;
    }
    try {
      const error = await shell.openPath(record.file);
      this.state.status = error ? `no se pudo abrir: ${error}` : `archivo abierto: ${record.name}`;
    } catch (error) {
      this.state.status = `no se pudo abrir: ${error.message}`;
    }
    this.notify();
    return !/^no se pudo/.test(this.state.status);
  }

  show(id) {
    const record = this.find(id);
    if (!record) return false;
    try {
      shell.showItemInFolder(record.file);
      this.state.status = `mostrando en carpeta: ${record.name}`;
    } catch (error) {
      this.state.status = `no se pudo mostrar la carpeta: ${error.message}`;
    }
    this.notify();
    return true;
  }
}

module.exports = {
  DownloadManager,
  MAX_RECORDS,
  normalizeDownload,
  resolveDownloadPath,
  safeBytes,
  safeFileName,
  statusFromItem
};
