'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  normalizeDownload,
  resolveDownloadPath,
  safeBytes,
  safeFileName,
  statusFromItem
} = require('../src/main/downloads');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-downloads-'));

try {
  assert.equal(safeFileName('../../carpeta/archivo.pdf'), 'archivo.pdf');
  assert.equal(safeFileName('C:\\tmp\\informe mensual?.txt'), 'informe mensual_.txt');
  assert.equal(safeFileName('   '), 'descarga');
  assert.equal(safeFileName('..'), 'descarga');

  const first = resolveDownloadPath(root, 'informe.txt');
  assert.equal(first, path.join(root, 'informe.txt'));
  fs.writeFileSync(first, 'x');
  assert.equal(resolveDownloadPath(root, 'informe.txt'), path.join(root, 'informe (1).txt'));

  const reserved = new Set([path.resolve(first), path.resolve(path.join(root, 'informe (1).txt'))]);
  assert.equal(resolveDownloadPath(root, 'informe.txt', reserved), path.join(root, 'informe (2).txt'));

  assert.equal(safeBytes('12.9'), 12);
  assert.equal(safeBytes(-4), 0);

  const record = normalizeDownload({
    id: 'd1',
    name: 'archivo.pdf',
    file: path.join(root, 'archivo.pdf'),
    url: 'https://example.org/archivo.pdf',
    status: 'downloading',
    totalBytes: '2048',
    receivedBytes: '512'
  });
  assert.equal(record.status, 'downloading');
  assert.equal(record.totalBytes, 2048);
  assert.equal(record.receivedBytes, 512);
  assert.equal(normalizeDownload({ id: 'd2', file: 'relativo.pdf' }), null);
  assert.equal(normalizeDownload({ id: 'd3', file: path.join(root, 'x'), status: 'otro' }).status, 'completed');

  assert.equal(statusFromItem({ getState: () => 'completed' }), 'completed');
  assert.equal(statusFromItem({ getState: () => 'progressing', isPaused: () => true }), 'paused');
  assert.equal(statusFromItem({ getState: () => 'progressing' }, true), 'interrupted');

  console.log('downloads OK');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
