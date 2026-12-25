/* Ashwright data: weapons, skills, masks, enemies, blueprints, room tiles */
(function (AW) {
  'use strict';
  const T = (id, tags, rows) => ({ id, tags, rows: rows.map(r => r.padEnd(32, '.').slice(0, 32)) });

  AW.DATA = {
    title: 'Ashwright', version: '0.1', stratum: 'THE SLAGFIELDS',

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
      quickbellows: { name: 'Quick Bellows', desc: 'Your skill recharges 30% faster.' }
    },

    // ---------------- blueprints (found in the deep, delivered at an Ashwalk, smelted at the Anvil) ----------------
    blueprints: {
      bp_hook: { kind: 'weapon', ref: 'hook', cost: 14, carriers: ['scrap'], where: 'a Scrapwalker' },
      bp_hatchet: { kind: 'weapon', ref: 'hatchet', cost: 16, carriers: ['ironbound', 'spitter'], where: 'the Ironbound' },
      bp_kiln: { kind: 'skill', ref: 'kiln', cost: 18, carriers: ['ironbound', 'hound'], where: 'the Ironbound' },
      bp_afterburn: { kind: 'mask', ref: 'afterburn', cost: 12, carriers: ['scrap', 'hound'], where: 'a Scrapwalker' },
      bp_longarm: { kind: 'mask', ref: 'longarm', cost: 12, carriers: ['hound'], where: 'a Cinder Hound' },
      bp_feast: { kind: 'mask', ref: 'feast', cost: 12, carriers: ['spitter'], where: 'a Slagspitter' },
      bp_quickbellows: { kind: 'mask', ref: 'quickbellows', cost: 12, carriers: ['scrap', 'spitter'], where: 'a Scrapwalker' }
    },

    // ---------------- enemies ----------------
    enemies: {
      scrap: {
        name: 'Scrapwalker', hp: 46, speed: 62, w: 30, h: 48, poise: false,
        cinder: 0.35, spark: [1, 2],
        lore: 'A hull that forgot whose it was. It walks toward warmth and swings like a door.',
        attacks: {
          heave: { name: 'Heave', tell: 'glint', windup: 0.58, active: 0.12, recover: 0.70, dmg: 13, reach: 84, h: 58, knock: 240 },
          sweep: { name: 'Low Sweep', tell: 'glint', windup: 0.44, active: 0.10, recover: 0.54, dmg: 10, reach: 76, h: 34, knock: 190 }
        }
      },
      spitter: {
        name: 'Slagspitter', hp: 32, speed: 58, w: 30, h: 40, poise: false,
        cinder: 0.4, spark: [1, 2],
        lore: 'A cracked vessel that could not hold what it was given, so it gives it back.',
        attacks: {
          spit: { name: 'Spit', tell: 'orb', windup: 0.62, active: 0.05, recover: 0.92, dmg: 10, shots: 2, gap: 0.17, projSpeed: 310 }
        }
      },
      hound: {
        name: 'Cinder Hound', hp: 36, speed: 96, w: 40, h: 28, poise: false,
        cinder: 0.4, spark: [2, 2],
        lore: 'It does not chase. It decides, and then it is already there.',
        attacks: {
          lunge: { name: 'Lunge', tell: 'ring', windup: 0.66, active: 0.30, recover: 0.78, dmg: 15, speed: 560, range: 240, h: 40 }
        }
      },
      ironbound: {
        name: 'The Ironbound', hp: 300, speed: 42, w: 58, h: 78, poise: true, elite: true,
        cinder: 4, spark: [5, 6],
        lore: 'Older than the stratum. Still soldering itself together. It does not fall; it settles.',
        attacks: {
          slam: { name: 'Slam', tell: 'ring', windup: 0.86, active: 0.12, recover: 0.92, dmg: 20, radius: 122, knock: 420 },
          cleave: { name: 'Double Cleave', tell: 'glint', windup: 0.62, active: 0.10, recover: 0.30, dmg: 12, reach: 108, h: 84, knock: 280, second: 0.36 },
          charge: { name: 'Charge', tell: 'ring', windup: 0.80, active: 0.46, recover: 0.88, dmg: 22, speed: 420, range: 420, h: 78, knock: 460 }
        }
      }
    },

    // ---------------- room tiles (32 cols x 10 rows, 40px tiles) ----------------
    // # solid  = one-way platform  p player start  e enemy anchor  E elite anchor  c chest  x exit door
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
      ])
    ],

    stations: {
      lift: { name: 'The Lift', sub: 'Go down. Die. Come back.' },
      anvil: { name: 'The Anvil', sub: 'Smelt carried blueprints.' },
      ledger: { name: 'The Ledger', sub: 'What the fire remembers.' },
      quench: { name: 'The Quench', sub: 'Practise what put you out.' },
      embersight: { name: 'The Ember-Sight', sub: 'See who still carries what you are owed.' }
    },

    // Ashwalk bell: time the Swift vault allows
    SWIFT_BELL: 150,
    VAULT_CINDERS: 12,
    START_HP: 100,
    ROOM_COUNT: 6
  };
})(window.AW);
