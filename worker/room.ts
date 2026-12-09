import { DurableObject } from 'cloudflare:workers';
import { INTERLUDE_MS, type ClientMsg, type DrawOp, type InterludeKind, type Phase, type PlayerInfo, type RoomState, type ServerMsg, type Settings } from '../shared/protocol';
import { judgeGuess } from '../shared/fuzzy';
import { KNOWN_WORDS, pickWords } from './words';
import { EMOJIS } from '../shared/emoji';

const PLAYER_COLORS = [
  '#ff4fa3', '#1fbf5f', '#2f5bff', '#ffc21a', '#ff6b1a', '#8a4dff',
  '#00b8d9', '#e8253a', '#7ac70c', '#ff8fd1', '#111111', '#00a37a',
];
const CHOOSE_MS = 15_000;
const REVEAL_MS = 5_000;
const MAX_PLAYERS = 16;

interface Player {
  id: string;
  name: string;
  color: string;
  score: number;
  ws: WebSocket | null;
  guessed: boolean;
  lastGuessAt: number;
  lastEmojiAt: number;
}

export class Room extends DurableObject {
  code = '';
  players = new Map<string, Player>();
  order: string[] = []; // join order, drives drawer rotation
  hostId: string | null = null;
  sockets = new Map<WebSocket, string>();

  phase: Phase = 'lobby';
  settings: Settings = { rounds: 3, drawTime: 80 };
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
  timers: ReturnType<typeof setTimeout>[] = [];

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
          guessed: p.guessed,
          isHost: p.id === this.hostId,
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
      now: Date.now(),
    };
  }

  pushState() {
    this.broadcast({ t: 'state', state: this.snapshot() });
  }

  // ---------------------------------------------------------------- connection lifecycle

  onMessage(ws: WebSocket, msg: ClientMsg) {
    if (msg.t === 'join') return this.onJoin(ws, msg.id, msg.name);
    const id = this.sockets.get(ws);
    const p = id ? this.players.get(id) : undefined;
    if (!p) return;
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
      case 'emoji': {
        const now = Date.now();
        if (!EMOJIS.includes(msg.e) || now - p.lastEmojiAt < 120) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        p.lastEmojiAt = now;
        return this.broadcast({ t: 'emoji', id: p.id, e: msg.e, x: Math.round(msg.x), y: Math.round(msg.y) }, p.id);
      }
    }
  }

  onJoin(ws: WebSocket, rawId: string, rawName: string) {
    const id = String(rawId).slice(0, 64);
    const name = String(rawName).replace(/\s+/g, ' ').trim().slice(0, 16) || 'Anon';
    let p = this.players.get(id);
    if (!p) {
      if (this.players.size >= MAX_PLAYERS) {
        this.send(ws, { t: 'error', message: 'Room is full' });
        return ws.close(1000, 'full');
      }
      const used = new Set([...this.players.values()].map((x) => x.color));
      const color = PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[this.players.size % PLAYER_COLORS.length];
      p = { id, name, color, score: 0, ws: null, guessed: false, lastGuessAt: 0, lastEmojiAt: 0 };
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
    this.sockets.set(ws, id);
    if (!this.hostId || !this.players.get(this.hostId)?.ws) this.hostId = id;

    this.send(ws, { t: 'welcome', you: id, state: this.snapshot(), ops: this.ops });
    if (this.phase === 'choosing' && id === this.drawerId) this.send(ws, { t: 'choices', words: this.choices });
    if (this.phase === 'drawing' && this.word && (id === this.drawerId || p.guessed)) {
      this.send(ws, { t: 'word', word: this.word });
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

    if (this.phase === 'lobby') {
      this.players.delete(id);
      this.order = this.order.filter((x) => x !== id);
    }
    if (this.hostId === id) this.hostId = this.connected()[0]?.id ?? null;

    const live = this.connected();
    if (!live.length) {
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
    for (const p of this.players.values()) p.guessed = false;
    // Forget anyone who isn't here any more.
    for (const id of [...this.order]) {
      if (!this.players.get(id)?.ws) {
        this.players.delete(id);
        this.order = this.order.filter((x) => x !== id);
      }
    }
  }

  startGame() {
    this.clearTimers();
    for (const p of this.players.values()) p.score = 0;
    this.round = 1;
    this.drawnThisRound.clear();
    this.usedWords.clear();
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
      this.round++;
      if (this.round > this.settings.rounds) return this.showInterlude('end', () => this.gameOver());
      this.drawnThisRound.clear();
      return this.showInterlude(this.round === this.settings.rounds ? 'final' : 'round', () => this.nextTurn());
    }
    this.drawnThisRound.add(next.id);
    this.drawerId = next.id;
    this.phase = 'choosing';
    this.word = null;
    this.ops = [];
    this.currentStroke = null;
    this.turnPoints = {};
    for (const p of this.players.values()) p.guessed = false;
    this.choices = pickWords(3, this.usedWords);
    this.endsAt = Date.now() + CHOOSE_MS;
    this.broadcast({ t: 'ops', ops: [] });
    this.send(next.ws, { t: 'choices', words: this.choices });
    this.later(CHOOSE_MS, () => this.startDrawing(this.choices[Math.floor(Math.random() * 3)]));
    this.pushState();
  }

  startDrawing(word: string) {
    if (this.phase !== 'choosing') return;
    this.clearTimers();
    this.word = word;
    this.usedWords.add(word);
    this.revealed.clear();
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
    if (now - p.lastGuessAt < 250) return; // light flood protection
    p.lastGuessAt = now;

    const canGuess = this.phase === 'drawing' && this.word && p.id !== this.drawerId && !p.guessed;
    const verdict = this.word ? judgeGuess(text, this.word, KNOWN_WORDS) : 'wrong';

    if (canGuess && verdict === 'correct') {
      const total = this.settings.drawTime * 1000;
      const remaining = Math.max(0, (this.endsAt ?? now) - now);
      const points = Math.round(100 + 400 * (remaining / total)) + Math.max(0, 50 - this.correctCount * 15);
      this.correctCount++;
      p.guessed = true;
      p.score += points;
      this.turnPoints[p.id] = points;
      const drawer = this.players.get(this.drawerId!);
      if (drawer) {
        const bonus = Math.round(points * 0.3);
        drawer.score += bonus;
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
    this.lastWord = this.word ?? this.choices[0] ?? null;
    this.word = null;
    this.phase = 'reveal';
    this.endsAt = Date.now() + REVEAL_MS;
    this.later(REVEAL_MS, () => this.nextTurn());
    this.pushState();
  }

  gameOver() {
    this.clearTimers();
    this.phase = 'gameover';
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
