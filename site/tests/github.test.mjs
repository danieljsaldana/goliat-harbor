import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';

const script = new Script(readFileSync(new URL('../assets/github.js', import.meta.url), 'utf8'));
const published = 'https://danieljsaldana.github.io/goliat-harbor/';
const repository = 'danieljsaldana/goliat-harbor';
const api = 'https://api.github.com/repos/' + repository;
const metadata = stars => ({ full_name: repository, private: false, stargazers_count: stars });

const fallback = stars => ({ repository, stars, checked_at: new Date(500_000).toISOString() });

async function render({ url = published, snapshot, response, cache = new Map(), now = 1_000_000, embedded } = {}) {
  const calls = [];
  const listeners = {};
  const on = (name, handler) => { listeners[name] = handler; };
  const links = [true, false].map(header => ({
    classList: { contains: cls => cls === 'repo' && header },
    setAttribute(name, value) { this[name] = value; },
    addEventListener: on
  }));
  const counts = links.map(link => ({
    textContent: embedded?.stars?.toString() ?? '',
    closest(selector) { assert.equal(selector, 'a'); return link; }
  }));
  const document = {
    documentElement: { lang: 'es' },
    querySelector: () => embedded && { dataset: { starChecked: embedded.checked_at, starLive: String(embedded.live) } },
    querySelectorAll: selector => selector === '[data-star-count]' ? counts : [],
    addEventListener: on
  };
  await script.runInNewContext({
    document,
    window: { addEventListener: on },
    setInterval: handler => on('interval', handler),
    location: new URL(url),
    AbortSignal,
    Date: class extends Date { static now() { return now; } },
    localStorage: {
      getItem: key => cache.get(key) ?? null,
      setItem: (key, value) => cache.set(key, value)
    },
    fetch: async (target, options) => {
      calls.push({ target, options });
      const value = target === api ? response : snapshot;
      if (value instanceof Error) throw value;
      return { ok: value !== undefined, json: async () => value };
    }
  });
  assert.equal(counts[0].textContent, counts[1].textContent);
  return { stars: counts[0].textContent || null, calls, counts, links, listeners, document };
}

test('Pages builds from private source only use the packaged count', async () => {
  const snapshot = { ...fallback(2), live: false };
  const page = await render({ embedded: snapshot, snapshot, response: metadata(3) });
  assert.equal(page.stars, '2');
  assert.deepEqual(page.calls.map(c => c.target), ['assets/github.json']);
});

test('local and private previews use only same-origin snapshots, including zero', async () => {
  for (const url of [
    'http://localhost:8000/',
    'https://preview.example.org/goliat-harbor/',
    'https://danieljsaldana.github.io/goliat-harbor/preview/',
    'https://danieljsaldana.github.io/other/',
    'https://danieljsaldana.github.io.example.org/goliat-harbor/'
  ]) {
    const { stars, calls } = await render({ url, snapshot: fallback(0), response: metadata(4) });
    assert.equal(stars, '0');
    assert.deepEqual(calls.map(call => call.target), ['assets/github.json']);
    assert.equal(calls[0].options.mode, 'same-origin');
  }
  assert.deepEqual((await render({ url: 'file:///site/index.html' })).calls, []);
});

test('the public product updates every counter and sends no credentials or referrer', async () => {
  const { stars, calls } = await render({
    url: published + 'index.html?lang=en', response: metadata(12345), snapshot: fallback(12)
  });
  assert.equal(stars, '12.3K');
  assert.deepEqual(calls.map(call => call.target), ['assets/github.json', api]);
  for (const { options } of calls) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(Object.keys(options.headers ?? {}), options.headers ? ['Accept'] : []);
  }
  assert.equal((await render({ response: metadata(0), snapshot: fallback(8) })).stars, '0');
});

