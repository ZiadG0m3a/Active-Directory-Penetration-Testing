import { validateMap } from './validate.js';

const { cytoscape, marked, DOMPurify } = window;
const $ = id => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LAYOUT = { name: 'dagre', rankDir: 'LR', nodeSep: 28, rankSep: 90, padding: 40, animate: false };

let cy, map, groupById, selected = null;
const hiddenGroups = new Set();

// ---------- loading ----------

async function load() {
  let data;
  try {
    const res = await fetch('data/map.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`the server answered ${res.status}`);
    data = await res.text();
  } catch (e) {
    const hint = location.protocol === 'file:' ? '\n\nOpen the page through a local server: node scripts/serve.mjs' : '';
    return showMessage(`Could not load data/map.json: ${e.message}${hint}`);
  }
  try {
    map = JSON.parse(data);
  } catch (e) {
    return showMessage(`data/map.json is not valid JSON:\n${e.message}`);
  }
  const errors = validateMap(map);
  if (errors.length) return showMessage(`Fix these problems in data/map.json:\n\n- ${errors.join('\n- ')}`);
  if (!map.nodes.length) return showMessage('The map is empty. Add nodes to data/map.json.');

  groupById = new Map(map.groups.map(g => [g.id, g]));
  buildGraph();
  buildFilters();
  bindControls();
  selectFromHash();
  maybeShowHint();
}

function showMessage(text) {
  $('message').textContent = text;
  $('message').hidden = false;
}

// First-time cue that nodes are clickable; shown until the first node opens.
function maybeShowHint() {
  let seen = false;
  try { seen = localStorage.getItem('hintSeen') === '1'; } catch { /* storage blocked */ }
  if (!seen && selected === null) $('hint').hidden = false;
}

function hideHint() {
  $('hint').hidden = true;
  try { localStorage.setItem('hintSeen', '1'); } catch { /* storage blocked */ }
}

// ---------- graph ----------

function graphStyle() {
  const css = getComputedStyle(document.documentElement);
  const v = name => css.getPropertyValue(name).trim();
  return [
    { selector: 'node', style: {
      shape: 'round-rectangle', width: 170, height: 'data(height)',
      'background-color': v('--surface'), 'border-width': 2, 'border-color': 'data(color)',
      label: 'data(title)', color: v('--text'), 'font-size': 14, 'font-family': 'system-ui, Segoe UI, sans-serif',
      'text-valign': 'center', 'text-halign': 'center', 'text-wrap': 'wrap', 'text-max-width': 146,
    } },
    { selector: 'edge', style: {
      width: 2, 'line-color': v('--edge'), 'target-arrow-color': v('--edge'), 'target-arrow-shape': 'triangle',
      'curve-style': 'bezier', label: 'data(label)', color: v('--muted'), 'font-size': 12,
      'text-background-color': v('--bg'), 'text-background-opacity': 1, 'text-background-padding': 3,
    } },
    { selector: '.dim', style: { opacity: 0.2 } },
    { selector: 'edge.path', style: { width: 3, 'line-color': v('--accent'), 'target-arrow-color': v('--accent') } },
    { selector: 'node.current', style: { 'border-width': 5, 'background-color': v('--raised') } },
    { selector: '.off', style: { display: 'none' } },
  ];
}

// Lets very long words wrap without breaking normal ones.
const wrappable = title => title.replace(/\S{17,}/g, word => word.replace(/.{16}/gu, '$&\u200b'));

// Box height from the measured, wrapped title, so long titles are not cut off.
function nodeHeight(title) {
  const ctx = (nodeHeight.ctx ??= document.createElement('canvas').getContext('2d'));
  ctx.font = '14px system-ui, "Segoe UI", sans-serif';
  let lines = 1, width = 0;
  for (const word of wrappable(title).split(/[\s\u200b]+/)) {
    const w = ctx.measureText(word + ' ').width;
    if (width && width + w > 142) { lines++; width = 0; }
    lines += Math.floor(w / 142);
    width += w % 142;
  }
  return Math.max(46, lines * 18 + 22);
}

function buildGraph() {
  cy = cytoscape({
    container: $('graph'),
    minZoom: 0.05, maxZoom: 2.5,
    style: graphStyle(),
    elements: {
      nodes: map.nodes.map(n => ({ data: {
        id: 'n:' + n.id, ref: n.id, title: wrappable(n.title), color: groupById.get(n.group).color, height: nodeHeight(n.title),
      } })),
      edges: map.edges.map((e, i) => ({ data: {
        id: 'e:' + i, source: 'n:' + e.from, target: 'n:' + e.to, label: e.label ?? '',
      } })),
    },
    layout: LAYOUT,
  });
  fitView();
  cy.on('tap', 'node', evt => go(evt.target.data('ref')));
  cy.on('tap', evt => { if (evt.target === cy) go(null); });
  cy.on('mouseover', 'node', () => { $('graph').style.cursor = 'pointer'; });
  cy.on('mouseout', 'node', () => { $('graph').style.cursor = ''; });
}

const cyNode = id => cy.getElementById('n:' + id);

// Fit everything, without blowing up small maps.
function fitView() {
  const shown = cy.elements(':visible');
  cy.fit(shown, 40);
  if (cy.zoom() > 1.2) { cy.zoom(1.2); cy.center(shown); }
}

function relayout() {
  cy.elements().not('.off').layout(LAYOUT).run();
  fitView();
}

// ---------- selection: the URL hash is the source of truth ----------

function go(id) {
  if (id === null) history.replaceState(null, '', location.pathname + location.search);
  else if (id !== selected) history.pushState(null, '', '#node=' + encodeURIComponent(id));
  selectFromHash();
}

function selectFromHash() {
  let id = null;
  if (location.hash.startsWith('#node=')) {
    try { id = decodeURIComponent(location.hash.slice(6)); } catch { /* malformed link */ }
  }
  const node = map.nodes.find(n => n.id === id);
  selected = node ? node.id : null;
  cy.elements().removeClass('dim path current');
  $('panel').hidden = !node;
  if (!node) return cy.resize();
  hideHint();

  if (hiddenGroups.has(node.group)) toggleGroup(node.group);
  const target = cyNode(node.id);
  const path = target.union(target.predecessors()).union(target.successors());
  cy.elements().not(path).addClass('dim');
  path.edges().addClass('path');
  target.addClass('current');

  fillPanel(node);
  cy.resize();
  cy.stop();
  const view = { center: { eles: target }, zoom: Math.max(cy.zoom(), 0.8) };
  if (reducedMotion) { cy.zoom(view.zoom); cy.center(target); }
  else cy.animate(view, { duration: 250 });
}

// ---------- panel ----------

DOMPurify.addHook('afterSanitizeAttributes', el => {
  if (el.tagName === 'A' && !(el.getAttribute('href') ?? '').startsWith('#')) {
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
  }
  if (el.tagName === 'INPUT') {
    if (el.type !== 'checkbox') el.remove();
    else el.disabled = true;
  }
});

function groupTag(group) {
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.background = group.color;
  return [dot, group.label];
}

function fillList(section, items) {
  section.hidden = !items.length;
  section.querySelector('ul').replaceChildren(...items.map(item => {
    const li = document.createElement('li');
    li.append(item);
    return li;
  }));
}

function nodeButton(id, label) {
  const button = document.createElement('button');
  button.type = 'button';
  const title = map.nodes.find(n => n.id === id).title;
  button.textContent = label ? `${title} (${label})` : title;
  button.addEventListener('click', () => { go(id); $('node-title').focus(); });
  return button;
}

function fillPanel(node) {
  $('node-group').replaceChildren(...groupTag(groupById.get(node.group)));
  $('node-title').textContent = node.title;
  $('node-notes').innerHTML = DOMPurify.sanitize(marked.parse(node.notes || '*No notes yet.*'), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style', 'id', 'name', 'class'],
  });
  fillList($('node-links'), (node.links ?? []).map(l => {
    const a = document.createElement('a');
    Object.assign(a, { href: l.url, textContent: l.title, target: '_blank', rel: 'noopener noreferrer' });
    return a;
  }));
  fillList($('node-from'), map.edges.filter(e => e.to === node.id).map(e => nodeButton(e.from, e.label)));
  fillList($('node-to'), map.edges.filter(e => e.from === node.id).map(e => nodeButton(e.to, e.label)));
  $('panel').scrollTop = 0;
  $('copy').textContent = 'Copy link';
}

