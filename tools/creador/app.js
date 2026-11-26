'use strict';

/* Creador de páginas .clove para Garlic.
 * Sin dependencias: se abre con doble clic. El proyecto exportado se convierte
 * en .clove con tools/creador/build-clove.js (ZIP + firma Ed25519). */

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

const BASE_CSS = `/* CSS base del creador Garlic */
:root {
  --ink: #242424;
  --muted: #666;
  --line: #dedbd3;
  --panel: #f6f5f1;
  --accent: #3f5d45;
  color-scheme: light;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: #fff;
  color: var(--ink);
  font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.clove-page { max-width: 74ch; margin: 48px auto; padding: 0 24px 72px; }
h1, h2, h3 { line-height: 1.25; margin: 1.5em 0 .5em; }
h1 { font-size: 2.1rem; }
h2 { font-size: 1.55rem; }
h3 { font-size: 1.2rem; }
p { margin: 1em 0; }
ul, ol { padding-left: 1.4em; }
li { margin: .25em 0; }
a { color: var(--accent); text-underline-offset: 3px; }
blockquote {
  margin: 1.5em 0;
  padding: .2em 0 .2em 1em;
  border-left: 3px solid var(--line);
  color: var(--muted);
  font-style: italic;
}
img, video {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 1.5em 0;
  border-radius: 4px;
}
button, .btn {
  display: inline-block;
  padding: 9px 16px;
  border: 1px solid var(--accent);
  border-radius: 4px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}
button:hover, .btn:hover { filter: brightness(.94); }
hr { border: 0; border-top: 1px solid var(--line); margin: 2em 0; }
.section { margin: 2em 0; }
.card {
  margin: 1em 0;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--panel);
}
.card > :first-child { margin-top: 0; }
.grid { display: grid; gap: 16px; margin: 1.5em 0; }
.grid > * { min-width: 0; }
.grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.field { margin: 12px 0; }
.field > span { display: block; margin-bottom: 4px; color: var(--muted); font-size: .9rem; }
input[type="text"], input[type="email"], input[type="password"], input[type="number"],
input[type="search"], textarea, select {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: #fff;
  color: inherit;
  font: inherit;
}
textarea { min-height: 96px; resize: vertical; }
.check { display: flex; align-items: center; gap: 8px; margin: 10px 0; }
.check input { width: auto; }
@media (max-width: 640px) {
  .clove-page { margin: 24px auto; }
  .grid-2, .grid-3 { grid-template-columns: 1fr; }
}`;

const PALETTE = [
  { group: 'Texto', items: [
    ['h1', 'Título H1'], ['h2', 'Título H2'], ['h3', 'Título H3'],
    ['p', 'Párrafo'], ['quote', 'Cita'], ['list', 'Lista']
  ]},
  { group: 'Botones y enlaces', items: [
    ['button', 'Botón'], ['link', 'Enlace']
  ]},
  { group: 'Imágenes y multimedia', items: [
    ['image', 'Imagen'], ['video', 'Vídeo']
  ]},
  { group: 'Formularios', items: [
    ['form', 'Formulario'], ['input', 'Campo de texto'], ['textarea', 'Área de texto'],
    ['select', 'Selector'], ['checkbox', 'Casilla']
  ]},
  { group: 'Secciones y columnas', items: [
    ['section', 'Sección'], ['columns2', 'Dos columnas'], ['columns3', 'Tres columnas'],
    ['card', 'Tarjeta'], ['divider', 'Separador']
  ]}
];

const LABELS = {};
for (const group of PALETTE) for (const [type, label] of group.items) LABELS[type] = label;

const TEXT_TYPES = new Set(['h1', 'h2', 'h3', 'p', 'quote', 'list', 'button', 'link']);
const EDITABLE_INLINE = new Set(['h1', 'h2', 'h3', 'p', 'quote', 'list']);
const CONTAINERS = new Set(['form', 'section', 'columns2', 'columns3', 'card']);
const KNOWN_CLOVES = [
  ['social', 'Social'], ['lectura', 'Lectura'],
  ['trabajo', 'Trabajo'], ['sin-clasificar', 'Sin clasificar']
];
const KNOWN_PERMISSIONS = ['network', 'peel:structure', 'classify'];

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------

function uid() {
  return `e${Date.now().toString(36)}${Math.floor(Math.random() * 1e5).toString(36)}`;
}

