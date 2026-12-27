/* Ashwright — game: player, combat, enemies, rooms, forge, quench, drawing */
(function (AW) {
  'use strict';
  const U = AW.U, D = AW.DATA, In = AW.In;
  const TILE = 40, COLS = 32, ROWS = 10, ROOM_W = COLS * TILE, ROOM_H = ROWS * TILE, WORLD_H = 400, VIEW_H = 340;
  const GRAV = 1700, JUMP_V = -680, GROUND = 320, SPEED = 215, STEP = 1 / 60;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sgn = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
  const clamp = U.clamp;

  const G = AW.Game = {
    mode: 'forge', paused: false, t: 0, freeze: 0, shakeAmt: 0,
    canvas: null, ctx: null, dpr: 1, viewW: 960, viewH: 400, camX: 0, camXTarget: 0,
    meta: null, run: null, room: null, enemies: [], projs: [], pickups: [], particles: [], texts: [], fires: [],
    player: null, eid: 1, forge: null, dieT: 0, dieInfo: null, quenchId: null, quenchT: 0, lastTs: 0, acc: 0, totems: [],
    screenFlash: 0, emberT: 0, vig: null
  };

  // ---------------------------------------------------------------- helpers
  function hasMask(id) { return !!(G.run && G.run.masks.indexOf(id) >= 0); }
  // 0.3 strata: the stratum at a depth, and how deep the game goes
  function strata() { return D.strata && D.strata.length ? D.strata : [{ id: 'slag', name: 'THE SLAGFIELDS', short: 'Slagfields' }]; }
  function stratumAt(depth) { const S = strata(); return S[Math.max(0, Math.min(S.length - 1, depth | 0))] || S[0]; }
  function lastDepth() { return strata().length - 1; }
  function weightedPick(list) { let r = Math.random(), acc = 0; for (const it of list) { acc += it[1]; if (r < acc) return it[0]; } return list[list.length - 1][0]; }
  // boss phases: the last entry whose `at` the hp fraction is at or under (phases[0] is full health)
  function bossPhase(e) {
    const ph = e.def.phases; if (!ph || !ph.length) return { wind: 1, cdMul: 1, close: [], far: [] };
    const frac = e.hp / e.maxhp; let out = ph[0];
    for (const q of ph) if (frac <= (q.at == null ? 1.01 : q.at)) out = q;
    return out;
  }
  // raise the deepest stratum the Lift can reach (depth is 1-based in meta)
  G.unlockDepth = function (depthIdx) {
    const nd = Math.min(strata().length, depthIdx + 2);
    if ((G.meta.depth || 1) < nd) {
      G.meta.depth = nd; G.saveSoon();
      toast('The lift can go deeper — ' + stratumAt(nd - 1).name.toLowerCase());
      AW.sfx('unlock');
      return true;
    }
    return false;
  };
  function newPlayer(x, y) {
    return {
      x: x, y: y, vx: 0, vy: 0, w: 26, h: 38, face: 1, onGround: false, onPlatform: false, platformStand: false,
      state: 'idle', t: 0, swing: 0, swingDef: null, swung: false, hitSet: new Set(), comboNext: 0, comboT: 0,
      rollDir: 1, rollCD: 0, invuln: 0, flash: 0, dropT: 0, coyote: 0, trailT: 0, stepT: 0,
      bufAtk: 0, bufRoll: 0, bufSkill: 0, bufJump: 0, wardT: 0, landT: 0, hullT: 0
    };
  }
  function toast(msg) { if (AW.UI && AW.UI.toast) AW.UI.toast(msg); }
  function addP(o) { G.particles.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, life: 0.5, max: 0.5, size: 3, color: '#ffb347', grav: 0, shape: 'circle' }, o)); }
  function addText(x, y, txt, color, crit) { G.texts.push({ x: x, y: y, txt: String(txt), t: 0, life: 0.75, color: color || '#ffe6c4', size: crit ? 20 : 15, vy: crit ? -70 : -52 }); }
  function shake(v) { G.shakeAmt = Math.max(G.shakeAmt, v); }
  function hitstop(v) { G.freeze = Math.max(G.freeze, v); }
  function burst(x, y, n, color, spd) {
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), s = rnd(0.3, 1) * (spd || 240); addP({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: rnd(0.25, 0.6), max: 0.6, size: rnd(2, 4.5), color: color || '#ffb347', grav: 520 }); }
  }
  function sparks(x, y, dir, crit) {
    for (let i = 0; i < (crit ? 14 : 8); i++) addP({ x: x, y: y, vx: dir * rnd(70, 330) + rnd(-40, 40), vy: rnd(-230, 90), life: rnd(0.18, 0.42), max: 0.42, size: rnd(2, 4), color: crit ? '#fff3d0' : '#ffb347', grav: 600 });
  }

  // ---------------------------------------------------------------- save helper
  G.saveSoon = function () { AW.saveMeta(G.meta); };

  // ---------------------------------------------------------------- forge
  G.initForge = function () {
    G.mode = 'forge'; G.paused = false; G.run = null; G.room = null;
    G.enemies = []; G.projs = []; G.pickups = []; G.fires = []; G.particles = []; G.texts = [];
    G.forge = {
      floor: GROUND,
      grid: (function () { const g = []; for (let r = 0; r < ROWS; r++) { const line = []; for (let c = 0; c < COLS; c++) line.push(r >= 8 ? '#' : '.'); g.push(line); } return g; })(),
      stations: [
        { id: 'lift', x: 150 }, { id: 'anvil', x: 392 }, { id: 'ledger', x: 634 }, { id: 'quench', x: 876 },
        { id: 'kiln', x: 1000 },  // between the Quench and the Ember-Sight: clear of the thumb buttons, only open once the Ironbound has been put out
        { id: 'embersight', x: 1124 }
      ],
      near: null,
      props: makeProps(1337),
      smelt: null, hammerT: 0
    };
    G.player = newPlayer(270, GROUND);
    G.camX = 0; G.camXTarget = 0;
  };

  // station proximity + interaction (called in stepForge)
  function stepForge(dt) {
    updatePlayer(dt, false);
    const p = G.player;
    if (G.forge.hammerT > 0) G.forge.hammerT = Math.max(0, G.forge.hammerT - dt);
    let near = null, best = 999;
    for (const s of G.forge.stations) { if (s.id === 'kiln' && !kilnOpen()) continue; const d = Math.abs(p.x - s.x); if (d < 58 && d < best) { best = d; near = s; } }
    G.forge.near = near;
    const act = In.pressed.attack || In.pressed.use;
    if (G.forge.smelt) {
      const ax = G.forge.stations[1].x;
      if (Math.abs(p.x - ax) > 78 || !p.onGround) { G.forge.smelt = null; return; } // walked away: back on the bench
      if (act) { hammerOnce(); return; }
      if (In.pressed.roll) { G.forge.smelt = null; AW.sfx('ui'); toast('Put back on the bench'); return; }
      return; // a blueprint is on the anvil: the other stations wait
    }
    if (near && act) { AW.sfx('ui'); AW.UI.openStation(near.id); }
  }

  // lay a delivered blueprint on the anvil; the cinders are paid when the last hammer blow lands
  G.layOnAnvil = function (id) {
    const b = D.blueprints[id];
    if (!b || !G.meta.blueprints[id].found || G.meta.blueprints[id].smelted) return false;
    if (G.meta.cinders < b.cost) { AW.sfx('deny'); toast('Not enough cinders — ' + b.cost + ' needed'); return false; }
    G.forge.smelt = { id: id, hits: 0, need: 3 };
    AW.sfx('ui');
    toast('Lay on the anvil — STRIKE to hammer');
    return true;
  };
  function hammerOnce() {
    const sm = G.forge.smelt; if (!sm) return;
    const ax = G.forge.stations[1].x, ay = GROUND;
    sm.hits++; G.forge.hammerT = 0.22;
    sparks(ax - 4, ay - 28, 0, false);
    burst(ax - 2, ay - 26, 5, '#ffd27a', 150);
    shake(3); AW.sfx('hit');
    if (sm.hits < sm.need) return;
    const b = D.blueprints[sm.id];
    if (G.meta.cinders < b.cost) { G.forge.smelt = null; AW.sfx('deny'); toast('Not enough cinders — ' + b.cost + ' needed'); return; }
    G.meta.cinders -= b.cost;
    G.meta.blueprints[sm.id].smelted = true;
    G.forge.smelt = null;
    G.saveSoon();
    AW.sfx('unlock');
    toast(G.bpName(sm.id) + ' smelted — hung on the rack');
    burst(ax, ay - 40, 22, '#ffd27a', 260);
    shake(5);
  }

  // ---------------------------------------------------------------- run lifecycle
  G.descend = function () {
    // only carry gear the forge has actually unlocked (a reset save or stale flag can point at a locked item)
    const unlocked = G.unlockedGear();
    const pick = (ref, kind, fallback) => (unlocked.some(g => g.kind === kind && g.ref === ref) ? ref : fallback);
    G.startWeapon = pick(G.startWeapon, 'weapon', 'cleaver');
    G.startSkill = pick(G.startSkill, 'skill', 'bellows');
    // 0.3: the Lift descends only as deep as meta.depth has unlocked (flags.startStratum is 1-based)
    const pickD = Math.min(G.meta.depth || 1, (G.meta.flags && G.meta.flags.startStratum) || 1);
    const startDepth = Math.max(0, Math.min(lastDepth(), pickD - 1));
    const run = {
      seed: U.newSeed(), depth: startDepth, rooms: null, roomIdx: 0, roomTotal: D.ROOM_COUNT || 6, t: 0, floorT: 0, unbroken: true, afterburnT: 0,
      hp: D.START_HP, maxhp: D.START_HP, sparks: 0, cindersHeld: 0, carried: null, kills: 0,
      weapons: [G.startWeapon], curW: 0, skill: G.startSkill, masks: [], skillCD: 0, wb: 0, hull: null,
      heat: Math.min(G.meta.heatMax || 0, D.HEAT.max, Math.max(0, G.meta.heat || 0)), tempered: {}, newAttacks: {}, seenEnemy: {}
    };
    G.run = run;
    G.player = newPlayer(210, GROUND);
    G.player.hp = run.hp;
    G.meta.runs++;
    G.saveSoon();
    AW.sfx('ui');
    // the ride down, then the threshold room
    G.mode = 'lift'; G.liftT = 0; G.paused = false; G.room = null;
    G.enemies = []; G.projs = []; G.pickups = []; G.fires = []; G.particles = []; G.texts = []; G.totems = [];
    G.camX = 0; G.camXTarget = 0;
  };

  function stepLift(dt) {
    G.liftT += dt;
    const p = G.player;
    if (p) { p.x = G.camX + G.viewW * 0.5; p.y = GROUND; p.vx = 0; p.vy = 0; p.onGround = true; p.state = 'idle'; }
    if (Math.random() < 0.6) addP({ x: p.x + rnd(-120, 120), y: rnd(110, GROUND - 16), vx: rnd(-10, 10), vy: -rnd(180, 380), life: 0.42, max: 0.42, size: rnd(1, 2.6), color: '#a9cbdc', grav: 0 });
    if (G.liftT >= 0.95) enterAshwalk('entry');
  }

  G.enterStratum = function () {
    const run = G.run;
    run.rooms = AW.Gen.build(run.seed, run.depth).rooms;
    // run.t is the whole run's clock (never resets going down); run.floorT is this floor's, which is what the Swift vaults are set against
    run.floorT = 0; run.unbroken = true;
    run.roomTotal = D.ROOM_COUNT || 6; // one room per column, whatever the forks
    G.player.hp = run.hp; // no full heal here: the Threshold mends (and Heat's mend cost means something when you arrive hurt)
    run.roomIdx = 0;
    loadRoom(0);
    G.mode = 'run'; G.paused = false;
  };

  G.abandonRun = function () {
    if (!G.run) { G.initForge(); return; }
    G.saveSoon(); // walking away from a run is not a death: the Ledger's "put out" is for the things that put you out
    G.initForge();
    if (AW.UI.onForge) AW.UI.onForge();
  };

  // ---------------------------------------------------------------- rooms
  function loadRoom(i) {
    const run = G.run, room = run.rooms[i];
    run.roomIdx = i;
    G.room = room;
    G.enemies = []; G.projs = []; G.pickups = []; G.fires = []; G.particles = []; G.texts = []; G.totems = [];
    room.bpDropped = false;
    if (!room.urns) room.urns = [];
    if (!room.shrines) room.shrines = [];
    if (!room.hazards) room.hazards = [];
    room.urns.forEach(u => { u.broken = false; });
    room.shrines.forEach(s => { s.used = false; });
    if (!room.props) room.props = makeProps((run.seed ^ (i * 7919 + 17)) >>> 0);
    const p = G.player;
    p.x = room.start ? room.start.col * TILE + 20 : 54;
    p.y = GROUND; p.vx = 0; p.vy = 0; p.state = 'idle'; p.invuln = 0.4; p.onGround = true; p.face = 1; p.comboT = 0;
    G.camX = 0; G.camXTarget = 0;
    room.enemies = [];
    for (const sp of room.spawns) {
      const e = makeEnemy(sp.type, sp.col * TILE + 20, GROUND, sp.elite);
      G.enemies.push(e);
    }
    room.cleared = G.enemies.length === 0;
    // ledger: seen
    for (const e of G.enemies) markSeen(e.type);
  }

  function markSeen(type) {
    const m = G.meta;
    let L = m.ledger[type];
    if (!L) L = m.ledger[type] = { seen: true, killed: 0, deaths: 0, attacks: {}, lastAttack: null };
    L.seen = true;
    if (G.run) G.run.seenEnemy[type] = true;
    G.saveSoon();
  }

  function makeEnemy(type, x, y, isElite) {
    const def = D.enemies[type];
    // an elite spawn can be a bigger, tougher version of a body that also walks the pool as an ordinary enemy
    // (the Vats' elite Vat Brute): eliteHp / eliteScale in data.js, otherwise the type's own numbers
    const ehp = isElite && def.eliteHp ? def.eliteHp : def.hp;
    const scl = isElite && def.eliteScale ? def.eliteScale : 1;
    return {
      id: G.eid++, type: type, def: def, x: x, y: y, vx: 0, vy: 0, w: def.w * scl, h: def.h * scl, face: -1,
      // elite is per-spawn (the E anchor) as well as per-type: a Vat Brute is an ordinary body in the Vats pool
      // and the Vats' elite when it stands on the E anchor, so everything elite-keyed reads e.elite, not def.elite
      elite: !!isElite || !!def.elite, scale: scl,
      hp: ehp, maxhp: ehp, state: 'chase', t: 0, atkId: null, atk: null, hitDone: false, hit2: false,
      cd: rnd(0.3, 0.9), flash: 0, staggerT: 0.22, hpShow: 0, dashDir: 1, dashLeft: 0, spawnT: 0.25
    };
  }

  // the way out of a cleared room: the read-through of its `next` column (empty = the stratum is done)
  function goRoom(i) { loadRoom(i); AW.sfx('ui'); }
  function enterNext() {
    const run = G.run, room = G.room;
    const nxt = (room && room.next) || [];
    if (!nxt.length) {
      // 0.3 C3: the last room of a stratum that is not the deepest leads to a mid-run Ashwalk
      if (run.depth < lastDepth()) enterAshwalk('between');
      else G.reachAshwalk();
      return;
    }
    goRoom(nxt[0]);
  }

  G.reachAshwalk = function () {
    const run = G.run, m = G.meta;
    const res = {
      time: run.t, floorTime: run.floorT || 0, swift: (run.floorT || 0) <= D.SWIFT_BELL, unbroken: run.unbroken,
      kills: run.kills, sparks: run.sparks, bp: run.carried,
      cindersHeld: run.cindersHeld, bpDelivered: null, totalCinders: 0
    };
    if (run.carried) { m.blueprints[run.carried].found = true; m.stats.blueprintsDelivered++; res.bpDelivered = run.carried; }
    const banked = hasMask('deepbank') ? Math.round(run.cindersHeld * 1.3) : run.cindersHeld;
    res.cindersHeld = banked;
    m.cinders += banked; m.totalCinders += banked;
    res.totalCinders = m.cinders;
    if (m.bestTime == null || run.t < m.bestTime) m.bestTime = run.t;
    // 0.3: reaching the Ashwalk of the deepest stratum clears it — the Lift goes one stratum deeper
    if (run.depth >= lastDepth()) G.unlockDepth(run.depth);
    run.cindersHeld = 0; run.carried = null;
    G.saveSoon();
    AW.sfx('bell');
    enterAshwalk('exit', res);
  };

  // ---------------------------------------------------------------- the ashwalk: a safe room (threshold + after the stratum)
  // You walk it: mask plinths at the top, vaults / whetstone / the way home after.
  const ASH_PLINTH = [360, 520, 680], ASH_SWIFT = 380, ASH_UNBROKEN = 700, ASH_WHET = 990, ASH_DOOR = 1180;

  function ashGrid() {
    const g = [];
    for (let r = 0; r < ROWS; r++) { const line = []; for (let c = 0; c < COLS; c++) line.push(r >= 8 ? '#' : '.'); g.push(line); }
    for (let c = 3; c < 6; c++) g[5][c] = '=';
    for (let c = 23; c < 26; c++) g[5][c] = '=';
    return g;
  }

  // phase: 'entry' (the Threshold before a stratum) · 'between' (the mid-run Ashwalk, 0.3 C3: mends, one mask) ·
  //        'exit' (the Ashwalk after the last room of the run: banks, delivers, vaults, whetstone, home)
  function enterAshwalk(phase, res) {
    const run = G.run;
    if (!run) return;
    G.ash = { phase: phase, res: res || null, offer: [], taken: null, opened: {}, t: 0, seed: 0 };
    if (phase === 'entry' || phase === 'between') {
      // one mask off the plinths while you wear fewer than three (the Threshold is the first of these)
      G.ash.offer = run.masks.length < 3 ? G.maskOffer(3) : [];
      // hull mended at the Ashwalk — less of it mends the hotter you came down (Heat's mend cost bites here now)
      const mend = Math.round(run.maxhp * Math.max(0.2, 1 - D.HEAT.mend * ((run && run.heat) || 0)));
      run.hp = Math.min(run.maxhp, run.hp + mend);
    }
    G.room = {
      index: -1, purpose: 'ashwalk', tileId: 'ashwalk', grid: ashGrid(),
      props: makeProps(phase === 'exit' ? 7717 : phase === 'between' ? 5151 : 4242), spawns: [], cleared: true, chestOpen: true,
      urns: [], shrines: [], hazards: []
    };
    G.enemies = []; G.projs = []; G.pickups = []; G.fires = []; G.particles = []; G.texts = []; G.totems = [];
    G.player = newPlayer(120, GROUND);
    G.player.hp = run.hp;
    G.camX = 0; G.camXTarget = 0;
    G.mode = 'ash'; G.paused = false;
  }

  // the right door of the mid-run Ashwalk: down one stratum, fresh clock, held hull and everything else kept
  G.descendDeeper = function () {
    const run = G.run; if (!run) return;
    if (run.depth >= lastDepth()) { G.reachAshwalk(); return; }
    run.depth++;
    AW.sfx('ui');
    toast('Down again — ' + stratumAt(run.depth).name.toLowerCase());
    G.enterStratum();
  };

  function takeMask(i) {
    const A = G.ash, run = G.run;
    if (!A || !A.offer) return;
    const id = A.offer[i];
    if (!id || A.taken != null) return;
    A.taken = i;
    const x = ASH_PLINTH[i];
    G.applyMask(id);
    burst(x, GROUND - 56, 20, '#ffd27a', 240);
    ringFx(x, GROUND - 42, 46, '#ffd27a');
  }

  function openVault(which) {
    const A = G.ash, m = G.meta, res = A.res;
    if (!res || A.opened[which]) return;
    A.opened[which] = true;
    const x = which === 'swift' ? ASH_SWIFT : ASH_UNBROKEN;
    G.addCinders(D.VAULT_CINDERS * cinderMul());
    if (which === 'swift') m.stats.vaultsSwift++; else m.stats.vaultsUnbroken++;
    G.saveSoon();
    AW.sfx('vault');
    burst(x, GROUND - 44, 18, '#ffd27a', 240);
    toast((which === 'swift' ? 'Swift vault' : 'Unbroken vault') + ': +' + (D.VAULT_CINDERS * cinderMul()) + ' cinders — take one');
    spawnGearChoice(G.gearOffer(), x, 'vault-' + which);
  }

  function stepAsh(dt) {
    const p = G.player, A = G.ash;
    if (!A || !p) return;
    A.t += dt;
    updatePlayer(dt, false);
    updatePickups(dt);
    const act = In.pressed.attack || In.pressed.use;
    if (act && tryPickGear()) { return; }
    if (p.x > ASH_DOOR - 26) {
      if (A.phase === 'entry') G.enterStratum();
      else if (A.phase === 'between') G.descendDeeper();
      else G.returnToForge();
      return;
    }
    if (A.phase === 'entry' || A.phase === 'between') {
      // walk up to a plinth and press STRIKE to lift the mask off it
      if (A.taken == null && p.onGround && act && A.offer.length) {
        for (let i = 0; i < A.offer.length; i++) if (Math.abs(p.x - ASH_PLINTH[i]) < 40) { takeMask(i); break; }
      }
      return;
    }
    const res = A.res || {};
    if (res.swift && !A.opened.swift && p.onGround && Math.abs(p.x - ASH_SWIFT) < 38) openVault('swift');
    if (res.unbroken && !A.opened.unbroken && p.onGround && Math.abs(p.x - ASH_UNBROKEN) < 38) openVault('unbroken');
    if (p.onGround && Math.abs(p.x - ASH_WHET) < 40 && act) {
      if (G.whetstone()) { burst(ASH_WHET, GROUND - 42, 14, '#ffe6b0', 200); shake(3); }
    }
  }

  G.returnToForge = function () {
    G.run = null;
    G.initForge();
    G.saveSoon();
    if (AW.UI.onForge) AW.UI.onForge();
  };

  // ---------------------------------------------------------------- masks / gear
  G.unlockedMasks = function () {
    const out = [];
    for (const id in D.masks) {
      const def = D.masks[id];
      if (def.starter) { out.push(id); continue; }
      const bp = bpFor('mask', id);
      if (bp && G.meta.blueprints[bp].smelted) out.push(id);
    }
    return out;
  };
  G.unlockedGear = function () {
    const out = [];
    for (const id in D.weapons) { const def = D.weapons[id]; if (def.starter || smeltedFor('weapon', id)) out.push({ kind: 'weapon', ref: id, name: def.name, desc: def.desc }); }
    for (const id in D.skills) { const def = D.skills[id]; if (def.starter || smeltedFor('skill', id)) out.push({ kind: 'skill', ref: id, name: def.name, desc: def.desc }); }
    return out;
  };
  function bpFor(kind, ref) { for (const id in D.blueprints) if (D.blueprints[id].kind === kind && D.blueprints[id].ref === ref) return id; return null; }
  function smeltedFor(kind, ref) { const bp = bpFor(kind, ref); return !!(bp && G.meta.blueprints[bp].smelted); }
  G.bpName = function (id) { const b = D.blueprints[id]; if (!b) return id; const d = b.kind === 'mask' ? D.masks[b.ref] : b.kind === 'weapon' ? D.weapons[b.ref] : D.skills[b.ref]; return d.name; };
  G.bpKindLabel = function (id) { const k = D.blueprints[id].kind; return k === 'mask' ? 'Mask' : k === 'weapon' ? 'Weapon' : 'Skill'; };
  G.bpDesc = function (id) { const b = D.blueprints[id]; const d = b.kind === 'mask' ? D.masks[b.ref] : b.kind === 'weapon' ? D.weapons[b.ref] : D.skills[b.ref]; return d.desc; };

  G.maskOffer = function (n) {
    const pool = G.unlockedMasks().filter(id => !(G.run && G.run.masks.indexOf(id) >= 0));
    return U.shuffle(Math.random, pool).slice(0, n || 3);
  };
  G.applyMask = function (id) {
    if (!G.run || G.run.masks.indexOf(id) >= 0) return;
    G.run.masks.push(id);
    if (id === 'glass') { G.run.maxhp = Math.max(40, G.run.maxhp - 20); G.run.hp = Math.min(G.run.hp, G.run.maxhp); }
    AW.sfx('unlock');
    toast('Mask: ' + D.masks[id].name);
  };

  // small boons that are not gear: also what a warm shrine offers (pick one of two on the floor)
  const BOONS = [
    { kind: 'sparks', ref: 'sparks', name: 'Spark Cache', desc: 'A handful of loose sparks. Ten more for the Whetstone.' },
    { kind: 'heal', ref: 'draught', name: 'Ember Draught', desc: 'A swallow of something warm. Restores 14 health.' },
    { kind: 'maxhp', ref: 'core', name: 'Stouter Hull', desc: 'Bolted-on plate. +12 maximum health for this run.' }
  ];
  G.gearOffer = function () {
    const run = G.run;
    const pool = G.unlockedGear().filter(it => {
      if (!run) return true;
      if (it.kind === 'weapon') return run.weapons.indexOf(it.ref) < 0;   // anything already in hand is not an offer
      return run.skill !== it.ref;
    });
    const out = U.shuffle(Math.random, pool).slice(0, 3);
    for (let i = 0; out.length < 3 && i < BOONS.length; i++) out.push(Object.assign({}, BOONS[i]));
    // 0.2 Kiln: a hotter forge tempers some of what it offers you (weapons + boons, not skills)
    const od = kilnOdds();
    if (od > 0) for (const it of out) if (it.kind !== 'skill' && Math.random() < od) it.tempered = true;
    return out;
  };
  G.applyGear = function (opt) {
    const run = G.run; if (!run) return;
    const tp = !!opt.tempered, bm = tp ? D.KILN.boonMul : 1;
    if (opt.kind === 'weapon') {
      if (run.weapons.indexOf(opt.ref) >= 0) {
        if (tp && run.tempered && !run.tempered[opt.ref]) {
          run.tempered[opt.ref] = true; toast('Tempered ' + opt.name + ' — +' + Math.round(D.KILN.temprice * 100) + '% damage');
        } else toast('You already carry the ' + opt.name);
        return;
      }
      if (run.weapons.length < 2) run.weapons.push(opt.ref); else { run.weapons[1] = opt.ref; run.curW = 1; }
      run.curW = run.weapons.indexOf(opt.ref);
      if (tp && run.tempered) run.tempered[opt.ref] = true;
      toast((tp ? 'Tempered ' : 'Carrying the ') + opt.name + (tp ? ' — +' + Math.round(D.KILN.temprice * 100) + '% damage' : ''));
    } else if (opt.kind === 'skill') {
      run.skill = opt.ref; toast('Skill: ' + opt.name);
    } else if (opt.kind === 'sparks') {
      const n = 10 * bm; run.sparks += n; toast('+' + n + ' sparks' + (tp ? ' — tempered' : ''));
    } else if (opt.kind === 'maxhp') {
      const n = 12 * bm; run.maxhp += n; run.hp = Math.min(run.maxhp, run.hp + n); if (G.player) G.player.hp = run.hp; toast('+' + n + ' maximum health' + (tp ? ' — tempered' : ''));
    } else { const n = 14 * bm; healPlayer(n); if (tp) toast('+' + n + ' health — tempered'); }
    AW.sfx('chest');
  };
  G.swapWeapon = function () {
    const run = G.run; if (!run) return;
    if (hullDef()) { toast('Both hands on the hull'); return; }
    if (run.weapons.length < 2) return;
    run.curW = (run.curW + 1) % run.weapons.length;
    AW.sfx('ui'); toast(D.weapons[run.weapons[run.curW]].name);
  };
  G.addCinders = function (n) { G.meta.cinders = Math.max(0, G.meta.cinders + n); G.meta.totalCinders += Math.max(0, n); G.saveSoon(); };
  G.whetCost = 10;
  G.whetstone = function () {
    const run = G.run; if (!run) return false;
    if (run.wb >= 3) { toast('This weapon is already keen'); return false; }
    if (run.sparks < G.whetCost) { toast('Not enough sparks'); AW.sfx('deny'); return false; }
    run.sparks -= G.whetCost; run.wb++;
    AW.sfx('unlock'); toast('Tempered: +15% damage (' + (run.wb * 15) + '%)');
    return true;
  };

  // ---------------------------------------------------------------- quench
  G.startQuench = function (enemyId) {
    G.quenchId = enemyId;
    // count the drills so the Quench sheet can show how long you have worked on this one
    const QL = G.meta.ledger[enemyId] || (G.meta.ledger[enemyId] = { seen: true, killed: 0, deaths: 0, attacks: {} });
    QL.drills = (QL.drills || 0) + 1; G.saveSoon();
    const def = D.enemies[enemyId];
    const tile = D.tiles.find(t => t.id === 'flat_ash');
    const p = AW.Gen.parse(tile);
    const room = { index: 0, purpose: 'quench', tileId: tile.id, tile: tile, grid: p.grid, spawns: [], start: { col: 2, row: 7 }, chest: null, exit: null, cleared: false, enemies: [], chestOpen: true, urns: [], shrines: [], hazards: [], props: makeProps(4242) };
    G.room = room;
    G.run = { quench: true, hp: D.START_HP, maxhp: D.START_HP, masks: [], weapons: ['cleaver'], curW: 0, skill: 'bellows', skillCD: 0, wb: 0, sparks: 0, cindersHeld: 0, carried: null, t: 0, unbroken: true, afterburnT: 0, kills: 0, newAttacks: {}, seenEnemy: {} };
    G.player = newPlayer(120, GROUND);
    G.mode = 'quench'; G.paused = false;
    G.quenchT = 0;
    resetQuench();
    if (AW.UI.onQuench) AW.UI.onQuench(true);
  };
  function resetQuench() {
    G.enemies = []; G.projs = []; G.pickups = []; G.fires = []; G.particles = []; G.texts = [];
    const type = G.quenchId;
    const e = makeEnemy(type, 640, GROUND);
    e.cd = 0.6;
    G.enemies.push(e);
    markSeen(type);
    const p = G.player;
    p.x = 140; p.y = GROUND; p.vx = 0; p.vy = 0; p.state = 'idle'; p.invuln = 0.6; p.hp = D.START_HP; p.face = 1;
    if (G.run) G.run.hp = G.run.maxhp; // the tank mends fully between rounds (HUD + damage read run.hp)
    G.quenchT = 0;
  }
  G.resetQuench = resetQuench;
  G.exitQuench = function () {
    G.initForge();
    if (AW.UI.onForge) AW.UI.onForge();
  };

  // ---------------------------------------------------------------- death
  function die(killerType, atkId) {
    const run = G.run, m = G.meta;
    if (G.mode !== 'run') return;
    const p = G.player;
    p.hp = 0;
    G.mode = 'dying'; G.dieT = 0;
    m.deaths++;
    // 0.3: a room's place on the path is its column + 1 (a fork column holds two rooms, only one is visited)
    const roomNo = G.room && G.room.col != null ? G.room.col + 1 : run.roomIdx + 1;
    const rooms = run.roomTotal || (D.ROOM_COUNT || 6);
    if (killerType) {
      const L = m.ledger[killerType] || (m.ledger[killerType] = { seen: true, killed: 0, deaths: 0, attacks: {} });
      L.deaths++; if (atkId) L.lastAttack = atkId;
      G.dieInfo = {
        killer: killerType, attack: atkId, newAttack: !!(atkId && run.newAttacks[killerType + ':' + atkId]),
        deaths: L.deaths, cindersLost: run.cindersHeld, bpLost: run.carried, time: run.t, room: roomNo,
        rooms: rooms, kills: run.kills, depth: run.depth
      };
    } else {
      G.dieInfo = { killer: null, attack: null, newAttack: false, deaths: 0, cindersLost: run.cindersHeld, bpLost: run.carried, time: run.t, room: roomNo, rooms: rooms, kills: run.kills, depth: run.depth };
    }
    G.saveSoon();
    AW.sfx('die');
    shake(10); hitstop(0.12);
    burst(p.x, p.y - 20, 26, '#ffb347', 320);
    burst(p.x, p.y - 20, 10, '#fff3d0', 180);
  }
  G.afterRecap = function (action) {
    // called by the recap sheet
    if (action === 'quench' && G.dieInfo && G.dieInfo.killer) { G.startQuench(G.dieInfo.killer); return; }
    G.returnToForge();
  };

  // ---------------------------------------------------------------- player update
  function updatePlayer(dt, combat) {
    const p = G.player, run = G.run;
    p.invuln = Math.max(0, p.invuln - dt);
    p.rollCD = Math.max(0, p.rollCD - dt);
    p.flash = Math.max(0, p.flash - dt);
    p.coyote = Math.max(0, p.coyote - dt);
    p.wardT = Math.max(0, p.wardT - dt);
    p.dropT = Math.max(0, p.dropT - dt);
    p.landT = Math.max(0, p.landT - dt);
    p.bufAtk = Math.max(0, p.bufAtk - dt); p.bufRoll = Math.max(0, p.bufRoll - dt); p.bufSkill = Math.max(0, p.bufSkill - dt); p.bufJump = Math.max(0, p.bufJump - dt);
    if (In.pressed.jump) p.bufJump = 0.12;
    if (combat) {
      if (In.pressed.attack) p.bufAtk = 0.18;
      if (In.pressed.roll) p.bufRoll = 0.18;
      if (In.pressed.skill) p.bufSkill = 0.18;
    }
    if (p.comboT > 0) { p.comboT -= dt; if (p.comboT <= 0) p.comboNext = 0; }
    const mx = clamp(In.move.x, -1, 1);

    if (p.state === 'roll') {
      p.t += dt;
      p.vx = p.rollDir * 360;
      if (G.mode === 'run' && hasMask('trail')) {
        p.trailT -= dt;
        if (p.trailT <= 0) { p.trailT = 0.05; addFire(p.x - p.rollDir * 10, GROUND); }
      }
      if (p.t >= 0.26) { p.state = 'idle'; p.t = 0; if (hasMask('afterburn')) run.afterburnT = 1.0; }
    } else if (p.state === 'attack') {
      updateAttack(dt, p);
    } else {
      const hull = hullDef();
      const target = mx * SPEED * (hasMask('sprint') ? 1.2 : 1) * (hull ? hull.speedMul : 1), acc = p.onGround ? 2600 : 1500;
      p.vx += clamp(target - p.vx, -acc * dt, acc * dt);
      if (Math.abs(mx) > 0.25) p.face = sgn(mx);
      // 0.2 hull-swap: at a kneeling elite, STRIKE is the grab (hold to wear it), not a swing
      const brk = combat && G.mode === 'run' && !run.hull ? brokenNear(p) : null;
      if (brk) {
        // hold STRIKE to wear the hull; let go early and the same press is a swing (strike it down)
        if (In.held.attack || p.bufAtk > 0) {
          p.bufAtk = 0; p.hullT += dt;
          if (p.hullT >= 0.45) { p.hullT = 0; G.wearHull(brk); }
        } else if (p.hullT > 0) {
          p.hullT = 0;
          startSwing(p.comboT > 0 && p.comboNext ? p.comboNext : 0, p);
        }
      } else if (combat && (p.bufAtk > 0 || In.held.attack)) {
        p.bufAtk = 0; p.hullT = 0;
        startSwing(p.comboT > 0 && p.comboNext ? p.comboNext : 0, p);
      } else if (combat && (p.bufRoll > 0 || In.held.roll) && p.rollCD <= 0) {
        p.bufRoll = 0; startRoll(p);
      } else if (combat && p.bufSkill > 0 && run.skillCD <= 0) {
        p.bufSkill = 0; useSkill(p);
      } else if (Math.abs(p.vx) > 40 && p.onGround) {
        p.stepT -= dt; if (p.stepT <= 0) { p.stepT = 0.28; addP({ x: p.x, y: p.y, vx: -p.vx * 0.12, vy: rnd(-30, -8), life: 0.3, max: 0.3, size: rnd(1.5, 3), color: '#6b4a33', grav: 100 }); }
      }
      if (!brk && p.hullT > 0) p.hullT = Math.max(0, p.hullT - dt * 4); // walked out of reach: the grip slips
    }

    if (p.bufJump > 0 && (p.onGround || p.coyote > 0) && p.state !== 'roll') {
      p.bufJump = 0; p.vy = JUMP_V; p.onGround = false; p.coyote = 0; AW.sfx('jump');
      burst(p.x, p.y, 3, '#5a3f2e', 90);
    }
    if (In.pressed.drop && p.platformStand) { p.dropT = 0.22; p.y += 3; p.onGround = false; p.coyote = 0; }

    p.vy = Math.min(p.vy + GRAV * dt, 1400);
    const prevFeet = p.y;
    const wasGround = p.onGround, fallV = p.vy;
    p.x += p.vx * dt;
    resolveX(p);
    p.y += p.vy * dt;
    resolveY(p, prevFeet);
    // landing: squash the pose for a beat, scaled by how hard the fall was
    if (!wasGround && p.onGround && fallV > 260) { p.landT = 0.14; if (fallV > 560) { burst(p.x, p.y, 4, '#6b4a33', 80); } }
    if (p.onGround) p.coyote = 0.1; // standing refreshes the ledge-grace timer
    p.x = clamp(p.x, 14, ROOM_W - 14);
    if (p.y > ROOM_H + 80) { p.y = GROUND; p.vy = 0; }
  }

  function gridAt(c, r) {
    const g = G.mode === 'forge' ? G.forge.grid : G.room.grid;
    if (r < 0 || r >= ROWS) return '.';
    if (c < 0 || c >= COLS) return '#';
    return g[r][c];
  }
  function resolveX(p) {
    const top = p.y - p.h + 4, bot = p.y - 2;
    const r0 = Math.floor(top / TILE), r1 = Math.floor(bot / TILE);
    if (p.vx > 0) {
      const c = Math.floor((p.x + p.w / 2) / TILE);
      for (let r = r0; r <= r1; r++) if (gridAt(c, r) === '#') { p.x = c * TILE - p.w / 2 - 0.01; p.vx = 0; break; }
    } else if (p.vx < 0) {
      const c = Math.floor((p.x - p.w / 2) / TILE);
      for (let r = r0; r <= r1; r++) if (gridAt(c, r) === '#') { p.x = (c + 1) * TILE + p.w / 2 + 0.01; p.vx = 0; break; }
    }
  }
  function resolveY(p, prevFeet) {
    const c0 = Math.floor((p.x - p.w / 2 + 3) / TILE), c1 = Math.floor((p.x + p.w / 2 - 3) / TILE);
    p.onGround = false; p.platformStand = false;
    if (p.vy >= 0) {
      const r = Math.floor(p.y / TILE);
      for (let c = c0; c <= c1; c++) {
        const t = gridAt(c, r);
        if (t === '#' && prevFeet <= r * TILE + 12 && p.y >= r * TILE) { p.y = r * TILE; p.vy = 0; p.onGround = true; }
        else if (t === '=' && p.dropT <= 0 && prevFeet <= r * TILE + 1 && p.y >= r * TILE) { p.y = r * TILE; p.vy = 0; p.onGround = true; p.platformStand = true; }
      }
    } else {
      const r = Math.floor((p.y - p.h) / TILE);
      for (let c = c0; c <= c1; c++) if (gridAt(c, r) === '#') { p.y = (r + 1) * TILE + p.h; p.vy = 0; break; }
    }
  }
  function healPlayer(n) {
    const run = G.run; if (!run) return;
    run.hp = Math.min(run.maxhp, run.hp + n);
    if (G.player) G.player.hp = run.hp;
    addP({ x: G.player.x, y: G.player.y - 30, vx: 0, vy: -50, life: 0.5, max: 0.5, size: 5, color: '#ffd27a', grav: -60 });
  }

  // ---------------------------------------------------------------- player combat
  function curWeapon() {
    const run = G.run;
    if (run && run.hull && D.hulls[run.hull]) return { ref: run.hull, def: D.hulls[run.hull], hull: true };
    const ref = (run && run.weapons[run.curW]) || 'cleaver';
    return { ref: ref, def: D.weapons[ref] };
  }
  function hullDef() { const run = G.run; return (run && run.hull && D.hulls[run.hull]) || null; }
  // a kneeling elite you could wear (within arm's reach on the same floor)
  function brokenNear(p) {
    let best = null, bd = 104;
    for (const e of G.enemies) { if (e.state !== 'broken') continue; const d = Math.abs(e.x - p.x); if (d < bd && Math.abs(e.y - p.y) < 50) { bd = d; best = e; } }
    return best;
  }
  // 0.2 hull-swap: you let go of your own hull and wear the beaten elite's for the rest of the run
  G.wearHull = function (e) {
    const run = G.run, p = G.player; if (!run || !e || e.state !== 'broken') return;
    const id = e.type, h = D.hulls && D.hulls[id]; if (!h) return;
    if (run.hull) { toast('You already wear a hull'); return; }
    e.broken = false;
    killEnemy(e, p);                             // a kill like any other: sparks, cinders, the blueprint roll
    run.hull = id;
    run.maxhp = h.hp;
    run.hp = Math.min(run.maxhp, run.hp + (h.heal || 0));
    p.hp = run.hp;
    p.state = 'idle'; p.t = 0; p.swingDef = null; p.vy = 0; p.hullT = 0;
    hitstop(0.12); shake(12); G.screenFlash = 0.22;
    burst(p.x, p.y - 30, 30, '#ffb347', 320); ringFx(p.x, p.y - 16, 62, '#ff9a3a');
    burst(p.x, p.y - 20, 12, '#fff3d0', 180);
    AW.sfx('slam'); AW.sfx('unlock');
    toast('You wear the hull — ' + h.name);
  };
  function reachMul() { return hasMask('longarm') ? 1.22 : 1; }
  function dmgMul() {
    const run = G.run;
    let m = (1 + 0.15 * ((run && run.wb) || 0)) * (hasMask('glass') ? 1.3 : 1);
    // 0.2 Kiln: a tempered weapon offered by the forge hits harder for the whole run
    if (run && run.tempered) { const w = curWeapon(); if (w && run.tempered[w.ref]) m *= 1 + D.KILN.temprice; }
    return m;
  }
  // 0.2 Heat: the chosen difficulty (0..heatMax), read from the run
  function runHeat() { return (G.run && G.run.heat) || 0; }
  function cinderMul() { return D.HEAT.cinder[Math.min(D.HEAT.cinder.length - 1, runHeat())] || 1; }
  // 0.2 Kiln: opens the first time the Ironbound is killed; each tier raises the tempered odds
  function kilnOpen() { const L = G.meta.ledger && G.meta.ledger.ironbound; return !!(L && L.killed > 0); }
  G.kilnOpen = kilnOpen; // the UI's tap path must honour the same gate the forge walk does
  function kilnOdds() { const t = G.meta.kiln || 0; return t > 0 ? (D.KILN.odds[t - 1] || 0) : 0; }
  G.kilnCost = function () { const t = G.meta.kiln || 0; return t >= D.KILN.costs.length ? null : D.KILN.costs[t]; };
  G.kilnTemper = function () {
    const cost = G.kilnCost(); if (cost == null) return false;
    if (G.meta.cinders < cost) { AW.sfx('deny'); toast('Not enough cinders — ' + cost + ' needed'); return false; }
    G.meta.cinders -= cost; G.meta.kiln = (G.meta.kiln || 0) + 1; G.saveSoon();
    AW.sfx('unlock'); toast('The forge burns hotter — Kiln tier ' + G.meta.kiln);
    return true;
  };

  function startSwing(idx, p) {
    const w = curWeapon(), combo = w.def.combo;
    idx = ((idx % combo.length) + combo.length) % combo.length;
    p.state = 'attack'; p.t = 0; p.swing = idx; p.swingDef = combo[idx]; p.swung = false; p.hitSet.clear();
    if (!w.def.ranged) { p.vx = p.face * (p.swingDef.step || 0) * 9; }
  }

  function playerHitbox(p, s) {
    const reach = (s.reach || 80) * reachMul();
    return { x: p.face > 0 ? p.x + 2 : p.x - 2 - reach, y: p.y - 34 - (s.h || 50) / 2, w: reach, h: s.h || 50 };
  }
  function enemyBox(e) { return { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h }; }

  function updateAttack(dt, p) {
    const s = p.swingDef, w = curWeapon();
    p.t += dt;
    const brkNow = G.mode === 'run' && G.run && !G.run.hull ? brokenNear(p) : null;
    if (brkNow) p.bufAtk = 0;
    const activeEnd = s.windup + s.active;
    if (!p.swung && p.t >= s.windup) {
      p.swung = true;
      if (w.def.ranged) spawnAxe(p, s.throw);
      else AW.sfx('swing');
    }
    if (!w.def.ranged && p.swung && p.t <= activeEnd) {
      const hb = playerHitbox(p, s);
      const hbs = [hb];
      if (s.both) hbs.push({ x: p.face > 0 ? p.x - 2 - (s.reach || 80) * reachMul() : p.x + 2, y: hb.y, w: hb.w, h: hb.h });
      for (const e of G.enemies) {
        if (e.hp <= 0 || p.hitSet.has(e.id)) continue;
        const eb = enemyBox(e);
        if (hbs.some(b => U.aabb(b, eb))) {
          p.hitSet.add(e.id);
          hitEnemy(e, s.dmg * dmgMul(), s.knock || 0, p.face, s.stagger, s.pull, p);
        }
      }
      if (G.mode === 'run' && G.room && G.room.urns) {
        for (const u of G.room.urns) {
          if (u.broken) continue;
          const ux = u.col * TILE + 20, ub = { x: ux - 15, y: GROUND - 40, w: 30, h: 40 };
          if (hbs.some(b => U.aabb(b, ub))) breakUrn(u);
        }
      }
    }
    if (p.swung && p.bufSkill > 0 && G.run.skillCD <= 0) { p.bufSkill = 0; useSkill(p); }
    if (p.t >= activeEnd && p.rollCD <= 0 && (p.bufRoll > 0 || In.held.roll)) { p.bufRoll = 0; startRoll(p); return; }
    if (p.t >= activeEnd + 0.05 && !brkNow && (p.bufAtk > 0 || In.held.attack)) { p.bufAtk = 0; startSwing(p.swing + 1, p); return; }
    if (p.t >= s.windup + s.active + s.recover) {
      p.state = 'idle'; p.t = 0; p.comboT = 0.3; p.comboNext = (p.swing + 1) % w.def.combo.length;
    }
    p.vx *= 0.86;
  }

  function startRoll(p) {
    p.state = 'roll'; p.t = 0;
    p.rollDir = Math.abs(In.move.x) > 0.3 ? sgn(In.move.x) : p.face;
    p.face = p.rollDir;
    p.rollCD = 0.42 * (hasMask('swiftroll') ? 0.65 : 1); p.invuln = Math.max(p.invuln, 0.24); p.vy = 0; p.trailT = 0;
    AW.sfx('roll');
  }

  function useSkill(p) {
    const run = G.run, def = D.skills[run.skill];
    run.skillCD = def.cd * (hasMask('quickbellows') ? 0.7 : 1);
    if (run.skill === 'bellows') {
      const reach = def.reach * reachMul();
      const hb = { x: p.face > 0 ? p.x + 6 : p.x - 6 - reach, y: p.y - 46 - def.h / 2, w: reach, h: def.h };
      for (const e of G.enemies) if (e.hp > 0 && U.aabb(hb, enemyBox(e))) hitEnemy(e, def.dmg * dmgMul(), def.knock, p.face, true, 0, p, true);
      for (let i = 0; i < 16; i++) addP({ x: p.x + p.face * rnd(10, reach), y: p.y - 46 + rnd(-40, 40), vx: p.face * rnd(120, 420), vy: rnd(-60, 60), life: rnd(0.2, 0.45), max: 0.45, size: rnd(2, 5), color: i % 2 ? '#ffb347' : '#ff7a2a', grav: -40 });
      AW.sfx('breath'); shake(4); hitstop(0.04);
    } else if (run.skill === 'kiln') {
      G.projs.push({ type: 'pot', x: p.x + p.face * 18, y: p.y - 30, vx: p.face * 320, vy: -260, dmg: def.dmg * dmgMul(), radius: def.radius, knock: def.knock, from: 'player', life: 3, r: 9, hit: new Set() });
      AW.sfx('swing');
    } else if (run.skill === 'sparkfall') {
      const cy = p.y - 26;
      for (const e of G.enemies) if (e.hp > 0 && U.dist2(p.x, cy, e.x, e.y - e.h / 2) < Math.pow(def.radius + e.w / 3, 2)) hitEnemy(e, def.dmg * dmgMul(), def.knock, sgn(e.x - p.x) || p.face, true, 0, p, true);
      for (let i = 0; i < 26; i++) { const a = rnd(0, 6.283), sp = rnd(160, 520); addP({ x: p.x, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 60, life: rnd(0.25, 0.5), max: 0.5, size: rnd(2, 4.5), color: i % 2 ? '#ffcf7a' : '#ff8a2a', grav: 420 }); }
      ringFx(p.x, p.y, def.radius, '#ffb347'); shake(6); hitstop(0.05); AW.sfx('breath');
    } else if (run.skill === 'emberdash') {
      const dir = p.face, from = p.x; let to = from, steps = Math.round(def.dist / 10);
      for (let i = 0; i < steps; i++) {
        const nx = clamp(to + dir * 10, 24, ROOM_W - 24);
        const c = Math.floor((nx + dir * 11) / TILE), r0 = Math.floor((p.y - p.h + 6) / TILE), r1 = Math.floor((p.y - 4) / TILE);
        let blocked = false; for (let r = r0; r <= r1; r++) if (gridAt(c, r) === '#') blocked = true;
        if (blocked) break; to = nx;
      }
      const sweep = { x: Math.min(from, to) - 16, y: p.y - p.h - 8, w: Math.abs(to - from) + 32, h: p.h + 14 };
      for (const e of G.enemies) if (e.hp > 0 && U.aabb(sweep, enemyBox(e))) hitEnemy(e, def.dmg * dmgMul(), def.knock, dir, true, 0, p, true);
      for (let k = 0; k <= 12; k++) addP({ x: from + (to - from) * k / 12, y: p.y - 22 + rnd(-10, 10), vx: -dir * rnd(40, 180), vy: rnd(-60, 20), life: rnd(0.25, 0.5), max: 0.5, size: rnd(2, 5), color: k % 2 ? '#ffd27a' : '#ff8a2a', grav: 0 });
      p.x = to; p.invuln = Math.max(p.invuln, 0.45); p.vx = dir * 120;
      shake(6); hitstop(0.05); AW.sfx('roll');
    } else if (run.skill === 'ward') {
      p.wardT = def.dur;
      for (const e of G.enemies) if (e.hp > 0 && Math.abs(e.x - p.x) < def.radius + e.w / 2) hitEnemy(e, def.dmg * dmgMul(), def.knock, sgn(e.x - p.x) || p.face, true, 0, p, true);
      ringFx(p.x, p.y, def.radius, '#ffd27a');
      for (let i = 0; i < 14; i++) { const a = rnd(0, 6.283); addP({ x: p.x + Math.cos(a) * 30, y: p.y - 30 + Math.sin(a) * 24, vx: Math.cos(a) * 60, vy: -40, life: 0.6, max: 0.6, size: 3, color: '#ffe0a0', grav: 0 }); }
      shake(5); AW.sfx('unlock');
    } else if (run.skill === 'totem') {
      G.totems.push({ x: p.x + p.face * 26, y: GROUND, t: def.dur, cd: 0.25, dmg: def.dmg * dmgMul() });
      burst(p.x + p.face * 26, GROUND - 10, 10, '#ffb347', 200);
      AW.sfx('chest');
    }
  }

  function spawnAxe(p, th) {
    const type = th.type || 'axe';
    G.projs.push({ type: type, x: p.x + p.face * 20, y: p.y - 26, vx: p.face * th.speed, vy: type === 'arrow' ? 0 : -120, dmg: th.dmg * dmgMul(), from: 'player', life: type === 'arrow' ? 1.4 : 1.1, r: type === 'arrow' ? 10 : 12, bounces: th.bounce || 0, spin: 0, hit: new Set(), reach: th.reach });
    AW.sfx('swing');
  }

  function hitEnemy(e, dmg, knock, dir, stagger, pull, p, isSkill) {
    if (e.hp <= 0) return;
    let crit = false;
    if (!isSkill && p && hasMask('afterburn') && G.run && G.run.afterburnT > 0) { crit = true; G.run.afterburnT = 0; }
    const d = Math.round(dmg * (crit ? 2 : 1));
    e.hp -= d; e.flash = 0.13; e.hpShow = 1;
    // 0.2 hull-swap: an elite in its last 15% goes down on one knee instead of dying — the hull is on offer
    if (e.elite && e.hp > 0 && e.hp <= e.maxhp * 0.15 && !e.broken && !e.wasBroken && G.mode === 'run' && G.run && !G.run.hull && D.hulls && D.hulls[e.type]) {
      e.broken = true; e.wasBroken = true; e.state = 'broken'; e.t = 0; e.atk = null; e.atkId = null; e.vx = 0;
      toast('It is on one knee — hold STRIKE to wear it, tap to strike it down');
      AW.sfx('bell'); shake(6);
    }
    if (e.state === 'broken') { /* kneeling: no stagger, no knockback, it is not going anywhere */ }
    else if (!e.def.poise) { e.state = 'stagger'; e.t = 0; e.staggerT = stagger ? 0.34 : 0.2; e.vx = dir * (knock || 100); e.atk = null; }
    else { e.vx += dir * (knock || 100) * 0.16; }
    if (p && pull) p.vx += p.face * pull * 1.7;
    hitstop(crit ? 0.09 : 0.05); shake(crit ? 7 : 3.5);
    sparks(e.x + dir * -10, e.y - e.h * 0.55, dir, crit);
    addText(e.x + rnd(-8, 8), e.y - e.h - 4, d, crit ? '#ffe9a8' : '#ffe6c4', crit);
    AW.sfx(crit ? 'crit' : 'hit');
    if (e.hp <= 0) killEnemy(e, p);
  }

  function killEnemy(e, p) {
    e.hp = 0; e.state = 'dead'; e.t = 0; e.vx = 0; e.atk = null;
    shake(e.elite ? 12 : 5); hitstop(e.elite ? 0.12 : 0.06);
    burst(e.x, e.y - e.h * 0.5, e.elite ? 34 : 14, '#ffb347', e.elite ? 360 : 240);
    burst(e.x, e.y - e.h * 0.5, 6, '#fff3d0', 140);
    AW.sfx('ecoil');
    if (G.mode === 'run') onEnemyKilled(e);
    if (G.mode === 'quench') { const alive = G.enemies.filter(x => x.hp > 0).length; if (!alive) G.quenchT = 0.9; }
  }

  function onEnemyKilled(e) {
    const run = G.run, m = G.meta, def = e.def;
    run.kills++; m.stats.kills++;
    const L = m.ledger[e.type] || (m.ledger[e.type] = { seen: true, killed: 0, deaths: 0, attacks: {} });
    L.killed++;
    if (hasMask('feast')) healPlayer(4);
    const sp = def.spark; const n = Math.max(1, Math.round(rnd(sp[0], sp[1] + 0.99)));
    for (let i = 0; i < n; i++) dropPickup('spark', e.x, e.y - e.h * 0.5);
    // an elite always leaves a handful of cinders: a type that is a normal body in its own pool (the Vat Brute
    // carries cinder 0.5, with eliteCinder 3 for when it stands as the elite) still pays out on the E anchor
    if (e.elite) { const n = Math.max(1, Math.round(def.eliteCinder != null ? def.eliteCinder : def.cinder)); for (let i = 0; i < n; i++) dropPickup('cinder', e.x, e.y - e.h * 0.6); }
    else if (Math.random() < def.cinder * (hasMask('gleaner') ? 2.2 : 1)) dropPickup('cinder', e.x, e.y - e.h * 0.5);
    // blueprint: a boss always leaves one (whatever it still carries, or the last debt it owes); others roll
    if (!G.room.bpDropped) {
      const cands = [];
      for (const id in D.blueprints) {
        const b = D.blueprints[id];
        if (b.carriers.indexOf(e.type) >= 0 && !m.blueprints[id].found && !m.blueprints[id].smelted) cands.push(id);
      }
      if (def.boss && !cands.length) {
        for (const id in D.blueprints) { const b = D.blueprints[id]; if (!m.blueprints[id].found && !m.blueprints[id].smelted) cands.push(id); }
      }
      if (cands.length && (e.elite || Math.random() < (hasMask('huntersmark') ? 0.72 : 0.24))) {
        G.room.bpDropped = true;
        dropPickup('bp', e.x, e.y - e.h * 0.6, U.pick(Math.random, cands));
      }
    }
    if (def.boss) {
      toast(def.name + ' goes dark.');
      // 0.3 C4: the boss's death opens the Lift for the next stratum even before the Ashwalk is reached
      G.unlockDepth(run.depth);
    }
    if (e.elite) {
      if (!def.boss) toast(def.name + ' settles.');
      // 0.2 Heat: beat it at your highest unlocked Heat and it leaves a Coal that opens the next tier
      if (run.heat >= (m.heatMax || 0) && (m.heatMax || 0) < D.HEAT.max) {
        m.heatMax = (m.heatMax || 0) + 1;
        toast('A Coal in the ash — Heat ' + m.heatMax + ' is open at the Lift');
        AW.sfx('unlock');
      }
    }
    G.saveSoon();
  }

  // ---------------------------------------------------------------- pickups / fires / projectiles
  function dropPickup(type, x, y, id) {
    G.pickups.push({ type: type, id: id || null, x: x, y: y, vx: rnd(-85, 85), vy: rnd(-290, -150), t: 0, rest: false });
  }
  // a gear choice sits on the floor until you walk into it; its siblings vanish (one of a set)
  function spawnGearPickup(item, x, set, toss) {
    G.pickups.push({
      type: 'gear', item: item, set: set, x: clamp(x, 34, ROOM_W - 34), y: GROUND - 12,
      vx: toss ? rnd(-10, 10) : 0, vy: toss ? rnd(-230, -170) : 0, t: 0, rest: !toss
    });
  }
  function spawnGearChoice(offer, cx, set) {
    for (let i = 0; i < offer.length; i++) spawnGearPickup(offer[i], cx + 56 + i * 92, set, true);
  }
  function pickGear(k) {
    if (k.taken) return;
    for (const q of G.pickups) if (q.set === k.set) q.taken = true;
    G.applyGear(k.item);
    burst(k.x, k.y - 10, 12, '#ffd27a', 200);
  }
  // gear choices are taken on purpose: stand at one and press STRIKE (walking past does nothing)
  function tryPickGear() {
    const p = G.player; if (!p || !p.onGround) return false;
    let best = null, bd = 46;
    for (const k of G.pickups) {
      if (k.type !== 'gear' || k.t < 0.2) continue;
      const d = Math.abs(p.x - k.x); if (d < bd) { bd = d; best = k; }
    }
    if (!best) return false;
    pickGear(best);
    return true;
  }
  function breakUrn(u) {
    if (u.broken) return;
    u.broken = true;
    const ux = u.col * TILE + 20;
    burst(ux, GROUND - 22, 12, '#9a7a54', 200);
    burst(ux, GROUND - 22, 5, '#ffcf7a', 120);
    AW.sfx('chest'); shake(2.5);
    dropPickup('cinder', ux, GROUND - 26);
    if (Math.random() < 0.55) dropPickup('spark', ux, GROUND - 26);
  }
  function updatePickups(dt) {
    const p = G.player;
    for (const k of G.pickups) {
      k.t += dt;
      if (k.type === 'bp') {
        if (k.rest) { k.y = GROUND - 14; }
        else { k.vy += 1100 * dt; k.x += k.vx * dt; k.y += k.vy * dt; if (k.y >= GROUND - 14) { k.y = GROUND - 14; k.vx *= 0.3; k.vy = 0; k.rest = true; } }
        if (k.t > 0.25 && Math.abs(k.x - p.x) < 30 && Math.abs(k.y - (p.y - 20)) < 52) { k.taken = true; pickBlueprint(k.id); }
        continue;
      }
      if (k.type === 'gear') {
        if (k.rest) { k.y = GROUND - 12; }
        else { k.vy += 1100 * dt; k.x += k.vx * dt; k.y += k.vy * dt; if (k.y >= GROUND - 12) { k.y = GROUND - 12; k.vx = 0; k.vy = 0; k.rest = true; } }
        continue;
      }
      if (k.rest) { k.y = GROUND - 10; }
      else { k.vy += 1100 * dt; k.x += k.vx * dt; k.y += k.vy * dt; if (k.y >= GROUND - 10) { k.y = GROUND - 10; k.vx = 0; k.vy = 0; k.rest = true; } }
      if (k.t > 0.28 && G.mode === 'run') {
        const dx = p.x - k.x, dy = (p.y - 20) - k.y, d = Math.hypot(dx, dy);
        if (d < 110) { k.x += (dx / (d || 1)) * 520 * dt; k.y += (dy / (d || 1)) * 520 * dt; if (d < 24) collectPickup(k); }
      }
    }
    G.pickups = G.pickups.filter(k => !k.taken && k.t < 30);
  }
  function collectPickup(k) {
    const run = G.run; if (!run) return;
    k.taken = true;
    if (k.type === 'spark') { run.sparks++; AW.sfx('spark'); }
    else if (k.type === 'cinder') { run.cindersHeld += cinderMul(); AW.sfx('cinder'); burst(k.x, k.y, 4, '#ffcf7a', 120); }
    else if (k.type === 'heart') { healPlayer(10); AW.sfx('chest'); }
  }
  function pickBlueprint(id) {
    const run = G.run;
    if (run.carried === id) return;
    if (run.carried) { const old = run.carried; dropPickup('bp', clamp(G.player.x - G.player.face * 40, 44, ROOM_W - 44), GROUND - 40, old); toast('Left behind: ' + G.bpName(old) + ' \u2014 your hands are full'); }
    run.carried = id;
    AW.sfx('bp'); burst(G.player.x, G.player.y - 30, 12, '#ffd27a', 200);
    toast('Blueprint: ' + G.bpName(id) + ' — carry it to an Ashwalk');
  }
  function addFire(x, y) { G.fires.push({ x: x, y: y, w: 34, h: 26, t: 0, life: 2.0, tick: 0 }); }
  function updateFires(dt) {
    const run = G.run;
    for (const f of G.fires) {
      f.t += dt; f.tick -= dt;
      if (f.tick <= 0 && G.enemies.length) {
        f.tick = 0.22;
        const box = { x: f.x - 17, y: f.y - 26, w: 34, h: 30 };
        for (const e of G.enemies) if (e.hp > 0 && U.aabb(box, enemyBox(e))) hitEnemy(e, 5 * dmgMul(), 0, 0, false, 0, null, true);
      }
      if (Math.random() < 0.4) addP({ x: f.x + rnd(-14, 14), y: f.y - rnd(0, 16), vx: rnd(-10, 10), vy: rnd(-60, -20), life: 0.35, max: 0.35, size: rnd(1.5, 3), color: '#ff8a2a', grav: -40 });
    }
    G.fires = G.fires.filter(f => f.t < f.life);
  }
  function updateProjectiles(dt) {
    const p = G.player;
    for (const b of G.projs) {
      b.t = (b.t || 0) + dt; b.life -= dt;
      if (b.type === 'axe') { b.vy += 520 * dt; b.spin += dt * 18; }
      else if (b.type === 'pot') { b.vy += 900 * dt; }
      else if (b.type === 'arrow') { b.spin = 0; }
      else if (b.type === 'ember') { if (Math.random() < 0.5) addP({ x: b.x, y: b.y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.22, max: 0.22, size: 2.2, color: '#ffb347', grav: 0 }); }
      b.x += b.vx * dt; b.y += b.vy * dt;
      // ground
      if (b.y > GROUND - 8) {
        if (b.type === 'axe' && b.bounces > 0) { b.bounces--; b.y = GROUND - 8; b.vy = -330; b.vx *= 0.7; }
        else if (b.type === 'pot') { explodePot(b); b.life = 0; continue; }
        else { b.life = 0; continue; }
      }
      // world bounds
      const c = Math.floor(b.x / TILE), r = Math.floor(b.y / TILE);
      if (c < 0 || c >= COLS || (r >= 0 && r < ROWS && G.room.grid[r][c] === '#')) {
        if (b.type === 'pot') { explodePot(b); }
        b.life = 0; continue;
      }
      if (b.from === 'enemy') {
        const pb = { x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h };
        if (b.life > 0 && U.aabb({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 }, pb)) { hurtPlayer(b.dmg, b.src, b.srcAtk, b.x); b.life = 0; }
      } else {
        for (const e of G.enemies) {
          if (e.hp <= 0 || (b.hit && b.hit.has(e.id))) continue;
          if (U.aabb({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 }, enemyBox(e))) {
            if (b.hit) b.hit.add(e.id);
            hitEnemy(e, b.dmg, 180, sgn(b.vx) || 1, false, 0, null, true);
            if (b.type === 'axe') b.life = 0;
          }
        }
      }
    }
    G.projs = G.projs.filter(b => b.life > 0);
  }
  function explodePot(b) {
    burst(b.x, b.y, 22, '#ffb347', 300); burst(b.x, b.y, 8, '#fff3d0', 160);
    shake(8); hitstop(0.06); AW.sfx('slam');
    for (const e of G.enemies) {
      if (e.hp <= 0) continue;
      if (U.dist2(b.x, b.y, e.x, e.y - e.h / 2) < Math.pow((b.radius || 90) + e.w / 2, 2)) hitEnemy(e, b.dmg, b.knock || 300, sgn(e.x - b.x) || 1, true, 0, null, true);
    }
  }

  // ---------------------------------------------------------------- hurting the player
  function hurtPlayer(dmg, srcType, atkId, srcX) {
    const p = G.player, run = G.run;
    if (G.mode !== 'run' && G.mode !== 'quench') return;
    if (p.invuln > 0 || p.state === 'dead') return;
    let d = dmg;
    if (G.mode === 'run' && runHeat() > 0) d *= 1 + D.HEAT.dmg * runHeat();
    if (G.mode === 'run' && hasMask('slagskin')) d *= 0.85;
    if (p.wardT > 0) d *= 0.4;
    d = Math.round(d * 10) / 10;
    run.hp = Math.max(0, run.hp - d); p.hp = run.hp;
    p.invuln = 0.75; p.flash = 0.25;
    if (G.mode === 'run') run.unbroken = false;
    p.vx = (sgn(p.x - (srcX == null ? p.x - 1 : srcX)) || 1) * 240;
    p.vy = -180;
    hitstop(0.09); shake(9); G.screenFlash = 0.25;
    AW.sfx('hurt');
    addText(p.x, p.y - 56, Math.round(d), '#ff6a55', false);
    burst(p.x, p.y - 24, 8, '#ff6a55', 200);
    if (G.mode === 'run' && hasMask('thorns')) {
      let near = null, nd = 105 * 105;
      for (const e of G.enemies) { if (e.hp <= 0) continue; const d2 = U.dist2(p.x, p.y - 20, e.x, e.y - e.h * 0.5); if (d2 < nd) { nd = d2; near = e; } }
      if (near) hitEnemy(near, 12, 160, sgn(near.x - p.x) || 1, false, 0, null, true);
    }
    if (run.hp <= 0) {
      if (G.mode === 'quench') {
        // practice tank: just a hard reset, no stakes
        run.hp = run.maxhp; p.hp = run.maxhp; G.quenchT = 0.7;
        burst(p.x, p.y - 20, 18, '#ffb347', 260); shake(8); AW.sfx('die'); hitstop(0.1);
      } else die(srcType, atkId);
    }
  }

  // ---------------------------------------------------------------- enemies
  function updateEnemy(e, dt) {
    const p = G.player, def = e.def;
    e.t += dt; e.flash = Math.max(0, e.flash - dt); e.cd = Math.max(0, e.cd - dt);
    if (e.hpShow > 0) e.hpShow = Math.max(0, e.hpShow - dt * 0.6);
    if (e.state === 'dead') { e.y = e.y; return; }
    if (e.state === 'broken') { e.vx = 0; e.face = sgn(p.x - e.x) || e.face; return; }
    const dx = p.x - e.x, adx = Math.abs(dx), dir = sgn(dx) || 1;

    if (e.state === 'stagger') {
      e.x += e.vx * dt; e.vx *= 0.86;
      if (e.t >= e.staggerT) { e.state = 'chase'; e.t = 0; }
    } else if (e.state === 'chase') {
      // 0.3: the chase is data-driven (def.ai) — new enemies pick a kind and their blows in data.js
      e.vx = 0;
      const ai = def.ai || {};
      if (ai.kind === 'melee') {
        if (adx > (ai.walk || 64)) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (adx < (ai.hit || 88) && Math.abs(p.y - e.y) < 70 && e.cd <= 0) beginAttack(e, weightedPick(ai.atks), dir);
      } else if (ai.kind === 'keep') {
        if (adx < ai.near) { e.x -= dir * def.speed * dt; e.face = dir; }
        else if (adx > ai.far) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (adx > ai.min && adx < ai.max && e.cd <= 0) beginAttack(e, ai.atk, dir);
      } else if (ai.kind === 'dash') {
        if (adx > ai.near) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (adx < ai.max && adx > ai.min && e.cd <= 0) beginAttack(e, ai.atk, dir);
      } else if (ai.kind === 'elite') {
        if (adx > ai.walk) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (e.cd <= 0) {
          if (adx < ai.close) beginAttack(e, weightedPick(ai.closeAtks), dir);
          else if (adx < ai.far) beginAttack(e, weightedPick(ai.farAtks), dir);
        }
      } else if (ai.kind === 'boss') {
        const ph = bossPhase(e);
        if (adx > 110) { e.x += dir * def.speed * (ph.speed || 1) * dt; e.face = dir; }
        else e.face = dir;
        if (e.cd <= 0) {
          if (adx < 150) beginAttack(e, weightedPick(ph.close), dir);
          else if (adx < 460) beginAttack(e, weightedPick(ph.far), dir);
        }
      }
    } else if (e.state === 'windup') {
      const a = e.atk;
      if (e.t >= a.windup * (e.windMul || 1)) beginStrike(e);
    } else if (e.state === 'strike') {
      strikeTick(e, dt, dir);
    } else if (e.state === 'recover') {
      const a = e.atk;
      e.x += e.vx * dt; e.vx *= 0.84;
      const rec = a.recover + (a.second || 0) * (e.hit2 ? 0.5 : 0);
      if (e.t >= rec) {
        e.state = 'chase'; e.t = 0; e.atk = null; e.atkId = null; e.windMul = 1;
        e.cd = rnd(0.35, 0.85) * (e.elite ? 1.1 : 1) * (def.ai && def.ai.kind === 'boss' ? bossPhase(e).cdMul : 1);
      }
    }
    e.x = clamp(e.x, 22, ROOM_W - 22);
    e.y = GROUND;
  }

  function beginAttack(e, atkId, dir) {
    const a = e.def.attacks[atkId];
    e.state = 'windup'; e.t = 0; e.atkId = atkId; e.atk = a; e.face = dir; e.hitDone = false; e.hit2 = false;
    // a boss winds up faster in its later phases (the tell still shows the whole wind-up)
    e.windMul = e.def.ai && e.def.ai.kind === 'boss' ? bossPhase(e).wind : 1;
    // knowledge: this attack is now in the Ledger; flag if it was new
    let L = G.meta.ledger[e.type];
    if (!L) L = G.meta.ledger[e.type] = { seen: true, killed: 0, deaths: 0, attacks: {} };
    L.seen = true;
    if (!L.attacks[atkId]) {
      L.attacks[atkId] = true;
      if (G.run && !G.run.quench) G.run.newAttacks[e.type + ':' + atkId] = true;
      G.saveSoon();
    }
  }

  // 0.3: the strike is picked by the attack's `kind` (data.js), not by the enemy's type — so a new enemy
  // can reuse melee / shots / dash / slam / cleave with zero code here.
  const pbox = p => ({ x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h });
  function beginStrike(e) {
    const a = e.atk, kind = a.kind;
    e.state = 'strike'; e.t = 0;
    if (kind === 'shots') {
      e.shotN = 0; e.shotT = 0;
      e.strikeDur = 0.1;
    } else if (kind === 'dash') {
      e.dashDir = e.face; e.dashLeft = Math.min(a.range || 240, 420); e.vx = e.dashDir * a.speed;
      e.strikeDur = (a.range || 240) / a.speed;
    } else if (kind === 'slam') {
      // AoE lands now
      const p = G.player;
      const cx = e.x + e.face * (a.off == null ? 26 : a.off);
      ringFx(cx, GROUND, a.radius, '#ffb347');
      shake(10); hitstop(0.05); AW.sfx('slam');
      if (Math.abs(p.x - cx) < a.radius && p.y > GROUND - 90) hurtPlayer(a.dmg, e.type, e.atkId, cx);
      e.vx = 0;
      e.strikeDur = a.active;
    } else if (kind === 'melee' || kind === 'cleave') {
      e.strikeDur = a.active;
    } else {
      e.strikeDur = 0.1;
    }
  }
  function p2() { return G.player; }

  function strikeTick(e, dt, dir) {
    const a = e.atk, p = G.player, kind = a.kind;
    if (kind === 'melee') {
      if (!e.hitDone && e.t <= a.active) {
        const reach = a.reach, box = { x: e.face > 0 ? e.x : e.x - reach, y: e.y - (a.h || 50) - 6, w: reach, h: a.h || 50 };
        if (U.aabb(box, pbox(p))) { e.hitDone = true; hurtPlayer(a.dmg, e.type, e.atkId, e.x); }
      }
      if (e.t >= e.strikeDur) { e.state = 'recover'; e.t = 0; }
    } else if (kind === 'shots') {
      if (e.shotN < a.shots) {
        e.shotT -= dt;
        if (e.shotT <= 0) {
          e.shotT = a.gap; e.shotN++;
          const dirx = sgn(p.x - e.x) || e.face;
          const sy = e.y - e.h * 0.62;
          G.projs.push({ type: 'orb', x: e.x + dirx * 16, y: sy, vx: dirx * a.projSpeed, vy: (p.y - 24 - sy) / Math.max(0.2, Math.abs(p.x - e.x) / a.projSpeed), dmg: a.dmg, from: 'enemy', life: 3.2, r: a.r || 9, src: e.type, srcAtk: e.atkId });
          AW.sfx('swing');
        }
      }
      if (e.t >= e.strikeDur + 0.02) { e.state = 'recover'; e.t = 0; }
    } else if (kind === 'cleave') {
      const box = { x: e.face > 0 ? e.x - 10 : e.x - a.reach + 10, y: e.y - a.h - 6, w: a.reach, h: a.h };
      if (!e.hitDone && U.aabb(box, pbox(p))) { e.hitDone = true; hurtPlayer(a.dmg, e.type, e.atkId, e.x); }
      if (e.t >= a.active && !e.hit2) { e.hit2 = true; e.hitDone = false; }
      if (e.t >= a.active + (a.second || 0)) { e.state = 'recover'; e.t = 0; }
    } else if (kind === 'slam') {
      if (e.t >= e.strikeDur) { e.state = 'recover'; e.t = 0; }
    } else if (kind === 'dash') {
      // dash movement
      e.x += e.vx * dt;
      if (e.vx > 0) e.x = Math.min(e.x, ROOM_W - 26); else e.x = Math.max(e.x, 26);
      // wall stop
      const c = Math.floor((e.x + sgn(e.vx) * e.w / 2) / TILE), r = Math.floor((GROUND - 20) / TILE);
      const hitWall = c < 0 || c >= COLS || G.room.grid[r][c] === '#';
      const pad = a.hitPad == null ? 14 : a.hitPad;
      const box = { x: e.x - e.w / 2 - pad, y: e.y - e.h - 8, w: e.w + pad * 2, h: e.h + 10 };
      if (!e.hitDone && U.aabb(box, pbox(p))) { e.hitDone = true; hurtPlayer(a.dmg, e.type, e.atkId, e.x); }
      if (hitWall || e.t >= e.strikeDur) { e.vx = 0; e.state = 'recover'; e.t = 0; }
      if (Math.random() < 0.6) addP({ x: e.x, y: GROUND - 4, vx: rnd(-40, 40), vy: rnd(-70, -20), life: 0.3, max: 0.3, size: rnd(2, 4), color: '#6b4a33', grav: 80 });
    } else {
      if (e.t >= 0.1) { e.state = 'recover'; e.t = 0; }
    }
  }

  function ringFx(x, y, r, color) {
    for (let i = 0; i < 22; i++) { const a = rnd(0, Math.PI * 2), d = r * rnd(0.5, 1); addP({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.35, vx: Math.cos(a) * rnd(40, 160), vy: -rnd(40, 220), life: rnd(0.3, 0.6), max: 0.6, size: rnd(2, 5), color: color || '#ffb347', grav: 300 }); }
    for (let i = 0; i < 6; i++) addP({ x: x + rnd(-r * 0.5, r * 0.5), y: y, vx: rnd(-30, 30), vy: -rnd(60, 140), life: 0.5, max: 0.5, size: rnd(5, 9), color: '#3a2a20', grav: 60 });
  }

  function updateTotems(dt) {
    for (const q of G.totems) {
      q.t -= dt; q.cd -= dt;
      if (q.cd <= 0) {
        let best = null, bd = 330 * 330;
        for (const e of G.enemies) { if (e.hp <= 0) continue; const d = U.dist2(q.x, q.y - 36, e.x, e.y - e.h * 0.5); if (d < bd) { bd = d; best = e; } }
        if (best) {
          q.cd = 0.42;
          const sy = q.y - 34, sx = q.x + 8, tx = best.x, ty = best.y - best.h * 0.55;
          const dx = tx - sx, dy = ty - sy, len = Math.hypot(dx, dy) || 1;
          G.projs.push({ type: 'ember', x: sx, y: sy, vx: dx / len * 470, vy: dy / len * 470, dmg: q.dmg, from: 'player', life: 1.2, r: 8, hit: new Set() });
          AW.sfx('spark');
        }
      }
    }
    G.totems = G.totems.filter(q => q.t > 0);
  }

  // ---------------------------------------------------------------- room state
  function checkRoomState() {
    const room = G.room, p = G.player, run = G.run;
    if (!room) return;
    const alive = G.enemies.some(e => e.hp > 0);
    if (!alive && !room.cleared) {
      room.cleared = true;
      AW.sfx('bell');
      const nxt = room.next || [];
      toast(!nxt.length ? (run.depth >= lastDepth() ? 'The way up is open.' : 'The way on is open.')
        : (room.isFork ? 'Clear. Two doors — take one.' : 'Clear. Keep going.'));
    }
    if (room.chest && !room.chestOpen && room.cleared) {
      const cx = room.chest.col * TILE + 20;
      if (Math.abs(p.x - cx) < 44 && p.onGround) {
        room.chestOpen = true;
        AW.sfx('chest'); burst(cx, GROUND - 20, 14, '#ffcf7a', 200);
        spawnGearChoice(G.gearOffer(), cx, 'chest-' + run.roomIdx);
        toast('Take one — stand at it and STRIKE');
      }
    }
    if (!room.cleared || G.paused) return;
    // 0.3 C5: a fork room's way out is two doors, each taken on purpose — stand at one and press STRIKE
    if (room.isFork && room.exits && room.exits.length && room.next && room.next.length > 1) {
      if ((In.pressed.attack || In.pressed.use) && p.onGround) {
        for (let i = 0; i < room.exits.length && i < room.next.length; i++) {
          const dx = room.exits[i].col * TILE + 20;
          if (Math.abs(p.x - dx) < 34) { goRoom(room.next[i]); return; }
        }
      }
      return;
    }
    const exitX = room.exit ? room.exit.col * TILE + 20 : ROOM_W - 30;
    if (p.x > exitX - 12) enterNext();
  }

  // where the way out of this room is drawn (a fork room draws both doors with what each one promises)
  function roomDoors(room) {
    const out = [];
    if (room.isFork && room.exits && room.exits.length && room.next && room.next.length > 1) {
      for (let i = 0; i < room.exits.length && i < room.next.length; i++) {
        const dest = G.run && G.run.rooms ? G.run.rooms[room.next[i]] : null;
        out.push({ x: room.exits[i].col * TILE + 20, label: dest ? (D.doorLabel[dest.purpose] || '') : '' });
      }
      return out;
    }
    out.push({ x: room.exit ? room.exit.col * TILE + 20 : ROOM_W - 30, label: '' });
    return out;
  }

  // things you can touch in a room besides enemies: shrines (one boon of two) and floor spikes
  function checkRoomObjects() {
    const room = G.room, p = G.player;
    if (!room) return;
    if (room.shrines) for (const s of room.shrines) {
      if (s.used) continue;
      const sx = s.col * TILE + 20;
      if (p.onGround && Math.abs(p.x - sx) < 30) {
        s.used = true;
        AW.sfx('bell'); burst(sx, GROUND - 42, 18, '#ffd27a', 240); ringFx(sx, GROUND - 36, 40, '#ffd27a');
        const boons = U.shuffle(Math.random, BOONS).slice(0, 2);
        for (let i = 0; i < boons.length; i++) spawnGearPickup(boons[i], sx + (i ? 96 : -96), 'shrine-' + sx, false);
        toast('A warm shrine — take one');
      }
    }
    if (room.hazards) for (const hz of room.hazards) {
      const hx = hz.col * TILE + 20;
      if (p.onGround && Math.abs(p.x - hx) < 15 && Math.abs(p.y - GROUND) < 6) hurtPlayer(8, null, null, hx);
    }
  }

  // ---------------------------------------------------------------- main step
  G.step = function (dt) {
    G.t += dt;
    if (G.mode === 'forge') ambientEmbers(dt, 0.075, 1);
    else if (G.mode === 'run' || G.mode === 'quench') ambientEmbers(dt, 0.10, 1);
    else if (G.mode === 'ash' || G.mode === 'recap' || G.mode === 'lift') ambientEmbers(dt, 0.14, 1);
    if (G.shakeAmt > 0.05) G.shakeAmt *= 0.86; else G.shakeAmt = 0;
    if (G.screenFlash > 0) G.screenFlash = Math.max(0, G.screenFlash - dt);
    stepParticles(dt);
    if (G.freeze > 0) { G.freeze -= dt; return; }
    if (G.paused) return;
    if (G.mode === 'forge') stepForge(dt);
    else if (G.mode === 'run' || G.mode === 'quench') stepRun(dt);
    else if (G.mode === 'ash') stepAsh(dt);
    else if (G.mode === 'lift') stepLift(dt);
    else if (G.mode === 'dying') {
      G.dieT += dt;
      if (G.dieT > 0.95) { G.mode = 'recap'; G.paused = true; if (AW.UI.onRecap) AW.UI.onRecap(G.dieInfo); }
    }
  };

  function stepRun(dt) {
    const run = G.run, p = G.player;
    if (G.mode === 'run') { run.t += dt; run.floorT = (run.floorT || 0) + dt; }
    run.afterburnT = Math.max(0, run.afterburnT - dt);
    if (run.skillCD > 0) run.skillCD -= dt;
    // a press that takes a floor gear pickup is spent on the pickup: no swing on the same press
    if (G.mode === 'run' && (In.pressed.attack || In.pressed.use) && tryPickGear()) {
      In.held.attack = false; In.pressed.attack = false; In.pressed.use = false; p.bufAtk = 0; // the press is spent on the pickup
    }
    updatePlayer(dt, true);
    if (G.mode !== 'run' && G.mode !== 'quench') return;
    for (const e of G.enemies) updateEnemy(e, dt);
    // soft separation between enemies
    for (let i = 0; i < G.enemies.length; i++) {
      for (let j = i + 1; j < G.enemies.length; j++) {
        const a = G.enemies[i], b = G.enemies[j];
        if (a.hp <= 0 || b.hp <= 0) continue;
        const d = b.x - a.x, min = (a.w + b.w) * 0.55;
        if (Math.abs(d) < min && a.state !== 'strike' && b.state !== 'strike') { const push = (min - Math.abs(d)) * 0.5 * (d < 0 ? -1 : 1); a.x -= push * 0.5; b.x += push * 0.5; }
      }
    }
    G.enemies = G.enemies.filter(e => !(e.state === 'dead' && e.t > 0.6));
    updateProjectiles(dt);
    updatePickups(dt);
    updateFires(dt);
    updateTotems(dt);
    if (G.mode === 'run') { checkRoomObjects(); checkRoomState(); }
    if (G.mode === 'quench' && G.quenchT > 0) { G.quenchT -= dt; if (G.quenchT <= 0) resetQuench(); }
  }

  function stepParticles(dt) {
    for (const q of G.particles) { q.life -= dt; q.vy += (q.grav || 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
    G.particles = G.particles.filter(q => q.life > 0);
    for (const t of G.texts) { t.t += dt; t.y += t.vy * dt; t.vy *= 0.92; }
    G.texts = G.texts.filter(t => t.t < t.life);
  }

  // ---------------------------------------------------------------- canvas / loop
  G.resize = function () {
    if (AW.UI && AW.UI.layout) AW.UI.layout();
    measureCanvas();
    // a layout change made this frame (rotation class, safe-area vars) can report a stale size once:
    // measure again on the next frame so the view is always right without waiting for another event
    if (!G._resizePending) {
      G._resizePending = true;
      requestAnimationFrame(function () { G._resizePending = false; measureCanvas(); });
    }
  };

  function measureCanvas() {
    const cv = G.canvas;
    G.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth || window.innerWidth, h = cv.clientHeight || window.innerHeight;
    const pw = Math.round(w * G.dpr), ph = Math.round(h * G.dpr);
    // Assigning cv.width/height CLEARS the canvas. On iOS the cleared buffer can be presented for one
    // frame before the next rAF repaint (a black flash over the whole scene while the DOM UI stays).
    // So only touch the size when it actually changed, and repaint in the same task when we do.
    if (cv.width === pw && cv.height === ph && G.vig) return;
    G._pausedDrawn = false; // a resize clears the canvas, so a paused scene must be redrawn once
    cv.width = pw; cv.height = ph;
    const s = Math.max(cv.width / ROOM_W, cv.height / VIEW_H);
    G.viewW = cv.width / s; G.viewH = cv.height / s;
    G.scale = s;
    const vg = G.ctx.createRadialGradient(cv.width / 2, cv.height * 0.56, Math.min(cv.width, cv.height) * 0.30,
      cv.width / 2, cv.height * 0.56, Math.max(cv.width, cv.height) * 0.80);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.62, 'rgba(0,0,0,.16)'); vg.addColorStop(1, 'rgba(8,5,4,.62)');
    G.vig = vg;
    // repaint now (same task) so the just-cleared buffer is never shown empty
    if (G._ready) { try { G.draw(); } catch (err) { /* loop reports it */ } }
  }

  G.init = function (canvas) {
    G.canvas = canvas; G.ctx = canvas.getContext('2d');
    G.meta = AW.loadMeta();
    G.startWeapon = (G.meta.flags && G.meta.flags.startWeapon) || 'cleaver';
    G.startSkill = (G.meta.flags && G.meta.flags.startSkill) || 'bellows';
    if (!D.skills[G.startSkill]) G.startSkill = 'bellows';
    if (AW.Snd) AW.Snd.setOn(!!G.meta.sound);
    G.resize();
    G.initForge();
    G._ready = true;
    G.lastTs = 0; G.acc = 0;
    requestAnimationFrame(loop);
    if (AW.UI && AW.UI.onForge) AW.UI.onForge();
  };

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!G.lastTs) G.lastTs = ts;
    const ft = ts - G.lastTs;
    if (ft > 0 && ft < 500) { G.fps = G.fps ? G.fps * 0.92 + (1000 / ft) * 0.08 : 1000 / ft; G.frameMs = G.frameMs ? G.frameMs * 0.92 + ft * 0.08 : ft; }
    let dt = (ts - G.lastTs) / 1000; G.lastTs = ts;
    if (dt > 0.12) dt = 0.12;
    G.acc += dt;
    try {
      let n = 0;
      while (G.acc >= STEP && n < 5) { G.step(STEP); G.acc -= STEP; n++; }
      if (n >= 5) G.acc = 0;
      G.draw();
    } catch (err) {
      // one bad frame must not freeze the game or leave buffered input stuck
      G.acc = 0;
      if (AW.UI && AW.UI.reportError) AW.UI.reportError(err); else console.error(err);
    } finally {
      In.endFrame();
    }
  }

  // ---------------------------------------------------------------- camera
  function updateCamera(dt) {
    const p = G.player;
    const look = (G.mode === 'forge' || G.mode === 'ash' || G.mode === 'lift') ? 0 : clamp((p.face || 1) * 26 + (p.vx || 0) * 0.06, -46, 46);
    const target = clamp(p.x + look - G.viewW * 0.5, 0, Math.max(0, ROOM_W - G.viewW));
    G.camX += (target - G.camX) * Math.min(1, dt * 7);
    G.camX = clamp(G.camX, 0, Math.max(0, ROOM_W - G.viewW));
  }

  // ---------------------------------------------------------------- drawing
  G.draw = function () {
    const ctx = G.ctx, cv = G.canvas;
    if (!ctx) return;
    // while paused (a sheet / the menu covers the world) the scene is static: draw it once, then stop
    // re-rendering the canvas under the overlay (cheap on phone GPU/battery, keeps sheet opens snappy)
    if (G.paused) {
      if (G._pausedDrawn) return;
      G._pausedDrawn = true;
    } else {
      G._pausedDrawn = false;
    }
    updateCamera(1 / 60);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d0a09';
    ctx.fillRect(0, 0, cv.width, cv.height);
    const s = G.scale;
    const shx = (Math.random() * 2 - 1) * G.shakeAmt, shy = (Math.random() * 2 - 1) * G.shakeAmt * 0.6;
    const offY = (WORLD_H - G.viewH) * s;
    ctx.setTransform(s, 0, 0, s, -G.camX * s + shx * G.dpr, -offY + shy * G.dpr);
    if (G.mode === 'lift') drawLift(ctx);
    else if (G.mode === 'forge' || !G.room) drawForge(ctx);
    else drawWorld(ctx);
    // vignette / flash in device space
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (G.vig) { ctx.fillStyle = G.vig; ctx.fillRect(0, 0, cv.width, cv.height); }
    if (G.screenFlash > 0) { ctx.fillStyle = 'rgba(255,60,40,' + (G.screenFlash * 0.55) + ')'; ctx.fillRect(0, 0, cv.width, cv.height); }
    if (G.mode === 'dying') { ctx.fillStyle = 'rgba(180,60,10,' + Math.min(0.5, G.dieT * 0.6) + ')'; ctx.fillRect(0, 0, cv.width, cv.height); }
  };

  function hash2(a, b) {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // ---------------- backdrop: bright, foggy distance; dark, detailed play field (Dead Cells value structure)
  function drawBackdrop(ctx, warmth) {
    const wm = warmth == null ? 0.2 : warmth;
    const g = ctx.createLinearGradient(0, 0, 0, ROOM_H);
    g.addColorStop(0, '#162837'); g.addColorStop(0.34, '#264254'); g.addColorStop(0.62, '#35546a');
    g.addColorStop(0.84, '#3d5d6c'); g.addColorStop(1, '#243a46');
    ctx.fillStyle = g; ctx.fillRect(0, 0, ROOM_W, ROOM_H);

    // 1. far layer (parallax 0.28): fog-eaten towers, light and low-contrast
    const farOff = G.camX * 0.72, farSpan = 1500;
    for (let i = 0; i < 14; i++) {
      let x = ((i * 150 - farOff) % farSpan + farSpan) % farSpan - 110;
      const h = 120 + ((i * 53) % 130), w = 46 + ((i * 29) % 44);
      ctx.fillStyle = 'rgba(96,134,154,.52)';
      ctx.fillRect(x, 336 - h, w, h + 60);
      ctx.beginPath(); ctx.moveTo(x, 336 - h); ctx.lineTo(x + w * 0.35, 336 - h - 20); ctx.lineTo(x + w * 0.62, 336 - h + 4);
      ctx.lineTo(x + w, 336 - h - 12); ctx.lineTo(x + w, 336 - h); ctx.closePath(); ctx.fill();
      if (i % 3 === 1) {
        ctx.strokeStyle = 'rgba(96,134,154,.46)'; ctx.lineWidth = 7; ctx.beginPath();
        ctx.moveTo(x + w, 336 - h * 0.72); ctx.quadraticCurveTo(x + w + 70, 336 - h * 0.72 - 36, x + w + 150, 336 - h * 0.72); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,186,110,.5)';
      for (let k = 0; k < 4; k++) { if (hash2(i, k) > 0.5) ctx.fillRect(x + 8 + k * 10, 336 - h + 24 + (k * 19) % 50, 3, 5); }
    }
    // haze in front of the far layer (this is what makes distance read as distance)
    const hzFar = ctx.createLinearGradient(0, 40, 0, 260);
    hzFar.addColorStop(0, 'rgba(96,140,160,.28)'); hzFar.addColorStop(0.55, 'rgba(108,152,170,.34)'); hzFar.addColorStop(1, 'rgba(80,120,140,.12)');
    ctx.fillStyle = hzFar; ctx.fillRect(0, 0, ROOM_W, ROOM_H);

    // 2. mid layer (parallax 0.52): chimneys and stacked roofs, a step darker and more saturated
    const midOff = G.camX * 0.48, midSpan = 1300;
    for (let i = 0; i < 12; i++) {
      let x = ((i * 190 - midOff) % midSpan + midSpan) % midSpan - 120;
      const h = 110 + ((i * 41) % 80), w = 54 + ((i % 3) * 16);
      ctx.fillStyle = '#2a4155';
      ctx.fillRect(x, 300 - h, w, h + 60);
      ctx.fillStyle = '#24455a'; ctx.fillRect(x - 6, 300 - h - 8, w + 12, 10);
      ctx.fillRect(x + w * 0.5 - 6, 300 - h - 30, 12, 24);
      ctx.fillStyle = 'rgba(255,176,96,.30)'; ctx.fillRect(x + w * 0.5 - 12, 300 - h - 42, 26, 12);
      for (let k = 0; k < 2; k++) {
        if (hash2(i * 3, k) > 0.35) { ctx.fillStyle = 'rgba(255,190,110,.75)'; ctx.fillRect(x + 12 + k * 22, 300 - h + 24 + (k * 26), 8, 11); ctx.fillStyle = 'rgba(20,30,38,.9)'; ctx.fillRect(x + 15.4 + k * 22, 300 - h + 24 + (k * 26), 1.4, 11); }
      }
    }

    // 3. warm furnace haze low on the horizon
    const cx = G.camX + G.viewW * 0.5;
    const hz0 = ctx.createRadialGradient(cx, ROOM_H + 10, 20, cx, ROOM_H + 10, 480);
    hz0.addColorStop(0, 'rgba(255,132,52,' + (0.20 + wm * 0.30) + ')'); hz0.addColorStop(0.55, 'rgba(190,86,34,.10)'); hz0.addColorStop(1, 'rgba(120,40,10,0)');
    ctx.fillStyle = hz0; ctx.fillRect(0, 0, ROOM_W, ROOM_H);

    // 4. slow light shafts falling from above
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const bx = ((i * 620 + 180) - G.camX * 0.35) % (ROOM_W + 420);
      const sway = Math.sin(G.t * 0.35 + i * 2) * 14;
      const a = 0.085 + 0.03 * Math.sin(G.t * 0.6 + i * 1.3);
      const sh = ctx.createLinearGradient(bx, 0, bx + 190, 340);
      sh.addColorStop(0, 'rgba(255,214,150,' + (a * 2) + ')'); sh.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = sh; ctx.beginPath();
      ctx.moveTo(bx + 60 + sway, 0); ctx.lineTo(bx + 140 + sway, 0); ctx.lineTo(bx + 300, 360); ctx.lineTo(bx + 20, 360); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // 5. near-back layer (parallax 0.86): low ash mounds behind the play floor
    const nearOff = G.camX * 0.86, nearSpan = 1100;
    for (let i = 0; i < 10; i++) {
      let x = ((i * 140 - nearOff) % nearSpan + nearSpan) % nearSpan - 80;
      const w = 120 + ((i * 37) % 90), h = 14 + ((i * 23) % 22);
      ctx.fillStyle = '#152734';
      ctx.beginPath(); ctx.moveTo(x, 342); ctx.quadraticCurveTo(x + w * 0.5, 342 - h, x + w, 342); ctx.closePath(); ctx.fill();
    }
  }

  // the back wall of the room: brick courses, arched windows, pipes, strong ambient occlusion at the base
  function drawBackWall(ctx) {
    const top = 190;
    const wg = ctx.createLinearGradient(0, top, 0, GROUND);
    wg.addColorStop(0, 'rgba(33,51,67,.95)'); wg.addColorStop(0.5, 'rgba(24,39,52,.97)'); wg.addColorStop(1, 'rgba(11,18,26,.98)');
    ctx.fillStyle = wg; ctx.fillRect(0, top, ROOM_W, GROUND - top);
    // brick courses
    const bh = 16, bw = 44;
    for (let y = top, row = 0; y < GROUND; y += bh, row++) {
      const off = (row % 2) * bw * 0.5;
      for (let x = -bw + off; x < ROOM_W + bw; x += bw) {
        const h = hash2(Math.round(x), row + 100);
        ctx.fillStyle = 'rgba(0,0,0,' + (0.10 + h * 0.16) + ')';
        ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
        ctx.fillStyle = 'rgba(160,206,230,' + (0.04 + h * 0.06) + ')';
        ctx.fillRect(x + 2, y + 2, bw - 7, 2);
      }
    }
    // arched windows
    for (let i = 0; i < 9; i++) {
      const wx = 90 + i * 150 + hash2(i, 7) * 44, ww = 40, wy = top + 26, wh = GROUND - wy - 12;
      ctx.fillStyle = 'rgba(10,16,22,.92)';
      ctx.beginPath(); ctx.moveTo(wx - 7, GROUND); ctx.lineTo(wx - 7, wy + 26); ctx.quadraticCurveTo(wx + ww / 2, wy - 30, wx + ww + 7, wy + 26); ctx.lineTo(wx + ww + 7, GROUND); ctx.closePath(); ctx.fill();
      if (hash2(i, 3) > 0.52) {
        const gl = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        gl.addColorStop(0, 'rgba(255,196,118,.38)'); gl.addColorStop(0.6, 'rgba(255,150,70,.20)'); gl.addColorStop(1, 'rgba(255,120,50,.04)');
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.moveTo(wx, wy + 30); ctx.quadraticCurveTo(wx + ww / 2, wy - 18, wx + ww, wy + 30); ctx.lineTo(wx + ww, wy + wh); ctx.lineTo(wx, wy + wh); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(14,22,28,.92)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy + 2); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + 52); ctx.lineTo(wx + ww, wy + 52); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(8,13,18,.92)';
        ctx.beginPath(); ctx.moveTo(wx, wy + 30); ctx.quadraticCurveTo(wx + ww / 2, wy - 18, wx + ww, wy + 30); ctx.lineTo(wx + ww, wy + wh); ctx.lineTo(wx, wy + wh); ctx.closePath(); ctx.fill();
      }
    }
    // soot + occlusion so the wall dissolves into the floor
    const ao = ctx.createLinearGradient(0, GROUND - 110, 0, GROUND);
    ao.addColorStop(0, 'rgba(6,10,14,0)'); ao.addColorStop(1, 'rgba(6,10,14,.80)');
    ctx.fillStyle = ao; ctx.fillRect(0, GROUND - 110, ROOM_W, 110);
    const tp = ctx.createLinearGradient(0, top - 30, 0, top + 30);
    tp.addColorStop(0, 'rgba(36,58,74,0)'); tp.addColorStop(1, 'rgba(36,58,74,.0)');
    ctx.fillStyle = tp; ctx.fillRect(0, top - 30, ROOM_W, 60);
  }

  // rolling mist that hugs the floor (drawn over the floor band, behind the actors)
  function drawMist(ctx) {
    ctx.save();
    const band = ctx.createLinearGradient(0, 280, 0, 350);
    band.addColorStop(0, 'rgba(170,212,230,0)'); band.addColorStop(0.72, 'rgba(170,212,230,.16)'); band.addColorStop(1, 'rgba(140,188,208,0)');
    ctx.fillStyle = band; ctx.fillRect(0, 270, ROOM_W, 90);
    for (let i = 0; i < 4; i++) {
      const sp = 240 + (i % 3) * 60;
      let x = ((i * 230 + G.t * (8 + i * 2.2)) % (ROOM_W + 400)) - 200;
      const y = 310 + (i % 3) * 8;
      const rg = ctx.createRadialGradient(x, y, 8, x, y, 130);
      rg.addColorStop(0, 'rgba(180,220,236,.14)'); rg.addColorStop(1, 'rgba(180,220,236,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(x, y, 150, 24, 0, 0, 6.3); ctx.fill();
    }
    ctx.restore();
  }

  // ---------------- tiles: dark stone with a warm lit rim (keeps the play line readable)
  function drawTiles(ctx, grid) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = grid[r][c]; if (ch === '.') continue;
      const x = c * TILE, y = r * TILE, h = hash2(c, r);
      if (ch === '#') {
        const above = r > 0 ? grid[r - 1][c] : '.';
        const left = c > 0 ? grid[r][c - 1] : '#', right = c < COLS - 1 ? grid[r][c + 1] : '#';
        // deep dark body so the playable mass reads against the pale background
        ctx.fillStyle = h < 0.34 ? '#1a2630' : h < 0.68 ? '#1f2d39' : '#16212b';
        ctx.fillRect(x, y, TILE, TILE);
        // speckle noise for texture density
        for (let k = 0; k < 4; k++) {
          const nx = hash2(c * 7 + k, r * 3 + 1) * (TILE - 6) + 3, ny = hash2(c * 5 + r, k * 11) * (TILE - 8) + 4;
          ctx.fillStyle = hash2(c + k, r + 2) > 0.5 ? 'rgba(160,200,224,.10)' : 'rgba(0,0,0,.22)';
          ctx.fillRect(x + nx, y + ny, 2.2, 2.2);
        }
        // stone blocks
        ctx.fillStyle = 'rgba(0,0,0,.30)';
        ctx.fillRect(x, y + 19, TILE, 2);
        ctx.fillRect(x + (r % 2 ? 20 : 10), y, 2, 19);
        ctx.fillRect(x + (r % 2 ? 10 : 30), y + 21, 2, 19);
        ctx.fillStyle = 'rgba(120,160,180,.05)'; ctx.fillRect(x + 3, y + 4, TILE - 8, 2);
        if (above !== '#') {
          // cool top lip + warm ember kiss from the fires below
          ctx.fillStyle = '#5f7f96'; ctx.fillRect(x, y, TILE, 5);
          ctx.fillStyle = 'rgba(255,176,96,.50)'; ctx.fillRect(x, y, TILE, 2);
          ctx.fillStyle = 'rgba(0,0,0,.40)'; ctx.fillRect(x, y + 5, TILE, 3);
          if (h > 0.62) { ctx.fillStyle = 'rgba(190,214,226,.28)'; ctx.fillRect(x + 5 + h * 20, y - 3, 2, 3); ctx.fillRect(x + 16 + h * 8, y - 2, 1.5, 2); }
        }
        if (above === '.' && left === '.' && right === '.') {
          ctx.fillStyle = '#3f586c'; ctx.fillRect(x - 2, y - 6, TILE + 4, 8);
          ctx.fillStyle = 'rgba(255,176,96,.44)'; ctx.fillRect(x - 2, y - 6, TILE + 4, 2);
          ctx.fillStyle = '#0c1218'; ctx.fillRect(x + 8, y + 11, 4, 4); ctx.fillRect(x + TILE - 12, y + 11, 4, 4);
        } else {
          if (left === '.') { ctx.fillStyle = 'rgba(130,172,194,.16)'; ctx.fillRect(x, y + 5, 2, TILE - 5); }
          if (right === '.') { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + TILE - 2, y + 5, 2, TILE - 5); }
        }
        if (h > 0.94) {
          ctx.strokeStyle = 'rgba(255,128,44,.42)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(x + 8, y + 9); ctx.lineTo(x + 17, y + 20); ctx.lineTo(x + 12, y + 33); ctx.stroke();
        }
      } else if (ch === '=') {
        const lEnd = c === 0 || grid[r][c - 1] !== '=', rEnd = c === COLS - 1 || grid[r][c + 1] !== '=';
        // warm timber so platforms read as "stand here" against the cold wall
        ctx.fillStyle = 'rgba(2,5,8,.5)'; ctx.fillRect(x, y + 10, TILE, 12);                  // drop shadow on the wall
        ctx.fillStyle = '#805732'; ctx.fillRect(x, y, TILE, 10);
        ctx.fillStyle = '#bd8b52'; ctx.fillRect(x, y, TILE, 3.5);
        ctx.fillStyle = 'rgba(255,224,170,.75)'; ctx.fillRect(x, y, TILE, 1.8);
        ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, y + 9, TILE, 2);
        ctx.strokeStyle = 'rgba(6,10,14,.7)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, 10);
        ctx.fillStyle = 'rgba(0,0,0,.30)'; ctx.fillRect(x + 19, y + 3, 2, 7);
        if (lEnd) { ctx.fillStyle = '#2a1c13'; ctx.beginPath(); ctx.moveTo(x, y + 11); ctx.lineTo(x + 12, y + 11); ctx.lineTo(x, y + 23); ctx.closePath(); ctx.fill(); }
        if (rEnd) { ctx.fillStyle = '#2a1c13'; ctx.beginPath(); ctx.moveTo(x + TILE, y + 11); ctx.lineTo(x + TILE - 12, y + 11); ctx.lineTo(x + TILE, y + 23); ctx.closePath(); ctx.fill(); }
        if (h > 0.80) { ctx.strokeStyle = 'rgba(22,26,30,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 20, y + 12); ctx.lineTo(x + 20, y + 22 + h * 12); ctx.stroke(); }
      }
    }
  }

  // ---------------- room dressing (deterministic per room, behind the action)
  function makeProps(seed) {
    const rng = U.rngFrom(seed);
    const props = { chains: [], heaps: [], pipes: [] };
    for (let x = 70; x < ROOM_W - 40; x += 130 + rng() * 120) {
      const len = 46 + rng() * 110, lantern = rng() < 0.42;
      props.chains.push({ x: x, len: len, lantern: lantern, ph: rng() * 6.3 });
    }
    for (let i = 0; i < 10; i++) props.heaps.push({ x: 40 + rng() * (ROOM_W - 80), w: 40 + rng() * 64, h: 8 + rng() * 15, seed: Math.floor(rng() * 999) });
    for (let i = 0; i < 3; i++) props.pipes.push({ x: 110 + rng() * (ROOM_W - 220), h: 80 + rng() * 100 });
    return props;
  }

  function drawProps(ctx, props, warmth) {
    if (!props) return;
    // wall pipes, cold iron
    for (const q of props.pipes) {
      ctx.fillStyle = 'rgba(10,16,20,.9)'; ctx.fillRect(q.x, GROUND - q.h, 9, q.h);
      ctx.fillStyle = 'rgba(140,184,204,.18)'; ctx.fillRect(q.x, GROUND - q.h, 1.8, q.h);
      ctx.fillStyle = 'rgba(16,26,33,.96)';
      for (let yy = GROUND - q.h + 14; yy < GROUND; yy += 42) ctx.fillRect(q.x - 2, yy, 13, 5);
    }
    // hanging chains + lanterns (the lanterns are the warm points of light)
    for (const c of props.chains) {
      const sway = Math.sin(G.t * 0.8 + c.ph) * 1.6;
      ctx.strokeStyle = 'rgba(12,18,22,.95)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(c.x, 0); ctx.lineTo(c.x + sway, c.len); ctx.stroke();
      ctx.fillStyle = 'rgba(34,48,58,.9)';
      for (let yy = 8; yy < c.len; yy += 14) ctx.fillRect(c.x - 2.6 + (sway * yy / c.len), yy, 5.2, 7);
      if (c.lantern) {
        const lx = c.x + sway, ly = c.len + 12, fl = 0.72 + 0.28 * Math.sin(G.t * 7 + c.ph);
        const rg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 104);
        rg.addColorStop(0, 'rgba(255,182,96,' + (0.36 * fl + (warmth || 0) * 0.08) + ')'); rg.addColorStop(0.5, 'rgba(255,140,60,.10)'); rg.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(lx, ly, 104, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#101a20'; ctx.fillRect(lx - 7, ly - 9, 14, 4); ctx.fillRect(lx - 6, ly + 6, 12, 3);
        ctx.fillStyle = 'rgba(255,206,126,' + (0.9 * fl) + ')'; ctx.fillRect(lx - 5, ly - 5, 10, 11);
        ctx.fillStyle = 'rgba(255,248,220,' + (0.95 * fl) + ')'; ctx.fillRect(lx - 2, ly - 2, 4, 6);
      }
    }
    // ash heaps, dark on dark with one cold rim
    for (const hp of props.heaps) {
      ctx.fillStyle = 'rgba(10,16,21,.95)';
      ctx.beginPath(); ctx.ellipse(hp.x, GROUND, hp.w * 0.5, hp.h, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(120,166,188,.14)';
      ctx.beginPath(); ctx.ellipse(hp.x - hp.w * 0.1, GROUND - hp.h * 0.62, hp.w * 0.26, hp.h * 0.16, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(4,8,10,.55)';
      for (let k = 0; k < 3; k++) { const hh = hash2(hp.seed, k) * hp.w * 0.6; ctx.fillRect(hp.x - hp.w * 0.3 + hh, GROUND - hp.h * 0.35 - k, 3, 2); }
    }
  }

  // ---------------- foreground: near silhouettes sliding faster than the room (depth over the play field)
  function drawForeground(ctx) {
    const cam = G.camX, par = 0.3, sp = 460;
    const i0 = Math.floor((cam - 240) / sp), i1 = Math.ceil((cam + G.viewW + 240) / sp);
    for (let i = i0; i <= i1; i++) {
      const sx = i * sp - cam * par + (hash2(i, 3) - 0.5) * 140;
      const h = hash2(i, 5);
      // low rubble along the bottom edge of the world (below the walking line)
      const w = 110 + h * 120, x0 = sx - 80;
      ctx.fillStyle = 'rgba(6,8,10,.88)';
      ctx.beginPath(); ctx.moveTo(x0, 405);
      for (let q = 0; q <= 6; q++) {
        const u = q / 6;
        ctx.lineTo(x0 + w * u, 404 - (16 + 30 * hash2(i * 7 + q, 11)) * Math.sin(u * Math.PI) * (0.55 + 0.45 * h));
      }
      ctx.lineTo(x0 + w, 405); ctx.closePath(); ctx.fill();
      if (h > 0.52) { // a bent length of pipe standing out of the rubble
        ctx.fillStyle = 'rgba(5,7,9,.9)';
        const pw = 7 + h * 6, ph = 22 + h * 34;
        ctx.fillRect(x0 + w * 0.24, 396 - ph, pw, ph);
        ctx.fillRect(x0 + w * 0.24, 396 - ph, pw + 16, pw * 0.6);
      }
      if (h > 0.78) { // a railing stub
        ctx.fillStyle = 'rgba(5,7,9,.86)';
        for (let q = 0; q < 4; q++) ctx.fillRect(x0 + 10 + q * 30, 404 - 54 - q * 3, 5, 54);
        ctx.fillRect(x0 + 6, 404 - 48, 104, 5);
      }
    }
    // heavy chains hanging near the top, out of focus, swaying
    const sp2 = 640;
    const j0 = Math.floor((cam - 200) / sp2), j1 = Math.ceil((cam + G.viewW + 200) / sp2);
    for (let j = j0; j <= j1; j++) {
      const h = hash2(j, 23);
      if (h < 0.35) continue;
      const sx = j * sp2 - cam * par * 1.5 + h * 220;
      const len = 34 + h * 60, sway = Math.sin(G.t * 0.7 + j) * 3;
      ctx.strokeStyle = 'rgba(4,6,8,.86)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sx, 58); ctx.quadraticCurveTo(sx + sway * 0.5, 58 + len * 0.6, sx + sway, 58 + len); ctx.stroke();
      ctx.fillStyle = 'rgba(4,6,8,.88)';
      for (let q = 4; q < len; q += 14) ctx.fillRect(sx - 4.8 + sway * q / len, 58 + q, 9.6, 8);
      ctx.fillStyle = 'rgba(4,6,8,.88)';
      ctx.beginPath(); ctx.arc(sx + sway, 62 + len, 7, 0, 6.3); ctx.fill();
    }
  }

  // ---------------- play-band dressing behind the actors: floor grates, vents with a warm draught, loose rubble
  function drawGroundBand(ctx) {
    const sp = 250, salt = G.room ? (G.room.index * 13 + 5) : 0;
    const i0 = Math.floor((G.camX - 120) / sp), i1 = Math.ceil((G.camX + G.viewW + 120) / sp);
    for (let i = i0; i <= i1; i++) {
      const x = i * sp + hash2(i + salt, 2) * 120;
      const h = hash2(i + salt, 4);
      if (h < 0.42) {
        // a drain grate set into the floor line, with a warm draught leaking up
        const gw = 34 + h * 30;
        ctx.fillStyle = 'rgba(8,12,15,.95)'; ctx.fillRect(x, GROUND - 3, gw, 7);
        ctx.fillStyle = 'rgba(30,44,54,.9)';
        for (let q = 3; q < gw - 3; q += 6) ctx.fillRect(x + q, GROUND - 2.4, 3, 6);
        const pulse = 0.5 + 0.5 * Math.sin(G.t * 1.7 + i);
        const g = ctx.createLinearGradient(0, GROUND, 0, GROUND - 34);
        g.addColorStop(0, 'rgba(255,140,60,' + (0.12 + 0.06 * pulse) + ')'); g.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = g; ctx.fillRect(x + 2, GROUND - 34, gw - 4, 34);
      } else if (h > 0.72) {
        // loose rubble + a dropped plate on the floor (flat, under the feet, never reads as a platform)
        ctx.fillStyle = 'rgba(16,24,30,.85)';
        for (let q = 0; q < 4; q++) {
          const rx = x + q * 11 + hash2(i + salt, q) * 6, rw = 5 + hash2(i, q + 9 + salt) * 7;
          ctx.fillRect(rx, GROUND - 2 - hash2(q, i + salt) * 3, rw, 3);
        }
        ctx.fillStyle = 'rgba(120,166,188,.10)'; ctx.fillRect(x + 2, GROUND - 4.5, 16, 1.4);
      }
    }
  }

  // ---------------- ambient air: embers rising from the fires + pale motes drifting down
  function ambientEmbers(dt, rate, count) {
    G.emberT -= dt;
    if (G.emberT > 0) return;
    G.emberT = rate;
    if (G.particles.length > 160) return;
    const viewL = G.camX - 30, viewW = G.viewW + 60;
    for (let i = 0; i < count; i++) {
      const mote = Math.random() < 0.45;
      if (mote) {
        addP({ x: viewL + Math.random() * viewW, y: 60 + Math.random() * 220, vx: rnd(-9, 9), vy: rnd(6, 22), life: rnd(2.4, 4.6), max: 4.6, size: rnd(1, 2.2), color: '#cfe6f2', grav: 0 });
      } else {
        const big = Math.random() < 0.14;
        addP({
          x: viewL + Math.random() * viewW, y: 250 + Math.random() * 170,
          vx: rnd(-16, 16), vy: -rnd(20, 62), life: rnd(1.6, 3.4), max: 3.4,
          size: big ? rnd(2.4, 3.6) : rnd(1, 2.2),
          color: Math.random() < 0.5 ? '#ff8a2a' : (big ? '#ffd27a' : '#ffb04a'), grav: -18
        });
      }
    }
  }

  function drawExitDoor(ctx, x) {
    const dx = x, dy = GROUND;
    const g = ctx.createLinearGradient(dx, dy - 110, dx, dy);
    g.addColorStop(0, 'rgba(255,150,50,.55)'); g.addColorStop(1, 'rgba(255,90,20,.12)');
    ctx.fillStyle = g; ctx.fillRect(dx - 18, dy - 108, 36, 108);
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3; ctx.strokeRect(dx - 18, dy - 108, 36, 108);
    ctx.fillStyle = '#ffcf7a';
    ctx.beginPath(); ctx.moveTo(dx, dy - 78); ctx.lineTo(dx - 10, dy - 56); ctx.lineTo(dx, dy - 34); ctx.lineTo(dx + 10, dy - 56); ctx.closePath(); ctx.fill();
  }

  function drawChest(ctx, x, opened) {
    const dx = x, dy = GROUND;
    ctx.fillStyle = '#2e2118'; ctx.fillRect(dx - 18, dy - 26, 36, 26);
    if (opened) {
      // lid thrown back
      ctx.fillStyle = '#4a3423'; ctx.save(); ctx.translate(dx - 20, dy - 26); ctx.rotate(-0.9); ctx.fillRect(0, -10, 40, 10); ctx.restore();
      ctx.fillStyle = 'rgba(255,200,120,.35)'; ctx.fillRect(dx - 15, dy - 24, 30, 6);
    } else {
      ctx.fillStyle = '#4a3423'; ctx.fillRect(dx - 20, dy - 34, 40, 10);
      ctx.fillStyle = '#ffb347'; ctx.fillRect(dx - 3, dy - 26, 6, 10);
    }
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 1.5; ctx.strokeRect(dx - 18.5, dy - 25.5, 37, 25);
    if (!opened) {
      // glow
      const g = ctx.createRadialGradient(dx, dy - 20, 2, dx, dy - 20, 46);
      g.addColorStop(0, 'rgba(255,160,60,.28)'); g.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = g; ctx.fillRect(dx - 50, dy - 66, 100, 76);
    }
  }

  // ---- in-room objects: spikes, breakable urns, warm shrines
  function drawRoomObjects(ctx) {
    const room = G.room, p = G.player;
    if (!room) return;
    if (room.hazards) for (const hz of room.hazards) {
      const hx = hz.col * TILE + 20, y = GROUND;
      ctx.fillStyle = 'rgba(8,10,12,.9)'; ctx.fillRect(hx - 19, y - 4, 38, 5);
      for (let i = -1; i <= 1; i++) {
        const sx = hx + i * 12;
        ctx.fillStyle = '#93a8b8';
        ctx.beginPath(); ctx.moveTo(sx - 5, y - 2); ctx.lineTo(sx, y - 22); ctx.lineTo(sx + 5, y - 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,130,64,.85)';
        ctx.beginPath(); ctx.moveTo(sx - 1.7, y - 16); ctx.lineTo(sx, y - 22); ctx.lineTo(sx + 1.7, y - 16); ctx.closePath(); ctx.fill();
      }
    }
    if (room.urns) for (const u of room.urns) {
      const ux = u.col * TILE + 20, y = GROUND;
      if (u.broken) {
        ctx.fillStyle = 'rgba(120,96,70,.72)';
        for (let i = 0; i < 4; i++) ctx.fillRect(ux - 14 + i * 8, y - 4 - (i % 2) * 2, 6, 3);
        continue;
      }
      ctx.fillStyle = 'rgba(3,5,7,.5)'; ctx.beginPath(); ctx.ellipse(ux, y, 15, 4, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#4a3524'; ctx.beginPath(); ctx.ellipse(ux, y - 19, 13, 18, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#6b4c33'; ctx.beginPath(); ctx.ellipse(ux - 3, y - 22, 6, 11, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#8a6544'; ctx.fillRect(ux - 9, y - 39, 18, 5); ctx.fillRect(ux - 7, y - 43, 14, 4);
      ctx.fillStyle = 'rgba(255,190,120,.35)'; ctx.fillRect(ux - 9, y - 39, 18, 1.6);
    }
    if (room.shrines) for (const s of room.shrines) {
      const sx = s.col * TILE + 20, y = GROUND;
      ctx.fillStyle = 'rgba(3,5,7,.5)'; ctx.beginPath(); ctx.ellipse(sx, y, 22, 5, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#1c2a35'; ctx.fillRect(sx - 17, y - 26, 34, 26);
      ctx.fillStyle = '#2a3e4e'; ctx.fillRect(sx - 21, y - 32, 42, 7);
      ctx.fillStyle = 'rgba(255,176,96,.35)'; ctx.fillRect(sx - 21, y - 32, 42, 1.8);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(sx - 17, y - 12, 34, 2);
      if (!s.used) {
        const pulse = 0.7 + 0.3 * Math.sin(G.t * 4 + sx);
        const g = ctx.createRadialGradient(sx, y - 40, 2, sx, y - 40, 62);
        g.addColorStop(0, 'rgba(255,210,130,' + (0.6 * pulse) + ')'); g.addColorStop(0.4, 'rgba(255,140,60,' + (0.28 * pulse) + ')'); g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, y - 40, 62, 0, 6.3); ctx.fill();
        for (let i = 0; i < 3; i++) {
          const fh = 10 + 7 * Math.abs(Math.sin(G.t * 5 + i * 1.7 + sx));
          ctx.fillStyle = 'rgba(255,' + (190 + i * 12) + ',100,.85)';
          ctx.beginPath(); ctx.moveTo(sx - 10 + i * 9, y - 34); ctx.quadraticCurveTo(sx - 5 + i * 9, y - 34 - fh * 0.6, sx + i * 9 - 1, y - 34 - fh);
          ctx.quadraticCurveTo(sx + 3 + i * 9, y - 34 - fh * 0.6, sx + 8 + i * 9, y - 34); ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = 'rgba(18,26,34,.92)'; ctx.fillRect(sx - 12, y - 36, 24, 4);
      }
      if (p && Math.abs(p.x - sx) < 120) drawInfoPlate(ctx, 'A WARM SHRINE', s.used ? 'Spent.' : 'Touch it — one boon of two.', sx, y - 66);
    }
  }

  // ---- the ashwalk room: mask plinths (threshold), vaults / whetstone / slate (after the stratum)
  function drawAshObjects(ctx) {
    const A = G.ash, p = G.player, run = G.run;
    if (!A) return;
    const y = GROUND;
    if (A.phase === 'entry' || A.phase === 'between') {
      for (let i = 0; i < A.offer.length; i++) {
        const x = ASH_PLINTH[i], id = A.offer[i], def = D.masks[id];
        const live = A.taken == null || A.taken === i;
        const lifted = A.taken === i;
        ctx.fillStyle = 'rgba(3,5,7,.5)'; ctx.beginPath(); ctx.ellipse(x, y, 24, 5, 0, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#1b2833'; ctx.fillRect(x - 18, y - 30, 36, 30);
        ctx.fillStyle = '#2a3d4d'; ctx.fillRect(x - 22, y - 38, 44, 9);
        ctx.fillStyle = 'rgba(255,176,96,.4)'; ctx.fillRect(x - 22, y - 38, 44, 1.8);
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x - 18, y - 14, 36, 2);
        const bob = Math.sin(G.t * 2.2 + i * 1.4) * 2.5;
        const my = y - 68 + bob;
        if (lifted) continue; // empty plinth: the mask is on you now
        if (live) {
          const pulse = A.taken === i ? 0.95 : 0.6 + 0.4 * Math.sin(G.t * 3 + i);
          const g = ctx.createRadialGradient(x, my, 2, x, my, A.taken === i ? 68 : 44);
          g.addColorStop(0, 'rgba(255,214,150,' + (0.5 * pulse) + ')'); g.addColorStop(1, 'rgba(255,150,60,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, my, A.taken === i ? 68 : 44, 0, 6.3); ctx.fill();
        }
        drawGearIcon(ctx, 'mask', x, my, 1.5, live);
        if (A.taken == null && p && p.onGround && Math.abs(p.x - x) < 116) drawInfoPlate(ctx, def.name, def.desc + ' — STRIKE to take it.', x, y - 110);
      }
    } else {
      const res = A.res || {};
      drawRunSlate(ctx, res);
      drawVault(ctx, ASH_SWIFT, 'SWIFT VAULT', res.swift, A.opened.swift,
        'Opened.', 'Sealed — this floor in ' + U.fmtTime(D.SWIFT_BELL) + ' or under.');
      drawVault(ctx, ASH_UNBROKEN, 'UNBROKEN VAULT', res.unbroken, A.opened.unbroken,
        'Opened.', 'Sealed — a hit got through.');
      if (run) drawWhetstone(ctx, run);
    }
    drawExitDoor(ctx, ASH_DOOR);
    if (p && Math.abs(p.x - ASH_DOOR) < 130) {
      const dl = A.phase === 'exit' ? 'RETURN TO THE FORGE'
        : A.phase === 'between' ? 'DEEPER \u00b7 ' + stratumAt((run ? run.depth : 0) + 1).name
        : 'THE WAY DOWN';
      drawPlate(ctx, dl, ASH_DOOR, y - 132, 'rgba(20,14,11,.92)', '#ffe6c4', 'rgba(255,196,120,.55)');
    }
  }

  function drawRunSlate(ctx, res) {
    // a hanging board high on the wall, left of the vaults: what the run was
    const x = 172, w = 300, top = 122;
    ctx.save();
    ctx.font = '10px ui-sans-serif,system-ui,sans-serif';
    const l2 = res.bpDelivered ? 'Blueprint delivered: ' + G.bpName(res.bpDelivered) + ' — waiting at the Anvil.' : (res.bpLost ? 'Blueprint lost with the hull.' : 'No blueprint carried out.');
    const lines = wrapText(ctx, l2, w - 20);
    const h = 34 + lines.length * 13;
    ctx.fillStyle = 'rgba(16,12,10,.94)'; roundRect(ctx, x - w / 2, top, w, h, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(120,160,180,.42)'; ctx.lineWidth = 1.4; roundRect(ctx, x - w / 2, top, w, h, 7); ctx.stroke();
    // chains up to the dark
    ctx.strokeStyle = 'rgba(12,18,22,.95)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 16, top); ctx.lineTo(x - w / 2 + 16, top - 30);
    ctx.moveTo(x + w / 2 - 16, top); ctx.lineTo(x + w / 2 - 16, top - 30); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,196,120,.9)'; ctx.font = '700 10.5px ui-sans-serif,system-ui,sans-serif';
    ctx.fillText('TIME ' + U.fmtTime(res.time || 0) + '  ·  KILLS ' + (res.kills || 0) + '  ·  BANKED +' + (res.cindersHeld || 0), x, top + 18);
    ctx.font = '10px ui-sans-serif,system-ui,sans-serif'; ctx.fillStyle = '#c9b8a4';
    lines.forEach((l, i) => ctx.fillText(l, x, top + 34 + i * 13));
    ctx.restore(); ctx.textAlign = 'left';
  }

  function drawVault(ctx, x, name, earned, opened, openedText, sealedText) {
    const y = GROUND, p = G.player;
    ctx.fillStyle = 'rgba(3,5,7,.5)'; ctx.beginPath(); ctx.ellipse(x, y, 30, 6, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#1b2833'; ctx.fillRect(x - 24, y - 44, 48, 44);
    ctx.fillStyle = '#263642'; ctx.fillRect(x - 28, y - 50, 56, 9);
    ctx.fillStyle = 'rgba(255,176,96,.35)'; ctx.fillRect(x - 28, y - 50, 56, 1.8);
    ctx.fillStyle = opened ? '#0d1418' : (earned ? '#3a2a1c' : '#182531'); ctx.fillRect(x - 16, y - 38, 32, 38);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - 16, y - 26, 32, 2); ctx.fillRect(x - 16, y - 12, 32, 2);
    if (earned && !opened) {
      const pulse = 0.65 + 0.35 * Math.sin(G.t * 4 + x);
      const g = ctx.createRadialGradient(x, y - 22, 2, x, y - 22, 48);
      g.addColorStop(0, 'rgba(255,210,130,' + (0.5 * pulse) + ')'); g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 22, 48, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(x + 9, y - 22, 3.4, 0, 6.3); ctx.fill();
    } else if (!earned) {
      ctx.strokeStyle = 'rgba(120,150,170,.5)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 15, y - 36); ctx.lineTo(x + 15, y - 4); ctx.moveTo(x + 15, y - 36); ctx.lineTo(x - 15, y - 4); ctx.stroke();
      ctx.fillStyle = '#6a4a34'; ctx.fillRect(x - 5, y - 24, 10, 10);
    } else {
      ctx.fillStyle = 'rgba(255,150,60,.2)'; ctx.fillRect(x - 13, y - 35, 26, 32);
      ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 6, y - 8, 12, 3);
    }
    if (p && Math.abs(p.x - x) < 118) drawInfoPlate(ctx, name, opened ? openedText : (earned ? 'Walk in to open it.' : sealedText), x, y - 66);
  }

  function drawWhetstone(ctx, run) {
    const x = ASH_WHET, y = GROUND, p = G.player;
    const can = run.sparks >= G.whetCost && run.wb < 3;
    ctx.fillStyle = 'rgba(3,5,7,.5)'; ctx.beginPath(); ctx.ellipse(x, y, 26, 5, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#1b2833'; ctx.fillRect(x - 14, y - 26, 28, 26);
    ctx.fillStyle = '#2a3d4d'; ctx.fillRect(x - 18, y - 32, 36, 8);
    ctx.save(); ctx.translate(x, y - 50);
    ctx.fillStyle = '#0f181e'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 6.3); ctx.fill();
    ctx.fillStyle = can ? '#5a6b78' : '#384854'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 6.3); ctx.fill();
    const spin = can ? G.t * 0.8 : 0;
    ctx.strokeStyle = 'rgba(10,14,18,.7)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const a = spin + i * 2.094; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); ctx.stroke(); }
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.3); ctx.fill();
    if (can) {
      const pulse = 0.6 + 0.4 * Math.sin(G.t * 5);
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 54);
      g.addColorStop(0, 'rgba(255,214,150,' + (0.34 * pulse) + ')'); g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 54, 0, 6.3); ctx.fill();
    }
    ctx.restore();
    if (p && Math.abs(p.x - x) < 130) {
      const st = run.wb >= 3 ? 'Keen already (3/3).' : (run.sparks < G.whetCost ? 'Needs ' + G.whetCost + ' sparks — you have ' + run.sparks + '.' : 'STRIKE to temper · ' + G.whetCost + ' sparks → +15% (' + run.wb + '/3 done)');
      drawInfoPlate(ctx, 'THE WHETSTONE', st, x, y - 100);
    }
  }

  // a kneeling elite: the hull-swap prompt sits over its body, the grab fills a bar under it
  function drawHullPrompt(ctx, e) {
    const p = G.player || {};
    const near = Math.abs((p.x || 0) - e.x) < 104;
    const k = clamp((p.hullT || 0) / 0.45, 0, 1);
    const cy = e.y - e.h - 46;
    // soft pulsing halo so the kneeling elite reads even behind the plate
    if (near && (G.t % 0.9) < 0.6) {
      const g0 = ctx.createRadialGradient(e.x, e.y - e.h * 0.4, 6, e.x, e.y - e.h * 0.4, 86);
      g0.addColorStop(0, 'rgba(255,206,140,' + (0.10 + 0.24 * k) + ')'); g0.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(e.x, e.y - e.h * 0.4, 86, 0, 6.3); ctx.fill();
    }
    drawInfoPlate(ctx, 'THE HULL IS GIVING', near ? 'Hold STRIKE to wear it \u00b7 tap to strike it down' : 'Walk up to it', e.x, cy);
    const bw = 96, bx = clamp(e.x - bw / 2, 8, ROOM_W - bw - 8), by = cy + 3;
    ctx.fillStyle = 'rgba(10,14,18,.85)'; roundRect(ctx, bx, by, bw, 5, 2.5); ctx.fill();
    if (k > 0) { ctx.fillStyle = '#ffcf7a'; roundRect(ctx, bx, by, Math.max(3, bw * k), 5, 2.5); ctx.fill(); }
  }

  function drawWorld(ctx) {
    const ash = G.mode === 'ash';
    drawBackdrop(ctx, ash ? 0.16 : 0.2);
    drawBackWall(ctx);
    drawProps(ctx, G.room.props, 0.2);
    drawTiles(ctx, G.room.grid);
    drawMist(ctx);
    drawGroundBand(ctx);
    // exit: one door you walk into, or a fork's two doors you choose between with STRIKE
    if (G.mode === 'run') {
      const room = G.room, pp = G.player;
      if (room.cleared) {
        for (const d of roomDoors(room)) {
          drawExitDoor(ctx, d.x);
          if (d.label) {
            const near = pp && Math.abs(pp.x - d.x) < 60;
            drawPlate(ctx, d.label + (near ? ' \u00b7 STRIKE' : ''), d.x, GROUND - 128, 'rgba(20,14,11,.94)', '#ffe6c4', 'rgba(255,196,120,.55)', '700 10px ui-sans-serif,system-ui,sans-serif');
          }
        }
      } else {
        const ex = room.exit ? room.exit.col * TILE + 20 : ROOM_W - 30;
        ctx.fillStyle = 'rgba(20,14,12,.85)'; ctx.fillRect(ex - 18, GROUND - 108, 36, 108);
      }
    }
    // chest
    if (G.room.chest && !G.room.chestOpen) drawChest(ctx, G.room.chest.col * TILE + 20);
    else if (G.mode === 'run' && G.room.chest) drawChest(ctx, G.room.chest.col * TILE + 20, true);
    if (G.mode === 'run') drawRoomObjects(ctx);
    if (ash) drawAshObjects(ctx);
    // fires
    for (const f of G.fires) {
      const a = Math.min(1, (f.life - f.t) * 2);
      ctx.fillStyle = 'rgba(255,110,30,' + (0.35 * a) + ')'; ctx.fillRect(f.x - 17, f.y - 22, 34, 24);
      ctx.fillStyle = 'rgba(255,190,90,' + (0.55 * a) + ')'; ctx.fillRect(f.x - 9, f.y - 14, 18, 14);
    }
    // totems
    for (const q of G.totems) {
      const bob = Math.sin(G.t * 4 + q.x) * 1.5;
      const tg = ctx.createRadialGradient(q.x, q.y - 22, 2, q.x, q.y - 22, 42);
      tg.addColorStop(0, 'rgba(255,150,60,.32)'); tg.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(q.x, q.y - 22, 42, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#1c2a36'; ctx.fillRect(q.x - 9, q.y - 30, 18, 30);
      ctx.fillStyle = '#2c4053'; ctx.fillRect(q.x - 12, q.y - 34, 24, 6);
      ctx.fillStyle = 'rgba(255,170,90,.5)'; ctx.fillRect(q.x - 12, q.y - 34, 24, 2);
      ctx.fillStyle = '#ffcf7a'; ctx.fillRect(q.x - 4, q.y - 25 + bob, 8, 9);
    }
    // pickups
    for (const k of G.pickups) drawPickup(ctx, k);
    // enemies
    for (const e of G.enemies) if (e.state !== 'dead' || e.t < 0.5) drawEnemy(ctx, e);
    // projectiles
    for (const b of G.projs) drawProj(ctx, b);
    // player
    if (G.player) drawPlayer(ctx, G.player);
    // particles
    for (const q of G.particles) {
      const a = Math.max(0, q.life / q.max);
      ctx.globalAlpha = a; ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.5 + a * 0.5), 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const e of G.enemies) if (e.state === 'broken') drawHullPrompt(ctx, e);
    drawForeground(ctx);
    drawTexts(ctx);
    if (G.pickups.length) drawGearLabels(ctx);
  }

  function drawTexts(ctx) {
    for (const t of G.texts) {
      const a = Math.max(0, 1 - t.t / t.life);
      ctx.globalAlpha = a; ctx.font = '800 ' + t.size + 'px ui-sans-serif,system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,10,8,.85)';
      ctx.strokeText(t.txt, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.txt, t.x, t.y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  // ---- canvas plates/labels: the only "UI" drawn in the world
  function wrapText(ctx, text, maxW) {
    const words = String(text).split(' '); const lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function drawPlate(ctx, text, cx, cy, bg, fg, border, font) {
    ctx.save();
    ctx.font = font || '700 11px ui-sans-serif,system-ui,sans-serif';
    const w = ctx.measureText(text).width + 18;
    const x = clamp(cx - w / 2, 6, ROOM_W - w - 6);
    ctx.fillStyle = bg || 'rgba(20,14,11,.92)'; roundRect(ctx, x, cy - 11, w, 22, 6); ctx.fill();
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.2; roundRect(ctx, x, cy - 11, w, 22, 6); ctx.stroke(); }
    ctx.fillStyle = fg || '#ffe6c4'; ctx.textAlign = 'center'; ctx.fillText(text, x + w / 2, cy + 4);
    ctx.restore(); ctx.textAlign = 'left';
  }
  // a two-line info plate that appears when you stand near a thing in the world
  function drawInfoPlate(ctx, title, desc, cx, cy) {
    ctx.save();
    const maxW = 190;
    ctx.font = '700 11.5px ui-sans-serif,system-ui,sans-serif';
    const tw = ctx.measureText(title).width;
    ctx.font = '10.5px ui-sans-serif,system-ui,sans-serif';
    const lines = desc ? wrapText(ctx, desc, maxW) : [];
    let lw = tw; for (const l of lines) lw = Math.max(lw, ctx.measureText(l).width);
    const w = lw + 22, h = 22 + lines.length * 13;
    const x = clamp(cx - w / 2, 6, ROOM_W - w - 6), y = cy - h;
    ctx.fillStyle = 'rgba(18,13,11,.94)'; roundRect(ctx, x, y, w, h, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,120,.6)'; ctx.lineWidth = 1.3; roundRect(ctx, x, y, w, h, 7); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9cc'; ctx.font = '700 11.5px ui-sans-serif,system-ui,sans-serif';
    ctx.fillText(title, x + w / 2, y + 15);
    ctx.font = '10.5px ui-sans-serif,system-ui,sans-serif'; ctx.fillStyle = '#c9b8a4';
    lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 29 + i * 13));
    ctx.restore(); ctx.textAlign = 'left';
  }
  function drawGearLabels(ctx) {
    const p = G.player; if (!p) return;
    // only the set you are standing at shows its names, so two offers never overprint each other
    let bestSet = null, bestD = 175;
    for (const k of G.pickups) {
      if (k.type !== 'gear') continue;
      const d = Math.abs(k.x - p.x); if (d < bestD) { bestD = d; bestSet = k.set; }
    }
    if (bestSet == null) return;
    let near = null, nd = 46;
    for (const k of G.pickups) {
      if (k.type !== 'gear' || k.set !== bestSet) continue;
      const d = Math.abs(k.x - p.x); if (d < nd) { nd = d; near = k; }
    }
    for (const k of G.pickups) {
      if (k.type !== 'gear' || k.set !== bestSet) continue;
      const tp = !!k.item.tempered;
      const txt = k.item.name.toUpperCase() + (tp ? '  ·  TEMPERED' : '') + (k === near && p.onGround ? '  ·  STRIKE' : '');
      drawPlate(ctx, txt, k.x, k.y - 38, 'rgba(20,14,11,.94)', tp ? '#ffe6a8' : '#ffe6c4', tp ? 'rgba(255,214,120,.85)' : 'rgba(255,196,120,.55)', '700 9px ui-sans-serif,system-ui,sans-serif');
    }
  }

  // one icon per item kind: weapons (blade), skills (flame), masks (oval) — also used on the forge rack
  function drawGearIcon(ctx, kind, x, y, s, owned) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const on = owned ? '#f0d6a6' : 'rgba(60,84,104,.7)';
    const hi = owned ? '#ffe9c0' : 'rgba(84,112,134,.55)';
    if (kind === 'weapon') {
      ctx.fillStyle = on; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(4, -4); ctx.lineTo(1.6, 6); ctx.lineTo(-1.6, 6); ctx.lineTo(-4, -4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = owned ? '#a87c46' : 'rgba(40,60,76,.8)'; ctx.fillRect(-5.4, 5, 10.8, 2.4); ctx.fillRect(-1.8, 7.4, 3.6, 5);
    } else if (kind === 'skill') {
      ctx.fillStyle = on; ctx.beginPath(); ctx.moveTo(0, -11); ctx.quadraticCurveTo(8, -2, 4.4, 6); ctx.quadraticCurveTo(0, 10, -4.4, 6); ctx.quadraticCurveTo(-8, -2, 0, -11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = hi; ctx.beginPath(); ctx.arc(0, 3, 2.6, 0, 6.3); ctx.fill();
    } else {
      ctx.fillStyle = on; ctx.beginPath(); ctx.ellipse(0, 0, 8.4, 10.4, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = owned ? '#2a1c13' : 'rgba(16,24,32,.9)';
      ctx.beginPath(); ctx.ellipse(-3.4, -1.6, 2.2, 2.8, 0.2, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.ellipse(3.4, -1.6, 2.2, 2.8, -0.2, 0, 6.3); ctx.fill();
      ctx.fillRect(-1, 5.4, 2, 3.4);
    }
    ctx.restore();
  }
  // ---- the rack ----------------------------------------------------------------
  // One fixed slot per catalog item, so an icon never jumps when something new is found.
  // Only what the ember can actually see is hung: gear it keeps (starter or smelted) and gear whose
  // blueprint has been carried out and is waiting on the bench. Nothing tells the player how many exist.
  function gearSlots() {
    const all = [];
    for (const id in D.weapons) all.push({ kind: 'weapon', id: id, def: D.weapons[id] });
    for (const id in D.skills) all.push({ kind: 'skill', id: id, def: D.skills[id] });
    for (const id in D.masks) all.push({ kind: 'mask', id: id, def: D.masks[id] });
    return all.map(it => {
      const owned = !!it.def.starter || smeltedFor(it.kind, it.id);
      const bp = bpFor(it.kind, it.id);
      const known = !owned && !!(bp && G.meta.blueprints[bp] && G.meta.blueprints[bp].found);
      return { kind: it.kind, id: it.id, name: it.def.name, owned: owned, known: known };
    });
  }
  // counts + names for the station sheets (owned = hung and lit; known = blueprint on the bench)
  G.rackInfo = function () {
    const out = { owned: 0, known: 0, byKind: { weapon: [], skill: [], mask: [] } };
    gearSlots().forEach(it => {
      if (it.owned) { out.owned++; out.byKind[it.kind].push(it.name); }
      else if (it.known) out.known++;
    });
    return out;
  };

  // ---- station-sheet thumbnails (painted onto small canvases in the DOM sheets) ----
  // one gear icon into a caller's context (Lift cards, Anvil paper)
  G.drawGear = function (ctx, kind, x, y, s, owned) { drawGearIcon(ctx, kind, x, y, s, owned); };
  // the wall rack as one strip: rail, pegs, one icon per item, the ones you keep lit
  G.drawRackStrip = function (canvas) {
    const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const slots = gearSlots();
    const y = 7;
    ctx.fillStyle = 'rgba(4,7,10,.5)'; ctx.fillRect(0, y + 6, w, 6);
    ctx.fillStyle = '#3a2a1c'; ctx.fillRect(0, y, w, 6);
    ctx.fillStyle = '#6e5438'; ctx.fillRect(0, y, w, 2);
    const n = slots.length, gap = (w - 24) / Math.max(1, n - 1);
    for (let i = 0; i < n; i++) {
      const it = slots[i];
      if (!it.owned && !it.known) continue; // not yet found: no peg, no hint
      const px = 12 + i * gap;
      ctx.fillStyle = '#2a1c13'; ctx.fillRect(px - 1, y + 2, 2, 7);
      if (it.owned) {
        const g = ctx.createRadialGradient(px, y + 20, 1, px, y + 20, 16);
        g.addColorStop(0, 'rgba(255,196,120,.42)'); g.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, y + 20, 16, 0, 6.3); ctx.fill();
      }
      drawGearIcon(ctx, it.kind, px, y + 20, 0.92, it.owned);
    }
  };
  // an enemy posed for a portrait canvas (feet at the bottom, transparent background) — same shapes as in play
  const ENEMY_BOX = { scrap: { cx: 3, w: 34, h: 54 }, spitter: { cx: 4, w: 42, h: 44 }, hound: { cx: 2, w: 48, h: 40 }, ironbound: { cx: 3, w: 66, h: 94 },
    scald: { cx: 5, w: 48, h: 52 }, brute: { cx: 2, w: 54, h: 76 }, slagheart: { cx: 2, w: 80, h: 100 } };
  // per-type accent colour (glow + rims), shared by the game and the station portraits
  const ACCENT = { scrap: '255,233,192', spitter: '182,255,106', hound: '255,106,58', ironbound: '255,154,58', scald: '255,196,90', brute: '255,120,96', slagheart: '255,150,70' };
  G.portrait = function (type, canvas, opts) {
    opts = opts || {};
    const box = ENEMY_BOX[type]; if (!box) return;
    const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const s = Math.min((w * 0.78) / box.w, (h * 0.82) / box.h);
    const accRGB = ACCENT[type] || '255,206,140';
    if (opts.glow !== false) {
      const gy = h * 0.5, gr = Math.max(w, h) * 0.55;
      const g0 = ctx.createRadialGradient(w / 2, gy, 2, w / 2, gy, gr);
      g0.addColorStop(0, 'rgba(' + accRGB + ',' + (opts.glowA == null ? 0.24 : opts.glowA) + ')'); g0.addColorStop(1, 'rgba(' + accRGB + ',0)');
      ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(w / 2, gy, gr, 0, 6.3); ctx.fill();
    }
    if (opts.shadow !== false) {
      ctx.fillStyle = opts.shadowColor || 'rgba(4,6,8,.34)';
      ctx.beginPath(); ctx.ellipse(w / 2, h * 0.93, box.w * s * 0.46, Math.max(3, h * 0.035), 0, 0, 6.3); ctx.fill();
    }
    ctx.save();
    ctx.translate(w / 2 - box.cx * s, h * 0.945); ctx.scale(s, s);
    drawEnemyShape(ctx, type, opts.state || 'chase', false);
    ctx.restore();
    if (opts.tint) { ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = opts.tint; ctx.fillRect(0, 0, w, h); ctx.restore(); }
  };

  // a gear pickup on the floor: colour+shape says what it is, the plate above says its name
  function drawGearItem(ctx, kind, x, y, s, tempered) {
    const col = kind === 'weapon' ? '255,196,110' : kind === 'skill' ? '140,214,255' : kind === 'maxhp' ? '196,220,236' : kind === 'sparks' ? '255,236,170' : '255,120,100';
    const g = ctx.createRadialGradient(x, y, 2, x, y, 26 * s);
    g.addColorStop(0, 'rgba(' + col + ',.42)'); g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26 * s, 0, 6.3); ctx.fill();
    if (tempered) {
      // Kiln-tempered: a gold ring and slow sparkle so it reads before the label does
      const tw = 0.6 + 0.4 * Math.sin(G.t * 6 + x);
      ctx.strokeStyle = 'rgba(255,226,150,' + (0.55 + 0.4 * tw) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 19 * s, 0, 6.3); ctx.stroke();
      ctx.fillStyle = 'rgba(255,238,180,' + tw + ')';
      for (let i = 0; i < 3; i++) { const a = G.t * 1.6 + i * 2.1; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 21 * s, y + Math.sin(a) * 14 * s, 1.6, 0, 6.3); ctx.fill(); }
    }
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (kind === 'weapon') {
      ctx.fillStyle = '#ffe6b0'; ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(5, -4); ctx.lineTo(2, 8); ctx.lineTo(-2, 8); ctx.lineTo(-5, -4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b98a4a'; ctx.fillRect(-6, 6, 12, 3); ctx.fillRect(-2, 9, 4, 6);
    } else if (kind === 'skill') {
      ctx.fillStyle = '#bfe9ff'; ctx.beginPath(); ctx.moveTo(0, -13); ctx.quadraticCurveTo(9, -2, 5, 7); ctx.quadraticCurveTo(0, 12, -5, 7); ctx.quadraticCurveTo(-9, -2, 0, -13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(0, 3, 3, 0, 6.3); ctx.fill();
    } else if (kind === 'maxhp') {
      ctx.fillStyle = '#d8e6f0'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(10, -7); ctx.lineTo(8, 6); ctx.lineTo(0, 12); ctx.lineTo(-8, 6); ctx.lineTo(-10, -7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a5c6c'; ctx.fillRect(-1.5, -6, 3, 12); ctx.fillRect(-5, -2, 10, 3);
    } else if (kind === 'sparks') {
      ctx.fillStyle = '#ffe6b0';
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; ctx.save(); ctx.translate(Math.cos(a) * 5, Math.sin(a) * 4); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(3, 0); ctx.lineTo(0, 6); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill(); ctx.restore(); }
    } else {
      ctx.fillStyle = '#ffb0a0'; ctx.beginPath(); ctx.arc(0, 3, 8, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffe6c4'; ctx.fillRect(-2, -12, 4, 7);
      ctx.fillStyle = '#ff6a55'; ctx.beginPath(); ctx.arc(0, 3, 4, 0, 6.3); ctx.fill();
    }    ctx.restore();
  }

  function drawPickup(ctx, k) {    const bob = Math.sin((k.t || 0) * 4) * 2;
    if (k.type === 'gear') {
      drawGearItem(ctx, k.item.kind, k.x, k.y + bob, 1, !!k.item.tempered);
      return;
    }
    if (k.type === 'spark') {
      ctx.save(); ctx.translate(k.x, k.y + bob); ctx.rotate(k.t * 2.2);
      ctx.fillStyle = '#ffe6b0'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 0); ctx.lineTo(0, 6); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (k.type === 'cinder') {
      const g = ctx.createRadialGradient(k.x, k.y + bob, 1, k.x, k.y + bob, 14);
      g.addColorStop(0, 'rgba(255,220,150,.95)'); g.addColorStop(0.4, 'rgba(255,138,42,.7)'); g.addColorStop(1, 'rgba(255,138,42,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(k.x, k.y + bob, 14, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffe0a8'; ctx.beginPath(); ctx.arc(k.x, k.y + bob, 3.4, 0, 6.3); ctx.fill();
    } else if (k.type === 'bp') {
      const yy = k.y + bob;
      ctx.save(); ctx.translate(k.x, yy);
      // soft halo drawn as a gradient (canvas shadowBlur is very slow on iOS)
      const hg = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      hg.addColorStop(0, 'rgba(255,190,90,.5)'); hg.addColorStop(0.6, 'rgba(255,170,70,.2)'); hg.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, 28, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#f0d9a8'; ctx.fillRect(-11, -14, 22, 28);
      ctx.fillStyle = '#b98a4a'; ctx.fillRect(-11, -14, 22, 4); ctx.fillRect(-11, 10, 22, 4);
      ctx.fillStyle = '#4a2c12'; ctx.fillRect(-6, -6, 12, 2); ctx.fillRect(-6, -1, 9, 2); ctx.fillRect(-6, 4, 11, 2);
      ctx.restore();
    } else if (k.type === 'heart') {
      ctx.fillStyle = '#ff5d4d'; ctx.beginPath(); ctx.arc(k.x, k.y + bob, 7, 0, 6.3); ctx.fill();
    }
  }

  function drawProj(ctx, b) {
    if (b.type === 'orb') {
      const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 18);
      g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.35, 'rgba(255,180,70,.9)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, 18, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, 6.3); ctx.fill();
    } else if (b.type === 'axe') {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin);
      ctx.fillStyle = '#c9a36a'; ctx.fillRect(-2, -14, 4, 28);
      ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.moveTo(2, -14); ctx.lineTo(14, -8); ctx.lineTo(14, 2); ctx.lineTo(2, -4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (b.type === 'pot') {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx) * 0.3);
      ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(0, -4, 4, 0, 6.3); ctx.fill();
      ctx.restore();
    } else if (b.type === 'arrow') {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx));
      ctx.strokeStyle = '#ffe6c4'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(8, 0); ctx.stroke();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(6, -4.5); ctx.lineTo(6, 4.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,150,70,.55)'; ctx.fillRect(-24, -3, 9, 2); ctx.fillRect(-24, 1, 9, 2);
      ctx.restore();
    } else if (b.type === 'ember') {
      const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 14);
      g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.4, 'rgba(255,160,70,.9)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, 14, 0, 6.3); ctx.fill();
    }
  }

  // ---- player art: crimson coat, bone plates, an ember where a head should be
  function drawPlayer(ctx, p) {
    const x = p.x, y = p.y;
    const flash = p.flash > 0;
    const dying = G.mode === 'dying';
    const alpha = (p.invuln > 0 && p.state !== 'roll' ? (0.55 + 0.45 * Math.sin(G.t * 40)) : 1) * (dying ? Math.max(0, 0.8 - (G.dieT || 0) * 0.55) : 1);
    ctx.save(); ctx.globalAlpha = alpha;
    // ember light pooled on the floor under the hull
    const halo = ctx.createRadialGradient(x, y - 4, 4, x, y - 4, 92);
    halo.addColorStop(0, 'rgba(255,150,60,.18)'); halo.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.ellipse(x, y - 4, 92, 22, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(3,5,7,.5)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 17, 4.5, 0, 0, 6.3); ctx.fill();
    // Kiln Ward: a warm shell that dims as it runs out
    if (p.wardT > 0) {
      const wk = Math.min(1, p.wardT / 3), pulse = 0.7 + 0.3 * Math.sin(G.t * 12);
      ctx.save();
      const wg = ctx.createRadialGradient(x, y - 22, 8, x, y - 22, 42);
      wg.addColorStop(0, 'rgba(255,214,150,0)'); wg.addColorStop(0.72, 'rgba(255,214,150,' + (0.22 * wk * pulse) + ')'); wg.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(x, y - 22, 42, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,224,170,' + (0.35 + 0.5 * wk) * pulse + ')'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(x, y - 22, 29, 34, 0, 0, 6.3); ctx.stroke();
      ctx.restore();
    }
    // wearing a hull (0.2 hull-swap): the Ironbound's body carries the ember for the rest of the run
    const hull = (G.run && G.run.hull && G.mode !== 'forge' && G.mode !== 'quench') ? D.hulls[G.run.hull] : null;
    if (hull && p.state !== 'roll' && !dying) {
      ctx.save(); ctx.translate(x, y);
      ctx.scale(p.face, 1);
      const bobH = Math.sin(G.t * 3) * 1.2;
      ctx.translate(0, bobH);
      const st = p.state === 'attack' ? (p.t < (p.swingDef ? p.swingDef.windup : 0) ? 'windup' : 'strike') : 'chase';
      const kH = p.state === 'attack' && p.swingDef ? (p.t < p.swingDef.windup ? clamp(p.t / p.swingDef.windup, 0, 1) : clamp((p.t - p.swingDef.windup) / Math.max(0.06, p.swingDef.active), 0, 1)) : 0;
      drawEnemyShape(ctx, G.run.hull, st, flash, kH, p.swingDef && p.swingDef.hullAtk);
      // the ember burning behind the breastplate
      const eg = ctx.createRadialGradient(4, -46, 2, 4, -46, hull.emberR || 30);
      eg.addColorStop(0, 'rgba(255,246,214,.95)'); eg.addColorStop(0.4, 'rgba(255,150,60,.55)'); eg.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(4, -46, hull.emberR || 30, 0, 6.3); ctx.fill();
      ctx.restore();
      ctx.restore(); return;
    }
    if (p.state === 'roll') {
      const k = p.t / 0.26;
      ctx.translate(x, y - 16); ctx.rotate(p.rollDir * k * Math.PI * 2);
      ctx.fillStyle = flash ? '#fff3d0' : '#e24c20';
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.3); ctx.fill();
      ctx.fillStyle = flash ? '#fff3d0' : '#f8efdc';
      ctx.beginPath(); ctx.arc(0, 0, 15, 0.5, 1.1); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      const cg = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 13);
      cg.addColorStop(0, 'rgba(255,236,170,.95)'); cg.addColorStop(0.5, 'rgba(255,140,44,.55)'); cg.addColorStop(1, 'rgba(255,140,44,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 6.3); ctx.fill();
      ctx.restore(); return;
    }
    // ---- pose: anticipation (coil back, crouch) -> swing (whip forward, lunge) -> follow-through (settle)
    const run = Math.abs(p.vx) > 60 && p.onGround;
    let bob = run ? Math.sin(G.t * 22) * 1.6 : Math.sin(G.t * 2.4) * 0.8;
    let lean = run ? clamp(p.vx * 0.00035, -0.12, 0.12) : clamp(p.vx * 0.0006, -0.06, 0.06);
    let crouch = 0, sx = 1, sy = 1, legF = 0, legB = 0, liftF = 0, liftB = 0, coatLift = 0, wa = 0.62, weaponOut = 1;
    let stride = run ? Math.sin(G.t * 22) * 7 : 0;
    const air = !p.onGround && !dying;
    if (air) {
      bob = 0; stride = 0;
      if (p.vy < 0) { sy = 1.06; sx = 0.96; legF = 3; liftF = 8; legB = -4; liftB = 4; coatLift = -7; }
      else { sy = 0.98; sx = 1.03; legF = 5; liftF = 1; legB = -5; liftB = 2; coatLift = 8; }
    }
    const landK = clamp((p.landT || 0) / 0.14, 0, 1);
    if (landK > 0 && p.onGround && !dying) { sy *= 1 - 0.17 * landK; sx *= 1 + 0.13 * landK; crouch += 5 * landK; liftF = 0; liftB = 0; }
    const hurtK = p.flash > 0 && !dying ? clamp(p.flash / 0.25, 0, 1) : 0;
    if (hurtK > 0) { lean -= 0.36 * hurtK; crouch += 2.5 * hurtK; sx *= 1 - 0.06 * hurtK; sy *= 1 - 0.04 * hurtK; wa = 0.62 + 0.7 * hurtK; }
    if (dying) { const dk = clamp((G.dieT || 0) / 0.9, 0, 1); lean -= 0.9 * dk; crouch += 9 * dk; sy *= 1 - 0.2 * dk; coatLift = 10 * dk; wa = 1.2 * dk; weaponOut = 1 - dk; }
    if (p.state === 'attack' && p.swingDef && !dying) {
      const sd = p.swingDef, t = p.t;
      if (t < sd.windup) {
        const k = clamp(t / sd.windup, 0, 1), e = k * k * (3 - 2 * k);
        lean = -0.26 * e; crouch += 4.5 * e; sy *= 1 - 0.06 * e; sx *= 1 + 0.03 * e;
        wa = 0.62 - 2.75 * e;                       // drawn back and up over the shoulder
      } else if (t < sd.windup + sd.active) {
        const k = clamp((t - sd.windup) / sd.active, 0, 1), e = 1 - (1 - k) * (1 - k);
        lean = -0.26 + 0.64 * e; crouch += 4.5 * (1 - e) - 2.5 * e; sy *= 1 - 0.06 + 0.13 * e; sx *= 1 + 0.03 + 0.07 * e;
        wa = -2.13 + 2.95 * e;                      // whips through to forward-down
      } else {
        const k = clamp((t - sd.windup - sd.active) / Math.max(0.05, sd.recover), 0, 1), e = 1 - (1 - k) * (1 - k);
        lean = 0.38 * (1 - e) + 0.06; crouch += 2.5 * (1 - e);
        wa = 0.82 - 0.2 * e;                        // follow-through settles
      }
      if (sd.throw) { wa = t < sd.windup ? 0.1 - 0.8 * (t / sd.windup) : 0.1 + 0.9 * clamp((t - sd.windup) / 0.09, 0, 1); }
    }
    ctx.translate(x, y);
    ctx.scale(p.face, 1);
    ctx.scale(sx, sy);
    ctx.rotate(lean);
    ctx.translate(0, crouch);
    const coat = flash ? '#fff3d0' : '#e24c20';
    const coat2 = flash ? '#fff3d0' : '#ff8a3c';
    const bone = flash ? '#fff3d0' : '#f8efdc';
    const dark = flash ? '#fff3d0' : '#0f0d11';
    // trailing scarf (movement read: streams behind when running, lifts in the air)
    const sw = Math.sin(G.t * 8) * 4 + clamp(-(p.vx || 0) * 0.05, -11, 11);
    ctx.strokeStyle = coat2; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -31 + bob); ctx.quadraticCurveTo(-18 + sw * 0.4, -30 + bob + 5, -27 + sw, -23 + bob + 7 + coatLift * 0.5); ctx.stroke();
    // legs: back leg, then front leg (boots ride at the foot)
    ctx.fillStyle = dark;
    ctx.fillRect(-9 - stride * 0.4 + legB, -15, 6.5, 15 - liftB);
    ctx.fillRect(3 + stride * 0.4 + legF, -15, 6.5, 15 - liftF);
    ctx.fillStyle = bone;
    ctx.fillRect(-9 - stride * 0.4 + legB, -3 - liftB, 6.5, 3); ctx.fillRect(3 + stride * 0.4 + legF, -3 - liftF, 6.5, 3);
    // coat (the hem drags behind when airborne / leaning)
    const hem = coatLift * 0.5 + lean * 16;
    ctx.fillStyle = coat;
    ctx.beginPath(); ctx.moveTo(-13 - hem * 0.25, -13 + bob); ctx.lineTo(13, -13 + bob); ctx.lineTo(11, -33 + bob); ctx.lineTo(-10, -33 + bob); ctx.closePath(); ctx.fill();
    // lit side of the coat
    ctx.fillStyle = coat2;
    ctx.beginPath(); ctx.moveTo(4, -13 + bob); ctx.lineTo(13, -13 + bob); ctx.lineTo(11, -33 + bob); ctx.lineTo(6, -33 + bob); ctx.closePath(); ctx.fill();
    // torn hem notch
    ctx.fillStyle = 'rgba(12,10,12,.75)';
    ctx.beginPath(); ctx.moveTo(-3, -13 + bob); ctx.lineTo(1, -23 + bob); ctx.lineTo(5, -13 + bob); ctx.closePath(); ctx.fill();
    // belt
    ctx.fillStyle = dark; ctx.fillRect(-11, -19 + bob, 22, 3.2);
    ctx.fillStyle = bone; ctx.fillRect(-2.5, -19.6 + bob, 5, 4.2);
    // shoulder plate
    ctx.fillStyle = bone;
    ctx.beginPath(); ctx.moveTo(-13, -27 + bob); ctx.lineTo(13, -30 + bob); ctx.lineTo(15, -24 + bob); ctx.lineTo(-13, -21 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(40,30,20,.35)'; ctx.fillRect(-13, -22.4 + bob, 28, 1.4);
    // hood + the ember inside it
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(2, -39 + bob, 8.6, 0, 6.3); ctx.fill();
    const pr = 0.86 + 0.14 * Math.sin(G.t * 7.3);
    // wide soft bloom first, then the ember itself (radial gradients, not shadowBlur: shadowBlur stalls iOS)
    const hb = ctx.createRadialGradient(3.5, -39.5 + bob, 5, 3.5, -39.5 + bob, 30 * pr);
    hb.addColorStop(0, 'rgba(255,170,80,.30)'); hb.addColorStop(0.5, 'rgba(255,140,60,.12)'); hb.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = hb; ctx.beginPath(); ctx.arc(3.5, -39.5 + bob, 30 * pr, 0, 6.3); ctx.fill();
    const hg = ctx.createRadialGradient(3.5, -39.5 + bob, 0.6, 3.5, -39.5 + bob, 13 * pr);
    hg.addColorStop(0, 'rgba(255,250,226,1)'); hg.addColorStop(0.32, 'rgba(255,196,96,.95)'); hg.addColorStop(1, 'rgba(255,110,30,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(3.5, -39.5 + bob, 13 * pr, 0, 6.3); ctx.fill();
    // furnace core in the chest
    const cg = ctx.createRadialGradient(0, -25 + bob, 0.5, 0, -25 + bob, 11);
    cg.addColorStop(0, 'rgba(255,232,170,.95)'); cg.addColorStop(0.45, 'rgba(255,150,60,.55)'); cg.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -25 + bob, 11, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#fff0c8'; ctx.beginPath(); ctx.arc(0, -25 + bob, 2.4, 0, 6.3); ctx.fill();
    // crisp cold rim on the leading edge so the silhouette reads against the warm wall
    ctx.strokeStyle = 'rgba(196,228,246,.34)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(2, -39 + bob, 8.6, -1.9, -0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-13, -27 + bob); ctx.lineTo(13, -30 + bob); ctx.stroke();
    // masks worn: little bone studs on the shoulder
    if (G.run && G.run.masks && G.mode !== 'forge') {
      for (let i = 0; i < G.run.masks.length; i++) { ctx.fillStyle = '#fff2d2'; ctx.beginPath(); ctx.arc(-9 + i * 8, -34.5 + bob, 2.2, 0, 6.3); ctx.fill(); }
    }
    // a carried blueprint is tucked in the belt where you can see it — and lose it
    if (G.run && G.run.carried && G.mode !== 'forge' && G.mode !== 'quench') {
      ctx.save(); ctx.translate(-8, -17 + bob); ctx.rotate(-0.35 + Math.sin(G.t * 4) * 0.08);
      ctx.fillStyle = '#f0d9a8'; ctx.fillRect(-7, -5, 14, 12);
      ctx.fillStyle = '#b98a4a'; ctx.fillRect(-7, -5, 14, 2); ctx.fillRect(-7, 5, 14, 2);
      ctx.fillStyle = '#4a2c12'; ctx.fillRect(-4, -1, 8, 1.4); ctx.fillRect(-4, 2, 6, 1.4);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,214,150,' + (0.35 + 0.2 * Math.sin(G.t * 9)) + ')'; ctx.beginPath(); ctx.arc(-8, -14 + bob, 3, 0, 6.3); ctx.fill();
    }
    // swing swoosh (behind the blade), sized by the weapon's real reach
    if (p.state === 'attack' && p.swingDef && !p.swingDef.throw) {
      const sd = p.swingDef, t = p.t;
      const cy = -26 + bob;
      const reach = (sd.reach || 80) * reachMul();
      if (t >= sd.windup && t <= sd.windup + sd.active + 0.08) {
        const k = clamp((t - sd.windup) / (sd.active + 0.08), 0, 1);
        const a0 = -0.95 + k * 1.5, a1 = a0 + 1.1;
        const g2 = ctx.createRadialGradient(0, cy, 8, 0, cy, reach);
        g2.addColorStop(0, 'rgba(255,228,170,0)'); g2.addColorStop(0.55, 'rgba(255,206,140,' + (0.62 * (1 - k * 0.55)) + ')'); g2.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(0, cy); ctx.arc(0, cy, reach, a0, a1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,250,232,' + (0.9 * (1 - k * 0.45)) + ')'; ctx.lineWidth = 8 - k * 5;
        ctx.beginPath(); ctx.arc(0, cy, reach - 6, a0 + 0.15, a1 - 0.1); ctx.stroke();
      } else if (t < sd.windup) {
        const k = t / sd.windup;
        ctx.strokeStyle = 'rgba(255,250,232,' + (0.4 + 0.45 * k) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, cy, 20 + 6 * k, -1.2, -0.3); ctx.stroke();
      }
    }
    // ---- the arm and the weapon actually in hand (forge: home, hands empty)
    if (G.run && G.mode !== 'forge' && G.mode !== 'lift' && weaponOut > 0.05) {
      const w = curWeapon();
      const shx = 5, shy = -30 + bob;
      const ax = shx + Math.cos(wa) * 14, ay = shy + Math.sin(wa) * 14;
      ctx.globalAlpha = alpha * weaponOut;
      ctx.strokeStyle = flash ? '#fff3d0' : '#c2421c'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(shx, shy); ctx.lineTo(ax, ay); ctx.stroke();
      ctx.fillStyle = bone; ctx.beginPath(); ctx.arc(ax, ay, 3, 0, 6.3); ctx.fill();
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(wa);
      drawHeldWeapon(ctx, w.ref, flash);
      ctx.restore();
      ctx.globalAlpha = alpha;
    }
    ctx.restore();
  }

  // the weapon in the hero's hand, drawn along +x from the grip — one silhouette per weapon in data.js
  function drawHeldWeapon(ctx, ref, flash) {
    const steel = flash ? '#fff3d0' : '#e8e0cf', steel2 = flash ? '#fff3d0' : '#a89b82', haft = flash ? '#fff3d0' : '#6e4c2c';
    const emberC = flash ? '#fff3d0' : '#ff9a3a';
    if (ref === 'hook') {
      ctx.fillStyle = haft; ctx.fillRect(-4, -2, 18, 4);
      ctx.strokeStyle = steel; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(26, -8); ctx.quadraticCurveTo(36, -10, 34, 2); ctx.quadraticCurveTo(32, 9, 25, 6); ctx.stroke();
      ctx.fillStyle = emberC; ctx.beginPath(); ctx.arc(25.5, 5.5, 2.2, 0, 6.3); ctx.fill();
    } else if (ref === 'hatchet') {
      ctx.fillStyle = haft; ctx.fillRect(-2, -2, 24, 4);
      ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(16, -2); ctx.lineTo(25, -13); ctx.lineTo(33, -11); ctx.quadraticCurveTo(36, -2, 31, 6); ctx.lineTo(24, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = steel2; ctx.beginPath(); ctx.moveTo(31, -10); ctx.quadraticCurveTo(36, -2, 31, 6); ctx.lineTo(28.5, 4.5); ctx.quadraticCurveTo(32, -1, 28.5, -8.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = emberC; ctx.fillRect(26, -2, 3, 3);
    } else if (ref === 'mace') {
      ctx.fillStyle = haft; ctx.fillRect(-4, -2.2, 34, 4.4);
      ctx.strokeStyle = steel2; ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) { const a = i * 1.047; ctx.beginPath(); ctx.moveTo(36 + Math.cos(a) * 6, Math.sin(a) * 6); ctx.lineTo(36 + Math.cos(a) * 11.5, Math.sin(a) * 11.5); ctx.stroke(); }
      ctx.fillStyle = steel2; ctx.beginPath(); ctx.arc(36, 0, 8, 0, 6.3); ctx.fill();
      ctx.fillStyle = steel; ctx.beginPath(); ctx.arc(36, 0, 5.4, 0, 6.3); ctx.fill();
      ctx.fillStyle = emberC; ctx.beginPath(); ctx.arc(36, 0, 2.2, 0, 6.3); ctx.fill();
    } else if (ref === 'twinfang') {
      for (let s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.rotate(s * 0.2);
        ctx.fillStyle = haft; ctx.fillRect(-3, -1.6, 8, 3.2);
        ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(30, 0); ctx.lineTo(5, 3.2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = emberC; ctx.fillRect(8, -0.8, 12, 1.6);
        ctx.restore();
      }
    } else if (ref === 'flail') {
      ctx.fillStyle = haft; ctx.fillRect(-4, -2.2, 20, 4.4);
      ctx.strokeStyle = steel2; ctx.lineWidth = 1.6; ctx.setLineDash([3, 2.4]);
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(40, 4); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = steel2; ctx.beginPath(); ctx.arc(44, 4.6, 6.5, 0, 6.3); ctx.fill();
      ctx.fillStyle = emberC; ctx.beginPath(); ctx.arc(44, 4.6, 2.4, 0, 6.3); ctx.fill();
    } else if (ref === 'pike') {
      ctx.fillStyle = haft; ctx.fillRect(-14, -1.8, 58, 3.6);
      ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(44, -5); ctx.lineTo(64, 0); ctx.lineTo(44, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = steel2; ctx.fillRect(42, -4.5, 3, 9);
      ctx.fillStyle = emberC; ctx.fillRect(40, -1, 4, 2);
    } else if (ref === 'emberbow') {
      ctx.strokeStyle = haft; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(6, -16); ctx.quadraticCurveTo(-10, 0, 6, 16); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,160,.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(6, -16); ctx.lineTo(6, 16); ctx.stroke();
      ctx.strokeStyle = flash ? '#fff3d0' : '#ffb347'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(30, 0); ctx.stroke();
      ctx.fillStyle = flash ? '#fff3d0' : '#ffe6b0'; ctx.beginPath(); ctx.moveTo(30, -3); ctx.lineTo(36, 0); ctx.lineTo(30, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,150,60,.5)'; ctx.beginPath(); ctx.arc(12, 0, 5, 0, 6.3); ctx.fill();
    } else {
      // cleaver (and anything new added later without its own silhouette)
      ctx.fillStyle = haft; ctx.fillRect(-4, -2, 12, 4);
      ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(38, -7); ctx.lineTo(44, -2); ctx.lineTo(42, 4); ctx.lineTo(20, 5); ctx.lineTo(8, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = steel2; ctx.fillRect(8, 1.5, 32, 1.6);
      ctx.fillStyle = emberC; ctx.fillRect(40, -5.5, 4, 8);
    }
  }

  // ---- enemy art: cold slate bodies, each with its own hot accent so it reads at a glance
  // the enemy bodies in local coords (origin at the feet, facing right) — shared by the sim's drawEnemy
  // and the station sheets' portraits so the Ledger and the Quench show the real creatures
  // k = 0..1 progress through the wind-up / the blow (poses coil then whip); hint = which attack it is winding
  function drawEnemyShape(ctx, type, state, flash, k, hint) {
    const body = flash ? '#fff3d0' : '#22313e';
    const body2 = flash ? '#fff3d0' : '#31465a';
    k = k == null ? 0 : k;
    const wind = state === 'windup', blow = state === 'strike', stag = state === 'stagger', rec = state === 'recover', broken = state === 'broken';
    ctx.save();
    if (type === 'scrap') {
      // coil back before the swing, lean into it, recoil off a hit, kneel when broken
      let rot = 0, px = 0, sy = 1, sx = 1, sw = -0.2;
      if (wind) { rot = -0.15 * k; px = -3 * k; sy = 1 - 0.09 * k; sx = 1 - 0.03 * k; sw = -0.35 - 1.05 * k; }
      else if (blow) { rot = 0.22; px = 3; sy = 0.95; sw = 1.05; }
      else if (rec) { rot = 0.09; sw = 0.55; }
      else if (stag) { rot = -0.24; px = -4; sw = 0.1; }
      else if (broken) { sy = 0.82; sx = 1.06; sw = 1.32; }
      ctx.translate(px, 0); ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.fillStyle = body;
      ctx.fillRect(-9, -14, 6, 14); ctx.fillRect(3, -14, 6, 14);
      ctx.fillStyle = body2;
      ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(11, -12); ctx.lineTo(8, -36); ctx.lineTo(-8, -36); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(150,190,210,.14)'; ctx.fillRect(-9, -34, 16, 2);            // cold rim
      ctx.save(); ctx.translate(8, -32); ctx.rotate(sw);
      ctx.fillStyle = body2; ctx.fillRect(0, -4, 8, 26);
      ctx.fillStyle = '#8a5730'; ctx.fillRect(2, 20, 16, 8);                               // rusted club
      ctx.fillStyle = 'rgba(255,170,90,.35)'; ctx.fillRect(2, 20, 16, 2);
      ctx.restore();
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(3, -42, 7.2, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(228,244,255,.75)'; ctx.lineWidth = 2;                           // cold rim on the crown
      ctx.beginPath(); ctx.arc(3, -42, 7.2, -2.6, -0.7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, -35.5); ctx.lineTo(8.5, -36.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, -11); ctx.lineTo(-11, -34); ctx.stroke();               // lit back edge
      const eye = broken ? 0.45 : 1;
      ctx.fillStyle = 'rgba(255,233,192,' + (0.95 * eye) + ')'; ctx.fillRect(5, -44.4, 5, 2.6);              // bone eye-light
      ctx.fillStyle = 'rgba(255,233,192,' + (0.28 * eye) + ')'; ctx.beginPath(); ctx.arc(8, -43.4, 6, 0, 6.3); ctx.fill();
    } else if (type === 'spitter') {
      // swells as it gathers, lips its shot, recoils on the blow
      let sx = 1, sy = 1, rot = 0;
      if (wind) { sx = 1 + 0.11 * k; sy = 1 + 0.13 * k; }
      else if (blow) { sx = 0.9; sy = 1.12; }
      else if (rec) { sx = 0.97; sy = 1.03; }
      else if (stag) { sx = 1.1; sy = 0.9; }
      else if (broken) { sx = 1.12; sy = 0.8; }
      ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, -20, 16, 20, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = body2; ctx.beginPath(); ctx.ellipse(2, -14, 10, 12, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(196,255,130,.8)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, -20, 16, 20, 0, -2.4, -0.7); ctx.stroke();
      // gathered glow: a hot knot at the mouth while it gathers
      const glow = flash ? 1 : (wind ? 0.55 + 0.45 * Math.sin(G.t * 30) : blow ? 1.2 : rec ? 0.3 : 0.6);
      const gg = ctx.createRadialGradient(7, -26, 1, 7, -26, 15);
      gg.addColorStop(0, 'rgba(214,255,150,' + Math.min(1, 0.95 * glow) + ')'); gg.addColorStop(0.45, 'rgba(150,240,80,' + (0.55 * glow) + ')'); gg.addColorStop(1, 'rgba(120,220,60,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(7, -26, 13, 15, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#e8ffc0'; ctx.beginPath(); ctx.arc(7, -26, 3.4 + (wind ? 1.6 * k : 0), 0, 6.3); ctx.fill();
    } else if (type === 'hound') {
      // haunches down and spine bared -> stretched flat for the lunge
      let sx = 1, sy = 1, rot = 0, px = 0, spike = 35;
      if (wind) { sx = 1 + 0.05 * k; sy = 1 - 0.17 * k; rot = 0.07 * k; px = -4 * k; spike = 35 + 9 * k; }
      else if (blow) { sx = 1.24; sy = 0.8; px = 6; rot = 0.02; spike = 30; }
      else if (rec) { sx = 1.06; sy = 0.96; }
      else if (stag) { rot = -0.28; px = -5; spike = 30; }
      ctx.translate(px, 0); ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, -13, 20, 12, 0, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(12, -18); ctx.lineTo(25, -27); ctx.lineTo(21, -10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,196,150,.82)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, -13, 20, 12, 0, -2.6, -0.6); ctx.stroke();
      // hot spine, brighter and longer when it is about to lunge
      const lit = wind ? 1 : 0.72;
      ctx.fillStyle = 'rgba(255,106,58,' + lit + ')';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 7 - 3, -22); ctx.lineTo(i * 7, -spike); ctx.lineTo(i * 7 + 3, -22); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,220,180,.9)'; ctx.fillRect(18, -23, 5, 2.8);
      ctx.fillStyle = 'rgba(255,180,110,.35)'; ctx.beginPath(); ctx.arc(21, -22, 7, 0, 6.3); ctx.fill();
    } else if (type === 'ironbound') {
      // the big arm goes overhead (slam / cleave) or tucks for the charge; it settles onto one knee when broken
      let rot = 0, px = 0, sy = 1, sx = 1, sw = -0.25;
      if (wind) {
        if (hint === 'charge') { rot = 0.1 * k; sy = 1 - 0.09 * k; sx = 1 + 0.05 * k; sw = -0.25 - 0.65 * k; }
        else { rot = -0.07 * k; sy = 1 - 0.03 * k; sw = -0.25 - 1.65 * k; }
      } else if (blow) {
        if (hint === 'charge') { rot = 0.2; sx = 1.08; sy = 0.94; px = 3; sw = -0.1; }
        else { rot = 0.15; px = 3; sy = 0.97; sw = 1.05; }
      } else if (rec) { rot = 0.05; sw = 0.35; }
      else if (stag) { rot = -0.05; px = -3; sw = -0.5; }
      else if (broken) { sy = 0.78; sx = 1.08; rot = 0.07; sw = 1.25; }
      ctx.translate(px, 0); ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.fillStyle = body;
      ctx.fillRect(-20, -26, 14, 26); ctx.fillRect(8, -26, 14, 26);
      ctx.fillStyle = body2;
      ctx.beginPath(); ctx.moveTo(-26, -24); ctx.lineTo(26, -24); ctx.lineTo(22, -64); ctx.lineTo(-22, -64); ctx.closePath(); ctx.fill();
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(4, -74, 11, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(228,244,255,.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(4, -74, 11, -2.6, -0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-26, -23); ctx.lineTo(-26, -62); ctx.stroke();
      ctx.fillStyle = 'rgba(150,190,210,.14)'; ctx.fillRect(-24, -63, 46, 2.5);
      ctx.strokeStyle = '#33485a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-22, -48); ctx.lineTo(24, -48); ctx.moveTo(0, -64); ctx.lineTo(0, -24); ctx.stroke();
      // molten seams in the plating
      ctx.strokeStyle = 'rgba(255,140,50,' + (wind ? 0.9 : broken ? 0.25 : 0.5) + ')'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-16, -56); ctx.lineTo(-8, -50); ctx.lineTo(-14, -40); ctx.moveTo(14, -60); ctx.lineTo(8, -52); ctx.stroke();
      // furnace chest
      const cg = ctx.createRadialGradient(4, -46, 2, 4, -46, 28);
      cg.addColorStop(0, 'rgba(255,232,170,' + (wind ? 1 : broken ? 0.35 : 0.8) + ')'); cg.addColorStop(0.42, 'rgba(255,116,44,.5)'); cg.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(4, -46, 28, 0, 6.3); ctx.fill();
      ctx.fillStyle = broken ? 'rgba(255,243,214,.4)' : '#fff3d6'; ctx.fillRect(2, -77.6, 5.4, 3.2); ctx.fillRect(10, -77.6, 4.2, 3.2);
      // big arm
      ctx.save(); ctx.translate(22, -58); ctx.rotate(sw);
      ctx.fillStyle = body; ctx.fillRect(0, -6, 14, 46);
      ctx.fillStyle = '#2a3c4c'; ctx.fillRect(-4, 36, 28, 14);
      ctx.fillStyle = 'rgba(255,150,70,.35)'; ctx.fillRect(-4, 36, 28, 2);
      ctx.restore();
    } else if (type === 'scald') {
      // the tar cistern: swells as it gathers its lob, lurches forward to loose it
      let sx = 1, sy = 1, rot = 0;
      if (wind) { sx = 1 + 0.10 * k; sy = 1 + 0.14 * k; rot = -0.08 * k; }
      else if (blow) { sx = 1.08; sy = 0.94; rot = 0.12; }
      else if (rec) { sx = 0.97; sy = 1.02; rot = -0.03; }
      else if (stag) { sx = 1.12; sy = 0.88; rot = 0.1; }
      else if (broken) { sx = 1.15; sy = 0.78; }
      ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.fillStyle = body;
      ctx.fillRect(-11, -14, 6, 14); ctx.fillRect(5, -14, 6, 14);                           // scalded legs
      ctx.fillStyle = body2;
      ctx.beginPath(); ctx.ellipse(0, -24, 17, 16, 0, 0, 6.3); ctx.fill();                   // cistern belly
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(-2, -40, 10, 5, 0, 0, 6.3); ctx.fill();                   // lid
      ctx.strokeStyle = 'rgba(255,196,90,.8)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, -24, 17, 16, 0, -2.5, -0.7); ctx.stroke();             // hot rim
      ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(9, -34); ctx.lineTo(24, -30); ctx.lineTo(23, -22); ctx.lineTo(10, -22); ctx.closePath(); ctx.fill(); // spout
      const glow = flash ? 1 : (wind ? 0.6 + 0.4 * Math.sin(G.t * 28) : blow ? 1.25 : rec ? 0.3 : 0.55);
      const gg = ctx.createRadialGradient(22, -27, 1, 22, -27, 14);
      gg.addColorStop(0, 'rgba(255,236,170,' + Math.min(1, 0.95 * glow) + ')'); gg.addColorStop(0.45, 'rgba(255,170,70,' + (0.5 * glow) + ')'); gg.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(22, -27, 14, 0, 6.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,176,96,.5)';
      ctx.fillRect(-6, -14, 2.4, 6 + (wind ? 4 * k : 0)); ctx.fillRect(2, -13, 2, 5);         // drips
    } else if (type === 'brute') {
      // the vat brute: a barrel of a body with two iron fists — raises them to crush, stamps for quake
      let rot = 0, px = 0, sy = 1, sx = 1, arm = -0.3, arm2 = 0.2;
      const quake = hint === 'quake';
      if (wind) {
        if (quake) { sy = 1 + 0.06 * k; sx = 1 - 0.04 * k; arm = 0.5; arm2 = -0.5; }
        else { rot = -0.12 * k; sy = 1 - 0.05 * k; arm = -0.3 - 1.3 * k; arm2 = 0.2 - 1.1 * k; }
      } else if (blow) {
        if (quake) { sy = 0.86; sx = 1.12; px = 2; arm = 0.9; arm2 = -0.9; }
        else { rot = 0.18; px = 4; sy = 0.94; arm = 1.1; arm2 = 1.2; }
      } else if (rec) { rot = 0.06; arm = 0.4; arm2 = 0.5; }
      else if (stag) { rot = -0.16; px = -3; arm = 0.1; arm2 = 0; }
      else if (broken) { sy = 0.76; sx = 1.1; rot = 0.06; arm = 1.1; arm2 = -0.9; }
      ctx.translate(px, 0); ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.fillStyle = body;
      ctx.fillRect(-16, -22, 13, 22); ctx.fillRect(4, -22, 13, 22);
      ctx.fillStyle = body2;
      ctx.beginPath(); ctx.moveTo(-21, -20); ctx.lineTo(21, -20); ctx.lineTo(18, -54); ctx.lineTo(-18, -54); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(150,190,210,.14)'; ctx.fillRect(-18, -53, 34, 2.4);
      for (const s of [0, 1]) {
        ctx.save(); ctx.translate(s ? 17 : -17, -50); ctx.rotate(s ? arm2 : arm);
        ctx.fillStyle = body; ctx.fillRect(-6, 0, 12, 30);
        ctx.fillStyle = '#2a3c4c'; ctx.fillRect(-8, 26, 16, 11);
        ctx.fillStyle = 'rgba(255,130,80,.4)'; ctx.fillRect(-8, 26, 16, 2);
        ctx.restore();
      }
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(2, -60, 8.4, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(228,244,255,.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(2, -60, 8.4, -2.5, -0.7); ctx.stroke();
      const cg = ctx.createRadialGradient(2, -38, 2, 2, -38, 20);
      cg.addColorStop(0, 'rgba(255,180,110,' + (wind ? 0.95 : 0.7) + ')'); cg.addColorStop(0.5, 'rgba(255,120,70,.4)'); cg.addColorStop(1, 'rgba(255,110,60,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(2, -38, 20, 0, 6.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,236,200,.95)'; ctx.fillRect(-3, -62, 4, 2.6); ctx.fillRect(4, -62, 3.2, 2.6);
    } else if (type === 'slagheart') {
      // the Vats' boss: a furnace bolted into a vat, furnace mouth in the belly, two great arms
      let rot = 0, px = 0, sy = 1, sx = 1, arm = -0.2, arm2 = 0.2, mouth = 0.5;
      if (wind) {
        if (hint === 'charge') { rot = 0.08 * k; sy = 1 - 0.07 * k; sx = 1 + 0.05 * k; arm = 0.4 * k; arm2 = -0.4 * k; }
        else if (hint === 'volley') { mouth = 0.55 + 0.45 * Math.abs(Math.sin(G.t * 30)); sx = 1 + 0.03 * k; sy = 1 + 0.03 * k; arm = -0.2 - 0.5 * k; arm2 = 0.2 + 0.5 * k; }
        else if (hint === 'sweep') { rot = -0.1 * k; arm = -0.2 - 1.2 * k; arm2 = 0.2 + 0.4 * k; mouth = 0.8; }
        else { rot = -0.06 * k; sy = 1 - 0.04 * k; arm = -0.2 - 1.5 * k; arm2 = 0.2 - 1.5 * k; }
      } else if (blow) {
        if (hint === 'charge') { rot = 0.16; px = 4; sx = 1.06; sy = 0.95; arm = 0.5; arm2 = -0.5; }
        else if (hint === 'volley') { mouth = 1.3; rot = -0.04; }
        else if (hint === 'sweep') { rot = 0.14; px = 3; arm = 1.15; arm2 = 0.3; }
        else { rot = 0.12; px = 3; sy = 0.95; arm = 1.05; arm2 = 1.05; }
      } else if (rec) { rot = 0.04; arm = 0.4; arm2 = 0.3; mouth = 0.6; }
      else if (stag) { rot = -0.05; px = -2; }
      else if (broken) { sy = 0.76; sx = 1.08; rot = 0.05; arm = 1.2; arm2 = -0.9; mouth = 0.15; }
      ctx.translate(px, 0); ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(-30, -22); ctx.lineTo(30, -22); ctx.lineTo(24, -4); ctx.lineTo(-24, -4); ctx.closePath(); ctx.fill();  // the vat
      ctx.fillStyle = 'rgba(255,150,70,.35)'; ctx.fillRect(-24, -8, 48, 2.6);
      ctx.fillStyle = body2;
      ctx.beginPath(); ctx.moveTo(-26, -20); ctx.lineTo(26, -20); ctx.lineTo(20, -58); ctx.lineTo(-20, -58); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(150,190,210,.14)'; ctx.fillRect(-20, -57, 38, 2.6);
      ctx.strokeStyle = '#33485a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-18, -54); ctx.lineTo(-26, -76); ctx.lineTo(-20, -88); ctx.moveTo(18, -54); ctx.lineTo(26, -76); ctx.lineTo(20, -88); ctx.stroke();
      const mg = ctx.createRadialGradient(2, -38, 2, 2, -38, 30);
      mg.addColorStop(0, 'rgba(255,244,214,' + Math.min(1, 0.95 * mouth) + ')');
      mg.addColorStop(0.35, 'rgba(255,150,60,' + (0.6 * mouth) + ')'); mg.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(2, -38, 30, 0, 6.3); ctx.fill();
      ctx.fillStyle = 'rgba(12,16,20,.85)';
      for (let i = -1; i <= 1; i++) ctx.fillRect(-12 + i * 10, -50, 4, 24);
      ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(-17, -56); ctx.lineTo(17, -56); ctx.lineTo(11, -86); ctx.lineTo(-11, -86); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(228,244,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -82, 14, -2.5, -0.6); ctx.stroke();
      ctx.fillStyle = 'rgba(255,236,200,.95)'; ctx.fillRect(-8, -76, 6, 3.4); ctx.fillRect(3, -76, 6, 3.4);
      ctx.fillStyle = 'rgba(255,160,80,.35)'; ctx.beginPath(); ctx.arc(0, -74, 16, 0, 6.3); ctx.fill();
      for (const s of [0, 1]) {
        ctx.save(); ctx.translate(s ? 21 : -21, -50); ctx.rotate(s ? arm2 : arm);
        ctx.fillStyle = body; ctx.fillRect(-7, 0, 14, 40);
        ctx.fillStyle = '#2a3c4c'; ctx.fillRect(-12, 36, 24, 16);
        ctx.fillStyle = 'rgba(255,150,70,.4)'; ctx.fillRect(-12, 36, 24, 2.6);
        ctx.restore();
      }
    } else {
      const d = (D.enemies && D.enemies[type]) || { w: 30, h: 40 };
      ctx.fillStyle = body; ctx.fillRect(-d.w / 2, -d.h, d.w, d.h);
    }
    ctx.restore();
  }

  function drawEnemy(ctx, e) {
    const x = e.x, y = e.y, def = e.def;
    const dying = e.state === 'dead';
    ctx.save();
    if (dying) { ctx.globalAlpha = Math.max(0, 1 - e.t / 0.45); ctx.translate(0, e.t * 30); }
    // shadow
    ctx.fillStyle = 'rgba(3,5,7,.5)'; ctx.beginPath(); ctx.ellipse(x, y + 2, e.w * 0.55, 5, 0, 0, 6.3); ctx.fill();
    // telegraph behind body
    if (e.state === 'windup' && e.atk) drawTell(ctx, e);
    const flash = e.flash > 0;
    const bob = (e.state === 'chase' || e.state === 'recover') ? Math.sin(G.t * 6 + e.id) * 1.1 : 0;
    // per-type accent colour
    const accRGB = ACCENT[e.type] || '255,206,140';
    if (!dying) {
      const gr = e.h * 1.25 + 20, gy = y - e.h * 0.55;
      const g0 = ctx.createRadialGradient(x, gy, 4, x, gy, gr);
      const a0 = e.state === 'windup' ? 0.36 : e.state === 'broken' ? 0.12 : 0.22;
      g0.addColorStop(0, 'rgba(' + accRGB + ',' + a0 + ')'); g0.addColorStop(1, 'rgba(' + accRGB + ',0)');
      ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(x, gy, gr, 0, 6.3); ctx.fill();
    }
    let pk = 0;
    // the wind-up is scaled by windMul on a boss's later phases: measure against the real wind-up, not the base one
    if (e.state === 'windup' && e.atk) pk = clamp(e.t / (e.atk.windup * (e.windMul || 1)), 0, 1);
    else if (e.state === 'strike') pk = 1;
    ctx.translate(x, y + bob);
    ctx.scale(e.face, 1);
    // a fresh hit squashes the body for a beat
    if (flash && !dying) { ctx.scale(1.06, 0.94); }
    if (e.scale && e.scale !== 1) ctx.scale(e.scale, e.scale); // an elite spawn of a pooled body draws bigger
    drawEnemyShape(ctx, e.type, e.state, flash, pk, e.atkId);
    ctx.restore();

    // hp bar for elite or recently damaged
    if (!dying && (e.elite || e.hpShow > 0)) {
      const w = e.w + 10, x0 = e.x - w / 2, y0 = e.y - e.h - 16;
      ctx.fillStyle = 'rgba(6,9,12,.85)'; ctx.fillRect(x0, y0, w, 5);
      ctx.fillStyle = e.elite ? '#ff8a2a' : '#ffd08a'; ctx.fillRect(x0, y0, w * Math.max(0, e.hp / e.maxhp), 5);
    }
  }

  // the shared tell vocabulary: glint (melee) / orb (ranged) / ring (ground)
  function drawTell(ctx, e) {
    // a boss's later phases wind up faster (windMul); the tell must still fill across the real wind-up so its
    // red peak lands right before the blow — against the base windup it stalled at 0.86 / 0.72 and never peaked
    const a = e.atk, k = clamp(e.t / (a.windup * (e.windMul || 1)), 0, 1), peak = k > 0.86;
    const bx = e.x, ground = e.y;
    if (a.tell === 'glint') {
      const reach = (a.reach || 100) * 1.0, h = a.h || 50;
      const cy = ground - h * 0.9;
      ctx.save(); ctx.globalAlpha = 0.22 + 0.3 * k;
      const col = peak ? 'rgba(255,64,48,' : 'rgba(255,244,225,';
      const g = ctx.createRadialGradient(bx, cy, 6, bx, cy, reach);
      g.addColorStop(0, col + '0)'); g.addColorStop(1, col + '0.85)');
      ctx.fillStyle = g;
      const a0 = e.face > 0 ? -0.85 : Math.PI - 0.85, a1 = e.face > 0 ? 0.85 : Math.PI + 0.85;
      ctx.beginPath(); ctx.moveTo(bx, cy); ctx.arc(bx, cy, reach, a0, a1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = peak ? '#ff4030' : '#fff4e1'; ctx.lineWidth = peak ? 3 : 1.5; ctx.globalAlpha = 0.5 + 0.5 * k;
      ctx.beginPath(); ctx.arc(bx, cy, reach, a0, a1); ctx.stroke();
      ctx.restore();
    } else if (a.tell === 'orb') {
      const cy = ground - e.h * 0.62, cx = bx + e.face * 14;
      const rad = 5 + 10 * k;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad + 8);
      g.addColorStop(0, peak ? 'rgba(255,80,60,1)' : 'rgba(255,232,170,1)'); g.addColorStop(0.4, 'rgba(255,170,70,.85)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad + 8, 0, 6.3); ctx.fill();
      ctx.strokeStyle = peak ? '#ff4030' : 'rgba(255,220,150,.7)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.3); ctx.stroke();
    } else if (a.tell === 'ring') {
      const col = peak ? '#ff4030' : '#ffd9a0';
      if (a.radius) {
        // slam: ring on the ground where it lands
        const cx = bx + e.face * 26;
        ctx.save(); ctx.globalAlpha = 0.4 + 0.5 * k;
        ctx.strokeStyle = col; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(cx, ground - 2, a.radius * k, a.radius * 0.32 * k, 0, 0, 6.3); ctx.stroke();
        ctx.globalAlpha = 0.12 + 0.2 * k; ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(cx, ground - 2, a.radius, a.radius * 0.32, 0, 0, 6.3); ctx.fill();
        ctx.restore();
      } else {
        // dash lane: a soft fading band along the ground with a leading edge (never a hard box)
        const len = (a.range || 240) * k, x0 = bx, x1 = bx + e.face * len;
        const hh = (a.h || 34) + 6;
        const lg = ctx.createLinearGradient(x0, 0, x1, 0);
        lg.addColorStop(0, peak ? 'rgba(255,90,64,.55)' : 'rgba(255,196,120,.48)');
        lg.addColorStop(0.72, 'rgba(255,160,84,.24)'); lg.addColorStop(1, 'rgba(255,150,70,0)');
        ctx.save(); ctx.globalAlpha = 0.6 + 0.35 * k;
        ctx.fillStyle = lg;
        ctx.fillRect(Math.min(x0, x1), ground - hh, Math.abs(x1 - x0), hh);
        ctx.fillStyle = peak ? 'rgba(255,96,70,.85)' : 'rgba(255,236,200,.72)';
        ctx.fillRect(x1 - e.face * 5 - 3, ground - hh, 6, hh);
        ctx.fillRect(x0 - 3, ground - hh, 6, hh);
        ctx.restore();
      }
    }
  }
  function abs(v) { return v < 0 ? -v : v; }

  // ---- the forge scene
  // the wall rack: every weapon, skill and mask in the game hangs on a peg; the ones you keep glow
  function drawRack(ctx) {
    const x0 = 56, x1 = 1164, y = 226;
    ctx.fillStyle = 'rgba(4,7,10,.55)'; ctx.fillRect(x0, y + 5, x1 - x0, 8);
    ctx.fillStyle = '#3a2a1c'; ctx.fillRect(x0, y, x1 - x0, 7);
    ctx.fillStyle = '#5a4430'; ctx.fillRect(x0, y, x1 - x0, 2.4);
    // only what you keep or have a blueprint for hangs here — the wall fills in as you find things
    const slots = gearSlots();
    const gap = (x1 - x0 - 40) / Math.max(1, slots.length - 1);
    let kept = 0;
    for (let i = 0; i < slots.length; i++) {
      const it = slots[i];
      if (!it.owned && !it.known) continue; // not yet found: no peg, no silhouette
      if (it.owned) kept++;
      const px = x0 + 20 + i * gap;
      ctx.fillStyle = '#2a1c13'; ctx.fillRect(px - 1.4, y + 2, 2.8, 8);
      if (it.owned) {
        const g = ctx.createRadialGradient(px, y + 22, 2, px, y + 22, 22);
        g.addColorStop(0, 'rgba(255,196,120,.30)'); g.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, y + 22, 22, 0, 6.3); ctx.fill();
      }
      drawGearIcon(ctx, it.kind, px, y + 22, 1, it.owned);
    }
    ctx.save();
    ctx.font = '700 8.5px ui-sans-serif,system-ui,sans-serif'; ctx.textAlign = 'center';
    const label = 'WHAT YOU KEEP  ' + kept;
    const lw = ctx.measureText(label).width + 14, lx = ROOM_W / 2 - 26;
    // hang the plate just above the beam so it never covers the pegs
    ctx.fillStyle = 'rgba(13,21,28,.94)'; roundRect(ctx, lx - lw / 2, y - 15, lw, 11, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,120,.35)'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(lx - lw / 2 + 8, y - 4); ctx.lineTo(lx - lw / 2 + 8, y); ctx.moveTo(lx + lw / 2 - 8, y - 4); ctx.lineTo(lx + lw / 2 - 8, y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,206,140,.9)'; ctx.fillText(label, lx, y - 6);
    ctx.restore(); ctx.textAlign = 'left';
  }

  // the coal heap by the furnace grows with the cinders you have banked
  function drawCoalHeap(ctx) {
    const c = G.meta.cinders || 0, x = 486, y = GROUND;
    const n = Math.min(1, Math.sqrt(c) / 14);
    const w = 28 + n * 40, h = 12 + n * 26;
    ctx.fillStyle = 'rgba(6,9,12,.55)'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.62, 7, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#141b22'; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x - w * 0.2, y - h, x + w * 0.1, y - h * 0.86); ctx.quadraticCurveTo(x + w * 0.36, y - h * 0.5, x + w / 2, y); ctx.closePath(); ctx.fill();
    const lumps = 6 + Math.round(n * 12);
    for (let i = 0; i < lumps; i++) {
      const t = hash2(i, 11), u = hash2(i, 23);
      const lx = x - w / 2 + 6 + t * (w - 12), ly = y - 4 - u * (h - 6) * (1 - Math.abs(t - 0.45) * 1.2);
      ctx.fillStyle = u > 0.74 ? '#ff8a2a' : (i % 2 ? '#1c2630' : '#222e3a');
      ctx.fillRect(lx, Math.max(y - h + 2, ly), 4.5, 3.6);
    }
    drawPlate(ctx, 'CINDERS ' + c, x, y - h - 34, 'rgba(16,22,28,.92)', '#ffe6c4', 'rgba(255,196,120,.4)', '700 10px ui-sans-serif,system-ui,sans-serif');
  }

  // the anvil bench: delivered blueprints wait as paper; the one being smelted sits under the hammer
  function drawAnvilWork(ctx) {
    const ax = G.forge.stations[1].x, y = GROUND;
    const sm = G.forge.smelt;
    let delivered = 0;
    for (const id in D.blueprints) { const b = G.meta.blueprints[id]; if (b.found && !b.smelted) delivered++; }
    if (!sm && !delivered) return;
    const sheets = sm ? 1 : Math.min(3, delivered);
    for (let i = sheets - 1; i >= 0; i--) {
      ctx.save(); ctx.translate(ax - 2 + i * 1.4, y - 40 - i * 2.4); ctx.rotate(-0.07 + i * 0.05);
      ctx.fillStyle = i === 0 ? '#f0d9a8' : '#c9b07f'; ctx.fillRect(-11, -7, 22, 14);
      ctx.fillStyle = '#b98a4a'; ctx.fillRect(-11, -7, 22, 2.2); ctx.fillRect(-11, 4.8, 22, 2.2);
      ctx.fillStyle = '#4a2c12'; ctx.fillRect(-7, -2.4, 12, 1.5); ctx.fillRect(-7, 0.6, 9, 1.5); ctx.fillRect(-7, 3.4, 11, 1.5);
      ctx.restore();
    }
    if (sm) {
      const pulse = 0.65 + 0.35 * Math.sin(G.t * 6);
      const g = ctx.createRadialGradient(ax - 2, y - 40, 2, ax - 2, y - 40, 46);
      g.addColorStop(0, 'rgba(255,214,150,' + (0.45 * pulse) + ')'); g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax - 2, y - 40, 46, 0, 6.3); ctx.fill();
      // hammer swings down onto the paper and lifts again
      const sw = G.forge.hammerT > 0 ? (1 - G.forge.hammerT / 0.22) : 0;
      const ang = G.forge.hammerT > 0 ? (-1.15 + sw * 1.75) : -0.55;
      ctx.save(); ctx.translate(ax + 44, y - 52); ctx.rotate(ang);
      ctx.fillStyle = '#6a4a2c'; ctx.fillRect(-2.2, -6, 4.4, 38);
      ctx.fillStyle = '#9aa8b4'; ctx.fillRect(-11, -16, 22, 12);
      ctx.fillStyle = 'rgba(255,220,170,.5)'; ctx.fillRect(-11, -16, 22, 2.4);
      ctx.restore();
      // blows landed / left
      for (let i = 0; i < sm.need; i++) {
        ctx.fillStyle = i < sm.hits ? '#ffb347' : 'rgba(110,140,160,.5)';
        ctx.fillRect(ax - 66 + i * 12, y - 92, 8, 6);
      }
    }
  }

  // the ride down: a shaft wall falling past, the cage, the hero inside it
  function drawLift(ctx) {
    const k = clamp(G.liftT / 0.95, 0, 1);
    const cx = G.camX + G.viewW * 0.5;
    ctx.fillStyle = '#080d12'; ctx.fillRect(0, 0, ROOM_W, ROOM_H);
    // the shaft wall: brick courses rushing upward across the whole frame (we are going down)
    const scroll = (G.liftT * 1050) % 34;
    for (let y = -scroll; y < ROOM_H + 34; y += 34) {
      const row = Math.round((y + G.liftT * 1050) / 34);
      ctx.fillStyle = row % 2 ? 'rgba(34,54,72,.55)' : 'rgba(24,40,56,.55)';
      ctx.fillRect(0, y, ROOM_W, 3);
      for (let x = (row % 2 ? 0 : 70) - 30; x < ROOM_W; x += 140) {
        ctx.fillStyle = 'rgba(12,20,28,.55)'; ctx.fillRect(x, y + 3, 3, 31);
      }
    }
    // recessed shaft behind the cage
    ctx.fillStyle = 'rgba(6,10,14,.72)';
    ctx.fillRect(cx - 132, 0, 264, ROOM_H);
    ctx.fillStyle = 'rgba(90,130,150,.10)';
    for (let y = ((G.liftT * 1050) % 46) - 46; y < ROOM_H; y += 46) ctx.fillRect(cx - 128, y, 256, 2);
    // guide rails
    ctx.fillStyle = 'rgba(16,26,36,.95)';
    ctx.fillRect(cx - 142, 0, 12, ROOM_H); ctx.fillRect(cx + 130, 0, 12, ROOM_H);
    ctx.fillStyle = 'rgba(150,190,210,.28)';
    ctx.fillRect(cx - 132, 0, 2, ROOM_H); ctx.fillRect(cx + 130, 0, 2, ROOM_H);
    const hz = ctx.createLinearGradient(0, 0, 0, ROOM_H);
    hz.addColorStop(0, 'rgba(90,130,150,.20)'); hz.addColorStop(0.5, 'rgba(60,90,110,.04)'); hz.addColorStop(1, 'rgba(255,120,40,.14)');
    ctx.fillStyle = hz; ctx.fillRect(0, 0, ROOM_W, ROOM_H);
    // the cage: floor, corner posts, top beam, hoist cable
    const py = GROUND;
    ctx.fillStyle = '#243646'; ctx.fillRect(cx - 62, py - 6, 124, 10);
    ctx.fillStyle = 'rgba(255,176,96,.5)'; ctx.fillRect(cx - 62, py - 6, 124, 2.4);
    ctx.fillStyle = 'rgba(6,10,14,.9)'; ctx.fillRect(cx - 58, py - 14, 8, 14); ctx.fillRect(cx + 50, py - 14, 8, 14);
    // corner posts with a chain link look, and the top frame above the hero
    for (const dx of [-58, 58]) {
      ctx.fillStyle = 'rgba(30,46,60,.95)'; ctx.fillRect(cx + dx - 4, 62, 8, py - 4 - 62);
      ctx.fillStyle = 'rgba(150,190,210,.22)'; ctx.fillRect(cx + dx - 4, 62, 2, py - 4 - 62);
      for (let yy = 78; yy < py - 10; yy += 22) { ctx.fillStyle = 'rgba(12,18,24,.85)'; ctx.fillRect(cx + dx - 5, yy, 10, 4); }
    }
    ctx.fillStyle = '#32485a'; ctx.fillRect(cx - 66, 56, 132, 9);
    ctx.fillStyle = 'rgba(255,196,120,.35)'; ctx.fillRect(cx - 66, 56, 132, 2);
    ctx.fillStyle = '#1c2a36'; ctx.fillRect(cx - 16, 30, 32, 28);
    ctx.fillStyle = 'rgba(14,22,28,.95)'; ctx.fillRect(cx - 4, -40, 8, 72);
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(cx, 94, 3.4, 0, 6.3); ctx.fill();
    if (G.player) { G.player.x = cx; G.player.y = py; drawPlayer(ctx, G.player); }
    // speed streaks in front: the shaft falling past
    ctx.strokeStyle = 'rgba(190,220,236,.18)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 22; i++) {
      const gx = cx - 260 + ((i * 53 + G.liftT * 260) % 520), gy = ((i * 97 - G.liftT * 1400) % 420 + 420) % 420 - 40;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + 30 + (i % 3) * 16); ctx.stroke();
    }
    for (const q of G.particles) { const a = Math.max(0, q.life / q.max); ctx.globalAlpha = a; ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, 6.3); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (k > 0.82) { ctx.fillStyle = 'rgba(255,196,120,' + ((k - 0.82) / 0.18 * 0.35) + ')'; ctx.fillRect(0, 0, ROOM_W, ROOM_H); }
  }

  // the hanging sign's second line: live state for that station, falling back to its line from data.js
  function stationSign(id, info) {
    const m = G.meta;
    if (id === 'lift') {
      if (!m.runs) return info.sub;
      return (m.runs === 1 ? 'Run 1' : 'Runs ' + m.runs) + (m.bestTime == null ? '' : ' · best ' + U.fmtTime(m.bestTime));
    }
    if (id === 'anvil') {
      let n = 0;
      for (const b in D.blueprints) if (m.blueprints[b].found && !m.blueprints[b].smelted) n++;
      return n ? n + ' paper' + (n > 1 ? 's' : '') + ' on the bench' : 'Bench clear';
    }
    if (id === 'ledger') {
      let n = 0;
      for (const e in D.enemies) { const L = m.ledger[e]; if (L && L.seen) n++; }
      return n ? n + ' page' + (n > 1 ? 's' : '') + ' written' : info.sub;
    }
    if (id === 'quench') {
      let n = 0;
      for (const e in D.enemies) { const L = m.ledger[e]; if (L && L.killed > 0) n++; }
      return n ? (n === 1 ? 'One thing to drill' : n + ' things to drill') : info.sub;
    }
    if (id === 'embersight') {
      for (const b in D.blueprints) { const x = m.blueprints[b]; if (!x.found && !x.smelted) return 'Debts unpaid'; }
      return 'Nothing owed';
    }
    if (id === 'kiln') {
      const t = m.kiln || 0, c = G.kilnCost();
      if (c == null) return 'Hot as it will go';
      return t ? 'Tier ' + t + ' \u00b7 stoke ' + c : 'Stoke ' + c + ' cinders';
    }
    return info.sub;
  }

  function drawForge(ctx) {
    drawBackdrop(ctx, 0.34);
    drawBackWall(ctx);
    drawRack(ctx);
    drawProps(ctx, G.forge.props, 0.34);
    drawTiles(ctx, G.forge.grid);
    drawMist(ctx);
    const st = G.forge.stations;
    // the forge itself sits in the right wall
    const fx = ROOM_W - 58, fy = GROUND;
    const pulse = 0.86 + 0.14 * Math.sin(G.t * 5.3) + 0.06 * Math.sin(G.t * 11.7);
    const fg = ctx.createRadialGradient(fx, fy - 46, 10, fx, fy - 46, 230);
    fg.addColorStop(0, 'rgba(255,196,100,' + (0.7 * pulse) + ')'); fg.addColorStop(0.35, 'rgba(255,116,32,' + (0.34 * pulse) + ')'); fg.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy - 46, 230, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#0c0908'; ctx.beginPath(); ctx.moveTo(fx - 46, fy); ctx.lineTo(fx - 46, fy - 112); ctx.quadraticCurveTo(fx, fy - 178, fx + 46, fy - 112); ctx.lineTo(fx + 46, fy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(30,18,12,.95)'; ctx.fillRect(fx - 52, fy - 118, 104, 12); ctx.fillRect(fx - 16, fy - 150, 32, 26);
    // inner fire
    const ig = ctx.createLinearGradient(0, fy, 0, fy - 130);
    ig.addColorStop(0, 'rgba(255,220,150,' + (0.92 * pulse) + ')'); ig.addColorStop(0.5, 'rgba(255,130,40,.75)'); ig.addColorStop(1, 'rgba(140,40,12,.15)');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.moveTo(fx - 36, fy); ctx.lineTo(fx - 36, fy - 96); ctx.quadraticCurveTo(fx, fy - 140 - 6 * Math.sin(G.t * 4), fx + 36, fy - 96); ctx.lineTo(fx + 36, fy); ctx.closePath(); ctx.fill();
    // flames licking up
    for (let i = 0; i < 5; i++) {
      const t = G.t * (3 + i * 0.7) + i * 1.7, fh = 26 + 16 * Math.abs(Math.sin(t)), fw = 11 - i;
      const fxp = fx - 26 + i * 13 + Math.sin(t * 0.7) * 3;
      ctx.fillStyle = 'rgba(255,' + (180 + i * 12) + ',90,' + (0.5 - i * 0.06) + ')';
      ctx.beginPath(); ctx.moveTo(fxp - fw, fy - 22); ctx.quadraticCurveTo(fxp - fw * 0.4, fy - 26 - fh * 0.6, fxp, fy - 26 - fh);
      ctx.quadraticCurveTo(fxp + fw * 0.4, fy - 26 - fh * 0.6, fxp + fw, fy - 22); ctx.closePath(); ctx.fill();
    }
    // coal bed
    ctx.fillStyle = 'rgba(255,150,50,.5)';
    for (let i = 0; i < 8; i++) ctx.fillRect(fx - 32 + i * 8, fy - 5 - (i % 3), 6, 4);

    drawCoalHeap(ctx);

    for (const s of st) {
      if (s.id === 'kiln' && !kilnOpen()) continue;
      const info = D.stations[s.id];
      const smelting = s.id === 'anvil' && !!G.forge.smelt;
      const near = G.forge.near === s || smelting;
      const sx = s.x, sy = GROUND;
      // pedestal
      ctx.fillStyle = '#16212b'; ctx.fillRect(sx - 30, sy - 14, 60, 14);
      ctx.fillStyle = '#27394a'; ctx.fillRect(sx - 34, sy - 20, 68, 8);
      ctx.fillStyle = 'rgba(255,176,96,.40)'; ctx.fillRect(sx - 34, sy - 20, 68, 1.8);
      // icon per station
      ctx.save(); ctx.translate(sx, sy - 20);
      drawStationIcon(ctx, s.id, near);
      ctx.restore();
      // glow on floor
      if (near) {
        const g = ctx.createRadialGradient(sx, sy - 8, 4, sx, sy - 8, 90);
        g.addColorStop(0, 'rgba(255,180,90,.35)'); g.addColorStop(1, 'rgba(255,180,90,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy - 6, 90, 26, 0, 0, 6.3); ctx.fill();
      }
      // hanging iron sign (diegetic; the sub-line only appears when you are standing at it)
      const name = info.name.toUpperCase();
      ctx.textAlign = 'center';
      ctx.font = '700 12px ui-sans-serif,system-ui,sans-serif';
      const nw = ctx.measureText(name).width;
      const sub = smelting ? 'STRIKE to hammer · ' + (G.forge.smelt.need - G.forge.smelt.hits) + ((G.forge.smelt.need - G.forge.smelt.hits) === 1 ? ' blow left' : ' blows left') : (near ? stationSign(s.id, info) : '');
      ctx.font = '10.5px ui-sans-serif,system-ui,sans-serif';
      const sw = sub ? ctx.measureText(sub).width : 0;
      const pw = Math.max(nw, sw) + 26, ph = sub ? 40 : 26;
      const px = sx - pw / 2, py = sy - 114 - ph;
      ctx.strokeStyle = 'rgba(12,18,24,.92)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px + 12, py); ctx.lineTo(px + 12, py - 16); ctx.moveTo(px + pw - 12, py); ctx.lineTo(px + pw - 12, py - 16); ctx.stroke();
      ctx.fillStyle = near ? 'rgba(20,30,38,.96)' : 'rgba(13,21,28,.9)';
      roundRect(ctx, px, py, pw, ph, 4); ctx.fill();
      ctx.strokeStyle = near ? 'rgba(255,196,120,.85)' : 'rgba(120,160,180,.32)'; ctx.lineWidth = 1.4;
      roundRect(ctx, px, py, pw, ph, 4); ctx.stroke();
      ctx.fillStyle = near ? 'rgba(255,206,140,.9)' : 'rgba(120,160,180,.45)';
      [[9, 8], [pw - 9, 8], [9, ph - 8], [pw - 9, ph - 8]].forEach(q => { ctx.beginPath(); ctx.arc(px + q[0], py + q[1], 1.8, 0, 6.3); ctx.fill(); });
      ctx.fillStyle = near ? '#fff0d4' : 'rgba(210,230,242,.86)';
      ctx.font = '700 12px ui-sans-serif,system-ui,sans-serif';
      ctx.fillText(name, sx, py + 17);
      if (sub) { ctx.font = '10.5px ui-sans-serif,system-ui,sans-serif'; ctx.fillStyle = 'rgba(255,206,140,.92)'; ctx.fillText(sub, sx, py + 32); }
      ctx.textAlign = 'left';
    }
    drawAnvilWork(ctx);
    if (G.player) drawPlayer(ctx, G.player);
    for (const q of G.particles) { const a = Math.max(0, q.life / q.max); ctx.globalAlpha = a; ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, 6.3); ctx.fill(); }
    ctx.globalAlpha = 1;
    drawTexts(ctx);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function drawStationIcon(ctx, id, near) {
    const on = near ? '#ffd27a' : '#a8896a';
    ctx.lineWidth = 2.4; ctx.strokeStyle = on; ctx.fillStyle = 'rgba(20,13,11,.9)';
    if (id === 'lift') {
      ctx.fillStyle = on; ctx.fillRect(-26, -4, 52, 6);
      ctx.fillRect(-30, -12, 8, 20); ctx.fillRect(22, -12, 8, 20);
      ctx.strokeRect(-20, -64, 40, 56);
      ctx.fillStyle = on; ctx.beginPath(); ctx.moveTo(0, -76); ctx.lineTo(-9, -62); ctx.lineTo(9, -62); ctx.closePath(); ctx.fill();
    } else if (id === 'anvil') {
      ctx.beginPath(); ctx.moveTo(-32, -16); ctx.lineTo(32, -16); ctx.lineTo(20, -6); ctx.lineTo(8, -6); ctx.lineTo(8, 4); ctx.lineTo(22, 12); ctx.lineTo(-22, 12); ctx.lineTo(-8, 4); ctx.lineTo(-8, -6); ctx.lineTo(-20, -6); ctx.closePath();
      ctx.fillStyle = on; ctx.fill();
      ctx.strokeStyle = '#ff8a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(8, -34); ctx.lineTo(10, -44); ctx.stroke();
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(11, -46, 3, 0, 6.3); ctx.fill();
    } else if (id === 'ledger') {
      ctx.fillStyle = '#3a2718'; ctx.fillRect(-26, -58, 52, 66);
      ctx.fillStyle = '#5a3d24'; ctx.fillRect(-26, -58, 8, 66);
      ctx.fillStyle = on; ctx.fillRect(-28, -62, 56, 7);
      ctx.fillStyle = '#ffe6c4';
      ctx.fillRect(-12, -46, 30, 3); ctx.fillRect(-12, -38, 24, 3); ctx.fillRect(-12, -30, 28, 3); ctx.fillRect(-12, -22, 18, 3);
      ctx.fillStyle = '#ff8a2a'; ctx.fillRect(12, -50, 5, 40);
    } else if (id === 'quench') {
      ctx.fillStyle = '#1a2a2e'; ctx.fillRect(-28, -40, 56, 48);
      ctx.fillStyle = '#24404a'; ctx.fillRect(-24, -36, 48, 10);
      ctx.strokeStyle = on; ctx.strokeRect(-28, -40, 56, 48);
      ctx.fillStyle = 'rgba(150,220,255,.35)'; ctx.fillRect(-22, -20, 44, 24);
      ctx.fillStyle = on; ctx.beginPath(); ctx.arc(0, -52, 10, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#1a1210'; ctx.beginPath(); ctx.arc(0, -52, 4, 0, 6.3); ctx.fill();
    } else if (id === 'embersight') {
      ctx.fillStyle = on; ctx.beginPath(); ctx.ellipse(0, -34, 26, 16, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#140d0b'; ctx.beginPath(); ctx.ellipse(0, -34, 18, 10, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(0, -34, 6, 0, 6.3); ctx.fill();
      ctx.fillStyle = on; ctx.fillRect(-3, -14, 6, 20); ctx.fillRect(-14, 8, 28, 5);
    } else if (id === 'kiln') {
      // a squat brick oven: dome, iron door, and the fire behind it
      ctx.fillStyle = '#3b2a22'; ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-24, -22); ctx.quadraticCurveTo(0, -52, 24, -22); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(12,10,9,.7)'; ctx.lineWidth = 1.4;
      for (let r = 0; r < 3; r++) { ctx.beginPath(); ctx.moveTo(-22 + r, -10 - r * 11); ctx.lineTo(22 - r, -10 - r * 11); ctx.stroke(); }
      ctx.fillStyle = '#14100e'; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-12, -12); ctx.quadraticCurveTo(0, -24, 12, -12); ctx.lineTo(12, 0); ctx.closePath(); ctx.fill();
      const kg = ctx.createRadialGradient(0, -8, 1, 0, -8, 14);
      kg.addColorStop(0, 'rgba(255,220,150,' + (near ? 0.95 : 0.55) + ')'); kg.addColorStop(0.5, 'rgba(255,130,40,.5)'); kg.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(0, -8, 14, 0, 6.3); ctx.fill();
      ctx.fillStyle = on; ctx.fillRect(-26, -3, 52, 5);
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(0, -46, 3.4, 0, 6.3); ctx.fill();
    }
  }
})(window.AW);