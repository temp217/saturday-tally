// Everything the club admin's screens show, sent after every action.
import { one, all } from '../Data/Db.js';
import { settings, extras } from '../Models/Club.js';
import { isOpen } from '../Models/Match.js';
import { report, reportText } from '../Services/ReportService.js';

export async function adminState(env, club, origin, plus = {}) {
  const db = env.DB;
  const now = await one(db, `SELECT * FROM matches WHERE club_id=? ORDER BY id DESC LIMIT 1`, club.id), out = { ...plus, clubCode: club.code, settings: await settings(db, club.id), ...await extras(env, club.id), match: null, past: [] };
  if (now) {
    const r = await report(db, now);
    out.match = { code: now.code, link: `${origin}/p/${now.code}`, day: now.day, price: now.price, total: now.total, side: now.side, open: isOpen(now), paused: !now.open && !now.reported_at, done: !!now.reported_at || Date.now() >= now.report_at, sent: !!now.reported_at, error: now.report_error };
    out.report = r; out.reportText = reportText(r);
    out.tickets = await all(db, `SELECT no, name, order_id FROM tickets WHERE match_id=? ORDER BY no`, now.id);
    out.orders = await all(db, `SELECT id,name,phone,qty,amount,method,status,sent,created FROM orders WHERE match_id=? AND status IN('pending','paid') ORDER BY created DESC`, now.id);
    out.past = await all(db, `SELECT m.day, m.code, COALESCE((SELECT SUM(amount) FROM orders WHERE match_id=m.id AND status='paid'),0) collected FROM matches m WHERE m.club_id=? AND m.id<>? ORDER BY m.id DESC LIMIT 20`, club.id, now.id);
  }
  return out;
}
