# Ashwright

A die–learn–repeat action roguelite for the browser (touch-first). You are an ember wearing a hull of scrap; when it breaks you drift home to the forge, and whatever you smelted into the ledger stays there.

**Build 0.3** — two strata (The Slagfields then The Cinder Vats) with the Lift descending only as deep as you have been, route forks you pick with two doors, a mid-run Ashwalk, a boss (The Slagheart), the full meta loop, and a content base of 8 weapons / 6 skills / 13 masks / 22 blueprints. No build step, no dependencies, no assets: open `index.html` or serve the folder.

**Pick the project up cold?** Read `PLAN.md` — current state, repo map, how to add content, and the ordered roadmap.

## The loop

```
Forge (walk around: Lift, Anvil, Ledger, Quench, Kiln, Ember-Sight; wall rack = what you keep, coal heap = cinders banked)
  → Lift (pick the Depth the Lift has reached, Heat, weapon + skill) → Descend → the lift drops
  → Ashwalk "The Threshold" (walkable: mend, take one of three Masks off its plinth, walk out the right door)
  → a stratum of 6 rooms picked column by column (start, fork, elite or open way, fork, chest or open way,
       exit — or the boss arena in the deepest stratum) with urns / shrines / spikes / chests
       forks: two doors, stand at one and STRIKE (each plate says what it promises)
  → a non-final stratum ends at the mid-run Ashwalk (mends, one more Mask if you wear fewer than three,
       right door goes down a stratum) — nothing banks there
  → the final stratum ends at the boss, then Ashwalk "The Ashwalk" (walkable: walk home with cinders banked,
       deliver the carried blueprint, open the Swift vault (this last floor crossed in 2:30 or under) and the Unbroken vault (no hits)
       by walking into them — each spills a 1-of-3 gear choice on the floor; Whetstone: STRIKE to temper
       with sparks; the right door returns to the Forge)
  → Return to the Forge; the anvil holds your papers — lay one on it and STRIKE ×3 to smelt it onto the rack
  (or die anywhere → ember goes home → recap → "Drill it in the Quench")
```

### What survives death

| Thing | Survives? |
|---|---|
| Cinders (currency) | Only if banked at an Ashwalk |
| Carried blueprint | Only if delivered to an Ashwalk (then it waits at the Anvil until smelted) |
| Smelted blueprints → gear/masks in the pool | Yes |
| Ledger (enemy knowledge, kills, deaths, which attacks you have *seen*) | Yes |
| Quench (drill any enemy you have killed) | Yes |
| Masks, weapons, sparks, whetstone tempers, health | No — run only |

### The Forge's six stations

Each station's sheet is drawn as its own artifact rather than a menu — DOM + CSS (steel, planks, parchment, glass, fire) plus small canvases painted by `paintThumbs()` in `ui.js` using `G.drawGear`, `G.drawRackStrip` and `G.portrait` from `game.js` (the enemy portraits reuse the real in-game `drawEnemyShape`, so the journal and tank show the actual creatures).

