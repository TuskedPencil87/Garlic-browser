'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const radioyt = require('../src/main/radioyt');

function request(base, pathname) {
  return new Promise((resolve, reject) => {
    http.get(`${base}${pathname}`, (response) => {
      let body = '';
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body }));
    }).on('error', reject);
  });
}

async function main() {
  assert.equal(radioyt.isValidVideoId('dQw4w9WgXcQ'), true);
  assert.equal(radioyt.isValidVideoId('bad id'), false);
  assert.equal(radioyt.isValidVideoId(''), false);

  const tracks = radioyt.parseSearchEntries({
    entries: [
      {
        id: 'aaaaaaaaaaa',
        title: 'Tema uno',
        channel: 'Canal A',
        duration: '213',
        thumbnails: [{ url: 'pequena.jpg' }, { url: 'grande.jpg' }]
      },
      { title: 'Sin id' },
      { id: 'bbbbbbbbbbb', title: 'Tema dos', uploader: 'Canal B', duration: null }
    ]
  });
  assert.equal(tracks.length, 2);
  assert.equal(tracks[0].id, 'aaaaaaaaaaa');
  assert.equal(tracks[0].title, 'Tema uno');
  assert.equal(tracks[0].channel, 'Canal A');
  assert.equal(tracks[0].duration, 213);
  assert.equal(tracks[0].thumbnail, 'grande.jpg');
  assert.equal(tracks[0].url, 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
  assert.equal(tracks[1].channel, 'Canal B');
  assert.equal(tracks[1].duration, null);

  const format = radioyt.pickAudioFormat({
    formats: [
      { url: 'video', vcodec: 'h264', acodec: 'aac', abr: 256, ext: 'mp4' },
      { url: 'audio', vcodec: 'none', acodec: 'opus', abr: 128, ext: 'webm' }
    ]
  });
  assert.equal(format.url, 'audio');
  assert.equal(radioyt.pickAudioFormat({ url: 'directo' }).url, 'directo');
  assert.equal(radioyt.pickAudioFormat({}), null);

  const withoutHls = radioyt.pickAudioFormat({
    formats: [
      {
        url: 'https://manifest.googlevideo.com/api/manifest/hls_playlist/x',
        protocol: 'm3u8_native',
        abr: 256,
        acodec: 'mp4a.40.2'
      },
      { url: 'https://googlevideo.com/audio', protocol: 'https', abr: 128, vcodec: 'none', acodec: 'opus' }
    ]
  });
  assert.equal(withoutHls.url, 'https://googlevideo.com/audio');

  assert.deepEqual(radioyt.normalizeHeaders({ 'User-Agent': 'ua', n: 3 }), {
    'User-Agent': 'ua',
    n: '3'
  });
  assert.equal(radioyt.formatDuration(65), '1:05');
  assert.equal(radioyt.formatDuration(3661), '1:01:01');
  assert.equal(radioyt.formatDuration('no'), '--:--');

  const engine = radioyt.resolveYtDlp();
  assert.equal(engine.source, 'incluido');
  assert.ok(fs.existsSync(engine.command), 'falta el binario incluido de yt-dlp');

  const status = radioyt.check();
  assert.equal(status.ok, true, status.error || '');
  assert.match(status.version, /^\d{4}\.\d{2}\.\d{2}$/);
  assert.equal(status.source, 'incluido');

  let started = false;
  try {
    const result = await radioyt.ensureServer({ port: 0 });
    assert.equal(result.ok, true, result.error || '');
    started = true;
    assert.match(result.base, /^http:\/\/127\.0\.0\.1:\d+$/);

    const health = await request(result.base, '/health');
    assert.equal(health.status, 200);
    assert.deepEqual(JSON.parse(health.body), { ok: true, service: 'radioyt' });

    const invalid = await request(result.base, '/stream?id=nope');
    assert.equal(invalid.status, 400);

    const missing = await request(result.base, '/otro');
    assert.equal(missing.status, 404);
    console.log('radioyt OK');
  } finally {
    if (started) await radioyt.stopServer();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
