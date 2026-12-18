(() => {
  'use strict';
  const { excerpts, environments, maps, setup, tfvars, invalidField, stages, rows, csv } = globalThis.harbor;
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const svgNS = 'http://www.w3.org/2000/svg';
  const repository = $('.repo').href;
  const languageKey = 'goliat-harbor.language';
  const localized = [
    ...all('[data-en]').map(el => [el, null, [el.textContent, el.dataset.en]]),
    ...all('[data-label]').map(el => [el, 'aria-label', [el.ariaLabel ?? el.getAttribute('aria-label'), el.dataset.label]]),
    ...all('[data-path]').map(el => [el, 'href', [el.href, repository + '/wiki/' + el.dataset.path]]),
    [$('title'), null, [document.title, 'Goliat Harbor · Terraform platform for DigitalOcean']]
  ];
  let language = 'es';
  const views = all('[data-map]').map(button => button.dataset.map);
  let environment = 'shared';
  let diagram = 'platform';
  let component = maps.app.start;
  let stage = 0;
  let step = 'config';

  const t = pair => pair[language === 'es' ? 0 : 1];

  function pressed(group, value) {
    for (const button of all('button[data-' + group + ']')) {
      button.setAttribute('aria-pressed', String(button.dataset[group] === value));
    }
  }

  const animatePreview = globalThis.harbor.createFlow($('.plate'), true);
  function connectFork() {
    const svg = $('.fork svg');
    const { width, height, left } = svg.getBoundingClientRect();
    if (!width) return;
    const split = height * .48 + .5;
    const branches = all('.fork i').map((branch, index) => {
      const bounds = branch.getBoundingClientRect();
      const x = index ? bounds.right - left - .5 : bounds.left - left + .5;
      const bend = x + (index ? -8 : 8);
      return {
        env: index ? 'prod' : 'dev', step: 0, color: index ? '#44ffda' : '#59bcff',
        d: 'M' + width / 2 + ' 0V' + split + 'H' + bend + 'Q' + x + ' ' + split + ' ' + x + ' ' + (split + 8) + 'V' + height
      };
    });
    animatePreview(svg, branches.filter(b => environment === 'shared' || b.env === environment));
  }

  // Draw only the relationships in the active view. Measure the real HTML
  // buttons so the lines track the layout at small widths or after zooming.
  function connect() {
    if (diagram === 'platform') return connectFork();
    const svg = $('#connections');
    const routes = [];
    const origin = svg.getBoundingClientRect();
    const boxes = all('#nodes button').map(node => {
      const rect = node.getBoundingClientRect();
      return {
        x: rect.x + rect.width / 2 - origin.x, y: rect.y + rect.height / 2 - origin.y,
        w: rect.width / 2, h: rect.height / 2
      };
    });
    const paths = maps[diagram].links.map(([from, to]) => {
      const line = document.createElementNS(svgNS, 'path');
      const a = boxes[from], b = boxes[to];
      const sameRow = Math.abs(b.y - a.y) < 1;
      const direction = b.y > a.y ? 1 : -1;
      const middle = (a.y + b.y) / 2;
      if (sameRow) {
        line.setAttribute('d', 'M' + (a.x + a.w) + ' ' + a.y + ' H' + (b.x - b.w));
      } else {
        const start = a.y + a.h * direction;
        const end = b.y - b.h * direction;
        // A small fan-out separates each line at a shared endpoint.
        const delta = Math.sign(b.x - a.x) * Math.min(a.w, b.w) * 0.52;
        const x1 = a.x + delta, x2 = b.x - delta;
        line.setAttribute('d', 'M' + x1 + ' ' + start + ' C' +
          x1 + ' ' + middle + ' ' + x2 + ' ' + middle + ' ' + x2 + ' ' + end);
      }
      if (component === from || component === to) {
        line.classList.add('active');
        routes.push({ d: line.getAttribute('d'), step: component === to ? 0 : 1, color: '#46ffdb' });
      }
      return line;
    });
    svg.replaceChildren(...paths.sort((a, b) => a.classList.length - b.classList.length));
    animatePreview(svg, routes);
  }

  function showComponent(index) {
    component = index;
    pressed('node', String(index));
    const node = maps[diagram].nodes[index];
    showDetail(node, 'tree/main/' + node.source);
    connect();
  }

  function showDetail(node, path) {
    $('#kind').textContent = t(node.kind);
    $('#component').textContent = t(node.title);
    $('#description').textContent = t(node.description);
    $('#contract').hidden = !node.contract;
    $('#contract').textContent = node.contract ?? '';
    const source = $('#source');
    source.href = repository + '/' + path;
    if (diagram === 'platform' && $('#excerpt').showModal) {
      source.dataset.excerpt = environment === 'shared' ? 'registry' : environment;
      source.setAttribute('aria-haspopup', 'dialog');
      source.querySelector('use').setAttribute('href', '#api');
    } else {
      delete source.dataset.excerpt;
      source.removeAttribute('aria-haspopup');
      source.querySelector('use').setAttribute('href', '#external');
    }
  }

  function showEnvironment(key) {
    environment = key;
    pressed('env', key);
    connectFork();
    showDetail(environments[key], environments[key].source);
  }

  function drawDiagram() {
    pressed('map', diagram);
    $('#platform').hidden = diagram !== 'platform';
    $('.canvas').hidden = diagram === 'platform';
    if (diagram === 'platform') {
      showEnvironment(environment);
      return;
    }
    const buttons = maps[diagram].nodes.map((node, i) => {
      const button = document.createElement('button');
      button.dataset.node = String(i);
      const icon = document.createElementNS(svgNS, 'svg');
      const use = document.createElementNS(svgNS, 'use');
      use.setAttribute('href', '#' + node.icon);
      icon.setAttribute('aria-hidden', 'true');
      icon.append(use);
      const label = document.createElement('span');
      label.textContent = t(node.title);
      button.append(icon, label);
      button.addEventListener('click', () => showComponent(i));
      return button;
    });
    $('#nodes').replaceChildren(...buttons);
    showComponent(component);
  }

  function drawReport() {
    const format = new Intl.NumberFormat(language === 'es' ? 'es-ES' : 'en-US');
    const max = Math.max(...rows.map(row => row[2]));
    const bars = rows.map(([name, , tonnes]) => {
      const row = document.createElement('li');
      const bar = document.createElement('i');
      bar.style.setProperty('--value', (100 * tonnes / max) + '%');
      row.append(name, bar, format.format(tonnes));
      return row;
    });
    $('#berths').replaceChildren(...bars);
    const body = $('#report tbody');
    body.replaceChildren();
    for (const row of rows) {
      const tr = body.insertRow();
      for (const value of row) {
        tr.insertCell().textContent = typeof value === 'string' ? value : format.format(value);
      }
    }
    const total = index => format.format(rows.reduce((sum, row) => sum + row[index], 0));
    $('#calls').textContent = total(1);
    $('#tonnes').textContent = total(2);

    const data = stages[stage];
    const ready = stage === stages.length - 1;
    all('.steps li').forEach((el, i) => {
      if (i === stage) el.setAttribute('aria-current', 'step');
      else el.removeAttribute('aria-current');
    });
    $('#story').textContent = t(data.text);
    $('#endpoint').textContent = data.command;
    $('#chart').hidden = ready;
    $('#report').hidden = !ready;
    $('#download').hidden = !ready;
    $('#advance').hidden = ready;
    $('#reset').hidden = stage === 0;
    if (!ready) $('#advance').textContent = t(data.action);
  }

  function highlight(target, snippet) {
    // Keep user input as text even inside quotes. Highlight only known tokens.
    const fragments = snippet.split(/("[^"]*"|\b(?:terraform|resource|common|environment|true|false)\b| -\S+)/g);
    target.replaceChildren(...fragments.map((part, i) => {
      if (i % 2 === 0) return part;
      const token = document.createElement('span');
      token.className = part.startsWith('"') ? 'value' : part.startsWith(' -') ? 'flag' : 'keyword';
      token.textContent = part;
      return token;
    }));
    target.parentElement.scrollLeft = 0;
  }

  // With scripts disabled the links still open the source on GitHub.
  const dialog = $('#excerpt');
  if (dialog.showModal) {
    for (const link of all('[data-excerpt], #source')) {
      if (link.dataset.excerpt) link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (!link.dataset.excerpt || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const key = link.dataset.excerpt;
        const excerpt = excerpts[key];
        const isEnv = key === 'dev' || key === 'prod';
        $('#excerpt-title').textContent = isEnv ? t(environments[key].kind) :
          link.querySelector('h3')?.textContent ?? $('#component').textContent;
        const save = $('#save-env');
        save.hidden = !isEnv;
        $('#excerpt-label').hidden = isEnv;
        if (isEnv) {
          save.download = key + '.tfvars';
          save.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(excerpt.code + '\n');
        }
        $('#excerpt-path').textContent = excerpt.path;
        $('#full-file').href = repository + '/blob/main/' + excerpt.path;
        highlight($('#excerpt-code'), excerpt.code);
        dialog.showModal();
        dialog.scrollTop = 0;
      });
    }
    $('#dismiss').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    });
  }

  const errors = {
    project: ['Usa de 3 a 20 letras minúsculas, cifras o guiones. Empieza por una letra y termina en letra o cifra.',
      'Use 3 to 20 lowercase letters, digits or hyphens. Start with a letter and end with a letter or digit.'],
    region: ['Elige una región disponible.', 'Choose an available region.'],
    repository: ['Indica el repositorio como propietario/proyecto.', 'Enter the repository as owner/project.']
  };

  function drawGuide() {
    pressed('step', step);
    const values = [$('#project').value, $('#region').value, $('#repository').value];
    const error = invalidField(...values);
    const hcl = tfvars(...values);
    for (const field of all('.fields input, .fields select')) {
      field.setAttribute('aria-invalid', String(field.id === error));
    }
    $('#field-error').hidden = !error;
    $('#field-error').textContent = error ? t(errors[error]) : '';
    $('#snippet-file').textContent = setup[step].label;
    $('#copy').disabled = !!error;
    $('#save').setAttribute('aria-disabled', String(!!error));
    if (hcl) $('#save').href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(hcl + '\n');
    else $('#save').removeAttribute('href');
    highlight($('#commands'), error ? '' : (step === 'config' ? hcl : setup[step].command));
    $('#hint').textContent = error ? t(errors[error]) : t(setup[step].hint);
    $('#copy-status').textContent = '';
  }

  function render(next) {
    language = next === 'en' ? 'en' : 'es';
    document.documentElement.lang = language;
    for (const [el, attribute, translations] of localized) {
      if (attribute) el.setAttribute(attribute, t(translations));
      else el.textContent = t(translations);
    }
    pressed('language', language);
    $('#readme').href = repository + '/blob/main/' + t(['README.es.md', 'README.md']);
    drawDiagram();
    drawReport();
    drawGuide();
    document.dispatchEvent(new Event('harbor:language'));
  }

  for (const button of all('[data-language]')) {
    button.addEventListener('click', () => {
      render(button.dataset.language);
      try {
        localStorage.setItem(languageKey, language);
        const url = new URL(location.href);
        url.searchParams.set('lang', language);
        history.replaceState(null, '', url.href);
      } catch {
        // A local file or private window can disallow storage or history.
      }
    });
  }
  function changeView(view) {
    diagram = view;
    if (maps[diagram]) component = maps[diagram].start;
    drawDiagram();
  }
  for (const button of all('[data-env]')) {
    button.addEventListener('click', () => showEnvironment(button.dataset.env));
  }
  for (const button of all('[data-map]')) {
    button.addEventListener('click', () => changeView(button.dataset.map));
  }
  function cycle(direction) {
    changeView(views[(views.indexOf(diagram) + direction + views.length) % views.length]);
  }
  $('#back').addEventListener('click', () => cycle(-1));
  $('#forward').addEventListener('click', () => cycle(1));
  for (const button of all('[data-step]')) {
    button.addEventListener('click', () => {
      step = button.dataset.step;
      drawGuide();
    });
  }

  $('#advance').addEventListener('click', () => {
    if (stage + 1 >= stages.length) return;
    stage++;
    drawReport();
    if (!$('#download').hidden) {
      $('#download').focus({ preventScroll: true });
      $('.demo').scrollIntoView({ block: 'nearest' });
    }
  });
  $('#reset').addEventListener('click', () => {
    stage = 0;
    drawReport();
    $('#advance').focus({ preventScroll: true });
    $('.demo').scrollIntoView({ block: 'nearest' });
  });
  $('#download').href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);

  $('.fields').addEventListener('input', () => {
    step = 'config';
    drawGuide();
  });

  let copyTimer;
  $('#copy').addEventListener('click', async () => {
    const current = step;
    try {
      await navigator.clipboard.writeText($('#commands').textContent);
      if (current === step) {
        clearTimeout(copyTimer);
        $('#copy-status').textContent = t(['Copiado', 'Copied']);
        copyTimer = setTimeout(() => { $('#copy-status').textContent = ''; }, 2500);
      }
    } catch {
      const range = document.createRange();
      range.selectNodeContents($('#commands'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      $('#copy-status').textContent = t(['Pulsa Ctrl+C o ⌘C para copiar.', 'Press Ctrl+C or ⌘C to copy.']);
    }
  });

  let preferred;
  try { preferred = localStorage.getItem(languageKey); } catch { /* Optional preference. */ }
  document.documentElement.classList.add('js');
  render(new URL(location.href).searchParams.get('lang') ?? preferred);
  new ResizeObserver(connect).observe($('.plate'));

  const nav = all('nav a');
  function markSection() {
    const current = nav.filter(link => $(link.hash).getBoundingClientRect().top <= innerHeight * 0.35).pop() || nav[0];
    for (const link of nav) {
      if (link === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  markSection();
  window.addEventListener('scroll', markSection, { passive: true });
  window.addEventListener('resize', markSection);
})();
