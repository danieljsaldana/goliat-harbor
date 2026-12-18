// The static count works offline. Only the official Pages site calls GitHub.
(async () => {
  const repository = 'danieljsaldana/goliat-harbor';
  const counts = document.querySelectorAll('[data-star-count]');
  if (!counts.length) return;
  const valid = value => Number.isSafeInteger(value) && value >= 0;
  let current;

  function render() {
    if (!current) return;
    const { stars, at } = current;
    const en = document.documentElement.lang === 'en';
    const locale = en ? 'en-US' : 'es-ES';
    const total = new Intl.NumberFormat(locale).format(stars);
    const short = stars < 1000 ? total :
      new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(stars);
    const unit = en ? (stars === 1 ? 'star' : 'stars') : (stars === 1 ? 'estrella' : 'estrellas');
    const exact = total + ' ' + unit;
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(at);
    for (const count of counts) {
      count.textContent = short;
      const link = count.closest('a');
      const action = link.classList.contains('repo') ? 'GitHub · Goliat Harbor' :
        (en ? 'Star on GitHub' : 'Dar una estrella en GitHub');
      link.setAttribute('aria-label', action + ' · ' + exact);
      link.title = exact + (en ? ' · Last checked on ' : ' · Consultado el ') + date;
    }
  }

  function show(stars, at) {
    if (!valid(stars) || !Number.isSafeInteger(at) || at < 0 || at > Date.now() + 300_000) return;
    if (current && at < current.at) return;
    current = { stars, at };
    render();
  }

  const header = document.querySelector('[data-star-checked]');
  if (header && counts[0].textContent.trim()) {
    show(Number(counts[0].textContent), Date.parse(header.dataset.starChecked));
  }
  document.addEventListener('harbor:language', render);
  if (!['https:', 'http:'].includes(location.protocol)) return;

  async function read(url, options) {
    try {
      const response = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
        ...options
      });
      if (response.ok) return await response.json();
    } catch { /* Retain the last verified count offline. */ }
    return null;
  }

  const snapshot = read('assets/github.json', { mode: 'same-origin' }).then(data => {
    if (data?.repository === repository) show(data.stars, Date.parse(data.checked_at));
  });
  const published = location.origin === 'https://danieljsaldana.github.io' &&
    ['/goliat-harbor/', '/goliat-harbor/index.html'].includes(location.pathname);
  if (!published || header?.dataset.starLive === 'false') return snapshot;

  const key = 'goliat:github-stars:' + repository;
  let nextCheck = 0, pending = false;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Number.isSafeInteger(saved?.at) && saved.at <= Date.now() &&
        (valid(saved.stars) || saved.stars === null)) {
      nextCheck = saved.at + (saved.stars === null ? 300_000 : 900_000);
      if (nextCheck > Date.now()) show(saved.stars, saved.at);
    }
  } catch { /* Storage is optional. */ }

  async function refresh() {
    if (pending || document.hidden || Date.now() < nextCheck) return;
    pending = true;
    const data = await read('https://api.github.com/repos/' + repository, {
      headers: { Accept: 'application/vnd.github+json' }, cache: 'no-cache'
    });
    const stars = data?.private === false && typeof data.full_name === 'string' &&
      data.full_name.toLowerCase() === repository && valid(data.stargazers_count)
      ? data.stargazers_count : null;
    const at = Date.now();
    nextCheck = at + (stars === null ? 300_000 : 900_000);
    pending = false;
    show(stars, at);
    try {
      localStorage.setItem(key, JSON.stringify({ at, stars }));
    } catch { /* Storage is optional. */ }
  }

  // A visitor may have just starred the project in another tab.
  for (const count of counts) count.closest('a').addEventListener('click', () => { nextCheck = 0; });
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 60_000);
  await Promise.all([snapshot, refresh()]);
})();
