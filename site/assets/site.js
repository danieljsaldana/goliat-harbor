(() => {
  'use strict';
  const { maps, setup, tfvars, stages, rows, csv } = globalThis.harbor;
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const svgNS = 'http://www.w3.org/2000/svg';
  const repository = $('.repo').href;
  const languageKey = 'goliat-harbor.language';
  const localized = [
    ...all('[data-en]').map(el => [el, null, [el.textContent, el.dataset.en]]),
    ...all('[data-label]').map(el => [el, 'aria-label', [el.ariaLabel ?? el.getAttribute('aria-label'), el.dataset.label]]),
    ...all('[data-alt]').map(el => [el, 'alt', [el.alt, el.dataset.alt]]),
    [$('title'), null, [document.title, 'Goliat Harbor · Terraform platform for DigitalOcean']]
  ];
  let language = 'es';
  let diagram = 'app';
  let component = maps.app.start;
  let stage = 0;
  let step = 'config';

  const t = pair => pair[language === 'es' ? 0 : 1];

  function pressed(group, value) {
    for (const button of all('[data-' + group + ']')) {
      button.setAttribute('aria-pressed', String(button.dataset[group] === value));
    }
  }

  // Draw only the relationships in the active view. Measure the real HTML
  // buttons so the lines track the layout at small widths or after zooming.
  function connect() {
    const svg = $('#connections');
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
      if (component === from || component === to) line.classList.add('active');
      return line;
    });
    svg.replaceChildren(...paths.sort((a, b) => a.classList.length - b.classList.length));
  }

  function showComponent(index) {
    component = index;
    const node = maps[diagram].nodes[index];
    pressed('node', String(index));
    $('#kind').textContent = t(node.kind);
    $('#component').textContent = t(node.title);
    $('#description').textContent = t(node.description);
    $('#contract').textContent = node.contract;
    $('#source').href = repository + '/tree/main/' + node.source;
    connect();
  }

  function drawDiagram() {
    pressed('map', diagram);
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
    $('#report').hidden = !ready;
    $('#download').hidden = !ready;
    $('#advance').hidden = ready;
    $('#reset').hidden = stage === 0;
    if (!ready) $('#advance').textContent = t(data.action);
  }

  function drawGuide() {
    pressed('step', step);
    const hcl = tfvars($('#project').value, $('#region').value, $('#repository').value);
    $('#snippet-file').textContent = setup[step].label;
    $('#copy').disabled = !hcl;
    $('#commands').textContent = hcl ? (step === 'config' ? hcl : setup[step].command) : t([
      'Usa de 3 a 20 caracteres en minúsculas para el proyecto. Empieza por una letra. Indica el repositorio como propietario/proyecto.',
      'Use a lowercase project slug of 3 to 20 characters starting with a letter. Enter the repository as owner/project.'
    ]);
    $('#hint').textContent = t(setup[step].hint);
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
    $('#guide').href = repository + '/blob/main/docs/wiki/' + t(['Despliegue-con-Terraform.md', 'Terraform.md']);
    drawDiagram();
    drawReport();
    drawGuide();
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
  for (const button of all('[data-map]')) {
    button.addEventListener('click', () => {
      diagram = button.dataset.map;
      component = maps[diagram].start;
      drawDiagram();
    });
  }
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

  $('#copy').addEventListener('click', async () => {
    const current = step;
    try {
      await navigator.clipboard.writeText($('#commands').textContent);
      if (current === step) $('#copy-status').textContent = t(['Copiado', 'Copied']);
    } catch {
      const range = document.createRange();
      range.selectNodeContents($('#commands'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      $('#copy-status').textContent = t(['Pulsa Ctrl+C o ⌘C para copiar.', 'Press Ctrl+C or ⌘C to copy.']);
    }
  });

  // A Pages build may provide a public snapshot. The site never calls the GitHub API.
  if (location.protocol === 'https:' || location.protocol === 'http:') {
    fetch('assets/github.json', { credentials: 'omit' })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!Number.isSafeInteger(data?.stars) || data.stars < 0) return;
        $('#stars').textContent = '★ ' + data.stars;
        $('#stars').hidden = false;
      })
      .catch(() => {});
  }

  let preferred;
  try { preferred = localStorage.getItem(languageKey); } catch { /* Optional preference. */ }
  document.documentElement.classList.add('js');
  render(new URL(location.href).searchParams.get('lang') ?? preferred);
  new ResizeObserver(connect).observe($('.canvas'));
})();
