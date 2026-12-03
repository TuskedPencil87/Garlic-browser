'use strict';

const $ = (id) => document.getElementById(id);
let current = null;
let activeReview = null;
let editingRuleId = null;
let addressDisplayed = '';

// Estado del explorador de archivos (historial local al panel).
let fsHistory = [];
let fsIndex = -1;
let fsCurrent = null;
let fsSelected = null;
let fsRootsLoaded = false;
let fsRootList = [];
let fsMessage = '';
let fsMessageError = false;
let selectedDownloadId = null;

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

function currentAddress() {
  const url = current && current.activeUrl ? current.activeUrl : '';
  return /newtab\.html$/i.test(url) ? '' : url;
}

function makeRow(text, actions, dataset = null) {
  const row = document.createElement('div');
  row.className = 'list-row';
  if (dataset) {
    for (const [key, value] of Object.entries(dataset)) row.dataset[key] = value;
  }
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

function resetRuleForm() {
  editingRuleId = null;
  $('rule-domain').value = '';
  $('rule-form').querySelector('button[type="submit"]').textContent = 'Añadir';
}

function cloveName(id) {
  const clove = current && current.cloves.find((item) => item.id === id);
  return clove ? clove.name : id;
}

function deleteClove(clove) {
  const tabs = Number(clove.tabCount) || 0;
  const detail = tabs === 1 ? '1 pestaña' : `${tabs} pestañas`;
  if (!window.confirm(`¿Eliminar el diente "${clove.name}"? Se cerrarán ${detail} y se borrarán sus reglas y overrides.`)) {
    return;
  }
  garlic.removeClove(clove.id);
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
    if (rule.id && (rule.source === 'user' || rule.source === 'default')) {
      actions.push(makeAction('✎', 'Editar regla', () => {
        editingRuleId = rule.id;
        $('rule-domain').value = rule.domain;
        select.value = rule.clove;
        $('rule-form').querySelector('button[type="submit"]').textContent = 'Guardar';
        $('rule-domain').focus();
      }));
      actions.push(makeAction('×', 'Eliminar regla', () => {
        if (editingRuleId === rule.id) resetRuleForm();
        garlic.removeRule(rule.id);
      }));
    }
    const source = rule.source === 'user'
      ? 'personalizada'
      : rule.source === 'default' ? 'predeterminada' : `paquete: ${rule.source || '?'}`;
    rules.appendChild(makeRow(
      `${rule.domain} → ${cloveName(rule.clove)} (${source})`,
      actions,
      { ruleId: rule.id || '', source: rule.source || 'rule' }
    ));
  }

  const overrides = $('overrides-list');
  overrides.replaceChildren();
  for (const [domain, cloveId] of Object.entries(current.overrides || {})) {
    overrides.appendChild(makeRow(`${domain} → ${cloveName(cloveId)}`, [
      makeAction('×', 'Eliminar override', () => garlic.removeOverride(domain))
    ], { override: domain }));
  }

  const cloves = $('cloves-list');
  cloves.replaceChildren();
  const customCloves = current.cloves.filter((clove) => !clove.builtIn);
  if (!customCloves.length) {
    const empty = document.createElement('div');
    empty.className = 'list-empty';
    empty.textContent = 'Sin dientes personalizados.';
    cloves.appendChild(empty);
  }
  for (const clove of customCloves) {
    cloves.appendChild(makeRow(
      `${clove.name} · ${clove.tabCount} ${clove.tabCount === 1 ? 'pestaña' : 'pestañas'}`,
      [makeAction('×', 'Eliminar diente', () => deleteClove(clove))],
      { cloveId: clove.id }
    ));
  }
}

async function openPanel() {
  if (filesPanelOpen()) closeFilesPanel();
  if (downloadsPanelOpen()) closeDownloadsPanel();
  await garlic.overlay('rules', true);
  $('panel').classList.remove('hidden');
  renderPanel();
}

