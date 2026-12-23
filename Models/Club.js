// A club: its code, hashed PIN and settings.
import { DEFAULTS } from '../Config/AppSettings.js';
import { one, run } from '../Data/Db.js';

export const clubOf = (db, id) => one(db, `SELECT * FROM clubs WHERE id=?`, id);
export const settingsOf = c => ({ ...DEFAULTS, club: c.name, ...JSON.parse(c.settings || '{}') });
export const settings = async (db, id) => settingsOf(await clubOf(db, id));
export const saveSettings = (db, id, s) => run(db, `UPDATE clubs SET settings=?, name=? WHERE id=?`, JSON.stringify(s), s.club, id);
export const firstClub = async db => (await one(db, `SELECT MIN(id) id FROM clubs`)).id;
// one set of Paystack and Telegram keys can only serve one club: the first. Other clubs' money must never go there.
export async function extras(env, id) { const own = id === await firstClub(env.DB); return { online: own && !!env.PAYSTACK_SECRET, telegram: own && !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) }; }
