import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { server } from './http.mjs';
import { demoReports } from './reports.mjs';

async function work(service, signal, demo) {
  let cleanupAt = 0;
  while (!signal.aborted) {
    if (!demo && Date.now() >= cleanupAt) {
      cleanupAt = Date.now() + 3_600_000;
      await service.cleanup().catch(() => console.warn('Hourly cleanup failed'));
    }
    try {
      if (await service.process()) continue;
    } catch {
      console.warn('Queue unavailable');
    }
    if (!signal.aborted) await sleep(demo ? 800 : 2000, undefined, { signal }).catch(() => {});
  }
}

async function start(role) {
  const demo = role === 'demo';
  const worker = role === 'worker';
  const resources = demo
    ? { service: demoReports() }
    : (await import('./cloud.mjs')).managed(role, process.env);
  try {
    if (role === 'migrate') return await resources.migrate();
    if (role === 'job') {
      console.log('Expired reports', await resources.service.cleanup());
      return;
    }
    const app = server(resources.service, { worker, demo });
    const port = Number(process.env.PORT ?? 8080);
    const host = demo ? '127.0.0.1' : '0.0.0.0';
    app.listen(port, host);
    await once(app, 'listening');
    console.log('Marea ' + role + ' · http://' + host + ':' + app.address().port);
    const stop = new AbortController();
    const shutdown = () => {
      stop.abort();
      app.close();
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    await Promise.all([
      once(app, 'close'),
      (worker || demo) && work(resources.service, stop.signal, demo)
    ]);
  } finally {
    await resources.close?.();
  }
}

const role = process.argv[2];
if (!['api', 'worker', 'migrate', 'job', 'demo'].includes(role)) {
  throw new Error('Expected api, worker, migrate, job or demo');
}
start(role).catch(() => {
  // Avoid printing connection strings or provider response bodies in deployment logs.
  console.error('Marea ' + role + ' stopped. Check runtime settings, certificates and service access.');
  process.exitCode = 1;
});