async function closePanel() {
  $('panel').classList.add('hidden');
  resetRuleForm();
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
  if (downloadsPanelOpen()) closeDownloadsPanel();
  if (!$('panel').classList.contains('hidden')) await closePanel();
  await garlic.fsPanel(true);
  $('files-panel').classList.remove('hidden');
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
  garlic.fsPanel(false);
}

function bindFiles() {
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
    if (downloadsPanelOpen()) closeDownloadsPanel();
    else if (filesPanelOpen()) closeFilesPanel();
    else if (!$('panel').classList.contains('hidden')) closePanel();
  });
  updateFilesNav();
}

// ---------------------------------------------------------------------------
// Descargas
// ---------------------------------------------------------------------------

function downloadsPanelOpen() {
  return !$('downloads-panel').classList.contains('hidden');
}

function downloadStatusLabel(status) {
  const labels = {
    downloading: 'Descargando',
    paused: 'Pausada',
    completed: 'Completada',
    cancelled: 'Cancelada',
    interrupted: 'Interrumpida'
  };
  return labels[status] || status || 'Descarga';
}

function downloadActive(status) {
  return status === 'downloading' || status === 'paused';
}

function downloadPercent(record) {
  const total = Number(record && record.totalBytes);
  const received = Number(record && record.receivedBytes);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(received) || received < 0) return 0;
  return Math.min(100, Math.max(0, Math.round((received * 100) / total)));
}

function downloadInfo(record) {
  if (!record) return '';
  const received = formatSize(record.receivedBytes);
  const total = formatSize(record.totalBytes);
  return Number(record.totalBytes) > 0 ? `${received} de ${total}` : `${received} descargados`;
}

function currentDownload() {
  if (!current || !selectedDownloadId) return null;
  return (current.downloads || []).find((record) => record.id === selectedDownloadId) || null;
}

function downloadAction(label, title, handler) {
  return makeAction(label, title, (event) => {
    event.stopPropagation();
    handler();
  });
}

function selectDownload(id) {
  selectedDownloadId = id;
  for (const row of $('downloads-list').querySelectorAll('.download-row')) {
    row.classList.toggle('selected', row.dataset.id === id);
  }
  updateDownloadsNav();
}

function updateDownloadsNav() {
  const record = currentDownload();
  const records = current ? current.downloads || [] : [];
  const active = Boolean(record && downloadActive(record.status));

  $('downloads-retry').disabled = !record || (record.status !== 'interrupted' && record.status !== 'cancelled');
  $('downloads-pause').disabled = !active;
  $('downloads-pause').textContent = record && record.status === 'paused' ? 'Reanudar' : 'Pausar';
  $('downloads-cancel').disabled = !active;
  $('downloads-show').disabled = !record;
  $('downloads-open').disabled = !record || record.status !== 'completed';
  $('downloads-remove').disabled = !record;
  $('downloads-clear').disabled = !records.some((item) => !downloadActive(item.status));

  const info = $('downloads-info');
  if (record) info.textContent = `${downloadStatusLabel(record.status)} · ${downloadInfo(record)} · ${record.file}`;
  else info.textContent = `${records.length} descarga(s)`;
}

