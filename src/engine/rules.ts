/** Runaway content (spec §3 table, design §2) and the "Call it" options (spec §4.3). */
import type { ChickenId, RuleInfo } from './types';
import { fnv1a, mulberry32, randInt } from './seed';

export const RULES: Record<ChickenId, RuleInfo> = {
  clucky: {
    id: 'clucky',
    name: 'Clucky',
    title: 'the coward',
    weekday: 'Mon',
    rule: "When she can't decide, she runs from your last fence.",
    decoys: [
      "When she can't decide, she runs toward your last fence.",
      "When she can't decide, she runs from your first fence.",
      "When she can't decide, she stays close to the hay bales.",
      "When she can't decide, she runs from the nearest hay bale.",
      "When she can't decide, she picks the hop with the most open grass around it.",
      "When she can't decide, she doubles back the way she came.",
    ],
    barks: [
      'Is that a FENCE?',
      'Nope. Nope. Nope.',
      "I'm not scared, you're scared!",
      'Was that thock for me?',
      'Every fence is a personal attack.',
      'Somebody hold my wattle.',
      'Bawk! Too close!',
    ],
    tell: 'After each hop she glances back at your last fence and her sweat drop wobbles.',
  },
  dottie: {
    id: 'dottie',
    name: 'Dottie',
    title: 'the daydreamer',
    weekday: 'Tue',
    rule: "When she can't decide, she curls left.",
    decoys: [
      "When she can't decide, she curls right.",
      "When she can't decide, she keeps going straight.",
      "When she can't decide, she heads for the morning sun (east).",
      "When she can't decide, she turns around.",
      "When she can't decide, she drifts toward the middle of the meadow.",
      "When she can't decide, she zigzags: left, then right, then left.",
    ],
    barks: [
      'Was I going somewhere?',
      'Ooh, a cloud shaped like a cloud.',
      'Left is just right, but left.',
      'Hm? Oh. Fences. Sure.',
      "I'll get there. Eventually. Somewhere.",
      'Round and round we go.',
    ],
    tell: 'Her thought cloud drifts a little to the left before each hop.',
  },
  pip: {
    id: 'pip',
    name: 'Pip',
    title: 'the sprinter',
    weekday: 'Wed',
    rule: 'Every third turn she hops twice.',
    decoys: [
      'Every other turn she hops twice.',
      'Every fourth turn she hops twice.',
      'She hops twice whenever a fence lands next to her.',
      'She hops twice whenever she has a clear straight line.',
      'She hops twice on her first turn, then never again.',
      'She hops twice whenever she is three hops from the field.',
    ],
    barks: [
      'Catch me if you can!',
      'Zoom zoom, farmer.',
      'Legs day. Every day.',
      'Blink and you miss me!',
      'Is this the slow lane?',
      'One, two... three! Hup hup!',
      'Personal best incoming.',
    ],
    tell: 'Speed lines and a crouch on the turn before a double hop.',
  },
  henrietta: {
    id: 'henrietta',
    name: 'Henrietta',
    title: 'the show-off',
    weekday: 'Thu',
    rule: "When she can't decide, she heads for the barn side (west), then north.",
    decoys: [
      "When she can't decide, she heads east, then south.",
      "When she can't decide, she heads north, then west.",
      "When she can't decide, she heads for the windmill side (east).",
      "When she can't decide, she heads south, toward the pond.",
      "When she can't decide, she heads wherever the most people can see her.",
      "When she can't decide, she heads away from the barn.",
    ],
    barks: [
      'The barn side is my good side.',
      'Get my angles, farmer.',
      'Sunglasses stay ON.',
      'Is the barn watching? It should be.',
      'Strut first, run later.',
      'Fabulous AND fast.',
    ],
    tell: 'She preens toward the barn, which always stands on the west side of the scene.',
  },
  gerty: {
    id: 'gerty',
    name: 'Gerty',
    title: 'the glutton',
    weekday: 'Fri',
    rule: 'Corn within two hops beats freedom. She stops to eat for a turn.',
    decoys: [
      'Corn anywhere on the meadow beats freedom.',
      'Corn within three hops beats freedom.',
      'She eats corn on the way out, but never stops to chew.',
      'She saves the corn for last and runs first.',
      'She stops to eat for two turns.',
      'She only goes for corn when a fence lands next to her.',
    ],
    barks: [
      'Is that... corn?',
      'Snack first. Freedom later.',
      'Crunch crunch crunch.',
      'I could eat.',
      'Running burns calories, you know.',
      'Mind if I finish this?',
      'Every kernel counts.',
    ],
    tell: 'She stares at corn and drools; when she eats, she sits and munches for a turn.',
  },
  nugget: {
    id: 'nugget',
    name: 'Nugget',
    title: 'the jumper',
    weekday: 'Sat',
    rule: 'Once per game, she can flap over one fence.',
    decoys: [
      'Once per game, she can flap over one hay bale.',
      'Twice per game, she can flap over one fence.',
      'She can flap over any fence that stands alone.',
      'Once per game, she can flap over two fences in a row.',
      'Every third turn, she can flap over a fence.',
      'She can flap over fences, but only toward the barn.',
    ],
    barks: [
      'Goggles on. Wings ready.',
      'Fences are just suggestions.',
      'Clear for takeoff!',
      'I believe I can fly. Once.',
      "Is that all you've got? A FENCE?",
      'Flap flap... not yet.',
    ],
    tell: 'She eyes the fences and does practice flaps; her one jump is a big hang-time arc.',
  },
  earl: {
    id: 'earl',
    name: 'Big Earl',
    title: 'the rooster',
    weekday: 'Sun',
    rule: 'He thinks one fence ahead of you.',
    decoys: [
      'He thinks two fences ahead of you.',
      'He always runs toward the most open grass.',
      'He copies your last move in reverse.',
      'He heads for whichever edge is farthest from your fences.',
      'He never steps next to a fence.',
      'He always takes the longest way out.',
    ],
    barks: [
      'Two moves ahead, farmer.',
      "I've seen your type.",
      'Cock-a-doodle-NO.',
      'Nice fence. Wrong spot.',
      'Storm suits me.',
      'Bring the whole farm.',
      'I rule this roost.',
    ],
    tell: 'No tell. He crows at the start of each turn. He is just smart.',
  },
};

/**
 * Four call options for a run (true rule + 3 decoys), deterministic per puzzle key, so everyone
 * sees the same options on a given day.
 */
export function callOptions(puzzleKey: string, chicken: ChickenId): string[] {
  const info = RULES[chicken];
  const rng = mulberry32(fnv1a(`fowlplay|v1|call|${puzzleKey}`));
  const pool = info.decoys.slice();
  const picked: string[] = [];
  for (let i = 0; i < 3 && pool.length; i++) picked.push(pool.splice(randInt(rng, pool.length), 1)[0]);
  const opts = [info.rule, ...picked];
  for (let i = opts.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [opts[i], opts[j]] = [opts[j], opts[i]];
  }
  return opts;
}
