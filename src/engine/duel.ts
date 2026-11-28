/** Duel links (spec §7.4): `#/duel/<payload>`, payload = base64url(bytes). */
import { CELLS, CENTER, WEEK, type BoardDef, type Puzzle } from './types';
import { solve } from './solver';
import { ENGINE_VERSION } from './version';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (b !== undefined) out += B64[(n >> 6) & 63];
    if (c !== undefined) out += B64[n & 63];
  }
  return out;
}

export function fromBase64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
  const out: number[] = [];
  let buf = 0, bits = 0;
  for (const ch of s) {
    buf = (buf << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

/** Truncates to at most `max` UTF-8 bytes without splitting a character. */
function utf8Name(name: string, max = 16): Uint8Array {
  const enc = new TextEncoder();
  let out = new Uint8Array(0);
  let acc = '';
  for (const ch of name.trim()) {
    const next = enc.encode(acc + ch);
    if (next.length > max) break;
    acc += ch;
    out = next;
  }
  return out;
}

export function encodeDuel(board: BoardDef, best: number, name: string): string {
  if ((board.size ?? 11) !== 11) throw new Error('duels use the 11×11 board');
  const bales = [...new Set(board.bales)].filter((c) => c >= 0 && c < CELLS && c !== CENTER);
  const baleSet = new Set(bales);
  const corn = [...new Set(board.corn)].filter((c) => c >= 0 && c < CELLS && c !== CENTER && !baleSet.has(c));
  const nameBytes = utf8Name(name);
  const bytes: number[] = [1, WEEK.indexOf(board.chicken), bales.length, ...bales, corn.length, ...corn];
  bytes.push(Number.isFinite(best) && best >= 0 && best < 255 ? best : 255);
  bytes.push(nameBytes.length, ...nameBytes);
  return toBase64Url(Uint8Array.from(bytes));
}

export function decodeDuel(payload: string): { board: BoardDef; best: number; name: string } | null {
  try {
    const b = fromBase64Url(payload);
    if (!b || b.length < 6 || b[0] !== 1) return null;
    let i = 1;
    const chicken = WEEK[b[i++]];
    if (!chicken) return null;
    const nb = b[i++];
    if (i + nb > b.length) return null;
    const bales = Array.from(b.subarray(i, i + nb));
    i += nb;
    const nc = b[i++];
    if (nc === undefined || i + nc > b.length) return null;
    const corn = Array.from(b.subarray(i, i + nc));
    i += nc;
    if (i + 2 > b.length) return null;
    const bestByte = b[i++];
    const nl = b[i++];
    if (nl > 16 || i + nl !== b.length) return null;
    const name = new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(i, i + nl));
    const cells = [...bales, ...corn];
    if (cells.some((c) => c >= CELLS || c === CENTER)) return null;
    if (new Set(cells).size !== cells.length) return null;
    return { board: { bales, corn, start: CENTER, chicken }, best: bestByte === 255 ? Infinity : bestByte, name };
  } catch {
    return null;
  }
}

/**
 * Builds a playable duel puzzle. The farmer re-solves the board; the transmitted `best` is
 * ignored when it doesn't match (no cheating the par). Returns null for bad or unsolvable links.
 */
export function duelPuzzle(payload: string): { puzzle: Puzzle; name: string; claimedBest: number; bestMatches: boolean } | null {
  const d = decodeDuel(payload);
  if (!d) return null;
  const res = solve(d.board);
  if (!Number.isFinite(res.best)) return null;
  return {
    puzzle: {
      key: `duel:${payload}`,
      kind: 'duel',
      difficulty: 'normal',
      board: d.board,
      best: res.best,
      par: res.best + 2,
      solution: res.solution,
      engineVersion: ENGINE_VERSION,
    },
    name: d.name,
    claimedBest: d.best,
    bestMatches: d.best === res.best,
  };
}
