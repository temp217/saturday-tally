// Creates the tables on first use, and moves a database over from the one-club version.
import { one, run } from './Db.js';
import { DEFAULTS } from '../Config/AppSettings.js';
import { slug } from '../Helpers/Format.js';
import { hashPin } from '../Helpers/Security.js';
import { firstClub } from '../Models/Club.js';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS clubs(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE, name TEXT, pin TEXT, settings TEXT, active INTEGER, created INTEGER)`,
  `CREATE TABLE IF NOT EXISTS matches(id INTEGER PRIMARY KEY AUTOINCREMENT, club_id INTEGER, code TEXT UNIQUE, day TEXT, report_at INTEGER, open INTEGER, club TEXT, price INTEGER, total INTEGER, side INTEGER, bills TEXT, reported_at INTEGER, report_error TEXT, created INTEGER)`,
  `CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, match_id INTEGER, name TEXT, phone TEXT, names TEXT, qty INTEGER, amount INTEGER, fee REAL DEFAULT 0, method TEXT, status TEXT, sent INTEGER DEFAULT 0, created INTEGER, paid_at INTEGER, checked INTEGER DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS orders_match ON orders(match_id, status)`,
  `CREATE TABLE IF NOT EXISTS tickets(match_id INTEGER, no INTEGER, order_id TEXT, seat INTEGER, name TEXT, PRIMARY KEY(match_id, no), UNIQUE(order_id, seat))`,
  `CREATE TABLE IF NOT EXISTS fails(ip TEXT PRIMARY KEY, n INTEGER, until INTEGER)`,
];
const ready = new WeakSet();
export async function init(env) {
  const db = env.DB;
  if (ready.has(db)) return;
  await db.batch(TABLES.map(t => db.prepare(t)));
  // a database from the one-club version: add the column, then give its trainings to the first club
  try { await db.prepare(`SELECT club_id FROM matches LIMIT 1`).first(); } catch { try { await db.prepare(`ALTER TABLE matches ADD COLUMN club_id INTEGER`).run(); } catch (e) { if (!/exist|duplicate/i.test(String(e.message || e))) throw e; } }
  await db.prepare(`CREATE INDEX IF NOT EXISTS matches_club ON matches(club_id, id)`).run();
  if (!(await one(db, `SELECT COUNT(*) c FROM clubs`)).c && String(env.ADMIN_PIN || '').length >= 6) {
    const old = await one(db, `SELECT v FROM meta WHERE k='settings'`), s = old ? JSON.parse(old.v) : {};
    const name = s.club || DEFAULTS.club;
    await run(db, `INSERT INTO clubs(code,name,pin,settings,active,created) VALUES(?,?,?,?,1,?) ON CONFLICT(code) DO NOTHING`, slug(name), name, await hashPin(env.ADMIN_PIN), JSON.stringify({ ...s, club: name }), Date.now());
  }
  const first = await firstClub(db);
  if (first) await run(db, `UPDATE matches SET club_id=? WHERE club_id IS NULL`, first);
  ready.add(db);
}
