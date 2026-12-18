const text = {
  en: {
    title: 'Harbor reports', eyebrow: 'Port operations · 2026',
    intro: 'Explore six months of fictional traffic and export the figures for each berth.',
    chart: 'Cargo by month', unit: 'Tonnes', cargo: 'Cargo (t)', calls: 'Vessel calls',
    history: 'Report library', month: 'Month', status: 'Status', file: 'CSV file',
    available: 'Available', queued: 'Queued', ready: 'Ready', failed: 'Failed',
    create: 'Generate CSV', download: 'Download CSV', working: 'Preparing report…',
    pending: 'This page updates automatically.', help: 'Four berths · One row per berth',
    unavailable: 'Export unavailable', failedHelp: 'Check the worker and object storage.',
    error: 'Unable to reach the reporting service.', retry: 'Try again', refresh: 'Refresh',
    loading: 'Loading reports…', demo: 'Local demo', footer: 'Sample application · Synthetic data'
  },
  es: {
    title: 'Informes del puerto', eyebrow: 'Operaciones portuarias · 2026',
    intro: 'Explora seis meses de tráfico ficticio y exporta las cifras de cada atraque.',
    chart: 'Carga por mes', unit: 'Toneladas', cargo: 'Carga (t)', calls: 'Escalas',
    history: 'Informes mensuales', month: 'Mes', status: 'Estado', file: 'Archivo CSV',
    available: 'Disponible', queued: 'En cola', ready: 'Listo', failed: 'Error',
    create: 'Generar CSV', download: 'Descargar CSV', working: 'Preparando informe…',
    pending: 'Esta página se actualiza automáticamente.', help: 'Cuatro atraques · Una fila por atraque',
    unavailable: 'Exportación no disponible', failedHelp: 'Revisa el worker y el almacenamiento.',
    error: 'No se pudo contactar con el servicio.', retry: 'Reintentar', refresh: 'Actualizar',
    loading: 'Cargando informes…', demo: 'Demo local', footer: 'Aplicación de ejemplo · Datos ficticios'
  }
};

const byId = id => document.getElementById(id);
const languages = document.querySelectorAll('.languages button');
let language = navigator.language.startsWith('es') ? 'es' : 'en';
let reports = [];
let selected, timer, busy = false;

function write(id, value) {
  byId(id).textContent = value;
}

function formatMonth(month, short = false) {
  const format = short ? { month: 'short' } : { month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat(language, { ...format, timeZone: 'UTC' })
    .format(new Date(month + '-01T00:00:00Z')).replace('.', '');
}

function number(value) {
  return value.toLocaleString(language === 'es' ? 'es-ES' : 'en-US');
}

function link(month) {
  return '/api/reports/' + month + '.csv';
}

function select(month) {
  selected = month;
  const item = reports.find(row => row.month === month);
  const t = text[language];
  write('period', formatMonth(month));
  write('calls', number(item.calls));
  write('tonnes', number(item.tonnes));
  write('status', t[item.status]);
  const pending = item.status === 'queued';
  const failed = item.status === 'failed';
  const ready = item.status === 'ready';
  byId('create').hidden = ready;
  byId('create').disabled = pending || failed || busy;
  write('create', pending ? t.working : failed ? t.unavailable : t.create);
  write('hint', pending ? t.pending : failed ? t.failedHelp : t.help);
  byId('download').hidden = !ready;
  byId('download').href = link(month);
  for (const button of byId('chart').children) {
    button.setAttribute('aria-pressed', String(button.value === month));
  }
}

function render() {
  const t = text[language];
  document.documentElement.lang = language;
  document.title = 'Marea · ' + t.title;
  for (const button of languages) button.setAttribute('aria-pressed', String(button.lang === language));
  for (const element of document.querySelectorAll('[data-text]')) {
    element.textContent = t[element.dataset.text];
  }
  write('mode', t.demo);
  const chart = byId('chart');
  chart.setAttribute('aria-label', t.month);
  if (!reports.length) return;
  const high = Math.max(...reports.map(row => row.tonnes));
  const rows = byId('rows');
  const focus = document.activeElement;
  chart.replaceChildren();
  rows.replaceChildren();
  for (const { month, tonnes, calls, status } of reports) {
    const title = formatMonth(month);
    const bar = document.createElement('button');
    bar.setAttribute('aria-label', title + ' · ' + number(tonnes) + ' ' + t.unit.toLowerCase());
    bar.value = month;
    bar.dataset.month = formatMonth(month, true);
    bar.textContent = number(tonnes / 1000) + 'k';
    const column = document.createElement('span');
    column.style.height = (tonnes / high * 60) + '%';
    bar.append(column);
    bar.addEventListener('click', () => select(month));
    chart.prepend(bar);

    const row = rows.insertRow();
    const label = document.createElement('th');
    label.scope = 'row';
    const button = document.createElement('button');
    button.textContent = title;
    button.addEventListener('click', () => {
      select(month);
      bar.focus();
    });
    label.append(button);
    row.append(label);
    row.insertCell().textContent = number(calls);
    row.insertCell().textContent = number(tonnes);
    const state = document.createElement('span');
    state.textContent = t[status];
    state.dataset.status = status;
    row.insertCell().append(state);
    const file = row.insertCell();
    if (status === 'ready') {
      const anchor = document.createElement('a');
      anchor.textContent = t.download;
      anchor.href = link(month);
      anchor.setAttribute('aria-label', t.download + ' · ' + title);
      file.append(anchor);
    } else {
      file.textContent = '—';
    }
    if (focus?.value === month) bar.focus({ preventScroll: true });
  }
  select(selected);
}

async function refresh(submit = false) {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  byId('create').disabled = true;
  try {
    if (submit) {
      const result = await fetch('/api/reports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: selected }), signal: AbortSignal.timeout(8000)
      });
      if (!result.ok) throw new Error();
    }
    const response = await fetch('/api/reports', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (!Array.isArray(data.reports) || !data.reports.length) throw new Error();
    reports = data.reports;
    selected ??= reports[0].month;
    byId('mode').hidden = !data.demo;
    byId('notice').hidden = true;
    byId('workspace').hidden = false;
    if (reports.some(row => row.status === 'queued')) timer = setTimeout(refresh, 1500);
  } catch {
    byId('notice').hidden = false;
  } finally {
    busy = false;
    byId('loading').hidden = true;
    render();
  }
}

for (const button of languages) {
  button.addEventListener('click', () => { language = button.lang; render(); });
}
byId('create').addEventListener('click', () => refresh(true));
byId('refresh').addEventListener('click', () => refresh());
byId('retry').addEventListener('click', () => refresh());
render();
refresh();
