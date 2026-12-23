// An order: one buyer, one payment, one or more tallies.
import { HOLD } from '../Config/AppSettings.js';
import { one, run } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { code } from '../Helpers/Random.js';
import { text, whole, phoneNo } from '../Helpers/Validation.js';
import { settings } from './Club.js';

export async function newOrder(db, m, b, method, status) {
  const qty = whole(b.qty, 1, (await settings(db, m.club_id)).maxBuy, 'Number of tallies'), name = text(b.name, 40);
  if (name.length < 2) throw new Oops('Enter the buyer\'s name.');
  const phone = status === 'paid' && !text(b.phone, 20) ? '' : phoneNo(b.phone);
  // people halfway through paying count too, so we don't take money for numbers that are gone
  const held = (await one(db, `SELECT COALESCE(SUM(qty),0) q FROM orders WHERE match_id=? AND (status='paid' OR (status='pending' AND created>?))`, m.id, Date.now() - HOLD)).q;
  if (held + qty > m.total) throw new Oops(held >= m.total ? 'All tallies are taken or being paid for.' : `Only ${m.total - held} left right now.`, 409);
  if (phone && status === 'pending' && (await one(db, `SELECT COUNT(*) c FROM orders WHERE match_id=? AND phone=? AND status='pending' AND created>?`, m.id, phone, Date.now() - 6e5)).c >= 3) throw new Oops('You already have 3 unpaid requests. Pay one first, or wait 10 minutes.', 429);
  const names = Array.from({ length: qty }, (_, i) => text((b.names || [])[i], 40) || (i ? `${name} +${i}` : name));
  const id = code(20), now = Date.now();
  await run(db, `INSERT INTO orders(id,match_id,name,phone,names,qty,amount,method,status,created,paid_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, id, m.id, name, phone, JSON.stringify(names), qty, qty * m.price, method, status, now, status === 'paid' ? now : null);
  return id;
}
