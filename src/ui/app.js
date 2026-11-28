'use strict';

const $ = (id) => document.getElementById(id);
let current = null;
let activeReview = null;
let editingRuleId = null;

// Estado del explorador de archivos (historial local al panel).
let fsHistory = [];
let fsIndex = -1;
let fsCurrent = null;
let fsSelected = null;
let fsRootsLoaded = false;
let fsRootList = [];
let fsMessage = '';
let fsMessageError = false;

function openReview(review) {
  activeReview = review;
  garlic.overlay('review', true);
  $('modal-title').textContent = review.title;
  $('modal-body').textContent = review.body;
  $('modal-confirm').disabled = Boolean(review.blocked);

  const useInput = Boolean(review.input);
  $('modal-input-label').classList.toggle('hidden', !useInput);
  $('modal-input').classList.toggle('hidden', !useInput);
  $('modal-input-label').textContent = review.input ? review.input.label : '';
  $('modal-input').placeholder = review.input && review.input.placeholder ? review.input.placeholder : '';
  $('modal-input').value = '';
  $('modal').classList.remove('hidden');
  if (useInput) $('modal-input').focus();
}

function closeReview(accepted) {
  if (!activeReview) return;
  const token = activeReview.token;
  const passphrase = $('modal-input').value;
  activeReview = null;
  $('modal').classList.add('hidden');
  garlic.overlay('review', false);
  garlic.resolveReview(token, accepted, passphrase);
}

function activeTab() {
  if (!current) return null;
  for (const clove of current.cloves) {
    const tab = (current.tabs[clove.id] || []).find((item) => item.active);
    if (tab) return tab;
  }
  return null;
}

function makeRow(text, actions) {
  const row = document.createElement('div');
  row.className = 'list-row';
  const label = document.createElement('span');
  label.textContent = text;
  row.appendChild(label);
  for (const action of actions) row.appendChild(action);
  return row;
}

function makeAction(label, title, handler) {
  const button = document.createElement('button');
  button.className = 'list-action';
  button.textContent = label;
  button.title = title;
  button.addEventListener('click', handler);
  return button;
}

function renderPanel() {
  if (!current || $('panel').classList.contains('hidden')) return;

  const select = $('rule-clove');
  const selected = select.value;
  select.replaceChildren();
  for (const clove of current.cloves) {
    const option = document.createElement('option');
    option.value = clove.id;
    option.textContent = clove.name;
    select.appendChild(option);
  }
  if (selected && current.cloves.some((clove) => clove.id === selected)) select.value = selected;

  const rules = $('rules-list');
  rules.replaceChildren();
  for (const rule of current.rules || []) {
    const actions = [];
    if (rule.source === 'user') {
      actions.push(makeAction('✎', 'Editar regla', () => {
        editingRuleId = rule.id;
        $('rule-domain').value = rule.domain;
        select.value = rule.clove;
        $('rule-form').querySelector('button[type="submit"]').textContent = 'Guardar';
        $('rule-domain').focus();
      }));
      actions.push(makeAction('×', 'Eliminar regla', () => garlic.removeRule(rule.id)));
    }
    rules.appendChild(makeRow(`${rule.domain} → ${rule.clove} (${rule.source || 'regla'})`, actions));
  }

  const overrides = $('overrides-list');
  overrides.replaceChildren();
  for (const [domain, cloveId] of Object.entries(current.overrides || {})) {
    overrides.appendChild(makeRow(`${domain} → ${cloveId}`, [
      makeAction('×', 'Eliminar override', () => garlic.removeOverride(domain))
    ]));
  }
}

async function openPanel() {
  await garlic.overlay('rules', true);
  $('panel').classList.remove('hidden');
  renderPanel();
}

async function closePanel() {
  $('panel').classList.add('hidden');
  editingRuleId = null;
  $('rule-domain').value = '';
  $('rule-form').querySelector('button[type="submit"]').textContent = 'Añadir';
  await garlic.overlay('rules', false);
}

