(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const namespace = 'http://www.w3.org/2000/svg';
  const root = document.documentElement;
  const uri = new URL(location.href);
  const full = uri.searchParams.get('view') === 'diagram';
  const scopes = [...document.querySelectorAll('[data-scope]')];
  const perspective = $('perspective');
  const viewport = $('viewport');
  const host = $('blueprint');
  const animateDiagram = globalThis.harbor.createFlow(host);
  const t = (es, en) => root.lang === 'en' ? en : es;
  const keys = [...perspective.options].map(option => option.value);
  const narrow = matchMedia('(max-width: 700px)');
  const filter = uri.searchParams.get('scope');
  let scope = ['both', 'dev', 'prod'].includes(filter) ? filter : narrow.matches ? 'dev' : 'both';
  let zoom = 1;
  let graph, svg, selected;
  if (keys.includes(uri.searchParams.get('map'))) perspective.value = uri.searchParams.get('map');
  if (full) {
    root.classList.add('diagram-page');
    const heading = document.createElement('h1');
    heading.id = 'full-title';
    heading.className = 'sr';
    $('architecture').prepend(heading);
    $('resource-title').setAttribute('aria-level', '2');
    $('open-diagram').hidden = true;
    $('back-home').hidden = false;
  }

  const inks = { traffic: '#3075da', private: '#118c83', delivery: '#8663d2' };
  const accent = {
    database: '#06776e', cache: '#06776e', bucket: '#06776e', queue: '#06776e',
    github: '#583ca2', secrets: '#674aae', jobs: '#674aae', migration: '#674aae', maintenance: '#674aae'
  };
  function element(parent, name, attributes, value) {
    const node = document.createElementNS(namespace, name);
    for (const [key, val] of Object.entries(attributes)) node.setAttribute(key, val);
    if (value !== undefined) node.textContent = value;
    parent.append(node);
    return node;
  }
  function rect(parent, x, y, width, height, fill, stroke, rx = 10) {
    return element(parent, 'rect', { x, y, width, height, rx, fill, stroke });
  }
  function label(parent, x, y, value, size, color, weight = 600, anchor = 'start') {
    return element(parent, 'text', { x, y, fill: color, 'font-size': size, 'font-weight': weight,
      'text-anchor': anchor, stroke: 'none' }, value);
  }

  function area({ x, y, w, h, kind, label: title, note }) {
    const vpc = kind === 'vpc';
    const base = kind === 'dev' ? ['#ecf4ff', '#afcff7', '#1253b4'] :
      kind === 'prod' ? ['#e9f8f6', '#97dacf', '#06685f'] : ['#dff5f0', '#55bcae', '#08665f'];
    const boundary = rect(svg, x, y, w, h, base[0], base[1], 14);
    if (vpc) boundary.setAttribute('stroke-dasharray', '6 4');
    const line = vpc ? y + h - 11 : y + 31;
    if (!vpc) {
      element(svg, 'circle', { cx: x + 23, cy: line - 5, r: 4.5, fill: base[2] });
    }
    label(svg, x + (vpc ? 14 : 35), line, title, vpc ? 12 : 15, base[2], 700);
    label(svg, x + w - 17, line, note, 13, base[2], 600, 'end');
  }

  function card(n) {
    const { x, y, w, h, title, subtitle, vertical, icon } = n;
    const g = element(svg, 'g', { role: 'button', tabindex: 0, 'data-point': n.id,
      'aria-label': [n.env === 'shared' ? t('Compartido', 'Shared') : n.env.toUpperCase(), title, subtitle].filter(Boolean).join(' · ') });
    const ink = accent[n.key] || '#005be0';
    const border = rect(g, x, y, w, h, '#ffffff', '#b7cde3', 10);
    const middle = x + w / 2;
    const cx = vertical ? middle : x + (w < 130 ? 22 : 29);
    const cy = vertical ? y + (subtitle ? 19 : 26) : y + h / 2;
    const tile = rect(g, cx - 17, cy - 17, 34, 34, ink, 'none', 9);
    tile.setAttribute('fill-opacity', vertical ? 0 : .08);
    const mark = element(g, 'use', { x: cx - 11, y: cy - 11, width: 22, height: 22,
      href: '#diagram-' + icon, color: ink, stroke: 'currentColor', 'stroke-width': 1.8,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' });
    const textX = vertical ? middle : cx + 26;
    const anchor = vertical ? 'middle' : 'start';
    const textY = vertical ? cy + 25 : cy + (subtitle ? -1 : 5);
    const name = label(g, textX, textY, title, vertical ? 14 : w < 180 ? 14.5 : 16, '#102c4a', 700, anchor);
    const caption = subtitle && label(g, textX, textY + 19, subtitle, 12.5, '#465f78', 500, anchor);
    // Preview only the path. Selection, details and share URL change on activation.
    g.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') trace(n.id);
    });
    g.addEventListener('pointerleave', () => trace(svg.querySelector('g:focus-visible')?.dataset.point));
    g.addEventListener('focus', () => {
      if (g.matches(':focus-visible')) trace(n.id);
    });
    g.addEventListener('blur', () => trace());
    const activate = () => select(n.id);
    g.addEventListener('click', event => {
      activate();
      if (event.pointerType === 'touch' || matchMedia('(hover: none)').matches) trace(n.id);
    });
    g.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate();
      }
    });
    return active => {
      g.setAttribute('aria-pressed', String(active));
      border.setAttribute('fill', active ? '#0959d9' : '#ffffff');
      border.setAttribute('stroke', active ? '#003db7' : '#b7cde3');
      border.setAttribute('stroke-width', active ? 2 : 1.2);
      mark.setAttribute('color', active ? 'white' : ink);
      tile.setAttribute('fill', active ? 'white' : ink);
      name.setAttribute('fill', active ? 'white' : '#102c4a');
      if (caption) caption.setAttribute('fill', active ? '#edf7ff' : '#465f78');
    };
  }

  let updateCards = [], paths = [], showFlow;

  function trace(id) {
    showFlow(id);
    const neighbors = new Set();
    graph.edges.forEach(({ from, to }, index) => {
      const match = id === from || id === to;
      if (match) neighbors.add(id === from ? to : from);
      paths[index].toggleAttribute('data-traced', match);
    });
    svg.toggleAttribute('data-tracing', Boolean(id));
    for (const card of svg.querySelectorAll('[data-point]')) {
      card.toggleAttribute('data-neighbor', neighbors.has(card.dataset.point));
      card.toggleAttribute('data-origin', card.dataset.point === id);
    }
  }

  function select(id) {
    const node = graph.nodes.find(n => n.id === id) || graph.nodes[0];
    selected = node.id;
    updateCards.forEach((update, i) => update(graph.nodes[i].id === selected));
    const env = node.env;
    $('zone').textContent = env === 'shared' ? t('Compartido', 'Shared') : env.toUpperCase() + ' · fra1';
    $('zone').dataset.zone = env;
    $('resource-title').textContent = node.title;
    $('resource-description').textContent = node.description;
    $('resource-connection').textContent = node.access;
    $('resource-path').textContent = node.source;
    $('resource-link').href = document.querySelector('.repo').href + '/tree/main/' + node.source;
    paths.forEach((path, i) => {
      const { from, to } = graph.edges[i];
      const active = selected === from || selected === to;
      path.setAttribute('stroke-width', active ? 2.5 : 1.6);
      path.setAttribute('opacity', active ? 1 : .65);
    });
    updateURL();
  }

  function updateURL() {
    const url = new URL(location.href);
    url.searchParams.set('lang', root.lang);
    url.searchParams.set('map', perspective.value);
    url.searchParams.set('scope', scope);
    url.searchParams.set('point', selected);
    url.searchParams.set('view', 'diagram');
    url.hash = '';
    $('open-diagram').href = url.href;
    if (full) {
      try { history.replaceState(null, '', url.href); } catch { /* Local file. */ }
      url.searchParams.delete('view');
      url.hash = 'architecture';
      $('back-home').href = url.href;
      document.querySelector('header .brand').href = url.href;
      document.title = 'Goliat Harbor · ' + perspective.selectedOptions[0].textContent;
      $('full-title').textContent = document.title;
    }
  }

  function draw(point) {
    graph = globalThis.harbor.topology(perspective.value, scope, root.lang, narrow.matches);
    for (const button of scopes) button.setAttribute('aria-pressed', String(button.dataset.scope === scope));
    perspective.dispatchEvent(new Event('harbor:sync'));
    const { width, height } = graph;
    host.replaceChildren();
    svg = element(host, 'svg', {
      viewBox: '0 0 ' + width + ' ' + height, width, height, role: 'group',
      'aria-label': perspective.selectedOptions[0].textContent,
      'font-family': 'DM Sans, Arial, sans-serif', 'stroke-width': 1.2, stroke: 'none'
    });
    const defs = element(svg, 'defs', {});
    for (const icon of new Set(graph.nodes.map(n => n.icon))) {
      const symbol = $(icon).cloneNode(true);
      symbol.id = 'diagram-' + icon;
      defs.append(symbol);
    }
    const dots = element(defs, 'pattern', { id: 'dot-grid', width: 16, height: 16, patternUnits: 'userSpaceOnUse' });
    element(dots, 'circle', { cx: 8, cy: 8, r: 1.1, fill: '#d8e6f4' });
    rect(svg, 0, 0, width, height, '#f8fbff', 'none', 0);
    rect(svg, 0, 0, width, height, 'url(#dot-grid)', 'none', 0);
    graph.areas.forEach(area);
    for (const [type, color] of Object.entries(inks)) {
      const marker = element(defs, 'marker', { id: 'arrow-' + type, markerWidth: 7, markerHeight: 8,
        orient: 'auto', refX: 7, refY: 4, markerUnits: 'userSpaceOnUse' });
      element(marker, 'path', { d: 'M0 0 7 4 0 8Z', fill: color });
    }
    paths = graph.edges.map(edge => element(svg, 'path', {
      d: edge.path, fill: 'none', stroke: inks[edge.type], 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      'stroke-dasharray': edge.type === 'delivery' ? '5 5' : 'none', 'marker-end': 'url(#arrow-' + edge.type + ')'
    }));
    showFlow = animateDiagram(svg, graph.edges.map(edge => ({
      ...edge, d: edge.path, color: inks[edge.type]
    })));
    svg.addEventListener('click', event => {
      if (!event.target.closest('[data-point]')) trace();
    });
    updateCards = graph.nodes.map(card);
    select(point);
    resize();
  }

  function resize() {
    // Mobile places the environments in a single column at the same scale.
    const max = scope === 'both' && !graph.stacked ? 1340 : 550;
    const fit = Math.min(viewport.clientWidth, max);
    host.style.width = Math.round(fit * zoom) + 'px';
    const horizontal = viewport.scrollWidth > viewport.clientWidth;
    viewport.toggleAttribute('data-pan', horizontal || viewport.scrollHeight > viewport.clientHeight);
    $('pan-tip').hidden = !horizontal;
    $('scale').textContent = Math.round(zoom * 100) + '%';
    $('zoom-out').disabled = zoom <= .75;
    $('zoom-in').disabled = zoom >= 2.5;
  }
  function frameSelection() {
    const node = graph.nodes.find(n => n.id === selected);
    const center = (node.y + node.h / 2) * host.clientHeight / graph.height;
    const top = graph.stacked && node.env === 'prod' ? center - viewport.clientHeight / 2 : 0;
    viewport.scrollTo(0, top);
  }
  function changeZoom(next) {
    const x = (viewport.scrollLeft + viewport.clientWidth / 2) / host.offsetWidth;
    const y = (viewport.scrollTop + viewport.clientHeight / 2) / host.offsetHeight;
    zoom = next;
    resize();
    viewport.scrollLeft = zoom === 1 ? 0 : x * host.offsetWidth - viewport.clientWidth / 2;
    viewport.scrollTop = zoom === 1 ? 0 : y * host.offsetHeight - viewport.clientHeight / 2;
  }
  $('zoom-out').onclick = () => changeZoom(Math.max(.75, zoom - .25));
  $('zoom-in').onclick = () => changeZoom(Math.min(2.5, zoom + .25));
  $('zoom-fit').onclick = () => changeZoom(1);
  perspective.addEventListener('change', () => {
    if (zoom < 1) zoom = 1;
    draw();
    frameSelection();
  });
  for (const button of scopes) button.addEventListener('click', () => {
    scope = button.dataset.scope;
    zoom = 1;
    const id = scope === 'both' ? selected : selected.replace(/^(prod|dev)-/, scope + '-');
    draw(id);
    frameSelection();
  });
  document.addEventListener('harbor:language', () => draw(selected));
  $('export-svg').addEventListener('click', event => {
    const link = event.currentTarget;
    const copy = svg.cloneNode(true);
    copy.querySelector('[data-flow-layer]')?.remove();
    copy.removeAttribute('data-tracing');
    copy.querySelectorAll('[data-traced]').forEach(node => node.removeAttribute('data-traced'));
    copy.querySelectorAll('g').forEach(node => {
      for (const name of ['tabindex', 'role', 'aria-pressed', 'data-point', 'data-neighbor', 'data-origin']) node.removeAttribute(name);
    });
    const text = new XMLSerializer().serializeToString(copy);
    const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }));
    link.href = url;
    link.download = ['harbor', perspective.value, scope, root.lang].join('-') + '.svg';
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  // Native scrolling on touch devices. On desktop drag the background to pan.
  let drag;
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button || event.target.closest('g') ||
        !viewport.hasAttribute('data-pan') || event.target === viewport) return;
    drag = { x: event.clientX + viewport.scrollLeft, y: event.clientY + viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove', event => {
    if (drag) viewport.scrollTo(drag.x - event.clientX, drag.y - event.clientY);
  });
  viewport.addEventListener('lostpointercapture', () => {
    drag = null;
    viewport.classList.remove('dragging');
  });
  narrow.addEventListener('change', () => {
    zoom = 1;
    draw(selected);
    frameSelection();
  });
  draw(uri.searchParams.get('point'));
  frameSelection();
  new ResizeObserver(resize).observe(viewport);
})();
