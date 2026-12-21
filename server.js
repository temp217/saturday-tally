// Starts the tally app and connects it to Postgres.
import http from 'node:http';
import os from 'node:os';
import pg from 'pg';
import app from './tally-app.js';

try { process.loadEnvFile(new URL('settings.txt', import.meta.url)); } catch { /* no settings.txt: use the host's own settings */ }
const { DATABASE_URL, ADMIN_PIN = '', OWNER_PIN = '', PORT = 3000 } = process.env;
const stop = m => { console.error('\n' + m + '\n'); process.exit(1); };
if (!DATABASE_URL) stop('DATABASE_URL is missing. Put your Postgres link in settings.txt.');
if (OWNER_PIN.length < 8 || OWNER_PIN === 'change-me') { // the clubs keep working, but no club can be added
  if (ADMIN_PIN.length < 6) stop('Set your own OWNER_PIN, 8 characters or more, in settings.txt or in your host\'s environment variables.');
  console.log('OWNER_PIN is missing or too short, so the owner page is off.');
}

// Postgres sends big numbers as text; the app wants numbers
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);
const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 8, connectionTimeoutMillis: 15000 });
pool.on('error', e => console.error('Database connection dropped:', e.message));

function translate(q) { // the app's SQL, in Postgres wording
  if (q.startsWith('CREATE TABLE')) q = q.replace('INTEGER PRIMARY KEY AUTOINCREMENT', 'BIGSERIAL PRIMARY KEY').replace(/\bINTEGER\b/g, 'BIGINT').replace(/\bREAL\b/g, 'DOUBLE PRECISION');
  let n = 0;
  return q.replace(/\?(\d*)/g, (_, d) => '$' + (d || ++n));
}
// When the admin opens the app on the laptop itself, "localhost" must never get into the QR code:
// on another phone it means that phone. Use the laptop's Wi-Fi address, or PUBLIC_URL if set.
function wifi() {
  const rank = n => (/virtual|vethernet|vmware|vbox|docker|wsl|tailscale|vpn|tun|br-/i.test(n) ? 2 : /wi-?fi|wlan|wlp|wireless|^en0$/i.test(n) ? 0 : 1);
  return Object.entries(os.networkInterfaces()).flatMap(([n, l]) => l.filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => ({ r: rank(n), ip: a.address }))).sort((a, b) => a.r - b.r)[0]?.ip;
}
function originFor(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, '');
  const host = req.headers.host || '', ip = wifi();
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host) && ip) return `http://${ip}:${PORT}`;
  return `${String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim() === 'https' ? 'https' : 'http'}://${host}`;
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' }; // lets the admin app talk to this server
const stmt = (q, args = []) => ({
  bind: (...a) => stmt(q, a),
  run_on: async c => { const r = await c.query(translate(q), args.map(a => a ?? null)); return { results: r.rows, meta: { changes: r.rowCount } }; },
  async first() { return (await this.run_on(pool)).results[0] ?? null; },
  all() { return this.run_on(pool); },
  run() { return this.run_on(pool); },
});
const DB = {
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
const { PAYSTACK_SECRET, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
const env = { DB, ADMIN_PIN, OWNER_PIN: OWNER_PIN === 'change-me' ? '' : OWNER_PIN, PAYSTACK_SECRET, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID };

let lastVisit = 0;
const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end();
    lastVisit = Date.now();
    const parts = [];
    let size = 0;
    for await (const c of req) { size += c.length; if (size > 1e5) { res.writeHead(413).end(); return req.destroy(); } parts.push(c); }
    // the last address is the one our own host added, so it can't be faked
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').pop().trim();
    const headers = { 'cf-connecting-ip': ip };
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    const body = req.method === 'POST' ? Buffer.concat(parts) : undefined;
    const r = await app.fetch(new Request(new URL(req.url, originFor(req)), { method: req.method === 'POST' ? 'POST' : 'GET', headers, body }), env);
    res.writeHead(r.status, { ...Object.fromEntries(r.headers), ...CORS });
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(400); res.end(); }
});

// Every minute, but only touch the database when a report is due or people are using the app.
// This lets a free database sleep during the week.
let nextReport = 0;
async function check() {
  await app.scheduled(null, env);
  nextReport = (await DB.prepare('SELECT MIN(report_at) t FROM matches WHERE reported_at IS NULL').first()).t ?? Infinity;
}
const everyMinute = () => (Date.now() >= nextReport || Date.now() - lastVisit < 20 * 60e3) && check().catch(e => { nextReport = 0; console.error('Minute check failed:', e.message); });
try { await check(); } catch (e) { stop('Could not connect to Postgres: ' + (e.message || e.code) + '\nCheck DATABASE_URL in settings.txt.'); }
setInterval(everyMinute, 60e3);
server.on('error', e => stop(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Set another PORT in settings.txt.` : e.message));
server.listen(PORT, () => {
  console.log('\nTally app is running and connected to Postgres.\n');
  const ip = wifi();
  console.log(ip ? `  Server address for the admin app (same Wi-Fi):  http://${ip}:${PORT}` : '  This laptop is not on any Wi-Fi, so phones cannot reach it.');
  console.log(`  On this laptop only:                            http://localhost:${PORT}`);
  console.log('  Owner page: add /owner to the address');
  console.log('\nPress Ctrl+C to stop it.\n');
});
