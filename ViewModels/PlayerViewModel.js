// What the player's page shows for a training.
import { HOLD } from '../Config/AppSettings.js';
import { one } from '../Data/Db.js';
import { settings, extras } from '../Models/Club.js';
import { isOpen } from '../Models/Match.js';
import { report } from '../Services/ReportService.js';

export async function playerView(env, m) {
  const db = env.DB, s = await settings(db, m.club_id), sold = (await one(db, `SELECT COUNT(*) c FROM tickets WHERE match_id=?`, m.id)).c;
  const done = !!m.reported_at || Date.now() >= m.report_at;
  return { club: m.club, day: m.day, price: m.price, side: m.side, left: m.total - sold, open: isOpen(m), maxBuy: s.maxBuy, online: (await extras(env, m.club_id)).online, transfer: !!s.bank.number, teams: s.teams, hold: HOLD, report: done ? await report(db, m) : null };
}
