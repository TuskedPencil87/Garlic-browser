'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { CLOVES, DEFAULT_RULES } = require('./config');
const { MAX_RECORDS, normalizeDownload } = require('./downloads');
const { isTheme } = require('./themes');
const { isLanguage, setLanguage, t } = require('./i18n');

let cached = null;

function statePath() {
  return path.join(app.getPath('userData'), 'state.json');
}

function baseCloves() {
  return CLOVES.map((clove) => ({
    id: clove.id,
    name: clove.name,
    order: clove.order,
    builtIn: true,
    policy: { ...clove.policy }
  }));
}

function baseDefaultRules() {
  return DEFAULT_RULES.map((rule, index) => ({
    id: `d${index + 1}`,
    domain: rule.domain,
    clove: rule.clove
  }));
}

function defaults() {
  const cloves = baseCloves();
  const tabs = {};
  const activeTab = {};
  const blocked = {};

  for (const clove of cloves) {
    tabs[clove.id] = [];
    activeTab[clove.id] = null;
    blocked[clove.id] = 0;
  }

  return {
    version: 2,
    activeClove: 'lectura',
    cloves,
    rules: DEFAULT_RULES.map((rule) => ({ ...rule })),
    defaultRules: baseDefaultRules(),
    userRules: [],
    overrides: {},
    tabs,
    activeTab,
    blocked,
    railCollapsed: false,
    theme: 'light',
    language: 'en',
    downloadDir: '',
    downloads: [],
    status: ''
  };
}

function mergeDefaults(base, raw) {
  const merged = { ...base, ...raw };
  const savedCloves = Array.isArray(raw.cloves) ? raw.cloves : [];
  const byId = new Map();

  for (const clove of base.cloves) {
    const saved = savedCloves.find((item) => item && item.id === clove.id);
    byId.set(clove.id, saved
      ? { ...clove, ...saved, id: clove.id, builtIn: true, policy: { ...clove.policy, ...(saved.policy || {}) } }
      : { ...clove });
  }

  for (const saved of savedCloves) {
    if (!saved || typeof saved.id !== 'string') continue;
    const id = saved.id.trim().toLowerCase();
    if (!id || byId.has(id)) continue;
    const name = typeof saved.name === 'string' && saved.name.trim() ? saved.name.trim().slice(0, 40) : id;
    const order = Number.isInteger(saved.order) ? saved.order : byId.size + 1;
    byId.set(id, {
      id,
      name,
      order,
      builtIn: false,
      policy: { blockLevel: 'moderate', peelOnLoad: 0, notifications: false, ...(saved.policy || {}) }
    });
  }

  merged.cloves = [...byId.values()].sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));

  merged.tabs = {};
  merged.activeTab = {};
  merged.blocked = {};
  for (const clove of merged.cloves) {
    const savedTabs = (raw.tabs && raw.tabs[clove.id]) || [];
    merged.tabs[clove.id] = Array.isArray(savedTabs)
      ? savedTabs.filter((tab) => tab && typeof tab.id === 'string').map((tab) => ({
          id: tab.id,
          cloveId: clove.id,
          url: typeof tab.url === 'string' ? tab.url : 'about:blank',
          title: typeof tab.title === 'string' ? tab.title : t('Pestaña'),
          peelLevel: Number.isInteger(tab.peelLevel) ? tab.peelLevel : 0
        }))
      : [];
    const active = raw.activeTab && raw.activeTab[clove.id];
    merged.activeTab[clove.id] = merged.tabs[clove.id].some((tab) => tab.id === active) ? active : null;
    merged.blocked[clove.id] = Number.isInteger(raw.blocked && raw.blocked[clove.id]) ? raw.blocked[clove.id] : 0;
  }

  const cloveIds = new Set(merged.cloves.map((clove) => clove.id));
  merged.activeClove = cloveIds.has(raw.activeClove) ? raw.activeClove : merged.cloves[0].id;
  const savedDefaults = Array.isArray(raw.defaultRules) ? raw.defaultRules : null;
  if (savedDefaults) {
    const seen = new Set();
    merged.defaultRules = [];
    for (const [index, rule] of savedDefaults.entries()) {
      if (!rule || typeof rule.domain !== 'string' || !cloveIds.has(rule.clove)) continue;
      let id = typeof rule.id === 'string' && rule.id.trim() ? rule.id.trim() : `d${index + 1}`;
      while (seen.has(id)) id = `${id}-${index + 1}`;
      seen.add(id);
      merged.defaultRules.push({ id, domain: rule.domain, clove: rule.clove });
    }
  } else {
    merged.defaultRules = baseDefaultRules().filter((rule) => cloveIds.has(rule.clove));
  }
  merged.rules = Array.isArray(raw.rules) ? raw.rules.filter((rule) => rule && cloveIds.has(rule.clove)) : base.rules;
  merged.userRules = Array.isArray(raw.userRules)
    ? raw.userRules.filter((rule) => rule && typeof rule.domain === 'string' && cloveIds.has(rule.clove))
    : [];
  merged.overrides = {};
  if (raw.overrides && typeof raw.overrides === 'object') {
    for (const [domain, cloveId] of Object.entries(raw.overrides)) {
      if (cloveIds.has(cloveId)) merged.overrides[domain] = cloveId;
    }
  }
  merged.railCollapsed = raw.railCollapsed === true;
  merged.theme = isTheme(raw.theme) ? raw.theme : 'light';
  merged.language = isLanguage(raw.language) ? raw.language : 'en';
  merged.downloadDir = typeof raw.downloadDir === 'string' && path.isAbsolute(raw.downloadDir.trim())
    ? raw.downloadDir.trim()
    : '';
  merged.downloads = Array.isArray(raw.downloads)
    ? raw.downloads.map(normalizeDownload).filter(Boolean).slice(0, MAX_RECORDS)
    : [];
  merged.status = typeof raw.status === 'string' ? raw.status : '';
  merged.version = 2;
  setLanguage(merged.language);
  return merged;
}

function loadState() {
  if (cached) return cached;
  try {
    const raw = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
    cached = mergeDefaults(defaults(), raw);
  } catch {
    cached = defaults();
  }
  return cached;
}

function saveState() {
  if (!cached) return;
  fs.mkdirSync(path.dirname(statePath()), { recursive: true });
  fs.writeFileSync(statePath(), JSON.stringify(cached, null, 2), 'utf8');
}

function replaceState(next) {
  cached = next;
}

module.exports = { loadState, saveState, replaceState, statePath, baseDefaultRules };
