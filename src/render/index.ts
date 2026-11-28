/** Fowl Play renderer entry (render contract). */
import type { BoardView, SceneView } from './types';
import { Board, initialState } from './board';
import { Scene } from './scene';

export function createBoardView(): BoardView { return new Board(); }
export function createScene(): SceneView { return new Scene(); }

/** ADDITIVE helpers. */
export { initialState };
export { ChickenRig } from './rig';
export { ease, Animator, ticker } from './tween';
export type * from './types';
