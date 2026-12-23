// /api/o/<id>: a buyer checks their order (GET), says they sent the money (POST .../sent) or drops it (POST .../drop).
import { one, run } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { checkPaystack, giveNumbers } from '../Services/PaymentService.js';
import { orderView } from '../ViewModels/OrderViewModel.js';

export async function order(env, parts, post) {
  const db = env.DB;
  const get = () => one(db, `SELECT * FROM orders WHERE id=?`, parts[2] || '');
  let o = await get();
  if (!o) throw new Oops('Not found.', 404);
  if (post && parts[3] === 'drop') await run(db, `UPDATE orders SET status='cancelled' WHERE id=? AND status='pending' AND sent=0 AND method<>'online'`, o.id);
  else if (post) await run(db, `UPDATE orders SET sent=1 WHERE id=? AND status='pending' AND method='transfer'`, o.id);
  else if (o.method === 'online' && o.status === 'pending') await checkPaystack(env, o);
  else if (o.status === 'paid') await giveNumbers(db, o.id);
  return orderView(env, await get());
}
