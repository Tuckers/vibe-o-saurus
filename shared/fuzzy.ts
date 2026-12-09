// Lenient guess matching: case/punctuation/spacing don't matter, small typos are forgiven.

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // strip accents
    .replace(/[^a-z0-9]/g, ''); // drop spaces, hyphens, punctuation
}

/** Optimal string alignment distance (Levenshtein + adjacent transpositions). */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => {
    const row = new Array<number>(n + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}

/** How many typos we forgive for a word of this (normalized) length. */
function allowance(len: number): number {
  if (len <= 3) return 0;
  if (len <= 5) return 1;
  if (len <= 9) return 2;
  return 3;
}

function stripPlural(s: string): string {
  if (s.length > 4 && s.endsWith('es')) return s.slice(0, -2);
  if (s.length > 3 && s.endsWith('s')) return s.slice(0, -1);
  return s;
}

export type GuessResult = 'correct' | 'close' | 'wrong';

/**
 * @param knownWords normalized words from the game's dictionary. A guess that is itself a different
 *   known word (e.g. "horse" when the answer is "house") must match exactly, typos aren't forgiven.
 */
export function judgeGuess(guess: string, answer: string, knownWords?: Set<string>): GuessResult {
  const g = normalize(guess);
  const a = normalize(answer);
  if (!g) return 'wrong';
  if (g === a || stripPlural(g) === stripPlural(a)) return 'correct';
  if (knownWords?.has(g) || knownWords?.has(stripPlural(g))) return 'wrong';
  const allowed = allowance(a.length);
  const dist = Math.min(editDistance(g, a), editDistance(stripPlural(g), stripPlural(a)));
  if (dist <= allowed) return 'correct';
  if (dist <= allowed + 1 && a.length >= 4) return 'close';
  return 'wrong';
}
