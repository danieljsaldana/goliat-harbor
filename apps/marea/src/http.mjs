import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { validMonth } from './reports.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/icon.svg', ['icon.svg', 'image/svg+xml']]
]);

async function monthFrom(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 128) return null;
  }
  try {
    const parsed = JSON.parse(body);
    if (validMonth(parsed?.month) && Object.keys(parsed).length === 1) return parsed.month;
  } catch {
    // Keep malformed requests out of the queue.
  }
  return null;
}

export function server(service, { worker = false, demo = false } = {}) {
  const app = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const send = (code, value) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    try {
      const path = req.url.split('?')[0];
      if (req.method === 'GET' && ['/healthz', '/api/healthz'].includes(path)) return send(200, { ok: true });
      if (worker) return send(404, { error: 'not_found' });
      if (req.method === 'GET' && ['/readyz', '/api/readyz'].includes(path)) {
        await service.ready();
        return send(200, { ok: true });
      }
      if (req.method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path);
        const data = await readFile(new URL('../web/' + file, import.meta.url));
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        return res.end(data);
      }
      if (path === '/api/reports' && req.method === 'GET') {
        return send(200, { reports: await service.list(), demo });
      }
      if (path === '/api/reports' && req.method === 'POST') {
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
          return send(415, { error: 'json_only' });
        }
        const month = await monthFrom(req);
        if (!month) return send(400, { error: 'invalid_period' });
        const status = await service.enqueue(month);
        return send(status === 'queued' ? 202 : 200, { month, status });
      }
      const match = /^\/api\/reports\/(\d{4}-\d{2})\.csv$/.exec(path);
      if (req.method === 'GET' && match && validMonth(match[1])) {
        const csv = await service.download(match[1]);
        if (!csv) return send(409, { error: 'report_not_ready' });
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="marea-' + match[1] + '.csv"'
        });
        return res.end(csv);
      }
      return send(404, { error: 'not_found' });
    } catch {
      return send(503, { error: 'service_unavailable' });
    }
  });
  app.requestTimeout = 10_000;
  app.headersTimeout = 8_000;
  return app;
}
