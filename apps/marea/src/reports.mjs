// The only public input is one of these six period IDs. All figures are fictional.
// Each pair is vessel calls and cargo tonnes, ordered by berth A1, A2, B1, B2.
const periods = {
  '2026-06': [[36, 8200], [27, 6400], [32, 5900], [19, 4300]],
  '2026-05': [[33, 7800], [24, 5700], [31, 6100], [17, 3600]],
  '2026-04': [[28, 6400], [22, 4900], [30, 5500], [14, 3100]],
  '2026-03': [[29, 6500], [26, 5200], [29, 6300], [15, 2900]],
  '2026-02': [[22, 5100], [23, 4500], [21, 3900], [12, 3000]],
  '2026-01': [[30, 7100], [21, 4600], [24, 4400], [13, 2600]]
};
const berths = ['A1', 'A2', 'B1', 'B2'];
export const months = Object.keys(periods);
export const validMonth = month => typeof month === 'string' && months.includes(month);

function csv(month) {
  if (!validMonth(month)) throw new Error('Unsupported report');
  const records = periods[month].map((row, i) => [month, berths[i], ...row].join(','));
  return ['month,berth,calls,tonnes', ...records, ''].join('\r\n');
}

// An object key identifies immutable content. A retry overwrites the same bytes.
export function reports(queue, objects, cache) {
  const key = month => 'marea/v1/' + month + '.csv';
  return {
    ready: queue.ready,
    enqueue: queue.enqueue,
    async list() {
      const states = await queue.list();
      return months.map(month => ({
        month,
        status: states.get(month) ?? 'available',
        calls: periods[month].reduce((sum, [calls]) => sum + calls, 0),
        tonnes: periods[month].reduce((sum, [, tonnes]) => sum + tonnes, 0)
      }));
    },
    process: () => queue.process(month => objects.put(key(month), csv(month))),
    cleanup: () => queue.cleanup(month => objects.remove(key(month))),
    async download(month) {
      // Always recheck PostgreSQL. Cached bytes cannot resurrect an expired report.
      if ((await queue.list()).get(month) !== 'ready') return null;
      const name = key(month);
      const cached = await cache.get(name).catch(() => null);
      if (cached) return cached;
      const content = await objects.get(name);
      await cache.set(name, content, 'EX', 300).catch(() => {});
      return content;
    }
  };
}

export function demoReports() {
  const statuses = new Map();
  const files = new Map();
  return reports({
    ready: async () => {},
    list: async () => statuses,
    enqueue: async month => {
      if (!statuses.has(month)) statuses.set(month, 'queued');
      return statuses.get(month);
    },
    process: async upload => {
      const month = months.find(value => statuses.get(value) === 'queued');
      if (!month) return false;
      await upload(month);
      statuses.set(month, 'ready');
      return true;
    },
    cleanup: async () => 0
  }, {
    get: async name => files.get(name),
    put: async (name, body) => files.set(name, body)
  }, { get: async () => null, set: async () => {} });
}
