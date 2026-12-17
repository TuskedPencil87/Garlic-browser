'use strict';

const assert = require('node:assert/strict');
const { classify } = require('../src/main/classification');
const { cleanDomain, cleanClove } = require('../src/main/validation');
const { DEFAULT_RULES } = require('../src/main/config');

assert.equal(cleanDomain('https://www.Ejemplo.ORG/ruta?q=1'), 'ejemplo.org');
assert.equal(cleanDomain('*.interno.test'), '*.interno.test');
assert.throws(() => cleanDomain('no válido'), /no válido|invalid domain|invalid/i);

const state = {
  overrides: {},
  rules: [
    { domain: 'ejemplo.org', clove: 'trabajo', source: 'user' },
    ...DEFAULT_RULES.map((rule) => ({ ...rule, source: 'default' }))
  ],
  cloves: [{ id: 'trabajo' }, { id: 'lectura' }]
};

// Las reglas de usuario van primero y ganan sobre las predeterminadas.
assert.equal(classify('https://ejemplo.org/x', state).clove, 'trabajo');
assert.equal(classify('https://instagram.com/x', state).clove, 'social');
assert.equal(cleanClove('lectura', state), 'lectura');
assert.throws(() => cleanClove('desconocido', state), /no válido|invalid clove|invalid/i);

console.log('rules OK');
