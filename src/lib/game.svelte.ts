import type { ClientMsg, DrawOp, RoomState, ServerMsg } from '../../shared/protocol';
import { hits, POWERS, type PowerKind } from '../../shared/powerups';
import { sfx } from './sfx.svelte';

export interface Cursor {
  id: string;
  x: number;
  y: number;
  seen: number;
}

export const FLOAT_ANIMS = ['slam', 'spin', 'drop', 'fly', 'jelly', 'zoom'] as const;
export const FLOAT_STYLES = ['solid', 'hollow', 'sticker', 'solid', 'shadow'] as const;

export interface Floater {
  key: number;
  by: string;
  text: string;
  color: string;
  name: string;
  x: number;
  y: number;
  r: number;
  size: number;
  anim: (typeof FLOAT_ANIMS)[number];
  look: (typeof FLOAT_STYLES)[number];
  /** fly-in start offset (vw/vh) */
  fx: number;
  fy: number;
  /** spam shrink: 1 for someone's first few on-screen guesses, smaller for every one after */
  k: number;
}

/** How many of one player's guesses can be on screen at full size before the rest start shrinking. */
export const SPAM_FREE = 3;
export function spamScale(onScreen: number) {
  return onScreen < SPAM_FREE ? 1 : Math.max(0.14, 0.72 ** (onScreen - SPAM_FREE + 1));
}

export interface Particle {
  dx: number;
  dy: number;
  r: number;
  s: number;
  d: number; // delay ms
}

export interface Burst {
  key: number;
  /** emoji, or null for confetti squares */
  e: string | null;
  /** canvas-logical coords (emoji) or viewport fraction (confetti) */
  x: number;
  y: number;
  color?: string;
  /** emoji animation style (picked from the shared coords, so every screen plays the same one) */
  style?: EmojiStyle;
  /** sender's name, shown on the rising reactions */
  name?: string;
  parts: (Particle & { c?: string; sw?: number; fx?: number })[];
}

export type EmojiStyle = 'rise' | 'stream' | 'bounce' | 'pop' | 'zoom' | 'rain';
// 'rise' (Teams-style reaction) is weighted to show up most often.
const EMOJI_STYLES: EmojiStyle[] = ['rise', 'rise', 'stream', 'rise', 'bounce', 'pop', 'stream', 'zoom', 'rain'];
const EMOJI_TTL: Record<EmojiStyle, number> = { rise: 3200, stream: 3900, bounce: 2700, pop: 1900, zoom: 1700, rain: 2900 };

export interface Announcement {
  key: number;
  kind: PowerKind;
  /** headline, e.g. "MIRROR!" */
  title: string;
  /** "Gremlin → Noodle" */
  line: string;
  big: boolean; // full slam (used on / given to you) vs. a side toast
}

export interface HintFlash {
  key: number;
  letter: string;
  /** from the Hint power-up: only this player sees it */
  secret: boolean;
}

export interface Banner {
  key: number;
  text: string;
  sub: string;
  color: string;
}

type DrawListener = (msg: ServerMsg) => void;

function playerId(): string {
  // Per-tab identity (sessionStorage) so you can open several tabs to test, but a reload keeps your score.
  let id = sessionStorage.getItem('dr-id');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('dr-id', id);
  }
  return id;
}

let seq = 0;

export class Game {
  code: string;
  name: string;
  /** Kid mode, chosen when joining. */
  kid: boolean;
  you = $state<string>('');
  state = $state<RoomState | null>(null);
  status = $state<'connecting' | 'open' | 'closed'>('connecting');
  choices = $state<string[]>([]);
  word = $state<string | null>(null);
  cursors = $state<Record<string, Cursor>>({});
  floaters = $state<Floater[]>([]);
  banners = $state<Banner[]>([]);
  toast = $state<{ key: number; text: string } | null>(null);
  error = $state<string | null>(null);
  /** Removed from the room for being idle. */
  booted = $state(false);
  bursts = $state<Burst[]>([]);
  hintFlash = $state<HintFlash | null>(null);
  freshHints = $state<number[]>([]); // mask indices just revealed
  shakeKey = $state(0);
  announcements = $state<Announcement[]>([]);
  /** Letters revealed only to us by the Hint power-up: mask index → letter. */
  privateHints = $state<Record<number, string>>({});
  clockOffset = 0;

