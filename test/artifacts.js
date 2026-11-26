'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPackageManager } = require('../src/main/packages');

const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-artifacts-'));

try {
  const manager = createPackageManager(base);
  manager.addKey(fs.readFileSync(path.join(root, 'keys', 'dev-public.pem'), 'utf8'), 'Desarrollo');

  for (const file of ['manifiesto.clove', 'lectura-limpia.clove']) {
    const location = path.join(root, file);
    const inspection = manager.inspectFile(location);
    assert.deepEqual(inspection.errors, [], `${file}: ${inspection.errors.join('; ')}`);
    const installed = manager.install(location);
    console.log(`instalado: ${installed.id} (${installed.type})`);
  }
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}
