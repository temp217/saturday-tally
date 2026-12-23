// Payments, and giving out numbers once an order is paid.
import { one, all, run } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { pickNumbers } from './TallyService.js';

export async function giveNumbers(db, id) { // safe to call twice, or for many buyers at once
  for (let t = 0; t < 25; t++) {
    const o = await one(db, `SELECT * FROM orders WHERE id=?`, id);
    if (!o || o.status !== 'paid') return;
    if (await one(db, `SELECT 1 x FROM tickets WHERE order_id=?`, id)) return;
    const m = await one(db, `SELECT * FROM matches WHERE id=?`, o.match_id);
    const rows = await all(db, `SELECT t.no, o.phone FROM tickets t JOIN orders o ON o.id=t.order_id WHERE t.match_id=?`, m.id);
    const nos = pickNumbers({ taken: rows.map(r => r.no), qty: o.qty, total: m.total, side: m.side, mine: o.phone ? rows.filter(r => r.phone === o.phone).map(r => r.no) : [] });
    if (!nos) return; // sold out: the admin sees this order as "refund"
    const names = JSON.parse(o.names);
    try {
      await db.batch(nos.map((n, i) => db.prepare(`INSERT INTO tickets(match_id,no,order_id,seat,name) VALUES(?,?,?,?,?)`).bind(m.id, n, id, i, names[i] || o.name)));
      return;
    } catch (e) { if (!/unique|constraint|deadlock/i.test(String(e.message || e))) throw e; } // someone took one first: pick again
  }
  throw new Oops('Too busy, try again.', 503);
}
export async function markPaid(db, id, fee = 0) {
  await run(db, `UPDATE orders SET status='paid', paid_at=?, fee=? WHERE id=? AND status IN('pending','rejected')`, Date.now(), fee, id);
  await giveNumbers(db, id);
}
export async function paystack(env, path, body) {
  const r = await fetch('https://api.paystack.co' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + env.PAYSTACK_SECRET, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j.status) throw new Oops('The payment service did not answer. Try again, or pay by transfer.', 502);
  return j.data;
}
export async function checkPaystack(env, o) {
  // only one check every 4 seconds per order, however many screens are waiting
  if (!await run(env.DB, `UPDATE orders SET checked=? WHERE id=? AND checked<?`, Date.now(), o.id, Date.now() - 4000)) return;
  let d; try { d = await paystack(env, '/transaction/verify/' + o.id); } catch { return; }
  if (d.status === 'success' && d.reference === o.id && d.currency === 'NGN' && d.amount >= o.amount * 100) await markPaid(env.DB, o.id, (d.fees || 0) / 100);
}
