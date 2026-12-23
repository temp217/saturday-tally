// Cleans and checks what people type. Each one throws a message the person can read.
import { Oops } from './Oops.js';

export const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const whole = (v, lo, hi, what) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw new Oops(`${what} must be a whole number from ${lo} to ${hi}.`); return n; };
export function phoneNo(v) {
  let p = String(v ?? '').replace(/[^\d]/g, '');
  if (p.startsWith('234')) p = '0' + p.slice(3).replace(/^0/, '');
  if (!/^0[789][01]\d{8}$/.test(p)) throw new Oops('Enter a correct Nigerian phone number, like 0803 000 0000.');
  return p;
}
export const newPin = p => { p = String(p ?? ''); if (p.length < 6 || p.length > 40) throw new Oops('The PIN must be 6 characters or more.'); return p; };
export function cleanBills(list) {
  if (!Array.isArray(list) || list.length > 30) throw new Oops('Too many bills.');
  return list.map(b => ({ n: text(b.n, 50), a: b.a === '' || b.a == null ? null : whole(b.a, 0, 1e8, `${text(b.n, 50) || 'Bill'} amount`) })).filter(b => b.n);
}
