// POST /api/a/<action>: a signed-in club admin runs their training.
import { one, run } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { code } from '../Helpers/Random.js';
import { pinOk, hashPin } from '../Helpers/Security.js';
import { text, whole, newPin, cleanBills } from '../Helpers/Validation.js';
import { settingsOf, saveSettings } from '../Models/Club.js';
import { dueAt, isOpen } from '../Models/Match.js';
import { newOrder } from '../Models/Order.js';
import { guard, newToken } from '../Services/AuthService.js';
import { giveNumbers, markPaid } from '../Services/PaymentService.js';
import { sendReport } from '../Services/ReportService.js';
import { adminState } from '../ViewModels/AdminViewModel.js';

export async function seller(env, req, club, path, b, origin) {
  const db = env.DB, m = await one(db, `SELECT * FROM matches WHERE club_id=? ORDER BY id DESC LIMIT 1`, club.id), s = settingsOf(club), plus = {};
  const need = () => { if (!m) throw new Oops('Set the training date first.'); return m; };
  const mine = async () => { const o = await one(db, `SELECT * FROM orders WHERE id=? AND match_id=?`, String(b.id), need().id); if (!o) throw new Oops('Not found.', 404); return o; };
  const startOf = day => {
    if (!/^\d{4}-\d\d-\d\d$/.test(day || '') || isNaN(Date.parse(day))) throw new Oops('Choose the training date.');
    const at = dueAt(day, s.time);
    if (at <= Date.now()) throw new Oops(`${s.time} on that day has passed. Pick another date, or change the report time in Settings.`);
    return at;
  };
  switch (path) {
    case 'state': break;
    case 'open': {
      if (m && isOpen(m)) throw new Oops('This training is still open. Send its report first.');
      if (!club.active) throw new Oops('This club\'s account is paused. Contact the person who gave you the app.', 403);
      const at = startOf(b.day);
      await run(db, `INSERT INTO matches(club_id,code,day,report_at,open,club,price,total,side,bills,created) VALUES(?,?,?,?,1,?,?,?,?,?,?)`, club.id, code(7), b.day, at, s.club, s.price, s.total, s.side, JSON.stringify(s.bills), Date.now());
      break;
    }
    case 'day': { // training moved: same QR code, same tallies, new date
      if (need().reported_at || Date.now() >= m.report_at) throw new Oops('This training has ended. Set a new date.');
      await run(db, `UPDATE matches SET day=?, report_at=? WHERE id=? AND reported_at IS NULL`, b.day, startOf(b.day), m.id);
      break;
    }
    case 'sales': await run(db, `UPDATE matches SET open=? WHERE id=? AND reported_at IS NULL`, b.open ? 1 : 0, need().id); break;
    case 'cash': if (!isOpen(need())) throw new Oops('Sales are closed.'); await giveNumbers(db, await newOrder(db, m, b, 'cash', 'paid')); break;
    case 'confirm': { const o = await mine(); if (o.method === 'online') throw new Oops('Online payments confirm themselves.'); await markPaid(db, o.id); break; }
    case 'reject': await mine(); await run(db, `UPDATE orders SET status='rejected' WHERE id=? AND status='pending' AND method<>'online'`, b.id); break;
    case 'cancel': throw new Oops('A sold tally can never be cancelled.', 403);
    case 'bills': {
      const bills = cleanBills(b.bills);
      if (m) await run(db, `UPDATE matches SET bills=? WHERE id=?`, JSON.stringify(bills), m.id);
      await saveSettings(db, club.id, { ...s, bills });
      break;
    }
    case 'settings': {
      const n = { ...s, club: text(b.club, 60) || s.club, price: whole(b.price, 50, 1e6, 'Price'), side: whole(b.side, 1, 30, 'Players per side'), total: whole(b.total, 2, 1000, 'Number of tallies'), maxBuy: whole(b.maxBuy, 1, 30, 'Most per person'), time: b.time, weekday: whole(b.weekday ?? s.weekday, 0, 6, 'Training day'), teams: (Array.isArray(b.teams) ? b.teams : s.teams).slice(0, 1000).map(t => text(t, 24)), bank: { bank: text(b.bank, 40), number: text(b.number, 20).replace(/\D/g, ''), holder: text(b.holder, 60) } };
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.time || '')) throw new Oops('Choose the report time.');
      if (n.total % (n.side * 2)) throw new Oops(`Number of tallies must fill complete sets of ${n.side * 2}.`);
      if (n.bank.number && n.bank.number.length !== 10) throw new Oops('The account number must be 10 digits.');
      if (m && isOpen(m)) {
        const at = dueAt(m.day, n.time);
        if (at <= Date.now()) throw new Oops('That report time has already passed today.');
        await run(db, `UPDATE matches SET club=?, report_at=? WHERE id=?`, n.club, at, m.id);
        // price and numbers only change before anyone has bought
        await run(db, `UPDATE matches SET price=?, total=?, side=? WHERE id=? AND NOT EXISTS(SELECT 1 FROM orders WHERE match_id=matches.id)`, n.price, n.total, n.side, m.id);
      }
      await saveSettings(db, club.id, n);
      break;
    }
    case 'pin': {
      const pin = newPin(b.pin);
      await guard(env, req, 'club:' + club.code, () => pinOk(b.old, club.pin));
      const saved = await hashPin(pin);
      await run(db, `UPDATE clubs SET pin=? WHERE id=?`, saved, club.id);
      plus.token = await newToken(env, 'c' + club.id, saved);
      break;
    }
    case 'report': await sendReport(env, need()); break;
    default: throw new Oops('Not found.', 404);
  }
  return adminState(env, club, origin, plus);
}
