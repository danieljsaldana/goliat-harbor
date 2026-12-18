import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { server } from '../src/http.mjs';
import { demoReports, reports } from '../src/reports.mjs';
import { migrate, postgresQueue } from '../src/queue.mjs';
import { databaseOptions, cacheOptions, storageOptions } from '../src/cloud.mjs';

const month = '2026-06';
const expected = [
  'month,berth,calls,tonnes', '2026-06,A1,36,8200', '2026-06,A2,27,6400',
  '2026-06,B1,32,5900', '2026-06,B2,19,4300', ''
].join('\r\n');

async function serve(t, service, options) {
  const app = server(service, options).listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => app.close());
  return (path, init) => fetch('http://127.0.0.1:' + app.address().port + path, init);
}

test('demo covers the complete HTTP contract and rejects arbitrary inputs', async t => {
  const system = demoReports();
  const request = await serve(t, system, { demo: true });
  const submit = (body, type = 'application/json') => request('/api/reports', {
    method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body)
  });
  assert.equal((await request('/healthz')).status, 200);
  assert.equal((await request('/readyz')).status, 200);
  assert.equal((await request('/api/healthz')).status, 200);
  assert.equal((await request('/api/readyz')).status, 200);
  assert.equal((await request('/api/reports/2026-06.csv')).status, 409);
  assert.equal((await request('/api/reports/unknown.csv')).status, 404);
  assert.equal((await submit({ month: "x' OR 1=1" })).status, 400);
  assert.equal((await submit({ month, other: 'field' })).status, 400);
  assert.equal((await submit({ month: 'x'.repeat(500) })).status, 400);
  assert.equal((await submit({ month }, 'text/plain')).status, 415);
  const responses = await Promise.all([submit({ month }), submit({ month })]);
  assert.deepEqual(responses.map(r => r.status), [202, 202]);
  assert.deepEqual(await responses[0].json(), { month, status: 'queued' });
  assert.equal(await system.process(), true);
  assert.equal(await system.process(), false);
  assert.equal((await submit({ month })).status, 200);
  const state = await request('/api/reports').then(r => r.json());
  assert.equal(state.demo, true);
  assert.equal(state.reports.length, 6);
  assert.deepEqual(state.reports[0], { month, status: 'ready', calls: 114, tonnes: 24800 });
  const download = await request('/api/reports/2026-06.csv');
  assert.equal(await download.text(), expected);
  assert.match(download.headers.get('content-disposition'), /marea-2026-06.csv/);
});

test('probes expose no exception details and the worker only accepts liveness checks', async t => {
  const broken = { ready: async () => { throw new Error('sensitive value'); } };
  const request = await serve(t, broken);
  const worker = await serve(t, broken, { worker: true });
  assert.equal((await worker('/healthz')).status, 200);
  assert.equal((await worker('/api/reports')).status, 404);
  assert.equal((await request('/healthz')).status, 200);
  const readiness = await request('/readyz');
  assert.equal(readiness.status, 503);
  assert.deepEqual(await readiness.json(), { error: 'service_unavailable' });
});

test('managed connections use verified TLS regardless of URL overrides', () => {
  const opts = databaseOptions({ DATABASE_URL: 'postgres://reader@example.invalid:25060/db?sslmode=disable' });
  assert.equal(opts.ssl.rejectUnauthorized, true);
  assert.equal(opts.ssl.servername, 'example.invalid');
  assert.equal(opts.database, 'db');
  const cache = cacheOptions({ VALKEY_URL: 'rediss://default@example.invalid:25061' });
  assert.equal(cache.tls.rejectUnauthorized, true);
  assert.throws(() => cacheOptions({ VALKEY_URL: 'redis://example.invalid' }));
  assert.throws(() => databaseOptions({}));
  assert.throws(() => storageOptions({}));
  assert.throws(() => storageOptions({ SPACES_REGION: 'region/path' }));
  assert.equal(storageOptions({ MAREA_COMPOSE: '1' }).endpoint, 'http://objects:9090');
});

test('real PostgreSQL SQL covers migration, retries, deduplication, cache and expiration', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const query = db.query.bind(db);
  const pool = { query, connect: async () => ({ query, release() {} }) };
  await migrate(pool);
  await migrate(pool);
  const queue = postgresQueue(pool);
  await queue.ready();
  const objects = new Map(), cached = new Map();
  let reads = 0;
  let cacheUp = true;
  const service = reports(queue, {
    put: async (name, data) => objects.set(name, data),
    get: async name => { reads++; return objects.get(name); },
    remove: async name => objects.delete(name)
  }, {
    get: async name => { if (!cacheUp) throw new Error('offline'); return cached.get(name); },
    set: async (name, data, flag, ttl) => {
      assert.equal(flag, 'EX');
      assert.equal(ttl, 300);
      cached.set(name, data);
    }
  });
  assert.equal(await service.enqueue(month), 'queued');
  assert.equal(await service.enqueue(month), 'queued');
  assert.equal(await service.process(), true);
  assert.equal(await service.process(), false);
  assert.equal(objects.get('marea/v1/2026-06.csv'), expected);
  assert.equal(await service.download(month), expected);
  assert.equal(await service.download(month), expected);
  assert.equal(reads, 1);
  cacheUp = false;
  assert.equal(await service.download(month), expected);
  assert.equal(reads, 2);
  assert.equal(await service.cleanup(), 0);
  await query("UPDATE marea_reports SET updated_at = now() - interval '26 hours'");
  await assert.rejects(queue.cleanup(async () => { throw new Error('transient'); }));
  assert.equal((await queue.list()).get(month), 'ready');
  assert.equal(await service.cleanup(), 1);
  assert.equal(objects.size, 0);
  cacheUp = true;
  assert.equal(await service.download(month), null);
  await service.enqueue(month);
  for (let attempt = 1; attempt <= 3; attempt++) {
    await query("UPDATE marea_reports SET run_after = now() - interval '1 minute'");
    assert.equal(await queue.process(async () => { throw new Error('upload'); }), true);
    assert.equal(await service.process(), false);
    assert.equal((await queue.list()).get(month), attempt === 3 ? 'failed' : 'queued');
  }
});
