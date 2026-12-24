// Messages exchanged between the browser and the Room Durable Object.
import type { Effect, PowerKind } from './powerups';

export const CANVAS_W = 800;
export const CANVAS_H = 600;

export const MAX_PLAYERS = 32;
/** No input for this long marks a player idle, which means they can be booted. */
export const IDLE_MS = 60_000;
/** How long the drawer has to pick a word before one is picked for them. */
export const CHOOSE_MS = 30_000;

export type Phase = 'lobby' | 'interlude' | 'choosing' | 'drawing' | 'reveal' | 'gameover';

/** Full-screen TV-style bumpers shown between rounds. */
export type InterludeKind = 'start' | 'round' | 'final' | 'end';
export const INTERLUDE_MS: Record<InterludeKind, number> = { start: 5200, round: 4600, final: 5200, end: 4200 };

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  score: number;
  connected: boolean;
  idle: boolean; // connected, but no input for IDLE_MS
  guessed: boolean; // guessed correctly this turn
  isHost: boolean;
  kid: boolean; // kid mode: short, easy words and bonus power-ups
  inv: PowerKind[]; // power-up inventory
}

/** Who stood out in the round that just ended (shown on the between-round bumpers). */
export interface RoundRecap {
  round: number;
  leaderId: string | null;
  /** Most points earned during the round */
  mvpId: string | null;
  mvpPts: number;
  /** Biggest jump up the leaderboard during the round */
  climberId: string | null;
  climbBy: number;
}

/** End-of-game superlatives. */
export interface Award {
  icon: string;
  title: string;
  playerId: string;
  detail: string;
}

export interface Settings {
  rounds: number;
  drawTime: number; // seconds
}

export interface RoomState {
  code: string;
  phase: Phase;
  players: PlayerInfo[];
  drawerId: string | null;
  round: number;
  settings: Settings;
  /** Word shape for guessers: '_' per hidden letter, other chars (space, hyphen) shown, revealed hint letters shown. */
  mask: string | null;
  endsAt: number | null; // epoch ms of phase deadline
  lastWord: string | null; // shown during reveal
  interlude: InterludeKind | null;
  turnPoints: Record<string, number>; // points earned this turn (reveal screen)
  effects: Effect[]; // active power-up effects
  recap: RoundRecap | null; // during interludes after a round, and at game over
  awards: Award[] | null; // at game over
  now: number; // server clock, for client timer skew correction
}

/** Drawing ops. Coordinates are in CANVAS_W x CANVAS_H logical space. */
export type DrawOp =
  | { k: 'stroke'; c: string; s: number; e: boolean; p: number[] } // flat [x,y,x,y...]
  | { k: 'fill'; c: string; x: number; y: number }
  | { k: 'clear' };

// ---------- client -> server ----------
export type ClientMsg =
  | { t: 'join'; id: string; name: string; kid: boolean }
  | { t: 'settings'; settings: Partial<Settings> }
  | { t: 'start' }
  | { t: 'here' } // "still at the keyboard" ping (any other message counts too)
  | { t: 'boot'; id: string } // remove an idle or disconnected player
  | { t: 'pick'; index: number }
  | { t: 'sb'; c: string; s: number; e: boolean; p: [number, number] } // stroke begin
  | { t: 'sp'; p: number[] } // stroke points append
  | { t: 'fill'; c: string; x: number; y: number }
  | { t: 'clear' }
  | { t: 'undo' }
  | { t: 'cur'; x: number; y: number } // cursor in canvas-logical coords (may be outside canvas)
  | { t: 'guess'; text: string }
  | { t: 'buy'; kind: PowerKind }
  | { t: 'use'; kind: PowerKind; target?: string }
  | { t: 'emoji'; e: string; x: number; y: number }; // x,y = sender's cursor in canvas-logical coords

// ---------- server -> client ----------
export type ServerMsg =
  | { t: 'welcome'; you: string; state: RoomState; ops: DrawOp[] }
  | { t: 'state'; state: RoomState }
  | { t: 'choices'; words: string[] }
  | { t: 'word'; word: string } // drawer's secret word
  | { t: 'sb'; c: string; s: number; e: boolean; p: [number, number] }
  | { t: 'sp'; p: number[] }
  | { t: 'fill'; c: string; x: number; y: number }
  | { t: 'clear' }
  | { t: 'ops'; ops: DrawOp[] } // full replace (after undo / new turn)
  | { t: 'cur'; id: string; x: number; y: number }
  | { t: 'gone'; id: string } // cursor owner left
  | { t: 'wrong'; id: string; text: string; x: number; y: number; r: number }
  | { t: 'correct'; id: string; points: number; order: number }
  | { t: 'close'; text: string } // private "so close!" nudge
  | { t: 'emoji'; id: string; e: string; x: number; y: number }
  | { t: 'power'; kind: PowerKind; by: string; target: string | null } // someone used a power-up
  | { t: 'gift'; kind: PowerKind; to: string; reason: 'pity' | 'buy' | 'kid' }
  | { t: 'privhint'; index: number; letter: string } // Hint power-up: only for you
  | { t: 'booted' } // you were removed for being idle
  | { t: 'error'; message: string };
