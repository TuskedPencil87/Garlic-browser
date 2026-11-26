'use strict';

const zlib = require('node:zlib');

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;

let crcTable = null;

function table() {
  if (crcTable) return crcTable;
  crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[n] = c >>> 0;
  }
  return crcTable;
}

function crc32(buffer) {
  const t = table();
  let c = 0xffffffff;
  for (const byte of buffer) c = t[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function safeName(name) {
  const normalized = String(name).replace(/\\/g, '/');
  if (normalized.startsWith('/') || normalized.includes(':') || normalized.includes('\0')) {
    throw new Error(`Nombre de archivo no seguro: ${name}`);
  }
  if (normalized.split('/').some((part) => part === '..')) {
    throw new Error(`Ruta no segura: ${name}`);
  }
  return normalized;
}

function findEocd(buffer) {
  const min = Math.max(0, buffer.length - 65557);
  for (let pos = buffer.length - 22; pos >= min; pos -= 1) {
    if (buffer.readUInt32LE(pos) === EOCD_SIGNATURE) return pos;
  }
  throw new Error('ZIP inválido: no se encontró el directorio central');
}

function readZip(buffer) {
  const eocd = findEocd(buffer);
  const count = buffer.readUInt16LE(eocd + 10);
  let pos = buffer.readUInt32LE(eocd + 16);
  const files = [];
  let total = 0;

  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(pos) !== CENTRAL_SIGNATURE) throw new Error('ZIP inválido: entrada de directorio corrupta');

    const method = buffer.readUInt16LE(pos + 10);
    const crc = buffer.readUInt32LE(pos + 16);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLength = buffer.readUInt16LE(pos + 28);
    const extraLength = buffer.readUInt16LE(pos + 30);
    const commentLength = buffer.readUInt16LE(pos + 32);
    const localOffset = buffer.readUInt32LE(pos + 42);
    const name = safeName(buffer.subarray(pos + 46, pos + 46 + nameLength).toString('utf8'));

    if (buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) throw new Error('ZIP inválido: cabecera local corrupta');
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    let data = buffer.subarray(start, start + compressedSize);

    if (method === 8) data = zlib.inflateRawSync(data);
    else if (method !== 0) throw new Error(`Compresión ZIP no soportada: ${method}`);

    if (crc32(data) !== crc) throw new Error(`CRC incorrecto: ${name}`);

    total += data.length;
    if (total > 32 * 1024 * 1024) throw new Error('Paquete demasiado grande');

    if (!name.endsWith('/')) files.push({ name, data: Buffer.from(data) });
    pos += 46 + nameLength + extraLength + commentLength;
  }

  if (files.length > 500) throw new Error('Demasiados archivos en el paquete');
  return files;
}

function writeZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(safeName(file.name), 'utf8');
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data);
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL_SIGNATURE, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL_SIGNATURE, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(EOCD_SIGNATURE, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

module.exports = { readZip, writeZip, crc32 };