function makeElement(type) {
  const defaults = {
    h1: 'Título principal', h2: 'Subtítulo', h3: 'Apartado',
    p: 'Escribe aquí un párrafo. Puedes editarlo directamente en el lienzo.',
    quote: 'Una cita breve.', list: 'Primer elemento\nSegundo elemento\nTercer elemento',
    button: 'Continuar', link: 'Más información'
  };
  const el = { id: uid(), type, text: defaults[type] || '', props: {}, children: [] };
  if (type === 'button' || type === 'link') el.props.href = '';
  if (type === 'image') { el.props.src = ''; el.props.alt = ''; }
  if (type === 'video') el.props.src = '';
  if (type === 'input') { el.props.label = 'Etiqueta'; el.props.name = ''; el.props.placeholder = ''; el.props.inputType = 'text'; }
  if (type === 'textarea') { el.props.label = 'Mensaje'; el.props.name = ''; el.props.placeholder = ''; }
  if (type === 'select') { el.props.label = 'Elige una opción'; el.props.name = ''; el.props.options = 'Opción 1\nOpción 2'; }
  if (type === 'checkbox') { el.props.label = 'Aceptar'; el.props.name = ''; }
  return el;
}

function freshState() {
  return {
    config: {
      id: 'mi-capsula',
      type: 'capsule',
      version: '1.0.0',
      name: 'Mi cápsula',
      cloves: ['sin-clasificar'],
      permissions: [],
      entry: 'index.html',
      hooks: {}
    },
    css: '',
    js: '',
    peelCss: '',
    elements: [],
    selectedId: null
  };
}

let state = freshState();
let previewTimer = null;

const $ = (id) => document.getElementById(id);
const canvas = () => $('canvas');
const preview = () => $('preview');

function setStatus(text, isError = false) {
  const node = $('status');
  node.textContent = text;
  node.classList.toggle('error', Boolean(isError));
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    if (!$('preview-wrap').classList.contains('hidden')) preview().srcdoc = buildDocument();
  }, 180);
}

// ---------------------------------------------------------------------------
// Generación de HTML
// ---------------------------------------------------------------------------

function childrenHtml(el) {
  return (el.children || []).map((child) => toHtml(child, false)).join('\n');
}

function toHtml(el, canvasMode) {
  const p = el.props || {};
  const text = esc(el.text);
  const zone = canvasMode ? `<div class="dropzone" data-container="${esc(el.id)}"></div>` : childrenHtml(el);

  switch (el.type) {
    case 'h1': case 'h2': case 'h3': case 'p':
      return `<${el.type}>${text}</${el.type}>`;
    case 'quote':
      return `<blockquote>${text}</blockquote>`;
    case 'list':
      return `<ul>${String(el.text || '').split('\n').filter((line) => line.trim()).map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`;
    case 'button':
      if (p.href) return `<a class="btn" href="${esc(p.href)}">${text}</a>`;
      return `<button type="button">${text}</button>`;
    case 'link':
      return `<a href="${esc(p.href || '#')}">${text}</a>`;
    case 'image':
      if (!p.src) return '<p class="placeholder">[ imagen sin fuente: edita la propiedad «Fuente» ]</p>';
      return `<img src="${esc(p.src)}" alt="${esc(p.alt || '')}">`;
    case 'video':
      if (!p.src) return '<p class="placeholder">[ vídeo sin fuente: edita la propiedad «Fuente» ]</p>';
      return `<video src="${esc(p.src)}" controls preload="metadata"></video>`;
    case 'input': {
      const label = p.label ? `<span>${esc(p.label)}</span>` : '';
      return `<div class="field"><label>${label}<input type="${esc(p.inputType || 'text')}" name="${esc(p.name || '')}" placeholder="${esc(p.placeholder || '')}"></label></div>`;
    }
    case 'textarea': {
      const label = p.label ? `<span>${esc(p.label)}</span>` : '';
      return `<div class="field"><label>${label}<textarea name="${esc(p.name || '')}" placeholder="${esc(p.placeholder || '')}"></textarea></label></div>`;
    }
    case 'select': {
      const label = p.label ? `<span>${esc(p.label)}</span>` : '';
      const options = String(p.options || '').split('\n').filter((line) => line.trim())
        .map((line) => `<option value="${esc(line.trim())}">${esc(line.trim())}</option>`).join('');
      return `<div class="field"><label>${label}<select name="${esc(p.name || '')}">${options}</select></label></div>`;
    }
    case 'checkbox':
      return `<label class="check"><input type="checkbox" name="${esc(p.name || '')}"> ${esc(p.label || '')}</label>`;
    case 'form':
      return `<form>${zone}</form>`;
    case 'section':
      return `<section class="section">${zone}</section>`;
    case 'columns2':
      return `<div class="grid grid-2">${zone}</div>`;
    case 'columns3':
      return `<div class="grid grid-3">${zone}</div>`;
    case 'card':
      return `<article class="card">${zone}</article>`;
    case 'divider':
      return '<hr>';
    default:
      return '';
  }
}

