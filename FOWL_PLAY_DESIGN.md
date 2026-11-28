# Fowl Play: Design Bible (v0.2)

> The spec (`FOWL_PLAY_SPEC.md`) says **what the game does**. This bible says **how it must feel and look**. When they disagree on behaviour, the spec wins. On look and feel, this bible wins over everything, including the v0.1 design-system page.

---

## 0. The bar

Fowl Play should feel like a **picture-book diorama you could pick up off the table**. Every click lands with weight. The chicken is a character, not a token. Somebody seeing it over your shoulder should say "what is *that*?" within three seconds.

Four pillars. Every feature, pixel and sound gets checked against them.

1. **Read her mind.** It's a deduction game. The chicken's rule is hidden, but every decision she makes leaves evidence on screen. You never lose to luck. You lose because you misread her, and the replay proves it.
2. **Every click is a *thock*.** Placing a fence is the core verb, done ~8 times a day. It must be the most satisfying interaction in the game: anticipation, impact, dust, sound, a tiny camera nudge.
3. **A diorama, not a grid.** The board is a raised turf island with soil sides, upright props and real depth. The scene behind it breathes: clouds drift, a windmill turns, the sky changes with the weekday.
4. **One minute, one story.** A daily run takes 1–3 minutes and ends with a shareable story: which chicken, how many fences, whether you *called her rule* before the end.

---

## 1. The core loop, made fair

### 1.1 Turn rhythm

```
hover → ghost fence wobbles in place
click → fence drops (thock) → 120 ms beat → chicken reacts
       ├─ no tie:   she hops straight away
       └─ tie:      she HESITATES (see 1.2), then hops
       └─ enclosed: she sits, looks around, settles into the nest → Cooped
       └─ edge:     she flaps up and out → Flew the coop
```

Total turn time: about 650 ms without hesitation and about 1,100 ms with it. Input is locked during the chicken's reaction. Clicking during the reaction **queues** one fence: it shows as a ghost with a pulsing outline and drops the moment she lands. Fast players should never feel slowed down.

### 1.2 The hesitation tell: the heart of the game

Ties are where a runaway's personality lives (spec §3). So **ties must be visible**. Whenever she has more than one equally good hop:

- Small **"?" dust puffs** pop on every tied cell (140 ms stagger, scale 0 → 1 with overshoot).
- She **swivels her head** toward each tied cell in turn (120 ms per look).
- She commits and hops to the cell her secret rule picks. The puffs on the other cells pop away.
- The **Field Notes** panel logs it in handwriting: *"Hop 3 · torn between 3 · went NW ↖"*.

This turns the hidden rule into readable evidence. A sharp player sees "every time she's torn she goes left", and that's the moment the game clicks.

### 1.3 Calling it (the profiler bonus)

At any point during a run, the player can open **"Call it"** in the Field Notes. It's a choice of 4 plain-language rules (the true one and 3 decoys from the same family). You get **one call per run**, and it locks once made.

- A correct call earns a **feather** 🪶 on the result card and in the share text, plus progress toward the *Mind reader* ribbon.
- A wrong call costs nothing except bragging rights.
- The rule is revealed at the end either way, on the wanted poster or the ribbon card.

### 1.4 Tension, without cheating

The chicken's distance to the open field can always be worked out from the board, so the game is allowed to *show emotion* about it:

| Her distance to the field | What you see and hear |
|---|---|
| 4+ | Idle bob. Ambient birds. Calm. |
| 3 | Her bob speeds up by 1.4×. |
| 2 | **Panic.** She crouches, her wings twitch, the occasional feather drifts off, the sky warms 8% toward orange, and a ticking hi-hat joins the ambience. |
| 1 | She **leans** toward the field. Her tail feathers fluff up. One last chance. |

### 1.5 Mistakes you can learn from

- **Undo (3 per daily run, +1 fence each)** rewinds one full turn. The fence pops back up into the air and dissolves, and the chicken *moonwalks* back along her footprints.
- **Undo after an escape** is allowed while you still have undos. A lasso swings in from the left, catches her mid-flight and drags her back. Slapstick, not punishment.
- **Watch the farmer** on the result screen replays the solver's best solution on your board at 1.5× speed, with numbered fences. It teaches through showing.
- **Your replay** plays back your own run, including the hesitation tells you may have missed.

---

## 2. The cast (one runaway per weekday)

All seven share one base drawing (white egg-shaped body, red comb and wattle, orange beak and legs, dot eye with a catchlight, **facing right**) plus **one signature accessory** and **one behavioural tell** in the animation.

