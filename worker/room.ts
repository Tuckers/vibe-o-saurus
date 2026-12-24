import { DurableObject } from 'cloudflare:workers';
import { CHOOSE_MS, IDLE_MS, INTERLUDE_MS, MAX_PLAYERS, type ClientMsg, type DrawOp, type InterludeKind, type Phase, type PlayerInfo, type RoomState, type ServerMsg, type Settings, type RoundRecap, type Award } from '../shared/protocol';
import { judgeGuess } from '../shared/fuzzy';
import { KID_POOL, KNOWN_WORDS, pickWords, WORD_POOL } from './words';
import { EMOJIS } from '../shared/emoji';
import { MAX_INVENTORY, POWER_KINDS, POWERS, type Effect, type PowerKind } from '../shared/powerups';

const PLAYER_COLORS = [
  '#ff4fa3', '#1fbf5f', '#2f5bff', '#ffc21a', '#ff6b1a', '#8a4dff',
  '#00b8d9', '#e8253a', '#7ac70c', '#ff8fd1', '#111111', '#00a37a',
  '#8b5a2b', '#9aa0a6', '#c9b6ff', '#0b4f7a', '#ffe66b', '#b5179e', '#7fe3c4', '#a83c09',
  '#5f6b1e', '#9cc9ff', '#6b1230', '#ffb38a', '#4a3aa8', '#d4f25a', '#4d5a66', '#d98cf0',
  '#1b5e3a', '#d6a419', '#e07a7a', '#3f8f9e',
];
const REVEAL_MS = 5_000;
const IDLE_CHECK_MS = 2_000;

interface Player {
  id: string;
  name: string;
  color: string;
  score: number;
  ws: WebSocket | null;
  guessed: boolean;
  lastGuessAt: number;
  lastEmojiAt: number;
  lastActiveAt: number;
  idle: boolean;
  kid: boolean;
  inv: PowerKind[];
  stats: Stats;
}

interface Stats {
  correct: number;
  wrong: number;
  emojis: number;
  powers: number;
  hitBy: number;
  drawPts: number;
  fastestMs: number;
  firsts: number;
}
const freshStats = (): Stats => ({ correct: 0, wrong: 0, emojis: 0, powers: 0, hitBy: 0, drawPts: 0, fastestMs: Infinity, firsts: 0 });

export class Room extends DurableObject {
  code = '';
  players = new Map<string, Player>();
  order: string[] = []; // join order, drives drawer rotation
  hostId: string | null = null;
  sockets = new Map<WebSocket, string>();

