'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { CLOVES, DEFAULT_RULES } = require('./config');

let cached = null;

function statePath() {
  return path.join(app.getPath('userData'), 'state.json');
}

function defaults() {
  const tabs = {};
  const activeTab = {};
  const blocked = {};

  for (const clove of CLOVES) {
    tabs[clove.id] = [];
    activeTab[clove.id] = null;
    blocked[clove.id] = 0;
  }

  return {
    version: 1,
    activeClove: 'lectura',
    cloves: CLOVES.map((clove) => ({
      id: clove.id,
      name: clove.name,
      order: clove.order,
      policy: { ...clove.policy }
    })),
    rules: DEFAULT_RULES.map((rule) => ({ ...rule })),
    userRules: [],
    overrides: {},
    tabs,
    activeTab,
    blocked,
    status: ''
  };
}

function mergeDefaults(base, raw) {
  const merged = { ...base, ...raw };
  merged.cloves = base.cloves.map((clove) => {
    const saved = (raw.cloves || []).find((item) => item && item.id === clove.id);
    return saved ? { ...clove, ...saved, policy: { ...clove.policy, ...(saved.policy || {}) } } : clove;
  });

  merged.tabs = {};
  merged.activeTab = {};
  merged.blocked = {};
  for (const clove of base.cloves) {
    const savedTabs = (raw.tabs && raw.tabs[clove.id]) || [];
    merged.tabs[clove.id] = Array.isArray(savedTabs)
      ? savedTabs.filter((tab) => tab && typeof tab.id === 'string').map((tab) => ({
          id: tab.id,
          cloveId: clove.id,
          url: typeof tab.url === 'string' ? tab.url : 'about:blank',
          title: typeof tab.title === 'string' ? tab.title : 'Pestaña',
          peelLevel: Number.isInteger(tab.peelLevel) ? tab.peelLevel : 0
        }))
      : [];
    const active = raw.activeTab && raw.activeTab[clove.id];
    merged.activeTab[clove.id] = merged.tabs[clove.id].some((tab) => tab.id === active) ? active : null;
    merged.blocked[clove.id] = Number.isInteger(raw.blocked && raw.blocked[clove.id]) ? raw.blocked[clove.id] : 0;
  }

  merged.rules = Array.isArray(raw.rules) ? raw.rules : base.rules;
  merged.userRules = Array.isArray(raw.userRules) ? raw.userRules.filter((rule) => rule && typeof rule.domain === 'string') : [];
  merged.overrides = raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {};
  merged.status = typeof raw.status === 'string' ? raw.status : '';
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

module.exports = { loadState, saveState, replaceState, statePath };
