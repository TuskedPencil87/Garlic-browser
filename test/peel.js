'use strict';

const assert = require('node:assert');
const peel = require('../src/main/peel');
const BrowserManager = require('../src/main/browser');

const fakeWebContents = () => ({ isDestroyed() { return false; }, executeJavaScript() { return Promise.resolve(); } });

function managerFor(wc, inserted) {
  const manager = new BrowserManager({}, { cloves: [], tabs: {} }, () => {});
  manager.setPeelLayer = (_wc, key, css) => inserted.set(key, css);
  manager.removePeelLayer = (_wc, key) => inserted.delete(key);
  manager.views.set('t1', {
    view: { webContents: wc },
    tab: { id: 't1', cloveId: 'lectura', peelLevel: 0, peelKeys: [], peelApplied: [] }
  });
  return manager;
}

assert.equal(peel.clamp(-1), 0);
assert.equal(peel.clamp(2.6), 3);
assert.equal(peel.clamp('2'), 2);
assert.equal(peel.clamp('x'), 0);
assert.deepEqual(peel.levels().map((item) => item.id), [0, 1, 2, 3]);
assert.equal(peel.describe(1).name, 'Sin CSS complejo');
assert.equal(peel.keyFor('t1', 1), peel.keyFor('t1', 1));
assert.notEqual(peel.keyFor('t1', 1), peel.keyFor('t1', 2));

const css1 = peel.cssFor(1);
const css2 = peel.cssFor(2);
const css3 = peel.cssFor(3);
assert.match(css1, /animation: none/);
assert.match(css1, /background-image: none/);
assert.doesNotMatch(css1, /video, audio/);
assert.match(css2, /animation: none/);
assert.match(css2, /video, audio, marquee/);
assert.match(css3, /all: revert/);
assert.match(css3, /video, audio, marquee/);
assert.match(peel.preloadScript(), /__GARLIC_INITIAL_LEVEL__/);
assert.match(peel.preloadScript(), /__garlicSetPeel/);

const inserted = new Map();
const wc = fakeWebContents();
const manager = managerFor(wc, inserted);
manager.applyPeel('t1', 1, false);
assert.deepEqual([...inserted.keys()], [peel.keyFor('t1', 1)]);

manager.applyPeel('t1', 2, false);
assert.deepEqual([...inserted.keys()], [peel.keyFor('t1', 1), peel.keyFor('t1', 2)]);

manager.peelCssProvider = () => '.custom { color: red; }';
manager.applyPeel('t1', 3, false);
assert.deepEqual([...inserted.keys()], [
  peel.keyFor('t1', 1),
  peel.keyFor('t1', 2),
  peel.keyFor('t1', 3),
  peel.keyFor('t1', 'clove')
]);

// Bajar de nivel retira las capas que ya no corresponden (reversibilidad).
manager.applyPeel('t1', 1, false);
assert.deepEqual([...inserted.keys()], [peel.keyFor('t1', 1)]);

manager.applyPeel('t1', 0, false);
assert.equal(inserted.size, 0);
assert.equal(manager.views.get('t1').tab.peelLevel, 0);

console.log('Pelado: niveles, CSS acumulativo y reversibilidad correctos.');
