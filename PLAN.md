# Ashwright — the plan

A short, ordered map of what is built, what is next, and where everything lives. Read this after `README.md`, or on its own if you are picking the project back up cold.

## 1. The game in one paragraph

A touch-first, landscape-only browser action roguelite: you are an ember wearing a hull of scrap, you go down through rooms assembled fresh every run, and when the hull breaks you drift home to the Forge. Cinders bank only at an Ashwalk (a safe room after the stratum), blueprints must be carried out and smelted at the Anvil, and the Ledger / Quench turn every death into something you can read or practise. Dead Cells is the reference for structure and feel; the fiction, the Forge hub and the teaching suite are ours.

## 2. Where it stands (end of 2026-12-26)

Built and verified in a desktop browser (Chrome, emulated phone sizes). **Not yet verified on a real iPhone.**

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
- [x] 0.2 **hull-swap**: an elite in its last 15% (run only) goes to one knee (`state:'broken'`), a plate offers the hull; hold STRIKE within 104 px for 0.45 s (`G.wearHull`) to wear it — `D.hulls.ironbound` (190 hp, +60 on the swap, 0.86 speed, slam + lunging charge combo), drawn as the Ironbound body with the ember burning in its chest; killing it plainly still works
- [x] 0.2 **Kiln**: a brick oven station between the Quench and the Ember-Sight (x=1000) opens once the Ironbound has been killed; five tiers (30/55/90/140/200 cinders) raise the odds offered gear is tempered (12/24/36/48/60%). Tempered weapon +30% dmg for the run, tempered boon doubled; gold ring, TEMPERED label, toast
- [x] 0.2 **Heat 0-5**: `meta.heatMax` opened by a Coal (kill the Ironbound at your highest unlocked Heat), `meta.heat` chosen at the Lift (pips). `run.heat`: enemies +18% damage per level, cinders x2 at Heat 2 / x3 at 4, the Threshold mends 12% less per level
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
| `js/core.js` | ~140 | `AW.U` helpers, seeded RNG, save/load (`defaultMeta` has `heat`, `heatMax`, `kiln`), `AW.Snd` + `AW.sfx` (WebAudio, no files), `AW.In` input state |
| `js/data.js` | ~420 | **all content and numbers**: weapons, skills, masks, blueprints, enemies + their attacks, 17 room tiles (32×10 ASCII), station text, tuning constants |
| `js/gen.js` | ~87 | stratum plan → picks a hand-made tile per room purpose → assigns enemy types to anchors; parses `o`/`s`/`^` objects |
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
- **Enemy:** add `enemies.<id>` (hp, speed, w, h, poise, cinder, spark, lore, attacks). Each attack needs a `tell` (`glint` | `orb` | `ring`) and a `name`; if its shape is new, add a branch in `strikeTick()` (and a drawing in `drawEnemy`). Add its id to the `enemyFor()` pool in `gen.js` if it should spawn.
- **Room tile:** add an ASCII block to `tiles` (32 cols × 10 rows; rows 8–9 are solid ground). `#` solid, `=` one-way platform, `p` player start, `e` enemy anchor, `E` elite, `c` chest, `x` exit door, `o` breakable urn, `s` warm shrine, `^` floor spikes (place them on row 7, the walking row). Give it the right `tags` (`start`, `combat`, `elite`, `exit`). Validate widths with the one-liner in §3-style node checks if unsure. Any hand-built room literal (quench) must carry `urns: [], shrines: [], hazards: []`.
- **World objects and choice pickups:** shrines/chests/vaults spawn `gear` pickups on the floor (`spawnGearChoice(offer, cx, set)` — 92 px apart, tossed 56 px to the right); standing at one and pressing STRIKE takes it (`tryPickGear`, radius 46 px) and its siblings vanish. Labels only show for the set nearest the player (`drawGearLabels`).
- **Menus → world:** the rule is: a decision should be a thing in the room. Threshold masks are plinths (`ASH_PLINTH`), vaults/whetstone/exit door are objects in the Ashwalk room (`ASH_*` in game.js), the Anvil is `G.layOnAnvil` + STRIKE ×3. Sheets are only: Lift, Anvil bench list, Ledger, Quench list, Ember-Sight, recap, menu, intro.
- **Numbers to tune:** `SWIFT_BELL` (150 s), `VAULT_CINDERS` (12), `START_HP` (100), `ROOM_COUNT` (6), `HEAT` (`max`, `dmg` per level, `cinder` multiplier per level, `mend` less per level), `KILN` (`costs`, `odds` per tier, `temprice`, `boonMul`), plus the balance block at the bottom of the skill `ashwright-game-dev`.
- **Hull-swap / Kiln / Heat (0.2):** add another hull as a `hulls.<enemyType>` entry (hp, heal, speedMul, combo with `hullAtk` naming which enemy attack pose `drawEnemyShape` should use); hull-swap only triggers for an elite whose type has a hull entry. Kiln is a station in `G.forge.stations` (x=1000 — keep it clear of the bottom-right thumb buttons and leave ~120 px between station signs or the plates collide) gated by `kilnOpen()` (Ironbound killed). Tempered items carry `item.tempered = true` from `G.gearOffer()` at `kilnOdds()`; `applyGear` reads the flag, `dmgMul` reads `run.tempered[weaponRef]`.