| Station | On screen | What you do there |
|---|---|---|
| The Lift | a steel cage panel: hazard strip, brass plate, odometer counters (runs, best time, cinders, heat), floor lamps for the whole descent generated from `ROOM_COUNT` (Threshold, rooms 1..N, Ashwalk; the middle rooms are marked as fights), weapon/skill cards with gear icons and real numbers from `data.js`, and a glowing **Pull the lever** button | pick the weapon + skill you carry down (from what you have smelted) and pull the lever to descend |
| The Anvil | a plank workbench: the rack rail (only gear you keep or have a blueprint for hangs on it — see the rack note below), cinders counter, delivered blueprints as cream papers with a seal icon, cost and a red ink stamp **Lay on the anvil** (or "N more cinders needed"), and what is already hung by kind. Reads "On the rack N · N papers on the bench", never a pool total | stamp a paper → it lies on the anvil in the Forge → STRIKE ×3 to smelt |
| The Ledger | an open journal: left page = pages written / kills / blows witnessed (no denominators) and a grid of enemy tiles with ink-wash portraits and kill counts — one unnamed dashed "not yet written" tile while there is anything left to meet; right page = the selected entry: big portrait, lore, and every witnessed blow with its tell and wind-up time | tap a tile to turn to that entry |
| The Quench | a glass tank: teal water, waterline, rising bubbles, the selected creature submerged in it, a readout of its kills / deaths / drills and the tells the Ledger has written, and a red valve handwheel **Release it**; specimen tags underneath switch the tank (elites and the boss are tagged `elite` / `boss` and can be drilled too) | pick a specimen, turn the valve to drill it |
| The Kiln | a squat brick oven between the Quench and the Ember-Sight (it only stands there once the Ironbound has been killed): dome, iron door, fire behind it, a pip per tier | stoke the fire with banked cinders — five tiers, each raising the odds gear offered to you comes out tempered (a tempered weapon deals +30% for the run, a tempered boon gives twice as much) |
| The Ember-Sight | a standing brazier with animated flames and drifting embers beside smokey vision cards (gear seal, blueprint name, effect, carrier and cost). It never says how many blueprints exist: its sight grows with the Ledger — **one** vision while the fire is still learning (carrier unnamed: "Something down there is carrying it"), **two** once half the creatures are written, **three** once all of them are, and it only names a carrier you have actually met. With nothing owed it just says "Nothing is owed" | **Turn the brazier** re-rolls the visions |

In the Forge room itself: the hanging signs show live state when you stand at a station (papers on the bench / pages written / things to drill / debts unpaid / runs and best time), the wall rack plate reads `WHAT YOU KEEP n` and **only gear you keep (lit) or have a blueprint for (dim) hangs on it** — one fixed slot per catalog item, so the wall fills in as you find things and new content can be added to `data.js` without any count needing to change. The coal heap plate reads `CINDERS n`, and the bottom hint names the station you are standing at.

**No pool totals anywhere** (owner rule — more things to find and carry will keep being added). The player is never told how many blueprints, items or creatures exist: the Anvil counts only what is on the rack and on the bench, the Ember-Sight shows debts without counting them, the Ledger counts pages written and blows witnessed with no denominator and keeps un-met creatures as one unnamed tile, the rack hangs only what you know, and the Lift's lamps and the room plan follow `ROOM_COUNT`. A new blueprint, enemy, gear item or room count is just an edit to `data.js`.

### Enemies and the shared tell vocabulary

Every enemy telegraphs with the same language, so learning one teaches you all:

- **white glint / sweep arc** — a melee swing is coming
- **amber orb** — a ranged shot is coming
- **ground ring / lane** — where the area blow or dash will land
- at the peak of the wind-up every tell flashes **red**: the hit is live

| Enemy | Attacks | Note |
|---|---|---|
| Scrapwalker | Heave, Low Sweep | never interrupts its own wind-up |
| Slagspitter | Spit (2 orbs) | keeps its distance |
| Cinder Hound | Lunge | pauses, then crosses the lane |
| The Ironbound (elite) | Slam (ring, 122px), Double Cleave, Charge | poise — cannot be staggered; drops a guaranteed blueprint + 4 cinders |
| Tarspitter (Vats) | Scald Lob (1 heavy orb) | keeps further back, lobs slower and harder |
| Vat Brute (Vats) | Crusher, Quake (ring, 108px) | poise. The Vats' elite is an Ironbound or a Vat Brute **standing as the elite**: bigger (1.15×), 220 hp, its own orange bar, and it pays out like an elite (3 cinders, guaranteed blueprint, Coal) |
| The Slagheart (boss, Vats) | Sluice Slam (ring 152px), Scald Volley (3 orbs), Boil Rush, Wide Sweep | poise; three phases by hp (wind-ups and cooldowns tighten), always leaves a blueprint + a Coal; drops the boss bar |

### Build layer (0.1)

