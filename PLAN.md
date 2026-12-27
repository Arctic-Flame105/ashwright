# Ashwright — the plan

A short, ordered map of what is built, what is next, and where everything lives. Read this after `README.md`, or on its own if you are picking the project back up cold.

## 1. The game in one paragraph

A touch-first, landscape-only browser action roguelite: you are an ember wearing a hull of scrap, you go down through rooms assembled fresh every run, and when the hull breaks you drift home to the Forge. Cinders bank only at an Ashwalk (a safe room after the stratum), blueprints must be carried out and smelted at the Anvil, and the Ledger / Quench turn every death into something you can read or practise. Dead Cells is the reference for structure and feel; the fiction, the Forge hub and the teaching suite are ours.

## 2. Where it stands (end of 2026-12-26)

Built and verified in a desktop browser (Chrome, emulated phone sizes). **Not yet verified on a real iPhone.**

**Design calls + polish (2026-12-26, `?v=20261226k`):** the four open 0.3 design calls were decided and landed in §12 — the Vats' elite Brute is now a bigger, 220 hp elite (not an 80 hp body), `run.t` is the whole run's clock with `run.floorT` behind the Swift vault, the Quench drills elites and the boss too, and the mask ceiling stays 3 because a two-floor run only passes two Ashwalks.

**0.3 polish pass is in (2026-12-26, `?v=20261226j`):** a read-only review of what 0.3 landed, then the fixes in §11 — the Vats' elite Vat Brute was not an elite to the game (no guaranteed blueprint, no Coal, no bar), the boss's later-phase tells never reached their red peak, a locked Kiln opened on tap, fork rooms spawned the player inside a Scrapper's swing, the mid-run Ashwalk showed the wrong cinders, and the Lift sheet now fits at 844×390.

**0.3 is in (2026-12-26):** two strata (**The Slagfields** → **The Cinder Vats**), the Lift's **Depth** row (descends only as deep as you have been), **route forks** (two doors, stand at one and STRIKE), the **mid-run Ashwalk** (mends, one mask), two new enemies (**Tarspitter**, **Vat Brute**) and the boss **The Slagheart** (3 phases, DOM boss bar). Built as batches C1–C6 in one pass — see §10.

**0.2 is in (2026-12-26):** the pose pass (Step A 2), foreground layer (Step A 3), title screen (Step A 5), HUD mask chips, frame-rate readout in the Menu, **hull-swap**, **Kiln** and **Heat**. Sound is still off by default and untuned by ear.

