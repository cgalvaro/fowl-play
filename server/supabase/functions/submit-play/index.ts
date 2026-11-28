// Supabase Edge Function (Deno): submit-play (spec §10). Not deployed in v0.2.
// Takes { date, fences, undos, call, time_ms }, regenerates the daily from the date seed,
// REPLAYS the fences with the shared engine and stores the verified result.
// A score is never trusted from the client.
//
// Deploy note: the engine is imported from the app sources (extensionless TS imports), so deno.json
// next to this file enables "sloppy-imports"; `supabase functions deploy` bundles local imports.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import {
  ENGINE_VERSION, RULES, addDays, coopNumber, dailySeed, eggFor, generateDaily, isValidDate, replay,
} from '../../../../src/engine/index.ts';

interface Body {
  date: string;
  fences: number[];
  undos: number;
  call: string | null;
  time_ms: number;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function validBody(b: unknown): b is Body {
  const o = b as Body;
  return (
    !!o && typeof o.date === 'string' && isValidDate(o.date) &&
    Array.isArray(o.fences) && o.fences.length <= 40 && o.fences.every((f) => Number.isInteger(f) && f >= 0 && f < 121) &&
    Number.isInteger(o.undos) && o.undos >= 0 && o.undos <= 3 &&
    (o.call === null || (typeof o.call === 'string' && o.call.length <= 200)) &&
    Number.isInteger(o.time_ms) && o.time_ms >= 0 && o.time_ms < 24 * 3600 * 1000
  );
}

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (req: Request) => Promise<Response>): void };

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  const url = Deno.env.get('SUPABASE_URL')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authHeader = req.headers.get('Authorization') ?? '';
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: userData, error: authError } = await admin.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
  if (authError || !userData?.user) return json(401, { error: 'not signed in' });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'bad json' });
  }
  if (!validBody(body)) return json(400, { error: 'bad payload' });

  // Local dates differ by time zone: accept yesterday..tomorrow relative to UTC today.
  const todayUtc = new Date().toISOString().slice(0, 10);
  if (body.date < addDays(todayUtc, -1) || body.date > addDays(todayUtc, 1)) return json(400, { error: 'date out of range' });
  if (coopNumber(body.date) < 1) return json(400, { error: 'before launch' });

  // Regenerate (or read the cached day) and replay.
  const { data: dayRow } = await admin.from('days').select('*').eq('date', body.date).eq('engine_version', ENGINE_VERSION).maybeSingle();
  let day = dayRow;
  if (!day) {
    const p = generateDaily(body.date);
    const { data, error } = await admin
      .from('days')
      .upsert({
        puzzle_no: p.no, date: p.date, seed: dailySeed(body.date), chicken: p.board.chicken, bales_json: p.board.bales, corn_json: p.board.corn,
        best: p.best, par: p.par, solution_json: p.solution, engine_version: ENGINE_VERSION,
      }, { onConflict: 'date,engine_version' })
      .select('*')
      .single();
    if (error) return json(500, { error: 'could not store day' });
    day = data;
  }

  const board = { bales: day.bales_json as number[], corn: day.corn_json as number[], start: 60, chicken: day.chicken };
  const { state, events } = replay(board, body.fences);
  if (events.length !== body.fences.length) return json(422, { error: 'illegal fence or moves after the end' });
  if (state.status === 'playing') return json(422, { error: 'run not finished' });

  const fences = body.fences.length + body.undos;
  const egg = eggFor(state.status, fences, day.par);
  const calledRight = body.call !== null && body.call === RULES[board.chicken as keyof typeof RULES].rule;

  const { error: insertError } = await admin.from('plays').insert({
    user_id: userData.user.id, day_id: day.id, moves_json: body.fences, fences, undos: body.undos,
    result: state.status, egg, call: body.call, called_right: calledRight, time_ms: body.time_ms,
    engine_version: ENGINE_VERSION, verified: true,
  });
  if (insertError) return json(409, { error: 'already submitted' });

  return json(200, { verified: true, result: state.status, fences, par: day.par, best: day.best, egg, calledRight });
});