function buildDocument() {
  const c = state.config;
  const css = String(state.css || '').replace(/<\/style/gi, '<\\/style');
  const js = String(state.js || '').replace(/<\/script/gi, '<\\/script');
  const body = state.elements.map((el) => toHtml(el, false)).join('\n');
  return [
    '<!doctype html>',
    '<html lang="es">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${esc(c.name || 'Página .clove')}</title>`,
    '  <style>',
    BASE_CSS,
    '',
    '  /* --- CSS del autor --- */',
    css,
    '  </style>',
    '</head>',
    '<body>',
    '  <main class="clove-page">',
    body,
    '  </main>',
    '  <script>',
    js,
    '  </script>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Árbol de elementos
// ---------------------------------------------------------------------------

function findEl(id, arr = state.elements, parent = null) {
  if (!id) return null;
  for (let i = 0; i < arr.length; i += 1) {
    const el = arr[i];
    if (el.id === id) return { el, arr, index: i, parent };
    if (el.children) {
      const found = findEl(id, el.children, el);
      if (found) return found;
    }
  }
  return null;
}

function containsId(root, id) {
  if (root.id === id) return true;
  return (root.children || []).some((child) => containsId(child, id));
}

function clearSelectionIfGone() {
  if (state.selectedId && !findEl(state.selectedId)) state.selectedId = null;
}

function reId(el) {
  el.id = uid();
  for (const child of el.children || []) reId(child);
  return el;
}

// ---------------------------------------------------------------------------
// Lienzo
// ---------------------------------------------------------------------------

function selectEl(id) {
  state.selectedId = id;
  for (const node of canvas().querySelectorAll('.el-wrap.selected')) node.classList.remove('selected');
  const node = canvas().querySelector(`.el-wrap[data-id="${id}"]`);
  if (node) node.classList.add('selected');
  renderProps();
}

function toolButton(icon, title, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = icon;
  button.title = title;
  button.dataset.act = action;
  return button;
}

function buildElDom(el) {
  const holder = document.createElement('div');
  holder.innerHTML = toHtml(el, true);
  const node = holder.firstElementChild;
  if (!node) return holder;

  if (EDITABLE_INLINE.has(el.type)) {
    node.contentEditable = 'true';
    node.spellcheck = false;
    node.addEventListener('input', () => {
      el.text = node.innerText.replace(/\n$/, '');
      schedulePreview();
    });
  }

  if (CONTAINERS.has(el.type)) {
    const zone = node.querySelector('.dropzone');
    for (const child of el.children || []) zone.appendChild(buildWrap(child));
  }
  return node;
}

function buildWrap(el) {
  const wrap = document.createElement('div');
  wrap.className = `el-wrap${state.selectedId === el.id ? ' selected' : ''}`;
  wrap.dataset.id = el.id;

  const tools = document.createElement('div');
  tools.className = 'el-tools';
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'handle';
  handle.textContent = '⠿';
  handle.title = 'Arrastrar para reordenar';
  handle.draggable = true;
  tools.append(
    handle,
    toolButton('↑', 'Subir', 'up'),
    toolButton('↓', 'Bajar', 'down'),
    toolButton('⧉', 'Duplicar', 'dup'),
    toolButton('×', 'Eliminar', 'del')
  );

  const body = document.createElement('div');
  body.className = 'el-body';
  body.appendChild(buildElDom(el));

  wrap.append(tools, body);
  wrap.addEventListener('click', (event) => {
    if (event.target.closest('.el-tools')) return;
    selectEl(el.id);
  });
  return wrap;
}

function renderCanvas() {
  const root = canvas();
  root.replaceChildren();
  for (const el of state.elements) root.appendChild(buildWrap(el));
  root.classList.toggle('empty', state.elements.length === 0);
  updateCounts();
  schedulePreview();
}

function updateCounts() {
  let count = 0;
  const walk = (arr) => arr.forEach((el) => { count += 1; walk(el.children || []); });
  walk(state.elements);
  $('counts').textContent = `${count} pieza${count === 1 ? '' : 's'}`;
}

// ---------------------------------------------------------------------------
// Arrastrar y soltar
// ---------------------------------------------------------------------------

function dropTarget(event) {
  const zone = event.target.closest('.dropzone');
  if (zone && canvas().contains(zone)) {
    const found = findEl(zone.dataset.container);
    if (found) return { arr: found.el.children, zone, container: found.el };
  }
  return { arr: state.elements, zone: canvas(), container: null };
}

function indexAt(zone, clientY) {
  const wraps = Array.from(zone.children).filter((node) => node.classList && node.classList.contains('el-wrap'));
  for (let i = 0; i < wraps.length; i += 1) {
    const rect = wraps[i].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) return i;
  }
  return wraps.length;
}

function clearDropMarks() {
  for (const node of document.querySelectorAll('.drag-over')) node.classList.remove('drag-over');
}

function bindDragAndDrop() {
  $('palette').addEventListener('dragstart', (event) => {
    const item = event.target.closest('.palette-item');
    if (!item) return;
    event.dataTransfer.setData('text/plain', `new:${item.dataset.type}`);
    event.dataTransfer.effectAllowed = 'copy';
  });

  canvas().addEventListener('dragstart', (event) => {
    const handle = event.target.closest('.handle');
    if (!handle) return;
    const wrap = handle.closest('.el-wrap');
    event.dataTransfer.setData('text/plain', `move:${wrap.dataset.id}`);
    event.dataTransfer.effectAllowed = 'move';
  });

  canvas().addEventListener('dragover', (event) => {
    if (!Array.from(event.dataTransfer.types).includes('text/plain')) return;
    event.preventDefault();
    clearDropMarks();
    dropTarget(event).zone.classList.add('drag-over');
  });

  canvas().addEventListener('drop', (event) => {
    event.preventDefault();
    clearDropMarks();
    const data = event.dataTransfer.getData('text/plain');
    const [kind, value] = data.split(':');
    const target = dropTarget(event);
    const index = indexAt(target.zone, event.clientY);

    if (kind === 'new') {
      const el = makeElement(value);
      if (!el.type) return;
      target.arr.splice(index, 0, el);
      state.selectedId = el.id;
    } else if (kind === 'move') {
      const found = findEl(value);
      if (!found) return;
      if (target.container && containsId(found.el, target.container.id)) {
        setStatus('Un contenedor no puede entrar en sí mismo.', true);
        renderCanvas();
        return;
      }
      found.arr.splice(found.index, 1);
      let destination = index;
      if (found.arr === target.arr && found.index < index) destination -= 1;
      target.arr.splice(destination, 0, found.el);
      state.selectedId = value;
    } else {
      return;
    }
    setStatus('Pieza colocada.');
    renderCanvas();
    renderProps();
  });

  canvas().addEventListener('click', (event) => {
    const button = event.target.closest('button[data-act]');
    if (!button) return;
    event.stopPropagation();
    const id = button.closest('.el-wrap').dataset.id;
    const found = findEl(id);
    if (!found) return;

    if (button.dataset.act === 'up' && found.index > 0) {
      found.arr.splice(found.index - 1, 0, found.arr.splice(found.index, 1)[0]);
    } else if (button.dataset.act === 'down' && found.index < found.arr.length - 1) {
      found.arr.splice(found.index + 1, 0, found.arr.splice(found.index, 1)[0]);
    } else if (button.dataset.act === 'dup') {
      const copy = reId(JSON.parse(JSON.stringify(found.el)));
      found.arr.splice(found.index + 1, 0, copy);
      state.selectedId = copy.id;
    } else if (button.dataset.act === 'del') {
      found.arr.splice(found.index, 1);
      clearSelectionIfGone();
    }
    renderCanvas();
    renderProps();
  });
}

// ---------------------------------------------------------------------------
// Panel de propiedades
// ---------------------------------------------------------------------------

function addField(box, label, kind, value, onChange, hint) {
  const wrap = document.createElement('label');
  const caption = document.createElement('span');
  caption.textContent = label;
  wrap.appendChild(caption);

  let input;
  if (kind === 'textarea') {
    input = document.createElement('textarea');
    input.rows = 3;
  } else {
    input = document.createElement('input');
    input.type = kind;
  }
  input.value = value == null ? '' : value;
  input.spellcheck = false;
  input.addEventListener('input', () => onChange(input.value));
  wrap.appendChild(input);

  if (hint) {
    const small = document.createElement('small');
    small.textContent = hint;
    wrap.appendChild(small);
  }
  box.appendChild(wrap);
  return input;
}

function addUploadField(box, el) {
  const wrap = document.createElement('div');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Subir archivo…';
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = el.type === 'video' ? 'video/*,image/*' : 'image/*';
  file.className = 'hidden';
  const note = document.createElement('small');
  note.textContent = el.props.src
    ? (el.props.src.startsWith('data:') ? 'Archivo incrustado en el paquete.' : el.props.src)
    : 'Sin fuente. El archivo se incrusta como datos (no necesita permiso network).';

  button.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const chosen = file.files && file.files[0];
    if (!chosen) return;
    if (chosen.size > 8 * 1024 * 1024) {
      setStatus('El archivo supera 8 MB; usa una imagen más pequeña.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      el.props.src = String(reader.result);
      setStatus('Archivo incrustado.');
      renderCanvas();
      renderProps();
    };
    reader.readAsDataURL(chosen);
  });

  wrap.append(button, file, note);
  box.appendChild(wrap);
}

