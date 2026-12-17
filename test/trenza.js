'use strict';

const assert = require('node:assert/strict');
const trenza = require('../src/main/trenza');

function freshState() {
  return {
    cloves: [{
      id: 'lectura',
      name: 'Lectura',
      policy: { blockLevel: 'moderate', peelOnLoad: 3, notifications: false }
    }],
    tabs: { lectura: [] },
    activeTab: { lectura: null },
    activeClove: 'lectura',
    rules: [{ domain: 'ejemplo.org', clove: 'lectura' }],
    userRules: [],
    overrides: { 'otro.org': 'lectura', 'externo.org': 'trabajo' }
  };
}

const state = freshState();
state.tabs.lectura.push({
  id: 't1',
  cloveId: 'lectura',
  url: 'https://ejemplo.org/articulo',
  title: 'Artículo',
  peelLevel: 2
});

const bundle = trenza.buildBundle(state, 'lectura');
assert.equal(bundle.format, trenza.MAGIC);
assert.equal(bundle.tabs.length, 1);
assert.equal(bundle.tabs[0].url, 'https://ejemplo.org/articulo');
assert.equal(bundle.rules.length, 1);
assert.deepEqual(bundle.overrides, { 'otro.org': 'lectura' });

const archive = trenza.seal(bundle, 'clave-segura-123');
assert.equal(JSON.parse(archive.toString('utf8')).magic, trenza.MAGIC);
assert.deepEqual(trenza.open(archive, 'clave-segura-123'), bundle);
assert.throws(() => trenza.open(archive, 'clave-equivocada'), /Contraseña incorrecta|Incorrect passphrase/i);
assert.throws(() => trenza.seal(bundle, 'corta'), /al menos 8|at least 8/i);

const tampered = JSON.parse(archive.toString('utf8'));
tampered.data = `${tampered.data.slice(0, -2)}AA`;
assert.throws(() => trenza.open(Buffer.from(JSON.stringify(tampered)), 'clave-segura-123'), /Contraseña incorrecta|corrupto|Incorrect passphrase|corrupt/i);

const target = freshState();
target.cloves[0].policy.peelOnLoad = 0;
target.overrides = { 'externo.org': 'trabajo' };
const summary = trenza.applyBundle(target, bundle);
assert.equal(summary.tabsAdded, 1);
assert.equal(summary.rulesAdded, 1);
assert.equal(summary.overridesAdded, 1);
assert.equal(target.cloves[0].policy.peelOnLoad, 3);
assert.equal(target.tabs.lectura[0].url, 'https://ejemplo.org/articulo');
assert.equal(target.userRules[0].domain, 'ejemplo.org');
assert.equal(target.overrides['otro.org'], 'lectura');
assert.equal(target.overrides['externo.org'], 'trabajo');

const again = trenza.applyBundle(target, bundle);
assert.equal(again.tabsAdded, 0);
assert.equal(again.rulesAdded, 0);
assert.equal(again.overridesAdded, 0);

assert.throws(() => trenza.applyBundle(target, { format: 'otro' }), /no reconocido|unrecognized/i);
assert.throws(() => trenza.applyBundle(target, { ...bundle, clove: { id: 'inexistente' } }), /no existe|does not exist/i);

console.log('trenza OK');
