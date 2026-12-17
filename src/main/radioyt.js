'use strict';

// RadioYT para Garlic: busqueda y audio de YouTube sin dependencias npm.
// Usa el yt-dlp incluido en vendor/yt-dlp (sin proyectos ni .venv externos) y
// expone un servidor local solo en 127.0.0.1 para que el elemento <audio> del
// panel pueda reproducir el stream con control de volumen, pausa y busqueda
// dentro de la pista.

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const { execFile, execFileSync } = require('node:child_process');
const { t } = require('./i18n');

const DEFAULT_PORT = 8751;
const CACHE_TTL_MS = 45 * 60 * 1000;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const USER_AGENT = 'Mozilla/5.0 (compatible; Garlic RadioYT/1.0)';

const COMMON_ARGS = [
  '--no-warnings',
  '--no-playlist',
  '--skip-download',
  '--socket-timeout',
  '20'
];

// Intentamos primero sin forzar cliente: YouTube cambia con frecuencia y el
// cliente por defecto suele exponer audio https directo. Si no hay formato
// usable, probamos clientes alternativos.
const PLAYER_ARG_SETS = [
  [],
  ['--extractor-args', 'youtube:player_client=android'],
  ['--extractor-args', 'youtube:player_client=web'],
  ['--extractor-args', 'youtube:player_client=ios']
];

const cache = new Map();
let server = null;

function isValidVideoId(id) {
  return VIDEO_ID_RE.test(String(id || ''));
}

function stripAnsi(text) {
  return String(text || '').replace(/\x1b\[[0-9;]*m/g, '').trim();
}

function friendlyError(error, stderr) {
  const raw = stripAnsi(stderr || (error && error.stderr) || (error && error.message) || error);
  let message = raw.replace(/^(ERROR|Error):\s*/i, '');
  if (!message) message = t('YouTube no respondió.');
  if (error && error.code === 'ETIMEDOUT') message = t('Tiempo de espera agotado al contactar con YouTube.');
  if (error && error.code === 'ENOENT') message = t('No se encontró yt-dlp.');
  return message.slice(0, 400);
}

function which(name) {
  const entries = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const names = process.platform === 'win32' ? [name, `${name}.exe`] : [name];
  for (const dir of entries) {
    for (const candidate of names) {
      const file = path.join(dir, candidate);
      try {
        if (fs.statSync(file).isFile()) return file;
      } catch (_error) {
        // Sigue buscando.
      }
    }
  }
  return null;
}

function bundledYtDlpCandidates() {
  const fileName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp_linux';
  const candidates = [];
  // En la app compilada el binario vive fuera del asar; en desarrollo está en
  // vendor/ dentro del repositorio.
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'app.asar.unpacked', 'vendor', 'yt-dlp', fileName));
  }
  candidates.push(path.join(__dirname, '..', '..', 'vendor', 'yt-dlp', fileName));
  return candidates;
}

function resolveYtDlp() {
  if (process.env.YTDLP_PATH) {
    return { command: process.env.YTDLP_PATH, prefix: [], source: 'YTDLP_PATH' };
  }

  for (const candidate of bundledYtDlpCandidates()) {
    if (!fs.existsSync(candidate)) continue;
    if (process.platform !== 'win32') {
      // El binario se descarga en Windows, así que puede llegar sin bit de
      // ejecución a la compilación de Linux.
      try {
        fs.chmodSync(candidate, 0o755);
      } catch (_error) {
        // Si no se puede chmod, execFile dará un error legible más adelante.
      }
    }
    return { command: candidate, prefix: [], source: 'incluido' };
  }

  const onPath = which('yt-dlp');
  if (onPath) return { command: onPath, prefix: [], source: 'PATH' };

  throw new Error(t('No se encontró el yt-dlp incluido en Garlic. Puedes definir YTDLP_PATH.'));
}