function renderDownloads(state) {
  const records = state.downloads || [];
  const activeCount = records.filter((record) => downloadActive(record.status)).length;
  const badge = $('downloads-badge');
  badge.textContent = activeCount ? String(activeCount) : '';
  badge.classList.toggle('hidden', activeCount === 0);

  $('downloads-dir').textContent = state.downloadDir || 'Carpeta de descargas del sistema';
  $('downloads-dir').title = state.downloadDir || '';

  if ($('downloads-panel').classList.contains('hidden')) return;
  if (!records.some((record) => record.id === selectedDownloadId)) {
    selectedDownloadId = records.length ? records[0].id : null;
  }

  const list = $('downloads-list');
  list.replaceChildren();
  if (!records.length) {
    const note = document.createElement('div');
    note.className = 'downloads-note';
    note.textContent = 'Todavía no hay descargas. Los archivos que descargues aparecerán aquí.';
    list.appendChild(note);
    updateDownloadsNav();
    return;
  }

  for (const record of records) {
    const row = document.createElement('div');
    row.className = `download-row${record.id === selectedDownloadId ? ' selected' : ''}`;
    row.dataset.id = record.id;
    row.tabIndex = 0;
    row.setAttribute('role', 'option');
    row.title = record.file;

    const main = document.createElement('div');
    main.className = 'download-main';

    const name = document.createElement('span');
    name.className = 'download-name';
    name.textContent = record.name || pathBasename(record.file);

    const meta = document.createElement('span');
    meta.className = 'download-meta';
    meta.textContent = `${downloadStatusLabel(record.status)} · ${downloadInfo(record)}`;

    const bar = document.createElement('div');
    bar.className = 'download-bar';
    const fill = document.createElement('span');
    fill.style.width = `${downloadPercent(record)}%`;
    bar.appendChild(fill);

    main.append(name, meta, bar);

    const actions = document.createElement('div');
    actions.className = 'download-actions';
    if (record.status === 'downloading') {
      actions.appendChild(downloadAction('⏸', 'Pausar descarga', () => garlic.downloadsTogglePause(record.id)));
    }
    if (record.status === 'paused') {
      actions.appendChild(downloadAction('▶', 'Reanudar descarga', () => garlic.downloadsTogglePause(record.id)));
    }
    if (downloadActive(record.status)) {
      actions.appendChild(downloadAction('■', 'Cancelar descarga', () => garlic.downloadsCancel(record.id)));
    }
    if (record.status === 'interrupted' || record.status === 'cancelled') {
      actions.appendChild(downloadAction('↻', 'Reintentar descarga', () => garlic.downloadsRetry(record.id)));
    }
    if (record.status === 'completed') {
      actions.appendChild(downloadAction('↗', 'Abrir archivo', () => garlic.downloadsOpen(record.id)));
    }
    actions.appendChild(downloadAction('×', 'Quitar del historial', () => garlic.downloadsRemove(record.id)));

    row.append(main, actions);
    row.addEventListener('click', () => selectDownload(record.id));
    row.addEventListener('dblclick', () => {
      if (record.status === 'completed') garlic.downloadsOpen(record.id);
      else if (record.status === 'interrupted' || record.status === 'cancelled') garlic.downloadsRetry(record.id);
    });
    row.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (record.status === 'completed') garlic.downloadsOpen(record.id);
      else if (record.status === 'interrupted' || record.status === 'cancelled') garlic.downloadsRetry(record.id);
    });
    list.appendChild(row);
  }

  updateDownloadsNav();
}

function pathBasename(file) {
  return String(file || '').split(/[\\/]/).pop() || 'Descarga';
}

async function openDownloadsPanel() {
  if (filesPanelOpen()) closeFilesPanel();
  if (!$('panel').classList.contains('hidden')) await closePanel();
  await garlic.downloadsPanel(true);
  $('downloads-panel').classList.remove('hidden');
  if (current) renderDownloads(current);
}

function closeDownloadsPanel() {
  if (!downloadsPanelOpen()) return;
  $('downloads-panel').classList.add('hidden');
  garlic.downloadsPanel(false);
}

