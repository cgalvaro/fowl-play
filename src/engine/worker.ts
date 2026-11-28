/// <reference lib="webworker" />
/** Web Worker entry: generation and solving off the main thread (spec §8.1). */
import { handleRequest, type EngineRequest } from './rpc';

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<EngineRequest>) => void) | null;
  postMessage(msg: unknown): void;
};

ctx.onmessage = (e) => {
  ctx.postMessage(handleRequest(e.data));
};
