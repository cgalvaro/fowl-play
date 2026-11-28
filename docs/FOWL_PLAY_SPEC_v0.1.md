# Fowl Play: Game Spec (v0.1)

> **Fowl Play** is a daily browser puzzle. A chicken is loose on a hex meadow. Each turn you drop one fence, and the chicken answers with one hop toward the open field. Fence her in before she flies the coop. It is inspired by the classic "trap the cat" game (Chat Noir), with a daily board, a par score, a different runaway every day with a **secret movement rule** you have to work out, and leaderboards.
>
> The visual reference is the published design system page (`fowl-play-design-system.html`). This spec wins on behaviour; the page wins on visuals.

---

## 1. Concept

**Tagline:** *A chicken is loose. Fence it in before it flies the coop.*

**The name:** a pun on *foul play*. It is cheeky, short, and works in English and as a brand in Spain.

**The core feeling:** deduction. The game never shows where the chicken will go. You read her first hops, work out how she thinks, and get one step ahead. When you lose, the reason should be that you misread her, never luck.

---

## 2. Rules

### 2.1 Board

- The board is a hex grid of **11 × 11** in odd-r offset layout with pointy-top hexes.
- The **outer ring** is open field. If the chicken stands on an outer-ring cell at the start of her turn, she escapes.
- At the start, the chicken is in the centre cell (5,5).
- The board starts with a few **hay bales**, pre-placed blocked cells set by the daily seed:
  - Easy: 12 to 14 bales
  - Normal (the daily): 7 to 9 bales
  - Hard: 4 to 6 bales

### 2.2 Turn

1. The player clicks a free grass cell to drop a fence. A fence can't go on the chicken's cell.
2. The chicken hops once to an adjacent free cell, following her movement rule (2.3).
3. **Win (Cooped):** the chicken has no free path to any outer-ring cell.
4. **Lose (Flew the coop):** the chicken starts her turn on an outer-ring cell.

### 2.3 Base movement

Compute `dist[cell]` = the shortest number of hops from that cell to any free outer-ring cell, using a multi-source BFS over free cells. Each turn the chicken moves to the free neighbour with the lowest `dist`.

- **Ties are where personality lives.** Each runaway breaks ties with her own deterministic rule (section 3).
- If every neighbour has `dist = ∞`, she is cooped and the game ends. She settles into a nest and lays an egg.
- The movement is **fully deterministic** for a given board, chicken and move list. There is never randomness after the seed.

### 2.4 Undo

You get **3 undos per day**. Each undo used adds +1 to your fence count for scoring, so undos cost points but you can still learn from them. `Z` undoes and `R` restarts. A restart keeps the fence count of the previous attempts as "attempts" in the result.

---

## 3. The runaways (daily chicken)

Each weekday has a chicken. Her rule is **secret** until the day ends or you finish, and then it is revealed in a toast, for example "Dottie zigzags left when she can't decide."

### Clucky, the Coward (Monday)
- **Rule:** on ties, she picks the neighbour **farthest from the last fence you placed**.
- **Tell:** she visibly flinches away from your fences.

### Dottie, the Daydreamer (Tuesday and Saturday)
- **Rule:** on ties, she picks the neighbour whose direction is the **first one counter-clockwise** from her previous hop, so she curls left when in doubt.
- **Tell:** a lazy zigzag that bends one way.

### Pip, the Sprinter (Wednesday)
- **Rule:** she uses the base movement, but **every third turn she hops twice**. On ties she picks the lowest direction index (E, NE, NW, W, SW, SE).
- **Tell:** she is sudden, so you must keep a two-cell buffer.

### Henrietta, the Show-off (Thursday and Friday)
- **Rule:** on ties, she prefers the side of the field with the barn, the **west**, and if still tied, the north.
- **Tell:** she always drifts toward the same side.

### Big Earl, the Rooster (Sunday boss)
- **Rule:** a **two-ply lookahead**. He picks the hop that minimises his `dist` *after* your best possible fence reply.
- **Tell:** none. He is just smart, and the par is higher.

### Later additions (V2)
- **Gerty the Glutton:** she walks **toward a corn cell** (a new tile) if it is within 2 hops.
- **The Twins:** two chickens at once. You win when both are cooped.
- **Nugget the Jumper:** once per game she can **flap over** one fence.

---

## 4. Scoring

