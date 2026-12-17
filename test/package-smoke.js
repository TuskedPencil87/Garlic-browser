'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createPackageManager } = require('../src/main/packages');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-pkg-'));
const source = path.join(root, 'source');
const privatePath = path.join(root, 'private.pem');
const publicPath = path.join(root, 'public.pem');
const output = path.join(root, 'manifiesto.clove');

try {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  fs.writeFileSync(publicPath, publicKey.export({ type: 'spki', format: 'pem' }));

  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'clove.json'), JSON.stringify({
    id: 'manifiesto',
    type: 'capsule',
    version: '1.0.0',
    name: 'Manifiesto',
    cloves: ['lectura'],
    permissions: [],
    entry: 'index.html'
  }));
  fs.writeFileSync(path.join(source, 'index.html'), '<h1>Manifiesto</h1>');

  const packScript = path.join(__dirname, '..', 'scripts', 'pack.js');
  execFileSync(process.execPath, [packScript, source, output, privatePath], { stdio: 'pipe' });

  const manager = createPackageManager(root);
  const beforeKey = manager.inspectFile(output);
  assert.ok(beforeKey.errors.some((error) => (
    error.includes('firma no reconocida') || error.includes('unrecognized signature')
  )));

  manager.addKey(fs.readFileSync(publicPath, 'utf8'), 'Clave de prueba');
  const afterKey = manager.inspectFile(output);
  assert.deepEqual(afterKey.errors, []);
  assert.equal(afterKey.matchedKey.name, 'Clave de prueba');

  const installed = manager.install(output);
  assert.equal(installed.id, 'manifiesto');
  assert.equal(manager.get('manifiesto').type, 'capsule');
  assert.equal(fs.readFileSync(path.join(manager.packagesDir, 'manifiesto', 'index.html'), 'utf8'), '<h1>Manifiesto</h1>');

  manager.remove('manifiesto');
  assert.equal(manager.get('manifiesto'), null);
  console.log('package smoke OK');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