| Day | Runaway | Accessory | Visible tell (animation) | Sky |
|---|---|---|---|---|
| Mon | **Clucky**, the coward | sweat drop | after each hop she glances back at your **last fence**, and the sweat drop wobbles | Dawn |
| Tue | **Dottie**, the daydreamer | thought cloud | the cloud drifts a little to the **left** before each hop | Morning |
| Wed | **Pip**, the sprinter | red headband | **speed lines** and a crouch on the turn before a double hop | Noon |
| Thu | **Henrietta**, the show-off | sunglasses | preens toward the **barn**, which always stands on the west (left) of the scene | Afternoon |
| Fri | **Gerty**, the glutton | gingham bib | stares at **corn** and drools a tiny bead. When she eats, she sits and munches for a turn (crumbs fly) | Golden hour |
| Sat | **Nugget**, the jumper | aviator goggles | eyes the fences and does practice flaps. Her single **jump** over a fence is a big hang-time arc with a feather trail | Sunset |
| Sun | **Big Earl**, the rooster (boss) | green and orange tail, huge comb | **crows** at the start of each turn, with lightning in the storm sky. No tell. He's just smart. | Storm |

The boss gets the full treatment. On Sundays the scene is a storm: slate sky, rain streaks, a lightning flash on each of Earl's hops, and the barn lights on. His cast card is the inverted ink card from v0.1.

**Personality lines.** Each runaway has 6 to 8 one-liners for idle bark bubbles (every ~9 s of player inaction, max 1 visible) and for the result screens. Clucky: *"Is that a FENCE?"* Henrietta: *"The barn side is my good side."* Earl: *"Two moves ahead, farmer."* Keep them short, cheeky and never mean.

---

## 3. Art direction: "turf island at golden hour"

### 3.1 The board as a diorama