// ---------- filters and search ----------

function buildFilters() {
  $('filters').replaceChildren(...map.groups.map(group => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.group = group.id;
    button.setAttribute('aria-pressed', 'true');
    button.append(...groupTag(group));
    button.addEventListener('click', () => toggleGroup(group.id));
    return button;
  }));
}

function toggleGroup(id) {
  const hide = !hiddenGroups.has(id);
  if (hide) hiddenGroups.add(id); else hiddenGroups.delete(id);
  for (const button of $('filters').children) {
    if (button.dataset.group === id) button.setAttribute('aria-pressed', String(!hide));
  }
  for (const n of map.nodes) if (n.group === id) cyNode(n.id).toggleClass('off', hide);
  if (hide && selected !== null && map.nodes.find(n => n.id === selected).group === id) go(null);
}

function runSearch() {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  $('results').hidden = !words.length;
  if (!words.length) return;
  const phrase = words.join(' ');
  const exact = [], inTitle = [], inNotes = [];
  for (const n of map.nodes) {
    const title = n.title.toLowerCase();
    if (title.includes(phrase)) exact.push(n);
    else if (words.every(w => title.includes(w))) inTitle.push(n);
    else if (words.every(w => `${title} ${(n.notes ?? '').toLowerCase()}`.includes(w))) inNotes.push(n);
  }
  const items = [...exact, ...inTitle, ...inNotes].map(n => {
    const li = document.createElement('li');
    const button = nodeButton(n.id);
    button.addEventListener('click', clearSearch);
    li.append(button);
    return li;
  });
  if (!items.length) {
    const li = document.createElement('li');
    li.textContent = 'No matching nodes';
    items.push(li);
  }
  $('results').replaceChildren(...items);
}

