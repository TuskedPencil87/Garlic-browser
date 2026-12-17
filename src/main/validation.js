'use strict';

const { t } = require('./i18n');

function cleanDomain(input) {
  const value = String(input || '').trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0];

  if (!/^(\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/.test(value)) {
    throw new Error(t('Dominio no válido'));
  }
  return value;
}

function slugify(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function cleanClove(input, state) {
  const id = String(input || '').trim().toLowerCase();
  if (!state.cloves.some((clove) => clove.id === id)) throw new Error(t('Diente no válido'));
  return id;
}

function cleanCloveName(input) {
  const name = String(input || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (name.length < 2) throw new Error(t('Nombre de diente demasiado corto'));
  return name;
}

function createCloveId(name, state) {
  const base = slugify(name) || 'diente';
  const ids = new Set((state.cloves || []).map((clove) => clove.id));
  let id = base;
  let n = 2;
  while (ids.has(id)) {
    const suffix = `-${n++}`;
    id = `${base.slice(0, Math.max(1, 40 - suffix.length))}${suffix}`;
  }
  return id;
}

function validCloveIds(state) {
  return state.cloves.map((clove) => clove.id);
}

module.exports = { cleanDomain, cleanClove, cleanCloveName, createCloveId, validCloveIds };
