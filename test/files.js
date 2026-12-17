'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const files = require('../src/main/files');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'garlic-files-'));

try {
  fs.mkdirSync(path.join(root, 'carpeta b'));
  fs.mkdirSync(path.join(root, 'carpeta a'));
  fs.writeFileSync(path.join(root, 'z.txt'), 'hola');
  fs.writeFileSync(path.join(root, 'a.html'), '<h1>hola</h1>');
  fs.writeFileSync(path.join(root, 'programa.exe'), 'no abrir');

  const roots = files.roots();
  assert.ok(roots.length > 0);
  assert.ok(roots.every((item) => path.isAbsolute(item.path)));
  assert.ok(roots.some((item) => item.kind === 'home'));

  const listing = files.list(root);
  assert.equal(listing.path, fs.realpathSync(root));
  assert.equal(listing.parent, path.dirname(fs.realpathSync(root)));
  assert.equal(listing.truncated, false);
  assert.deepEqual(
    listing.entries.map((entry) => entry.name),
    ['carpeta a', 'carpeta b', 'a.html', 'programa.exe', 'z.txt']
  );
  assert.deepEqual(listing.entries.slice(0, 2).map((entry) => entry.type), ['dir', 'dir']);
  assert.equal(listing.entries.find((entry) => entry.name === 'z.txt').size, 4);

  assert.throws(() => files.list('ruta/relativa'), /absoluta|absolute/i);
  assert.throws(() => files.list(path.join(root, 'no-existe')), /ENOENT/);
  assert.throws(() => files.list(path.join(root, 'z.txt')), /no es una carpeta|not a folder/i);

  const file = files.fileForOpen(path.join(root, 'a.html'));
  assert.equal(file.name, 'a.html');
  assert.equal(file.size, 13);
  assert.equal(fileURLToPath(file.url), path.join(root, 'a.html'));
  assert.throws(() => files.fileForOpen(root), /no es un archivo|not a file/i);

  assert.equal(files.isOpenable('pagina.HTML'), true);
  assert.equal(files.isOpenable('foto.png'), true);
  assert.equal(files.isOpenable('virus.exe'), false);
  assert.equal(files.isOpenable('script.sh'), false);

  assert.equal(files.formatSize(512), '512 B');
  assert.equal(files.formatSize(2048), '2.0 KB');
  assert.equal(files.formatSize(5 * 1024 * 1024), '5.0 MB');

  console.log('files OK');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
