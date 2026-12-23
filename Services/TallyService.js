import { rnd, shuffle } from '../Helpers/Random.js';

/* ---------- The tally rule ----------
   1. A set (2 x side) must finish before the next set opens.
   2. One buyer's numbers never follow each other, counting what they bought earlier,
      unless the numbers left in the set make that impossible.
   3. Three or more friends are not all put on one side when it can be avoided. */
function spread(list, k) { // k random numbers from a sorted list, none adjacent; null if impossible
  const n = list.length, W = Array.from({ length: n + 3 }, () => Array(k + 1).fill(0));
  for (let i = 0; i < n + 3; i++) W[i][0] = 1;
  const next = i => (list[i + 1] === list[i] + 1 ? i + 2 : i + 1);
  for (let i = n - 1; i >= 0; i--) for (let j = 1; j <= k; j++) W[i][j] = W[i + 1][j] + W[next(i)][j - 1];
  if (!W[0][k]) return null;
  const out = [];
  for (let i = 0, j = k; j > 0;) {
    if (rnd(W[i][j]) < W[next(i)][j - 1]) { out.push(list[i]); i = next(i); j--; } else i++;
  }
  return out;
}
export function pickNumbers({ taken, qty, total, side, mine = [] }) {
  const used = new Set(taken), size = side * 2, got = [];
  const sideOf = n => ((n - 1) % size < side ? 0 : 1);
  for (let start = 1; start <= total && got.length < qty; start += size) {
    const free = [];
    for (let n = start; n < start + size && n <= total; n++) if (!used.has(n)) free.push(n);
    const k = Math.min(qty - got.length, free.length);
    if (!k) continue;
    const own = new Set([...mine, ...got]);
    const clear = free.filter(n => !own.has(n - 1) && !own.has(n + 1));
    const ownHere = [...own].filter(n => n >= start && n < start + size);
    let best = null;
    for (let t = 0; t < 40; t++) {
      const c = spread(clear, k);
      if (!c) break;
      best = c;
      const all = [...ownHere, ...c];
      if (all.length < 3 || new Set(all.map(sideOf)).size === 2) break;
    }
    if (!best) { // not enough room: fewest neighbours we can find
      let low = Infinity;
      for (let t = 0; t < 300 && low; t++) {
        const c = shuffle(free).slice(0, k), s = new Set([...own, ...c]);
        const bad = c.filter(n => s.has(n - 1) || s.has(n + 1)).length;
        if (bad < low) { low = bad; best = c; }
      }
    }
    got.push(...best);
  }
  return got.length === qty ? shuffle(got) : null;
}
