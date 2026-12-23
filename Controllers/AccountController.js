// POST /api/login: a club admin signs in with their club code and PIN.
import { one, all } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { slug } from '../Helpers/Format.js';
import { pinOk, stretch } from '../Helpers/Security.js';
import { text } from '../Helpers/Validation.js';
import { guard, newToken } from '../Services/AuthService.js';

export async function login(env, req, b) {
  const db = env.DB, typed = text(b.club, 40);
  let c = typed ? await one(db, `SELECT * FROM clubs WHERE code=?`, slug(typed)) : null;
  if (!typed) { const l = await all(db, `SELECT * FROM clubs ORDER BY id LIMIT 2`); if (l.length !== 1) throw new Oops('Enter your club code.'); c = l[0]; } // older apps, while there is one club
  await guard(env, req, 'club:' + slug(typed || c.code), async () => c ? pinOk(b.pin, c.pin) : (await stretch('x', 'x'), false));
  return { token: await newToken(env, 'c' + c.id, c.pin) };
}
