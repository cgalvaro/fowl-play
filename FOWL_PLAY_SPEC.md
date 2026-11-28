# Fowl Play: Game Spec (v0.2)

> **Fowl Play** is a daily deduction puzzle for the browser. A chicken is loose on a hex meadow. Each turn you drop one fence, and she answers with one hop toward the open field. Every day a different runaway flees by a **secret rule** you have to read from her behaviour. Fence her in before she flies the coop.
>
> **Source of truth:** this spec wins on behaviour. `FOWL_PLAY_DESIGN.md` wins on look, feel, motion and sound. The v0.1 page `fowl-play-design-system.html` is the reference for the base drawings (chicken, fence, bale, eggs). The v0.1 spec is kept in `FOWL_PLAY_SPEC_v0.1.md`.

---

## 0. What changed from v0.1

| # | Problem in v0.1 | Fix in v0.2 |
|---|---|---|
| 1 | Par was "the minimum number of fences", while a golden egg was "under par", so a golden egg was impossible. | `best` is the fewest fences the solver (*the farmer*) found, and **par = best + 2**. Golden is under par. Beating `best` earns *Beat the farmer*. (§4) |
| 2 | The escape rule ("on the outer ring at the start of her turn") gave the player a pointless extra click. | She escapes **the moment she lands on the outer ring**. (§2.3) |
| 3 | Tie-breaks were incomplete: Dottie's first move, Clucky's ties, Henrietta's metric, and the final fallback were undefined. | Every rule ends in a complete chain of tie-breaks that finishes on the **direction index**. (§3) |
| 4 | "Restart keeps the fence count as attempts" was ambiguous and let players learn the rule for free. | The daily is **one scored run** with 3 undos. A restart only exists in practice. (§2.5) |
| 5 | A solver with a time budget gives a different par on different machines. | The solver uses a **node budget** and is fully deterministic. (§7) |
| 6 | Pre-computing boards nightly needs a backend. | Boards are generated **on the client from the date seed** in a Web Worker and cached. The backend is an optional kit for v0.3 leaderboards. (§7, §10) |
| 7 | Five chickens across seven days, with repeats. | Seven runaways, one per weekday. Gerty and Nugget move up from V2. The Twins stay in V2. (§3) |
| 8 | Nothing made the hidden rule fair to deduce. | The **hesitation tell** exposes every tie, and the player can **call the rule** for a feather. (§2.4, §4.3) |
| 9 | Leaderboards were part of the MVP but had no backend. | Leaderboards move to v0.3. Server replay validation ships as a kit. There are no fake rankings. (§5) |

---

## 1. Concept

- **Tagline:** *A chicken is loose. Fence it in before it flies the coop.*
- **The core feeling:** deduction. You read her first hops, work out how she thinks, and get one step ahead. A loss should always be explainable afterwards with **Watch the farmer** and **Your replay**.

---

## 2. Rules

### 2.1 Board and coordinates

- The board is a hex grid of **11 × 11**, odd-r offset, pointy-top. A cell `(c, r)` has index `i = r * 11 + c`. The columns are labelled A–K and the rows 1–11, so the centre (5,5) is **F6**.
- **Directions** are numbered counter-clockwise: `0 = E, 1 = NE, 2 = NW, 3 = W, 4 = SW, 5 = SE`. The neighbour offsets `(dc, dr)` depend on the row:

| dir | even row `r` | odd row `r` |
|---|---|---|
| 0 E | (+1, 0) | (+1, 0) |
| 1 NE | (0, −1) | (+1, −1) |
| 2 NW | (−1, −1) | (0, −1) |
| 3 W | (−1, 0) | (−1, 0) |
| 4 SW | (−1, +1) | (0, +1) |
| 5 SE | (0, +1) | (+1, +1) |