function renderProps() {
  const box = $('props-content');
  box.replaceChildren();
  const found = findEl(state.selectedId);
  if (!found) {
    const note = document.createElement('div');
    note.className = 'empty-note';
    note.textContent = 'Selecciona una pieza del lienzo para editar sus propiedades.';
    box.appendChild(note);
    return;
  }

  const el = found.el;
  const p = el.props || {};
  const heading = document.createElement('div');
  heading.textContent = `${LABELS[el.type] || el.type}`;
  heading.style.fontWeight = '600';
  box.appendChild(heading);

  const changed = (key, value) => {
    p[key] = value;
    renderCanvas();
  };
  const textChanged = (value) => {
    el.text = value;
    renderCanvas();
  };

  if (TEXT_TYPES.has(el.type)) addField(box, 'Texto', 'textarea', el.text, textChanged);

  switch (el.type) {
    case 'button':
      addField(box, 'Enlace (vacío = botón normal)', 'text', p.href, (v) => changed('href', v),
        'Puedes usar clove://id/ para enlaces internos.');
      break;
    case 'link':
      addField(box, 'Destino', 'text', p.href, (v) => changed('href', v), 'Ej.: clove://manifiesto/ o https://…');
      break;
    case 'image':
      addField(box, 'Fuente (URL o datos)', 'text', p.src, (v) => changed('src', v));
      addUploadField(box, el);
      addField(box, 'Texto alternativo', 'text', p.alt, (v) => changed('alt', v));
      break;
    case 'video':
      addField(box, 'Fuente (URL o datos)', 'text', p.src, (v) => changed('src', v));
      addUploadField(box, el);
      break;
    case 'input':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      addField(box, 'Marcador', 'text', p.placeholder, (v) => changed('placeholder', v));
      addField(box, 'Tipo', 'text', p.inputType, (v) => changed('inputType', v), 'text, email, password, number…');
      break;
    case 'textarea':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      addField(box, 'Marcador', 'text', p.placeholder, (v) => changed('placeholder', v));
      break;
    case 'select':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      addField(box, 'Opciones (una por línea)', 'textarea', p.options, (v) => changed('options', v));
      break;
    case 'checkbox':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Configuración del paquete
// ---------------------------------------------------------------------------

function renderConfigChecks() {
  const cloves = $('cfg-cloves');
  cloves.replaceChildren();
  for (const [id, name] of KNOWN_CLOVES) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = id;
    input.checked = state.config.cloves.includes(id);
    input.addEventListener('change', () => {
      state.config.cloves = Array.from(cloves.querySelectorAll('input:checked')).map((node) => node.value);
      updateJsPermission();
    });
    label.append(input, document.createTextNode(name));
    cloves.appendChild(label);
  }

  const perms = $('cfg-permissions');
  perms.replaceChildren();
  for (const permission of KNOWN_PERMISSIONS) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = permission;
    input.checked = state.config.permissions.includes(permission);
    input.addEventListener('change', () => {
      state.config.permissions = Array.from(perms.querySelectorAll('input:checked')).map((node) => node.value);
      if (state.config.permissions.includes('read:dom')) syncConfig();
    });
    label.append(input, document.createTextNode(permission));
    perms.appendChild(label);
  }
}