- **Fences:** the fences placed plus the undos used.
- **Par:** the minimum number of fences to coop this chicken on this board, assuming she follows her rule. It is computed offline by the solver (section 7).
- **Egg rating:**
  - **Golden egg:** under par
  - **Brown egg:** at par
  - **White egg:** over par
  - **Cracked egg:** she escaped
- **Streak:** the consecutive days with at least a white egg.

**Share text** (it never shows the board):

```
Fowl Play #37 · Dottie
🥚 Cooped in 6 fences (par 8)
🟫🟫🟫🟫🟫🟫🐔
fowlplay.game
```

---

## 5. Leaderboards and progression

- **Daily leaderboard:** players are ranked by fences relative to par, and ties go to the faster solve time. It can be filtered as global, by country or by friends.
- **Weekly leagues:** groups of 30 players, Duolingo-style. The top 5 go up and the bottom 5 go down. The tiers are **Coop**, **Barnyard**, **County Fair** and **Blue Ribbon**.
- **Private flocks:** you create a group with a link and get a weekly table with a "Top Hen" winner.
- **Duel (V2):**
  - One player builds a board by placing the bales and picking a chicken, and a friend solves it.
  - If the solver goes over par, the builder scores.
  - There is an Elo rating for both roles.
- **Collection:** coop every chicken under par to earn its golden portrait in your **Henhouse**, a collection grid.
- **Anti-cheat:** the game is deterministic, so the client sends only the move list. The server replays it with the seed and validates the result and the time. A score is never trusted from the client.

---

## 6. Controls and platform

- **Desktop first:** the game runs in the browser at 1024 px and above, and is played with the mouse.
  - Hovering a cell shows a ghost fence.
  - Clicking drops the fence.
  - `Z` undoes, `R` restarts and `Esc` opens the menu.
- Mobile is out of scope for the MVP. The layout only has to stack and stay usable.

---

## 7. Daily generation and solver

1. **Seed:** `hash(date, lang-agnostic)`. Everyone gets the same board.
2. **Board generation:**
   - Place bales randomly, never on the centre or its neighbours.
   - Reject the board if the chicken can be cooped in 4 fences or fewer (too easy).
   - Reject it if she can't be cooped at all within 20 fences.
3. **Par solver:** an iterative-deepening search over fence placements with the chicken's deterministic reply.
   - Prune with a min-cut lower bound: the minimum number of cells separating the chicken from the outer ring.
   - Cache by board hash. Precompute it nightly for D+7.
4. **Difficulty curve:**
   - Mon–Tue: par 6 to 8
   - Wed–Fri: par 8 to 10
   - Sat: par 7 to 9
   - Sun: par 9 to 12 (Big Earl)

---

## 8. Design direction

**Mood:** a picture-book farm diorama at golden hour. It should feel warm, chunky and tactile, with slapstick humour. Everything looks like it could be picked up. It is deliberately the opposite of the minimal, black-ink look of Black Swan.

### 8.1 Colour tokens

```css
--meadow:   #86C266;  /* grass tiles (with #7DBB5E and #8FC86F variants) */
--field:    #A9D884;  /* outer ring: open field */
--grass-line:#5E9B45; /* hex borders, tufts */
--barn:     #D9472B;  /* primary buttons, comb, chips */
--barn-2:   #B5361F;  /* button base / pressed edge */
--straw:    #F4C24D;  /* hay bales, secondary buttons, golden egg */
--straw-2:  #E2A92B;
--wood:     #9A6236;  /* fences, tertiary buttons */
--wood-2:   #7A4A27;
--beak:     #F39A1E;  /* beak, legs */
--sky:      #FFF3D9;  /* page ground, sky */
--sky-2:    #FFE6B3;  /* sky top */
--cream:    #FFFAEE;  /* section ground */
--ink:      #2E2418;  /* "soil ink": text and outlines, never pure black */
```

**Night mode (moonlight farm):**
- the sky goes to `#18203A` / `#222C4D` and the cards to `#262E4C`;
- the text becomes `#FFF3DF`;
- the barn red, straw and meadow stay the same.

**Result screens** change the sky:
- Cooped: a golden sky (`#FFE08A → #FFF3D9`).
- Flew the coop: a pale blue, empty sky (`#B9D7F0 → #E9F2F8`).

### 8.2 Type

- **Display:** Fredoka 600 to 700. The title runs up to 116 px, sections are 48 px and result titles are 32 px.
- **Body:** Nunito 400 to 800, 16 px.
- **Counts:** DM Mono 500, for coop numbers, fences and par.
- Use sentence case everywhere and keep copy short and cheeky.