- **Projection:** a top-down view with a gentle tilt. Hex **top faces are squashed vertically to about 88%**.
- **One flat turf slab** (revised after playtest feedback: per-tile skirts read as messy terraces). The playfield is flush. Interior hexes have no skirts, only a fine bevel: a 1 px highlight at the top edge and a 1 px shade at the bottom.
- **Depth lives only at the island's outer edge:** a thick soil cliff with layered strata (topsoil, clay, pebbles, roots and a buried bone), a turf overhang lip, and the contact shadow. Clarity of the cells beats depth effects every time.
- **Draw order:** props are drawn row by row, back (north) to front (south).
- **Island floats** over the scene's meadow on a large soft contact shadow (ellipse, 18% ink, blurred).
- **Tiles:** grass in three greens (`#86C266`, `#7DBB5E`, `#8FC86F`), with ~28% carrying a tuft. The outer ring is lighter field green `#A9D884` with wildflowers (white, pink `#F7A1B5`, yellow `#FFD76A`). It sits **3 px lower** than the inner island, a step down into freedom.
- **Props stand upright.** They are never squashed. Fences, hay bales, corn, the nest and the chicken are anchored at the hex centre and drawn with the row, so a bale in front correctly hides the chicken's legs.
- **Hover:** the hovered tile **lifts 4 px** (exposing more skirt) with a white dashed outline. The ghost fence floats 6 px above it at 45% opacity with a slow ±3° wobble.
- **Illegal hover** (bale, fence, the chicken's own cell): no lift, the cursor becomes `not-allowed`, and a tiny red ✕ appears.
- **Keyboard cursor:** a thick straw-yellow hex ring with a soft pulse.

### 3.2 Props

- **Fence:** two posts with pointed tops and two rails, wood `#9A6236` / `#B57A47` with a `#5C3618` outline, 3 grain strokes, and a contact shadow. It's 10% bigger than in v0.1.
- **Hay bale:** a rounded block, straw `#F4C24D`, two `#C9762A` binding bands, straw-stroke texture. It's **taller** than a fence (it reads as "too tall to jump", which matters for Nugget).
- **Corn:** a single cob leaning on a husk, `#FFD24D` kernels in a grid of dots and `#8DBB4E` husk leaves. It sways gently.
- **Nest:** a woven straw ring. The egg pops in from behind the chicken.
- **Footprints:** three-toed prints in `#8A5A1E`, fading over the last 3 hops.

### 3.3 The scene (parallax diorama)

Layers from back to front. Each layer drifts with the mouse: up to ±2, 4, 6 or 8 px by depth, and 0 under reduced motion.

1. **Sky** gradient by weekday (table below), plus the sun or moon with a halo.
2. **Clouds:** 3 to 5 puffy ink-outlined clouds drifting at 60 to 120 s per screen width.
3. **Far hills** in a desaturated meadow tone.
4. **Farm:** the red barn (white X door, a hay loft), a silo, a **windmill** turning at 8 s per revolution, and a weather vane. The barn is always **west** (left).
5. **Fence line and near hills.**
6. **The turf island** (the board).
7. **Foreground:** grass blades and a flower or two at the bottom corners, slightly blurred.

**Occasional life:** a bird crosses every 20 to 40 s, and a butterfly lands on a field flower once per run.

| Day | Sky top → bottom | Light |
|---|---|---|
| Mon, dawn | `#F6B7A8 → #FFE8C9` | low pink sun, left |
| Tue, morning | `#BFE3F2 → #FFF3D9` | fresh, high clouds |
| Wed, noon | `#9ED2F0 → #EAF7FF` | sun overhead, short shadows |
| Thu, afternoon | `#FFE6B3 → #FFF3D9` | the v0.1 sky |
| Fri, golden hour | `#FFC979 → #FFE6B3` | long warm shadows |
| Sat, sunset | `#F59A7A → #FFD39A` | purple far hills `#B88AA8` |
| Sun, storm | `#5B6478 → #9AA3B5` | rain, lightning, barn windows lit `#FFD76A` |
| **Night mode** (any day) | `#18203A → #222C4D` | moon, stars, **fireflies** over the meadow, a lit barn window |

**Result skies** (v0.1, kept): Cooped is a golden `#FFE08A → #FFF3D9` with slowly rotating god-rays behind the egg. Flew the coop is a pale empty `#B9D7F0 → #E9F2F8` with the clouds pushed away.

### 3.4 Materials of the interface

The UI is made of **farm stuff**, not flat panels.

- **The HUD plank:** a wooden plank (wood grain from an SVG pattern, two nail heads) holding the counters. The counters are **flip-digits** in DM Mono on cream tiles.
- **Field Notes:** a sheet of lined notepaper with a strip of masking tape at the top, slightly rotated (−1.2°), written in **Patrick Hand**. Each new entry *writes itself in*, character by character over 250 ms.
- **The result card when cooped:** a **blue-ribbon rosette** pinned to a wooden board, with "CAUGHT!" in Fredoka 700 on the ribbon tails and the rule revealed on a paper tag.
- **The result card when she escaped:** a **WANTED poster** (aged paper `#F3E2BE`, torn corners, two nails). It has her portrait, "WANTED: for flying the coop" and "Last seen: heading NW", with the rule revealed as *"Known habit: …"*.
- **Buttons:** v0.1 chunky buttons (radius 16, 5 px solid base, lift on hover and drop on press). The primary is barn red, the secondary straw, the tertiary wood, and ghost is cream.
- **Chips:** pills. The weekday chip is a little **rosette**.
- **Toasts:** a dark ink pill with the chicken's head poking in from the left edge.

### 3.5 Colour tokens (extending v0.1)

```css
/* v0.1, unchanged */
--meadow:#86C266; --field:#A9D884; --grass-line:#5E9B45;
--barn:#D9472B; --barn-2:#B5361F; --straw:#F4C24D; --straw-2:#E2A92B;
--wood:#9A6236; --wood-2:#7A4A27; --beak:#F39A1E;
--sky:#FFF3D9; --sky-2:#FFE6B3; --cream:#FFFAEE; --ink:#2E2418;
/* new in v0.2 */
--soil:#8A5A32; --soil-2:#6E4425; --soil-3:#5A361C;  /* turf skirts and strata */
--field-soil:#9C7A4A;                                /* outer-ring skirt */
--paper:#FFFDF4; --paper-line:#C9DDF0; --tape:#F3E3A6cc;  /* Field Notes */
--poster:#F3E2BE; --poster-ink:#4A2E14;              /* WANTED poster */
--ribbon:#2F6FD1; --ribbon-2:#1F4E99;                /* blue-ribbon rosette */
--gold:#FFD24D; --gold-2:#C99A2B;                    /* golden egg, rays */
--danger:#E8572F;                                    /* panic tint only */
```

Night mode follows v0.1: the sky goes to `#18203A / #222C4D`, cards to `#262E4C` and text to `#FFF3DF`, while barn, straw and meadow stay the same. Paper and posters stay warm paper in night mode, under a 10% indigo multiply.

### 3.6 Type

| Role | Font | Use |
|---|---|---|
| Display | **Fredoka** 600 to 700 | the logo (up to 116 px), screen titles at 48, result titles at 40 |
| Body | **Nunito** 400 to 800, 16 px | everything else |
| Counts | **DM Mono** 500 | flip-digits, coop no., par |
| Notes | **Patrick Hand** 400, 18 px | Field Notes, poster habit lines, bark bubbles |

Use sentence case everywhere. Copy is short, cheeky and warm.

### 3.7 Illustration rules (kept from v0.1 and tightened)

- Every object has a **2 px soil-ink outline** (`#2E2418`, never pure black), flat fills and at most one highlight.
- **Gradients are only allowed in skies, god-rays and the contact shadow.**
- Line joins are round. Nothing is perfectly symmetrical: give every prop a ±2° jitter, seeded by its cell.
- The chicken is the same drawing everywhere: on the board, in portraits, the logo, toasts, posters and favicons.

---

## 4. Motion (frame-accurate)

All motion goes through one tween engine with named easings. Under **reduced motion**, every duration becomes 0 except fades (120 ms), and there is no bob, parallax, particles, camera shake or confetti.

| Moment | Choreography |
|---|---|
| **Idle** | a 2.4 s ease-in-out bob (−4 px, −3°), plus a blink every 2.5 to 5 s (an 80 ms eyelid) |
| **Ghost fence** | 45% opacity, floats 6 px up, ±3° wobble over 1.6 s |
| **Fence drop** | it falls 40 px over 140 ms (ease-in quad), squashes to 92%/108% for 60 ms, then springs back over 120 ms (ease-out-back). Dust is 6 to 8 particles in a radial burst over 400 ms. Tufts on the neighbouring tiles sway once. **Camera nudge:** 2 px down, back within 100 ms. Sound: *thock*. |
| **Hesitation** | "?" puffs pop on the tied cells (staggered 140 ms), the head swivels (120 ms per look), then she commits |
| **Hop** | anticipation crouch 70 ms (squash 110/88), arc 240 ms (12 px apex, ease-out then ease-in), land squash 90 ms (115/85), settle 80 ms. Her shadow shrinks to 60% at the apex. A footprint is left behind. |
| **Double hop (Pip)** | two hops chained with a 40 ms gap, speed lines on the second one |
| **Jump (Nugget)** | crouch 110 ms, a 420 ms arc with a 34 px apex and **wings out (the flap pose)**, a feather trail of 3 particles, and a heavy landing squash |
| **Eating (Gerty)** | she lowers her head, pecks 3 times (90 ms each) and crumbs fly. The corn shrinks to nothing. |
| **Cooped** | she looks left and right (2 × 160 ms), then sits: the nest weaves in under her (scale 0 → 1, 300 ms), her eyes close (pose nest), she wiggles, and the **egg pops out** behind her (spring, 420 ms). The camera eases 8% toward her. Confetti is 40 feathers and straw bits falling over 2.4 s. If the egg is golden, god-rays fade in behind it. |
| **Flew the coop** | wings out, a 700 ms arc up and out the nearest edge, 3 feathers falling, and the camera follows 12 px. The sky crossfades to pale blue over 900 ms. |
| **Undo** | the fence lifts 30 px and fades (180 ms), and the chicken hops back in reverse (footprints dissolve). Undoing after an escape brings in the **lasso**: a rope arcs in from the left over 400 ms and she is dragged back to her last cell, ruffled. |
| **Screen transitions** | the current screen slides 24 px and fades, and the next one rises in with a 20 ms per-element stagger. The board itself never cuts: it moves between screens. |
| **Flip-digits** | each change flips the digit card over 160 ms |
| **Result card** | the rosette or poster swings in on its nail (a damped pendulum, 3 swings over 900 ms) |

---

## 5. Sound (synthesised, no audio files)

Everything is generated with WebAudio. Sound is **off by default**, with a toggle in the header (a speaker drawn as a little megaphone). There are separate *sound effects* and *ambience* sliders in Settings.

| Sound | Recipe |
|---|---|
| **thock** | a 30 ms burst of band-passed noise (~900 Hz) plus a sine dropping 180 → 90 Hz over 90 ms. Pitch is randomised ±4%. |
| **cluck** | 2 or 3 short FM blips (carrier ~520 Hz, modulator ×1.5), 50 ms each, with descending pitch |
| **hesitate** | a rising "hmm?" from a sine glide 300 → 420 Hz over 180 ms, very quiet |
| **hop** | a soft click |
| **flutter** | 5 bursts of high-passed noise at 40 ms intervals |
| **egg pop** | a sine glide 400 → 900 Hz plus a small pluck |
| **win jingle** | a 4-note plucked (Karplus–Strong) banjo lick on a major arpeggio. A golden egg adds a fifth note and a sparkle. |
| **escape** | a descending slide-whistle (sine 900 → 300 Hz over 500 ms) |
| **crow (Earl)** | an FM sweep with a vibrato tail |
| **ambience** | a wind bed (brown noise, low-passed) plus random bird chirps (FM, every 3 to 8 s). Panic adds a ticking hi-hat. Storm adds rain noise and thunder rumbles. |

---

## 6. Screens

The board is the **constant stage**. Screens are scenes in front of the same farm.

1. **Coop school** (first launch only, skippable). Three tiny 7×7 lessons on the same farm. (a) "Drop a fence. She hops." (b) "Fence her in before she reaches the flowers." (c) "When she's torn, she hesitates. Watch where she goes." Each lesson takes about 20 seconds, and the third one ends with a scripted Call it.
2. **Today** (home). The scene fills the screen and the board is a live preview with today's runaway idling in the centre. A left column holds the **Coop No.** in mono, the weekday rosette, the runaway's name and portrait (her rule hidden), stats tiles (par, streak, best egg), the primary button **Catch her** and secondary buttons **Practice** and **Build a trap**. The top nav has Henhouse, Egg carton, Stats, Settings and the sound toggle.
3. **In play.** On the left: the **HUD plank** (fences / par / undos as flip-digits), the **Field Notes** (hop log with hesitation entries, a hint line, and the **Call it** button), and Undo · Z. On the right: the diorama board. The runaway's name tag hangs from the top of the board.
4. **Cooped.** The golden sky, the rosette card (egg rating, fences vs par, the feather if called, the rule revealed), and the buttons **Share**, **Watch the farmer**, **Your replay** and **Practice**.
5. **Flew the coop.** The blue sky and the WANTED poster (cracked egg, the rule as a "Known habit"), with the buttons **Share**, **Watch the farmer**, **Rematch (practice)** and **Egg carton**.
6. **Henhouse.** A wooden shelf of 7 **nesting boxes**. A runaway you haven't met is a silhouette with "?". Once met, she's in colour. Once cooped under par, she gets a **golden frame**. Each box shows her best egg, times cooped, whether you've called her rule, and (once she's revealed) her rule on a tag.
7. **Egg carton** (the archive). Every week since launch is an **egg carton** with 7 cups, Monday to Sunday. Each cup holds the egg you earned (golden, brown, white or cracked), is empty if you didn't play, or has a small "?" if the day is still to come. Click a past cup to play it as practice. Practice results show in a lighter style and never touch the streak.
8. **Stats.** The streak (a little rooster on a weather vane that crows at 7, 30 and 100), eggs per kind drawn as **stacks of eggs**, the call-it accuracy, and the **ribbons** wall (achievements).
9. **Build a trap** (duel). An edit mode on the same diorama: click to cycle a cell through grass → bale → corn → grass, and pick a runaway from the cast strip. **Test it** runs the farmer (the solver) and shows the par, or "unsolvable" or "too easy". **Share trap** copies a link. Your friend plays it and gets a result card showing their fences vs your par, plus "Trap holds!" or "Trap broken!".
10. **How to play** (revised after playtest feedback). A **"How to play" button** is always visible: a "?" in the top nav and on the play screen. It opens a modal with 4 illustrated steps:
    1. Drop a fence.
    2. She hops toward the field.
    3. When she hesitates (?), her secret rule shows.
    4. Trap her, so she can't reach the flowery edge.

    The play screen also always shows a **one-line quick instruction** under the board: *"Click grass to drop a fence. She hops after every fence. Trap her before she reaches the flowers!"* It shrinks to a small "?" after your first win.