function updateJsPermission() {
  const enabled = $('cfg-js').checked;
  const has = state.config.permissions.includes('read:dom');
  if (enabled && !has) {
    if (!state.config.cloves.length) {
      state.config.cloves = ['sin-clasificar'];
      renderConfigChecks();
    }
    state.config.permissions.push('read:dom');
  } else if (!enabled && has) {
    state.config.permissions = state.config.permissions.filter((p) => p !== 'read:dom');
  }
  renderConfigChecks();
  setStatus(enabled
    ? 'JavaScript habilitado en Garlic (read:dom).'
    : 'JavaScript desactivado dentro de Garlic.');
}

function syncConfig() {
  $('project-name').value = state.config.name;
  $('cfg-id').value = state.config.id;
  $('cfg-version').value = state.config.version;
  $('cfg-type').value = state.config.type;
  $('cfg-js').checked = state.config.permissions.includes('read:dom');
  $('cfg-peelcss').value = state.peelCss || '';
  renderConfigChecks();
}

function bindConfig() {
  $('project-name').addEventListener('input', (e) => { state.config.name = e.target.value; schedulePreview(); });
  $('cfg-id').addEventListener('input', (e) => { state.config.id = e.target.value; });
  $('cfg-version').addEventListener('input', (e) => { state.config.version = e.target.value; });
  $('cfg-type').addEventListener('change', (e) => { state.config.type = e.target.value; });
  $('cfg-js').addEventListener('change', updateJsPermission);
  $('cfg-peelcss').addEventListener('input', (e) => { state.peelCss = e.target.value; });
  $('css-editor').addEventListener('input', (e) => { state.css = e.target.value; schedulePreview(); });
  $('js-editor').addEventListener('input', (e) => { state.js = e.target.value; schedulePreview(); });
}