function runYtDlp(args, timeout = 40000) {
  const { command, prefix } = resolveYtDlp();
  return new Promise((resolve, reject) => {
    execFile(
      command,
      [...prefix, ...args],
      { encoding: 'utf8', timeout, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(friendlyError(error, stderr)));
          return;
        }
        const text = stripAnsi(stdout);
        if (!text) {
          reject(new Error(t('YouTube no devolvió información.')));
          return;
        }
        try {
          resolve(JSON.parse(text));
        } catch (_parseError) {
          reject(new Error(t('La respuesta de YouTube no se pudo interpretar.')));
        }
      }
    );
  });
}

function check() {
  try {
    const { command, prefix, source } = resolveYtDlp();
    const stdout = execFileSync(command, [...prefix, '--version'], {
      encoding: 'utf8',
      timeout: 15000,
      windowsHide: true
    });
    return { ok: true, version: stripAnsi(stdout).split(/\r?\n/).pop() || '', source };
  } catch (error) {
    return { ok: false, error: friendlyError(error), source: '' };
  }
}

function parseSearchEntries(info) {
  if (!info || typeof info !== 'object') return [];
  const entries = Array.isArray(info.entries) ? info.entries : [];
  const tracks = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const id = String(entry.id || entry.video_id || '');
    if (!isValidVideoId(id)) continue;

    const thumbnails = Array.isArray(entry.thumbnails) ? entry.thumbnails : [];
    const last = thumbnails.length && thumbnails[thumbnails.length - 1];
    const thumbnail = entry.thumbnail || (last && typeof last === 'object' ? last.url : '') || '';
    const rawDuration = entry.duration;
    const duration = rawDuration === null || rawDuration === undefined
      ? null
      : Number.parseInt(String(rawDuration), 10);

    tracks.push({
      id,
      title: String(entry.title || t('(sin título)')).trim(),
      channel: String(entry.channel || entry.uploader || entry.creator || '').trim(),
      duration: Number.isFinite(duration) ? duration : null,
      thumbnail,
      url: String(entry.webpage_url || entry.original_url || `https://www.youtube.com/watch?v=${id}`)
    });
  }
  return tracks;
}

async function search(query, limit = 20) {
  const text = String(query || '').trim();
  if (!text) return [];
  const count = Math.max(1, Math.min(50, Number.parseInt(String(limit), 10) || 20));
  const info = await runYtDlp([...COMMON_ARGS, '--dump-single-json', '--flat-playlist', `ytsearch${count}:${text}`]);
  return parseSearchEntries(info);
}

function isDirectFormat(format) {
  if (!format || !format.url) return false;
  const protocol = String(format.protocol || '').toLowerCase();
  if (/m3u8|dash|manifest/.test(protocol)) return false;
  const url = String(format.url).toLowerCase();
  return !url.includes('/manifest/')
    && !url.includes('manifest.googlevideo.com')
    && !url.endsWith('.m3u8');
}

function pickAudioFormat(info) {
  if (!info || typeof info !== 'object') return null;
  if (isDirectFormat(info)) return info;
  const formats = (Array.isArray(info.formats) ? info.formats : []).filter(isDirectFormat);
  if (!formats.length) return null;
  const hasAudio = (fmt) => fmt.acodec !== 'none' && fmt.acodec !== null && fmt.acodec !== undefined;
  const audioOnly = formats.filter(
    (fmt) => (fmt.vcodec === 'none' || fmt.vcodec === null || fmt.vcodec === undefined) && hasAudio(fmt)
  );
  const progressive = formats.filter(hasAudio);
  const candidates = audioOnly.length ? audioOnly : (progressive.length ? progressive : formats);
  return candidates.reduce((best, fmt) => {
    const score = (item) => (
      (Number(item.abr) || 0)
      + (Number(item.tbr) || 0) * 0.01
      + (Number(item.filesize || item.filesize_approx) || 0) * 0.000001
    );
    return !best || score(fmt) > score(best) ? fmt : best;
  }, null);
}

