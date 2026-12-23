// What a buyer sees about their own order.
import { HOLD } from '../Config/AppSettings.js';
import { one, all } from '../Data/Db.js';
import { settings } from '../Models/Club.js';

export async function orderView(env, o) {
  const db = env.DB, m = await one(db, `SELECT * FROM matches WHERE id=?`, o.match_id), s = await settings(db, m.club_id);
  const t = await all(db, `SELECT no, name FROM tickets WHERE order_id=? ORDER BY seat`, o.id);
  return { id: o.id, ref: o.id.slice(0, 5).toUpperCase(), status: o.status, qty: o.qty, amount: o.amount, method: o.method, sent: !!o.sent, side: m.side, tickets: t, bank: o.method === 'transfer' && o.status === 'pending' ? s.bank : null,
    hold: o.status === 'pending' ? Math.max(0, o.created + HOLD - Date.now()) : 0 }; // milliseconds its tallies are still kept for the buyer
}
