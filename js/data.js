/* Ashwright data: weapons, skills, masks, enemies, blueprints, room tiles */
(function (AW) {
  'use strict';
  // tiles default to the first stratum when no stratum id is given
  const T = (id, tags, rows, stratum) => ({ id, tags, rows: rows.map(r => r.padEnd(32, '.').slice(0, 32)), stratum: stratum || 'slag' });

  AW.DATA = {
    title: 'Ashwright', version: '0.3',

    // ---------------- strata (0.3): one per depth, in order. The Lift only descends as deep as meta.depth ----------------
    // pool: weighted normal-enemy list; elite: who can stand on the E anchor; boss: who stands on the B anchor of the arena.
    strata: [
      { id: 'slag', name: 'THE SLAGFIELDS', short: 'Slagfields',
        pool: [['scrap', 0.40], ['spitter', 0.30], ['hound', 0.30]], elite: ['ironbound'] },
      { id: 'vats', name: 'THE CINDER VATS', short: 'Cinder Vats',
        pool: [['scald', 0.34], ['brute', 0.36], ['hound', 0.30]], elite: ['brute', 'ironbound'], boss: 'slagheart' }
    ],
    // what the doors of a fork promise (drawn on plates above the doors, no counts anywhere)
    doorLabel: { elite: 'A HARD FIGHT', chest: 'A CHEST SOMEWHERE', combat: 'THE OPEN WAY', boss: 'THE HEART' },

    // ---------------- weapons ----------------
    // combo step: {windup, active, recover, reach, h, dmg, knock, step, stagger?, pull?}
    weapons: {
      cleaver: {
        name: 'Cleaver', kind: 'weapon', starter: true,
        desc: 'Three swings, a wide arc. The third one staggers.',
        combo: [
          { windup: 0.13, active: 0.10, recover: 0.22, reach: 88, h: 50, dmg: 13, knock: 200, step: 24 },
          { windup: 0.12, active: 0.10, recover: 0.22, reach: 88, h: 50, dmg: 13, knock: 180, step: 20 },
          { windup: 0.20, active: 0.12, recover: 0.34, reach: 104, h: 68, dmg: 25, knock: 420, step: 34, stagger: true }
        ]
      },
      hook: {
        name: 'Hook', kind: 'weapon',
        desc: 'Short, quick, and it pulls you into what it catches.',
        combo: [
          { windup: 0.07, active: 0.08, recover: 0.15, reach: 68, h: 36, dmg: 8, knock: 70, step: 12, pull: 110 },
          { windup: 0.07, active: 0.08, recover: 0.16, reach: 68, h: 36, dmg: 8, knock: 70, step: 12, pull: 110 },
          { windup: 0.10, active: 0.10, recover: 0.26, reach: 78, h: 42, dmg: 15, knock: 240, step: 18, pull: 170, stagger: true }
        ]
      },
      hatchet: {
        name: 'Hatchet', kind: 'weapon', ranged: true,
        desc: 'Thrown. It bites on the way out, and again on the way back.',
        combo: [
          { windup: 0.12, active: 0.06, recover: 0.44, throw: { dmg: 19, speed: 560, gravity: 420, bounce: 1, reach: 360 } }
        ]
      },
      mace: {
        name: 'Pit Mace', kind: 'weapon',
        desc: 'Two heavy swings. Slow, wide, and it ends arguments.',
        combo: [
          { windup: 0.22, active: 0.12, recover: 0.34, reach: 98, h: 66, dmg: 22, knock: 380, step: 24, stagger: true },
          { windup: 0.26, active: 0.14, recover: 0.46, reach: 112, h: 78, dmg: 34, knock: 620, step: 32, stagger: true }
        ]
      },
      twinfang: {
        name: 'Twinfang', kind: 'weapon',
        desc: 'Four quick cuts. Short reach, no mercy.',
        combo: [
          { windup: 0.05, active: 0.06, recover: 0.10, reach: 58, h: 32, dmg: 6, knock: 40, step: 10 },
          { windup: 0.05, active: 0.06, recover: 0.10, reach: 58, h: 32, dmg: 6, knock: 40, step: 10 },
          { windup: 0.05, active: 0.06, recover: 0.12, reach: 60, h: 34, dmg: 8, knock: 80, step: 12 },
          { windup: 0.08, active: 0.08, recover: 0.22, reach: 68, h: 38, dmg: 12, knock: 220, step: 14, stagger: true }
        ]
      },
      flail: {
        name: 'Slag Flail', kind: 'weapon',
        desc: 'Whirls all the way around you. Hits what is behind you too.',
        combo: [
          { windup: 0.16, active: 0.16, recover: 0.26, reach: 92, h: 62, dmg: 15, knock: 260, step: 8, both: true },
          { windup: 0.14, active: 0.18, recover: 0.34, reach: 102, h: 72, dmg: 20, knock: 320, step: 10, both: true, stagger: true }
        ]
      },
      pike: {
        name: 'Slag Pike', kind: 'weapon',
        desc: 'A long reach and a long step. It hits first if you time it.',
        combo: [
          { windup: 0.14, active: 0.10, recover: 0.24, reach: 128, h: 30, dmg: 14, knock: 240, step: 32 },
          { windup: 0.16, active: 0.10, recover: 0.34, reach: 140, h: 34, dmg: 22, knock: 420, step: 38, stagger: true }
        ]
      },
      emberbow: {
        name: 'Emberbow', kind: 'weapon', ranged: true,
        desc: 'Loose a burning shaft. It flies flat and fast.',
        combo: [
          { windup: 0.16, active: 0.05, recover: 0.34, throw: { dmg: 17, speed: 760, gravity: 0, bounce: 0, type: 'arrow' } }
        ]
      }
    },

    // ---------------- skills ----------------
    skills: {
      bellows: {
        name: 'Bellows', kind: 'skill', starter: true, cd: 6,
        desc: 'A cone of furnace air. It hurts and it throws them off you.',
        dmg: 30, reach: 150, h: 96, knock: 520
      },
      kiln: {
        name: 'Kiln Toss', kind: 'skill', cd: 8,
        desc: 'A pot of live coals, lobbed. It bursts where it lands.',
        dmg: 42, radius: 96, knock: 380
      },
      sparkfall: {
        name: 'Sparkfall', kind: 'skill', cd: 7,
        desc: 'A burst of sparks all around you. Throws everything off.',
        dmg: 24, radius: 142, knock: 430
      },
      emberdash: {
        name: 'Ember Dash', kind: 'skill', cd: 5,
        desc: 'A burning dash straight through whatever is in the way.',
        dmg: 26, dist: 200, knock: 320
      },
      ward: {
        name: 'Kiln Ward', kind: 'skill', cd: 10,
        desc: 'Three seconds where blows glance off you, and it shoves them back.',
        dmg: 10, radius: 112, knock: 520, dur: 3
      },
      totem: {
        name: 'Slag Totem', kind: 'skill', cd: 11,
        desc: 'A totem that spits embers at anything nearby for six seconds.',
        dmg: 9, dur: 6
      }
    },

    // ---------------- masks (run modifiers chosen at the Mask Rack) ----------------
    masks: {
      trail: { name: 'Cinder Trail', starter: true, desc: 'Rolling leaves a line of fire for 2 seconds. Anything that walks through it burns.' },
      gleaner: { name: 'Gleaner', starter: true, desc: 'Cinders fall far more often from what you kill.' },
      slagskin: { name: 'Slagskin', starter: true, desc: 'You take 15% less damage from everything.' },
      afterburn: { name: 'Afterburn', desc: 'Your first hit within a second of rolling is a critical hit.' },
      longarm: { name: 'Long Arm', desc: 'Your reach is 22% longer.' },
      feast: { name: 'Feast', desc: 'Every kill gives back 4 health.' },
      quickbellows: { name: 'Quick Bellows', desc: 'Your skill recharges 30% faster.' },
      sprint: { name: 'Light Step', desc: 'You move 20% faster.' },
      huntersmark: { name: 'Hunter\u2019s Mark', desc: 'Blueprints drop far more often from what you kill.' },
      deepbank: { name: 'Deep Bank', desc: 'Cinders bank for 30% more at every Ashwalk.' },
      thorns: { name: 'Thorns', desc: 'Anything that hits you takes 12 damage for its trouble.' },
      glass: { name: 'Glass Hull', desc: 'You deal 30% more damage, but you have 20 less health.' },
      swiftroll: { name: 'Swift Roll', desc: 'Your roll recharges 35% faster.' }
    },

    // ---------------- hulls (0.2 hull-swap): a beaten elite's body, worn for the rest of the run ----------------
    hulls: {
      ironbound: {
        name: 'Ironbound Hull', kind: 'hull',
        desc: 'Its arm, its plating, its furnace. Slow to wind up, and it ends things.',
        hp: 190, heal: 60, speedMul: 0.86, emberR: 32,
        combo: [
          { windup: 0.28, active: 0.16, recover: 0.42, reach: 104, h: 88, dmg: 34, knock: 520, step: 26, stagger: true, hullAtk: 'slam' },
          { windup: 0.34, active: 0.20, recover: 0.62, reach: 96, h: 84, dmg: 46, knock: 680, step: 92, stagger: true, hullAtk: 'charge' }
        ]
      }
    },

    // ---------------- blueprints (found in the deep, delivered at an Ashwalk, smelted at the Anvil) ----------------
    blueprints: {
      bp_hook: { kind: 'weapon', ref: 'hook', cost: 14, carriers: ['scrap'], where: 'a Scrapwalker' },
      bp_hatchet: { kind: 'weapon', ref: 'hatchet', cost: 16, carriers: ['ironbound', 'spitter'], where: 'the Ironbound' },
      bp_kiln: { kind: 'skill', ref: 'kiln', cost: 18, carriers: ['ironbound', 'hound'], where: 'the Ironbound' },
      bp_afterburn: { kind: 'mask', ref: 'afterburn', cost: 12, carriers: ['scrap', 'hound'], where: 'a Scrapwalker' },
      bp_longarm: { kind: 'mask', ref: 'longarm', cost: 12, carriers: ['hound'], where: 'a Cinder Hound' },
      bp_feast: { kind: 'mask', ref: 'feast', cost: 12, carriers: ['spitter'], where: 'a Slagspitter' },
      bp_quickbellows: { kind: 'mask', ref: 'quickbellows', cost: 12, carriers: ['scrap', 'spitter'], where: 'a Scrapwalker' },
      bp_mace: { kind: 'weapon', ref: 'mace', cost: 20, carriers: ['scrap', 'ironbound', 'brute'], where: 'a Scrapwalker' },
      bp_twinfang: { kind: 'weapon', ref: 'twinfang', cost: 16, carriers: ['hound'], where: 'a Cinder Hound' },
      bp_flail: { kind: 'weapon', ref: 'flail', cost: 20, carriers: ['scrap'], where: 'a Scrapwalker' },
      bp_pike: { kind: 'weapon', ref: 'pike', cost: 18, carriers: ['hound', 'spitter'], where: 'a Cinder Hound' },
      bp_emberbow: { kind: 'weapon', ref: 'emberbow', cost: 18, carriers: ['spitter', 'scald'], where: 'a Slagspitter' },
      bp_sparkfall: { kind: 'skill', ref: 'sparkfall', cost: 20, carriers: ['ironbound', 'scrap', 'slagheart'], where: 'the Ironbound' },
      bp_emberdash: { kind: 'skill', ref: 'emberdash', cost: 18, carriers: ['hound'], where: 'a Cinder Hound' },
      bp_ward: { kind: 'skill', ref: 'ward', cost: 22, carriers: ['ironbound', 'slagheart'], where: 'the Ironbound' },
      bp_totem: { kind: 'skill', ref: 'totem', cost: 20, carriers: ['ironbound', 'spitter', 'scald', 'slagheart'], where: 'the Ironbound' },
      bp_sprint: { kind: 'mask', ref: 'sprint', cost: 12, carriers: ['spitter'], where: 'a Slagspitter' },
      bp_huntersmark: { kind: 'mask', ref: 'huntersmark', cost: 14, carriers: ['hound'], where: 'a Cinder Hound' },
      bp_deepbank: { kind: 'mask', ref: 'deepbank', cost: 14, carriers: ['scrap'], where: 'a Scrapwalker' },
      bp_thorns: { kind: 'mask', ref: 'thorns', cost: 12, carriers: ['spitter', 'ironbound'], where: 'a Slagspitter' },
      bp_glass: { kind: 'mask', ref: 'glass', cost: 14, carriers: ['hound', 'brute'], where: 'a Cinder Hound' },
      bp_swiftroll: { kind: 'mask', ref: 'swiftroll', cost: 12, carriers: ['scrap'], where: 'a Scrapwalker' }
    },

    // ---------------- enemies ----------------
    // ai = how it moves and which blows it picks; attack kind = which strike shape the blow uses:
    //   melee (box in front) · shots (orbs) · dash (lane) · slam (ring at the feet) · cleave (two glint boxes)
    // A new enemy with existing kinds and an ai block needs NO code; only a new shape or a new pose needs a branch.
    enemies: {
      scrap: {
        name: 'Scrapwalker', hp: 46, speed: 62, w: 30, h: 48, poise: false,
        cinder: 0.35, spark: [1, 2],
        ai: { kind: 'melee', walk: 64, hit: 88, atks: [['heave', 0.62], ['sweep', 0.38]] },
        lore: 'A hull that forgot whose it was. It walks toward warmth and swings like a door.',
        attacks: {
          heave: { name: 'Heave', kind: 'melee', tell: 'glint', windup: 0.58, active: 0.12, recover: 0.70, dmg: 13, reach: 84, h: 58, knock: 240 },
          sweep: { name: 'Low Sweep', kind: 'melee', tell: 'glint', windup: 0.44, active: 0.10, recover: 0.54, dmg: 10, reach: 76, h: 34, knock: 190 }
        }
      },
      spitter: {
        name: 'Slagspitter', hp: 32, speed: 58, w: 30, h: 40, poise: false,
        cinder: 0.4, spark: [1, 2],
        ai: { kind: 'keep', near: 165, far: 330, min: 110, max: 430, atk: 'spit' },
        lore: 'A cracked vessel that could not hold what it was given, so it gives it back.',
        attacks: {
          spit: { name: 'Spit', kind: 'shots', tell: 'orb', windup: 0.62, active: 0.05, recover: 0.92, dmg: 10, shots: 2, gap: 0.17, projSpeed: 310, r: 9 }
        }
      },
      hound: {
        name: 'Cinder Hound', hp: 36, speed: 96, w: 40, h: 28, poise: false,
        cinder: 0.4, spark: [2, 2],
        ai: { kind: 'dash', near: 70, min: 50, max: 250, atk: 'lunge' },
        lore: 'It does not chase. It decides, and then it is already there.',
        attacks: {
          lunge: { name: 'Lunge', kind: 'dash', tell: 'ring', windup: 0.66, active: 0.30, recover: 0.78, dmg: 15, speed: 560, range: 240, h: 40, hitPad: 14 }
        }
      },
      ironbound: {
        name: 'The Ironbound', hp: 300, speed: 42, w: 58, h: 78, poise: true, elite: true,
        cinder: 4, spark: [5, 6],
        ai: { kind: 'elite', walk: 80, close: 132, far: 420, closeAtks: [['slam', 0.55], ['cleave', 0.45]], farAtks: [['charge', 0.6], ['slam', 0.4]] },
        lore: 'Older than the stratum. Still soldering itself together. It does not fall; it settles.',
        attacks: {
          slam: { name: 'Slam', kind: 'slam', tell: 'ring', windup: 0.86, active: 0.12, recover: 0.92, dmg: 20, radius: 122, knock: 420 },
          cleave: { name: 'Double Cleave', kind: 'cleave', tell: 'glint', windup: 0.62, active: 0.10, recover: 0.30, dmg: 12, reach: 108, h: 84, knock: 280, second: 0.36 },
          charge: { name: 'Charge', kind: 'dash', tell: 'ring', windup: 0.80, active: 0.46, recover: 0.88, dmg: 22, speed: 420, range: 420, h: 78, knock: 460, hitPad: 8 }
        }
      },
      // ---- 0.3 The Cinder Vats ----
      scald: {
        name: 'Tarspitter', hp: 42, speed: 52, w: 34, h: 44, poise: false,
        cinder: 0.45, spark: [1, 3],
        ai: { kind: 'keep', near: 190, far: 350, min: 120, max: 460, atk: 'lob' },
        lore: 'A cracked cistern walking on scalded legs. It lobs what is left in it, and it is never quite empty.',
        attacks: {
          lob: { name: 'Scald Lob', kind: 'shots', tell: 'orb', windup: 0.72, active: 0.05, recover: 1.02, dmg: 13, shots: 1, gap: 0.2, projSpeed: 285, r: 12 }
        }
      },
      brute: {
        name: 'Vat Brute', hp: 80, speed: 46, w: 46, h: 68, poise: true,
        // it also stands as the Vats' elite: bigger, tougher, and it pays out like an elite (eliteCinder)
        cinder: 0.5, eliteCinder: 3, eliteHp: 220, eliteScale: 1.15, spark: [2, 3],
        ai: { kind: 'melee', walk: 70, hit: 96, atks: [['crush', 0.6], ['quake', 0.4]] },
        lore: 'A stoker that fell in and climbed out wrong. It does not flinch; it stamps the floor until you do.',
        attacks: {
          crush: { name: 'Crusher', kind: 'melee', tell: 'glint', windup: 0.74, active: 0.14, recover: 0.78, dmg: 19, reach: 96, h: 62, knock: 340 },
          quake: { name: 'Quake', kind: 'slam', tell: 'ring', windup: 0.90, active: 0.12, recover: 0.86, dmg: 15, radius: 108, knock: 380 }
        }
      },
      // the Vats boss: a furnace-heart bolted into a vat, three phases by hp fraction (phases[0] = full health)
      slagheart: {
        name: 'The Slagheart', hp: 640, speed: 52, w: 76, h: 104, poise: true, elite: true, boss: true,
        cinder: 8, spark: [8, 10],
        ai: { kind: 'boss' },
        lore: 'Something the vats kept instead of pouring out. It has been banked for a long time, and it is glad of company.',
        attacks: {
          slam: { name: 'Sluice Slam', kind: 'slam', tell: 'ring', windup: 0.92, active: 0.14, recover: 0.90, dmg: 24, radius: 152, knock: 520 },
          volley: { name: 'Scald Volley', kind: 'shots', tell: 'orb', windup: 0.70, active: 0.05, recover: 0.86, dmg: 11, shots: 3, gap: 0.16, projSpeed: 320, r: 10 },
          charge: { name: 'Boil Rush', kind: 'dash', tell: 'ring', windup: 0.84, active: 0.48, recover: 0.92, dmg: 23, speed: 480, range: 460, h: 96, knock: 520, hitPad: 10 },
          sweep: { name: 'Wide Sweep', kind: 'cleave', tell: 'glint', windup: 0.66, active: 0.12, recover: 0.30, dmg: 15, reach: 128, h: 96, knock: 380, second: 0.34 }
        },
        phases: [
          { at: 1.01, wind: 1, cdMul: 1, close: [['slam', 0.6], ['sweep', 0.4]], far: [['volley', 0.6], ['charge', 0.4]] },
          { at: 0.66, wind: 0.86, cdMul: 0.85, close: [['slam', 0.45], ['sweep', 0.55]], far: [['volley', 0.5], ['charge', 0.5]] },
          { at: 0.33, wind: 0.72, cdMul: 0.68, close: [['slam', 0.4], ['sweep', 0.6]], far: [['volley', 0.4], ['charge', 0.6]] }
        ]
      }
    },

    // ---------------- room tiles (32 cols x 10 rows, 40px tiles) ----------------
    // # solid  = one-way platform  p player start  e enemy anchor  E elite anchor  B boss anchor
    // c chest  x exit door  v/u the two doors of a fork (stand at one and press STRIKE)  o urn  s shrine  ^ spikes
    // tags: start, combat, elite, exit, boss, fork (a room whose next column has a choice)
    tiles: [
      T('start_gate', ['start'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '......======....................',
        '................................',
        'p...e.................e.........',
        '################################',
        '################################'
      ]),
      T('start_door', ['start'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '.....=====......................',
        '................................',
        '..............=====.............',
        'p.....e.......e.................',
        '################################',
        '################################'
      ]),
      T('flat_ash', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '......e.........e.......e.......',
        '################################',
        '################################'
      ]),
      T('two_ledges', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '........====....................',
        '................................',
        '...====.........====............',
        '...e...........e.......e........',
        '################################',
        '################################'
      ]),
      T('pillars', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '...e...........e..........e.....',
        '......##..........##............',
        '################################',
        '################################'
      ]),
      T('high_road', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '.....=======....................',
        '................................',
        '..............=======...........',
        '..e.......e.........e...........',
        '################################',
        '################################'
      ]),
      T('chest_nook', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '..........=====.................',
        '................................',
        '................................',
        '...e........c.........e.........',
        '################################',
        '################################'
      ]),
      T('gauntlet', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '....e....e.......e..............',
        '################################',
        '################################'
      ]),
      T('shelf', ['combat'], [
        '................................',
        '................................',
        '................................',
        '...............=====............',
        '................................',
        '.......=====....................',
        '................................',
        '...e.......e..........e.........',
        '################################',
        '################################'
      ]),
      T('courtyard', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '.................====...........',
        '................................',
        '....=====.......................',
        '....e...........e......e........',
        '################################',
        '################################'
      ]),
      T('urn_yard', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '........====....................',
        '................................',
        '................................',
        '...e..o.....o.....e....o...s....',
        '################################',
        '################################'
      ]),
      T('shrine_ledge', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '.....=====......................',
        '................................',
        '..e....o...s...o......e.....e...',
        '################################',
        '################################'
      ]),
      T('spiked_hall', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '..............====..............',
        '................................',
        '................................',
        '...e.......^^^.........e....o...',
        '################################',
        '################################'
      ]),
      T('elite_yard', ['elite'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '...====.........====............',
        '................................',
        '................................',
        '..........E.....................',
        '################################',
        '################################'
      ]),
      T('elite_long', ['elite'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '..====.............====.........',
        '................................',
        '.......E..........e.............',
        '################################',
        '################################'
      ]),
      T('exit_vault', ['exit'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '....c.......................x...',
        '################################',
        '################################'
      ]),
      T('exit_stairs', ['exit'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '......=======...................',
        '................................',
        '..c.........................x...',
        '################################',
        '################################'
      ]),

      // ---- 0.3: the fork tiles (v / u = two doors, taken with STRIKE) and The Cinder Vats ----
      T('slag_fork', ['combat', 'fork'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '......=====.....................',
        '................................',
        '................................',
        '.p...e...........v...u.....e....',
        '################################',
        '################################'
      ], 'slag'),
      T('slag_cross', ['combat', 'fork'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '.....=====.............=====....',
        '................................',
        '.p..e..........v.......u...e....',
        '################################',
        '################################'
      ], 'slag'),
      T('vat_gate', ['start'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '.......======...................',
        '................................',
        'p....e.................e........',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_drip', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '......=====.....................',
        '................................',
        '.................=====..........',
        '....e....o.....e.......e........',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_pipes', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '..............====..............',
        '................................',
        '...e......e.......^^^....e......',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_brine', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '.....======.....................',
        '................................',
        '.........................====...',
        '..e.....e....s......e...........',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_ledge', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '...........====.................',
        '................................',
        '...====.....................====',
        '...e......c......e....o.........',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_columns', ['combat'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '.....===........===.............',
        '................................',
        '..e.......e.....o.....e.........',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_fork', ['combat', 'fork'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '......=====.....................',
        '................................',
        '................................',
        '.p...e...........v....u....e....',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_cross', ['combat', 'fork'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '.....=====.............=====....',
        '................................',
        '................................',
        '.p..e.........v.......u....e....',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_elite', ['elite'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '...=====............=====.......',
        '................................',
        '................................',
        '..........E.....................',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_exit', ['exit'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '.................=====..........',
        '................................',
        '.......====.....................',
        '.....c......................x...',
        '################################',
        '################################'
      ], 'vats'),
      T('vat_boss', ['boss'], [
        '................................',
        '................................',
        '................................',
        '................................',
        '..====..................====....',
        '................................',
        '................................',
        '..p.....................B.......',
        '################################',
        '################################'
      ], 'vats')
    ],

    // name + sub are the hanging sign in the forge; lead is the one line at the top of each station's sheet.
    // `sub` shows when there is nothing to report; when there is, the sign swaps to the live count (stationSign in game.js).
    stations: {
      lift: { name: 'The Lift', sub: 'Go down. Die. Come back.',
        lead: 'The cage waits on its chain. Rooms below it, an Ashwalk on the far side.' },
      anvil: { name: 'The Anvil', sub: 'Smelt carried blueprints.',
        lead: 'Hammer, bench, and the cinders to pay for the work.' },
      ledger: { name: 'The Ledger', sub: 'What the fire remembers.',
        lead: 'A page for every thing that has tried to put you out, and the tell it gave before it swung.' },
      quench: { name: 'The Quench', sub: 'Practise what put you out.',
        lead: 'A cold tank with nothing at stake: set loose what you have killed and learn its wind-ups.' },
      embersight: { name: 'The Ember-Sight', sub: 'See who still carries what you are owed.',
        lead: 'The brazier shows what is still owed — one debt at first, more as the Ledger fills. The rest change when you look away.' },
      kiln: { name: 'The Kiln', sub: 'Temper the forge.', lead: 'The forge fire, banked high.' }
    },

    // 0.2 Heat: the difficulty you carry down. Beating the Ironbound at your highest Heat wins a Coal for the next tier.
    HEAT: { max: 5, dmg: 0.18, cinder: [1, 1, 2, 2, 3, 3], mend: 0.12 },
    // 0.2 Kiln: permanent cinder sink. Each tier raises the odds gear offered to you comes out tempered.
    KILN: { costs: [30, 55, 90, 140, 200], odds: [0.12, 0.24, 0.36, 0.48, 0.60], temprice: 0.3, boonMul: 2 },

    // Ashwalk bell: time the Swift vault allows
    SWIFT_BELL: 150,
    VAULT_CINDERS: 12,
    START_HP: 100,
    ROOM_COUNT: 6
  };
})(window.AW);
