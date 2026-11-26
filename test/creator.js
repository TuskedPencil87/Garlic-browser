'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createPackageManager } = require('../src/main/packages');
const { readZip } = require('../src/shared/zip');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-creator-'));
const script = path.join(__dirname, '..', 'tools', 'creador', 'build-clove.js');

function run(args) {
  return execFileSync(process.execPath, [script, ...args], { stdio: 'pipe' }).toString();
}

try {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const privatePath = path.join(root, 'private.pem');
  const publicPath = path.join(root, 'public.pem');
  fs.writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  fs.writeFileSync(publicPath, publicKey.export({ type: 'spki', format: 'pem' }));

  const html = '<!doctype html><html><body><h1>Hola .clove</h1></body></html>';
  const extraCss = 'body { background: #eee; }';
  const projectPath = path.join(root, 'mi-capsula.proyecto.json');
  fs.writeFileSync(projectPath, JSON.stringify({
    format: 'garlic-creador',
    version: 1,
    config: {
      id: 'mi-capsula',
      type: 'capsule',
      version: '2.3.4',
      name: 'Mi cápsula',
      cloves: ['sin-clasificar'],
      permissions: ['read:dom'],
      entry: 'index.html',
      hooks: { peelCss: '.ad { display: none; }' }
    },
    files: {
      'index.html': html,
      'styles/extra.css': { base64: Buffer.from(extraCss, 'utf8').toString('base64') }
    },
    css: 'h1 { color: red; }',
    js: "console.log('hola');",
    elements: [{ id: 'e1', type: 'h1', text: 'Hola .clove', props: {}, children: [] }]
  }, null, 2));

  const outputPath = path.join(root, 'mi-capsula.clove');
  const log = run([projectPath, outputPath, privatePath]);
  assert.ok(log.includes('Paquete creado'));
  assert.match(log, /Huella p.{1,3}blica: [0-9a-f]{64}/);

  const manager = createPackageManager(root);
  manager.addKey(fs.readFileSync(publicPath, 'utf8'), 'Prueba creador');
  const inspection = manager.inspectFile(outputPath);
  assert.deepEqual(inspection.errors, [], inspection.errors.join('; '));

  const entries = new Map(readZip(fs.readFileSync(outputPath)).map((entry) => [entry.name, entry.data]));
  const manifest = JSON.parse(entries.get('manifest.json').toString('utf8'));
  assert.equal(manifest.id, 'mi-capsula');
  assert.equal(manifest.version, '2.3.4');
  assert.deepEqual(manifest.permissions, ['read:dom']);
  assert.equal(manifest.hooks.peelCss, '.ad { display: none; }');
  assert.equal(Object.keys(manifest.files).length, 2);
  assert.equal(manifest.css, undefined);
  assert.equal(manifest.elements, undefined);

  const installed = manager.install(outputPath);
  assert.equal(installed.name, 'Mi cápsula');
  assert.equal(installed.type, 'capsule');
  assert.equal(fs.readFileSync(path.join(manager.packagesDir, 'mi-capsula', 'index.html'), 'utf8'), html);
  assert.equal(
    fs.readFileSync(path.join(manager.packagesDir, 'mi-capsula', 'styles', 'extra.css'), 'utf8'),
    extraCss
  );

  // Rechaza permisos inventados.
  const badPath = path.join(root, 'malo.json');
  const bad = JSON.parse(fs.readFileSync(projectPath, 'utf8'));
  bad.config.permissions = ['sudo'];
  fs.writeFileSync(badPath, JSON.stringify(bad));
  assert.throws(() => run([badPath, path.join(root, 'malo.clove'), privatePath]), /permiso desconocido/);

  console.log('creator OK');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
