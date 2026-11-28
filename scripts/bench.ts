/**
 * Generation benchmark (spec §7.3, §11): generates 28 consecutive dailies from 2026-11-01 and
 * prints per-date details plus p50/p95 per weekday. Usage: npm run bench [-- <days> <start>]
 */
import { generateDaily, replay, chickenForDate, ENGINE_VERSION } from '../src/engine/index';
import { DAILY_BANDS, type GenStats } from '../src/engine/generate';
import { addDays } from '../src/engine/seed';
import { WEEK } from '../src/engine/types';

declare const process: { argv: string[] };

const days = Number(process.argv[2] ?? 28);
const start = process.argv[3] ?? '2026-11-01';

function pct(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
}

const byDay = new Map<string, number[]>();
const all: number[] = [];
let inBand = 0;
console.log(`Fowl Play engine ${ENGINE_VERSION} — ${days} dailies from ${start}`);
console.log('date        chicken    best band  in  bales cands   nodes      ms  replay');
for (let i = 0; i < days; i++) {
  const date = addDays(start, i);
  const chicken = chickenForDate(date);
  const stats: GenStats = { candidates: 0, baleCount: 0, nodes: 0, inBand: false };
  const t0 = performance.now();
  const p = generateDaily(date, stats);
  const ms = performance.now() - t0;
  const r = replay(p.board, p.solution);
  const ok = r.state.status === 'cooped' && r.state.fences.length === p.best;
  const band = DAILY_BANDS[chicken];
  if (stats.inBand) inBand++;
  const list = byDay.get(chicken) ?? [];
  list.push(ms);
  byDay.set(chicken, list);
  all.push(ms);
  console.log(
    `${date}  ${chicken.padEnd(9)}  ${String(p.best).padStart(4)} ${band[0]}-${band[1]}  ${stats.inBand ? 'Y' : 'n'}  ${String(stats.baleCount).padStart(5)} ${String(stats.candidates).padStart(5)} ${String(stats.nodes).padStart(7)} ${ms.toFixed(0).padStart(7)}  ${ok ? 'ok' : 'FAIL'}`,
  );
}
console.log('\nweekday    n    p50 ms   p95 ms   max ms');
for (const c of WEEK) {
  const xs = byDay.get(c) ?? [];
  if (!xs.length) continue;
  console.log(`${c.padEnd(9)} ${String(xs.length).padStart(2)} ${pct(xs, 50).toFixed(0).padStart(9)} ${pct(xs, 95).toFixed(0).padStart(8)} ${Math.max(...xs).toFixed(0).padStart(8)}`);
}
console.log(`${'all'.padEnd(9)} ${String(all.length).padStart(2)} ${pct(all, 50).toFixed(0).padStart(9)} ${pct(all, 95).toFixed(0).padStart(8)} ${Math.max(...all).toFixed(0).padStart(8)}`);
console.log(`in band: ${inBand}/${days}`);