  phase: Phase = 'lobby';
  settings: Settings = { rounds: 3, drawTime: 45 };
  round = 0;
  drawerId: string | null = null;
  drawnThisRound = new Set<string>();
  choices: string[] = [];
  word: string | null = null;
  lastWord: string | null = null;
  usedWords = new Set<string>();
  revealed = new Set<number>();
  ops: DrawOp[] = [];
  currentStroke: Extract<DrawOp, { k: 'stroke' }> | null = null;
  turnStart = 0;
  endsAt: number | null = null;
  turnPoints: Record<string, number> = {};
  correctCount = 0;
  interlude: InterludeKind | null = null;
  effects: Effect[] = [];
  effectSeq = 0;
  turnCount = 0;
  /** Letters revealed to one player by their Hint power-up, per turn. */
  privateRevealed = new Map<string, Set<number>>();
  timers: ReturnType<typeof setTimeout>[] = [];
  /** Runs only while someone is connected. */
  idleTimer: ReturnType<typeof setInterval> | null = null;
  /** Scores when the current round started, for the round recap. */
  roundStartScores = new Map<string, number>();
  recap: RoundRecap | null = null;
  awards: Award[] | null = null;

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected websocket', { status: 426 });
    }
    this.code ||= new URL(request.url).searchParams.get('code') ?? '';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    server.addEventListener('message', (ev) => {
      try {
        this.onMessage(server, JSON.parse(ev.data as string) as ClientMsg);
      } catch (err) {
        console.error('bad message', err);
      }
    });
    const onClose = () => this.onClose(server);
    server.addEventListener('close', onClose);
    server.addEventListener('error', onClose);
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------------------------------------------------------------- messaging

  send(ws: WebSocket | null, msg: ServerMsg) {
    if (!ws) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* socket already gone */
    }
  }

  broadcast(msg: ServerMsg, exceptId?: string) {
    const data = JSON.stringify(msg);
    for (const p of this.players.values()) {
      if (!p.ws || p.id === exceptId) continue;
      try {
        p.ws.send(data);
      } catch {
        /* ignore */
      }
    }
  }

  connected(): Player[] {
    return this.order.map((id) => this.players.get(id)!).filter((p) => p?.ws);
  }

  mask(): string | null {
    if (!this.word) return null;
    return [...this.word].map((ch, i) => (/[a-z0-9]/i.test(ch) && !this.revealed.has(i) ? '_' : ch)).join('');
  }

  snapshot(): RoomState {
    return {
      code: this.code,
      phase: this.phase,
      players: this.order.map((id): PlayerInfo => {
        const p = this.players.get(id)!;
        return {
          id: p.id,
          name: p.name,
          color: p.color,
          score: p.score,
          connected: !!p.ws,
          idle: !!p.ws && p.idle,
          guessed: p.guessed,
          isHost: p.id === this.hostId,
          kid: p.kid,
          inv: [...p.inv],
        };
      }),
      drawerId: this.drawerId,
      round: this.round,
      settings: this.settings,
      mask: this.phase === 'drawing' ? this.mask() : null,
      endsAt: this.endsAt,
      lastWord: this.phase === 'reveal' || this.phase === 'gameover' ? this.lastWord : null,
      interlude: this.phase === 'interlude' ? this.interlude : null,
      turnPoints: this.turnPoints,
      recap: this.phase === 'interlude' || this.phase === 'gameover' ? this.recap : null,
      awards: this.phase === 'gameover' ? this.awards : null,
      effects: this.effects.filter((e) => e.until > Date.now()),
      now: Date.now(),
    };
  }

  pushState() {
    this.broadcast({ t: 'state', state: this.snapshot() });
  }

  // ---------------------------------------------------------------- connection lifecycle

  onMessage(ws: WebSocket, msg: ClientMsg) {
    if (msg.t === 'join') return this.onJoin(ws, msg.id, msg.name, msg.kid === true);
    const id = this.sockets.get(ws);
    const p = id ? this.players.get(id) : undefined;
    if (!p) return;
    this.markActive(p);
    const isDrawer = p.id === this.drawerId && this.phase === 'drawing';

    switch (msg.t) {
      case 'cur':
        if (Number.isFinite(msg.x) && Number.isFinite(msg.y)) {
          this.broadcast({ t: 'cur', id: p.id, x: Math.round(msg.x), y: Math.round(msg.y) }, p.id);
        }
        return;
      case 'settings':
        if (p.id !== this.hostId || this.phase !== 'lobby') return;
        if (msg.settings.rounds) this.settings.rounds = clamp(Math.round(msg.settings.rounds), 1, 10);
        if (msg.settings.drawTime) this.settings.drawTime = clamp(Math.round(msg.settings.drawTime), 30, 180);
        return this.pushState();
      case 'start':
        if (p.id !== this.hostId || (this.phase !== 'lobby' && this.phase !== 'gameover')) return;
        if (this.connected().length < 2) return this.send(ws, { t: 'error', message: 'Need at least 2 players' });
        return this.startGame();
      case 'boot':
        return this.onBoot(p, String(msg.id));
      case 'pick':
        if (p.id !== this.drawerId || this.phase !== 'choosing') return;
        return this.startDrawing(this.choices[clamp(msg.index | 0, 0, this.choices.length - 1)]);
      case 'sb': {
        if (!isDrawer || !validColor(msg.c)) return;
        const stroke = { k: 'stroke' as const, c: msg.c, s: clamp(msg.s, 1, 80), e: !!msg.e, p: [...msg.p] };
        this.currentStroke = stroke;
        this.ops.push(stroke);
        return this.broadcast({ t: 'sb', c: stroke.c, s: stroke.s, e: stroke.e, p: msg.p }, p.id);
      }
      case 'sp':
        if (!isDrawer || !this.currentStroke || !Array.isArray(msg.p) || msg.p.length > 400) return;
        this.currentStroke.p.push(...msg.p);
        return this.broadcast({ t: 'sp', p: msg.p }, p.id);
      case 'fill':
        if (!isDrawer || !validColor(msg.c)) return;
        this.currentStroke = null;
        this.ops.push({ k: 'fill', c: msg.c, x: msg.x | 0, y: msg.y | 0 });
        return this.broadcast(msg, p.id);
      case 'clear':
        if (!isDrawer) return;
        this.currentStroke = null;
        this.ops.push({ k: 'clear' });
        return this.broadcast({ t: 'clear' }, p.id);
      case 'undo':
        if (!isDrawer || !this.ops.length) return;
        this.currentStroke = null;
        this.ops.pop();
        return this.broadcast({ t: 'ops', ops: this.ops });
      case 'guess':
        return this.onGuess(p, String(msg.text ?? '').slice(0, 40).trim());
      case 'buy':
        return this.onBuy(p, msg.kind);
      case 'use':
        return this.onUse(p, msg.kind, msg.target);
      case 'emoji': {
        const now = Date.now();
        if (!EMOJIS.includes(msg.e) || now - p.lastEmojiAt < 120) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        p.lastEmojiAt = now;
        p.stats.emojis++;
        return this.broadcast({ t: 'emoji', id: p.id, e: msg.e, x: Math.round(msg.x), y: Math.round(msg.y) }, p.id);
      }
    }
  }

  onJoin(ws: WebSocket, rawId: string, rawName: string, kid: boolean) {
    const id = String(rawId).slice(0, 64);
    const name = String(rawName).replace(/\s+/g, ' ').trim().slice(0, 16) || 'Anon';
    let p = this.players.get(id);
    if (!p) {
      if (this.players.size >= MAX_PLAYERS) {
        // Someone who already left shouldn't keep a newcomer out.
        const ghost = this.order.find((x) => !this.players.get(x)?.ws);
        if (ghost) this.removePlayer(ghost);
      }
      if (this.players.size >= MAX_PLAYERS) {
        this.send(ws, { t: 'error', message: 'Room is full' });
        return ws.close(1000, 'full');
      }
      const used = new Set([...this.players.values()].map((x) => x.color));
      const color = PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[this.players.size % PLAYER_COLORS.length];
      p = { id, name, color, score: 0, ws: null, guessed: false, lastGuessAt: 0, lastEmojiAt: 0, lastActiveAt: 0, idle: false, kid, inv: [], stats: freshStats() };
      this.players.set(id, p);
      this.order.push(id);
    }
    // Same player reconnecting (e.g. second tab): drop the old socket.
    if (p.ws && p.ws !== ws) {
      this.sockets.delete(p.ws);
      try {
        p.ws.close(1000, 'replaced');
      } catch {
        /* ignore */
      }
    }
    p.ws = ws;
    p.name = name;
    p.kid = kid;
    p.lastActiveAt = Date.now();
    p.idle = false;
    this.idleTimer ??= setInterval(() => this.checkIdle(), IDLE_CHECK_MS);
    this.sockets.set(ws, id);
    if (!this.hostId || !this.players.get(this.hostId)?.ws) this.hostId = id;

    this.send(ws, { t: 'welcome', you: id, state: this.snapshot(), ops: this.ops });
    if (this.phase === 'choosing' && id === this.drawerId) this.send(ws, { t: 'choices', words: this.choices });
    if (this.phase === 'drawing' && this.word && (id === this.drawerId || p.guessed)) {
      this.send(ws, { t: 'word', word: this.word });
    }
    if (this.phase === 'drawing' && this.word) {
      for (const i of this.privateRevealed.get(id) ?? []) {
        this.send(ws, { t: 'privhint', index: i, letter: this.word[i] });
      }
    }
    this.pushState();
  }

  onClose(ws: WebSocket) {
    const id = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (!id) return;
    const p = this.players.get(id);
    if (!p || p.ws !== ws) return;
    p.ws = null;
    this.broadcast({ t: 'gone', id });

    if (this.phase === 'lobby') this.removePlayer(id);
    this.afterLeave(id);
  }

  removePlayer(id: string) {
    this.players.delete(id);
    this.order = this.order.filter((x) => x !== id);
  }

  /** Someone disconnected or was booted: hand over the host role and keep the game moving. */
  afterLeave(id: string) {
    if (this.hostId === id) this.hostId = this.connected()[0]?.id ?? null;

    const live = this.connected();
    if (!live.length) {
      if (this.idleTimer) clearInterval(this.idleTimer);
      this.idleTimer = null;
      this.clearTimers();
      this.resetToLobby();
      return;
    }
    if (this.phase !== 'lobby' && this.phase !== 'gameover' && live.length < 2) {
      this.clearTimers();
      this.resetToLobby();
    } else if (id === this.drawerId && (this.phase === 'choosing' || this.phase === 'drawing')) {
      this.endTurn();
      return;
    } else if (this.phase === 'drawing') {
      this.maybeEndEarly();
    }
    this.pushState();
  }

  // ---------------------------------------------------------------- idle players

  markActive(p: Player) {
    p.lastActiveAt = Date.now();
    if (!p.idle) return;
    p.idle = false;
    this.pushState();
  }

  checkIdle() {
    const cutoff = Date.now() - IDLE_MS;
    const fresh = this.connected().filter((p) => !p.idle && p.lastActiveAt < cutoff);
    if (!fresh.length) return;
    for (const p of fresh) p.idle = true;
    this.pushState();
  }

  /** The host can boot idle or disconnected players. If the host is the idle one, anybody can boot them. */
  onBoot(by: Player, targetId: string) {
    const target = this.players.get(targetId);
    if (!target || target.id === by.id) return;
    if (by.id !== this.hostId && target.id !== this.hostId) return;
    if (target.ws && !target.idle) {
      return this.send(by.ws, { t: 'error', message: `${target.name} is back!` });
    }
    const ws = target.ws;
    target.ws = null;
    this.removePlayer(target.id);
    this.privateRevealed.delete(target.id);
    if (ws) {
      this.sockets.delete(ws);
      this.send(ws, { t: 'booted' });
      try {
        ws.close(1000, 'booted');
      } catch {
        /* ignore */
      }
      this.broadcast({ t: 'gone', id: target.id });
    }
    this.afterLeave(target.id);
  }

  // ---------------------------------------------------------------- game flow

  clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  later(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms));
  }

  resetToLobby() {
    this.phase = 'lobby';
    this.drawerId = null;
    this.word = null;
    this.endsAt = null;
    this.round = 0;
    this.effects = [];
    for (const p of this.players.values()) p.guessed = false;
    // Forget anyone who isn't here any more.
    for (const id of [...this.order]) {
      if (!this.players.get(id)?.ws) this.removePlayer(id);
    }
  }

  startGame() {
    this.clearTimers();
    for (const p of this.players.values()) {
      p.score = 0;
      p.inv = [];
      p.stats = freshStats();
    }
    this.recap = null;
    this.awards = null;
    this.snapshotRoundStart();
    this.effects = [];
    this.turnCount = 0;
    this.round = 1;
    this.drawnThisRound.clear();
    // usedWords deliberately survives between games in this room, so rematches don't replay words.
    this.showInterlude(this.settings.rounds === 1 ? 'final' : 'start', () => this.nextTurn());
  }

  /** Full-screen bumper between rounds; `then` runs when it finishes. */
  showInterlude(kind: InterludeKind, then: () => void) {
    this.clearTimers();
    this.phase = 'interlude';
    this.interlude = kind;
    this.drawerId = null;
    this.word = null;
    this.ops = [];
    this.currentStroke = null;
    for (const p of this.players.values()) p.guessed = false;
    this.endsAt = Date.now() + INTERLUDE_MS[kind];
    this.broadcast({ t: 'ops', ops: [] });
    this.later(INTERLUDE_MS[kind], then);
    this.pushState();
  }

  nextTurn() {
    this.clearTimers();
    if (this.connected().length < 2) {
      this.resetToLobby();
      return this.pushState();
    }
    const next = this.connected().find((p) => !this.drawnThisRound.has(p.id));
    if (!next) {
      this.recap = this.computeRecap(this.round);
      this.snapshotRoundStart();
      this.round++;
      if (this.round > this.settings.rounds) return this.showInterlude('end', () => this.gameOver());
      this.drawnThisRound.clear();
      return this.showInterlude(this.round === this.settings.rounds ? 'final' : 'round', () => this.nextTurn());
    }
    const roundStart = !this.drawnThisRound.size;
    this.drawnThisRound.add(next.id);
    this.drawerId = next.id;
    this.phase = 'choosing';
    this.word = null;
    this.ops = [];
    this.currentStroke = null;
    this.turnPoints = {};
    for (const p of this.players.values()) p.guessed = false;
    this.choices = pickWords(3, this.usedWords, next.kid ? KID_POOL : WORD_POOL);
    for (const w of this.choices) this.usedWords.add(w); // offered-but-skipped words count as seen too
    this.endsAt = Date.now() + CHOOSE_MS;
    this.broadcast({ t: 'ops', ops: [] });
    this.send(next.ws, { t: 'choices', words: this.choices });
    this.later(CHOOSE_MS, () => this.startDrawing(this.choices[Math.floor(Math.random() * 3)]));
    if (roundStart) for (const p of this.connected()) this.kidBonus(p);
    if (++this.turnCount > 1) this.pityCrate();
    this.pushState();
  }

  // ---------------------------------------------------------------- power-ups

  /** Whoever is in last place (and actually behind) gets a free random power-up. */
  pityCrate() {
    const live = this.connected();
    const top = Math.max(...live.map((p) => p.score));
    const behind = live.filter((p) => p.score < top);
    if (!behind.length) return;
    const low = Math.min(...behind.map((p) => p.score));
    const pool = behind.filter((p) => p.score === low && p.inv.length < MAX_INVENTORY);
    if (!pool.length) return;
    this.giveRandom(pool[Math.floor(Math.random() * pool.length)], 'pity');
  }

  /** Kid mode players get a free power-up when a round starts and after they finish drawing. */
  kidBonus(p: Player) {
    if (p.kid && p.ws && p.inv.length < MAX_INVENTORY) this.giveRandom(p, 'kid');
  }

  giveRandom(p: Player, reason: 'pity' | 'kid') {
    const kind = POWER_KINDS[Math.floor(Math.random() * POWER_KINDS.length)];
    p.inv.push(kind);
    this.broadcast({ t: 'gift', kind, to: p.id, reason });
  }

  onBuy(p: Player, kind: PowerKind) {
    const def = POWERS[kind];
    if (!def) return;
    if (this.phase === 'lobby' || this.phase === 'gameover') {
      return this.send(p.ws, { t: 'error', message: 'Power-ups unlock once the game starts' });
    }
    if (p.inv.length >= MAX_INVENTORY) return this.send(p.ws, { t: 'error', message: 'Your pockets are full (3 max)' });
    if (p.score < def.price) return this.send(p.ws, { t: 'error', message: `Need ${def.price} points for ${def.name}` });
    p.score -= def.price;
    p.inv.push(kind);
    this.broadcast({ t: 'gift', kind, to: p.id, reason: 'buy' });
    this.pushState();
  }

  onUse(p: Player, kind: PowerKind, targetId?: string) {
    const def = POWERS[kind];
    const slot = p.inv.indexOf(kind);
    if (!def || slot < 0) return;
    if (this.phase === 'lobby' || this.phase === 'gameover') return;
    const now = Date.now();

    let target: string | null = null;
    if (def.scope === 'target') {
      const victim = targetId ? this.players.get(targetId) : undefined;
      if (!victim?.ws || victim.id === p.id) return this.send(p.ws, { t: 'error', message: 'Pick someone else to hit' });
      target = victim.id;
    } else if (def.scope === 'self') {
      target = p.id;
    }

    if (kind === 'hint') {
      if (this.phase !== 'drawing' || !this.word || p.id === this.drawerId || p.guessed) {
        return this.send(p.ws, { t: 'error', message: 'Save Hint for when you are guessing' });
      }
      const mine = this.privateRevealed.get(p.id) ?? new Set<number>();
      const hidden = [...this.word]
        .map((c, i) => (/[a-z0-9]/i.test(c) && !this.revealed.has(i) && !mine.has(i) ? i : -1))
        .filter((i) => i >= 0);
      if (hidden.length <= 1) return this.send(p.ws, { t: 'error', message: 'Not enough letters left to hint' });
      const index = hidden[Math.floor(Math.random() * hidden.length)];
      mine.add(index);
      this.privateRevealed.set(p.id, mine);
      this.send(p.ws, { t: 'privhint', index, letter: this.word[index] });
    } else {
      // Double Down lasts until it's cashed in; everything else is timed.
      const until = kind === 'double' ? now + 60 * 60_000 : now + def.ms;
      this.effects = this.effects.filter((e) => e.until > now);
      const same = this.effects.find((e) => e.kind === kind && e.target === target && e.by === p.id);
      if (same) same.until = until;
      else this.effects.push({ id: ++this.effectSeq, kind, by: p.id, target, until });
      if (def.ms) setTimeout(() => this.pushState(), def.ms + 100); // drop expired icons from the leaderboard
    }

    p.inv.splice(slot, 1);
    p.stats.powers++;
    const victim = target && target !== p.id ? this.players.get(target) : undefined;
    if (victim) victim.stats.hitBy++;
    this.broadcast({ t: 'power', kind, by: p.id, target });
    this.pushState();
  }

  startDrawing(word: string) {
    if (this.phase !== 'choosing') return;
    this.clearTimers();
    this.word = word;
    this.usedWords.add(word);
    this.revealed.clear();
    this.privateRevealed.clear();
    this.correctCount = 0;
    this.phase = 'drawing';
    const total = this.settings.drawTime * 1000;
    this.turnStart = Date.now();
    this.endsAt = this.turnStart + total;
    this.send(this.players.get(this.drawerId!)?.ws ?? null, { t: 'word', word });

    // Hints: reveal a letter at 50% and 75% of the time (only for longer words).
    const letters = [...word].filter((c) => /[a-z0-9]/i.test(c)).length;
    const hints = letters >= 7 ? 2 : letters >= 4 ? 1 : 0;
    [0.5, 0.75].slice(0, hints).forEach((frac) => this.later(total * frac, () => this.revealLetter()));
    this.later(total, () => this.endTurn());
    this.pushState();
  }

  revealLetter() {
    if (!this.word) return;
    const hidden = [...this.word]
      .map((c, i) => (/[a-z0-9]/i.test(c) && !this.revealed.has(i) ? i : -1))
      .filter((i) => i >= 0);
    if (hidden.length <= 1) return;
    this.revealed.add(hidden[Math.floor(Math.random() * hidden.length)]);
    this.pushState();
  }

  onGuess(p: Player, text: string) {
    if (!text) return;
    const now = Date.now();
    if (now - p.lastGuessAt < 250) return; // light flood protection (spam also shrinks on screen)
    p.lastGuessAt = now;

    const canGuess = this.phase === 'drawing' && this.word && p.id !== this.drawerId && !p.guessed;
    const verdict = this.word ? judgeGuess(text, this.word, KNOWN_WORDS) : 'wrong';

    if (canGuess && verdict === 'correct') {
      const total = this.settings.drawTime * 1000;
      const remaining = Math.max(0, (this.endsAt ?? now) - now);
      const base = Math.round(100 + 400 * (remaining / total)) + Math.max(0, 50 - this.correctCount * 15);
      const dbl = this.effects.findIndex((e) => e.kind === 'double' && e.by === p.id && e.until > now);
      if (dbl >= 0) this.effects.splice(dbl, 1);
      const points = dbl >= 0 ? base * 2 : base;
      this.correctCount++;
      p.guessed = true;
      p.stats.correct++;
      p.stats.fastestMs = Math.min(p.stats.fastestMs, now - this.turnStart);
      if (this.correctCount === 1) p.stats.firsts++;
      p.score += points;
      this.turnPoints[p.id] = points;
      const drawer = this.players.get(this.drawerId!);
      if (drawer) {
        const bonus = Math.round(base * 0.3);
        drawer.score += bonus;
        drawer.stats.drawPts += bonus;
        this.turnPoints[drawer.id] = (this.turnPoints[drawer.id] ?? 0) + bonus;
      }
      this.send(p.ws, { t: 'word', word: this.word! });
      this.broadcast({ t: 'correct', id: p.id, points, order: this.correctCount });
      this.pushState();
      this.maybeEndEarly();
      return;
    }
    // Never leak the answer: drawer / solved players / near-misses stay private.
    if (verdict !== 'wrong' && this.phase === 'drawing') {
      if (canGuess && verdict === 'close') this.send(p.ws, { t: 'close', text });
      return;
    }
    p.stats.wrong++;
    this.broadcast({
      t: 'wrong',
      id: p.id,
      text,
      x: 0.06 + Math.random() * 0.88,
      y: 0.1 + Math.random() * 0.8,
      r: Math.round(Math.random() * 36 - 18),
    });
  }

  maybeEndEarly() {
    if (this.phase !== 'drawing') return;
    const guessers = this.connected().filter((p) => p.id !== this.drawerId);
    if (guessers.length && guessers.every((p) => p.guessed)) this.endTurn();
  }

  endTurn() {
    this.clearTimers();
    const drawer = this.players.get(this.drawerId ?? '');
    if (drawer && this.phase === 'drawing') this.kidBonus(drawer);
    this.lastWord = this.word ?? this.choices[0] ?? null;
    this.word = null;
    this.phase = 'reveal';
    this.endsAt = Date.now() + REVEAL_MS;
    this.later(REVEAL_MS, () => this.nextTurn());
    this.pushState();
  }

  snapshotRoundStart() {
    this.roundStartScores = new Map([...this.players.values()].map((p) => [p.id, p.score]));
  }

  computeRecap(round: number): RoundRecap {
    const ps = [...this.players.values()].filter((p) => p.ws || p.score);
    const before = (p: Player) => this.roundStartScores.get(p.id) ?? 0;
    // Rank = how many players are strictly ahead, so ties (like everyone on 0) share a rank.
    const rankBy = (f: (p: Player) => number) => new Map(ps.map((p) => [p.id, ps.filter((q) => f(q) > f(p)).length]));
    const r0 = rankBy(before);
    const r1 = rankBy((p) => p.score);
    const leader = [...ps].sort((a, b) => b.score - a.score)[0];
    let mvp: Player | null = null;
    let climber: Player | null = null;
    let climbBy = 0;
    for (const p of ps) {
      if (p.score - before(p) > (mvp ? mvp.score - before(mvp) : 0)) mvp = p;
      const up = (r0.get(p.id) ?? 0) - (r1.get(p.id) ?? 0);
      if (up > climbBy) {
        climber = p;
        climbBy = up;
      }
    }
    return {
      round,
      leaderId: leader?.score ? leader.id : null,
      mvpId: mvp?.id ?? null,
      mvpPts: mvp ? mvp.score - before(mvp) : 0,
      climberId: climber?.id ?? null,
      climbBy,
    };
  }

  computeAwards(): Award[] {
    const ps = [...this.players.values()].filter((p) => p.ws || p.score);
    const top = (f: (s: Stats) => number, low = false) => {
      let best: Player | null = null;
      for (const p of ps) {
        const v = f(p.stats);
        if (!Number.isFinite(v) || (!low && v <= 0)) continue;
        if (!best || (low ? v < f(best.stats) : v > f(best.stats))) best = p;
      }
      return best;
    };
    const out: Award[] = [];
    const add = (p: Player | null, icon: string, title: string, detail: (s: Stats) => string) => {
      if (p) out.push({ icon, title, playerId: p.id, detail: detail(p.stats) });
    };
    add(top((s) => s.drawPts), '🎨', 'Picasso Award', (s) => `+${s.drawPts} pts for their art`);
    add(top((s) => s.fastestMs, true), '⚡', 'Speed Demon', (s) => `guessed one in ${(s.fastestMs / 1000).toFixed(1)}s`);
    add(top((s) => s.firsts), '🎯', 'First on the Buzzer', (s) => `first to guess ${s.firsts}×`);
    add(top((s) => s.wrong), '🤡', 'Chaos Gremlin', (s) => `${s.wrong} wrong guesses`);
    add(top((s) => s.powers), '🧨', 'Certified Menace', (s) => `${s.powers} power-ups unleashed`);
    add(top((s) => s.hitBy), '🩹', 'Most Bullied', (s) => `hit by ${s.hitBy} power-ups`);
    add(top((s) => s.emojis), '😂', 'Emoji Goblin', (s) => `${s.emojis} emojis flung`);
    return out;
  }

  gameOver() {
    this.clearTimers();
    this.awards = this.computeAwards();
    this.phase = 'gameover';
    this.effects = [];
    this.drawerId = null;
    this.endsAt = null;
    this.pushState();
  }
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
}

function validColor(c: unknown): c is string {
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
}
