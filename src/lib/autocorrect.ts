// The "Auto-correct" power-up: a keyboard that helps in all the wrong ways.
// After you delete something, your next keystroke is left alone, so a victim can always fix it.

const NEIGHBORS: Record<string, string> = {
  q: 'wa', w: 'qes', e: 'wrd', r: 'etf', t: 'ryg', y: 'tuh', u: 'yij', i: 'uok', o: 'ipl', p: 'ol',
  a: 'qsz', s: 'adwx', d: 'sfec', f: 'dgrv', g: 'fhtb', h: 'gjyn', j: 'hkum', k: 'jli', l: 'kop',
  z: 'asx', x: 'zsc', c: 'xdv', v: 'cfb', b: 'vgn', n: 'bhm', m: 'njk',
};
const SILLY = ['duck', 'banana', 'moist', 'pickle', 'burrito', 'beans', 'frog', 'noodle', 'yeet', 'sorry', 'grandma', 'spoon'];
const SPICE = ['🦆', '💅', 'lol', '!!', '?', 'uwu'];

export interface AutocorrectState {
  safe: boolean;
}

function pick<T>(a: readonly T[]): T {
  return a[Math.floor(Math.random() * a.length)];
}

export function autocorrect(prev: string, next: string, st: AutocorrectState): string {
  if (next.length < prev.length) {
    st.safe = true; // they're fixing it, give them a break
    return next;
  }
  if (next.length !== prev.length + 1 || !next.startsWith(prev)) return next;
  if (st.safe) {
    st.safe = false;
    return next;
  }
  const c = next[next.length - 1];
  const lower = c.toLowerCase();

  // Finishing a word? Maybe "correct" the whole thing.
  if (c === ' ') {
    const m = prev.match(/(\S{3,})$/);
    if (m && Math.random() < 0.5) return prev.slice(0, -m[1].length) + pick(SILLY) + ' ';
    return next;
  }
  if (Math.random() > 0.38) return next;
  const roll = Math.random();
  if (roll < 0.55 && NEIGHBORS[lower]) {
    const swap = pick([...NEIGHBORS[lower]]);
    return prev + (c === lower ? swap : swap.toUpperCase());
  }
  if (roll < 0.8) return prev + c + c; // stuttter
  return prev + c + pick(SPICE);
}
