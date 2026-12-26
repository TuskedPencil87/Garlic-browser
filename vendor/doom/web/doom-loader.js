'use strict';

// Loader for the Linux DOOM 1.10 WebAssembly engine bundled with Garlic.
// Everything runs locally: Freedoom is fetched from the same clove://doom/ origin,
// frames are rendered onto a canvas, and Web Audio plays the WAD sound effects.

(function () {
  const WIDTH = 320;
  const HEIGHT = 200;
  const SCREEN_BYTES = WIDTH * HEIGHT;
  const langParam = new URL(location.href).searchParams.get('lang');
  const es = (langParam || navigator.language || 'en').toLowerCase().startsWith('es');

  const L = es ? {
    loading: 'Cargando Freedoom…',
    starting: 'Iniciando DOOM…',
    play: 'Jugar',
    loadWad: 'Cargar tu WAD…',
    resetWad: 'Usar Freedoom',
    ready: 'Haz clic en la pantalla para capturar el ratón. Pulsa Esc para liberarlo.',
    quit: 'Has salido de DOOM. Pulsa Jugar para volver a empezar.',
    error: 'No se pudo iniciar DOOM:',
    wadError: 'El archivo no parece un WAD válido (cabecera IWAD/PWAD).',
    userWad: 'WAD propio cargado',
    freedoom: 'Freedoom 1 (incluido)',
    hint: '<kbd>WASD</kbd> mover · <kbd>Ctrl</kbd>/<kbd>Espacio</kbd> disparar · <kbd>E</kbd> usar · <kbd>Tab</kbd> mapa · <kbd>Esc</kbd> menú'
  } : {
    loading: 'Loading Freedoom…',
    starting: 'Starting DOOM…',
    play: 'Play',
    loadWad: 'Load your WAD…',
    resetWad: 'Use Freedoom',
    ready: 'Click the screen to lock the mouse. Press Esc to release it.',
    quit: 'You quit DOOM. Press Play to start again.',
    error: 'DOOM could not start:',
    wadError: 'That file does not look like a valid WAD (IWAD/PWAD header).',
    userWad: 'Custom WAD loaded',
    freedoom: 'Freedoom 1 (bundled)',
    hint: '<kbd>WASD</kbd> move · <kbd>Ctrl</kbd>/<kbd>Space</kbd> fire · <kbd>E</kbd> use · <kbd>Tab</kbd> map · <kbd>Esc</kbd> menu'
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const imageData = ctx.createImageData(WIDTH, HEIGHT);
  const pixels32 = new Uint32Array(imageData.data.buffer);
  const paletteLut = new Uint32Array(256);
  const overlay = $('overlay');
  const statusEl = $('status');
  const errorEl = $('error');
  const startBtn = $('start');
  const loadBtn = $('loadWad');
  const resetBtn = $('resetWad');
  const barWad = $('barWad');
  const barReset = $('barReset');
  const wadFile = $('wadFile');

  document.documentElement.lang = es ? 'es' : 'en';
  document.title = 'DOOM · Garlic';
  statusEl.textContent = L.loading;
  startBtn.textContent = L.play;
  loadBtn.textContent = L.loadWad;
  resetBtn.textContent = L.resetWad;
  barWad.textContent = L.loadWad;
  barReset.textContent = L.resetWad;
  $('hint').innerHTML = L.hint;

  let module = null;
  let running = false;
  let frameTimer = 0;
  let freedoomBytes = null;
  let userIwad = null;
  let userIwadName = '';
  let userPwad = null;

  function showOverlay(message, showPlay) {
    overlay.hidden = false;
    statusEl.textContent = message;
    startBtn.hidden = !showPlay;
    loadBtn.hidden = false;
    resetBtn.hidden = !userIwad && !userPwad;
    barReset.hidden = !userIwad && !userPwad;
  }

  function showError(message) {
    errorEl.hidden = false;
    errorEl.textContent = message;
  }

  function clearError() {
    errorEl.hidden = true;
    errorEl.textContent = '';
  }

  const audio = {
    ctx: null,
    master: null,
    voices: new Map(),
    ensure() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.85;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    },
    start(handle, bytes, rate, gain, pan, speed) {
      if (!gain || bytes.length === 0) return;
      const ctx = this.ensure();
      if (!ctx) return;
      const samples = new Float32Array(bytes.length);
      for (let i = 0; i < bytes.length; i += 1) samples[i] = (bytes[i] - 128) / 128;
      const buffer = ctx.createBuffer(1, samples.length, rate);
      buffer.copyToChannel(samples, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = speed;
      const gainNode = ctx.createGain();
      gainNode.gain.value = gain;
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.value = pan;
        source.connect(gainNode).connect(panner).connect(this.master);
      } else {
        source.connect(gainNode).connect(this.master);
      }
      source.start();
      this.voices.set(handle, { source, gainNode, panner, speed });
      source.onended = () => {
        const voice = this.voices.get(handle);
        if (voice && voice.source === source) this.voices.delete(handle);
      };
    },
    stop(handle) {
      const voice = this.voices.get(handle);
      if (!voice) return;
      try { voice.source.stop(); } catch (_) {}
      this.voices.delete(handle);
    },
    stopAll() {
      for (const handle of [...this.voices.keys()]) this.stop(handle);
    },
    isPlaying(handle) {
      return this.voices.has(handle);
    },
    update(handle, gain, pan, speed) {
      const voice = this.voices.get(handle);
      if (!voice) return;
      voice.gainNode.gain.value = gain;
      if (voice.panner) voice.panner.pan.value = pan;
      voice.source.playbackRate.value = speed;
      voice.speed = speed;
    }
  };

  globalThis.garlicDoomAudio = audio;

  function renderFrame() {
    if (!running || !module) return;
    try {
      const fb = module._I_GetFramebuffer();
      const pal = module._I_GetPalette();
      const src = module.HEAPU8.subarray(fb, fb + SCREEN_BYTES);
      const rgb = module.HEAPU8.subarray(pal, pal + 768);
      for (let i = 0; i < 256; i += 1) {
        const o = i * 3;
        paletteLut[i] = (255 << 24) | (rgb[o + 2] << 16) | (rgb[o + 1] << 8) | rgb[o];
      }
      for (let i = 0; i < SCREEN_BYTES; i += 1) pixels32[i] = paletteLut[src[i]];
      ctx.putImageData(imageData, 0, 0);
    } catch (err) {
      globalThis.garlicDoomUI.onError(String(err && err.message || err));
    }
  }

  globalThis.garlicDoomUI = {
    onFrame: renderFrame,
    onError(message) {
      running = false;
      stopFrameLoop();
      showError(message);
      showOverlay(L.error, true);
    },
    onQuit() {
      running = false;
      stopFrameLoop();
      showOverlay(L.quit, true);
    }
  };

  function stopFrameLoop() {
    if (frameTimer) {
      clearInterval(frameTimer);
      frameTimer = 0;
    }
  }

  function startEngine() {
    running = false;
    stopFrameLoop();
    audio.stopAll();
    clearError();
    showOverlay(L.starting, false);

    const wadName = userIwad
      ? (userIwad.hasMap01 ? '/doom/doom2.wad' : '/doom/doom.wad')
      : '/doom/doom.wad';
    const iwadBytes = userIwad ? userIwad.bytes : freedoomBytes;

    createDoomModule({
      locateFile: (file) => file,
      print: (text) => console.log('[DOOM]', text),
      printErr: (text) => console.warn('[DOOM]', text)
    }).then((mod) => {
      module = mod;
      globalThis.garlicDoomModule = mod;
      mod.FS.mkdirTree('/doom');
      mod.FS.writeFile(wadName, iwadBytes);
      if (userPwad) mod.FS.writeFile('/doom/pwad.wad', userPwad);
      try {
        mod._main();
      } catch (err) {
        if (err && err.name === 'ExitStatus') return;
        throw err;
      }
      running = true;
      overlay.hidden = true;
      canvas.focus();
      if (mod._garlic_doom_frame()) {
        frameTimer = setInterval(() => {
          if (!module._garlic_doom_frame()) stopFrameLoop();
        }, 1000 / 35);
      }
      audio.ensure();
    }).catch((err) => {
      showError(String(err && err.message || err));
      showOverlay(L.error, true);
    });
  }

  async function fetchFreedoom() {
    if (freedoomBytes) return freedoomBytes;
    const response = await fetch('freedoom1.wad.gz');
    if (!response.ok) throw new Error(`HTTP ${response.status} loading freedoom1.wad.gz`);
    if (typeof DecompressionStream === 'function') {
      const decompressed = new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
      freedoomBytes = new Uint8Array(await decompressed.arrayBuffer());
    } else {
      freedoomBytes = new Uint8Array(await response.arrayBuffer());
    }
    return freedoomBytes;
  }

  const KEY_CODES = {
    ArrowLeft: 0xac, ArrowRight: 0xae, ArrowUp: 0xad, ArrowDown: 0xaf,
    Escape: 27, Enter: 13, Tab: 9, Backspace: 127, Delete: 127,
    ShiftLeft: 0x80 + 0x36, ShiftRight: 0x80 + 0x36,
    ControlLeft: 0x80 + 0x1d, ControlRight: 0x80 + 0x1d,
    AltLeft: 0x80 + 0x38, AltRight: 0x80 + 0x38,
    Minus: 0x2d, Equal: 0x3d, Space: 32
  };
  for (let i = 1; i <= 12; i += 1) {
    const offset = i <= 10 ? 0x3a + i : 0x56 + (i - 10);
    KEY_CODES[`F${i}`] = 0x80 + offset;
  }

  function doomKey(event) {
    if (KEY_CODES[event.code] !== undefined) return KEY_CODES[event.code];
    if (event.code.startsWith('Key')) return event.code.slice(3).toLowerCase().charCodeAt(0);
    if (event.code.startsWith('Digit')) return event.code.slice(5).charCodeAt(0);
    if (event.key && event.key.length === 1) {
      const code = event.key.toLowerCase().charCodeAt(0);
      if (code <= 126) return code;
    }
    return -1;
  }

  window.addEventListener('keydown', (event) => {
    if (!running || !module) return;
    const code = doomKey(event);
    if (code < 0) return;
    event.preventDefault();
    audio.ensure();
    module._I_PostKey(1, code);
  });

  window.addEventListener('keyup', (event) => {
    if (!running || !module) return;
    const code = doomKey(event);
    if (code < 0) return;
    event.preventDefault();
    module._I_PostKey(0, code);
  });

  window.addEventListener('blur', () => {
    if (!running || !module) return;
    for (const code of Object.values(KEY_CODES)) module._I_PostKey(0, code);
  });

  canvas.addEventListener('click', () => {
    if (!running) return;
    audio.ensure();
    canvas.focus();
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      canvas.requestPointerLock();
    }
  });

  window.addEventListener('mousemove', (event) => {
    if (!running || !module || document.pointerLockElement !== canvas) return;
    const dx = Math.max(-127, Math.min(127, Math.round(event.movementX * 1.5)));
    const dy = Math.max(-127, Math.min(127, Math.round(event.movementY * 1.5)));
    if (dx || dy) module._I_PostMouse(0, dx, -dy);
  });

  window.addEventListener('mousedown', (event) => {
    if (!running || !module) return;
    audio.ensure();
    if (document.pointerLockElement !== canvas) return;
    const buttons = mouseButtons(event.buttons);
    module._I_PostMouse(buttons, 0, 0);
  });

  window.addEventListener('mouseup', (event) => {
    if (!running || !module) return;
    if (document.pointerLockElement !== canvas) return;
    module._I_PostMouse(mouseButtons(event.buttons), 0, 0);
  });

  function mouseButtons(bits) {
    return (bits & 1 ? 1 : 0) | (bits & 4 ? 2 : 0) | (bits & 2 ? 4 : 0);
  }

  function readWadName(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(4, true);
    const table = view.getUint32(8, true);
    const names = new Set();
    for (let i = 0; i < count && table + i * 16 + 8 <= bytes.length; i += 1) {
      let name = '';
      for (let j = 0; j < 8; j += 1) {
        const c = bytes[table + i * 16 + j];
        if (!c) break;
        name += String.fromCharCode(c);
      }
      names.add(name);
    }
    return { hasMap01: names.has('MAP01'), hasE1M1: names.has('E1M1') };
  }

  wadFile.addEventListener('change', async () => {
    const file = wadFile.files && wadFile.files[0];
    wadFile.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const magic = String.fromCharCode(...bytes.subarray(0, 4));
      if (magic !== 'IWAD' && magic !== 'PWAD') throw new Error(L.wadError);
      if (magic === 'IWAD') {
        userIwad = { bytes, ...readWadName(bytes) };
        userIwadName = file.name;
        userPwad = null;
      } else {
        userPwad = bytes;
      }
      startEngine();
    } catch (err) {
      showError(String(err && err.message || err));
      showOverlay(L.error, true);
    }
  });

  startBtn.addEventListener('click', () => startEngine());
  loadBtn.addEventListener('click', () => wadFile.click());
  barWad.addEventListener('click', () => wadFile.click());
  resetBtn.addEventListener('click', () => {
    userIwad = null;
    userIwadName = '';
    userPwad = null;
    startEngine();
  });
  barReset.addEventListener('click', () => resetBtn.click());

  fetchFreedoom().then(() => startEngine()).catch((err) => {
    showError(String(err && err.message || err));
    showOverlay(L.error, false);
  });
})();
