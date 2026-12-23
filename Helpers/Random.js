// Fair random numbers and codes, from the browser-grade random source.
export function rnd(n) { // fair random whole number, 0 to n-1
  const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
export function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const code = (n, set = 'abcdefghjkmnpqrstuvwxyz23456789') => Array.from({ length: n }, () => set[rnd(set.length)]).join('');
