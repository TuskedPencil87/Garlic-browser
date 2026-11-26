'use strict';

const assert = require('node:assert/strict');
const { classify, hostOf } = require('../src/main/classification');
const { DEFAULT_RULES, SEARCH_BASE, normalizeUrl } = require('../src/main/config');

const state = { overrides: {}, rules: DEFAULT_RULES.map((rule) => ({ ...rule })) };

assert.equal(hostOf('https://www.Instagram.com/a'), 'instagram.com');
assert.equal(classify('https://instagram.com/a', state).clove, 'social');
assert.equal(classify('https://medium.com/a', state).clove, 'lectura');
assert.equal(classify('https://example.org/a', state).clove, 'sin-clasificar');

state.overrides['example.org'] = 'trabajo';
assert.equal(classify('https://example.org/a', state).clove, 'trabajo');

state.rules.push({ domain: '*.internal.test', clove: 'trabajo' });
assert.equal(classify('https://docs.internal.test/x', state).clove, 'trabajo');

assert.equal(normalizeUrl('example.org'), 'https://example.org');
assert.equal(normalizeUrl('localhost:3000'), 'http://localhost:3000');
assert.equal(normalizeUrl('clove://manifiesto/'), 'clove://manifiesto/');
assert.equal(normalizeUrl('google.com'), 'https://google.com');
assert.equal(normalizeUrl('como pelar un ajo'), `${SEARCH_BASE}como%20pelar%20un%20ajo`);

console.log('smoke OK');
