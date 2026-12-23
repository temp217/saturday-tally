/* Match-day Tally: sends each request to its controller.
   server.js starts it and connects it to Postgres. Settings are in settings.txt. */
import { init } from './Data/DbInitializer.js';
import { Oops } from './Helpers/Oops.js';
import { json } from './Helpers/Results.js';
import { theirClub } from './Services/AuthService.js';
import { runScheduledJobs } from './Services/BackgroundJobs.js';
import { home } from './Controllers/HomeController.js';
import { login } from './Controllers/AccountController.js';
import { owner } from './Controllers/OwnerController.js';
import { seller } from './Controllers/AdminController.js';
import { match } from './Controllers/MatchController.js';
import { order } from './Controllers/OrderController.js';

const app = {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname, parts = p.split('/').filter(Boolean);
    try {
      if (parts[0] !== 'api') return home(p, parts);
      if (!env.DB) throw new Oops('Setup is not finished: the database is not connected.', 500);
      await init(env);
      const post = req.method === 'POST', b = post ? await req.json().catch(() => ({})) : {};
      if (parts[1] === 'login' && post) return json(await login(env, req, b));                                                 // POST /api/login
      if (parts[1] === 'owner' && post) return json(await owner(env, req, parts[2], b, url.origin));                           // POST /api/owner/<action>
      if (parts[1] === 'a' && post) return json(await seller(env, req, await theirClub(env, req), parts[2], b, url.origin));   // POST /api/a/<action>
      if (parts[1] === 'm') return json(await match(env, url, parts, post, b));                                                // /api/m/<code>
      if (parts[1] === 'o') return json(await order(env, parts, post));                                                        // /api/o/<id>[/sent|/drop]
      throw new Oops('Not found.', 404);
    } catch (e) {
      if (!(e instanceof Oops)) console.error(e);
      return json({ error: e instanceof Oops ? e.message : 'Something went wrong. Try again.' }, e.status || 500);
    }
  },
  scheduled: (_event, env) => runScheduledJobs(env),
};
export default app;
