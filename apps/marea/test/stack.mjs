// Run from the host against the disposable Compose stack.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const url = 'http://127.0.0.1:8080';
const fetchLocal = (path, options) => fetch(url + path, { ...options, signal: AbortSignal.timeout(6000) });
assert.equal((await fetchLocal('/readyz')).status, 200);
assert.equal((await fetchLocal('/api/reports').then(r => r.json())).demo, false);
const month = '2026-06';
const response = await fetchLocal('/api/reports', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month })
});
assert.ok([200, 202].includes(response.status));
for (let i = 0; i < 30; i++) {
  const { reports } = await fetchLocal('/api/reports').then(r => r.json());
  const row = reports.find(item => item.month === month);
  if (row.status === 'ready') break;
  assert.equal(row.status, 'queued');
  await delay(1000);
}
for (let i = 0; i < 2; i++) {
  const download = await fetchLocal('/api/reports/' + month + '.csv');
  assert.equal(download.status, 200);
  assert.match(await download.text(), /2026-06,A1,36,8200/);
}
console.log('Marea stack passed');
