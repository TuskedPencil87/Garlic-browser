'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { readZip } = require('../shared/zip');
const { unknownPermissions } = require('./permissions');
const { t } = require('./i18n');

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
const VALID_TYPES = new Set(['extension', 'capsule']);

function createPackageManager(baseDir) {
  const packagesDir = path.join(baseDir, 'packages');
  const packagesFile = path.join(baseDir, 'packages.json');
  const keysFile = path.join(baseDir, 'signing-keys.json');

  function ensureDirs() {
    fs.mkdirSync(packagesDir, { recursive: true });
  }

  function readJson(file, fallback) {
    try {
      const value = JSON.parse(fs.readFileSync(file, 'utf8'));
      return Array.isArray(value) ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(file, value) {
    ensureDirs();
    fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
  }

  function list() {
    return readJson(packagesFile, []);
  }

  function keys() {
    return readJson(keysFile, []);
  }

  function get(id) {
    return list().find((item) => item.id === id) || null;
  }

  function fingerprint(publicKeyInput) {
    const key = publicKeyInput && typeof publicKeyInput.export === 'function'
      ? publicKeyInput
      : crypto.createPublicKey(publicKeyInput);
    const der = key.export({ type: 'spki', format: 'der' });
    return crypto.createHash('sha256').update(der).digest('hex');
  }

  function inspectKey(pem, name) {
    const key = crypto.createPublicKey(String(pem));
    if (key.asymmetricKeyType !== 'ed25519') throw new Error(t('La clave debe ser Ed25519'));
    const value = fingerprint(key);
    return {
      id: value.slice(0, 12),
      name: String(name || t('Clave')),
      fingerprint: value,
      publicKey: String(pem).trim()
    };
  }

  function addKey(pem, name) {
    const item = inspectKey(pem, name);
    const all = keys();
    if (!all.some((key) => key.id === item.id)) {
      all.push({ ...item, addedAt: new Date().toISOString() });
      writeJson(keysFile, all);
    }
    return all.find((key) => key.id === item.id);
  }

  function inspectFile(filePath) {
    const archive = fs.readFileSync(filePath);
    const entries = readZip(archive);
    const byName = new Map(entries.map((entry) => [entry.name, entry.data]));
    const manifestBytes = byName.get('manifest.json');
    const signature = byName.get('signature.sig');

    if (!manifestBytes) throw new Error(t('Falta manifest.json'));
    if (!signature) throw new Error(t('Falta signature.sig'));

    let manifest;
    try {
      manifest = JSON.parse(manifestBytes.toString('utf8'));
    } catch {
      throw new Error(t('manifest.json no es un JSON válido'));
    }

    const errors = [];
    if (!ID_PATTERN.test(manifest.id || '')) errors.push('identificador inválido');
    if (!VALID_TYPES.has(manifest.type)) errors.push('tipo inválido');
    if (typeof manifest.name !== 'string' || !manifest.name.trim()) errors.push('nombre ausente');
    if (!Array.isArray(manifest.cloves)) errors.push('lista cloves ausente');
    if (!manifest.files || typeof manifest.files !== 'object') errors.push('mapa files ausente');
    for (const permission of unknownPermissions(manifest)) {
      errors.push(t('permiso desconocido: {permission}', { permission }));
    }
    if ((manifest.permissions || []).includes('read:dom') && !(manifest.cloves || []).length) {
      errors.push('read:dom requiere declarar al menos un diente');
    }

    const declared = new Set(['manifest.json', 'signature.sig', ...Object.keys(manifest.files || {})]);
    for (const name of byName.keys()) {
      if (!declared.has(name)) errors.push(t('archivo no declarado: {file}', { file: name }));
    }

    for (const [name, expected] of Object.entries(manifest.files || {})) {
      const data = byName.get(name);
      if (!data) {
        errors.push(t('archivo ausente: {file}', { file: name }));
        continue;
      }
      const actual = crypto.createHash('sha256').update(data).digest('hex');
      if (actual !== expected) errors.push(t('hash incorrecto: {file}', { file: name }));
    }

    let matchedKey = null;
    for (const key of keys()) {
      try {
        if (crypto.verify(null, manifestBytes, crypto.createPublicKey(key.publicKey), signature)) {
          matchedKey = key;
          break;
        }
      } catch {}
    }
    if (!matchedKey) errors.push(t('firma no reconocida: añade primero la clave pública del firmante'));

    return { manifest, files: byName, errors, matchedKey };
  }

  function install(filePath) {
    const inspected = inspectFile(filePath);
    if (inspected.errors.length) {
      const error = new Error(inspected.errors.join('; '));
      error.inspected = inspected;
      throw error;
    }

    const { manifest } = inspected;
    const target = path.join(packagesDir, manifest.id);
    if (!target.startsWith(packagesDir)) throw new Error(t('Ruta de instalación inválida'));
    fs.mkdirSync(target, { recursive: true });

    for (const [name, data] of inspected.files) {
      if (name === 'manifest.json' || name === 'signature.sig') continue;
      const destination = path.join(target, ...name.split('/'));
      if (!destination.startsWith(target)) throw new Error(t('Archivo fuera del paquete'));
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, data);
    }

    const installed = {
      id: manifest.id,
      type: manifest.type,
      version: manifest.version || '0.0.0',
      name: manifest.name,
      cloves: manifest.cloves || [],
      permissions: manifest.permissions || [],
      entry: manifest.entry || 'index.html',
      hooks: manifest.hooks || {},
      keyId: inspected.matchedKey ? inspected.matchedKey.id : null,
      installedAt: new Date().toISOString()
    };

    const all = list().filter((item) => item.id !== manifest.id);
    all.push(installed);
    writeJson(packagesFile, all);
    return installed;
  }

  function remove(id) {
    const all = list().filter((item) => item.id !== id);
    writeJson(packagesFile, all);
    const target = path.join(packagesDir, id);
    if (target.startsWith(packagesDir)) fs.rmSync(target, { recursive: true, force: true });
  }

  function peelCssFor(cloveId) {
    return list()
      .filter((item) => item.type === 'extension'
        && item.cloves.includes(cloveId)
        && item.permissions.includes('peel:structure'))
      .map((item) => item.hooks && item.hooks.peelCss)
      .filter(Boolean)
      .join('\n');
  }

  function rules() {
    const result = [];
    for (const item of list()) {
      if (!item.permissions.includes('classify')) continue;
      const hooks = item.hooks || {};
      if (!Array.isArray(hooks.rules)) continue;
      for (const rule of hooks.rules) {
        result.push({ domain: rule.domain, clove: rule.clove, source: item.id });
      }
    }
    return result;
  }

  return {
    packagesDir,
    list,
    keys,
    get,
    inspectFile,
    install,
    remove,
    inspectKey,
    addKey,
    fingerprint,
    peelCssFor,
    rules
  };
}

module.exports = { createPackageManager };