// ---------------------------------------------------------------------------
// Explorador de archivos
// ---------------------------------------------------------------------------

function filesPanelOpen() {
  return !$('files-panel').classList.contains('hidden');
}

function formatSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '';
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let amount = value / 1024;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  return `${amount >= 10 ? Math.round(amount) : amount.toFixed(1)} ${units[unit]}`;
}

function updateFilesInfo() {
  const info = $('files-info');
  info.textContent = fsMessage || (fsSelected
    ? `${fsSelected.name} · ${formatSize(fsSelected.size)} · doble clic o Abrir`
    : fsCurrent ? `${fsCurrent.total} elementos` : '');
  info.classList.toggle('error', fsMessageError);
}

function setFilesMessage(text, isError = false) {
  fsMessage = text || '';
  fsMessageError = Boolean(isError);
  updateFilesInfo();
}

function updateFilesNav() {
  $('files-back').disabled = fsIndex <= 0;
  $('files-forward').disabled = fsIndex < 0 || fsIndex >= fsHistory.length - 1;
  $('files-up').disabled = !fsCurrent || !fsCurrent.parent;
  $('files-open').disabled = !fsSelected || fsSelected.type !== 'file';
}

function selectFile(entry, row) {
  for (const other of $('files-list').querySelectorAll('.file-row.selected')) {
    other.classList.remove('selected');
  }
  if (!entry || entry.type !== 'file') {
    fsSelected = null;
    updateFilesInfo();
    updateFilesNav();
    return;
  }
  fsSelected = entry;
  if (row) row.classList.add('selected');
  setFilesMessage('');
  updateFilesNav();
}

async function renderFilesResult(result) {
  const list = $('files-list');
  list.replaceChildren();
  fsSelected = null;

  if (!result || !result.ok) {
    setFilesMessage(result ? result.error : 'No se pudo leer la carpeta', true);
    updateFilesNav();
    return;
  }

  $('files-path').textContent = result.path;
  for (const entry of result.entries) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `file-row ${entry.type}${entry.link ? ' link' : ''}`;
    row.dataset.type = entry.type;
    row.setAttribute('role', 'option');
    row.title = entry.path;

    const icon = document.createElement('span');
    icon.className = 'file-icon';
    icon.textContent = entry.type === 'dir' ? '📁' : entry.type === 'file' ? '📄' : '•';

    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = `${entry.name}${entry.link ? ' ↗' : ''}`;

    const size = document.createElement('span');
    size.className = 'file-size';
    size.textContent = entry.type === 'file' ? formatSize(entry.size) : '';

    row.append(icon, name, size);
    row.addEventListener('click', () => {
      if (entry.type === 'dir') filesGo(entry.path);
      else selectFile(entry, row);
    });
    row.addEventListener('dblclick', () => {
      if (entry.type === 'file') openFile(entry.path);
    });
    list.appendChild(row);
  }

  if (result.truncated) {
    const note = document.createElement('div');
    note.className = 'files-note';
    note.textContent = `Mostrando ${result.entries.length} de ${result.total} elementos.`;
    list.appendChild(note);
  }

  setFilesMessage(`${result.total} elementos${result.truncated ? ' (lista limitada)' : ''}`);
  updateFilesNav();
}

async function filesGo(targetPath, record = true) {
  const result = await garlic.fsList(targetPath);
  if (!result || !result.ok) {
    setFilesMessage(result ? result.error : 'No se pudo leer la carpeta', true);
    return false;
  }
  if (record) {
    if (fsIndex < fsHistory.length - 1) fsHistory = fsHistory.slice(0, fsIndex + 1);
    fsHistory.push(result.path);
    fsIndex = fsHistory.length - 1;
  }
  fsCurrent = result;
  if (fsRootList.some((root) => root.path === result.path)) $('files-roots').value = result.path;
  await renderFilesResult(result);
  return true;
}

