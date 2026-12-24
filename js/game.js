/* Ashwright — game: player, combat, enemies, rooms, forge, quench, drawing */
(function (AW) {
  'use strict';
  const U = AW.U, D = AW.DATA, In = AW.In;
  const TILE = 40, COLS = 24, ROWS = 10, ROOM_W = COLS * TILE, ROOM_H = ROWS * TILE, VIEW_H = 400;
  const GRAV = 1700, JUMP_V = -680, GROUND = 320, SPEED = 215, STEP = 1 / 60;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sgn = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
  const clamp = U.clamp;

  const G = AW.Game = {
    mode: 'forge', paused: false, t: 0, freeze: 0, shakeAmt: 0,
    canvas: null, ctx: null, dpr: 1, viewW: 960, viewH: 400, camX: 0, camXTarget: 0,
    meta: null, run: null, room: null, enemies: [], projs: [], pickups: [], particles: [], texts: [], fires: [],
    player: null, eid: 1, forge: null, dieT: 0, dieInfo: null, quenchId: null, quenchT: 0, lastTs: 0, acc: 0,
    screenFlash: 0
  };

  // ---------------------------------------------------------------- helpers
  function hasMask(id) { return !!(G.run && G.run.masks.indexOf(id) >= 0); }
  function newPlayer(x, y) {
    return {
      x: x, y: y, vx: 0, vy: 0, w: 26, h: 38, face: 1, onGround: false, onPlatform: false, platformStand: false,
      state: 'idle', t: 0, swing: 0, swingDef: null, swung: false, hitSet: new Set(), comboNext: 0, comboT: 0,
      rollDir: 1, rollCD: 0, invuln: 0, flash: 0, dropT: 0, coyote: 0, trailT: 0, stepT: 0,
      bufAtk: 0, bufRoll: 0, bufSkill: 0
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
        { id: 'lift', x: 128 }, { id: 'anvil', x: 300 }, { id: 'ledger', x: 472 }, { id: 'quench', x: 644 }, { id: 'embersight', x: 816 }
      ],
      near: null
    };
    G.player = newPlayer(210, GROUND);
    G.camX = 0; G.camXTarget = 0;
  };

  // station proximity + interaction (called in stepForge)
  function stepForge(dt) {
    updatePlayer(dt, false);
    const p = G.player;
    let near = null, best = 999;
    for (const s of G.forge.stations) { const d = Math.abs(p.x - s.x); if (d < 58 && d < best) { best = d; near = s; } }
    G.forge.near = near;
    if (near && (In.pressed.attack || In.pressed.use)) { AW.sfx('ui'); AW.UI.openStation(near.id); }
  }

  // ---------------------------------------------------------------- run lifecycle
  G.descend = function () {
    const run = {
      seed: U.newSeed(), depth: 0, rooms: null, roomIdx: 0, t: 0, unbroken: true, afterburnT: 0,
      hp: D.START_HP, maxhp: D.START_HP, sparks: 0, cindersHeld: 0, carried: null, kills: 0,
      weapons: [G.startWeapon && D.weapons[G.startWeapon] ? G.startWeapon : 'cleaver'], curW: 0, skill: 'bellows', masks: [], skillCD: 0, wb: 0,
      newAttacks: {}, seenEnemy: {}
    };
    G.run = run;
    G.player = newPlayer(210, GROUND);
    G.player.hp = run.hp;
    G.mode = 'ash'; G.paused = true;
    G.meta.runs++;
    G.saveSoon();
    AW.sfx('ui');
    if (AW.UI.onAshEntry) AW.UI.onAshEntry();
  };

  G.enterStratum = function () {
    const run = G.run;
    run.rooms = AW.Gen.build(run.seed, run.depth).rooms;
    run.t = 0; run.unbroken = true;
    run.hp = run.maxhp; G.player.hp = run.maxhp;
    run.roomIdx = 0;
    loadRoom(0);
    G.mode = 'run'; G.paused = false;
  };

  G.abandonRun = function () {
    if (!G.run) { G.initForge(); return; }
    G.meta.deaths++;
    G.saveSoon();
    G.initForge();
    if (AW.UI.onForge) AW.UI.onForge();
  };

  // ---------------------------------------------------------------- rooms
  function loadRoom(i) {
    const run = G.run, room = run.rooms[i];
    G.room = room;
    G.enemies = []; G.projs = []; G.pickups = []; G.fires = []; G.particles = []; G.texts = [];
    room.bpDropped = false;
    const p = G.player;
    p.x = room.start ? room.start.col * TILE + 20 : 54;
    p.y = GROUND; p.vx = 0; p.vy = 0; p.state = 'idle'; p.invuln = 0.4; p.onGround = true; p.face = 1; p.comboT = 0;
    G.camX = 0; G.camXTarget = 0;
    room.enemies = [];
    for (const sp of room.spawns) {
      const e = makeEnemy(sp.type, sp.col * TILE + 20, GROUND);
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
  }

  function makeEnemy(type, x, y) {
    const def = D.enemies[type];
    return {
      id: G.eid++, type: type, def: def, x: x, y: y, vx: 0, vy: 0, w: def.w, h: def.h, face: -1,
      hp: def.hp, maxhp: def.hp, state: 'chase', t: 0, atkId: null, atk: null, hitDone: false, hit2: false,
      cd: rnd(0.3, 0.9), flash: 0, staggerT: 0.22, hpShow: 0, dashDir: 1, dashLeft: 0, spawnT: 0.25
    };
  }

  function enterNext() {
    const run = G.run;
    if (run.roomIdx + 1 >= run.rooms.length) { G.reachAshwalk(); return; }
    run.roomIdx++;
    loadRoom(run.roomIdx);
    AW.sfx('ui');
  }

  G.reachAshwalk = function () {
    const run = G.run, m = G.meta;
    const res = {
      time: run.t, swift: run.t <= D.SWIFT_BELL, unbroken: run.unbroken,
      kills: run.kills, sparks: run.sparks, bp: run.carried,
      cindersHeld: run.cindersHeld, bpDelivered: null, totalCinders: 0
    };
    if (run.carried) { m.blueprints[run.carried].found = true; m.stats.blueprintsDelivered++; res.bpDelivered = run.carried; }
    m.cinders += run.cindersHeld; m.totalCinders += run.cindersHeld;
    res.totalCinders = m.cinders;
    if (m.bestTime == null || run.t < m.bestTime) m.bestTime = run.t;
    run.cindersHeld = 0; run.carried = null;
    G.mode = 'ash'; G.paused = true;
    G.saveSoon();
    AW.sfx('bell');
    if (AW.UI.onAshExit) AW.UI.onAshExit(res);
  };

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
    AW.sfx('unlock');
    toast('Mask: ' + D.masks[id].name);
  };

  G.gearOffer = function () {
    const pool = G.unlockedGear().filter(it => {
      if (it.kind === 'weapon') return it.ref !== 'cleaver' || !G.run || G.run.weapons.indexOf(it.ref) < 0;
      return it.ref !== 'bellows' || !G.run || G.run.skill !== it.ref;
    });
    const out = U.shuffle(Math.random, pool).slice(0, 3);
    const fill = [
      { kind: 'sparks', ref: 'sparks', name: 'Spark Cache', desc: 'A handful of loose sparks. Ten more for the Whetstone.' },
      { kind: 'heal', ref: 'draught', name: 'Ember Draught', desc: 'A swallow of something warm. Restores 14 health.' },
      { kind: 'maxhp', ref: 'core', name: 'Stouter Hull', desc: 'Bolted-on plate. +12 maximum health for this run.' }
    ];
    for (let i = 0; out.length < 3 && i < fill.length; i++) out.push(fill[i]);
    return out;
  };
  G.applyGear = function (opt) {
    const run = G.run; if (!run) return;
    if (opt.kind === 'weapon') {
      if (run.weapons.indexOf(opt.ref) >= 0) { toast('You already carry the ' + opt.name); return; }
      if (run.weapons.length < 2) run.weapons.push(opt.ref); else { run.weapons[1] = opt.ref; run.curW = 1; }
      run.curW = run.weapons.indexOf(opt.ref);
      toast('Carrying the ' + opt.name);
    } else if (opt.kind === 'skill') {
      run.skill = opt.ref; toast('Skill: ' + opt.name);
    } else if (opt.kind === 'sparks') {
      run.sparks += 10; toast('+10 sparks');
    } else if (opt.kind === 'maxhp') {
      run.maxhp += 12; run.hp = Math.min(run.maxhp, run.hp + 12); if (G.player) G.player.hp = run.hp; toast('+12 maximum health');
    } else { healPlayer(14); }
    AW.sfx('chest');
  };
  G.swapWeapon = function () {
    const run = G.run; if (!run || run.weapons.length < 2) return;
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
    const def = D.enemies[enemyId];
    const tile = D.tiles.find(t => t.id === 'flat_ash');
    const p = AW.Gen.parse(tile);
    const room = { index: 0, purpose: 'quench', tileId: tile.id, tile: tile, grid: p.grid, spawns: [], start: { col: 2, row: 7 }, chest: null, exit: null, cleared: false, enemies: [], chestOpen: true };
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
    if (killerType) {
      const L = m.ledger[killerType] || (m.ledger[killerType] = { seen: true, killed: 0, deaths: 0, attacks: {} });
      L.deaths++; if (atkId) L.lastAttack = atkId;
      G.dieInfo = {
        killer: killerType, attack: atkId, newAttack: !!(atkId && run.newAttacks[killerType + ':' + atkId]),
        deaths: L.deaths, cindersLost: run.cindersHeld, bpLost: run.carried, time: run.t, room: run.roomIdx + 1,
        rooms: run.rooms.length, kills: run.kills, depth: run.depth
      };
    } else {
      G.dieInfo = { killer: null, attack: null, newAttack: false, deaths: 0, cindersLost: run.cindersHeld, bpLost: run.carried, time: run.t, room: run.roomIdx + 1, rooms: run.rooms.length, kills: run.kills };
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
    p.dropT = Math.max(0, p.dropT - dt);
    p.bufAtk = Math.max(0, p.bufAtk - dt); p.bufRoll = Math.max(0, p.bufRoll - dt); p.bufSkill = Math.max(0, p.bufSkill - dt);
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
      const target = mx * SPEED, acc = p.onGround ? 2600 : 1500;
      p.vx += clamp(target - p.vx, -acc * dt, acc * dt);
      if (Math.abs(mx) > 0.25) p.face = sgn(mx);
      if (combat && (p.bufAtk > 0 || In.held.attack)) {
        p.bufAtk = 0;
        startSwing(p.comboT > 0 && p.comboNext ? p.comboNext : 0, p);
      } else if (combat && (p.bufRoll > 0 || In.held.roll) && p.rollCD <= 0) {
        p.bufRoll = 0; startRoll(p);
      } else if (combat && p.bufSkill > 0 && run.skillCD <= 0) {
        p.bufSkill = 0; useSkill(p);
      } else if (Math.abs(p.vx) > 40 && p.onGround) {
        p.stepT -= dt; if (p.stepT <= 0) { p.stepT = 0.28; addP({ x: p.x, y: p.y, vx: -p.vx * 0.12, vy: rnd(-30, -8), life: 0.3, max: 0.3, size: rnd(1.5, 3), color: '#6b4a33', grav: 100 }); }
      }
    }

    if (In.pressed.jump && (p.onGround || p.coyote > 0) && p.state !== 'roll') {
      p.vy = JUMP_V; p.onGround = false; p.coyote = 0; AW.sfx('jump');
      burst(p.x, p.y, 3, '#5a3f2e', 90);
    }
    if (In.pressed.drop && p.onPlatform) { p.dropT = 0.22; p.y += 3; p.onGround = false; }

    p.vy = Math.min(p.vy + GRAV * dt, 1400);
    const prevFeet = p.y;
    p.x += p.vx * dt;
    resolveX(p);
    p.y += p.vy * dt;
    resolveY(p, prevFeet);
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
  function curWeapon() { const run = G.run; const ref = (run && run.weapons[run.curW]) || 'cleaver'; return { ref: ref, def: D.weapons[ref] }; }
  function reachMul() { return hasMask('longarm') ? 1.22 : 1; }
  function dmgMul() { return (1 + 0.15 * ((G.run && G.run.wb) || 0)); }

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
    const activeEnd = s.windup + s.active;
    if (!p.swung && p.t >= s.windup) {
      p.swung = true;
      if (w.def.ranged) spawnAxe(p, s.throw);
      else AW.sfx('swing');
    }
    if (!w.def.ranged && p.swung && p.t <= activeEnd) {
      const hb = playerHitbox(p, s);
      for (const e of G.enemies) {
        if (e.hp <= 0 || p.hitSet.has(e.id)) continue;
        if (U.aabb(hb, enemyBox(e))) {
          p.hitSet.add(e.id);
          hitEnemy(e, s.dmg * dmgMul(), s.knock || 0, p.face, s.stagger, s.pull, p);
        }
      }
    }
    if (p.swung && p.bufSkill > 0 && G.run.skillCD <= 0) { p.bufSkill = 0; useSkill(p); }
    if (p.t >= activeEnd && p.rollCD <= 0 && (p.bufRoll > 0 || In.held.roll)) { p.bufRoll = 0; startRoll(p); return; }
    if (p.t >= activeEnd + 0.05 && (p.bufAtk > 0 || In.held.attack)) { p.bufAtk = 0; startSwing(p.swing + 1, p); return; }
    if (p.t >= s.windup + s.active + s.recover) {
      p.state = 'idle'; p.t = 0; p.comboT = 0.3; p.comboNext = (p.swing + 1) % w.def.combo.length;
    }
    p.vx *= 0.86;
  }

  function startRoll(p) {
    p.state = 'roll'; p.t = 0;
    p.rollDir = Math.abs(In.move.x) > 0.3 ? sgn(In.move.x) : p.face;
    p.face = p.rollDir;
    p.rollCD = 0.42; p.invuln = Math.max(p.invuln, 0.24); p.vy = 0; p.trailT = 0;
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
      G.projs.push({ type: 'pot', x: p.x + p.face * 18, y: p.y - 30, vx: p.face * 320, vy: -260, dmg: def.dmg * dmgMul(), radius: def.radius, knock: def.knock, from: 'player', life: 3, r: 9 });
      AW.sfx('swing');
    }
  }

  function spawnAxe(p, th) {
    G.projs.push({ type: 'axe', x: p.x + p.face * 20, y: p.y - 24, vx: p.face * th.speed, vy: -120, dmg: th.dmg * dmgMul(), from: 'player', life: 1.1, r: 12, bounces: th.bounce || 0, spin: 0, hit: new Set(), reach: th.reach });
    AW.sfx('swing');
  }

  function hitEnemy(e, dmg, knock, dir, stagger, pull, p, isSkill) {
    if (e.hp <= 0) return;
    let crit = false;
    if (!isSkill && p && hasMask('afterburn') && G.run && G.run.afterburnT > 0) { crit = true; G.run.afterburnT = 0; }
    const d = Math.round(dmg * (crit ? 2 : 1));
    e.hp -= d; e.flash = 0.13; e.hpShow = 1;
    if (!e.def.poise) { e.state = 'stagger'; e.t = 0; e.staggerT = stagger ? 0.34 : 0.2; e.vx = dir * (knock || 100); e.atk = null; }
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
    shake(e.def.elite ? 12 : 5); hitstop(e.def.elite ? 0.12 : 0.06);
    burst(e.x, e.y - e.h * 0.5, e.def.elite ? 34 : 14, '#ffb347', e.def.elite ? 360 : 240);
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
    if (def.elite) { for (let i = 0; i < def.cinder; i++) dropPickup('cinder', e.x, e.y - e.h * 0.6); }
    else if (Math.random() < def.cinder * (hasMask('gleaner') ? 2.2 : 1)) dropPickup('cinder', e.x, e.y - e.h * 0.5);
    // blueprint
    if (!G.room.bpDropped) {
      const cands = [];
      for (const id in D.blueprints) {
        const b = D.blueprints[id];
        if (b.carriers.indexOf(e.type) >= 0 && !m.blueprints[id].found && !m.blueprints[id].smelted) cands.push(id);
      }
      if (cands.length && (def.elite || Math.random() < 0.24)) {
        G.room.bpDropped = true;
        dropPickup('bp', e.x, e.y - e.h * 0.6, U.pick(Math.random, cands));
      }
    }
    if (def.elite) toast('The Ironbound settles.');
  }

  // ---------------------------------------------------------------- pickups / fires / projectiles
  function dropPickup(type, x, y, id) {
    G.pickups.push({ type: type, id: id || null, x: x, y: y, vx: rnd(-85, 85), vy: rnd(-290, -150), t: 0, rest: false });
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
    else if (k.type === 'cinder') { run.cindersHeld++; AW.sfx('cinder'); burst(k.x, k.y, 4, '#ffcf7a', 120); }
    else if (k.type === 'heart') { healPlayer(10); AW.sfx('chest'); }
  }
  function pickBlueprint(id) {
    const run = G.run;
    if (run.carried === id) return;
    if (run.carried) { const old = run.carried; dropPickup('bp', G.player.x + G.player.face * -30, GROUND - 40, old); toast('Left behind: ' + G.bpName(old) + ' (you can carry one)'); }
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
          if (e.hp <= 0 || b.hit.has(e.id)) continue;
          if (U.aabb({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 }, enemyBox(e))) {
            b.hit.add(e.id);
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
    if (G.mode === 'run' && hasMask('slagskin')) d *= 0.85;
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
    const dx = p.x - e.x, adx = Math.abs(dx), dir = sgn(dx) || 1;

    if (e.state === 'stagger') {
      e.x += e.vx * dt; e.vx *= 0.86;
      if (e.t >= e.staggerT) { e.state = 'chase'; e.t = 0; }
    } else if (e.state === 'chase') {
      e.vx = 0;
      if (e.type === 'scrap') {
        if (adx > 64) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (adx < 88 && Math.abs(p.y - e.y) < 70 && e.cd <= 0) beginAttack(e, Math.random() < 0.62 ? 'heave' : 'sweep', dir);
      } else if (e.type === 'spitter') {
        if (adx < 165) { e.x -= dir * def.speed * dt; e.face = dir; }
        else if (adx > 330) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (adx > 110 && adx < 430 && e.cd <= 0) beginAttack(e, 'spit', dir);
      } else if (e.type === 'hound') {
        if (adx > 70) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (adx < 250 && adx > 50 && e.cd <= 0) beginAttack(e, 'lunge', dir);
      } else if (e.type === 'ironbound') {
        if (adx > 80) { e.x += dir * def.speed * dt; e.face = dir; }
        else e.face = dir;
        if (e.cd <= 0) {
          if (adx < 132) beginAttack(e, Math.random() < 0.55 ? 'slam' : 'cleave', dir);
          else if (adx < 420) beginAttack(e, Math.random() < 0.6 ? 'charge' : 'slam', dir);
        }
      }
    } else if (e.state === 'windup') {
      const a = e.atk;
      if (e.type === 'ironbound' && e.atkId === 'charge') { /* face locked */ }
      if (e.t >= a.windup) beginStrike(e);
    } else if (e.state === 'strike') {
      strikeTick(e, dt, dir);
    } else if (e.state === 'recover') {
      const a = e.atk;
      e.x += e.vx * dt; e.vx *= 0.84;
      const rec = a.recover + (a.second || 0) * (e.hit2 ? 0.5 : 0);
      if (e.t >= rec) { e.state = 'chase'; e.t = 0; e.atk = null; e.atkId = null; e.cd = rnd(0.35, 0.85) * (e.def.elite ? 1.1 : 1); }
    }
    e.x = clamp(e.x, 22, ROOM_W - 22);
    e.y = GROUND;
  }

  function beginAttack(e, atkId, dir) {
    const a = e.def.attacks[atkId];
    e.state = 'windup'; e.t = 0; e.atkId = atkId; e.atk = a; e.face = dir; e.hitDone = false; e.hit2 = false;
    // knowledge: this attack is now in the Ledger; flag if it was new
    let L = G.meta.ledger[e.type];
    if (!L) L = G.meta.ledger[e.type] = { seen: true, killed: 0, deaths: 0, attacks: {} };
    L.seen = true;
    if (!L.attacks[atkId]) {
      L.attacks[atkId] = true;
      if (G.run && !G.run.quench) G.run.newAttacks[e.type + ':' + atkId] = true;
    }
  }

  function beginStrike(e) {
    const a = e.atk;
    e.state = 'strike'; e.t = 0;
    if (e.type === 'spitter') {
      e.shotN = 0; e.shotT = 0;
    } else if (e.type === 'hound' || (e.type === 'ironbound' && e.atkId === 'charge')) {
      e.dashDir = e.face; e.dashLeft = Math.min(a.range || 240, 400); e.vx = e.dashDir * a.speed;
      e.strikeDur = (a.range || 240) / a.speed;
    } else if (e.type === 'ironbound' && e.atkId === 'slam') {
      // AoE lands now
      const cx = e.x + e.face * 26;
      ringFx(cx, GROUND, a.radius, '#ffb347');
      shake(10); hitstop(0.05); AW.sfx('slam');
      if (Math.abs(p2().x - cx) < a.radius && p2().y > GROUND - 90) hurtPlayer(a.dmg, e.type, e.atkId, cx);
      e.vx = 0;
      e.strikeDur = a.active;
      e.cleaveNext = -1;
    } else if (e.type === 'ironbound' && e.atkId === 'cleave') {
      e.strikeDur = a.active;
    } else if (e.type === 'scrap') {
      e.strikeDur = a.active;
    } else {
      e.strikeDur = 0.1;
    }
  }
  function p2() { return G.player; }

  function strikeTick(e, dt, dir) {
    const a = e.atk, p = G.player;
    if (e.type === 'scrap') {
      if (!e.hitDone && e.t <= a.active) {
        const reach = a.reach, box = { x: e.face > 0 ? e.x : e.x - reach, y: e.y - (a.h || 50) - 6, w: reach, h: a.h || 50 };
        if (U.aabb(box, { x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h })) { e.hitDone = true; hurtPlayer(a.dmg, e.type, e.atkId, e.x); }
      }
      if (e.t >= e.strikeDur) { e.state = 'recover'; e.t = 0; }
    } else if (e.type === 'spitter') {
      if (e.shotN < a.shots) {
        e.shotT -= dt;
        if (e.shotT <= 0) {
          e.shotT = a.gap; e.shotN++;
          const dirx = sgn(p.x - e.x) || e.face;
          const sy = e.y - e.h * 0.62;
          G.projs.push({ type: 'orb', x: e.x + dirx * 16, y: sy, vx: dirx * a.projSpeed, vy: (p.y - 24 - sy) / Math.max(0.2, Math.abs(p.x - e.x) / a.projSpeed), dmg: a.dmg, from: 'enemy', life: 3.2, r: 9, src: e.type, srcAtk: e.atkId });
          AW.sfx('swing');
        }
      }
      if (e.t >= e.strikeDur + 0.02) { e.state = 'recover'; e.t = 0; }
    } else if (e.type === 'hound' || e.type === 'ironbound') {
      // dash
      if (e.atkId === 'cleave') {
        const box = { x: e.face > 0 ? e.x - 10 : e.x - a.reach + 10, y: e.y - a.h - 6, w: a.reach, h: a.h };
        if (!e.hitDone && U.aabb(box, { x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h })) { e.hitDone = true; hurtPlayer(a.dmg, e.type, e.atkId, e.x); }
        if (e.t >= a.active && !e.hit2) { e.hit2 = true; e.hitDone = false; }
        if (e.t >= a.active + (a.second || 0)) { e.state = 'recover'; e.t = 0; }
        return;
      }
      if (e.type === 'ironbound' && e.atkId === 'slam') {
        if (e.t >= e.strikeDur) { e.state = 'recover'; e.t = 0; }
        return;
      }
      // dash movement
      e.x += e.vx * dt;
      if (e.vx > 0) e.x = Math.min(e.x, ROOM_W - 26); else e.x = Math.max(e.x, 26);
      // wall stop
      const c = Math.floor((e.x + sgn(e.vx) * e.w / 2) / TILE), r = Math.floor((GROUND - 20) / TILE);
      const hitWall = c < 0 || c >= COLS || G.room.grid[r][c] === '#';
      const box = e.atkId === 'charge' && e.type === 'ironbound'
        ? { x: e.x - e.w / 2 - 8, y: e.y - e.h, w: e.w + 16, h: e.h + 8 }
        : { x: e.x - e.w / 2 - 14, y: e.y - e.h - 8, w: e.w + 28, h: e.h + 10 };
      if (!e.hitDone && U.aabb(box, { x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h })) { e.hitDone = true; hurtPlayer(a.dmg, e.type, e.atkId, e.x); }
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

  // ---------------------------------------------------------------- room state
  function checkRoomState() {
    const room = G.room, p = G.player, run = G.run;
    if (!room) return;
    const alive = G.enemies.some(e => e.hp > 0);
    if (!alive && !room.cleared) {
      room.cleared = true;
      AW.sfx('bell');
      toast(run.roomIdx + 1 >= run.rooms.length ? 'The way up is open.' : 'Clear. Keep going.');
    }
    if (room.chest && !room.chestOpen && room.cleared) {
      const cx = room.chest.col * TILE + 20;
      if (Math.abs(p.x - cx) < 40 && p.onGround) {
        room.chestOpen = true;
        AW.sfx('chest'); burst(cx, GROUND - 20, 12, '#ffcf7a', 180);
        const offer = G.gearOffer();
        G.paused = true;
        if (AW.UI.onChest) AW.UI.onChest(offer, function (opt) { G.applyGear(opt); G.paused = false; });
      }
    }
    if (room.cleared && p.x > ROOM_W - 44 && !G.paused) enterNext();
  }

  // ---------------------------------------------------------------- main step
  G.step = function (dt) {
    G.t += dt;
    if (G.shakeAmt > 0.05) G.shakeAmt *= 0.86; else G.shakeAmt = 0;
    if (G.screenFlash > 0) G.screenFlash = Math.max(0, G.screenFlash - dt);
    stepParticles(dt);
    if (G.freeze > 0) { G.freeze -= dt; return; }
    if (G.paused) return;
    if (G.mode === 'forge') stepForge(dt);
    else if (G.mode === 'run' || G.mode === 'quench') stepRun(dt);
    else if (G.mode === 'dying') {
      G.dieT += dt;
      if (G.dieT > 0.95) { G.mode = 'recap'; G.paused = true; if (AW.UI.onRecap) AW.UI.onRecap(G.dieInfo); }
    }
  };

  function stepRun(dt) {
    const run = G.run, p = G.player;
    if (G.mode === 'run') run.t += dt;
    run.afterburnT = Math.max(0, run.afterburnT - dt);
    if (run.skillCD > 0) run.skillCD -= dt;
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
    if (G.mode === 'run') checkRoomState();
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
    const cv = G.canvas;
    G.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth || window.innerWidth, h = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(w * G.dpr); cv.height = Math.round(h * G.dpr);
    const s = Math.max(cv.width / ROOM_W, cv.height / VIEW_H);
    G.viewW = cv.width / s; G.viewH = cv.height / s;
    G.scale = s;
    if (AW.UI) AW.UI.onResize && AW.UI.onResize();
  };

  G.init = function (canvas) {
    G.canvas = canvas; G.ctx = canvas.getContext('2d');
    G.meta = AW.loadMeta();
    G.startWeapon = (G.meta.flags && G.meta.flags.startWeapon) || 'cleaver';
    if (AW.Snd) AW.Snd.setOn(!!G.meta.sound);
    G.resize();
    window.addEventListener('resize', function () { G.resize(); });
    G.initForge();
    G.lastTs = 0; G.acc = 0;
    requestAnimationFrame(loop);
    if (AW.UI && AW.UI.onForge) AW.UI.onForge();
  };

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!G.lastTs) G.lastTs = ts;
    let dt = (ts - G.lastTs) / 1000; G.lastTs = ts;
    if (dt > 0.12) dt = 0.12;
    G.acc += dt;
    let n = 0;
    while (G.acc >= STEP && n < 5) { G.step(STEP); G.acc -= STEP; n++; }
    if (n >= 5) G.acc = 0;
    G.draw();
    In.endFrame();
  }

  // ---------------------------------------------------------------- camera
  function updateCamera(dt) {
    const p = G.player;
    const target = clamp(p.x - G.viewW * 0.42, 0, Math.max(0, ROOM_W - G.viewW));
    G.camX += (target - G.camX) * Math.min(1, dt * 7);
    G.camX = clamp(G.camX, 0, Math.max(0, ROOM_W - G.viewW));
  }

  // ---------------------------------------------------------------- drawing
  G.draw = function () {
    const ctx = G.ctx, cv = G.canvas;
    if (!ctx) return;
    updateCamera(1 / 60);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d0a09';
    ctx.fillRect(0, 0, cv.width, cv.height);
    const s = G.scale;
    const shx = (Math.random() * 2 - 1) * G.shakeAmt, shy = (Math.random() * 2 - 1) * G.shakeAmt * 0.6;
    const offY = (VIEW_H - G.viewH) * s;
    ctx.setTransform(s, 0, 0, s, -G.camX * s + shx * G.dpr, -offY + shy * G.dpr);
    if (G.mode === 'forge' || !G.room) drawForge(ctx);
    else drawWorld(ctx);
    // vignette / flash in device space
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (G.screenFlash > 0) { ctx.fillStyle = 'rgba(255,60,40,' + (G.screenFlash * 0.55) + ')'; ctx.fillRect(0, 0, cv.width, cv.height); }
    if (G.mode === 'dying') { ctx.fillStyle = 'rgba(180,60,10,' + Math.min(0.5, G.dieT * 0.6) + ')'; ctx.fillRect(0, 0, cv.width, cv.height); }
  };

  function drawBackdrop(ctx, warmth) {
    const g = ctx.createLinearGradient(0, 0, 0, ROOM_H);
    g.addColorStop(0, '#0b0807'); g.addColorStop(0.62, '#150f0c'); g.addColorStop(1, '#241310');
    ctx.fillStyle = g; ctx.fillRect(0, 0, ROOM_W, ROOM_H);
    // distant furnace haze
    const hz = ctx.createRadialGradient(ROOM_W * 0.5, ROOM_H + 40, 30, ROOM_W * 0.5, ROOM_H + 40, 560);
    hz.addColorStop(0, 'rgba(255,110,30,' + (warmth || 0.18) + ')'); hz.addColorStop(1, 'rgba(255,110,30,0)');
    ctx.fillStyle = hz; ctx.fillRect(0, 0, ROOM_W, ROOM_H);
    // parallax chimneys
    const off = G.camX * 0.55;
    ctx.fillStyle = '#0a0706';
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 190 + 60) - off * 0.6) % (ROOM_W + 200); const x = bx < -100 ? bx + ROOM_W + 200 : bx;
      const h = 120 + ((i * 37) % 90);
      ctx.fillRect(x, ROOM_H - 60 - h, 46 + (i % 3) * 14, h + 60);
    }
  }

  function drawTiles(ctx, grid) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = grid[r][c]; if (ch === '.') continue;
      const x = c * TILE, y = r * TILE;
      if (ch === '#') {
        ctx.fillStyle = '#2a1e18'; ctx.fillRect(x, y, TILE, TILE);
        const above = r > 0 ? grid[r - 1][c] : '.';
        if (above !== '#') {
          ctx.fillStyle = '#57402e'; ctx.fillRect(x, y, TILE, 4);
          ctx.fillStyle = 'rgba(255,138,42,.20)'; ctx.fillRect(x, y, TILE, 2);
          // hatch
          ctx.fillStyle = 'rgba(0,0,0,.22)';
          for (let k = 6; k < TILE; k += 12) ctx.fillRect(x + k, y + 6, 2, 6);
        }
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
      } else if (ch === '=') {
        ctx.fillStyle = '#3b2a1f'; ctx.fillRect(x, y, TILE, 9);
        ctx.fillStyle = '#6e5138'; ctx.fillRect(x, y, TILE, 3);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 4, y + 9, 5, 4); ctx.fillRect(x + TILE - 9, y + 9, 5, 4);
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

  function drawChest(ctx, x) {
    const dx = x, dy = GROUND;
    ctx.fillStyle = '#2e2118'; ctx.fillRect(dx - 18, dy - 26, 36, 26);
    ctx.fillStyle = '#4a3423'; ctx.fillRect(dx - 20, dy - 34, 40, 10);
    ctx.fillStyle = '#ffb347'; ctx.fillRect(dx - 3, dy - 26, 6, 10);
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 1.5; ctx.strokeRect(dx - 18.5, dy - 25.5, 37, 25);
    // glow
    const g = ctx.createRadialGradient(dx, dy - 20, 2, dx, dy - 20, 46);
    g.addColorStop(0, 'rgba(255,160,60,.28)'); g.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = g; ctx.fillRect(dx - 50, dy - 66, 100, 76);
  }

  function drawWorld(ctx) {
    drawBackdrop(ctx, 0.2);
    drawTiles(ctx, G.room.grid);
    // exit
    if (G.mode === 'run') {
      const ex = G.room.exit ? G.room.exit.col * TILE + 20 : ROOM_W - 30;
      if (G.room.cleared) drawExitDoor(ctx, ex);
      else { ctx.fillStyle = 'rgba(20,14,12,.85)'; ctx.fillRect(ex - 18, GROUND - 108, 36, 108); }
    }
    // chest
    if (G.room.chest && !G.room.chestOpen) drawChest(ctx, G.room.chest.col * TILE + 20);
    // fires
    for (const f of G.fires) {
      const a = Math.min(1, (f.life - f.t) * 2);
      ctx.fillStyle = 'rgba(255,110,30,' + (0.35 * a) + ')'; ctx.fillRect(f.x - 17, f.y - 22, 34, 24);
      ctx.fillStyle = 'rgba(255,190,90,' + (0.55 * a) + ')'; ctx.fillRect(f.x - 9, f.y - 14, 18, 14);
    }
    // pickups
    for (const k of G.pickups) drawPickup(ctx, k);
    // enemies
    for (const e of G.enemies) if (e.state !== 'dead' || e.t < 0.5) drawEnemy(ctx, e);
    // projectiles
    for (const b of G.projs) drawProj(ctx, b);
    // player
    if (G.mode !== 'dying' && G.player) drawPlayer(ctx, G.player);
    // particles
    for (const q of G.particles) {
      const a = Math.max(0, q.life / q.max);
      ctx.globalAlpha = a; ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.5 + a * 0.5), 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawTexts(ctx);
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

  function drawPickup(ctx, k) {
    const bob = Math.sin((k.t || 0) * 4) * 2;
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
      ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#f0d9a8'; ctx.fillRect(-11, -14, 22, 28);
      ctx.shadowBlur = 0;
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
    }
  }

  // ---- player art
  function drawPlayer(ctx, p) {
    const x = p.x, y = p.y;
    const flash = p.flash > 0;
    const alpha = p.invuln > 0 && p.state !== 'roll' ? (0.55 + 0.45 * Math.sin(G.t * 40)) : 1;
    ctx.save(); ctx.globalAlpha = alpha * (G.mode === 'dying' ? 0.2 : 1);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 16, 4, 0, 0, 6.3); ctx.fill();
    if (p.state === 'roll') {
      const k = p.t / 0.26;
      ctx.translate(x, y - 16); ctx.rotate(p.rollDir * k * Math.PI * 2);
      ctx.fillStyle = flash ? '#fff3d0' : '#241812';
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.3); ctx.fill();
      ctx.strokeStyle = '#ff9a3a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 0, 15, 0.4, 1.9); ctx.stroke();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.3); ctx.fill();
      ctx.restore(); return;
    }
    ctx.translate(x, y);
    ctx.scale(p.face, 1);
    const run = Math.abs(p.vx) > 60 && p.onGround;
    const bob = run ? Math.sin(G.t * 22) * 1.5 : 0;
    const lean = clamp(p.vx * 0.00035, -0.12, 0.12);
    ctx.rotate(lean);
    const body = flash ? '#fff3d0' : '#241812';
    // legs
    ctx.fillStyle = body;
    const stride = run ? Math.sin(G.t * 22) * 6 : 0;
    ctx.fillRect(-8 - stride * 0.4, -14, 6, 14);
    ctx.fillRect(2 + stride * 0.4, -14, 6, 14);
    // torso (tapered hull)
    ctx.beginPath();
    ctx.moveTo(-11, -14 + bob); ctx.lineTo(11, -14 + bob); ctx.lineTo(9, -32 + bob); ctx.lineTo(-9, -32 + bob); ctx.closePath();
    ctx.fillStyle = body; ctx.fill();
    // shoulder plate
    ctx.fillStyle = flash ? '#fff3d0' : '#3a2a1e';
    ctx.beginPath(); ctx.moveTo(-11, -26 + bob); ctx.lineTo(12, -28 + bob); ctx.lineTo(14, -22 + bob); ctx.lineTo(-11, -20 + bob); ctx.closePath(); ctx.fill();
    // head
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(2, -38 + bob, 7.5, 0, 6.3); ctx.fill();
    // ember eyes
    ctx.fillStyle = '#ffcf7a';
    ctx.fillRect(3, -40 + bob, 4, 2.4); ctx.fillRect(9, -40 + bob, 3, 2.4);
    // chest core glow
    const g = ctx.createRadialGradient(0, -24 + bob, 1, 0, -24 + bob, 22);
    g.addColorStop(0, 'rgba(255,214,140,.95)'); g.addColorStop(0.35, 'rgba(255,138,42,.55)'); g.addColorStop(1, 'rgba(255,138,42,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -24 + bob, 22, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#fff0c8'; ctx.beginPath(); ctx.arc(0, -24 + bob, 3.2, 0, 6.3); ctx.fill();
    // masks worn (little glowing marks on the shoulder)
    if (G.run && G.run.masks && G.mode !== 'forge') {
      for (let i = 0; i < G.run.masks.length; i++) { ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(-8 + i * 8, -33 + bob, 2.2, 0, 6.3); ctx.fill(); }
    }
    // weapon / swoosh
    if (p.state === 'attack' && p.swingDef) {
      const s = p.swingDef, t = p.t;
      const cy = -26 + bob;
      const reach = (s.reach || 80) * reachMul();
      if (t >= s.windup && t <= s.windup + s.active + 0.08) {
        const k = clamp((t - s.windup) / (s.active + 0.08), 0, 1);
        const a0 = -0.95 + k * 1.5, a1 = a0 + 1.1;
        const g2 = ctx.createRadialGradient(0, cy, 8, 0, cy, reach);
        g2.addColorStop(0, 'rgba(255,220,160,.0)'); g2.addColorStop(0.6, 'rgba(255,190,110,' + (0.5 * (1 - k * 0.6)) + ')'); g2.addColorStop(1, 'rgba(255,138,42,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(0, cy); ctx.arc(0, cy, reach, a0, a1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,210,' + (0.8 * (1 - k * 0.5)) + ')'; ctx.lineWidth = 8 - k * 5;
        ctx.beginPath(); ctx.arc(0, cy, reach - 6, a0 + 0.15, a1 - 0.1); ctx.stroke();
      } else if (t < s.windup) {
        const k = t / s.windup;
        ctx.strokeStyle = 'rgba(255,240,210,' + (0.35 + 0.4 * k) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, cy, 20 + 6 * k, -1.2, -0.3); ctx.stroke();
      }
      // weapon shape in hand
      ctx.strokeStyle = '#d9c2a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(6, cy + 2); ctx.lineTo(6 + 20, cy - 12 + (t < s.windup ? -10 : 10)); ctx.stroke();
    }
    ctx.restore();

  }

  // ---- enemy art + telegraph vocabulary
  function drawEnemy(ctx, e) {
    const x = e.x, y = e.y, def = e.def;
    const dying = e.state === 'dead';
    ctx.save();
    if (dying) { ctx.globalAlpha = Math.max(0, 1 - e.t / 0.45); ctx.translate(0, e.t * 30); }
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + 2, e.w * 0.55, 5, 0, 0, 6.3); ctx.fill();
    // telegraph behind body
    if (e.state === 'windup' && e.atk) drawTell(ctx, e);
    const body = e.flash > 0 ? '#fff3d0' : '#1b1310';
    ctx.translate(x, y);
    ctx.scale(e.face, 1);
    if (e.type === 'scrap') {
      ctx.fillStyle = body;
      ctx.fillRect(-9, -14, 6, 14); ctx.fillRect(3, -14, 6, 14);
      ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(11, -12); ctx.lineTo(8, -36); ctx.lineTo(-8, -36); ctx.closePath(); ctx.fill();
      // hunched arm with club
      const sw = e.state === 'windup' ? -0.9 : e.state === 'strike' ? 0.9 : -0.2;
      ctx.save(); ctx.translate(8, -32); ctx.rotate(sw);
      ctx.fillStyle = body; ctx.fillRect(0, -4, 8, 26);
      ctx.fillStyle = '#4a3526'; ctx.fillRect(2, 20, 16, 8);
      ctx.restore();
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(3, -42, 7, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ff9a3a'; ctx.fillRect(5, -44, 4, 2.5);
    } else if (e.type === 'spitter') {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, -20, 16, 20, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#2c1e16'; ctx.beginPath(); ctx.ellipse(2, -14, 10, 12, 0, 0, 6.3); ctx.fill();
      const glow = e.flash > 0 ? 1 : (e.state === 'windup' ? 0.5 + 0.5 * Math.sin(G.t * 30) : 0.55);
      ctx.fillStyle = 'rgba(255,160,70,' + glow + ')';
      ctx.beginPath(); ctx.ellipse(6, e.y * 0 - 26, 6, 8, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffcf7a'; ctx.beginPath(); ctx.arc(6, -26, 3, 0, 6.3); ctx.fill();
    } else if (e.type === 'hound') {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, -13, 20, 12, 0, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(12, -18); ctx.lineTo(24, -26); ctx.lineTo(20, -10); ctx.closePath(); ctx.fill();
      // hot spine
      ctx.fillStyle = 'rgba(255,138,42,' + (e.state === 'windup' ? 1 : 0.7) + ')';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 7 - 3, -22); ctx.lineTo(i * 7, -34); ctx.lineTo(i * 7 + 3, -22); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#ffcf7a'; ctx.fillRect(18, -22, 4, 2.5);
    } else if (e.type === 'ironbound') {
      ctx.fillStyle = body;
      // legs
      ctx.fillRect(-20, -26, 14, 26); ctx.fillRect(8, -26, 14, 26);
      // torso
      ctx.beginPath(); ctx.moveTo(-26, -24); ctx.lineTo(26, -24); ctx.lineTo(22, -64); ctx.lineTo(-22, -64); ctx.closePath(); ctx.fill();
      // head
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(4, -74, 11, 0, 6.3); ctx.fill();
      // panel lines
      ctx.strokeStyle = '#4a3324'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-22, -48); ctx.lineTo(24, -48); ctx.moveTo(0, -64); ctx.lineTo(0, -24); ctx.stroke();
      // furnace chest + eyes
      const g = ctx.createRadialGradient(4, -46, 2, 4, -46, 26);
      g.addColorStop(0, 'rgba(255,214,140,' + (e.state === 'windup' ? 1 : 0.75) + ')'); g.addColorStop(0.4, 'rgba(255,110,40,.5)'); g.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(4, -46, 26, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffcf7a'; ctx.fillRect(2, -77, 5, 3); ctx.fillRect(10, -77, 4, 3);
      // big arm
      const sw = e.state === 'windup' ? -1.1 : e.state === 'strike' ? 1.0 : -0.25;
      ctx.save(); ctx.translate(22, -58); ctx.rotate(sw);
      ctx.fillStyle = body; ctx.fillRect(0, -6, 14, 46);
      ctx.fillStyle = '#3f2d20'; ctx.fillRect(-4, 36, 28, 14);
      ctx.restore();
    } else {
      ctx.fillStyle = body; ctx.fillRect(-e.w / 2, -e.h, e.w, e.h);
    }
    ctx.restore();

    // hp bar for elite or recently damaged
    if (!dying && (def.elite || e.hpShow > 0)) {
      const w = e.w + 10, x0 = e.x - w / 2, y0 = e.y - e.h - 16;
      ctx.fillStyle = 'rgba(10,7,6,.8)'; ctx.fillRect(x0, y0, w, 5);
      ctx.fillStyle = def.elite ? '#ff8a2a' : '#ffb347'; ctx.fillRect(x0, y0, w * Math.max(0, e.hp / e.maxhp), 5);
    }
  }

  // the shared tell vocabulary: glint (melee) / orb (ranged) / ring (ground)
  function drawTell(ctx, e) {
    const a = e.atk, k = clamp(e.t / a.windup, 0, 1), peak = k > 0.86;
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
        // dash lane
        const len = (a.range || 240), x0 = bx, x1 = bx + e.face * len * k;
        ctx.save(); ctx.globalAlpha = 0.25 + 0.45 * k;
        ctx.fillStyle = 'rgba(255,190,110,.25)';
        ctx.fillRect(Math.min(x0, x1), ground - (a.h || 34) - 4, Math.abs(x1 - x0), (a.h || 34));
        ctx.strokeStyle = col; ctx.lineWidth = 2;
        ctx.strokeRect(Math.min(x0, x1), ground - (a.h || 34) - 4, Math.max(abs(x1 - x0), 0), (a.h || 34));
        ctx.restore();
      }
    }
  }
  function abs(v) { return v < 0 ? -v : v; }

  function drawQuenchLabelUnused() {}
  function abs(v) { return v < 0 ? -v : v; }

  // ---- forge scene
  function drawForge(ctx) {
    drawBackdrop(ctx, 0.34);
    drawTiles(ctx, G.forge.grid);
    const st = G.forge.stations;
    // furnace mouth on the right wall
    const fx = 900, fy = GROUND;
    const fg = ctx.createRadialGradient(fx, fy - 40, 10, fx, fy - 40, 190);
    fg.addColorStop(0, 'rgba(255,190,90,.75)'); fg.addColorStop(0.35, 'rgba(255,110,30,.35)'); fg.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy - 40, 190, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#0c0908'; ctx.beginPath(); ctx.moveTo(fx - 40, fy); ctx.lineTo(fx - 40, fy - 96); ctx.quadraticCurveTo(fx, fy - 150, fx + 40, fy - 96); ctx.lineTo(fx + 40, fy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,150,50,.8)'; ctx.beginPath(); ctx.moveTo(fx - 32, fy); ctx.lineTo(fx - 32, fy - 88); ctx.quadraticCurveTo(fx, fy - 132, fx + 32, fy - 88); ctx.lineTo(fx + 32, fy); ctx.closePath(); ctx.fill();

    for (const s of st) {
      const info = D.stations[s.id];
      const near = G.forge.near === s;
      const sx = s.x, sy = GROUND;
      // pedestal
      ctx.fillStyle = '#241812'; ctx.fillRect(sx - 30, sy - 14, 60, 14);
      ctx.fillStyle = '#3a2a1e'; ctx.fillRect(sx - 34, sy - 20, 68, 8);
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
      // label (on a plate so it stays readable over the scene and never fights the buttons)
      const name = info.name.toUpperCase();
      ctx.textAlign = 'center';
      ctx.font = '700 12px ui-sans-serif,system-ui,sans-serif';
      const nw = ctx.measureText(name).width;
      ctx.font = '10.5px ui-sans-serif,system-ui,sans-serif';
      const sw = ctx.measureText(info.sub).width;
      const pw = Math.max(nw, sw) + 20;
      ctx.fillStyle = near ? 'rgba(24,14,8,.92)' : 'rgba(13,10,9,.62)';
      roundRect(ctx, sx - pw / 2, sy - 148, pw, 40, 9); ctx.fill();
      if (near) { ctx.strokeStyle = 'rgba(255,180,90,.6)'; ctx.lineWidth = 1; roundRect(ctx, sx - pw / 2, sy - 148, pw, 40, 9); ctx.stroke(); }
      ctx.font = '700 12px ui-sans-serif,system-ui,sans-serif';
      ctx.fillStyle = near ? '#ffe6c4' : 'rgba(200,168,136,.78)';
      ctx.fillText(name, sx, sy - 132);
      ctx.font = '10.5px ui-sans-serif,system-ui,sans-serif';
      ctx.fillStyle = near ? 'rgba(255,214,150,.92)' : 'rgba(150,124,102,.68)';
      ctx.fillText(info.sub, sx, sy - 118);
      ctx.textAlign = 'left';
    }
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
    }
  }
})(window.AW);
