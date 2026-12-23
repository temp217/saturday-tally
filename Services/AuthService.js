// Sign-in tokens, and the lock after too many wrong PINs.
import { one, run } from '../Data/Db.js';
import { Oops } from '../Helpers/Oops.js';
import { hex, sha } from '../Helpers/Security.js';
import { clubOf } from '../Models/Club.js';

// who = 'c<club id>' or 'o' for the app owner. secret = their saved PIN, so a new PIN signs every old phone out.
export async function sign(env, who, exp, secret) {
  await run(env.DB, `INSERT INTO meta(k,v) VALUES('key',?) ON CONFLICT(k) DO NOTHING`, hex(crypto.getRandomValues(new Uint8Array(32))));
  const { v } = await one(env.DB, `SELECT v FROM meta WHERE k='key'`);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `${who}.${exp}.` + hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${who}|${exp}|${secret}`)));
}
export const newToken = (env, who, secret) => sign(env, who, Date.now() + 30 * 864e5, secret);
export async function guard(env, req, who, good) { // 6 wrong PINs, then a 15 minute wait
  const id = (req.headers.get('cf-connecting-ip') || 'local') + '|' + who, now = Date.now(), f = await one(env.DB, `SELECT * FROM fails WHERE ip=?`, id);
  if (f && f.until > now && f.n >= 6) throw new Oops('Too many wrong PINs. Wait 15 minutes.', 429);
  if (await good()) return void await run(env.DB, `DELETE FROM fails WHERE ip=?`, id);
  await run(env.DB, `INSERT INTO fails(ip,n,until) VALUES(?1,1,?2) ON CONFLICT(ip) DO UPDATE SET n=CASE WHEN fails.until>?3 THEN fails.n+1 ELSE 1 END, until=?2`, id, now + 9e5, now);
  throw new Oops(who === 'o' ? 'Wrong PIN.' : 'Wrong club code or PIN.', 401);
}
export function readToken(req) { const t = (req.headers.get('authorization') || '').replace('Bearer ', ''), [who, exp] = t.split('.'); return { t, who, exp: Number(exp) }; }
export async function theirClub(env, req) {
  const { t, who, exp } = readToken(req), c = /^c\d{1,12}$/.test(who) && exp > Date.now() ? await clubOf(env.DB, Number(who.slice(1))) : null;
  if (!c || await sha(t) !== await sha(await sign(env, who, exp, c.pin))) throw new Oops('Sign in again.', 401);
  return c;
}
