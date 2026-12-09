// Messages exchanged between the browser and the Room Durable Object.

export const CANVAS_W = 800;
export const CANVAS_H = 600;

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
  guessed: boolean; // guessed correctly this turn
  isHost: boolean;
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
  now: number; // server clock, for client timer skew correction
}

/** Drawing ops. Coordinates are in CANVAS_W x CANVAS_H logical space. */
export type DrawOp =
  | { k: 'stroke'; c: string; s: number; e: boolean; p: number[] } // flat [x,y,x,y...]
  | { k: 'fill'; c: string; x: number; y: number }
  | { k: 'clear' };

// ---------- client -> server ----------
export type ClientMsg =
  | { t: 'join'; id: string; name: string }
  | { t: 'settings'; settings: Partial<Settings> }
  | { t: 'start' }
  | { t: 'pick'; index: number }
  | { t: 'sb'; c: string; s: number; e: boolean; p: [number, number] } // stroke begin
  | { t: 'sp'; p: number[] } // stroke points append
  | { t: 'fill'; c: string; x: number; y: number }
  | { t: 'clear' }
  | { t: 'undo' }
  | { t: 'cur'; x: number; y: number } // cursor in canvas-logical coords (may be outside canvas)
  | { t: 'guess'; text: string }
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
  | { t: 'error'; message: string };