## 6. The plan, in order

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

**Step B-next (ideas, not started):** more hulls (any elite with a `D.hulls` entry), Heat affecting rooms/objects, Kiln tier visible in the forge itself (bigger fire).

**Step C — 0.3: more dungeon.**
1. Second stratum (working name: **The Cinder Vats**) with its own tiles and two new enemies; a real boss at the end (the Ironbound becomes a mid-stratum elite).
2. Fixed world graph with route branches (two ways down, different loot) — generation becomes a graph, not a line.
3. **The Lift** only descends as deep as you have been; starting at stratum 2 costs you stratum 1's loot.

**Step D — 0.4: knowledge as power.**
1. Runes (permanent traversal keys) opening branch rooms and a cracked-wall secret in the Forge.
2. Map Table in the Forge that fills in over runs.
3. More room-tile variants per purpose (target ≥ 3 per tag) so runs repeat less.

**Step E — later.**
Daily seeded run; outfits for the hull; a second skill slot; more enemies per stratum.

**Parked ideas (owner, 2026-12-24) — keep the code additive for these:**
- **Deeper runs:** travel further down in one run (more rooms, route branches) and carry more back — carry capacity as something that can grow, so `run.carried` (a single blueprint id today) becomes a list when this is built and the copy/HUD read a capacity instead of saying "one".
- **"Return to ashes":** a voluntary way to end a run on your own terms (let the hull go and go home). Open design: what banks, what is lost, and where it is offered (menu, or a thing in a room). Sits alongside Abandon in the menu, which today loses everything carried.
- **The rule that keeps all of that cheap:** never show a pool size anywhere (see README "No pool totals anywhere"); room strips, tier thresholds and counts are computed from `data.js` (`ROOM_COUNT`, list lengths, fractions), never typed in.

## 7. Open questions for the owner

- Names: weapon/skill/mask names were invented by the assistant — say which to rename.
- A build with no mask slot? (Currently every run gets up to 3 masks, one per Ashwalk visit.)
- Is Heat as "0–5 difficulty toggles" the right shape, or do you want a single "deeper = harder" run that just keeps going?

## 8. Known rough edges

- Actors are now posed (wind-up / strike / follow-through / hit / kneel / death) but still one-shot procedural art; the weapon in hand matches the weapon.
- The HUD mask chips have no names on phone (icon + title only, tooltips don't show on touch).
- Dying in the Quench resets the tank but keeps the practice timer running; harmless.
- Sheet content is rebuilt with `innerHTML` on each re-render (fine for now; if a list ever gets long, restore scroll position like the Tiny Town notes say).
- The second Ashwalk visit in one run (0.3, stratum 2) will need the room to re-arm: `enterAshwalk('exit')` currently assumes the run just ended (banks once, offers vaults once).
- A worn hull keeps your masks and skill; the two carried weapons are parked (swapping is disabled with "Both hands on the hull") and come back if the run is abandoned.
- Kiln and Heat are 0.2 as designed in PLAN: neither has been checked on a real phone yet, and the Heat/tempered numbers are first-pass tuning.
