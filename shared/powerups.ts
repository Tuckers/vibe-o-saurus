// Power-ups: earned as pity crates by whoever is in last place, or bought with points.

export type PowerKind =
  | 'redacted'
  | 'autocorrect'
  | 'mirror'
  | 'tiny'
  | 'hint'
  | 'chaos'
  | 'fog'
  | 'freeze'
  | 'disco'
  | 'double';

/** target = one chosen victim · all = everyone except the user · self = only the user */
export type PowerScope = 'target' | 'all' | 'self';

export interface PowerDef {
  icon: string;
  name: string;
  desc: string;
  scope: PowerScope;
  price: number;
  /** effect duration; 0 = instant / consumed some other way */
  ms: number;
  color: string;
}

export const POWERS: Record<PowerKind, PowerDef> = {
  redacted: { icon: '⬛', name: 'Redacted', desc: 'Every guess on their screen gets blacked out', scope: 'target', price: 120, ms: 20_000, color: '#111111' },
  autocorrect: { icon: '🔀', name: 'Auto-correct', desc: 'Their typing gets "helpfully" corrected', scope: 'target', price: 120, ms: 25_000, color: '#00b8d9' },
  mirror: { icon: '🪞', name: 'Mirror', desc: 'Flip their canvas sideways or upside down', scope: 'target', price: 150, ms: 20_000, color: '#a9d4ff' },
  tiny: { icon: '🔬', name: 'Small Text', desc: "Shrink everyone else's guesses to ant size", scope: 'all', price: 100, ms: 20_000, color: '#9fe6c8' },
  hint: { icon: '💡', name: 'Hint', desc: 'Reveal a secret letter only you can see', scope: 'self', price: 150, ms: 0, color: '#ffc21a' },
  chaos: { icon: '🌀', name: 'Chaos', desc: 'Their controls twist, drift and distort', scope: 'target', price: 150, ms: 20_000, color: '#8a4dff' },
  fog: { icon: '🌫️', name: 'Fog', desc: 'Their canvas goes dark except a tiny flashlight', scope: 'target', price: 150, ms: 15_000, color: '#7a7a7a' },
  freeze: { icon: '🧊', name: 'Freeze', desc: "Lock their guessing (or drawing) for 6s", scope: 'target', price: 100, ms: 6_000, color: '#bfe9ff' },
  disco: { icon: '🪩', name: 'Disco', desc: "Everyone else's screen turns into a disco", scope: 'all', price: 120, ms: 12_000, color: '#ff4fa3' },
  double: { icon: '🤑', name: 'Double Down', desc: 'Your next correct guess pays double', scope: 'self', price: 200, ms: 0, color: '#1fbf5f' },
};

export const POWER_KINDS = Object.keys(POWERS) as PowerKind[];
export const MAX_INVENTORY = 3;

export interface Effect {
  id: number;
  kind: PowerKind;
  by: string;
  /** victim id; null = everyone except `by` */
  target: string | null;
  until: number;
}

/** Is this effect currently hitting `playerId`? */
export function hits(e: Effect, playerId: string, now: number): boolean {
  if (e.until <= now) return false;
  if (POWERS[e.kind].scope === 'self') return e.by === playerId;
  return e.target === null ? e.by !== playerId : e.target === playerId;
}
