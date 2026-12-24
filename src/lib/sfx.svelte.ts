// Sound effects, synthesized with Web Audio so there are no files to load.

const STORE_KEY = 'dr-muted';
const VOLUME = 0.35;
/** Quieter while the mic is on, so the game doesn't talk over the player. */
const DUCKED = 0.1;
/** The same sound won't repeat faster than this, so a big room spamming guesses stays bearable. */
const MIN_GAP_MS = 80;

interface Note {
  /** start frequency (Hz) */
  f: number;
  /** end frequency, for slides */
  to?: number;
  /** start offset, seconds */
  at?: number;
  /** length, seconds */
  d: number;
  type?: OscillatorType;
  /** loudness, 0-1 */
  v?: number;
}

/** Evenly spaced notes. */
const run = (freqs: number[], step: number, d: number, type: OscillatorType, v: number): Note[] =>
  freqs.map((f, i) => ({ f, at: i * step, d, type, v }));

const SOUNDS = {
  join: () => run([440, 660], 0.08, 0.14, 'sine', 0.5),
  yourTurn: () => run([523, 659, 784], 0.11, 0.2, 'triangle', 0.8),
  go: () => run([392, 784], 0.1, 0.18, 'triangle', 0.7),
  wrong: () => {
    const f = 200 + Math.random() * 180; // every splat sounds a little different
    return [{ f, to: f * 0.4, d: 0.2, type: 'triangle', v: 0.6 }];
  },
  close: () => run([587, 622, 587, 622], 0.07, 0.09, 'triangle', 0.6),
  correct: () => [
    ...run([523, 659, 784, 1047], 0.09, 0.2, 'square', 0.35),
    { f: 1319, at: 0.36, d: 0.5, type: 'triangle', v: 0.7 },
  ],
  otherCorrect: () => run([784, 1047], 0.08, 0.18, 'triangle', 0.5),
  hint: () => run([1047, 1319, 1568, 2093], 0.06, 0.22, 'sine', 0.4),
  power: () => [{ f: 300, to: 900, d: 0.25, type: 'sawtooth', v: 0.2 }],
  hit: () => [
    { f: 900, to: 90, d: 0.45, type: 'sawtooth', v: 0.4 },
    { f: 110, to: 45, at: 0.1, d: 0.4, type: 'square', v: 0.3 },
  ],
  gift: () => run([659, 784, 988, 1319], 0.07, 0.16, 'triangle', 0.6),
  pop: () => [{ f: 350 + Math.random() * 250, to: 1100, d: 0.09, type: 'sine', v: 0.5 }],
  tick: () => [{ f: 1000, d: 0.05, type: 'square', v: 0.22 }],
  tock: () => [{ f: 1500, d: 0.08, type: 'square', v: 0.35 }],
  reveal: () => run([659, 523, 784], 0.12, 0.25, 'triangle', 0.6),
  sad: () => [
    ...run([311, 294, 277], 0.24, 0.24, 'sawtooth', 0.22),
    { f: 262, to: 233, at: 0.72, d: 0.7, type: 'sawtooth', v: 0.22 },
  ],
  whoosh: () => [
    { f: 120, to: 1000, d: 0.4, type: 'sawtooth', v: 0.18 },
    { f: 1047, at: 0.4, d: 0.35, type: 'triangle', v: 0.5 },
  ],
  winner: () => [
    ...run([523, 523, 523, 698], 0.14, 0.18, 'square', 0.3),
    ...[698, 880, 1047].map((f): Note => ({ f, at: 0.62, d: 1.1, type: 'triangle', v: 0.45 })),
  ],
} satisfies Record<string, () => Note[]>;

export type SoundName = keyof typeof SOUNDS;

class Sfx {
  muted = $state(localStorage.getItem(STORE_KEY) === '1');
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastPlayed = new Map<SoundName, number>();

  /** Audio has to be started from a tap or key press. iOS also suspends it at will, so this keeps listening. */
  unlockOnGesture() {
    const unlock = () => {
      if (!this.ctx) {
        if (typeof AudioContext === 'undefined') return;
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = VOLUME;
        this.master.connect(this.ctx.destination);
      }
      this.resume();
    };
    const events = ['pointerup', 'touchend', 'keydown'] as const;
    for (const ev of events) window.addEventListener(ev, unlock, { passive: true });
    return () => {
      for (const ev of events) window.removeEventListener(ev, unlock);
    };
  }

  toggle() {
    this.muted = !this.muted;
    localStorage.setItem(STORE_KEY, this.muted ? '1' : '0');
    if (!this.muted) this.play('pop');
  }

  duck(on: boolean) {
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(on ? DUCKED : VOLUME, this.ctx.currentTime, 0.05);
  }

  play(name: SoundName) {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state !== 'running') return this.resume(); // drop it rather than play it late
    const now = performance.now();
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < MIN_GAP_MS) return;
    this.lastPlayed.set(name, now);
    for (const n of SOUNDS[name]() as Note[]) this.note(this.ctx, n);
  }

  private resume() {
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  private note(ctx: AudioContext, n: Note) {
    const t = ctx.currentTime + (n.at ?? 0);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.setValueAtTime(n.f, t);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t + n.d);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(n.v ?? 0.5, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + n.d);
    osc.connect(env).connect(this.master!);
    osc.start(t);
    osc.stop(t + n.d + 0.02);
  }
}

export const sfx = new Sfx();
