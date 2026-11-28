# Fowl Play

A chicken is loose. Fence it in before it flies the coop.

**Play it:** https://cgalvaro.github.io/Fowl_Play/

Fowl Play is a daily deduction puzzle on a hex meadow. Each turn you drop one fence and the chicken hops toward the flowery edge. Every weekday brings a different runaway with a **secret rule**: watch her hesitate, work out how she thinks, and trap her before she escapes. It's a picture-book farm diorama with chunky props, a living sky and sound synthesised in the browser.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5173/.

| Command | What it does |
|---|---|
| `npm run dev` | starts the Vite dev server on port 5173 |
| `npm test` | runs the engine tests (rules, all seven runaways, solver, generator) |
| `npm run typecheck` | runs TypeScript in strict mode with no emit |
| `npm run build` | type-checks and builds the static site into `dist/` |
| `npm run bench` | times the daily puzzle generation for each weekday |

Every push to `main` runs the tests, builds the site and deploys it to GitHub Pages (`.github/workflows/pages.yml`).

`/sandbox.html` is the art and animation playground: every runaway, every sky and every animation moment, triggered by hand.

## Read first

| Document | What it covers |
|---|---|
| `FOWL_PLAY_DESIGN.md` | the design bible: pillars, the hesitation tell, cast, art direction, motion, sound, screens, wow moments |
| `FOWL_PLAY_SPEC.md` | the behaviour spec v0.2: exact rules, the seven runaways, scoring, the generator and solver, architecture, acceptance criteria |
| `src/engine/types.ts` | the engine contract |
| `src/render/types.ts` | the render, scene and audio contract |

`fowl-play-design-system.html` and `docs/FOWL_PLAY_SPEC_v0.1.md` are the v0.1 base this build grew from. They are kept as history; the documents above win where they differ.

## How it fits together

- `src/engine` is pure TypeScript and fully deterministic: the board, the seven runaways, the solver ("the farmer"), the daily generator seeded by date, and the share text. It runs in a Web Worker.
- `src/art`, `src/render` and `src/audio` hold the SVG art kit, the diorama board with its tween and particle engine, the parallax farm scene and the WebAudio synth.
- `src/ui` and `src/app` hold the Preact screens, state, persistence (localStorage) and routing.
- `server/` is an optional, undeployed Supabase kit for leaderboards in v0.3. It replays every submitted run with the engine, so scores are never trusted from the client.