- **Hex distance:** convert to cube coordinates with `x = c − (r − (r & 1)) / 2`, `z = r`, `y = −x − z`. The distance is `max(|Δx|, |Δy|, |Δz|)`.
- **Pixel x** (used by Henrietta) is `c + 0.5 * (r & 1)`. **Pixel y** is `r`.
- The **outer ring** (open field) is every cell with `r ∈ {0, 10}` or `c ∈ {0, 10}`.
- **Cell contents:** `grass` (free), `bale` (pre-placed, blocks movement, can't be jumped), `fence` (placed by the player, blocks movement, Nugget can jump it), `corn` (Gerty's boards only; it's free and walkable).
- The chicken starts at the **centre (5,5)**.

### 2.2 Distance to the field

`dist(cell)` is the number of hops from `cell` to the nearest **free** outer-ring cell, walking only on free cells (grass or corn). It is computed with a multi-source BFS that starts at every free outer-ring cell. An unreachable cell has `dist = ∞`.

### 2.3 A turn

1. **Player.** Click a cell to drop a fence. It is legal if the cell is on the board and is not the chicken's cell, a bale or a fence. Fences on the outer ring are legal. A fence on corn **destroys the corn**.
2. **Cooped check.** If the chicken can no longer reach the field (`dist(pos) = ∞` under her own rule's distance: §3.6 for Nugget), the game ends **Cooped** (a win). She doesn't move.
3. **Chicken.** She makes her move (one hop, two for Pip, or a skip for Gerty while she eats) following her rule (§3).
4. **Escape check.** If any hop lands on an outer-ring cell, the game ends at once: **Flew the coop** (a loss).

The game is **fully deterministic** for a given board and list of fences. The engine never uses `Math.random`.

### 2.4 The hesitation tell

A **tie** is when more than one candidate move shares the best primary score. When the chicken resolves a tie, the hop event carries `tied: Cell[]`, every tied candidate including the one she chose. The UI must show it (design bible §1.2). Hops without a tie carry `tied: []`.

### 2.5 Runs, undo and practice

| | Daily | Practice, archive, duel, school |
|---|---|---|
| Scored | yes, once a day, and it counts for the streak | no |
| Undos | **3**, each adding **+1** to the fence count | unlimited, each still adding +1 to the shown count |
| Undo after an escape | allowed while undos remain (the lasso) | allowed |
| Restart (`R`) | not available | available |
| Once cooped | final | final, but you can play again |

An undo reverts the last full turn: the fence, any corn it destroyed, and every chicken effect of that turn (hops, corn eaten, jump used, the skip flag, the turn counter and `prevDir`). The engine keeps a stack of immutable states, so undo is just a pop.

---

## 3. The runaways

Every rule follows the same frame.

1. Build the **candidate moves**: walks to free neighbours with a finite distance (Nugget can add a jump).
2. Score each candidate on a **primary key**, almost always the resulting `dist`, where lower is better.
3. If more than one candidate shares the best primary score, apply the chicken's **tie-break chain**. That's a tie, so `tied` is filled in.
4. The last link of every chain is the **lowest direction index**.

`prevDir` is the direction of her last hop, and it starts as `null`. `lastFence` is the fence placed this turn, which always exists when she moves. `chickenTurns` counts the chicken turns completed so far, starting at 0.

| Weekday | id | Runaway | Revealed rule (player-facing text) |
|---|---|---|---|
| Mon | `clucky` | **Clucky**, the coward | "When she can't decide, she runs from your last fence." |
| Tue | `dottie` | **Dottie**, the daydreamer | "When she can't decide, she curls left." |
| Wed | `pip` | **Pip**, the sprinter | "Every third turn she hops twice." |
| Thu | `henrietta` | **Henrietta**, the show-off | "When she can't decide, she heads for the barn side (west), then north." |
| Fri | `gerty` | **Gerty**, the glutton | "Corn within two hops beats freedom. She stops to eat for a turn." |
| Sat | `nugget` | **Nugget**, the jumper | "Once per game, she can flap over one fence." |
| Sun | `earl` | **Big Earl**, the rooster | "He thinks one fence ahead of you." |

### 3.1 Clucky (Mon)
- **Primary:** `dist(n)`.
- **Ties:** the highest hex distance from `n` to `lastFence`, then the lowest direction index.

### 3.2 Dottie (Tue)
- **Primary:** `dist(n)`.
- **Ties:** take the first candidate in the counter-clockwise order that starts one step left of her previous heading: `(p+1)%6, (p+2)%6, (p+3)%6, (p+4)%6, (p+5)%6, p`, where `p = prevDir ?? 0`.

### 3.3 Pip (Wed)
- **Primary:** `dist(n)`. **Ties:** the lowest direction index.
- **Double turn:** on turns where `(chickenTurns + 1) % 3 === 0` (her 3rd, 6th, 9th… turn), she hops **twice**. The second hop is chosen fresh from her new cell, with no fence in between. If the first hop escapes, there is no second hop. If she has no finite move before the second hop, she simply stops; she isn't cooped by that, because the cooped check only runs after a fence.
- **Tell flag:** the engine exposes `nextTurnIsDouble(state)` so the UI can draw speed lines.

### 3.4 Henrietta (Thu)
- **Primary:** `dist(n)`.
- **Ties:** the lowest pixel x (west), then the lowest pixel y (north), then the lowest direction index.

### 3.5 Gerty (Fri)
- Her boards hold **3 corn cells** (§7.2).
- **Corn lure:** compute the walking BFS distance `cd` from her cell to every remaining corn over free cells. If any corn has `cd ≤ 2`, take the **target** corn with the lowest `cd`, then the lowest cell index. She walks to the neighbour that lies on a shortest path to the target: of the neighbours `n` with `cdTarget(n) = cd − 1`, the one with the lowest `dist(n)`, then the lowest direction index. Ties among those neighbours count as hesitation.
- **Otherwise:** primary `dist(n)`. Ties go to the lowest hex distance from `n` to the nearest remaining corn (skip this step when no corn is left), then the lowest direction index.
- **Eating:** when she lands on corn, the corn is removed and `skipNext = true`. On her **next** turn she doesn't move. The skip clears and the event reports `skipped: true`. Corn never blocks movement.

### 3.6 Nugget (Sat)
- **Jump:** once per game (`jumpUsed`), from cell `c` in direction `d`: if the neighbour `f = c + d` is a **fence** (not a bale) and `L = f + d` (taking the step from `f`) is on the board and free, she can hop to `L`.
- **Her distance** uses a two-layer graph of states `(cell, canJump)`, with walks inside a layer and jumps from layer 1 to layer 0. `distN(cell, canJump)` is the BFS distance to any free outer-ring state. It's computed in reverse from every outer-ring state in both layers.
- **Candidates:** walks to `n` with value `distN(n, canJump)`, and, if she can jump, jumps to `L` with value `distN(L, false)`. Lower is better. Ties prefer **walks over jumps**, then the lowest direction index.
- **Cooped** only when `distN(pos, canJump) = ∞`. So while her jump is unused, a fence wall alone isn't enough: you need bales or a double-thick wall.

### 3.7 Big Earl (Sun)
- **Two-ply:** for each candidate `n` (a free neighbour with finite `dist`), `worst(n) = max(dist(n), max over every fence f the player could legally place after he lands on n, of dist_with_f(n))`. Only fences on a shortest path from `n` to the field can change `dist(n)`, so the engine evaluates just those cells (the shortest-path DAG of `n`). This is an exact optimisation, not an approximation.
- **Primary:** the lowest `worst(n)`, where ∞ counts as the largest value. **Ties:** the lowest `dist(n)`, then the lowest direction index. **Hesitation** is reported only for ties on `worst` that survive the `dist` step, so it doesn't fire every turn.

### 3.8 V2 and later
- **The Twins:** two chickens. You win when both are cooped. This needs a multi-agent engine.
- **Weekly specials:** fog (only cells within 3 of a fence are visible), mud tiles (slow her down), and a fox.

---

## 4. Scoring

### 4.1 Fences, best and par
- **Fence count** is the fences placed in the final state plus every undo used.
- **best** is the fewest fences in any solution the solver found within its budget (§7.3). It's an upper bound on the true optimum.
- **par = best + 2.** In practice and duels it's the same formula, with `best` computed for that board.

### 4.2 Egg rating

| Egg | Condition | Mark (so colour is never the only signal) |
|---|---|---|
| **Golden** | cooped and fences < par | star |
| **Brown** | cooped and fences = par | speckles |
| **White** | cooped and fences > par | plain |
| **Cracked** | escaped (with no undo left, or the player gave up) | zigzag crack |

- **Farmer's record:** the golden egg sparkles when `fences ≤ best`.
- **Beat the farmer:** `fences < best`. It earns a ribbon.

### 4.3 Calling it
- During a run the player can make **one** call, choosing among 4 rule texts: the true one and 3 decoys from the same family, in a deterministic order seeded by the puzzle id. Every runaway has at least 5 decoys in `engine/rules.ts`, and the call reuses the same 3 for everyone on a given day.
- A correct call adds 🪶 to the result card and the share text, and counts toward ribbons. The call is stored with the run.

### 4.4 Streak
- The streak is the number of consecutive daily puzzles (by local date) with a **cooped** result. Escaping or skipping a day resets it to 0. Archive and practice runs never affect it.

### 4.5 Share text (it never reveals the board)

```
Fowl Play #28 · Dottie
🥚 Golden · 6 fences (par 8) 🪶
🟫🟫🟫🟫🟫🟨🐔🪺
cgalvaro.github.io/fowl-play
```

- Use one 🟫 per placed fence and one 🟨 per undo.
- End with `🐔🪺` when cooped or `🐔💨` when she escaped.
- The egg word is Golden, Brown, White or Cracked, and is followed by ✨ for the farmer's record.
- Add 🪶 only if the call was correct.
- For duels the first line is `Fowl Play · Trap by <name>`, followed by `Trap holds!` or `Trap broken!`.
- Copy with `navigator.clipboard`, and use `navigator.share` when it's available on touch devices.

---

## 5. Progression (local in v0.2)

- **Henhouse:** per runaway, store `met`, `timesCooped`, `bestEgg`, `ruleRevealed` and `calledCorrectly`.
- **Egg carton:** every daily result by date, and archive and practice results by date flagged `practice: true`.
- **Stats:** games played, cooped %, the current and longest streak, egg counts, call accuracy, and the average fences relative to par.
- **Ribbons:** the 14 listed in the design bible §7, each with a pure predicate over the stored data, unit tested.
- **Leaderboards, leagues and flocks → v0.3** (needs the §10 backend). The UI shows nothing for them in v0.2.

---

## 6. Controls and platform

- **Desktop first** (≥ 1024 px, mouse), but it is **fully playable on touch and at 375 px** wide.
- **Mouse:** hovering shows the ghost fence, and a click drops it. A click during the chicken's animation **queues** one fence.
- **Touch:** the first tap shows the ghost and a second tap on the same cell confirms.
- **Keys:** arrows move the cursor (odd-r aware), Enter or Space places, `Z` undoes, `R` restarts (practice only), `C` calls it, `M` toggles sound, `Esc` opens the menu or closes a dialog, and a click or Space skips the result animation.
- **Accessibility:** see design bible §8. The `aria-live` turn narration is required.

---

## 7. Puzzles: seed, generation and solver

### 7.1 Seeds and dates
- **Launch epoch:** 2026-11-01 is **Coop No. 1**. The coop number is the number of days from the epoch to today's **local** date, plus 1.
- **Seed:** the 32-bit FNV-1a hash of `"fowlplay|v1|YYYY-MM-DD"` feeds a mulberry32 PRNG. Practice uses `"fowlplay|v1|practice|<n>"` and a duel's board is encoded in its URL.
- **Runaway:** chosen by the weekday of the date (Mon `clucky` … Sun `earl`).

### 7.2 Generating a board

1. Bale count by difficulty: **easy 12–14, normal (the daily) 8–10, hard 5–7**. Draw the count from the PRNG.
2. Place the bales on uniformly random cells, never on the centre or its 6 neighbours, and never twice on the same cell. Bales on the outer ring are allowed.
3. **Gerty only:** place 3 corn cells at hex distance 2–4 from the centre, never on bales.
4. Solve it (§7.3) and accept the board if the solver finds a solution and `best` falls in the weekday's **target band**:

| | Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|---|---|---|---|---|---|---|---|
| `best` band | 5–6 | 5–7 | 6–8 | 6–8 | 6–8 | 6–8 | 7–9 |
| par range | 7–8 | 7–9 | 8–10 | 8–10 | 8–10 | 8–10 | 9–11 |

5. Reject a board if `best ≤ 4` or if there's no solution within 20 fences. Try up to **60 candidates** from the same PRNG stream. If none falls in the band, keep the solvable candidate closest to it (ties go to the earliest). If none of the 60 is solvable, raise the bale count by 1 and keep going. This always terminates.
6. Practice difficulty bands for `best`: easy 3–6, normal 5–8, hard 7–11.

### 7.3 The solver ("the farmer")

- **Problem:** a single-agent search. The player picks fences and the chicken's reply is deterministic. Minimise the number of fences until she's cooped.
- **Search:** iterative deepening DFS on the fence count. The depth limit starts at a lower bound (at least 1) and goes up to 20. Use a transposition table keyed by a hash of `(fences, pos, chicken internal state)`.
- **Candidate fences at each node:** the cells on any shortest path from the chicken to the field, excluding her own cell. For Nugget, use the two-layer graph and include the landing cells of any jump. Order them by how many shortest paths go through the cell (most first), then by cell index. Keep the **top K = 14**. That makes the search incomplete, which is why `best` is an upper bound.
- **Seed the search** with an upper bound from a greedy pass (pick the candidate that maximises the resulting `dist` and then the number of exits cut). This guarantees a solution whenever greedy finds one.
- **Budget:** a fixed **node budget** (normal chickens 250,000 nodes, Earl 60,000 nodes). It must give the same result on every machine. If the budget runs out, return the best solution found so far.
- **Output:** `{ best, solution: Cell[], nodes, exhausted }`. The engine replays the solution in a test to confirm it ends **cooped** in `best` fences.
- **Performance:** generating the daily puzzle (all candidates included) must finish in **≤ 3 s** at the p95 on a mid-range laptop, in a Web Worker. The result is cached in `localStorage` by puzzle key and `ENGINE_VERSION`.

### 7.4 Duel encoding
`#/duel/<payload>` where the payload is base64url of the bytes `[version=1, chickenIndex, baleCount, ...baleIdx, cornCount, ...cornIdx, best, nameLen, ...utf8(name ≤ 16)]`. The receiver re-runs the solver and **ignores the transmitted `best` if it doesn't match** (no cheating the par), within the same engine version.

---

## 8. Architecture

### 8.1 Stack
- **Vite + TypeScript (strict) + Preact + @preact/signals.** The app is a static single-page app with no server needed. **Vitest** runs the tests.
- The **board renderer is imperative SVG** driven by its own tween engine (requestAnimationFrame), mounted inside a Preact component. Preact never re-renders the board's internals.
- A **Web Worker** runs generation and solving (`engine/worker.ts`) and talks to the app through a small promise RPC.
- Audio is WebAudio synthesis only. There are no binary assets: all art is generated SVG.
- Fonts come from Google Fonts: Fredoka, Nunito, DM Mono and Patrick Hand.

### 8.2 Layout and module ownership

```
fowl-play/  (repo root)
  index.html
  src/
    engine/      PURE TS, no DOM. Rules, chickens, BFS, game state, solver, generator, seed, rules text, ribbons, replay.
      types.ts   ← the shared contract (written before the build; edit only by agreement)
      worker.ts  Web Worker entry (generate, solve)
    art/         SVG string builders: chicken (7 accessories × poses), props, eggs, scene layers, portraits, posters, rosettes
    render/      BoardView (diorama renderer, input, animation), tween engine, particles, scene/parallax
      types.ts   ← the renderer contract
    audio/       WebAudio synth: sfx and ambience
    app/         state (signals), persistence and migrations, routing, share, worker client
    ui/          Preact screens and components, global CSS (tokens from the design bible)
  tests/         vitest (engine-heavy)
  server/        v0.3 kit: supabase/schema.sql and functions/submit-play (replays with the engine)
```

The contracts are `src/engine/types.ts` and `src/render/types.ts`. Code outside a module may only import from that module's `index.ts`.

### 8.3 Persistence
- `localStorage["fowlplay:save"]` holds `{ v: 1, settings, runs: Record<puzzleKey, RunRecord>, henhouse, calls, ribbons, schoolDone }`, with a `migrate()` step for future versions.
- `localStorage["fowlplay:puzzles:<ENGINE_VERSION>:<key>"]` caches generated puzzles.
- An **in-progress daily run** is saved after every turn as its fence list, undo count and call, and resumes on reload by replaying through the engine.
- Every read is wrapped in try/catch. Corrupt or missing data falls back to defaults, and the game still runs.

---

## 9. Screens

These are the ten screens in design bible §6, with routes `#/` (Today), `#/play/daily`, `#/play/practice/<n>?d=<difficulty>&c=<chicken>`, `#/play/archive/<YYYY-MM-DD>`, `#/duel/<payload>`, `#/build`, `#/henhouse`, `#/carton`, `#/stats`, `#/settings` and `#/school`.

- **Rule secrecy:** a runaway's rule text appears only after that run ends (Henhouse tags show the rule once it has been revealed in any of your runs).
- **Hint line:** a neutral observation built from the hop history, never the rule itself. Examples: *"She hesitated twice. Both times she went the same way."* *"That's her third turn. Keep a buffer."* (Pip's rhythm is fair game once you've seen one double hop.)

---

## 10. Backend kit (v0.3, ships as code and is not deployed)

- `server/supabase/schema.sql`: `days`, `plays`, `leagues`, `flocks`, `flock_members` and `henhouse`, as in v0.1, plus `plays.call` and `plays.engine_version`, with RLS so users write only their own plays.
- `server/supabase/functions/submit-play/index.ts`: takes `{ date, fences, undos, call, time_ms }`, regenerates the puzzle from the date seed, **replays the fences with the engine**, and stores the verified result. A score is never trusted from the client.

---

## 11. Acceptance criteria (the definition of done for v0.2)

**Engine**
- [ ] Unit tests for: the neighbour table at the board edges, hex distance, BFS, every runaway's tie-break chain (at least 2 hand-built boards each), Pip's double hop, Gerty's lure and eat-skip, Nugget's jump and her two-layer cooped check, Earl's two-ply choice, undo restoring every field, escape, and cooped.
- [ ] A determinism test: generating the same date twice gives identical boards, `best` and `solution`.
- [ ] The solver's solution replays to cooped in exactly `best` fences for 28 consecutive dates, covering every weekday.
- [ ] A generation benchmark script (`npm run bench`) prints p50/p95 per weekday.

**Play**
- [ ] A full daily run on desktop and at 375 px width: hesitation puffs, Field Notes, call it, undo (including the lasso after an escape), the cooped and escape sequences, a correct share text, the streak updating, and resuming after a reload.
- [ ] Watch the farmer and Your replay both play correctly.
- [ ] Every one of the 7 runaways is playable in practice, with her accessory, tell and weekday sky.
- [ ] Build a trap → test → share link → open the link → play → the duel result card.
- [ ] Coop school on first launch, which can be replayed from Settings.
- [ ] Keyboard-only play works end to end, and screen-reader narration fires every turn.
- [ ] Night mode, reduced motion and sound on and off all work. There are no console errors, and `tsc --noEmit` is clean.
- [ ] The design bible's §9 "brutal" checklist passes.
