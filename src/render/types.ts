/**
 * Fowl Play — RENDER CONTRACT (design bible §3–§5, spec §8).
 * `src/render/index.ts` MUST export `createBoardView(): BoardView` and `createScene(): SceneView`.
 * `src/art/index.ts` MUST export the string builders listed at the bottom.
 * `src/audio/index.ts` MUST export `audio: AudioKit`.
 */
import type { BoardDef, Cell, ChickenId, EggKind, GameState, TurnEvent } from '../engine/types';

export type SkyId = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'golden' | 'sunset' | 'storm';
export type Mood = 'play' | 'cooped' | 'escaped';

/** Full-bleed animated farm backdrop (parallax, clouds, windmill, weather, night). */
export interface SceneView {
  mount(el: HTMLElement): void;
  set(opts: { sky: SkyId; night: boolean; mood: Mood; panic?: 0 | 1 | 2 }): void; // crossfades
  flash(): void;                         // lightning (storm)
  setReducedMotion(on: boolean): void;
  destroy(): void;
}

export interface BoardViewOptions {
  interactive: boolean;
  coords?: boolean;            // show A–K / 1–11 labels
  highContrast?: boolean;
  reducedMotion?: boolean;
  touch?: boolean;             // tap-to-preview, tap-again-to-confirm
  editMode?: boolean;          // trap builder: click cycles grass→bale→corn; no ghost fence
  compact?: boolean;           // preview thumbnails (no input, cheaper effects)
  /** ADDITIVE: BoardView plays its own board sfx through `audio` (default true). */
  sound?: boolean;
}

/** ADDITIVE: engine.replay signature, injected so render never imports engine runtime. */
export type ReplayFn = (board: BoardDef, fences: Cell[]) => { state: GameState; events: TurnEvent[] };

/** ADDITIVE: moments the board announces (sfx ids it played + choreography beats). */
export type BoardCue = SfxId | 'lightning' | 'jump' | 'egg' | 'cooped' | 'escaped' | 'bark';

export interface BoardView {
  mount(el: HTMLElement): void;
  setOptions(o: Partial<BoardViewOptions>): void;
  /** Instant (no animation) render of a state. */
  load(state: GameState): void;
  /** Animate a turn produced by engine.placeFence; resolves when the chicken has settled. */
  animateTurn(ev: TurnEvent, next: GameState): Promise<void>;
  /** Animate undo from `from` back to `to`. `lasso` when undoing an escape. */
  animateUndo(from: GameState, to: GameState, lasso: boolean): Promise<void>;
  /** End sequences (design §4). Click anywhere skips → resolves early. */
  playCooped(egg: EggKind, farmerRecord: boolean): Promise<void>;
  playEscape(): Promise<void>;
  /** Replay a whole fence list (watch the farmer / your replay). speed 1 = normal. Abortable. */
  playReplay(board: BoardDef, fences: Cell[], opts?: { speed?: number; numbered?: boolean; signal?: AbortSignal; replay?: ReplayFn; egg?: EggKind; endSequence?: boolean }): Promise<void>;
  /** Idle bark bubble above the chicken (design §2). */
  bark(text: string): void;
  /** Panic level from distance (design §1.4): call after each turn. */
  setTension(dist: number): void;
  setCursor(cell: Cell | null): void;        // keyboard cursor
  setQueued(cell: Cell | null): void;        // queued fence during animation
  onCellClick(cb: (cell: Cell) => void): void;
  onCellHover(cb: (cell: Cell | null) => void): void;
  /** Builder mode: re-render board def without a game (bales/corn/chicken). */
  loadBoardDef(board: BoardDef): void;
  readonly busy: boolean;                     // true while animating
  destroy(): void;

  /* ---- ADDITIVE (render agent) ---- */
  /** Cold open (design §8b.1): island rises, tiles pop in a spiral wave, bales thump down. hideChicken keeps her hidden for playEntrance(). */
  playIntro(opts?: { hideChicken?: boolean }): Promise<void>;
  /** Barn-door reveal (design §8b.2): she bursts in with a feather cloud and lands on her cell with a squash. */
  playEntrance(): Promise<void>;
  /** Skip the running skippable sequence (cooped / escape / intro / entrance). A click on the board does this too. */
  skip(): void;
  /** Provide engine.replay for playReplay. */
  setReplayEngine(fn: ReplayFn): void;
  /** Match the island's light to the scene: call alongside scene.set (night moonlight + fireflies, storm gloom, golden warmth). */
  setLighting(o: { sky: SkyId; night: boolean }): void;
  /** Choreography cues, e.g. 'lightning' → scene.flash(); sfx ids are already played by the board. */
  onCue(cb: (cue: BoardCue) => void): void;
}

export type SfxId =
  | 'thock' | 'cluck' | 'hesitate' | 'hop' | 'flutter' | 'eggPop' | 'win' | 'winGolden'
  | 'escape' | 'crow' | 'undo' | 'lasso' | 'munch' | 'click' | 'flip' | 'ribbon' | 'thunder';

export interface AudioKit {
  unlock(): void;                       // call on first user gesture
  setSfx(volume: number): void;         // 0..1, 0 = off
  setAmbience(volume: number): void;    // 0..1
  play(id: SfxId, opts?: { pitch?: number }): void;
  ambience(kind: 'meadow' | 'storm' | 'night' | 'off', panic?: 0 | 1 | 2): void;
}

/**
 * `src/art/index.ts` MUST export (all return SVG markup strings; outline #2E2418, design §3.7):
 *   chickenSVG(id: ChickenId, pose: 'idle'|'hop'|'nest'|'flap'|'eat'|'look', opts?: { flip?: boolean; eyesClosed?: boolean }): string   // <g>, local coords ~(-26..26)
 *   portraitSVG(id: ChickenId, opts?: { silhouette?: boolean; golden?: boolean }): string   // full <svg>, framed
 *   eggSVG(kind: EggKind, opts?: { sparkle?: boolean }): string                             // full <svg>
 *   rosetteSVG(color: string, label?: string): string                                       // ribbon / weekday chip
 *   posterSVG? — optional; UI may build the WANTED poster in HTML/CSS using portraitSVG
 *   logoSVG(): string
 *   fenceSVG(), baleSVG(), cornSVG(), nestSVG(): string                                     // <g> props
 *   SKIES: Record<SkyId, { top: string; bottom: string }>
 *   skyForChicken(id: ChickenId): SkyId
 *   CHICKEN_ACCENT: Record<ChickenId, string>   // a signature colour per runaway for UI accents
 *   ADDITIVE: MALLET_CURSOR (CSS cursor value), malletSVG(), CHICKEN_NAMES, NIGHT_SKY, COOPED_SKY, ESCAPED_SKY, PALETTE
 */
export type { BoardDef, Cell, ChickenId, EggKind, GameState, TurnEvent };