11. **Settings.** Sound effects and ambience, theme (auto, day or night), reduced motion (auto, on or off), cell coordinates (off or on), high-contrast outlines, replay Coop school, and reset data (with a confirmation).

**Leaderboards** stay a v0.3 feature that needs the backend kit (spec §10). The nav shows no fake rankings in the meantime.

---

## 7. Ribbons (achievements)

These are small rosettes in different colours. There are 14 at launch:

*First catch* · *Golden egg* · *Beat the farmer* (fewer fences than the solver) · *Mind reader* (5 correct calls) · *Profiler* (all 7 rules called) · *Full henhouse* (all 7 cooped) · *Gold standard* (all 7 under par) · *Week in the carton* (7 days in a row) · *Month of eggs* (30-day streak) · *No take-backs* (a golden egg with 0 undos) · *Storm chaser* (coop Big Earl) · *Corn trap* (coop Gerty while she's munching) · *Grounded* (coop Nugget before she uses her jump) · *Trap setter* (share a trap)

---

## 8. Accessibility and inclusivity

- **Keyboard:** arrow keys move a hex cursor (with odd-r aware up and down), Enter or Space drops a fence, Z undoes, C opens Call it, Esc opens the menu, and M toggles sound.
- **Screen reader:** each turn is announced through an `aria-live` region, for example: *"Fence on E7. Dottie hesitated between 2 cells and hopped north-west to E6. She is 3 hops from the field."* Cells can be named with coordinates (columns A–K, rows 1–11).
- **Colour is never the only signal.** The eggs have distinct shapes or marks: golden has a star, brown has speckles, white is plain and cracked has a zigzag. In high-contrast mode, hex outlines go to 2.5 px.
- **Reduced motion** follows the operating system by default and can be overridden.
- **Touch:** the first tap shows the ghost fence and a second tap on the same cell confirms. The layout stacks below 900 px wide and the board fits the width.

---

## 8b. Wow moments (the shots people screen-record)

These sequences are **mandatory**. Each one is designed to be the moment someone sends the game to a friend.

1. **The cold open** (the first load of each day, about 2.2 s, skippable). The sky fades up from the weekday's dawn colour. The **Fowl Play** logo drops in letter by letter (staggered 50 ms, ease-out-back, and the "o" is an egg that wobbles). The turf island **rises from below** with tiles popping in a spiral wave from the centre outwards (12 ms per tile, each tile overshooting 6 px). Hay bales thump down one by one (a mini *thock* each, with dust).
2. **The barn-door reveal.** Today's runaway is hidden behind the closed red **barn doors** (the white X) on the Today screen. Hovering makes the doors rattle. Clicking **Catch her** swings the doors open in 3D (`rotateY`, 500 ms), and she bursts out in a cloud of feathers. A **name banner** unfurls ("DOTTIE · the daydreamer"), she lands in the centre cell with a squash, and the HUD plank slides in from the left on rope.
3. **The persistent stage.** The board never cuts between screens. Going from Today → Play → Result, the same island **glides and scales** (FLIP animation, 600 ms spring) into its new place while panels slide around it.
4. **Living HUD.** The counters are flip-digits. The par tile **shakes and turns red** when your fences reach par. The undo button is a wooden lever that physically pulls. Field Notes entries write themselves in.
5. **The result swing.** The rosette or WANTED poster **swings in on its nail** (a damped pendulum), and the egg **cracks open** or **gleams**. The stats count up with ticking digits. The streak rooster crows and the number rolls up by one.
6. **Egg carton.** The cartons **open their lids** in sequence when the screen loads, and the eggs settle into their cups with tiny bounces.
7. **Henhouse.** The nesting boxes light up one by one. Hovering a runaway makes her pop her head out and do her tell.
8. **Ribbon unlock.** A rosette spins in from the top right with a shine sweep, a toast and the *ribbon* sound.
9. **Micro-interactions everywhere.** Buttons press down onto their base. Chips wiggle on hover. Cursors are custom (a wooden mallet over the board, a pointing glove elsewhere). Scrollbars are themed. Focus rings are a straw-yellow dashed hex outline.

Every one of these also needs a reduced-motion version: an instant state plus a 120 ms fade.

---

## 9. What "brutal" means for review (the definition of done for the look)

A build passes the design review only if **all** of these hold:

- [ ] A screenshot of the play screen could be a mobile-game store hero image without retouching.
- [ ] The fence drop has anticipation, impact, particles, sound and a camera nudge, and it feels good on the 50th click.
- [ ] Hesitation is unmistakable: someone who has never played can point at the "?" puffs and say "she couldn't decide".
- [ ] The board has visible depth: soil skirts, a lower outer ring, upright props and a contact shadow.
- [ ] Each weekday looks different at a glance (sky, accessory, tell).
- [ ] The cooped and escaped sequences each run at least 2 s, are fully choreographed and are skippable with a click.
- [ ] There is no default browser styling anywhere: scrollbars, focus rings, range sliders and checkboxes are all themed.
- [ ] Night mode and reduced motion both look intentional, not broken.
