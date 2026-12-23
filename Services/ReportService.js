// The money report for a training, and sending it to Telegram.
import { all, run } from '../Data/Db.js';
import { naira, longDay } from '../Helpers/Format.js';
import { extras } from '../Models/Club.js';

export async function report(db, m) {
  const by = await all(db, `SELECT method, SUM(qty) q, SUM(amount) a, SUM(fee) f FROM orders WHERE match_id=? AND status='paid' GROUP BY method`, m.id);
  const sum = k => by.reduce((s, r) => s + (r[k] || 0), 0), bills = JSON.parse(m.bills);
  const spent = bills.reduce((s, b) => s + (b.a || 0), 0), fees = sum('f');
  return { club: m.club, day: m.day, sold: sum('q'), collected: sum('a'), by: by.map(r => ({ method: r.method, qty: r.q, amount: r.a })), fees, bills, spent, balance: sum('a') - fees - spent };
}
export function reportText(r) {
  return [`${r.club}: money report`, longDay(r.day), '', `Tallies sold: ${r.sold}`, `Total collected: ${naira(r.collected)}`, '', 'Bills',
    ...r.bills.map(b => `- ${b.n}: ${b.a == null ? 'not entered yet' : naira(b.a)}`), ...(r.fees ? [`- Online payment charges: ${naira(r.fees)}`] : []),
    '', `Total out: ${naira(r.spent + r.fees)}`, `Balance for the club: ${naira(r.balance)}`].join('\n');
}
export async function sendReport(env, m) {
  // claim it first so it can never go out twice
  if (!await run(env.DB, `UPDATE matches SET reported_at=?, open=0 WHERE id=? AND reported_at IS NULL`, Date.now(), m.id)) return;
  if (!(await extras(env, m.club_id)).telegram) return;
  let err = null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: reportText(await report(env.DB, m)) }) });
    if (!r.ok) err = `Telegram refused the message (${r.status}). Check the bot is in the group.`;
  } catch { err = 'Telegram could not be reached. Share the report yourself.'; }
  if (err) await run(env.DB, `UPDATE matches SET report_error=? WHERE id=?`, err, m.id);
}
