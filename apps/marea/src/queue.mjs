import { readFile } from 'node:fs/promises';

export async function migrate(pool) {
  const sql = await readFile(new URL('./migration.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}

async function transaction(pool, operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function postgresQueue(pool) {
  return {
    ready: () => pool.query('SELECT month FROM marea_reports LIMIT 1'),
    async list() {
      const result = await pool.query('SELECT month, status FROM marea_reports');
      return new Map(result.rows.map(row => [row.month, row.status]));
    },
    async enqueue(month) {
      // A repeated submit also works during a worker retry. Never reset a completed job.
      const inserted = await pool.query(
        'INSERT INTO marea_reports(month) VALUES ($1) ON CONFLICT DO NOTHING RETURNING status',
        [month]
      );
      if (inserted.rows.length) return inserted.rows[0].status;
      const existing = await pool.query('SELECT status FROM marea_reports WHERE month = $1', [month]);
      // Cleanup can remove a completed row between the two statements.
      if (!existing.rows.length) throw new Error('Report expired during submission');
      return existing.rows[0].status;
    },
    process(upload) {
      // The upload is tiny and time-bounded. PostgreSQL releases the lock on disconnect.
      return transaction(pool, async client => {
        const { rows } = await client.query(`
          SELECT month FROM marea_reports WHERE status = 'queued' AND run_after <= now()
          ORDER BY run_after, month LIMIT 1 FOR UPDATE SKIP LOCKED
        `);
        if (!rows.length) return false;
        const { month } = rows[0];
        try {
          await upload(month);
        } catch {
          await client.query(`
            UPDATE marea_reports SET attempts = attempts + 1,
              status = CASE WHEN attempts >= 2 THEN 'failed' ELSE 'queued' END,
              run_after = now() + interval '30 seconds', updated_at = now()
            WHERE month = $1
          `, [month]);
          console.warn('Report upload failed');
          return true;
        }
        await client.query("UPDATE marea_reports SET status = 'ready', updated_at = now() WHERE month = $1", [month]);
        return true;
      });
    },
    async cleanup(remove) {
      let count = 0;
      // Post-deploy and hourly invocations can overlap. Lock only one object at a time.
      while (await transaction(pool, async client => {
        const { rows } = await client.query(`
          SELECT month FROM marea_reports
          WHERE status IN ('ready','failed') AND updated_at < now() - interval '24 hours'
          ORDER BY month LIMIT 1 FOR UPDATE SKIP LOCKED
        `);
        if (!rows.length) return false;
        const { month } = rows[0];
        await remove(month);
        await client.query('DELETE FROM marea_reports WHERE month = $1', [month]);
        return true;
      })) count++;
      return count;
    }
  };
}