2 weapons max (tap the weapon chip to swap) or one worn elite hull, 1 skill, up to 3 Masks (one off the plinths at each Ashwalk you pass — two floors give two today, and the third arrives with a third floor). Starting weapon and starting skill are both chosen at the Lift from what you have smelted. Masks are rules, not numbers.

- **Weapons (8):** Cleaver (starter) · Hook · Hatchet (thrown) · Pit Mace · Twinfang · Slag Flail (hits behind you) · Slag Pike (long reach) · Emberbow (flat, fast arrows)
- **Skills (6):** Bellows (starter) · Kiln Toss · Sparkfall (burst around you) · Ember Dash (invulnerable dash that wounds) · Kiln Ward (3 s of glancing blows) · Slag Totem (spits embers for 6 s)
- **Masks (13):** Cinder Trail, Gleaner, Slagskin (starters) · Afterburn, Long Arm, Feast, Quick Bellows · Light Step, Hunter's Mark, Deep Bank, Thorns, Glass Hull, Swift Roll
- **Blueprints (22):** one for every weapon, skill and mask that is not a starter. Found on enemies in the deep, carried out one at a time, delivered at an Ashwalk, smelted at the Anvil with cinders.

## Controls

- **Touch**: left thumb = dynamic stick (push up to hop, pull down to drop through a platform). Right thumb = STRIKE (hold to repeat), ROLL (i-frames), SKILL.
- **Orientation**: the game is always sideways. On a rotation-locked phone the whole app is rotated 90° in CSS so it fills the screen with no need to unlock anything (the notch lands on one side — hold it either way).
- **Keyboard**: A/D move, W or Space jump, S drop, J strike, K roll, L skill, E/Enter use station, Q swap weapon, Esc menu.
- In the forge, walk to a station and tap it (or press STRIKE). With a blueprint on the anvil, STRIKE is the hammer (3 blows, ROLL puts it back).
- In the Threshold, stand at a mask plinth and press STRIKE to take that mask. In a room or the Ashwalk, a floor reward is taken the same way: stand at it, STRIKE, and its siblings vanish.

Landscape only; portrait shows a "turn your phone sideways" card.

## Files

| File | What's in it |
|---|---|
| `index.html`, `style.css` | canvas + DOM HUD/sheets/touch controls |
| `js/core.js` | seeded RNG, save/load, palette-free utilities, synthesised SFX (WebAudio, off by default), input state |
| `js/data.js` | **all balance and content**: weapons, skills, masks, blueprints, enemies + attacks, room tiles (32×10 ASCII), station text |
| `js/gen.js` | per-stratum plan → picks hand-made room tiles for each purpose → assigns enemy types to anchors |
| `js/game.js` | player state machine, collisions, enemies, projectiles, pickups, fire, rooms and their objects (urns/shrines/spikes), forge (+ smelt-on-the-anvil, wall rack, coal heap), the lift ride, the walkable Ashwalk, quench, death, drawing |
| `js/ui.js` | touch stick + buttons, keyboard, HUD, sheets (forge stations, Ledger, Quench, Ember-Sight, recap, menu, intro), layout (normal landscape vs rotated) |
| `PLAN.md` | state, repo map, content recipes, ordered roadmap, open questions |

### Editing content

