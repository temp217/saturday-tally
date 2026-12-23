// /api/m/<code>: a player opens the QR code's page (GET) or asks for tallies (POST).
import { one, run } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { phoneNo } from '../Helpers/Validation.js';
import { settings, extras } from '../Models/Club.js';
import { isOpen } from '../Models/Match.js';
import { newOrder } from '../Models/Order.js';
import { paystack } from '../Services/PaymentService.js';
import { playerView } from '../ViewModels/PlayerViewModel.js';
import { orderView } from '../ViewModels/OrderViewModel.js';

export async function match(env, url, parts, post, b) {
  const db = env.DB;
  const m = await one(db, `SELECT * FROM matches WHERE code=?`, parts[2] || '');
  if (!m) throw new Oops('This QR code is not for any match. Scan the new one.', 404);
  if (!post) return playerView(env, m);
  if (!isOpen(m)) throw new Oops('Sales are closed for this match.');
  const method = ['online', 'cash'].includes(b.method) ? b.method : 'transfer', online = method === 'online';
  if (online ? !(await extras(env, m.club_id)).online : method === 'transfer' && !(await settings(db, m.club_id)).bank.number) throw new Oops('That way of paying is not available.');
  const id = await newOrder(db, m, b, method, 'pending');
  let pay = null;
  if (online) {
    try {
      pay = (await paystack(env, '/transaction/initialize', { reference: id, amount: m.price * Number(b.qty) * 100, currency: 'NGN', email: `${phoneNo(b.phone)}@${url.hostname}`, callback_url: `${url.origin}/p/${m.code}` })).authorization_url;
    } catch (e) { await run(db, `UPDATE orders SET status='rejected' WHERE id=?`, id); throw e; }
  }
  return { ...await orderView(env, await one(db, `SELECT * FROM orders WHERE id=?`, id)), pay };
}
