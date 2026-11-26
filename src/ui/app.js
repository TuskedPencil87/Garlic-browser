'use strict';

const $ = (id) => document.getElementById(id);
let current = null;
let activeReview = null;
let editingRuleId = null;

function openReview(review) {
  activeReview = review;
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

function openPanel() {
  $('panel').classList.remove('hidden');
  renderPanel();
}

function closePanel() {
  $('panel').classList.add('hidden');
  editingRuleId = null;
  $('rule-domain').value = '';
  $('rule-form').querySelector('button[type="submit"]').textContent = 'Añadir';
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
    button.classList.toggle('active', Number(button.dataset.peel) === state.peelLevel);
  });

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
