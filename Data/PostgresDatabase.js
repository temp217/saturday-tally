// The database the app uses (env.DB), on Postgres. The app writes SQLite-style SQL; translate() turns it into Postgres wording.
import pg from 'pg';

function translate(q) { // the app's SQL, in Postgres wording
  if (q.startsWith('CREATE TABLE')) q = q.replace('INTEGER PRIMARY KEY AUTOINCREMENT', 'BIGSERIAL PRIMARY KEY').replace(/\bINTEGER\b/g, 'BIGINT').replace(/\bREAL\b/g, 'DOUBLE PRECISION');
  let n = 0;
  return q.replace(/\?(\d*)/g, (_, d) => '$' + (d || ++n));
}

export function connect(connectionString) {
  // Postgres sends big numbers as text; the app wants numbers
  pg.types.setTypeParser(20, Number);
  pg.types.setTypeParser(1700, Number);
  const pool = new pg.Pool({ connectionString, max: 8, connectionTimeoutMillis: 15000 });
  pool.on('error', e => console.error('Database connection dropped:', e.message));

  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    run_on: async c => { const r = await c.query(translate(q), args.map(a => a ?? null)); return { results: r.rows, meta: { changes: r.rowCount } }; },
    async first() { return (await this.run_on(pool)).results[0] ?? null; },
    all() { return this.run_on(pool); },
    run() { return this.run_on(pool); },
  });
  return {
    prepare: q => stmt(q),
    async batch(list) { // all or nothing
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const out = [];
        for (const s of list) out.push(await s.run_on(c));
        await c.query('COMMIT');
        return out;
      } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    },
  };
}