function normalizeHeaders(headers) {
  const result = {};
  if (!headers || typeof headers !== 'object') return result;
  for (const [key, value] of Object.entries(headers)) {
    if (value === null || value === undefined) continue;
    result[String(key)] = String(value);
  }
  return result;
}

async function resolve(id) {
  if (!isValidVideoId(id)) throw new Error(t('ID de vídeo no válido.'));
  const cached = cache.get(id);
  if (cached && cached.expiresAt > Date.now()) return cached.source;

  let lastError = null;
  for (const playerArgs of PLAYER_ARG_SETS) {
    let info;
    try {
      info = await runYtDlp([
        ...COMMON_ARGS,
        ...playerArgs,
        '--dump-single-json',
        `https://www.youtube.com/watch?v=${id}`
      ]);
    } catch (error) {
      lastError = error;
      continue;
    }
    const entry = Array.isArray(info.entries) && info.entries.length ? info.entries[0] : info;
    const format = pickAudioFormat(entry);
    if (!format || !format.url) {
      lastError = new Error(t('Este video solo ofrece un stream HLS, no compatible con el reproductor web. Abre la emisión con un reproductor HLS externo, como VLC.'));
      continue;
    }

    const rawDuration = entry && entry.duration;
    const duration = rawDuration === null || rawDuration === undefined
      ? null
      : Number.parseInt(String(rawDuration), 10);
    const source = {
      url: String(format.url),
      headers: normalizeHeaders(format.http_headers || (entry && entry.http_headers) || {}),
      ext: String(format.ext || (entry && entry.ext) || 'webm'),
      duration: Number.isFinite(duration) ? duration : null,
      expiresAt: Date.now() + CACHE_TTL_MS
    };
    cache.set(id, { source, expiresAt: source.expiresAt });
    return source;
  }

  throw lastError || new Error(t('No se pudo resolver el audio de este vídeo.'));
}

