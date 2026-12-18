import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';

const script = new Script(readFileSync(new URL('../assets/github.js', import.meta.url), 'utf8'));
const published = 'https://danieljsaldana.github.io/goliat-harbor/';
const repository = 'danieljsaldana/goliat-harbor';
const api = 'https://api.github.com/repos/' + repository;
const metadata = stars => ({ full_name: repository, private: false, stargazers_count: stars });

async function render({ url = published, snapshot, response, cache = new Map(), now = 1_000_000 } = {}) {
  const calls = [];
  const counts = [0, 1].map(() => ({
    textContent: '',
    hidden: true,
    closest(selector) {
      assert.equal(selector, '[data-star-total]');
      return { removeAttribute: name => { assert.equal(name, 'hidden'); this.hidden = false; } };
    }
  }));
  await script.runInNewContext({
    document: { querySelectorAll: selector => selector === '[data-star-count]' ? counts : [] },
    location: new URL(url),
    AbortSignal,
    Date: { now: () => now },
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
  const result = counts.map(count => count.hidden ? null : count.textContent);
  assert.equal(result[0], result[1]);
  return { stars: result[0], calls };
}

test('local and private previews use only same-origin snapshots, including zero', async () => {
  for (const url of [
    'http://localhost:8000/',
    'https://preview.example.org/goliat-harbor/',
    'https://danieljsaldana.github.io/goliat-harbor/preview/',
    'https://danieljsaldana.github.io/other/',
    'https://danieljsaldana.github.io.example.org/goliat-harbor/'
  ]) {
    const { stars, calls } = await render({ url, snapshot: { stars: 0 }, response: metadata(4) });
    assert.equal(stars, '0');
    assert.deepEqual(calls.map(call => call.target), ['assets/github.json']);
    assert.equal(calls[0].options.mode, 'same-origin');
  }
  assert.deepEqual((await render({ url: 'file:///site/index.html' })).calls, []);
});

test('the public product updates every counter and sends no credentials or referrer', async () => {
  const { stars, calls } = await render({
    url: published + 'index.html?lang=en', response: metadata(12345), snapshot: { stars: 12 }
  });
  assert.equal(stars, '12345');
  assert.deepEqual(calls.map(call => call.target), ['assets/github.json', api]);
  for (const { options } of calls) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(Object.keys(options.headers ?? {}), options.headers ? ['Accept'] : []);
  }
  assert.equal((await render({ response: metadata(0), snapshot: { stars: 8 } })).stars, '0');
});

test('private, mismatched and unavailable results retain the snapshot or the plain link', async () => {
  for (const response of [
    undefined, new Error('offline'), { ...metadata(52), private: true },
    { ...metadata(90), full_name: 'other/repository' }, { stargazers_count: 7 }, metadata('3')
  ]) {
    assert.equal((await render({ response, snapshot: { stars: 2 } })).stars, '2');
    assert.equal((await render({ response })).stars, null);
  }
  for (const stars of [null, -1, 0.1, '1', false, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal((await render({ snapshot: { stars } })).stars, null);
  }
});

test('public cache expires after 15 minutes, failure backoff after five minutes', async () => {
  const cache = new Map();
  const first = await render({ cache, response: metadata(0) });
  assert.equal(first.stars, '0');
  const second = await render({ cache, now: 1_899_999, snapshot: { stars: 5 } });
  assert.equal(second.stars, '0');
  assert.equal(second.calls.length, 1);
  const offline = await render({ cache, now: 1_900_000, snapshot: { stars: 3 } });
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
