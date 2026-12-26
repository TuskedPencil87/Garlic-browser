'use strict';

// Builds the bundled Linux DOOM 1.10 engine to WebAssembly.
// Requires Emscripten (emcc); see README.md in this directory.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = __dirname;
const srcDir = path.join(root, 'src');
const shimsDir = path.join(root, 'shims');
const webDir = path.join(root, 'web');

const originalPlatform = /^i_(main|system|video|sound|net)\.c$/;
const sources = [
  ...fs.readdirSync(srcDir).filter((f) => f.endsWith('.c') && !originalPlatform.test(f)).map((f) => path.join(srcDir, f)),
  ...fs.readdirSync(shimsDir).filter((f) => f.endsWith('.c')).map((f) => path.join(shimsDir, f))
];

const localSdk = process.env.EMSDK || 'C:/Users/PC-2/AppData/Local/emsdk';
const localEmcc = path.join(localSdk, 'upstream/emscripten', process.platform === 'win32' ? 'emcc.exe' : 'emcc');
const emcc = fs.existsSync(localEmcc) ? localEmcc : (process.platform === 'win32' ? 'emcc.exe' : 'emcc');

function emscriptenEnv() {
  const env = { ...process.env };
  if (fs.existsSync(localEmcc)) {
    env.EMSDK = localSdk.replace(/\\/g, '/');
    env.EMSDK_NODE = path.join(localSdk, 'node/24.19.0_64bit/node.exe');
    env.EMSDK_PYTHON = path.join(localSdk, 'python/3.13.3_64bit/python.exe');
    env.PATH = `${localSdk};${path.join(localSdk, 'upstream/emscripten')};${env.PATH}`;
  }
  return env;
}
fs.mkdirSync(webDir, { recursive: true });

const args = [
  '-O2',
  '-std=gnu89',
  `-I${srcDir}`,
  '-DNORMALUNIX',
  '-DLINUX',
  '-sMODULARIZE=1',
  '-sEXPORT_NAME=createDoomModule',
  '-sALLOW_MEMORY_GROWTH=1',
  '-sINITIAL_MEMORY=32MB',
  '-sMAXIMUM_MEMORY=256MB',
  '-sENVIRONMENT=web',
  '-sINVOKE_RUN=0',
  '-sEXIT_RUNTIME=0',
  '-sNO_DYNAMIC_EXECUTION=1',
  '-sEXPORTED_FUNCTIONS=_main,_garlic_doom_frame,_I_GetFramebuffer,_I_GetPalette,_I_PostKey,_I_PostMouse',
  '-sEXPORTED_RUNTIME_METHODS=FS,HEAPU8,UTF8ToString',
  '-Wno-implicit-function-declaration',
  '-Wno-incompatible-pointer-types',
  '-Wno-int-conversion',
  '-Wno-return-type',
  '-Wno-pointer-to-int-cast',
  '-o', path.join(webDir, 'doom.js'),
  ...sources
];

console.log(`Compiling ${sources.length} C sources with ${emcc}...`);
const result = spawnSync(emcc, args, {
  env: emscriptenEnv(),
  stdio: 'inherit',
  cwd: root
});
if (result.error) console.error(result.error);
if (result.status !== 0) process.exit(result.status || 1);
console.log('DOOM WebAssembly build complete.');
