'use strict';

function hostOf(value) {
  const raw = String(value || '').trim();
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return raw.toLowerCase().replace(/^www\./, '').split(/[/?#]/)[0];
  }
}

function ruleMatches(host, domain) {
  const rule = String(domain || '').toLowerCase().replace(/^www\./, '');
  if (!rule) return false;
  if (rule.startsWith('*.')) {
    const base = rule.slice(2);
    return host === base || host.endsWith(`.${base}`);
  }
  return host === rule || host.endsWith(`.${rule}`);
}

function classify(url, state) {
  const host = hostOf(url);
  const override = state.overrides[host];
  if (override) {
    return { clove: override, reason: `override de dominio: ${host}`, host };
  }

  for (const rule of state.rules || []) {
    if (ruleMatches(host, rule.domain)) {
      return { clove: rule.clove, reason: `regla de dominio: ${rule.domain}`, host };
    }
  }

  return { clove: 'sin-clasificar', reason: `sin regla para: ${host}`, host };
}

module.exports = { hostOf, ruleMatches, classify };
