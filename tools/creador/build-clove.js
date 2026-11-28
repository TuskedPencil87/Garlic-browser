'use strict';

/* Convierte un proyecto del creador en un paquete .clove firmado.
 *
 * Uso:
 *   node tools\creador\build-clove.js <proyecto.json> [salida.clove] [clave-privada.pem]
 *
 * Por defecto usa keys/dev-private.pem y escribe <id>.clove junto al proyecto.
 * Reutiliza el lector/escritor ZIP y el conjunto de permisos de Garlic.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { writeZip } = require('../../src/shared/zip');
const { KNOWN_PERMISSIONS } = require('../../src/main/permissions');
const { CLOVES } = require('../../src/main/config');

const ROOT = path.resolve(__dirname, '..', '..');
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/;
const VALID_TYPES = new Set(['extension', 'capsule']);
const RESERVED = new Set(['manifest.json', 'signature.sig']);
const USAGE = 'Uso: node tools\\creador\\build-clove.js <proyecto.json> [salida.clove] [clave-privada.pem]';

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function decodeFile(value, name) {
  if (typeof value === 'string') return Buffer.from(value, 'utf8');
  if (value && typeof value === 'object' && typeof value.base64 === 'string') {
    return Buffer.from(value.base64, 'base64');
  }
  throw new Error(`Contenido no válido para ${name}`);
}

function validate(project) {
  if (!project || project.format !== 'garlic-creador' || project.version !== 1) {
    throw new Error('no es un proyecto del creador (formato garlic-creador v1)');
  }
  const config = project.config;
  if (!config || typeof config !== 'object') throw new Error('falta la configuración');
  if (!ID_PATTERN.test(config.id || '')) throw new Error('id inválido (2–64 caracteres: a-z, 0-9 y guiones)');
  if (!VALID_TYPES.has(config.type)) throw new Error('tipo inválido (capsule o extension)');
  if (typeof config.name !== 'string' || !config.name.trim()) throw new Error('nombre ausente');
  if (!VERSION_PATTERN.test(String(config.version || ''))) throw new Error('versión inválida (usa 1.0.0 o similar)');
  if (config.hooks != null && (typeof config.hooks !== 'object' || Array.isArray(config.hooks))) {
    throw new Error('hooks debe ser un objeto');
  }
  if (!Array.isArray(config.cloves) || !config.cloves.length) throw new Error('hay que declarar al menos un diente');

  const knownCloves = new Set(CLOVES.map((clove) => clove.id));
  for (const clove of config.cloves) {
    if (!knownCloves.has(clove)) throw new Error(`diente desconocido: ${clove}`);
  }

  const permissions = Array.isArray(config.permissions) ? config.permissions : [];
  for (const permission of permissions) {
    if (!KNOWN_PERMISSIONS.has(permission)) throw new Error(`permiso desconocido: ${permission}`);
  }
  if (permissions.includes('read:dom') && !config.cloves.length) {
    throw new Error('read:dom requiere declarar al menos un diente');
  }

  if (!project.files || typeof project.files !== 'object' || Array.isArray(project.files)) {
    throw new Error('falta el mapa de archivos');
  }
  const names = Object.keys(project.files);
  if (!names.includes('index.html')) throw new Error('falta index.html');
  const entry = config.entry || 'index.html';
  if (typeof entry !== 'string' || !names.includes(entry)) throw new Error(`la entrada ${entry} no está en files`);
  for (const name of names) {
    if (RESERVED.has(name)) throw new Error(`${name} está reservado y no puede incluirse`);
    if (!name || name.startsWith('/') || name.includes(':') || name.split('/').includes('..')) {
      throw new Error(`nombre de archivo no seguro: ${name}`);
    }
  }

  return config;
}

function main() {
  const [, , sourceArg, outputArg, keyArg] = process.argv;
  if (['--help', '-h', 'help'].includes(sourceArg)) {
    console.log(USAGE);
    console.log('Por defecto: clave keys/dev-private.pem y salida <id>.clove junto al proyecto.');
    return;
  }
  if (!sourceArg) fail(USAGE);

  const source = path.resolve(sourceArg);
  const keyPath = keyArg ? path.resolve(keyArg) : path.join(ROOT, 'keys', 'dev-private.pem');

  let project;
  try {
    project = JSON.parse(fs.readFileSync(source, 'utf8'));
  } catch (error) {
    fail(`no se pudo leer el proyecto: ${error.message}`);
  }

  let config;
  try {
    config = validate(project);
  } catch (error) {
    fail(error.message);
  }

  let privateKey;
  try {
    privateKey = crypto.createPrivateKey(fs.readFileSync(keyPath, 'utf8'));
  } catch (error) {
    fail(`no se pudo leer la clave privada ${keyPath}: ${error.message}`);
  }
  if (privateKey.asymmetricKeyType !== 'ed25519') fail('La clave debe ser Ed25519.');

  const payload = [];
  const files = {};
  try {
    for (const name of Object.keys(project.files).sort((a, b) => a.localeCompare(b))) {
      const data = decodeFile(project.files[name], name);
      payload.push({ name, data });
      files[name] = crypto.createHash('sha256').update(data).digest('hex');
    }
  } catch (error) {
    fail(error.message);
  }

  const manifest = {
    id: config.id,
    type: config.type,
    version: config.version || '1.0.0',
    name: config.name.trim(),
    cloves: config.cloves,
    permissions: config.permissions || [],
    entry: config.entry || 'index.html',
    hooks: config.hooks || {},
    files
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');
  const signature = crypto.sign(null, manifestBytes, privateKey);

  let archive;
  try {
    archive = writeZip([
      { name: 'manifest.json', data: manifestBytes },
      { name: 'signature.sig', data: signature },
      ...payload
    ]);
  } catch (error) {
    fail(`no se pudo crear el ZIP: ${error.message}`);
  }

  const output = path.resolve(outputArg || path.join(path.dirname(source), `${config.id}.clove`));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, archive);

  const publicKey = crypto.createPublicKey(privateKey);
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const fingerprint = crypto.createHash('sha256').update(der).digest('hex');

  console.log(`Paquete creado: ${output} (${archive.length} bytes)`);
  console.log(`Id: ${config.id} · tipo: ${config.type} · dientes: ${config.cloves.join(', ')}`);
  console.log(`Permisos: ${(config.permissions || []).join(', ') || 'ninguno'}`);
  console.log(`Huella pública: ${fingerprint}`);
  console.log('En Garlic: botón Clave → añade la pública correspondiente; Instalar → elige este .clove.');
  console.log(`Luego abre clove://${config.id}/`);
}

main();