test('private, mismatched and unavailable results retain the snapshot or the plain link', async () => {
  for (const response of [
    undefined, new Error('offline'), { ...metadata(52), private: true },
    { ...metadata(90), full_name: 'other/repository' }, { stargazers_count: 7 }, metadata('3')
  ]) {
    assert.equal((await render({ response, snapshot: fallback(2) })).stars, '2');
    assert.equal((await render({ response })).stars, null);
  }
  for (const stars of [null, -1, 0.1, '1', false, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal((await render({ snapshot: fallback(stars) })).stars, null);
  }
});

test('public cache expires after 15 minutes, failure backoff after five minutes', async () => {
  const cache = new Map();
  const first = await render({ cache, response: metadata(0) });
  assert.equal(first.stars, '0');
  const second = await render({ cache, now: 1_899_999, snapshot: fallback(5) });
  assert.equal(second.stars, '0');
  assert.equal(second.calls.length, 1);
  const offline = await render({ cache, now: 1_900_000, snapshot: fallback(3) });
  assert.equal(offline.calls.length, 2);
  assert.equal(offline.stars, '3');
  const retry = await render({ cache, now: 2_199_999, response: metadata(9) });
  assert.equal(retry.calls.length, 1);
  assert.equal(retry.stars, null);
  assert.equal((await render({ cache, now: 2_200_000, response: metadata(9) })).stars, '9');
});

test('malformed or blocked storage cannot prevent a live count', async () => {
  const cache = new Map([['goliat:github-stars:' + repository, 'invalid']]);
  assert.equal((await render({ cache, response: metadata(1) })).stars, '1');
  assert.equal((await render({ cache: null, response: metadata(2) })).stars, '2');
});

test('the offline page includes the verified count in the header and footer', async () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const data = JSON.parse(read('assets/github.json'));
  const html = read('index.html');
  assert.equal(data.repository, repository);
  assert.ok(Number.isSafeInteger(data.stars) && data.stars >= 0);
  assert.ok(Number.isFinite(Date.parse(data.checked_at)));
  assert.ok(html.includes('data-star-checked="' + data.checked_at + '"'));
  assert.equal(html.split('<span data-star-count>' + data.stars + '</span>').length, 3);
  const local = await render({ url: 'file:///site/index.html', embedded: fallback(0) });
  assert.equal(local.stars, '0');
  assert.deepEqual(local.calls, []);
  assert.match(local.links[0].title, /0 estrellas · Consultado/);
});

test('both badges keep the exact accessible total and localize the checked date', async () => {
  const view = await render({ response: metadata(12345) });
  assert.equal(view.stars, '12.3K');
  for (const link of view.links) {
    assert.match(link['aria-label'], /12\.345 estrellas/);
    assert.match(link.title, /Consultado/);
  }
  view.document.documentElement.lang = 'en';
  view.listeners['harbor:language']();
  for (const link of view.links) {
    assert.match(link['aria-label'], /12,345 stars/);
    assert.match(link.title, /Last checked/);
  }
  assert.equal((await render({ response: metadata(1000) })).stars, '1K');
  assert.equal((await render({ response: metadata(999) })).stars, '999');
});

test('returning from GitHub refreshes once, skips hidden tabs and allows a decrease', async () => {
  const response = metadata(1);
  const view = await render({ response });
  assert.match(view.links[0].title, /1 estrella ·/);
  await view.listeners.interval();
  await view.listeners.focus();
  assert.equal(view.calls.length, 2);
  view.listeners.click();
  view.document.hidden = true;
  await view.listeners.visibilitychange();
  assert.equal(view.calls.length, 2);
  response.stargazers_count = 0;
  view.document.hidden = false;
  await Promise.all([view.listeners.visibilitychange(), view.listeners.focus()]);
  assert.equal(view.calls.length, 3);
  assert.deepEqual(view.counts.map(c => c.textContent), ['0', '0']);
});

test('a stale, foreign or malformed snapshot cannot replace a newer embedded count', async () => {
  const embedded = { ...fallback(3), checked_at: new Date(800_000).toISOString() };
  for (const snapshot of [fallback(2), { ...embedded, stars: 2, repository: 'another/project' },
    { ...fallback(1), checked_at: 'invalid' }, { ...fallback(9), checked_at: new Date(4_000_000).toISOString() }]) {
    assert.equal((await render({ embedded, snapshot })).stars, '3');
  }
});
