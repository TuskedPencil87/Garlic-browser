'use strict';

/* Empaqueta Garlic como ejecutable suelto, sin instalador.
 *
 *   npm run package            -> Windows x64 y Linux x64
 *   npm run package:win        -> solo Windows x64
 *   npm run package:linux      -> solo Linux x64
 *   node scripts/package.js linux arm64
 *
 * Salida: dist/Garlic-win32-x64/Garlic.exe y dist/Garlic-linux-x64/Garlic.
 */

const fs = require('node:fs');
const path = require('node:path');
const { packager } = require('@electron/packager');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');
const PLATFORMS = {
  win: { platform: 'win32', name: 'Windows' },
  linux: { platform: 'linux', name: 'Linux' }
};
const ARCHES = new Set(['x64', 'arm64', 'ia32', 'armv7l']);

function shouldIgnore(filePath) {
  // @electron/packager entrega rutas relativas al directorio de la app y ya
  // normalizadas (con '/' aunque estemos en Windows).
  const relative = String(filePath).replace(/\\/g, '/').replace(/^\.?\//, '');

  // Solo se distribuye lo que necesita la aplicación en tiempo de ejecución.
  // No hay dependencias en tiempo de ejecución: Electron viaja fuera del asar.
  if (/^node_modules(\/|$)/.test(relative)) return true;
  // Del motor DOOM solo se distribuye lo que carga la cápsula en tiempo de
  // ejecución; las fuentes C y el script de compilación se quedan fuera.
  if (/^vendor\/doom\/(src|shims)(\/|$)|^vendor\/doom\/build\.js$/.test(relative)) return true;
  if (/^(test|tools|examples|dist|keys)(\/|$)/.test(relative)) return true;
  if (/(^|\/)\.git(\/|$)/.test(relative) || /(^|\/)node_modules\/\.bin(\/|$)/.test(relative)) return true;
  if (/\.(md|log|pem|clove|trenza)$/i.test(relative)) return true;
  if (['estado_sesion.txt', 'package-lock.json', '.gitignore', 'abrir garlic.bat'].includes(relative.toLowerCase())) return true;
  return false;
}

async function main() {
  const [platformArg, archArg] = process.argv.slice(2);
  const selected = platformArg ? [platformArg] : Object.keys(PLATFORMS);
  const arch = archArg || 'x64';

  if (!ARCHES.has(arch)) throw new Error(`Arquitectura no soportada: ${arch}`);

  for (const key of selected) {
    const target = PLATFORMS[key];
    if (!target) throw new Error(`Plataforma desconocida: ${key} (usa win o linux)`);

    console.log(`Empaquetando ${target.name} ${arch}…`);
    const paths = await packager({
      dir: root,
      name: 'Garlic',
      platform: target.platform,
      arch,
      icon: path.join(root, 'assets', 'garlic'),
      electronVersion: pkg.devDependencies.electron,
      out: path.join(root, 'dist'),
      overwrite: true,
      prune: true,
      // Los ejecutables no pueden ejecutarse desde dentro del asar. El glob se
      // aplica a la ruta completa del archivo, por eso empieza con '**/'.
      // El motor WebAssembly y el WAD de DOOM también se desempaquetan para que
      // el protocolo clove:// pueda servirlos sin restricciones.
      asar: { unpack: '**/vendor/{yt-dlp,doom}/**' },
      ignore: shouldIgnore
    });

    for (const output of paths) {
      console.log(`  → ${output}`);
      // Si el glob de asar.unpack falla, el proceso hijo no podría ejecutar el
      // binario. Fallar aquí evita distribuir un paquete roto.
      for (const binary of ['yt-dlp.exe', 'yt-dlp_linux']) {
        const file = path.join(output, 'resources', 'app.asar.unpacked', 'vendor', 'yt-dlp', binary);
        if (!fs.existsSync(file)) throw new Error(`Falta el yt-dlp incluido en ${output}: ${binary}`);
      }
      for (const asset of ['doom.html', 'doom.js', 'doom.wasm', 'doom-loader.js', 'freedoom1.wad.gz']) {
        const file = path.join(output, 'resources', 'app.asar.unpacked', 'vendor', 'doom', 'web', asset);
        if (!fs.existsSync(file)) throw new Error(`Falta el motor DOOM incluido en ${output}: ${asset}`);
      }
    }
  }
  console.log('Listo. Los ejecutables están en dist/.');
}

main().catch((error) => {
  console.error(`Error al empaquetar: ${error.message}`);
  process.exit(1);
});
