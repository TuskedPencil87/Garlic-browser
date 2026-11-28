'use strict';

/* Escritor ZIP mínimo (solo almacenamiento, sin compresión) para el navegador.
 * Genera el mismo formato que src/shared/zip.js de Garlic: entradas sin
 * comprimir, CRC32 y directorio central. No necesita dependencias.
 * Expone window.GarlicZip.writeZip(files) → Uint8Array.
 * También puede usarse desde Node para probarlo: require('./zip.js').
 */

(function (global) {
  const encoder = new TextEncoder();
  let crcTable = null;

  function table() {
    if (crcTable) return crcTable;
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    return crcTable;
  }

  function crc32(bytes) {
    const t = table();
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) c = t[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function safeName(value) {
    const name = String(value).replace(/\\/g, '/');
    if (!name || name.startsWith('/') || name.includes(':') || name.includes('\0')) {
      throw new Error(`Nombre de archivo no seguro: ${value}`);
    }
    if (name.split('/').some((part) => part === '..')) throw new Error(`Ruta no segura: ${value}`);
    return name;
  }

  function u16(value) {
    const out = new Uint8Array(2);
    new DataView(out.buffer).setUint16(0, value & 0xffff, true);
    return out;
  }

  function u32(value) {
    const out = new Uint8Array(4);
    new DataView(out.buffer).setUint32(0, value >>> 0, true);
    return out;
  }

  function concat(parts) {
    let length = 0;
    for (const part of parts) length += part.length;
    const out = new Uint8Array(length);
    let offset = 0;
    for (const part of parts) { out.set(part, offset); offset += part.length; }
    return out;
  }

  function writeZip(files) {
    if (!Array.isArray(files) || !files.length) throw new Error('El ZIP debe contener archivos');

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const name = encoder.encode(safeName(file.name));
      let data = file.data;
      if (data instanceof ArrayBuffer) data = new Uint8Array(data);
      else if (!(data instanceof Uint8Array)) data = encoder.encode(String(data == null ? '' : data));

      const checksum = crc32(data);
      const size = data.length;

      localParts.push(
        concat([
          u32(0x04034b50), // firma local
          u16(20),         // versión necesaria
          u16(0),          // banderas
          u16(0),          // método: almacenar
          u16(0), u16(0),  // hora y fecha DOS
          u32(checksum), u32(size), u32(size),
          u16(name.length), u16(0),
          name, data
        ])
      );

      centralParts.push(
        concat([
          u32(0x02014b50), // firma central
          u16(20), u16(20),
          u16(0), u16(0),
          u16(0), u16(0),
          u32(checksum), u32(size), u32(size),
          u16(name.length), u16(0), u16(0),
          u16(0), u16(0), u32(0),
          u32(offset),
          name
        ])
      );

      offset += 30 + name.length + size;
    }

    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const eocd = concat([
      u32(0x06054b50),
      u16(0), u16(0),
      u16(files.length), u16(files.length),
      u32(centralSize), u32(offset),
      u16(0)
    ]);

    return concat([...localParts, ...centralParts, eocd]);
  }

  const api = { writeZip, crc32, safeName };
  global.GarlicZip = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
