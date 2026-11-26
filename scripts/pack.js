'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { writeZip } = require('../src/shared/zip');

const [, , sourceDirArg, outputArg, keyArg] = process.argv;

if (!sourceDirArg || !outputArg || !keyArg) {
  console.error('Uso: node scripts/pack.js <directorio> <salida.clove> <clave-privada.pem>');
  process.exit(1);
}

const sourceDir = path.resolve(sourceDirArg);
const output = path.resolve(outputArg);
const privateKey = crypto.createPrivateKey(fs.readFileSync(keyArg, 'utf8'));

if (privateKey.asymmetricKeyType !== 'ed25519') {
  console.error('La clave debe ser Ed25519.');
  process.exit(1);
}

const configPath = path.join(sourceDir, 'clove.json');
if (!fs.existsSync(configPath)) {
  console.error('Falta clove.json en el directorio de origen.');
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const skipped = new Set(['clove.json', 'manifest.json', 'signature.sig']);

function collect(dir, prefix = '') {
  const entries = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${item.name}` : item.name;
    if (skipped.has(relative)) continue;
    const full = path.join(dir, item.name);
    if (item.isDirectory()) entries.push(...collect(full, relative));
    else if (item.isFile()) entries.push({ name: relative, data: fs.readFileSync(full) });
  }
  return entries;
}

const payload = collect(sourceDir).sort((a, b) => a.name.localeCompare(b.name));
const files = {};
for (const file of payload) {
  files[file.name] = crypto.createHash('sha256').update(file.data).digest('hex');
}

const manifest = {
  id: config.id,
  type: config.type,
  version: config.version || '1.0.0',
  name: config.name || config.id,
  cloves: Array.isArray(config.cloves) ? config.cloves : [],
  permissions: Array.isArray(config.permissions) ? config.permissions : [],
  entry: config.entry || 'index.html',
  hooks: config.hooks || {},
  files
};

const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');
const signature = crypto.sign(null, manifestBytes, privateKey);
const zip = writeZip([
  { name: 'manifest.json', data: manifestBytes },
  { name: 'signature.sig', data: signature },
  ...payload
]);

fs.writeFileSync(output, zip);
console.log(`Paquete creado: ${output} (${zip.length} bytes)`);
