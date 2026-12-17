'use strict';

// Trenza: exportación portable y cifrada de un diente. Sin nube, sin red.
// Formato: JSON con scrypt + AES-256-GCM. La contraseña nunca se guarda.

const crypto = require('node:crypto');
const { cleanDomain } = require('./validation');
const { t } = require('./i18n');

const MAGIC = 'GARLIC-TRENZA';
const VERSION = 1;
const MIN_PASSPHRASE = 8;
const MAX_TABS = 30;
const KDF = { name: 'scrypt', N: 16384, r: 8, p: 1 };

function checkPassphrase(passphrase) {
  const value = String(passphrase || '');
  if (value.length < MIN_PASSPHRASE) {
    throw new Error(t('La contraseña debe tener al menos {count} caracteres', { count: MIN_PASSPHRASE }));
  }
  return value;
}

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32, {
    N: KDF.N,
    r: KDF.r,
    p: KDF.p,
    maxmem: 64 * 1024 * 1024
  });
}

function allowedUrl(value) {
  if (typeof value !== 'string' || !value.length || value.length > 4096) return false;
  if (/^javascript:|^data:/i.test(value)) return false;
  return /^(https?|clove|file):\/\//i.test(value) || value === 'about:blank' || /newtab\.html$/i.test(value);
}

function buildBundle(state, cloveId) {
  const clove = state.cloves.find((item) => item.id === cloveId);
  if (!clove) throw new Error(t('Diente no encontrado'));

  return {
    format: MAGIC,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    clove: {
      id: clove.id,
      name: clove.name,
      policy: { ...clove.policy }
    },
    tabs: (state.tabs[cloveId] || []).map((tab) => ({
      url: tab.url,
      title: tab.title,
      peelLevel: Number.isInteger(tab.peelLevel) ? tab.peelLevel : 0
    })).filter((tab) => allowedUrl(tab.url)).slice(0, MAX_TABS),
    rules: (state.rules || [])
      .filter((rule) => rule.clove === cloveId && rule.domain)
      .map((rule) => ({ domain: rule.domain, clove: cloveId })),
    overrides: Object.fromEntries(
      Object.entries(state.overrides || {}).filter(([, target]) => target === cloveId)
    )
  };
}

function validateBundle(payload) {
  if (!payload || payload.format !== MAGIC || payload.version !== VERSION) {
    throw new Error(t('Archivo Trenza no reconocido'));
  }
  if (!payload.clove || typeof payload.clove.id !== 'string') throw new Error(t('Trenza sin diente'));
  if (!Array.isArray(payload.tabs) || !Array.isArray(payload.rules)) throw new Error(t('Trenza incompleta'));
  if (!payload.overrides || typeof payload.overrides !== 'object') throw new Error(t('Trenza incompleta'));
}

function applyBundle(state, payload) {
  validateBundle(payload);

  const cloveId = payload.clove.id;
  const clove = state.cloves.find((item) => item.id === cloveId);
  if (!clove) throw new Error(t('El diente {clove} no existe en este navegador', { clove: t(cloveId) }));

  // La política se restaura solo para claves conocidas.
  const policy = payload.clove.policy && typeof payload.clove.policy === 'object' ? payload.clove.policy : {};
  for (const key of ['blockLevel', 'peelOnLoad', 'notifications']) {
    const value = policy[key];
    if (key === 'peelOnLoad' ? Number.isInteger(value) : typeof value === typeof clove.policy[key]) {
      clove.policy[key] = value;
    }
  }

  const tabs = state.tabs[cloveId] || [];
  const seen = new Set(tabs.map((tab) => tab.url));
  let tabsAdded = 0;
  for (const tab of payload.tabs) {
    if (!allowedUrl(tab.url) || seen.has(tab.url) || tabs.length >= MAX_TABS) continue;
    seen.add(tab.url);
    tabs.push({
      id: `t${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`,
      cloveId,
      url: tab.url,
      title: typeof tab.title === 'string' ? tab.title : tab.url,
      peelLevel: Number.isInteger(tab.peelLevel) ? Math.max(0, Math.min(3, tab.peelLevel)) : 0
    });
    tabsAdded += 1;
  }
  state.tabs[cloveId] = tabs;
  if (!state.activeTab[cloveId] && tabs.length) state.activeTab[cloveId] = tabs[tabs.length - 1].id;

  const userRules = Array.isArray(state.userRules) ? state.userRules : (state.userRules = []);
  let rulesAdded = 0;
  for (const rule of payload.rules) {
    if (!rule || rule.clove !== cloveId) continue;
    let domain;
    try {
      domain = cleanDomain(rule.domain);
    } catch {
      continue;
    }
    if (userRules.some((item) => item.domain === domain && item.clove === cloveId)) continue;
    userRules.push({ id: `u${crypto.randomBytes(6).toString('hex')}`, domain, clove: cloveId });
    rulesAdded += 1;
  }

  let overridesAdded = 0;
  for (const [host, target] of Object.entries(payload.overrides)) {
    if (target !== cloveId) continue;
    let domain;
    try {
      domain = cleanDomain(host);
    } catch {
      continue;
    }
    if (!state.overrides[domain]) overridesAdded += 1;
    state.overrides[domain] = cloveId;
  }

  return { cloveId, tabsAdded, rulesAdded, overridesAdded };
}

function seal(payload, passphrase) {
  const secret = checkPassphrase(passphrase);
  const bytes = Buffer.from(JSON.stringify(payload), 'utf8');
  if (bytes.length > 2 * 1024 * 1024) throw new Error(t('Trenza demasiado grande'));

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(secret, salt), iv);
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]);

  return Buffer.from(JSON.stringify({
    magic: MAGIC,
    version: VERSION,
    kdf: { ...KDF, salt: salt.toString('base64') },
    cipher: 'aes-256-gcm',
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64')
  }), 'utf8');
}

function open(archive, passphrase) {
  const secret = checkPassphrase(passphrase);
  let envelope;
  try {
    envelope = JSON.parse(Buffer.from(archive).toString('utf8'));
  } catch {
    throw new Error(t('Archivo Trenza no válido'));
  }

  if (!envelope || envelope.magic !== MAGIC || envelope.version !== VERSION) {
    throw new Error(t('Archivo Trenza no reconocido'));
  }
  if (!envelope.kdf || envelope.kdf.name !== 'scrypt'
    || envelope.kdf.N !== KDF.N || envelope.kdf.r !== KDF.r || envelope.kdf.p !== KDF.p
    || envelope.cipher !== 'aes-256-gcm') {
    throw new Error(t('Formato de Trenza no soportado'));
  }

  const salt = Buffer.from(envelope.kdf.salt || '', 'base64');
  const iv = Buffer.from(envelope.iv || '', 'base64');
  const authTag = Buffer.from(envelope.authTag || '', 'base64');
  const data = Buffer.from(envelope.data || '', 'base64');
  if (salt.length !== 16 || iv.length !== 12 || authTag.length !== 16 || !data.length) {
    throw new Error(t('Archivo Trenza corrupto'));
  }

  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(secret, salt), iv);
  decipher.setAuthTag(authTag);
  let plain;
  try {
    plain = Buffer.concat([decipher.update(data), decipher.final()]);
  } catch {
    throw new Error(t('Contraseña incorrecta o archivo modificado'));
  }

  try {
    return JSON.parse(plain.toString('utf8'));
  } catch {
    throw new Error(t('Trenza ilegible'));
  }
}

module.exports = { MAGIC, VERSION, MIN_PASSPHRASE, buildBundle, validateBundle, applyBundle, seal, open };