### 8.3 Shape

- **Buttons:**
  - Radius 16, height 50.
  - A solid 5 px darker base underneath (`box-shadow: 0 5px 0 <dark>`).
  - On hover the button lifts 2 px, and on press it drops onto its base.
- **Cards:** radius 24, a 2 px warm border, and a soft drop shadow with a 2 px warm base line.
- **Chips:** pills, with filled variants in barn, straw and meadow.

### 8.4 Illustration rules

- Everything uses a **2 px soil-ink outline** (`#2E2418`), with flat fills and one highlight at most. There are no gradients on objects; gradients are only allowed in the sky.
- **The chicken:**
  - She is the same drawing everywhere, facing right.
  - Her body is a white egg shape, with a red comb and wattle, an orange beak and legs, and a dot eye with a catchlight.
  - Each runaway is the base chicken plus **one accessory**:
    - a sweat drop (Coward);
    - a thought cloud (Daydreamer);
    - a red headband (Sprinter);
    - sunglasses (Show-off);
    - a green and orange tail with a big comb (Rooster).
- **Tiles:**
  - Grass hexes in 3 slightly different greens, with occasional tufts.
  - Outer-ring hexes are the lighter field green, with little flowers.
  - Fences are two posts with two rails in wood with a darker outline.
  - Hay bales are straw-coloured rounded blocks with two bands.
- **Scene:** a sky gradient, a sun with a halo, drifting clouds, two rolling hills, a red barn with a white X door, and a fence line.

### 8.5 Motion and sound

- **Idle:** the chicken bobs, with a 2.4 s ease-in-out tilt. She is never fully still.
- **Hop:**
  - A squash and stretch: 80 ms squash, then a 220 ms arc of about 12 px.
  - Her shadow shrinks while she is in the air.
  - She leaves little footprints that fade after 3 hops.
- **Fence drop:** the fence falls 10 px with a small dust puff. The sound is a wooden *thock*.
- **Cooped:**
  - She sits down into a nest, closes her eyes and lays an egg.
  - The egg is golden if you finished under par.
  - Confetti feathers fall.
- **Flew the coop:** she flaps up and out of the board in an arc, with 3 feathers falling behind her. The sound is a cluck and a flutter.
- **Sound** is optional and off by default. A toggle sits in the header.
- **Reduced motion:** instant moves with no bob and no confetti.

---

## 9. Screens

1. **Today:**
   - The coop number and the chicken's name and portrait (her rule stays hidden).
   - Stats: par, streak and league.
   - The CTA, *Catch her*.
   - The board preview.
2. **In play:**
   - On the left, the counters (fences, par, undos left) and a one-line hint that changes with her behaviour, such as "She went left twice. Again?".
   - On the right, the board.
3. **Cooped:**
   - A golden sky and the egg rating.
   - Her rule revealed.
   - Share, Duel and the leaderboard position.
4. **Flew the coop:**
   - A blue sky, a cracked egg and her rule revealed.
   - "Try the archive".
5. **Leaderboard:** tabs for Today, League and Flock.
6. **Henhouse:** the collection of chicken portraits.
7. **Archive:** past days, with replays that don't count.

---

## 10. Tech

- **Frontend:** Next.js + TypeScript. The board is SVG, as in the reference page, which keeps it crisp and easy to animate. The game engine is a pure TypeScript module shared by the client and the server.
- **Backend:** Supabase (Postgres, Auth, Edge Functions).
- **Nightly job:** generate D+7 boards, solve for par and store them.
- **Data model:**

```
days(id, puzzle_no, date, seed, chicken, bales_json, par)
plays(id, user_id, day_id, moves_json, fences, undos, result, time_ms, verified)
leagues(id, tier, week, members[])
flocks(id, name, invite_code)
flock_members(flock_id, user_id)
henhouse(user_id, chicken, best_egg)
```

---

## 11. MVP checklist

- [ ] Engine: board, BFS, the 5 runaway rules and win/lose, deterministic and unit tested
- [ ] Generator and par solver, plus the nightly job
- [ ] Daily play with undo, the egg rating, share text and streak
- [ ] Server-side replay validation
- [ ] Daily leaderboard, private flocks, then weekly leagues
- [ ] All illustrations and motion as specified, plus night mode and reduced motion
