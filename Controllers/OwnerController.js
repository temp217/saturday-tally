// POST /api/owner/<action>: the app owner adds clubs, never sees their money or players.
import { all, run } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { slug } from '../Helpers/Format.js';
import { code } from '../Helpers/Random.js';
import { sha, hashPin } from '../Helpers/Security.js';
import { text, whole } from '../Helpers/Validation.js';
import { clubOf } from '../Models/Club.js';
import { guard, newToken, readToken, sign } from '../Services/AuthService.js';

export async function owner(env, req, path, b, origin) {
  const db = env.DB, secret = String(env.OWNER_PIN || '');
  if (secret.length < 8) throw new Oops('Setup is not finished: set OWNER_PIN on the server, 8 characters or more.', 500);
  if (path === 'login') { await guard(env, req, 'o', async () => await sha(String(b.pin)) === await sha(secret)); return { token: await newToken(env, 'o', secret) }; }
  const { t, who, exp } = readToken(req);
  if (who !== 'o' || !(exp > Date.now()) || await sha(t) !== await sha(await sign(env, 'o', exp, secret))) throw new Oops('Sign in again.', 401);
  const theirs = async () => { const c = await clubOf(db, whole(b.id, 1, 1e12, 'Club')); if (!c) throw new Oops('Not found.', 404); return c; };
  let made = null;
  if (path === 'create') {
    const name = text(b.name, 60), pin = code(6, '0123456789'), base = slug(name);
    if (name.length < 2) throw new Oops('Enter the club name.');
    for (let i = 1; !made; i++) {
      const c = i > 1 ? base + i : base;
      if (await run(db, `INSERT INTO clubs(code,name,pin,settings,active,created) VALUES(?,?,?,?,1,?) ON CONFLICT(code) DO NOTHING`, c, name, await hashPin(pin), JSON.stringify({ club: name }), Date.now())) made = { name, code: c, pin };
    }
  } else if (path === 'reset') { const c = await theirs(), pin = code(6, '0123456789'); await run(db, `UPDATE clubs SET pin=? WHERE id=?`, await hashPin(pin), c.id); made = { name: c.name, code: c.code, pin }; }
  else if (path === 'active') await run(db, `UPDATE clubs SET active=? WHERE id=?`, b.active ? 1 : 0, (await theirs()).id);
  else if (path !== 'state') throw new Oops('Not found.', 404);
  return { made, link: origin, clubs: await all(db, `SELECT c.id, c.code, c.name, c.active, c.created, (SELECT COUNT(*) FROM matches m WHERE m.club_id=c.id) trainings, (SELECT MAX(day) FROM matches m WHERE m.club_id=c.id) last FROM clubs c ORDER BY c.id DESC`) };
}