function clearSearch() {
  $('search').value = '';
  $('results').hidden = true;
}

// ---------- controls ----------

function zoomBy(factor) {
  cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
}

function bindControls() {
  $('zoom-in').addEventListener('click', () => zoomBy(1.3));
  $('zoom-out').addEventListener('click', () => zoomBy(1 / 1.3));
  $('fit').addEventListener('click', fitView);
  $('reset').addEventListener('click', relayout);
  $('hint-ok').addEventListener('click', hideHint);
  $('close').addEventListener('click', () => { go(null); $('search').focus(); });
  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $('copy').textContent = 'Copied';
    } catch {
      $('copy').textContent = 'Copy failed';
    }
  });
  $('search').addEventListener('input', runSearch);
  document.querySelector('.search').addEventListener('keydown', e => {
    const buttons = [...$('results').querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement);
    if (e.key === 'Enter' && at < 0 && !$('results').hidden && buttons.length) {
      e.preventDefault();
      buttons[0].click();
    } else if (e.key === 'ArrowDown' && at < buttons.length - 1) {
      e.preventDefault();
      buttons[at + 1].focus();
    } else if (e.key === 'ArrowUp' && at >= 0) {
      e.preventDefault();
      (buttons[at - 1] ?? $('search')).focus();
    }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) $('results').hidden = true; });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('results').hidden) { clearSearch(); $('search').focus(); }
      else if (selected !== null) go(null);
    } else if (e.key === '/' && document.activeElement !== $('search')) {
      e.preventDefault();
      $('search').focus();
    }
  });
  window.addEventListener('popstate', selectFromHash);
}

function labelTheme() {
  $('theme').textContent = document.documentElement.dataset.theme === 'light' ? 'Dark theme' : 'Light theme';
}
$('theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* storage blocked */ }
  labelTheme();
  if (cy) cy.style(graphStyle());
});
labelTheme();
load();