- **Rooms**: ASCII rows in `js/data.js` (`tiles`), each tagged with its `stratum` (`slag` by default, `vats` for The Cinder Vats). `#` solid, `=` one-way platform, `p` player start, `e` enemy anchor, `E` elite anchor, `B` boss anchor, `c` chest, `x` exit, `v`/`u` the two doors of a fork (stand at one and press STRIKE), `o` breakable urn (drops cinders/a spark), `s` warm shrine (touch it for one boon of two), `^` floor spikes (8 damage). 32 cols × 10 rows, rows 8–9 are ground. Keep the 10-row / 32-wide shape; `padEnd` fills trailing dots. Rooms are 1280 px wide against a ~600–740 px view, so the camera can keep the player centred. The Ashwalk rooms (threshold / mid-run / exit) are built in code (`ashGrid` in `game.js`), not from tiles. A stratum's rooms are laid out by `gen.planCols` as `[start] [fork] [elite|combat] [fork] [chest|combat] [exit|boss]` (one room per column whatever the choice), and `D.strata` holds each stratum's name, enemy pool, elites and boss.
- **Strata**: `D.strata` in `js/data.js`; `meta.depth` is how deep the Lift may go. Add a third stratum = one more entry + its tiles.
- **Numbers**: enemy HP/speeds/damage live in `js/data.js` → `enemies`. Cinder/spark drop rates are per enemy. Vault pay and the Swift bell are `VAULT_CINDERS` and `SWIFT_BELL`.
- **Save**: `localStorage['ashwright_save_v1']`. Menu → Reset all progress wipes it.

## Look (calibrated against real Dead Cells frames, 2026-12-24)

- **Value structure is the whole trick**: the distance is *bright, hazy and cool* (blue-grey towers, lit arched windows, fog band) and the play field is *dark and detailed* (slate brick, ember-lit top lips, warm timber platforms). If the background gets dark, the game reads as "barebones" no matter how much stuff is in it.
- **The hero is the only saturated red-orange thing in the frame**: crimson coat, bone plates, ember head with bloom + a cold rim light. Enemies are mid-slate bodies with a per-type accent glow (scrap = bone, spitter = acid lime, hound = ember orange, Ironbound = molten orange) and a pale rim so they never sink into the wall.
- Layers, back to front: far towers (parallax .72) → haze → mid chimneys (.52) → warm horizon glow → light shafts → near mounds (.86) → **brick back wall with arched windows** (`drawBackWall`) → hanging chains/lanterns/pipes/heaps (`makeProps`/`drawProps`) → tiles → floor mist → actors → particles (embers + pale motes) → vignette.
- Camera: `target = player.x + look - viewW/2`, clamped to the room, eased at 7/s; `look` is 26 px in the facing direction. View height is 340 world units (was 400).
- Perf note: one `draw()` costs ~1.6 ms on the dev PC; don't add per-frame offscreen work without measuring.

## Roadmap after 0.1

1. **0.2 — Hull-swap + Kiln + Heat (built 2026-12-26).** An elite in its last 15% HP drops to one knee: hold STRIKE to abandon the ember hull and wear the Ironbound's (heavy slam + lunging charge) for the rest of the run. The Kiln is the forge fire itself — it opens after the first Ironbound kill and cinders raise the odds offered gear comes out tempered. Heat 0–5 is chosen at the Lift; beating the Ironbound at your highest Heat wins a Coal for the next tier (harder hits, more cinders, a weaker Threshold mend).
2. **0.3 — A second stratum and a real boss (built 2026-12-26).** The Slagfields then The Cinder Vats, route forks (two doors chosen with STRIKE), the mid-run Ashwalk, The Slagheart boss, and the Lift descending only as deep as you have been.
3. **0.4 — Runes**: permanent traversal gates (cracked walls, a lift hook) that open branch rooms, plus the Map Table.
4. Tuning passes on the 0.1 combat feel before any new content: it is the thing worth being precious about.

## Handoff notes

- No build step, no deps. `python3 -m http.server` in the repo root, or GitHub Pages from `main`.
- Audio is synthesised in `core.js` (`AW.sfx(name)`); it is off until the player turns it on in the menu.
- `G.paused` freezes the sim while a sheet is open. `AW.In.endFrame()` clears one-frame presses at the end of every rAF frame — do not call `G.step` outside the loop without it (see the test helpers used during 0.1 bring-up).
- Enemy wind-up → active → recover is driven by `beginAttack` / `beginStrike` / `strikeTick` in `game.js`; adding an attack = add it to `data.js` and give it a `tell` (`glint` | `orb` | `ring`), then handle its strike in `strikeTick` if it needs something new.
