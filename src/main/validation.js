'use strict';

function cleanDomain(input) {
  const value = String(input || '').trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0];

  if (!/^(\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/.test(value)) {
    throw new Error('Dominio no válido');
  }
  return value;
}

function cleanClove(input, state) {
  const id = String(input || '').trim().toLowerCase();
  if (!state.cloves.some((clove) => clove.id === id)) throw new Error('Diente no válido');
  return id;
}

function validCloveIds(state) {
  return state.cloves.map((clove) => clove.id);
}

module.exports = { cleanDomain, cleanClove, validCloveIds };
