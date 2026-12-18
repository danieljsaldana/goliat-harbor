// The private preview and forks can read only their own packaged snapshot.
(async () => {
  const repository = 'danieljsaldana/goliat-harbor';
  const counts = document.querySelectorAll('[data-star-count]');
  if (!counts.length || !['https:', 'http:'].includes(location.protocol)) return;

  const valid = value => Number.isSafeInteger(value) && value >= 0;
  function show(value) {
    for (const count of counts) {
      count.textContent = String(value);
      count.closest('[data-star-total]')?.removeAttribute('hidden');
    }
  }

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
    } catch { /* The GitHub link remains useful offline. */ }
    return null;
  }

  async function publicStars() {
    const key = 'goliat:github-stars:' + repository;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      const age = Date.now() - saved?.at;
      const ttl = saved?.stars === null ? 300_000 : 900_000;
      if (Number.isSafeInteger(saved?.at) && age >= 0 && age < ttl &&
          (saved.stars === null || valid(saved.stars))) return saved.stars;
    } catch { /* Storage is optional. */ }

    const data = await read('https://api.github.com/repos/' + repository, {
      headers: { Accept: 'application/vnd.github+json' }
    });
    const stars = data?.private === false && typeof data.full_name === 'string' &&
      data.full_name.toLowerCase() === repository && valid(data.stargazers_count)
      ? data.stargazers_count : null;
    try {
      localStorage.setItem(key, JSON.stringify({ at: Date.now(), stars }));
    } catch { /* Never require persistent storage to render a public count. */ }
    return stars;
  }

  const published = location.origin === 'https://danieljsaldana.github.io' &&
    ['/goliat-harbor/', '/goliat-harbor/index.html'].includes(location.pathname);
  let live = false;
  const snapshot = read('assets/github.json', { mode: 'same-origin' }).then(data => {
    if (!live && valid(data?.stars)) show(data.stars);
  });
  if (published) {
    const stars = await publicStars();
    if (valid(stars)) {
      live = true;
      show(stars);
    }
  }
  await snapshot;
})();