async function info(id) {
  try {
    const source = await resolve(id);
    return { ok: true, ext: source.ext, duration: source.duration, direct: isDirectFormat(source) };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function formatDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value < 0) return '--:--';
  const total = Math.floor(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

function sendText(res, status, text, type = 'text/plain; charset=utf-8') {
  if (res.writableEnded) return;
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(text);
}

function proxyAudio(source, request, response, redirects = 0) {
  if (redirects > 5) {
    sendText(response, 502, t('Demasiadas redirecciones al buscar el audio.'));
    return;
  }

  let target;
  try {
    target = new URL(source.url);
  } catch (_error) {
    sendText(response, 502, t('La URL de audio no es válida.'));
    return;
  }

  const headers = { ...source.headers };
  for (const key of Object.keys(headers)) {
    if (/^(host|connection|content-length|transfer-encoding)$/i.test(key)) delete headers[key];
  }
  if (!headers['user-agent']) headers['user-agent'] = USER_AGENT;
  for (const key of ['range', 'if-none-match', 'if-modified-since']) {
    if (request.headers[key]) headers[key] = request.headers[key];
  }

  const library = target.protocol === 'https:' ? https : http;
  const upstream = library.request(
    target,
    { method: request.method === 'HEAD' ? 'HEAD' : 'GET', headers },
    (incoming) => {
      const status = incoming.statusCode || 502;
      if (status >= 300 && status < 400 && incoming.headers.location) {
        incoming.resume();
        proxyAudio(
          { url: new URL(incoming.headers.location, target).toString(), headers: source.headers },
          request,
          response,
          redirects + 1
        );
        return;
      }
      if (status >= 400) {
        incoming.resume();
        sendText(response, 502, t('YouTube no permitió reproducir este audio.'));
        return;
      }

      const outHeaders = { 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
      for (const key of ['content-type', 'content-length', 'content-range', 'etag', 'last-modified']) {
        if (incoming.headers[key]) outHeaders[key] = incoming.headers[key];
      }
      if (!outHeaders['content-type']) outHeaders['content-type'] = source.ext === 'mp4' ? 'audio/mp4' : 'audio/webm';
      response.writeHead(status, outHeaders);
      if (request.method === 'HEAD') {
        incoming.destroy();
        response.end();
        return;
      }
      incoming.pipe(response);
      incoming.on('error', () => response.destroy());
    }
  );

  upstream.on('error', (error) => {
    if (!response.headersSent) sendText(response, 502, t('No se pudo obtener el audio: {error}', { error: friendlyError(error) }));
    else response.destroy();
  });
  request.on('aborted', () => upstream.destroy());
  response.on('close', () => {
    if (!response.writableEnded) upstream.destroy();
  });
  upstream.end();
}

function serveThumbnail(request, response, id) {
  const target = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  const upstream = https.get(target, { headers: { 'user-agent': USER_AGENT } }, (incoming) => {
    if (incoming.statusCode !== 200 || request.method === 'HEAD') {
      incoming.resume();
      if (!response.headersSent) sendText(response, 404, t('Sin miniatura'));
      else response.end();
      return;
    }
    response.writeHead(200, {
      'content-type': 'image/jpeg',
      'cache-control': 'public, max-age=86400'
    });
    incoming.pipe(response);
    incoming.on('error', () => response.destroy());
  });
  upstream.on('error', () => sendText(response, 404, t('Sin miniatura')));
  request.on('aborted', () => upstream.destroy());
}

async function handleRequest(request, response) {
  let url;
  try {
    url = new URL(request.url || '/', 'http://127.0.0.1');
  } catch (_error) {
    sendText(response, 400, t('Petición no válida'));
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendText(response, 405, t('Método no permitido'));
    return;
  }

  if (url.pathname === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ ok: true, service: 'radioyt' }));
    return;
  }

  if (url.pathname !== '/stream' && url.pathname !== '/thumb') {
    sendText(response, 404, t('No encontrado'));
    return;
  }

  const id = String(url.searchParams.get('id') || '');
  if (!isValidVideoId(id)) {
    sendText(response, 400, t('ID de vídeo no válido'));
    return;
  }

  if (url.pathname === '/stream') {
    const source = await resolve(id);
    proxyAudio(source, request, response);
    return;
  }
  serveThumbnail(request, response, id);
}

function ensureServer(options = {}) {
  if (server && server.listening) {
    return Promise.resolve({ ok: true, base: `http://127.0.0.1:${server.address().port}`, port: server.address().port });
  }

  const requested = options.port === undefined ? DEFAULT_PORT : Number(options.port);
  if (!Number.isInteger(requested) || requested < 0 || requested > 65535) {
    return Promise.resolve({ ok: false, error: t('Puerto no válido para el servidor de RadioYT.') });
  }

  server = http.createServer((request, response) => {
    handleRequest(request, response).catch((error) => {
      sendText(response, 502, `RadioYT: ${friendlyError(error)}`);
    });
  });

  return new Promise((resolvePromise) => {
    const onError = (error) => {
      server = null;
      resolvePromise({ ok: false, error: t('No se pudo iniciar RadioYT: {error}', { error: friendlyError(error) }) });
    };
    server.once('error', onError);
    server.listen(requested, '127.0.0.1', () => {
      server.off('error', onError);
      const port = server.address().port;
      resolvePromise({ ok: true, base: `http://127.0.0.1:${port}`, port });
    });
  });
}

function stopServer() {
  cache.clear();
  if (!server) return Promise.resolve(false);
  const target = server;
  server = null;
  return new Promise((resolvePromise) => {
    target.close(() => resolvePromise(true));
  });
}

module.exports = {
  DEFAULT_PORT,
  check,
  ensureServer,
  formatDuration,
  info,
  isValidVideoId,
  normalizeHeaders,
  parseSearchEntries,
  pickAudioFormat,
  resolve,
  resolveYtDlp,
  search,
  stopServer
};
