'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const keysDir = path.join(__dirname, '..', 'keys');
fs.mkdirSync(keysDir, { recursive: true });

const privatePath = path.join(keysDir, 'dev-private.pem');
const publicPath = path.join(keysDir, 'dev-public.pem');

if (fs.existsSync(privatePath)) {
  console.log('Ya existe keys/dev-private.pem. No se ha sobrescrito.');
} else {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }) + '\n', { mode: 0o600 });
  fs.writeFileSync(publicPath, publicKey.export({ type: 'spki', format: 'pem' }) + '\n');
  console.log('Claves creadas en keys/');
}

const publicKey = crypto.createPublicKey(fs.readFileSync(publicPath, 'utf8'));
const der = publicKey.export({ type: 'spki', format: 'der' });
const fingerprint = crypto.createHash('sha256').update(der).digest('hex');
console.log(`Huella: ${fingerprint}`);
console.log('Añade keys/dev-public.pem desde el botón "Clave" de Garlic.');