async function openFile(filePath) {
  setFilesMessage('Abriendo…');
  const result = await garlic.fsOpen(filePath);
  if (!result || !result.ok) {
    setFilesMessage(result ? result.error : 'No se pudo abrir el archivo', true);
    return;
  }
  setFilesMessage(`Abierto en una pestaña: ${result.name}`);
}

async function loadFilesRoots() {
  if (fsRootsLoaded) return;
  fsRootList = await garlic.fsRoots();
  const select = $('files-roots');
  select.replaceChildren();
  for (const root of fsRootList) {
    const option = document.createElement('option');
    option.value = root.path;
    option.textContent = root.name;
    select.appendChild(option);
  }
  fsRootsLoaded = true;
}

async function openFilesPanel() {
  await garlic.fsPanel(true);
  $('files-panel').classList.remove('hidden');
  $('files').classList.add('active');
  if (!fsHistory.length) {
    await loadFilesRoots();
    const start = fsRootList.find((root) => root.kind === 'home') || fsRootList[0];
    if (start) await filesGo(start.path);
  } else {
    updateFilesNav();
  }
}

function closeFilesPanel() {
  if (!filesPanelOpen()) return;
  $('files-panel').classList.add('hidden');
  $('files').classList.remove('active');
  garlic.fsPanel(false);
}

function bindFiles() {
  $('files').addEventListener('click', () => {
    if (filesPanelOpen()) closeFilesPanel();
    else openFilesPanel();
  });
  $('files-close').addEventListener('click', closeFilesPanel);
  $('files-up').addEventListener('click', () => {
    if (fsCurrent && fsCurrent.parent) filesGo(fsCurrent.parent);
  });
  $('files-back').addEventListener('click', () => {
    if (fsIndex > 0) {
      fsIndex -= 1;
      filesGo(fsHistory[fsIndex], false);
    }
  });
  $('files-forward').addEventListener('click', () => {
    if (fsIndex < fsHistory.length - 1) {
      fsIndex += 1;
      filesGo(fsHistory[fsIndex], false);
    }
  });
  $('files-roots').addEventListener('change', (event) => filesGo(event.target.value));
  $('files-open').addEventListener('click', () => {
    if (fsSelected) openFile(fsSelected.path);
  });
  $('files-list').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && fsSelected) openFile(fsSelected.path);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || activeReview) return;
    if (filesPanelOpen()) closeFilesPanel();
    else if (!$('panel').classList.contains('hidden')) closePanel();
  });
  updateFilesNav();
}