- [x] Full loop: walkable Forge → Lift → lift ride → Ashwalk "The Threshold" (walkable: heal, mask plinths) → 6-room stratum (start, 3 combat, elite, exit; urns / shrines / spikes / chest) → Ashwalk "The Ashwalk" (walkable: bank, deliver, Swift + Unbroken vaults, Whetstone, right door home) → Forge → Anvil (lay the blueprint, hammer ×3)
- [x] The world, not menus: forge wall rack of every item you keep, coal heap = cinders, blueprint paper on the anvil + hammer smelt, masks lifted off plinths, vaults/chest/shrine rewards as physical floor pickups taken with STRIKE, lift ride, carried blueprint visible on the hero
- [x] Combat: 8 weapons (2 slots, tap the weapon chip to swap), 6 skills (starting weapon + skill chosen at the Lift from smelted gear), roll with i-frames, input buffering, hitstop/shake/knockback, crits (Afterburn)
- [x] 13 Masks, 22 blueprints (every non-starter weapon/skill/mask has one), Ledger, Quench, Ember-Sight
- [x] Station artifacts pass: the five Forge stations are drawn as their own things instead of menus — Lift = steel cage control panel (hazard strip, odometer counters, floor lamps, gear cards, glowing lever), Anvil = plank workbench (rack rail with hanging gear icons, blueprint papers with ink stamps), Ledger = open journal with enemy tiles + ink-wash portraits (tap a tile for its page), Quench = glass tank with submerged specimen, bubbles, waterline and a red valve handwheel, Ember-Sight = brazier with flames, embers and smoky vision cards. Enemy portraits reuse the in-game `drawEnemyShape` (refactored out of `drawEnemy`); thumbnails painted by `paintThumbs()` via new `G.drawGear` / `G.drawRackStrip` / `G.portrait`. Quench drills still counted in `meta.ledger[id].drills`
- [x] Mystery pass (no pool totals): Ember-Sight never says how many blueprints exist — its sight grows with the Ledger (1 vision while <half the creatures are written with an unnamed carrier, 2 at half, 3 at all; carrier named only for creatures actually met), Anvil reads "On the rack N · papers on the bench" with "More still out in the Slagfields", the forge wall rack and the Anvil rail hang only gear you keep (lit) or have a blueprint for (dim) at one fixed slot per catalog item (`gearSlots()` / `G.rackInfo()`), and the embersight sign says "Debts unpaid". Nothing counts a pool size, so new blueprints/enemies/gear stay purely additive in `data.js`
- [x] 4 enemies sharing one tell vocabulary (glint / orb / ring, red flash at the peak of the wind-up), incl. the Ironbound elite
- [x] Touch controls (dynamic stick, STRIKE/ROLL/SKILL) + keyboard; forced-landscape rotation so it works with rotation lock on
- [x] Art pass calibrated against real Dead Cells frames; camera centres the player
- [x] Synthesised SFX, off by default (Menu → Sound)
- [x] Boot flicker fixed: the post-load re-measures (`[60, 260, 700, 1400]` ms) reassigned `cv.width` even when the size had not changed, clearing the canvas so iOS showed one black frame over the whole scene (DOM UI stayed). `measureCanvas` now skips unchanged sizes and repaints in the same task when the size really changes
- [x] Pose pass: `drawPlayer` is pose-driven (wind-up coil, forward whip, follow-through, jump/fall tuck, landing squash, hurt flinch, dying collapse) and draws the weapon in hand (`drawHeldWeapon`: cleaver, hook, hatchet, mace, twinfang, flail, pike, emberbow); `drawEnemyShape(ctx, type, state, flash, k, hint)` coils/leans/stretches per state (scrap, spitter, hound, ironbound) plus stagger lean, hit squash and a kneel pose
- [x] Foreground layer (`drawForeground`: fast-parallax chains, low rubble, pipes, railing stubs over the play field) + play-band floor dressing (`drawGroundBand`: drains with a warm draught, loose rubble)
- [x] Title screen (`#title` overlay, once per page load, before the intro sheet on a first run); HUD masks are painted mask-chips; `G.fps`/`G.frameMs` in the Menu
- [x] 0.2 **hull-swap**: an elite in its last 15% (run only) goes to one knee (`state:'broken'`), a plate offers the hull; **hold STRIKE within 104 px for 0.45 s to wear it, tap it to strike it down** — `D.hulls.ironbound` (190 hp, +60 on the swap, 0.86 speed, slam + lunging charge combo), drawn as the Ironbound body with the ember burning in its chest. Fixed 2026-12-26: holding STRIKE through the breaking blow used to chain swings that killed the kneeling elite before the grab could start (see §9)
- [x] 0.2 **Kiln**: a brick oven station between the Quench and the Ember-Sight (x=1000) opens once the Ironbound has been killed; five tiers (30/55/90/140/200 cinders) raise the odds offered gear is tempered (12/24/36/48/60%). Tempered weapon +30% dmg for the run, tempered boon doubled; gold ring, TEMPERED label, toast
- [x] 0.2 **Heat 0-5**: `meta.heatMax` opened by a Coal (kill the Ironbound at your highest unlocked Heat), `meta.heat` chosen at the Lift (pips). `run.heat`: enemies +18% damage per level, cinders x2 at Heat 2 / x3 at 4, the Threshold mends 12% less per level (wired in `enterAshwalk`, but a run only meets the Threshold at full HP today — it starts to bite with the mid-run Threshold in 0.3, C3)
- [x] 0.3 **strata + Lift depth**: `D.strata` (Slagfields -> Cinder Vats), `meta.depth`, the Depth row in the Lift sheet; the Lift only descends as deep as you have been
- [x] 0.3 **route forks**: a fixed column graph per stratum; two fork columns (elite vs open, chest vs open), each a pair of doors taken with STRIKE (`D.doorLabel` plates); one room per column so the run is still `ROOM_COUNT` long
- [x] 0.3 **mid-run Ashwalk** (`between`): mends (Heat's mend cost now bites), one mask while you wear fewer than three, right door goes down a stratum
- [x] 0.3 **The Cinder Vats**: 9 tiles, Tarspitter + Vat Brute (data-driven `ai` + attack `kind`), and the boss **The Slagheart** (640 hp, 3 phases by hp fraction, DOM boss bar, guaranteed blueprint + Coal + depth unlock)
- [x] 0.3 polish pass — see §11
- [ ] Sound reviewed by ear
- [ ] Real iPhone pass (notch, safe areas, touch feel, frame rate)

## 3. How to run it

- **Play:** https://arctic-flame105.github.io/ashwright/ (GitHub Pages, built from `main`; a push goes live in ~1 min). Add to Home Screen on the phone.
- **Local:** `python3 -m http.server 8765` in the repo root, open `http://localhost:8765/`. No build step, no dependencies, no assets.
- **Cache:** script/style tags carry `?v=YYYYMMDDx` so phones pick up a new build; bump it in `index.html` whenever you push.
- **Wipe a save:** Menu (☰) → Reset all progress. Save key: `localStorage['ashwright_save_v1']`.
- **Tests:** none automated. Browser checks have been done by hand: load with a clean save, walk to the Lift with the stick, descend, pick a mask, clear room 1, check `window.__errs` empty. There is also a dev pattern of calling `AW.Game.step(1/60)` in a loop from the console — remember `AW.In.endFrame()` after each step.

## 4. Repo map

| File | Lines | What is in it |
|---|---|---|
| `index.html` | ~55 | canvas + DOM HUD / sheets / touch controls |
| `style.css` | ~220 | dark UI theme, HUD, touch buttons, sheet layouts, forced-landscape rotation |
| `js/core.js` | ~145 | `AW.U` helpers, seeded RNG, save/load (`defaultMeta` has `heat`, `heatMax`, `kiln`, `depth`), `AW.Snd` + `AW.sfx` (WebAudio, no files), `AW.In` input state |
| `js/data.js` | ~660 | **all content and numbers**: strata, weapons, skills, masks, hulls, blueprints, enemies (with `ai` + attack `kind`, boss `phases`) + their attacks, 30 room tiles (32×10 ASCII, each with a `stratum`), station text, tuning constants |
| `js/gen.js` | ~150 | per-stratum **column graph** (forks included) → picks a hand-made tile per room purpose → assigns enemy types to anchors → links each column to the next (`room.next`); parses `o`/`s`/`^`/`B`/`v`/`u` objects |
| `js/game.js` | ~2560 | simulation + drawing in one file, in this order: state → forge (stations, smelt-on-the-anvil, rack, coal heap) → run lifecycle (lift ride, walkable Ashwalk) → rooms + objects → masks/gear → quench → death → player → combat → pickups/fires/projectiles → hurting → enemies → room state → main step → loop → camera → drawing (backdrop, wall, mist, tiles, props, forge, lift, world, room objects, ash objects, gear icons/plates, lift, player, enemies, tells) |
| `js/ui.js` | ~600 | touch stick + buttons, keyboard, HUD updater, sheets (stations, Ledger, Quench, Ember-Sight, recap, menu, intro), layout (landscape vs rotated) |
| `PLAN.md` | this | state, roadmap, recipes, known rough edges |

`game.js` is the big one. If it gets in the way, splitting the drawing half into `js/draw.js` is the obvious first refactor (export `AW.Draw`, keep sim in `game.js`); nothing depends on the exact file layout except the script order in `index.html`.

## 5. Recipes (how to add things)

All content edits start in `js/data.js`.

- **Weapon (melee):** add `weapons.<id>` with `name`, `desc`, and `combo: [{windup, active, recover, reach, h, dmg, knock, step, stagger?, pull?, both?}]`. `both: true` hits behind you too (flail). Melee needs no code.
- **Weapon (thrown):** set `ranged: true`, and give the combo entry a `throw: {dmg, speed, gravity, bounce, type}` — `type: 'axe'` (spins, bounces) or `'arrow'` (flat, fast). See `spawnAxe` / `updateProjectiles` in `game.js`.
- **Skill:** add `skills.<id>` (`cd`, `desc` + its numbers), then a branch in `useSkill()` in `game.js`. Reusable pieces: `hitEnemy(e, dmg, knock, dir, stagger, pull, p, isSkill)`, `ringFx(x,y,r,color)`, `G.projs.push({type:'pot'|'ember'|...})`, `p.wardT`, `G.totems`.
- **Mask:** add `masks.<id>` with `desc`; hook it where the effect lives: `hasMask('id')` is already used for `sprint`, `glass` (`dmgMul` + `applyMask` hp), `swiftroll` (`startRoll`), `thorns` (`hurtPlayer`), `deepbank` (`reachAshwalk`), `huntersmark` (blueprint roll in `onEnemyKilled`), `gleaner`, `slagskin`, `longarm`, `feast`, `quickbellows`, `afterburn`, `trail`.
- **Blueprint:** add `blueprints.bp_<id>` = `{kind: 'weapon'|'skill'|'mask', ref, cost, carriers: [enemyType...], where: 'a Slagspitter'}`. The Ledger, Anvil, Ember-Sight and drop rolls all read from this list — nothing else to wire.
- **Enemy:** add `enemies.<id>` (hp, speed, w, h, poise, cinder, spark, lore, `ai`, attacks). `ai` is `{ kind: 'melee' | 'keep' | 'dash' | 'elite' | 'boss', ... }` and drives the chase; each attack needs a `name`, a `tell` (`glint` | `orb` | `ring`) and a `kind` (`melee` | `shots` | `dash` | `slam` | `cleave`) which picks its strike in `beginStrike`/`strikeTick`. Existing kinds need **no sim code** — add a pose branch in `drawEnemyShape` and an `ENEMY_BOX`/`ACCENT` entry for the portraits, then put the id in its stratum's `pool`/`elite`/`boss` in `D.strata`. A brand-new attack shape is a new `kind` branch in `beginStrike` + `strikeTick`.
- **Room tile:** add an ASCII block to `tiles` (32 cols × 10 rows; rows 8–9 are solid ground). `#` solid, `=` one-way platform, `p` player start, `e` enemy anchor, `E` elite, `B` boss, `c` chest, `x` exit door, `v`/`u` the two doors of a fork (taken with STRIKE), `o` breakable urn, `s` warm shrine, `^` floor spikes (place them on row 7, the walking row). Give it the right `tags` (`start`, `combat`, `fork`, `elite`, `exit`, `boss`) and the stratum (`T(id, tags, rows, 'vats')`; no stratum argument means `slag`). Validate widths with the one-liner in §3-style node checks if unsure. Any hand-built room literal (quench) must carry `urns: [], shrines: [], hazards: []`.
- **World objects and choice pickups:** shrines/chests/vaults spawn `gear` pickups on the floor (`spawnGearChoice(offer, cx, set)` — 92 px apart, tossed 56 px to the right); standing at one and pressing STRIKE takes it (`tryPickGear`, radius 46 px) and its siblings vanish. Labels only show for the set nearest the player (`drawGearLabels`).
- **Menus → world:** the rule is: a decision should be a thing in the room. Threshold masks are plinths (`ASH_PLINTH`), vaults/whetstone/exit door are objects in the Ashwalk room (`ASH_*` in game.js), the Anvil is `G.layOnAnvil` + STRIKE ×3. Sheets are only: Lift, Anvil bench list, Ledger, Quench list, Ember-Sight, recap, menu, intro.
- **Numbers to tune:** `SWIFT_BELL` (150 s), `VAULT_CINDERS` (12), `START_HP` (100), `ROOM_COUNT` (6), `HEAT` (`max`, `dmg` per level, `cinder` multiplier per level, `mend` less per level), `KILN` (`costs`, `odds` per tier, `temprice`, `boonMul`), plus the balance block at the bottom of the skill `ashwright-game-dev`.
- **Hull-swap / Kiln / Heat (0.2):** add another hull as a `hulls.<enemyType>` entry (hp, heal, speedMul, combo with `hullAtk` naming which enemy attack pose `drawEnemyShape` should use); hull-swap only triggers for an elite whose type has a hull entry. Kiln is a station in `G.forge.stations` (x=1000 — keep it clear of the bottom-right thumb buttons and leave ~120 px between station signs or the plates collide) gated by `kilnOpen()` (Ironbound killed). Tempered items carry `item.tempered = true` from `G.gearOffer()` at `kilnOdds()`; `applyGear` reads the flag, `dmgMul` reads `run.tempered[weaponRef]`.

## 6. The plan, in order

**Picking this up cold — start here.** Read §2 (state), §10 (what 0.3 landed and how) and §9 first, then take the open items in this order:
1. Step A 1 + 4 (real-iPhone pass; sound by ear) — both need the owner, ask before spending a session on them.
2. **Step D = 0.4** (runes, Map Table, more tile variants per purpose) — 0.3 is playable end to end now (both strata + boss + forks).
3. Step B-next ideas and Step E only after 0.4.
Each batch: edit → node audits (blueprints, tile widths, 200-seed plan) → emulated-browser check on 844×390 with fresh + populated saves and `window.__errs` empty → bump `?v=` in `index.html` → commit + push → update `02-Projects/Ashwright.md` and this file. Skill how-to and bug probes: `ashwright-game-dev` + `references/qa-bug-hunt.md`, `references/headless-driving.md`.

**Step A — feel and finish.**
1. Real-iPhone pass: forced-landscape sanity (holding it with the notch on the left/right), thumb reach of the three buttons, frame rate (Menu now shows live fps / ms).
2. [done 2026-12-26] Attack poses + per-weapon art in hand + enemy wind-up/recoil/kneel poses.
3. [done 2026-12-26] Foreground layer + play-band props.
4. Turn on sound and play a full run by ear; tune volumes in `AW.sfx`. (still open — needs ears on a phone)
5. [done 2026-12-26] Title screen.

### Art direction decision (2026-12-24): no Blender, no real-time 3D
Reviewed the build with real screenshots (Forge + a Slagfields fight, `bd9d988`). The environment already reads well — layered parallax skyline, brick wall with lit arched windows, lanterns, light shafts, floor mist, hero glow pooled on the floor — and the UI is sharp. The "placeholder" read is **only the actors**: the hero is a circle head + rectangles, enemies are a dark shape + one glowing eye (`game.js` draws everything with `fillRect`/`arc`/radial gradients; zero `drawImage`, zero image assets). So the gap is **character detail and animation, not depth**.

**Decision: Blender / WebGL 3D is a net loss for this project — do not add it.**
- Breaks the project's core rules: no build step, no deps, no assets, classic `<script>` files that open from `file://`.
- The phone target is the reason `shadowBlur` is banned and a draw costs ~1.6 ms; a WebGL layer + GLB files is exactly what burns iPhone battery.
- The look is calibrated against real Dead Cells frames (bright hazy cool distance, dark detailed playfield, hero as the only saturated red-orange). Dead Cells is 2D sprites; moving the renderer to real-time 3D tears up the framing rules the look was tuned to.
- Side-scroller combat lives on frame read (wind-up → tell flash → hitstop → follow-through). That is sprite-frame / pose work; pre-rendered 3D frames are the hardest way to get it.
- Cost: every weapon / enemy / mask becomes model → rig → animate → export, against a roadmap whose real work is 0.2 Hull-swap, the second stratum and runes.

**The one version of "Blender" that fits, if ever:** pre-render a rigged model offline to a PNG sprite sheet and ship the PNGs (sprite look stays 2D, shading comes from the bake). Only worth it once a character has a design worth baking — not now.

**What to do instead (cheapest → most work; do in this order):**
1. **Animate the existing shapes.** The silhouettes are a fine base — they just hold one static pose. Give the hero a real anticipation → swing → follow-through (the arc already draws; it needs a body driving it) and give each enemy a wind-up pose that changes its outline. Biggest feel win per line of code.
2. **Articulate the hero in canvas 2D** (still procedural, no assets): coat / arm / weapon / scarf as separate transformed segments swinging with combo phase + velocity. That's the Dead Cells silhouette read without any asset pipeline. Applies to `drawPlayer` (game.js ~1975) and the enemy bodies (`drawEnemy` ~2103).
3. **Play-field density:** add foreground props (grates, embers, rubble) in the play band — the combat strip looks slightly empty next to the rich backdrop.
4. Keep the `drawBackdrop` / `drawBackWall` / `drawProps` layers untouched — that half is already working.

Do these before any new content (matches Step A order and README's "tuning passes on 0.1 combat feel before new content").

**Step B — 0.2: the two things that make runs different. [both done 2026-12-26]**
1. [done] **Hull-swap**: an elite at its last 15% HP goes to one knee; hold STRIKE on it to abandon the ember hull and wear the Ironbound's (190 hp, slower, heavy slam + lunging charge) for the rest of the run. `D.hulls` in data.js; `G.wearHull` in game.js; pose phases come from `drawEnemyShape(..., hint = swingDef.hullAtk)`.
2. [done] **Kiln + Heat**: the Kiln is a small oven station at x=1000 (between Quench and Ember-Sight) that opens after the first Ironbound kill, tiers buy tempered-gear odds. Heat pips in the Lift sheet; a Coal from the Ironbound at your highest unlocked Heat opens the next tier; enemy damage +18%/level, cinders ×2 at Heat 2 and ×3 at 4, the Threshold mends 12% less per level.

**Step B-next (ideas, not started, any order):**
- More hulls: add `D.hulls.<eliteType>` and the swap works for any elite whose type has one (pose comes from `drawEnemyShape` via `swingDef.hullAtk`); a Vats elite with a hull gives the second stratum its own body.
- Heat touching the rooms, not just the numbers: at Heat ≥ 3 a couple of tiles swap spikes for flame jets, or urns hold more cinders.
- Kiln tier visible in the forge itself: the oven's fire / glow grows per tier (draw-only, `drawForge`), sign sub-line already shows the tier.
- "Return to ashes" (parked, needs an owner decision on what banks): a door / object in a room that ends the run on your terms, beside menu Abandon.

### Step C — 0.3: more dungeon — **BUILT 2026-12-26, see §10 for what actually landed**

**Goal:** a run is two strata long, ends in a boss, and offers a route choice; the Lift only descends as deep as you have been.

**Order of work — each letter is one shippable, separately verified/committed batch.**
1. **C1 — strata data + Lift depth.** `D.strata = [{ id, name, tiles, pool, elite, boss?, heat? }, ...]` in `data.js` (The Slagfields first, The Cinder Vats second). Each tile gains `stratum: '<id>'` (Slagfields tiles default to the first when missing). `gen.build(seed, depth)` reads `D.strata[depth]` for its tile lists and `enemyFor` pool (it already takes `depth` — change `gen.js`, keep the signature). `meta.depth` (highest stratum unlocked, default 1) in `defaultMeta()` in `core.js`; the Lift sheet gets a stratum row above the Heat pips (locked rows read as chained/unavailable, no numbers — **no pool totals**), stored as `meta.flags.startStratum`; `G.descend()` sets `run.depth = startStratum - 1` and `G.enterStratum()` builds with it; clearing the final Ashwalk of a run raises `meta.depth` to `run.depth + 2` (capped at `D.strata.length`). HUD/slate/Lift plate read `D.strata[run.depth].name` instead of `D.stratum`.
2. **C2 — The Cinder Vats content.** 6–8 new 32×10 tiles tagged `combat`/`elite`/`exit` + `stratum: 'vats'` (rows 8–9 solid ground, `p`/`e`/`E`/`x` anchors as today); 2 new enemies in `data.js` (`hp`, `speed`, `w`, `h`, `poise`, `cinder`, `spark`, `lore`, `attacks` with a `tell` each). If an attack needs a new shape, add a branch in `strikeTick()`; add a pose branch in `drawEnemyShape(ctx, type, state, flash, k, hint)` (**its unknown-type fallback is a plain box — fixed 2026-12-26, keep using `D.enemies[type]` dims**). Any new non-starter weapon/skill/mask needs its own `blueprints.bp_*` entry; simplest first pass: put existing unsmelted gear behind the new carriers with a `tier`/`stratum` field so Slagfields drops stay as they are. Run the node audit (blueprints ↔ content, tile widths, 200-seed plan) after editing.
3. **C3 — the mid-run Ashwalk.** Today `enterAshwalk('entry')` only happens at the very start and `'exit'` assumes the run is over (`reachAshwalk` banks once, `enterAshwalk('exit')` offers vaults once). Add a third phase `'between'` (or a flag on the exit Ashwalk): when the last room of a **non-final** stratum is cleared its door leads to an Ashwalk that **mends** (`run.hp = min(maxhp, hp + mend)` with the existing Heat formula — this is where Heat's mend cost finally bites, because you arrive hurt), offers **one mask** if `run.masks.length < 3` (reuse the plinth code with `A.taken` already respected), and its right door sets `run.depth++`, resets `run.t`/`run.unbroken` and calls `enterStratum()`. It must NOT bank or deliver (those stay on the final exit). Re-arm every per-room field in `loadRoom` as today; `run.rooms` is rebuilt per stratum.
4. **C4 — the boss.** New purpose `'boss'` (last room of the last stratum): one custom arena tile (wide, no exit marker needed — clearing it opens the way to the final Ashwalk), one enemy with `boss: true` in `data.js`, a phase table by hp fraction (e.g. 3 phases, each adding an attack or speeding wind-ups), 3–4 attacks that all use the existing tells. Add: a boss health bar drawn at the top of the play field (DOM pill or canvas above the HUD row — keep it clear of `#hud`), a name plate, and a check in `onEnemyKilled` for `def.boss` (guaranteed blueprint + Heat Coal + the depth unlock). The Ironbound becomes an ordinary elite in the Vats pool. `gen.plan` appends `'boss'` for `depth === D.strata.length - 1`.
5. **C5 — route branches on a fixed graph.** Replace the linear `plan()` with a per-stratum graph: start → 2–3 choice columns → exit (8–10 rooms), stored on `run.graph` / `run.rooms[i].next = [a, b]`. The choice is physical: two exit doors in the exit room (a new tile char, e.g. `v`/`u`, parsed in `gen.parse` into `room.exits = [{col,row,to}]`), walk into one → `loadRoom(nextA)`; the other → `loadRoom(nextB)`. Keep the run length fixed (D.ROOM_COUNT rooms visited) so Swift bell and Heat tuning still hold. This is the biggest change: land it after C1–C4 so the stratum plumbing is already data-driven.
6. **C6 — copy + polish:** stratum name in HUD/slate/Lift, a separate Ledger note per stratum if wanted, the Ember-Sight carrier text (already additive), and the `?v=` bump + vault/PLAN updates as usual.

**Verification for every batch:** serve on 8791, emulated 844×390 dpr2, fresh + populated saves, `window.__errs` empty, node audits (tiles, blueprints, 200-seed plan), and a sync sim through each new room (recipes in `references/qa-bug-hunt.md` + `references/headless-driving.md`). Real iPhone still pending (owner).

### Step D — 0.4: knowledge as power.
1. **Runes** (permanent traversal keys): `meta.runes{}` in `defaultMeta()`; a rune is found as a physical pickup in a branch room (C5) and never used up; gate rooms/tiles with a new tile char (e.g. `g`) that only open with the matching rune; one rune opens a cracked wall in the Forge (a new wall object in `drawForge` → a small hidden room / upgrade).
2. **Map Table** in the Forge: a new station that fills in the strata graph node by node as you see rooms (`meta.map`), drawn in-world (a table with a pinned chart) + a sheet that only reports it.
3. **More tile variants per purpose** (target ≥ 3 per tag per stratum) so runs repeat less; `gen.build` already avoids repeating a tile in a row — extend to avoid repeats within the stratum.

### Step E — later.
Daily seeded run; outfits for the hull; a second skill slot; more enemies per stratum; a second hull per stratum.

**Parked ideas (owner, 2026-12-24) — keep the code additive for these:**
- **Deeper runs:** travel further down in one run (more rooms, route branches) and carry more back — carry capacity as something that can grow, so `run.carried` (a single blueprint id today) becomes a list when this is built and the copy/HUD read a capacity instead of saying "one".
- **"Return to ashes":** a voluntary way to end a run on your own terms (let the hull go and go home). Open design: what banks, what is lost, and where it is offered (menu, or a thing in a room). Sits alongside Abandon in the menu, which today loses everything carried.
- **0.3 leaves these hooks for 0.4:** `gen.planCols`/`room.next` for a graph (routes/runes can gate a door), `D.strata[i]` for a third stratum (`boss` only on the last), `meta.depth`, and `def.ai` + attack `kind` for any new enemy.
- **The rule that keeps all of that cheap:** never show a pool size anywhere (see README "No pool totals anywhere"); room strips, tier thresholds and counts are computed from `data.js` (`ROOM_COUNT`, list lengths, fractions), never typed in.

## 7. Open questions for the owner

- Names: weapon/skill/mask names were invented by the assistant — say which to rename.
- A build with no mask slot? (Currently every run gets up to 3 masks, one per Ashwalk visit — a two-floor run reaches 2; the ceiling is for deeper runs.)
- Is Heat as "0–5 difficulty toggles" the right shape, or do you want a single "deeper = harder" run that just keeps going?

## 8. Known rough edges

- Actors are now posed (wind-up / strike / follow-through / hit / kneel / death) but still one-shot procedural art; the weapon in hand matches the weapon.
- The HUD mask chips have no names on phone (icon + title only, tooltips don't show on touch).
- Dying in the Quench resets the tank but keeps the practice timer running; harmless.
- Sheet content is rebuilt with `innerHTML` on each re-render (fine for now; if a list ever gets long, restore scroll position like the Tiny Town notes say).
- The Lift sheet fits the 374 px visible area at 844×390 (fresh, populated, all-smelted); on a smaller phone (≤780×360) it is ~8–22 px over and scrolls with the sticky lever still on screen. Watch it if a row is ever added.
- A worn hull keeps your masks and skill; the two carried weapons are parked (swapping is disabled "Both hands on the hull") and come back if the run is abandoned. A worn hull does **not** carry between strata (the Vats start with it still on — it is run-wide, only masks/skill are re-offered).
- The Vats' elite is an Ironbound or a **Vat Brute standing as the elite**: `eliteHp: 220` and `eliteScale: 1.15` in `data.js` make it a bigger, tougher body than the 80 hp brute in the pool, with `eliteCinder: 3`, guaranteed blueprint, Coal and its own bar (§12). Elite is a per-spawn flag (`e.elite`, set on the E anchor in `gen.js`), so a pooled type can stand as the elite.
- A run has two clocks since §12: `run.t` is the whole run (HUD, recap, slate, `bestTime`); `run.floorT` is this floor and is what the Swift vault checks. The run slate shows the whole-run time — the Swift plate says "this floor in 2:30 or under" so the two don't read as one.
- The Quench drills anything you have put out, elites and the boss included (§12) — the tank holds the type, so an elite Vat Brute drills as the ordinary 80 hp brute.
- Kiln and Heat are 0.2 as designed in PLAN: neither has been checked on a real phone yet, and the Heat/tempered numbers are first-pass tuning.
- Hull-swap on a kneeling elite: **hold** STRIKE 0.45 s = wear it, **tap** = swing at it (strike it down). The toast and the plate say so; the tap swing fires on release, so a very fast tap reads as a swing one frame later than a normal swing.

## 9. Bug-hunt + fix pass (2026-12-26, after `0c73aec`)

A read-only pass over the 0.2 build found these and they were fixed in the same day's commit (`?v=20261226f`):

1. **Hull-swap grab vs the STRIKE chain.** `updateAttack` chains a swing while `In.held.attack` is true, but `p.hullT` (the grab) only accrued from the idle branch — so a player who held STRIKE through the blow that broke the Ironbound watched the chained swings kill the 43-hp kneeling elite before the grab could start. Fix: `updateAttack` drops the chain (and `p.bufAtk`) while `brokenNear(p)`; in `updatePlayer`'s idle branch, **holding** STRIKE accrues `hullT` (wear at 0.45 s) and **releasing early** turns the same press into a normal swing (`startSwing`), so a tap strikes the elite down and a hold wears it. `brk` is off when a hull is already worn (STRIKE then swings normally). Copy: toast "hold STRIKE to wear it, tap to strike it down", plate "Hold STRIKE to wear it · tap to strike it down". Verified: hold-through grabs at ~1.0 s (160/190 Ironbound hull), tap = one swing (56→43, breaks it), second tap 43→30, hold then grabs.
2. **`enterStratum()` full-healed the run**, silently nullifying the Threshold mend / Heat's mend penalty. It now only syncs `G.player.hp = run.hp`. Verified: 50 hp at the Threshold stays 50 hp after the door.
3. **Gear offers repeated what you carry.** `G.gearOffer` excluded only cleaver/bellows; now anything in `run.weapons` / `run.skill` is out of the pool. `G.applyGear` on an already-carried weapon now says "You already carry the X" (or, if tempered and not yet tempered, "Tempered X — +30% damage" and marks `run.tempered`). Verified: 0 duplicates in 600 offers with hatchet + ward.
4. **Abandon counted as a death** (`meta.deaths++` in `G.abandonRun`, showing in the Ledger's "put out"). Removed; walking away is not a death.
5. **STRIKE on a floor gear pickup also started a swing** (stepRun ran `updatePlayer` first). Now `stepRun` calls `tryPickGear()` before `updatePlayer` and consumes the press (`In.held.attack`, `In.pressed.attack/use`, `p.bufAtk`) when it takes something. Verified: press next to a Stouter Hull takes it (+12 max hp) and the hero stays idle; the next press swings.
6. Smaller: Lift lamp caption now matches the four FIGHT lamps ("Rooms 2–5 hide the fights — one of them the Ironbound"), version reads 0.2 (`D.version`, the Menu kicker reads it), the mask you lift is no longer still floating on its plinth (`lifted` → empty plinth), a swapped-out blueprint drops 40 px behind and inside the room (was 30 px, re-swappable at a wall), and `drawEnemyShape`'s unknown-type fallback uses `D.enemies[type]` dims instead of the out-of-scope `e`.

Vault notes: `02-Projects/Ashwright.md` → "Bug hunt + next-up review" and "Fix pass".

## 10. 0.3 build (2026-12-26, `?v=20261226g`) — batches C1–C6 in one pass

All six batches landed together (one commit) because C3–C5 all hang off C1's `D.strata` / `run.depth`.

- **C1 strata + Lift depth.** `D.strata = [{ id:'slag', name:'THE SLAGFIELDS', short, pool:[[type, weight]...], elite:[...] }, { id:'vats', name:'THE CINDER VATS', …, boss:'slagheart' }]`. Every tile carries a `stratum` (`T(id, tags, rows, stratum)` defaults to `slag`). `meta.depth` (1-based, default 1) in `defaultMeta()`; `loadMeta` clamps it and `flags.startStratum` to what the build has. `G.descend()` sets `run.depth = min(meta.depth, flags.startStratum) - 1`. `G.unlockDepth(depth)` raises `meta.depth` to `depth + 2` (capped at `D.strata.length`); called on boss death and in `reachAshwalk` when the deepest stratum's exit is reached. Lift sheet has a **Depth** row above Heat (`.depthrow`, chips `.dpick`, deeper strata read `chained` with no numbers); the plate em reads `<short> descent`; HUD/slate read `D.strata[run.depth].name`. `D.stratum` is gone.
- **C2 Cinder Vats content.** 9 new tiles (`vat_gate` start, 5 combat incl. `vat_ledge` with a chest, `vat_fork`, `vat_cross`, `vat_elite`, `vat_exit`, `vat_boss` with a `B` boss anchor) + 2 slag fork tiles (`slag_fork`, `slag_cross`, 2 vats forks). Two new enemies: **Tarspitter** (`scald`, keep-away lobber, orb tell) and **Vat Brute** (`brute`, poise, glint crush + ring quake). **Enemy code is now data-driven:** `def.ai` (`melee`/`keep`/`dash`/`elite`/`boss`) drives the chase, and each attack carries a `kind` (`melee`/`shots`/`dash`/`slam`/`cleave`) that picks the strike in `beginStrike`/`strikeTick`. New enemies with these kinds need no code in the sim — only an `ai` block, attack `kind`s and a pose branch in `drawEnemyShape` (plus `ENEMY_BOX`/`ACCENT` for portraits). New blueprints: none — the new carriers were added to existing blueprints' `carriers` lists (brute → mace/glass, scald → emberbow/totem, slagheart → sparkfall/ward/totem), so Slagfields drops are unchanged.
- **C3 mid-run Ashwalk.** `enterAshwalk('between')`: mends with the same Heat formula (`maxhp * max(0.2, 1 - 0.12*heat)`), offers one mask off the plinths while `run.masks.length < 3`, right door → `G.descendDeeper()` (`run.depth++`, `enterStratum()`; clock and `unbroken` reset, nothing banks). `enterNext()` with an empty `room.next` goes to `between` when `run.depth < lastDepth()`, else `reachAshwalk()`. Verified: 30 hp at Heat 5 → 70 hp on arrival; mask taken; door → Vats.
- **C4 boss.** `purpose 'boss'` (last column of the last stratum, `vat_boss` arena, no exit marker). **The Slagheart** (`slagheart`, 640 hp, poise, `boss: true`, 4 attacks: slam / volley / charge / sweep) with `phases: [{at:1.01…},{at:0.66, wind 0.86, cdMul 0.85…},{at:0.33, wind 0.72, cdMul 0.68…}]` picked by hp fraction (`bossPhase(e)`; `wind` lowers wind-up time, the tell still draws the whole wind-up). DOM boss bar `#bossbar` (`#bossname` + `#bosstrack/#bossfill`) under the HUD, driven from `hud()`. `onEnemyKilled`: `def.boss` → toast, `unlockDepth`, guaranteed blueprint (its own carriers, else any blueprint still owed), Heat Coal via the existing elite rule. The Ironbound is now just one of the Vats' elites (`elite: ['brute','ironbound']`). Ledger page tag reads `boss`.
- **C5 route graph.** `gen.planCols(depth)` returns columns: `[start] [fork] [elite|combat] [fork] [chest|combat] [exit|boss]` for `ROOM_COUNT = 6` (longer counts add plain combat columns between the same shape). `gen.build` returns rooms with `col`, `purpose` (`fork` if the next column has a choice), `isFork`, `exits` (from `v`/`u` tile chars) and `next` (indices of the next column's rooms). A run visits one room per column, so the length is still `D.ROOM_COUNT`. A fork room's doors are **taken with STRIKE** (stand within 34 px; `checkRoomState`) and each draws a plate (`D.doorLabel`: `A HARD FIGHT`, `A CHEST SOMEWHERE`, `THE OPEN WAY`); fork rooms have no walk-off-the-right-edge exit. Other rooms keep the walk-in door (`room.exit` or right edge → `enterNext()`). HUD/recap show `room.col + 1 / D.ROOM_COUNT`.
- **C6 copy.** HUD room line, Lift plate, Ashwalk door plate (`DEEPER · THE CINDER VATS`), Lift Heat note now reads **"Ashwalks mend N% less"** (restored now that C3 makes it bite), intro/sheets unchanged, `?v=20261226g`, version 0.3.
- **Verified (emulated 844×390 dpr2, fresh + old + populated saves):** node audits clean — 30 tiles (rows 32×10, fork tiles hold `v`/`u`, exit/boss/elite/start anchors present), 22 blueprints cover every non-starter item, every enemy has `ai` + every attack a valid `tell`/`kind`, 600 generated strata graphs with no dead ends and 300/300 fork-tile variety; full autopilot run Slagfields → between → Vats → boss → exit → forge with `window.__errs` empty; every enemy type (old + new + boss) ran 25 s sims landing all its attacks; hull-swap hold/tap still works after the AI refactor; old save without `depth` loads (`depth 1`); all six station sheets open on an old-save meta.

## 11. 0.3 polish pass (2026-12-26, `?v=20261226j`) — read-only review, then the fixes

Reviewed HEAD `ab5a4f8` in the emulated phone browser (844×390 dpr2, fresh + populated saves): node audits (30 tiles, 22 blueprints, 200-seed graphs), boot → forge → both strata → boss → forge autopilot, every sheet measured, `window.__errs` empty. Found and fixed:

1. **The Vats' elite Vat Brute was not an elite to the game.** `brute` is an ordinary body in the Vats pool, so it carries `cinder: 0.5` and no `elite: true`; when `gen` put it on the E anchor nothing elite-keyed fired — no hp bar, no 1.1× attack cadence, no guaranteed blueprint, **no Heat Coal**, no elite death beat, and the cinder drop loop ran 0 times. Fix: elite is now **per-spawn** — `gen.js` marks the E-anchor spawn `elite: true`, `makeEnemy(type, x, y, isElite)` sets `e.elite = isElite || def.elite`, and every `def.elite` check in `game.js` (hull-swap break, kill shake, cinder drop, blueprint roll, Coal, hp bar, attack cadence) reads `e.elite`; `D.enemies.brute.eliteCinder = 3`. Verified: forced elite Brute → `elite: true`, 3 cinders, guaranteed blueprint, Coal (heatMax 1→2), `window.__errs` empty; Ironbound elite and the hull-swap hold-to-wear still work (hull ironbound, 190/160).
2. **The boss's later-phase tells never reached their red peak.** `drawTell`/`drawEnemy` normalised the wind-up progress against `a.windup`, but `beginStrike` fires at `a.windup * windMul` — at 0.86 (phase 2) and 0.72 (phase 3) the tell stalled below the `k > 0.86` red flash, so the hardest phase had the weakest tell. Fix: divide by `a.windup * (e.windMul || 1)`; measured max k during a phase-3 wind-up = 0.98.
3. **A locked Kiln opened on tap.** `tapForgeAt` (the canvas tap path) skipped the `kilnOpen()` gate that `stepForge` and `drawForge` use. `G.kilnOpen` is exported and checked in `tapForgeAt` and `openStation`; verified tap no longer opens it on a fresh save, and it opens after the Ironbound is killed.
4. **Fork rooms spawned the player inside a Scrapper's reach.** The four fork tiles had no `p` anchor, so `loadRoom` fell back to x=54 while the left `e` anchor sat at x=100 (46 px). Each fork tile now has `p` at col 1 and its left enemy moved right (gaps 120–160 px); widths re-checked at 32×10.
5. **Mid-run Ashwalk HUD.** `hud()` showed the banked cinders in every `ash` phase (the mid-run one banks nothing) and titled the room "THE THRESHOLD". Now `between` shows `run.cindersHeld` and reads "THE ASHWALK".
6. **Lift sheet fits 844×390.** Trimmed the Depth/Heat notes, tightened the heat-row and stage padding, lamp padding, hook card padding and line-height (-30 px at the tallest state). All six sheets measure `over 0` at 844×390 fresh/full/all-smelted.
7. **Copy drift from 0.3:** Anvil footer "More still out in the Slagfields." → "in the deep."; the Heat zero note names the chosen floor ("No Heat: cinder vats at its own temperature."); Ember-Sight `lead` no longer claims "two debts at a time"; README now lists the Kiln as the sixth station and says up to 3 Masks.
8. **Recap says which floor you died on** (`Floor Cinder Vats` in the sum row) — `run.t`, Swift and `bestTime` are per stratum, so rooms 3/6 alone was ambiguous.

Verified after the fixes: full autopilot Slagfields → between → Vats → boss → forge, 82 cinders banked + blueprint delivered, `window.__errs` empty. Not verified: real iPhone; sound by ear.

## 12. The four open design calls (2026-12-26, `?v=20261226k`) — decided and built

1. **The Vats' elite Vat Brute is a real elite.** Decided against dropping the Brute from `elite` (the Vats keeps its own elite) or raising the pooled Brute's hp (it would make every Vats Brute a wall). An elite spawn can instead be a bigger, tougher version of a pooled type: `D.enemies.brute.eliteHp = 220`, `eliteScale = 1.15`; `makeEnemy(type, x, y, isElite)` applies both (hp/maxhp and w/h) and `drawEnemy` scales the body and its glow while `drawEnemyShape` stays untouched. Verified: elite Brute → 220 hp, scale 1.15, w 52.9 / h 78.2, orange bar, 3 cinders, guaranteed blueprint, Coal; a pooled Brute is still 80 hp / elite false / scale 1.
2. **Masks: the ceiling stays 3.** A run passes two Ashwalks (Threshold + mid-run) so two masks is the honest number today; the third is a ceiling for deeper runs, not a bug. Lowering it to 2 would have to be undone with the third stratum; handing out a free mask would break the "one of three on plinths" rule. README/phrase it as one per Ashwalk passed; PLAN §7 updated.
3. **One run clock, one floor clock.** `run.t` now runs from the Lift to the exit (never resets going down) and is what the HUD timer, the run slate, the recap and `meta.bestTime` read. `run.floorT` resets in `enterStratum` and is what the Swift vault checks (`res.swift = run.floorT <= SWIFT_BELL`); the sealed plate reads "this floor in 2:30 or under". Verified end to end: `d0 t=21.9 floor=21.9` → between → `d1 t=21.9 floor=0.0`, exit `time=42.7 floorTime=20.8 swift=true best=42.7`; a forced `floorT = 200` → `swift: false`, `time: 300`.
4. **The Quench drills everything you've put out.** The lock on elites contradicted the recap's "Drill it in the Quench" (which already drills whatever killed you) and withheld the tank from the two fights worth practising most. `drillable = killed`; elite/boss tags stay as buttons in warm ink (`q-tag heavy`, small `elite` / `boss` label) so the specimen list still reads at a glance, and `stationSign('quench')` now counts every killed type. Verified: populated Ledger → Quench sheet 0 px overflow, tags `The Ironbound [elite]`, `The Slagheart [boss]` selectable, Release it → tank at 640 hp, drills 1, 6 s of sim with no errors. A drilled elite Vat Brute is the ordinary 80 hp brute (the tank holds the type).

Checked after: all sheets still fit 844×390 (Quench 0), full autopilot both strata → boss → forge clean, `window.__errs` empty. Not verified: real iPhone; sound by ear.
