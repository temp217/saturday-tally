// Shortcuts over env.DB, the database server.js gives the app (prepare, bind, first, all, run, batch).
export const one = (db, q, ...a) => db.prepare(q).bind(...a).first();
export const all = async (db, q, ...a) => (await db.prepare(q).bind(...a).all()).results;
export const run = async (db, q, ...a) => (await db.prepare(q).bind(...a).run()).meta.changes;
