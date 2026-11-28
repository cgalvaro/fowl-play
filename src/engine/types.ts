/**
 * Fowl Play — ENGINE CONTRACT (spec v0.2 §2–§8).
 * Shared by engine, render, app and ui. Pure types + the function signatures
 * that `src/engine/index.ts` MUST export. Change only by agreement.
 */

export const SIZE = 11;
export const CELLS = SIZE * SIZE;
export const CENTER: Cell = 5 * SIZE + 5; // F6
export const EPOCH = '2026-11-01'; // Coop No. 1

/** Cell index = r * 11 + c. */
export type Cell = number;
/** 0=E 1=NE 2=NW 3=W 4=SW 5=SE (counter-clockwise). */
export type Dir = 0 | 1 | 2 | 3 | 4 | 5;

export type ChickenId = 'clucky' | 'dottie' | 'pip' | 'henrietta' | 'gerty' | 'nugget' | 'earl';
/** Index 0 = Monday … 6 = Sunday. */
export const WEEK: readonly ChickenId[] = ['clucky', 'dottie', 'pip', 'henrietta', 'gerty', 'nugget', 'earl'];

export type Difficulty = 'easy' | 'normal' | 'hard';
export type PuzzleKind = 'daily' | 'archive' | 'practice' | 'duel' | 'school';
export type Status = 'playing' | 'cooped' | 'escaped';
export type EggKind = 'golden' | 'brown' | 'white' | 'cracked';

export interface BoardDef {
  bales: Cell[];
  corn: Cell[];       // only non-empty for gerty (and custom boards)
  start: Cell;        // CENTER for generated boards; school boards may differ
  chicken: ChickenId;
  size?: number;      // default 11. School lessons may use 7 (cells still indexed r*size+c)
}

export interface Puzzle {
  key: string;        // 'daily:2026-11-28' | 'practice:normal:12' | 'duel:<payload>' | 'school:1'
  kind: PuzzleKind;
  no?: number;        // coop number for daily/archive
  date?: string;      // YYYY-MM-DD
  difficulty: Difficulty;
  board: BoardDef;
  best: number;       // farmer's best (solver)
  par: number;        // best + 2
  solution: Cell[];   // farmer's fences, replayable
  engineVersion: string;
}

/** Immutable game state. Every action returns a new state. */
export interface GameState {
  readonly board: BoardDef;
  readonly fences: readonly Cell[];   // in placement order
  readonly corn: readonly Cell[];     // remaining corn
  readonly pos: Cell;
  readonly prevDir: Dir | null;
  readonly chickenTurns: number;
  readonly jumpUsed: boolean;
  readonly skipNext: boolean;         // gerty is munching next turn
  readonly lastFence: Cell | null;
  readonly undosUsed: number;
  readonly status: Status;
  readonly trail: readonly Cell[];    // previous positions, oldest first
}

export interface Hop {
  from: Cell;
  to: Cell;
  dir: Dir;
  kind: 'walk' | 'jump';
  /** All tied candidate destinations incl. the chosen one; [] when no tie (spec §2.4). */
  tied: Cell[];
  /** True if this hop was a corn-lure move (gerty). */
  lured?: boolean;
  /** Fence cell jumped over (nugget). */
  over?: Cell;
  escaped: boolean;
}

export interface TurnEvent {
  fence: Cell;
  destroyedCorn: Cell | null;   // fence placed on corn
  hops: Hop[];                  // 0 (cooped or skipped), 1, or 2 (pip double)
  double: boolean;              // pip's double turn
  skipped: boolean;             // gerty munching
  ateCorn: Cell | null;         // gerty landed on corn this turn
  status: Status;               // status after the turn
  distAfter: number;            // chicken's dist to field after the turn (Infinity when cooped)
}

export interface SolveResult {
  best: number;        // Infinity if none found
  solution: Cell[];
  nodes: number;
  exhausted: boolean;  // budget ran out
}

