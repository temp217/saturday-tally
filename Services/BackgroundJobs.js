// Runs every minute (server.js calls it).
import { all } from '../Data/Db.js';
import { init } from '../Data/DbInitializer.js';
import { checkPaystack } from './PaymentService.js';
import { sendReport } from './ReportService.js';

export async function runScheduledJobs(env) {
  await init(env);
  // players who paid and closed their browser
  if (env.PAYSTACK_SECRET) for (const o of await all(env.DB, `SELECT * FROM orders WHERE method='online' AND status='pending' AND created>? ORDER BY checked LIMIT 8`, Date.now() - 864e5)) await checkPaystack(env, o);
  for (const m of await all(env.DB, `SELECT * FROM matches WHERE reported_at IS NULL AND report_at<=?`, Date.now())) await sendReport(env, m);
}