// ---------------------------------------------------------------------------
// Proyecto: validación, exportación e importación
// ---------------------------------------------------------------------------

function validateProject() {
  const c = state.config;
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(c.id)) return 'El id debe tener 2–64 caracteres: minúsculas, números y guiones.';
  if (!String(c.name || '').trim()) return 'El nombre del paquete no puede estar vacío.';
  if (!Array.isArray(c.cloves) || !c.cloves.length) return 'Declara al menos un diente.';
  const unknown = (c.permissions || []).filter((p) => p !== 'read:dom' && !KNOWN_PERMISSIONS.includes(p));
  if (unknown.length) return `Permiso desconocido: ${unknown.join(', ')}.`;
  if ((c.permissions || []).includes('read:dom') && !c.cloves.length) return 'read:dom requiere al menos un diente.';
  return null;
}

function projectObject() {
  const hooks = {};
  if (String(state.peelCss || '').trim()) hooks.peelCss = state.peelCss.trim();
  const c = state.config;
  return {
    format: 'garlic-creador',
    version: 1,
    config: {
      id: c.id,
      type: c.type,
      version: String(c.version || '1.0.0'),
      name: String(c.name).trim(),
      cloves: c.cloves.slice(),
      permissions: Array.from(new Set(c.permissions || [])),
      entry: 'index.html',
      hooks
    },
    files: { 'index.html': buildDocument() }
  };
}