function render(state) {
  current = state;
  const rail = $('rail');
  rail.replaceChildren();

  for (const clove of state.cloves) {
    const section = document.createElement('section');
    section.className = `clove${clove.id === state.activeClove ? ' active' : ''}`;

    const head = document.createElement('button');
    head.className = 'clove-head';
    head.textContent = `${clove.name} · ${clove.tabCount}`;
    head.addEventListener('click', () => garlic.activateClove(clove.id));
    section.appendChild(head);

    for (const tab of state.tabs[clove.id] || []) {
      const button = document.createElement('button');
      button.className = `tab${tab.active ? ' active' : ''}`;
      button.title = tab.url;

      const label = document.createElement('span');
      label.textContent = tab.title || tab.url;

      const close = document.createElement('span');
      close.className = 'tab-close';
      close.textContent = '×';
      close.addEventListener('click', (event) => {
        event.stopPropagation();
        garlic.closeTab(tab.id);
      });

      button.appendChild(label);
      button.appendChild(close);
      button.addEventListener('click', () => garlic.activateTab(tab.id));
      section.appendChild(button);
    }

    rail.appendChild(section);
  }

  if (state.packages && state.packages.length) {
    const section = document.createElement('section');
    section.className = 'packages';
    const head = document.createElement('div');
    head.className = 'packages-head';
    head.textContent = `Paquetes · ${state.packages.length}`;
    section.appendChild(head);

    for (const pkg of state.packages) {
      const row = document.createElement('div');
      row.className = 'package';
      const label = document.createElement('span');
      label.textContent = `${pkg.name} (${pkg.type})`;
      label.title = `${pkg.id} · v${pkg.version}`;
      const remove = document.createElement('button');
      remove.className = 'tab-close';
      remove.textContent = '×';
      remove.title = 'Eliminar paquete';
      remove.addEventListener('click', () => garlic.removePackage(pkg.id));
      row.appendChild(label);
      row.appendChild(remove);
      section.appendChild(row);
    }
    rail.appendChild(section);
  }

  const tab = activeTab();
  if (document.activeElement !== $('address')) {
    const blank = tab && /newtab\.html$/i.test(tab.url);
    $('address').value = tab && !blank ? tab.url : '';
  }

  $('reason').textContent = state.status ||
    (state.classification ? `${state.classification.clove} — ${state.classification.reason}` : '');
  $('blocked').textContent = `bloqueados: ${Object.values(state.blocked).reduce((sum, n) => sum + n, 0)}`;

  document.querySelectorAll('[data-peel]').forEach((button) => {
    const level = state.peelLevels && state.peelLevels[Number(button.dataset.peel)];
    if (level) button.title = `${level.name} — ${level.description}`;
    button.classList.toggle('active', Number(button.dataset.peel) === state.peelLevel);
  });

  const peelInfo = $('peel-info');
  if (peelInfo) {
    const info = state.peelInfo || { short: `Nivel ${state.peelLevel}` };
    peelInfo.textContent = `pelado ${state.peelLevel}: ${info.short}`;
    peelInfo.title = info.description || '';
  }

  renderPanel();
}

function bind() {
  $('address').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') garlic.navigate($('address').value);
  });

  $('back').addEventListener('click', () => garlic.back());
  $('forward').addEventListener('click', () => garlic.forward());
  $('reload').addEventListener('click', () => garlic.reload());
  $('newtab').addEventListener('click', () => garlic.newTab());
  $('install').addEventListener('click', () => garlic.requestInstall());
  $('addkey').addEventListener('click', () => garlic.requestKey());
  $('rules').addEventListener('click', openPanel);
  bindFiles();
  $('export').addEventListener('click', () => garlic.requestExport());
  $('import').addEventListener('click', () => garlic.requestImport());
  $('panel-close').addEventListener('click', closePanel);
  $('rules-reset').addEventListener('click', () => {
    editingRuleId = null;
    $('rule-domain').value = '';
    $('rule-form').querySelector('button[type="submit"]').textContent = 'Añadir';
    garlic.resetRules();
  });

  $('rule-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const domain = $('rule-domain').value;
    const cloveId = $('rule-clove').value;
    if (editingRuleId) garlic.updateRule(editingRuleId, domain, cloveId);
    else garlic.addRule(domain, cloveId);
    editingRuleId = null;
    $('rule-domain').value = '';
    $('rule-form').querySelector('button[type="submit"]').textContent = 'Añadir';
  });

  $('clove-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('clove-name').value.trim();
    if (!name) return;
    const result = await garlic.createClove(name);
    if (result && result.ok) {
      $('clove-name').value = '';
      $('rule-clove').value = result.id;
    }
  });

  $('modal-cancel').addEventListener('click', () => closeReview(false));
  $('modal-confirm').addEventListener('click', () => closeReview(true));

  document.querySelectorAll('[data-peel]').forEach((button) => {
    button.addEventListener('click', () => garlic.peel(Number(button.dataset.peel)));
  });

  $('min').addEventListener('click', () => garlic.minimize());
  $('max').addEventListener('click', () => garlic.toggleMaximize());
  $('close').addEventListener('click', () => garlic.closeWindow());

  garlic.onState(render);
  garlic.onReview(openReview);
  garlic.getState().then(render);
}

bind();