  /** Authoritative op list mirrored from the server (not reactive: the canvas redraws imperatively). */
  ops: DrawOp[] = [];
  private currentStroke: Extract<DrawOp, { k: 'stroke' }> | null = null;
  private drawListeners = new Set<DrawListener>();
  private ws: WebSocket | null = null;
  private retry = 0;
  private dead = false;

  constructor(code: string, name: string, kid: boolean) {
    this.code = code;
    this.name = name;
    this.kid = kid;
    this.connect();
  }

  get me() {
    return this.state?.players.find((p) => p.id === this.you) ?? null;
  }
  get isDrawer() {
    return !!this.state && this.state.drawerId === this.you;
  }
  get isHost() {
    return !!this.me?.isHost;
  }
  player(id: string | null | undefined) {
    return this.state?.players.find((p) => p.id === id) ?? null;
  }
  serverNow() {
    return Date.now() + this.clockOffset;
  }

  onDraw(fn: DrawListener) {
    this.drawListeners.add(fn);
    return () => this.drawListeners.delete(fn);
  }

  private connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/room/${this.code}/ws`);
    this.ws = ws;
    this.status = 'connecting';
    ws.onopen = () => {
      this.retry = 0;
      this.status = 'open';
      this.send({ t: 'join', id: playerId(), name: this.name, kid: this.kid });
    };
    ws.onmessage = (ev) => this.handle(JSON.parse(ev.data) as ServerMsg);
    ws.onclose = () => {
      this.status = 'closed';
      if (this.dead) return;
      const wait = Math.min(5000, 500 * 2 ** this.retry++);
      setTimeout(() => !this.dead && this.connect(), wait);
    };
  }

  /** Come back after being booted. */
  rejoin() {
    this.booted = false;
    this.dead = false;
    this.connect();
  }

  destroy() {
    this.dead = true;
    this.ws?.close();
  }

  send(msg: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private setState(s: RoomState) {
    this.clockOffset = s.now - Date.now();
    const prev = this.state;
    const prevMask = prev?.mask;
    this.state = s;
    if (prev) this.playTransition(prev, s);
    if (s.phase === 'drawing' && prevMask && s.mask && prevMask.length === s.mask.length) {
      const fresh = [...s.mask].flatMap((ch, i) => (prevMask[i] === '_' && ch !== '_' ? [i] : []));
      if (fresh.length) this.onHint(fresh, s.mask);
    }
    if (s.phase !== 'choosing' || s.drawerId !== this.you) this.choices = [];
    if (s.phase !== 'drawing') {
      this.word = null;
      this.privateHints = {};
    }
    // Drop cursors for players that left the room.
    for (const id of Object.keys(this.cursors)) {
      if (!s.players.some((p) => p.id === id && p.connected)) delete this.cursors[id];
    }
  }

  private playTransition(prev: RoomState, s: RoomState) {
    if (s.phase === prev.phase) {
      if (s.phase === 'lobby' && s.players.length > prev.players.length) sfx.play('join');
      return;
    }
    if (s.phase === 'interlude') sfx.play('whoosh');
    else if (s.phase === 'choosing' && s.drawerId === this.you) sfx.play('yourTurn');
    else if (s.phase === 'drawing') sfx.play('go');
    else if (s.phase === 'reveal') sfx.play(Object.keys(s.turnPoints).length ? 'reveal' : 'sad');
    else if (s.phase === 'gameover') sfx.play('winner');
  }

  private emit(msg: ServerMsg) {
    for (const fn of this.drawListeners) fn(msg);
  }

  private handle(msg: ServerMsg) {
    switch (msg.t) {
      case 'welcome':
        this.you = msg.you;
        this.ops = msg.ops;
        this.currentStroke = null;
        this.setState(msg.state);
        this.emit({ t: 'ops', ops: msg.ops });
        break;
      case 'state':
        this.setState(msg.state);
        break;
      case 'choices':
        this.choices = msg.words;
        break;
      case 'word':
        this.word = msg.word;
        break;
      case 'sb':
        this.currentStroke = { k: 'stroke', c: msg.c, s: msg.s, e: msg.e, p: [...msg.p] };
        this.ops.push(this.currentStroke);
        this.emit(msg);
        break;
      case 'sp':
        this.currentStroke?.p.push(...msg.p);
        this.emit(msg);
        break;
      case 'fill':
        this.currentStroke = null;
        this.ops.push({ k: 'fill', c: msg.c, x: msg.x, y: msg.y });
        this.emit(msg);
        break;
      case 'clear':
        this.currentStroke = null;
        this.ops.push({ k: 'clear' });
        this.emit(msg);
        break;
      case 'ops':
        this.currentStroke = null;
        this.ops = msg.ops;
        this.emit(msg);
        break;
      case 'cur':
        this.cursors[msg.id] = { id: msg.id, x: msg.x, y: msg.y, seen: Date.now() };
        break;
      case 'gone':
        delete this.cursors[msg.id];
        break;
      case 'wrong': {
        sfx.play('wrong');
        const p = this.player(msg.id);
        const key = ++seq;
        const size = Math.max(2.4, 7 - msg.text.length * 0.2) * (0.8 + Math.random() * 0.5);
        const edge = Math.floor(Math.random() * 4);
        const onScreen = this.floaters.filter((f) => f.by === msg.id).length;
        this.floaters = [
          ...this.floaters.slice(-60),
          {
            key,
            by: msg.id,
            text: msg.text,
            color: p?.color ?? '#111',
            name: p?.name ?? '?',
            x: msg.x,
            y: msg.y,
            r: msg.r,
            size,
            anim: pick(FLOAT_ANIMS),
            look: pick(FLOAT_STYLES),
            fx: edge === 0 ? -80 : edge === 1 ? 80 : rand(-40, 40),
            fy: edge === 2 ? -80 : edge === 3 ? 80 : rand(-40, 40),
            k: spamScale(onScreen),
          },
        ];
        setTimeout(() => (this.floaters = this.floaters.filter((f) => f.key !== key)), 5000);
        break;
      }
      case 'correct': {
        const p = this.player(msg.id);
        const key = ++seq;
        const isMe = msg.id === this.you;
        sfx.play(isMe ? 'correct' : 'otherCorrect');
        this.banners = [
          ...this.banners,
          {
            key,
            text: isMe ? 'YOU GOT IT!' : `${p?.name ?? '???'} GOT IT!`,
            sub: `+${msg.points}${msg.order === 1 ? ' · FIRST!' : ''}`,
            color: p?.color ?? '#1fbf5f',
          },
        ];
        setTimeout(() => (this.banners = this.banners.filter((b) => b.key !== key)), 2200);
        this.confetti(p?.color ?? '#1fbf5f', isMe ? 70 : 36);
        this.shakeKey++;
        break;
      }
      case 'emoji':
        this.emojiBurst(msg.e, msg.x, msg.y, msg.id);
        break;
      case 'power': {
        const def = POWERS[msg.kind];
        const by = this.player(msg.by)?.name ?? '???';
        const mine = msg.by === this.you;
        const onMe = msg.target === this.you || (msg.target === null && !mine && def.scope === 'all');
        const victim =
          def.scope === 'self' ? 'themself' : msg.target === null ? 'EVERYONE' : (this.player(msg.target)?.name ?? '???');
        this.announce(msg.kind, `${def.name.toUpperCase()}!`, `${mine ? 'You' : by} → ${msg.target === this.you ? 'YOU' : victim}`, onMe || mine);
        sfx.play(onMe ? 'hit' : 'power');
        if (onMe) this.shakeKey++;
        break;
      }
      case 'gift': {
        const def = POWERS[msg.kind];
        const who = this.player(msg.to)?.name ?? '???';
        if (msg.to === this.you) {
          sfx.play('gift');
          this.announce(msg.kind, { pity: 'PITY CRATE!', buy: 'PURCHASED!', kid: 'KID BONUS!' }[msg.reason], `You got ${def.icon} ${def.name}`, true);
          if (msg.reason !== 'buy') this.confetti(def.color, 40);
        } else {
          const what = { pity: 'got a pity crate 🎁', buy: 'bought something 👀', kid: 'got a kid bonus 🧸' }[msg.reason];
          this.announce(msg.kind, `${who} ${what}`, '', false);
        }
        break;
      }
      case 'privhint': {
        this.privateHints = { ...this.privateHints, [msg.index]: msg.letter };
        this.freshHints = [msg.index];
        this.flashHint(msg.letter, true);
        setTimeout(() => (this.freshHints = []), 5000);
        break;
      }
      case 'close':
        sfx.play('close');
        this.toast = { key: ++seq, text: `"${msg.text}" is SO close!` };
        break;
      case 'booted':
        this.dead = true; // don't auto-reconnect
        this.booted = true;
        break;
      case 'error':
        this.showError(msg.message);
        break;
    }
  }

  showError(message: string) {
    this.error = message;
    setTimeout(() => (this.error = null), 3000);
  }

  // --- power-ups ---
  /** Power-ups currently hitting us. */
  activeEffects(now = this.serverNow()): Set<PowerKind> {
    const out = new Set<PowerKind>();
    for (const e of this.state?.effects ?? []) if (hits(e, this.you, now)) out.add(e.kind);
    return out;
  }

  /** Effect record (for variants like which way Mirror flips). */
  effectOn(kind: PowerKind, now = this.serverNow()) {
    return this.state?.effects.find((e) => e.kind === kind && hits(e, this.you, now)) ?? null;
  }

  buy(kind: PowerKind) {
    this.send({ t: 'buy', kind });
  }

  use(kind: PowerKind, target?: string) {
    this.send({ t: 'use', kind, target });
  }

  private announce(kind: PowerKind, title: string, line: string, big: boolean) {
    const key = ++seq;
    this.announcements = [...this.announcements.slice(-6), { key, kind, title, line, big }];
    setTimeout(() => (this.announcements = this.announcements.filter((a) => a.key !== key)), big ? 2600 : 3200);
  }

  // --- chaos effects ---
  private addBurst(b: Omit<Burst, 'key'>, ttl: number) {
    const key = ++seq;
    this.bursts = [...this.bursts.slice(-30), { ...b, key }];
    setTimeout(() => (this.bursts = this.bursts.filter((x) => x.key !== key)), ttl);
  }

  emojiBurst(e: string, x: number, y: number, by: string) {
    sfx.play('pop');
    const style = EMOJI_STYLES[(x * 7 + y * 13) % EMOJI_STYLES.length];
    const p = this.player(by);
    let parts: Burst['parts'];
    switch (style) {
      case 'rise': // one big reaction floating up the canvas, swaying like a Teams reaction
        parts = [{ dx: 0, dy: 0, r: rand(-10, 10), s: 2.4, d: 0, sw: rand(18, 34) * pick([1, -1]) }];
        break;
      case 'stream': // a wobbly column of reactions, like someone mashing the button
        parts = Array.from({ length: 7 }, (_, i) => ({
          dx: rand(-50, 50),
          dy: 0,
          r: rand(-15, 15),
          s: i === 0 ? 2 : rand(0.9, 1.6),
          d: i * rand(110, 180),
          sw: rand(12, 40) * pick([1, -1]),
        }));
        break;
      case 'bounce': // drops in from the top and bounces on the floor
        parts = [{ dx: rand(-140, 140), dy: 0, r: rand(-200, 200), s: 2.6, d: 0 }];
        break;
      case 'zoom': // rushes straight at your face
        parts = [{ dx: 0, dy: 0, r: rand(-30, 30), s: 2.4, d: 0 }];
        break;
      case 'rain': // a shower across the whole canvas
        parts = Array.from({ length: 14 }, () => ({
          dx: 0,
          dy: 0,
          r: rand(-360, 360),
          s: rand(0.7, 1.5),
          d: rand(0, 900),
          fx: rand(0.03, 0.97),
        }));
        break;
      default: // pop: a burst of copies flying out of one spot
        parts = Array.from({ length: 7 }, (_, i) => ({
          dx: i === 0 ? 0 : rand(-160, 160),
          dy: i === 0 ? -90 : rand(-260, -60),
          r: i === 0 ? rand(-20, 20) : rand(-120, 120),
          s: i === 0 ? 2.6 : rand(0.8, 1.8),
          d: i === 0 ? 0 : rand(0, 180),
        }));
    }
    this.addBurst({ e, x, y, style, parts, name: p?.name, color: p?.color }, EMOJI_TTL[style]);
  }

  /** Fling an emoji: it erupts from a random spot over the canvas on everyone's screen. */
  sendEmoji(e: string) {
    const x = Math.round(rand(60, 740));
    const y = Math.round(rand(80, 540));
    this.emojiBurst(e, x, y, this.you);
    this.send({ t: 'emoji', e, x, y });
  }

  confetti(color: string, n: number) {
    const palette = [color, '#ff4fa3', '#ffc21a', '#1fbf5f', '#2f5bff', '#ff6b1a', '#8a4dff'];
    const parts = Array.from({ length: n }, () => ({
      dx: rand(-55, 55), // vw
      dy: rand(-60, 10), // vh
      r: rand(-720, 720),
      s: rand(0.6, 1.6),
      d: rand(0, 150),
      c: pick(palette),
    }));
    this.addBurst({ e: null, x: 0.5, y: 0.42, parts }, 2200);
  }

  private onHint(indices: number[], mask: string) {
    if (this.isDrawer || this.me?.guessed) return;
    this.freshHints = indices;
    this.flashHint(mask[indices[0]], false);
    setTimeout(() => (this.freshHints = []), 5000);
    this.shakeKey++;
  }

  /** Big HINT! slam in the middle of the screen; removed once its animation is done. */
  private flashHint(letter: string, secret: boolean) {
    sfx.play('hint');
    const key = ++seq;
    this.hintFlash = { key, letter, secret };
    setTimeout(() => {
      if (this.hintFlash?.key === key) this.hintFlash = null;
    }, 3400);
  }

  // --- local drawing helpers: mirror into ops immediately, then send ---
  localStrokeBegin(c: string, s: number, e: boolean, x: number, y: number) {
    this.currentStroke = { k: 'stroke', c, s, e, p: [x, y] };
    this.ops.push(this.currentStroke);
    this.send({ t: 'sb', c, s, e, p: [x, y] });
  }
  localStrokePoints(p: number[]) {
    this.currentStroke?.p.push(...p);
    this.send({ t: 'sp', p });
  }
  localFill(c: string, x: number, y: number) {
    this.currentStroke = null;
    this.ops.push({ k: 'fill', c, x, y });
    this.send({ t: 'fill', c, x, y });
  }
  localClear() {
    this.currentStroke = null;
    this.ops.push({ k: 'clear' });
    this.send({ t: 'clear' });
  }
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
