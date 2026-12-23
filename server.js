// Starts the tally app and connects it to Postgres (like Program.cs). Requests go to Startup.js.
import http from 'node:http';
import app from './Startup.js';
import { connect } from './Data/PostgresDatabase.js';
import { wifi, originFor } from './Helpers/Network.js';

try { process.loadEnvFile(new URL('settings.txt', import.meta.url)); } catch { /* no settings.txt: use the host's own settings */ }
const { DATABASE_URL, ADMIN_PIN = '', OWNER_PIN = '', PORT = 3000 } = process.env;
const stop = m => { console.error('\n' + m + '\n'); process.exit(1); };
if (!DATABASE_URL) stop('DATABASE_URL is missing. Put your Postgres link in settings.txt.');
if (OWNER_PIN.length < 8 || OWNER_PIN === 'change-me') { // the clubs keep working, but no club can be added
  if (ADMIN_PIN.length < 6) stop('Set your own OWNER_PIN, 8 characters or more, in settings.txt or in your host\'s environment variables.');
  console.log('OWNER_PIN is missing or too short, so the owner page is off.');
}

const DB = connect(DATABASE_URL);

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' }; // lets the admin app talk to this server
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
    const r = await app.fetch(new Request(new URL(req.url, originFor(req, PORT)), { method: req.method === 'POST' ? 'POST' : 'GET', headers, body }), env);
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