export interface RuleInfo {
  id: ChickenId;
  name: string;        // 'Clucky'
  title: string;       // 'the coward'
  weekday: string;     // 'Mon'
  rule: string;        // revealed rule text (spec §3 table)
  decoys: string[];    // >= 5 plausible wrong rules
  barks: string[];     // 6–8 one-liners (design §2)
  tell: string;        // short description of the visible tell
}

/**
 * `src/engine/index.ts` MUST export (all pure, deterministic, no DOM):
 *
 *  ENGINE_VERSION: string
 *  // geometry
 *  neighbor(cell: Cell, dir: Dir, size?: number): Cell | -1
 *  neighbors(cell: Cell, size?: number): (Cell | -1)[]       // indexed by Dir
 *  hexDistance(a: Cell, b: Cell, size?: number): number
 *  isEdge(cell: Cell, size?: number): boolean
 *  cellName(cell: Cell, size?: number): string               // 'F6'
 *  dirName(dir: Dir): string                                 // 'north-west'
 *  dirArrow(dir: Dir): string                                // '↖'
 *  // game
 *  newGame(board: BoardDef): GameState
 *  canPlace(s: GameState, cell: Cell): boolean
 *  placeFence(s: GameState, cell: Cell): { state: GameState; event: TurnEvent }
 *  undo(history: GameState[]): GameState[]                   // pops last turn, increments undosUsed on the new top
 *  distToField(s: GameState): number                         // chicken's own-rule distance (nugget two-layer)
 *  distMap(s: GameState): Int16Array                         // walking dist per cell, -1 = ∞ (debug/tutorial)
 *  nextTurnIsDouble(s: GameState): boolean                   // pip tell
 *  replay(board: BoardDef, fences: Cell[]): { state: GameState; events: TurnEvent[] }  // stops at game end
 *  // scoring
 *  fenceCount(s: GameState): number                          // fences.length + undosUsed
 *  eggFor(status: Status, fences: number, par: number): EggKind
 *  shareText(o: { puzzle: Puzzle; state: GameState; calledRight: boolean; duelName?: string }): string
 *  // content
 *  RULES: Record<ChickenId, RuleInfo>
 *  callOptions(puzzleKey: string, chicken: ChickenId): string[]   // 4 options, deterministic order, includes true rule
 *  // dates & puzzles
 *  todayLocal(): string                                      // YYYY-MM-DD local
 *  coopNumber(date: string): number
 *  chickenForDate(date: string): ChickenId
 *  generateDaily(date: string): Puzzle                       // heavy: call via worker
 *  generatePractice(n: number, difficulty: Difficulty, chicken: ChickenId): Puzzle
 *  solve(board: BoardDef, budget?: number): SolveResult
 *  schoolPuzzles(): Puzzle[]                                 // 3 tiny scripted lessons (size 7)
 *  encodeDuel(board: BoardDef, best: number, name: string): string
 *  decodeDuel(payload: string): { board: BoardDef; best: number; name: string } | null
 *  // ribbons
 *  RIBBONS: { id: string; name: string; desc: string; test(save: SaveLike): boolean }[]
 *
 * `src/engine/worker.ts` handles messages { id, op: 'daily'|'practice'|'solve'|'duelSolve', args } and
 * replies { id, ok, result | error }. A client wrapper lives in src/app/workerClient.ts.
 */

/** Minimal save shape the ribbon predicates read (owned by app; engine only reads). */
export interface RunRecordLike {
  key: string;
  kind: PuzzleKind;
  date?: string;
  chicken: ChickenId;
  status: Status;
  fences: number;
  par: number;
  best: number;
  undos: number;
  egg: EggKind | null;
  called: boolean;
  calledRight: boolean;
  jumpUsed?: boolean;
  coopedWhileMunching?: boolean;
  practice: boolean;
}
export interface SaveLike {
  runs: Record<string, RunRecordLike>;
  sharedTrap?: boolean;
  streak: number;
  longestStreak: number;
}