function bindDownloads() {
  $('downloads-close').addEventListener('click', closeDownloadsPanel);
  $('downloads-choose').addEventListener('click', () => garlic.downloadsChooseDir());
  $('downloads-clear').addEventListener('click', () => garlic.downloadsClear());
  $('downloads-retry').addEventListener('click', () => {
    const record = currentDownload();
    if (record) garlic.downloadsRetry(record.id);
  });
  $('downloads-pause').addEventListener('click', () => {
    const record = currentDownload();
    if (record) garlic.downloadsTogglePause(record.id);
  });
  $('downloads-cancel').addEventListener('click', () => {
    const record = currentDownload();
    if (record) garlic.downloadsCancel(record.id);
  });
  $('downloads-show').addEventListener('click', () => {
    const record = currentDownload();
    if (record) garlic.downloadsShow(record.id);
  });
  $('downloads-open').addEventListener('click', () => {
    const record = currentDownload();
    if (record) garlic.downloadsOpen(record.id);
  });
  $('downloads-remove').addEventListener('click', () => {
    const record = currentDownload();
    if (record) garlic.downloadsRemove(record.id);
  });
  garlic.onDownloadsToggle(() => {
    if (activeReview) return;
    if (downloadsPanelOpen()) closeDownloadsPanel();
    else openDownloadsPanel();
  });
  updateDownloadsNav();
}

function render(state) {
  current = state;
  const railCollapsed = Boolean(state.railCollapsed);
  document.body.classList.toggle('rail-collapsed', railCollapsed);
  $('rail-toggle').textContent = railCollapsed ? '⟩' : '⟨';
  $('rail-toggle').title = railCollapsed
    ? 'Mostrar panel de pestañas (Ctrl+B)'
    : 'Ocultar panel de pestañas (Ctrl+B)';
  $('rail-toggle').setAttribute('aria-label', railCollapsed ? 'Mostrar panel de pestañas' : 'Ocultar panel de pestañas');
  $('rail-expand').classList.toggle('hidden', !railCollapsed);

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

  const address = $('address');
  const previousAddress = addressDisplayed;
  const desiredAddress = currentAddress();
  addressDisplayed = desiredAddress;
  if (document.activeElement !== address || address.value === previousAddress) {
    address.value = desiredAddress;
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
  renderDownloads(state);
}

function runMenuAction(action) {
  if (action === 'install') garlic.requestInstall();
  else if (action === 'key') garlic.requestKey();
  else if (action === 'rules') openPanel();
  else if (action === 'files') openFilesPanel();
  else if (action === 'downloads') openDownloadsPanel();
  else if (action === 'export') garlic.requestExport();
  else if (action === 'import') garlic.requestImport();
}

function bind() {
  $('address').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      garlic.navigate($('address').value);
      $('address').blur();
    } else if (event.key === 'Escape') {
      $('address').value = addressDisplayed;
      $('address').blur();
    }
  });
  $('address').addEventListener('blur', () => {
    $('address').value = addressDisplayed;
  });

  $('back').addEventListener('click', () => garlic.back());
  $('forward').addEventListener('click', () => garlic.forward());
  $('reload').addEventListener('click', () => garlic.reload());
  $('newtab').addEventListener('click', () => garlic.newTab());
  $('rail-toggle').addEventListener('click', () => garlic.toggleRail());
  $('rail-expand').addEventListener('click', () => garlic.toggleRail());
  $('menu').addEventListener('click', () => {
    const rect = $('menu').getBoundingClientRect();
    garlic.openMenu({ x: Math.round(rect.left), y: Math.round(rect.bottom) });
  });
  bindFiles();
  bindDownloads();
  $('panel-close').addEventListener('click', closePanel);
  $('rules-reset').addEventListener('click', () => {
    resetRuleForm();
    garlic.resetRules();
  });

  $('rule-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const domain = $('rule-domain').value;
    const cloveId = $('rule-clove').value;
    if (editingRuleId) garlic.updateRule(editingRuleId, domain, cloveId);
    else garlic.addRule(domain, cloveId);
    resetRuleForm();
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
  garlic.onRailToggle(() => {
    if (activeReview) return;
    garlic.toggleRail();
  });
  garlic.onMenuAction((action) => {
    if (activeReview) return;
    runMenuAction(action);
  });
  garlic.getState().then(render);
}

bind();