function loadProject(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (data.format !== 'garlic-creador' || data.version !== 1) throw new Error('formato no reconocido');
      if (!data.config || !data.files || !data.files['index.html']) throw new Error('proyecto incompleto');
      const saved = data.config;
      state = freshState();
      state.config = {
        id: saved.id || 'mi-capsula',
        type: saved.type || 'capsule',
        version: saved.version || '1.0.0',
        name: saved.name || 'Mi cápsula',
        cloves: Array.isArray(saved.cloves) ? saved.cloves : [],
        permissions: Array.isArray(saved.permissions) ? saved.permissions : [],
        entry: 'index.html',
        hooks: saved.hooks || {}
      };
      state.peelCss = (saved.hooks && saved.hooks.peelCss) || '';
      // El HTML se regenera desde el modelo, así que el proyecto debe traer el modelo.
      if (Array.isArray(data.elements)) state.elements = data.elements;
      else state.elements = [];
      state.css = typeof data.css === 'string' ? data.css : '';
      state.js = typeof data.js === 'string' ? data.js : '';
      renderAll();
      setStatus('Proyecto abierto.');
      if (!Array.isArray(data.elements)) {
        setStatus('Proyecto abierto, pero no traía el modelo editable: el lienzo está vacío.', true);
      }
    } catch (error) {
      setStatus(`No se pudo abrir el proyecto: ${error.message}`, true);
    }
  };
  reader.readAsText(file);
}

// El modelo editable viaja en el JSON para poder reabrir el proyecto.
function projectObjectWithModel() {
  const project = projectObject();
  project.css = state.css;
  project.js = state.js;
  project.peelCss = state.peelCss;
  project.elements = state.elements;
  return project;
}

// ---------------------------------------------------------------------------
// Vista previa, pestañas y ayuda
// ---------------------------------------------------------------------------

function bindTabs() {
  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => {
      for (const other of document.querySelectorAll('.tab')) other.classList.toggle('active', other === tab);
      for (const panel of document.querySelectorAll('.tab-panel')) {
        panel.classList.toggle('hidden', panel.id !== `tab-${tab.dataset.tab}`);
      }
      if (tab.dataset.tab === 'css') $('css-editor').value = state.css;
      if (tab.dataset.tab === 'js') $('js-editor').value = state.js;
    });
  }
}

function bindToolbar() {
  $('btn-preview').addEventListener('click', () => {
    const wrap = $('preview-wrap');
    wrap.classList.toggle('hidden');
    if (!wrap.classList.contains('hidden')) {
      preview().srcdoc = buildDocument();
      setStatus('Vista previa activada.');
    }
  });
  $('preview-reload').addEventListener('click', () => { preview().srcdoc = buildDocument(); });

  $('btn-clear').addEventListener('click', () => {
    if (!state.elements.length || window.confirm('¿Vaciar el lienzo?')) {
      state.elements = [];
      state.selectedId = null;
      renderCanvas();
      renderProps();
      setStatus('Lienzo vaciado.');
    }
  });

  $('btn-export').addEventListener('click', () => {
    // projectObjectWithModel se usa al descargar; conserva el modelo editable.
    const error = validateProject();
    if (error) { setStatus(error, true); return; }
    const project = projectObjectWithModel();
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${project.config.id}.proyecto.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Proyecto descargado: ${anchor.download}`);
  });

  $('btn-load').addEventListener('click', () => $('load-file').click());
  $('load-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) loadProject(file);
    e.target.value = '';
  });

  const helpCommand = () => `node tools\\creador\\build-clove.js "${state.config.id}.proyecto.json" "${state.config.id}.clove"`;
  $('btn-help').addEventListener('click', () => {
    $('help-command').textContent = helpCommand();
    $('help').classList.remove('hidden');
  });
  $('help-close').addEventListener('click', () => $('help').classList.add('hidden'));
  $('help').addEventListener('click', (e) => { if (e.target === $('help')) $('help').classList.add('hidden'); });
  $('help-copy').addEventListener('click', async () => {
    const text = helpCommand();
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Comando copiado.');
    } catch {
      const helper = document.createElement('textarea');
      helper.value = text;
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
      setStatus('Comando copiado.');
    }
  });
}

function buildPalette() {
  const palette = $('palette');
  palette.replaceChildren();
  for (const group of PALETTE) {
    const heading = document.createElement('h3');
    heading.textContent = group.group;
    palette.appendChild(heading);
    for (const [type, label] of group.items) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'palette-item';
      item.draggable = true;
      item.dataset.type = type;
      item.textContent = label;
      palette.appendChild(item);
    }
  }
}

function renderAll() {
  syncConfig();
  $('css-editor').value = state.css;
  $('js-editor').value = state.js;
  renderCanvas();
  renderProps();
}

function init() {
  buildPalette();
  renderConfigChecks();
  bindConfig();
  bindTabs();
  bindToolbar();
  bindDragAndDrop();
  renderAll();
  setStatus('Listo. Arrastra piezas al lienzo.');
}

init();
