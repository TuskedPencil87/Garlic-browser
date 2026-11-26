'use strict';

const assert = require('node:assert/strict');
const { allows, unknownPermissions } = require('../src/main/permissions');

const pkg = {
  id: 'lectura-limpia',
  type: 'extension',
  cloves: ['lectura'],
  permissions: ['read:dom', 'peel:structure']
};

assert.equal(allows(pkg, 'read:dom', 'lectura'), true);
assert.equal(allows(pkg, 'read:dom', 'trabajo'), false);
assert.equal(allows(pkg, 'network', 'lectura'), false);
assert.equal(allows(null, 'read:dom', 'lectura'), false);

assert.deepEqual(unknownPermissions({ permissions: ['network', 'read:dom'] }), []);
assert.deepEqual(unknownPermissions({ permissions: ['read:dom', 'sudo'] }), ['sudo']);

console.log('permissions OK');
