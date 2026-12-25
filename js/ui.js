/* Ashwright UI: touch controls, keyboard, HUD, sheets (forge stations, ashwalk, recap, chest) */
(function (AW) {
  'use strict';
  const U = AW.U, D = AW.DATA, In = AW.In, G = AW.Game;
  const $ = s => document.querySelector(s);
  const UI = AW.UI = {};
  const esc = U.esc;
  const TELLS = { glint: 'white glint — a melee swing is coming', orb: 'amber orb — a ranged shot is coming', ring: 'ground ring — shows where the blow will land' };

  const el = {};
  function cache() {
    ['cv', 'hud', 'hpfill', 'hptext', 'hud-status', 'hud-room', 'hud-time', 'hud-cinders', 'hud-sparks', 'btnMenu', 'hud-bp', 'hud-bp-name',
      'forgehint', 'touch', 'stickzone', 'stick', 'sticknub', 'btnAttack', 'btnRoll', 'btnSkill', 'skillLabel', 'skillcd',
      'sheet', 'sheetBody', 'toast', 'rotate'].forEach(id => { el[id] = document.getElementById(id); });
  }

  // ---------------------------------------------------------------- toast
  let toastT = 0;
  UI.toast = function (msg) {
    const t = el.toast; if (!t) return;
    t.textContent = msg; t.classList.remove('hide'); t.classList.remove('show');
    void t.offsetWidth; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove('show'); t.classList.add('hide'); }, 2400);
  };

  // ---------------------------------------------------------------- chrome
  let lastChrome = '';
  function setChrome() {
    const m = G.mode;
    if (lastChrome === m) return;
    lastChrome = m;
    el.hud.classList.toggle('hide', !(m === 'run' || m === 'quench' || m === 'dying' || m === 'recap' || m === 'ash'));
    el.touch.classList.toggle('hide', !(m === 'forge' || m === 'run' || m === 'quench'));
    el.forgehint.classList.toggle('hide', m !== 'forge');
  }

  // ---------------------------------------------------------------- touch: stick
  let stickId = null, sx0 = 0, sy0 = 0, stickActive = false, jumpArmed = true, dropArmed = true, stickMoved = 0, stickT0 = 0;
  function stickStart(e) {
    if (stickId !== null) return;
    const q = UI.pt(e);
    stickId = e.pointerId; sx0 = q.x; sy0 = q.y; stickActive = true; stickMoved = 0; stickT0 = performance.now();
    el.stick.style.left = sx0 + 'px'; el.stick.style.top = sy0 + 'px';
    el.stick.classList.remove('hide');
    el.sticknub.style.transform = 'translate(0,0)';
    try { el.stickzone.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  }
  function stickMove(e) {
    if (e.pointerId !== stickId) return;
    const q = UI.pt(e);
    const dx = q.x - sx0, dy = q.y - sy0, len = Math.hypot(dx, dy), max = 46;
    stickMoved = Math.max(stickMoved, len);
    const k = Math.min(1, len / max), nx = len > 0.001 ? dx / len : 0, ny = len > 0.001 ? dy / len : 0;
    const dead = 7;
    In.move.x = len < dead ? 0 : nx * k;
    In.move.y = len < dead ? 0 : ny * k;
    el.sticknub.style.transform = 'translate(' + U.clamp(dx, -max, max) + 'px,' + U.clamp(dy, -max, max) + 'px)';
    if (In.move.y < -0.72 && jumpArmed) { In.press('jump'); jumpArmed = false; }
    if (In.move.y > -0.45) jumpArmed = true;
    if (In.move.y > 0.82 && dropArmed) { In.press('drop'); dropArmed = false; }
    if (In.move.y < 0.55) dropArmed = true;
    e.preventDefault();
  }
  function stickEnd(e) {
    if (e.pointerId !== stickId) return;
    const dt = performance.now() - stickT0;
    // a quick tap on the left half is a tap: use it to poke stations in the forge
    if (stickMoved < 12 && dt < 320 && G.mode === 'forge') {
      const q = UI.pt(e);
      tapForgeAt(q.x, q.y);
    }
    stickId = null; stickActive = false; In.move.x = 0; In.move.y = 0; jumpArmed = true; dropArmed = true;
    el.stick.classList.add('hide');
    e.preventDefault();
  }
  function tapForgeAt(ax, ay) {
    // app-space px -> world px. The canvas can be inset by the safe-area band, so subtract its offset first.
    const cv = el.cv;
    const wx = (ax - cv.offsetLeft) * (G.viewW / (cv.clientWidth || 1)) + G.camX;
    for (const s of G.forge.stations) if (Math.abs(wx - s.x) < 74) { AW.sfx('ui'); UI.openStation(s.id); return; }
  }

  // ---------------------------------------------------------------- touch: buttons + keyboard
  const kb = { l: false, r: false, u: false, d: false };
  function syncMove() {
    if (stickActive) return; // stick wins while held
    let x = 0, y = 0;
    if (kb.l) x -= 1; if (kb.r) x += 1; if (kb.u) y -= 1; if (kb.d) y += 1;
    if (x || y) { const l = Math.hypot(x, y); In.move.x = x / l; In.move.y = y / l; }
    else { In.move.x = 0; In.move.y = 0; }
  }
  function bindButton(btn, name) {
    const down = e => {
      e.preventDefault(); btn.classList.add('pressed');
      In.held[name] = true; In.press(name);
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      if (AW.Snd && AW.Snd.on === false) { /* first gesture still needs nothing */ }
    };
    const up = e => { btn.classList.remove('pressed'); In.held[name] = false; };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', e => e.preventDefault());
  }
  function bindKeyboard() {
    window.addEventListener('keydown', e => {
      const c = e.code;
      if (e.repeat) {
        if (c === 'KeyA' || c === 'KeyD' || c === 'ArrowLeft' || c === 'ArrowRight') syncMove();
        return;
      }
      if (c === 'KeyA' || c === 'ArrowLeft') { kb.l = true; syncMove(); }
      else if (c === 'KeyD' || c === 'ArrowRight') { kb.r = true; syncMove(); }
      else if (c === 'KeyW' || c === 'ArrowUp' || c === 'Space') { In.press('jump'); if (c !== 'Space') { kb.u = true; syncMove(); } e.preventDefault(); }
      else if (c === 'KeyS' || c === 'ArrowDown') { kb.d = true; syncMove(); In.press('drop'); }
      else if (c === 'KeyJ' || c === 'KeyZ') { In.held.attack = true; In.press('attack'); }
      else if (c === 'KeyK' || c === 'KeyX' || c === 'ShiftLeft' || c === 'ShiftRight') { In.held.roll = true; In.press('roll'); }
      else if (c === 'KeyL' || c === 'KeyC') { In.press('skill'); }
      else if (c === 'KeyE' || c === 'Enter') { In.press('use'); }
      else if (c === 'Escape') { openMenu(); }
      else if (c === 'KeyQ') { if (G.run && G.run.weapons.length > 1 && (G.mode === 'run' || G.mode === 'quench')) G.swapWeapon(); }
    });
    window.addEventListener('keyup', e => {
      const c = e.code;
      if (c === 'KeyA' || c === 'ArrowLeft') kb.l = false;
      else if (c === 'KeyD' || c === 'ArrowRight') kb.r = false;
      else if (c === 'KeyW' || c === 'ArrowUp') kb.u = false;
      else if (c === 'KeyS' || c === 'ArrowDown') kb.d = false;
      else if (c === 'KeyJ' || c === 'KeyZ') In.held.attack = false;
      else if (c === 'KeyK' || c === 'KeyX' || c === 'ShiftLeft' || c === 'ShiftRight') In.held.roll = false;
      syncMove();
    });
  }

  // ---------------------------------------------------------------- sheets
  let sheetOpen = false;
  function openSheet(html) {
    el.sheetBody.innerHTML = html;
    el.sheet.classList.remove('hide');
    sheetOpen = true;
    el.sheetBody.scrollTop = 0;
    el.sheet.querySelector('.sheet-inner').scrollTop = 0;
  }
  function closeSheet(keepPaused) {
    el.sheet.classList.add('hide');
    sheetOpen = false;
    if (!keepPaused && (G.mode === 'run' || G.mode === 'quench' || G.mode === 'forge')) G.paused = false;
  }
  UI.closeSheet = closeSheet;
  function on(sel, fn) {
    const node = el.sheetBody.querySelector(sel) || el.sheet.querySelector(sel);
    if (node) node.addEventListener('click', fn);
    return node;
  }
  function onAll(sel, fn) {
    Array.prototype.forEach.call(el.sheet.querySelectorAll(sel), n => n.addEventListener('click', function (e) { fn(e, n); }));
  }

  // ---------------------------------------------------------------- error reporter
  // Anything that throws gets a visible, dismissible note (plus window.__errs for tooling) so a bug on a
  // phone with no console is readable, and one bad frame can't leave the game paused or silent.
  const errSeen = {};
  let errBar = null;
  UI.reportError = function (err, where) {
    const msg = String((err && (err.stack || err.message)) || err);
    const key = (where || '') + '|' + msg.split('\n')[0];
    console.error(err);
    (window.__errs = window.__errs || []).push(key);
    if (errSeen[key]) return;
    errSeen[key] = true;
    if (!errBar) {
      errBar = document.createElement('div'); errBar.id = 'errbar';
      errBar.addEventListener('click', () => { errBar.style.display = 'none'; });
      (document.getElementById('app') || document.body).appendChild(errBar);
    }
    errBar.textContent = 'Error' + (where ? ' (' + where + ')' : '') + ': ' + msg.split('\n').slice(0, 2).join(' ');
    errBar.style.display = 'block';
  };

  // ---------------------------------------------------------------- station sheets
  UI.openStation = function (id) {
    G.paused = true;
    try {
      if (id === 'lift') return sheetLift();
      if (id === 'anvil') return sheetAnvil();
      if (id === 'ledger') return sheetLedger();
      if (id === 'quench') return sheetQuench();
      if (id === 'embersight') return sheetEmbersight();
      G.paused = false; // unknown station: never stay paused with no sheet
    } catch (err) {
      // a sheet that fails to build must not freeze the forge
      G.paused = false; sheetOpen = false; el.sheet.classList.add('hide');
      UI.reportError(err, 'station:' + id);
    }
  };

  function sheetLift() {
    const m = G.meta, run = G.run;
    const unlocked = G.unlockedGear();
    const gear = unlocked.map(g => g.name).join(' · ');
    const ws = unlocked.filter(g => g.kind === 'weapon');
    const ss = unlocked.filter(g => g.kind === 'skill');
    const curW = G.startWeapon && D.weapons[G.startWeapon] ? G.startWeapon : 'cleaver';
    const curS = G.startSkill && D.skills[G.startSkill] ? G.startSkill : 'bellows';
    let wsel = '';
    if (ws.length > 1) {
      wsel = '<p class="foot" style="margin-top:12px">Carry one from the forge</p><div class="choices">';
      ws.forEach((w, i) => {
        wsel += '<button class="choice ' + (w.ref === curW ? 'sel' : '') + '" data-startw="' + w.ref + '"><span class="ck">Weapon ' + (i + 1) + '</span><span class="cn">' + esc(w.name) + '</span><span class="cd">' + esc(w.desc) + '</span></button>';
      });
      wsel += '</div>';
    }
    let ssel = '';
    if (ss.length > 1) {
      ssel = '<p class="foot" style="margin-top:12px">Carry one skill</p><div class="choices">';
      ss.forEach((s, i) => {
        ssel += '<button class="choice ' + (s.ref === curS ? 'sel' : '') + '" data-starts="' + s.ref + '"><span class="ck">Skill ' + (i + 1) + '</span><span class="cn">' + esc(s.name) + '</span><span class="cd">' + esc(s.desc) + '</span></button>';
      });
      ssel += '</div>';
    }
    openSheet(
      '<div class="kicker">The way down</div><h2>The Lift</h2>' +
      '<p class="lead">Six rooms, assembled fresh. An Ashwalk on the far side.</p>' +
      '<div class="sum"><span>Runs <b>' + m.runs + '</b></span><span>Best time <b>' + (m.bestTime == null ? '&mdash;' : U.fmtTime(m.bestTime)) + '</b></span><span>Cinders <b>' + m.cinders + '</b></span><span>Heat <b>' + m.heat + '</b></span></div>' +
      '<p>Cinders bank only at an Ashwalk. One blueprint carried, one lost. You keep: ' + esc(gear) + '.</p>' + wsel + ssel +
      '<div class="btnrow sticky"><button class="btn primary" id="s-descend">Descend</button><button class="btn ghost" id="s-back">Back</button></div>'
    );
    onAll('[data-startw]', (e, n) => { G.startWeapon = n.getAttribute('data-startw'); G.meta.flags.startWeapon = G.startWeapon; G.saveSoon(); AW.sfx('ui'); sheetLift(); });
    onAll('[data-starts]', (e, n) => { G.startSkill = n.getAttribute('data-starts'); G.meta.flags.startSkill = G.startSkill; G.saveSoon(); AW.sfx('ui'); sheetLift(); });
    on('#s-descend', () => { closeSheet(true); G.descend(); });
    on('#s-back', () => closeSheet());
  }

  function sheetAnvil() {
    const m = G.meta;
    const ids = Object.keys(D.blueprints);
    const delivered = ids.filter(id => m.blueprints[id].found && !m.blueprints[id].smelted);
    const smelted = ids.filter(id => m.blueprints[id].smelted);
    const out = ids.filter(id => !m.blueprints[id].found && !m.blueprints[id].smelted);
    let h = '<div class="kicker">What you carried out</div><h2>The Anvil</h2>';
    if (delivered.length) {
      h += '<p class="lead">Blueprints on the bench. Pay the cinders; the fire does the rest.</p>';
      for (const id of delivered) {
        const b = D.blueprints[id], can = m.cinders >= b.cost;
        h += '<div class="row"><div><div class="rt"><span class="tag">' + G.bpKindLabel(id) + '</span>' + esc(G.bpName(id)) + '</div><div class="rs">' + esc(G.bpDesc(id)) + '</div></div>' +
          '<button class="btn sm ' + (can ? 'primary' : '') + '" data-smelt="' + id + '" ' + (can ? '' : 'disabled') + '>Smelt &middot; ' + b.cost + '</button></div>';
      }
    } else {
      h += '<p class="lead">The bench is empty. Blueprints drop in the deep &mdash; carry one to an Ashwalk and it will be here when you get back.</p>';
    }
    if (smelted.length) {
      h += '<p class="foot" style="margin-top:14px">In the pool: ' + smelted.map(id => esc(G.bpName(id))).join(' · ') + '</p>';
    }
    if (out.length) h += '<p class="foot">Still out there: ' + out.length + ' blueprint' + (out.length > 1 ? 's' : '') + '.</p>';
    h += '<p class="foot">Cinders: <b style="color:#ffe6c4">' + m.cinders + '</b></p>';
    h += '<div class="btnrow"><button class="btn ghost" id="s-back">Back</button></div>';
    openSheet(h);
    onAll('[data-smelt]', (e, n) => {
      const id = n.getAttribute('data-smelt'), b = D.blueprints[id];
      if (G.meta.cinders < b.cost) { AW.sfx('deny'); return; }
      G.meta.cinders -= b.cost; G.meta.blueprints[id].smelted = true; G.saveSoon();
      AW.sfx('unlock'); UI.toast(G.bpName(id) + ' smelted');
      sheetAnvil();
    });
    on('#s-back', () => closeSheet());
  }

  function sheetLedger() {
    const m = G.meta;
    let h = '<div class="kicker">What the fire remembers</div><h2>The Ledger</h2>' +
      '<p class="lead">Everything you have fought, and what it did. Entries write themselves the first time you witness a blow.</p>';
    let any = false;
    for (const type in D.enemies) {
      const def = D.enemies[type], L = m.ledger[type];
      if (!L || !L.seen) continue;
      any = true;
      h += '<div class="ledger-card"><div class="lc-h"><span class="lc-n">' + esc(def.name) + '</span>' +
        '<span class="lc-s">killed ' + (L.killed || 0) + '</span></div>' +
        '<div class="lc-txt">' + esc(def.lore) + '</div>';
      for (const aid in def.attacks) {
        const a = def.attacks[aid];
        if (L.attacks && L.attacks[aid]) h += '<div class="lc-hit"><i>' + esc(a.name) + '</i><span>' + esc(TELLS[a.tell] || '') + '</span></div>';
        else h += '<div class="lc-hit unknown"><i>? ? ?</i><span>not yet seen</span></div>';
      }
      if (L.deaths) h += '<div class="lc-deaths">Put you out ' + L.deaths + ' time' + (L.deaths > 1 ? 's' : '') + '.</div>';
      h += '</div>';
    }
    if (!any) h += '<p>The pages are blank. Go down.</p>';
    h += '<div class="btnrow"><button class="btn ghost" id="s-back">Back</button></div>';
    openSheet(h);
    on('#s-back', () => closeSheet());
  }

  function sheetQuench() {
    const m = G.meta;
    const rows = Object.keys(D.enemies).filter(t => m.ledger[t] && m.ledger[t].killed > 0);
    let h = '<div class="kicker">A cold tank</div><h2>The Quench</h2>' +
      '<p class="lead">No stakes, no cinders. Set a thing you have killed loose in the tank and learn its timing until your hands know it.</p>';
    if (!rows.length) h += '<p>The Quench stays cold until you have killed something.</p>';
    for (const t of rows) {
      const def = D.enemies[t];
      h += '<div class="row ' + (def.elite ? 'locked' : '') + '"><div><div class="rt">' + esc(def.name) + '</div><div class="rs">killed ' + m.ledger[t].killed + ' · put you out ' + (m.ledger[t].deaths || 0) + ' time' + ((m.ledger[t].deaths || 0) === 1 ? '' : 's') + '</div></div>' +
        '<button class="btn sm ' + (def.elite ? '' : 'primary') + '" data-drill="' + t + '" ' + (def.elite ? 'disabled' : '') + '>Drill</button></div>';
    }
    h += '<div class="btnrow"><button class="btn ghost" id="s-back">Back</button></div>';
    openSheet(h);
    onAll('[data-drill]', (e, n) => { const t = n.getAttribute('data-drill'); closeSheet(true); G.startQuench(t); });
    on('#s-back', () => closeSheet());
  }

  function sheetEmbersight() {
    const m = G.meta;
    const owed = Object.keys(D.blueprints).filter(id => !m.blueprints[id].found && !m.blueprints[id].smelted);
    let h = '<div class="kicker">What is still owed</div><h2>The Ember-Sight</h2>' +
      '<p class="lead">The brazier shows what you have not earned yet, and which thing down there is still carrying it.</p>';
    if (!owed.length) h += '<p>Nothing is owed. The bench is bare and the fire is quiet.</p>';
    else {
      const show = U.shuffle(Math.random, owed).slice(0, 2);
      for (const id of show) {
        h += '<div class="row"><div><div class="rt"><span class="tag">' + G.bpKindLabel(id) + '</span>' + esc(G.bpName(id)) + '</div>' +
          '<div class="rs">' + esc(G.bpDesc(id)) + '</div><div class="rs" style="color:#ffb347;margin-top:4px">Carried by ' + esc(D.blueprints[id].where) + '.</div></div></div>';
      }
      h += '<p class="foot">Still owed: ' + owed.length + ' blueprint' + (owed.length > 1 ? 's' : '') + '. The rest change when you look away.</p>';
    }
    h += '<div class="btnrow"><button class="btn ghost" id="s-back">Back</button></div>';
    openSheet(h);
    on('#s-back', () => closeSheet());
  }

  // ---------------------------------------------------------------- ashwalk: entry
  function maskChoicesHtml(offer) {
    let h = '<div class="choices">';
    offer.forEach((id, i) => {
      const def = D.masks[id];
      h += '<button class="choice" data-mask="' + id + '"><span class="ck">Mask ' + (i + 1) + '</span><span class="cn">' + esc(def.name) + '</span><span class="cd">' + esc(def.desc) + '</span></button>';
    });
    h += '</div>';
    return h;
  }
  UI.onAshEntry = function () {
    setChrome();
    try {
      const run = G.run;
      run.hp = run.maxhp; G.player.hp = run.maxhp;
      const offer = G.maskOffer(3);
      let h = '<div class="kicker">Ashwalk &middot; before the Slagfields</div><h2>The Threshold</h2>' +
        '<p class="lead">Hull mended. Take one mask &mdash; it lasts until the run is over.</p>' + maskChoicesHtml(offer) +
        '<p class="foot">Six rooms below. Then an Ashwalk, two vaults: one for speed, one for no hits.</p>' +
        '<div class="btnrow sticky"><button class="btn primary" id="s-enter">Enter the Slagfields</button></div>';
      openSheet(h);
      onAll('[data-mask]', (e, n) => {
        G.applyMask(n.getAttribute('data-mask'));
        n.classList.add('sel');
        Array.prototype.forEach.call(el.sheet.querySelectorAll('[data-mask]'), b => { if (b !== n) b.disabled = true; });
      });
      on('#s-enter', () => { closeSheet(true); G.enterStratum(); });
    } catch (err) { fallbackSheet('threshold', err, () => { closeSheet(true); G.enterStratum(); }); }
  };

  // if a required sheet fails to build, show the error and one button that keeps the game moving
  function fallbackSheet(where, err, next) {
    UI.reportError(err, where);
    UI.closeSheet(true);
    openSheet('<div class="kicker">Ashwright</div><h2>Something broke</h2>' +
      '<p class="lead">' + esc(String((err && err.message) || err)) + '</p>' +
      '<div class="btnrow sticky"><button class="btn primary" id="s-fb">Continue</button></div>');
    on('#s-fb', () => { closeSheet(true); if (next) next(); });
  }

  // ---------------------------------------------------------------- ashwalk: exit
  UI.onAshExit = function (res) {
    setChrome();
    try {
      const run = G.run;
      run.hp = run.maxhp; G.player.hp = run.maxhp;
      const state = { swift: false, unbroken: false, altars: [], whet: 0 };
      drawAshExit(res, state);
    } catch (err) { fallbackSheet('ashwalk', err, () => G.returnToForge()); }
  };

  function redrawExit(res, state) {
    try { drawAshExit(res, state); }
    catch (err) { fallbackSheet('ashwalk', err, () => G.returnToForge()); }
  }
  function drawAshExit(res, state) {
    const m = G.meta, run = G.run;
    const swiftIco = '';
    let h = '<div class="kicker">Ashwalk &middot; after the Slagfields</div><h2>The Ashwalk</h2>' +
      '<p class="lead">' + (res.unbroken ? 'Not a scratch on the hull. ' : '') + 'Vent mended. Cinders banked.</p>' +
      '<div class="sum"><span>Time <b>' + U.fmtTime(res.time) + '</b></span><span>Kills <b>' + res.kills + '</b></span>' +
      '<span>Cinders banked <b>+' + res.cindersHeld + '</b></span><span>Total <b>' + res.totalCinders + '</b></span></div>';
    if (res.bpDelivered) h += '<p class="lead" style="color:#ffd27a">Delivered to the coal-bed: blueprint for the ' + esc(G.bpName(res.bpDelivered)) + '. It will be waiting at the Anvil.</p>';
    if (res.bpLost) h += '<p style="color:#ff6a55">Blueprint for the ' + esc(G.bpName(res.bpLost)) + ' was lost with the hull.</p>';

    // vaults
    h += '<p class="foot" style="margin-top:12px">Vaults</p>';
    const swiftOpen = res.swift;
    h += '<div class="row ' + (swiftOpen ? '' : 'locked') + '"><div><div class="rt">Swift vault</div><div class="rs">' +
      (swiftOpen ? 'You arrived in ' + U.fmtTime(res.time) + ' &mdash; inside the ' + U.fmtTime(D.SWIFT_BELL) + ' bell.' : 'The bell rang at ' + U.fmtTime(D.SWIFT_BELL) + '. You were ' + U.fmtTime(res.time - D.SWIFT_BELL) + ' late.') + '</div></div>' +
      (swiftOpen ? (state.swift ? '<span class="lc-s">opened</span>' : '<button class="btn sm primary" id="v-swift">Open</button>') : '<span class="lc-s">sealed</span>') + '</div>';
    const unOpen = res.unbroken;
    h += '<div class="row ' + (unOpen ? '' : 'locked') + '"><div><div class="rt">Unbroken vault</div><div class="rs">' +
      (unOpen ? 'You took no hits in the Slagfields.' : 'Something got through. Not one hit is the price.') + '</div></div>' +
      (unOpen ? (state.unbroken ? '<span class="lc-s">opened</span>' : '<button class="btn sm primary" id="v-unbroken">Open</button>') : '<span class="lc-s">sealed</span>') + '</div>';

    if (state.altars.length) {
      state.altars.forEach((offer, k) => {
        h += '<p class="lead" style="margin-top:10px">A vault-kept offering. Take one:</p><div class="choices">';
        offer.forEach((it, i) => {
          h += '<button class="choice" data-gear="' + k + '-' + i + '"><span class="ck">' + (it.kind === 'weapon' ? 'Weapon' : it.kind === 'skill' ? 'Skill' : 'Draught') + '</span><span class="cn">' + esc(it.name) + '</span><span class="cd">' + esc(it.desc) + '</span></button>';
        });
        h += '</div>';
      });
    }

    // whetstone
    h += '<p class="foot" style="margin-top:12px">The Whetstone</p>' +
      '<div class="row ' + (run.sparks < G.whetCost || run.wb >= 3 ? 'locked' : '') + '"><div><div class="rt">Temper your weapon</div><div class="rs">' +
      '10 sparks &rarr; +15% damage for the rest of this run. (' + run.wb + '/3 done &middot; you have ' + run.sparks + ' sparks)</div></div>' +
      '<button class="btn sm" id="v-whet" ' + (run.sparks < G.whetCost || run.wb >= 3 ? 'disabled' : '') + '>Temper</button></div>';

    // mask rack: masks are chosen at the Threshold now (one per run, until there are more strata)
    h += '<div class="btnrow sticky"><button class="btn primary" id="s-return">Return to the Forge</button></div>';
    openSheet(h);

    if (document.getElementById('v-swift')) on('#v-swift', () => {
      state.swift = true; G.addCinders(D.VAULT_CINDERS); G.meta.stats.vaultsSwift++; AW.sfx('vault'); UI.toast('Swift vault: +' + D.VAULT_CINDERS + ' cinders');
      state.altars.push(G.gearOffer()); redrawExit(res, state);
    });
    if (document.getElementById('v-unbroken')) on('#v-unbroken', () => {
      state.unbroken = true; G.addCinders(D.VAULT_CINDERS); G.meta.stats.vaultsUnbroken++; AW.sfx('vault'); UI.toast('Unbroken vault: +' + D.VAULT_CINDERS + ' cinders');
      state.altars.push(G.gearOffer()); redrawExit(res, state);
    });
    onAll('[data-gear]', (e, n) => {
      const parts = n.getAttribute('data-gear').split('-'), k = parseInt(parts[0], 10), i = parseInt(parts[1], 10);
      const it = state.altars[k] && state.altars[k][i];
      if (!it) return;
      G.applyGear(it); state.altars.splice(k, 1); redrawExit(res, state);
    });
    const wh = document.getElementById('v-whet');
    if (wh) on('#v-whet', () => { if (G.whetstone()) { closeSheet(); G.paused = true; redrawExit(res, state); } });
    on('#s-return', () => { closeSheet(true); G.returnToForge(); });
  }

  // ---------------------------------------------------------------- chest
  UI.onChest = function (offer, cb) {
    try {
      let h = '<div class="kicker">A cache</div><h2>Take one</h2><div class="choices">';
      offer.forEach((it, i) => {
        h += '<button class="choice" data-gear="' + i + '"><span class="ck">' + (it.kind === 'weapon' ? 'Weapon' : it.kind === 'skill' ? 'Skill' : 'Draught') + '</span><span class="cn">' + esc(it.name) + '</span><span class="cd">' + esc(it.desc) + '</span></button>';
      });
      h += '</div>';
      openSheet(h);
      onAll('[data-gear]', (e, n) => { const it = offer[parseInt(n.getAttribute('data-gear'), 10)]; closeSheet(); cb(it); });
    } catch (err) { UI.reportError(err, 'chest'); closeSheet(); cb(offer && offer[0]); }
  };

  // ---------------------------------------------------------------- recap
  UI.onRecap = function (info) {
    setChrome();
    try { drawRecap(info); } catch (err) { fallbackSheet('recap', err, () => G.returnToForge()); }
  };
  function drawRecap(info) {
    const killerDef = info.killer ? D.enemies[info.killer] : null;
    const atk = killerDef && info.attack ? killerDef.attacks[info.attack] : null;
    let h = '<div class="kicker">You died</div><h2>The Ember Goes Home</h2>';
    if (killerDef) {
      h += '<p class="lead">' + esc(killerDef.name) + ' put you out' + (atk ? ' &mdash; <b>' + esc(atk.name) + '</b>.' : '.') + '</p>';
      h += '<p>' + (info.newAttack ? 'You had never seen ' + esc(atk ? atk.name : 'that') + ' before. It is in the Ledger now, with its tell.' :
        'That is the ' + info.deaths + ' time' + (info.deaths > 1 ? 's' : '') + ' it has put you out. The Ledger has the tell: ' + esc(atk && TELLS[atk.tell] ? TELLS[atk.tell] : 'watch its wind-up') + '.') + '</p>';
    } else {
      h += '<p class="lead">The hull broke and the ember drifted home.</p>';
    }
    const lost = [];
    if (info.cindersLost) lost.push(info.cindersLost + ' cinder' + (info.cindersLost > 1 ? 's' : '') + ' never banked');
    if (info.bpLost) lost.push('the blueprint for the ' + G.bpName(info.bpLost));
    if (lost.length) h += '<p style="color:#ff8a6a">Lost with the hull: ' + esc(lost.join(' and ')) + '.</p>';
    h += '<div class="sum"><span>Time <b>' + U.fmtTime(info.time) + '</b></span><span>Rooms <b>' + info.room + '/' + info.rooms + '</b></span><span>Kills <b>' + info.kills + '</b></span></div>';
    h += '<div class="btnrow sticky">' +
      (killerDef ? '<button class="btn primary" id="r-quench">Drill it in the Quench</button>' : '') +
      '<button class="btn ' + (killerDef ? 'ghost' : 'primary') + '" id="r-forge">Back to the Forge</button></div>' +
      '<p class="foot">No stakes in the Quench &mdash; learn the tell there, not on the way down.</p>';
    openSheet(h);
    on('#r-quench', () => { closeSheet(true); G.afterRecap('quench'); });
    on('#r-forge', () => { closeSheet(true); G.afterRecap('forge'); });
  };

  // ---------------------------------------------------------------- menu
  let abandonArmed = false, wipeArmed = false;
  // sheets in these modes are the only way forward (bank, recap, death); never drop or cover them
  function sheetLocked() { return G.mode === 'ash' || G.mode === 'recap' || G.mode === 'dying'; }
  function openMenu() {
    if (sheetLocked()) return;
    G.paused = true; abandonArmed = false; wipeArmed = false;
    try { drawMenu(); } catch (err) { G.paused = false; UI.reportError(err, 'menu'); }
  }
  function drawMenu() {
    const inRun = !!G.run && !G.run.quench;
    let h = '<div class="kicker">Ashwright 0.1</div><h2>Menu</h2>' +
      '<p class="lead">Left thumb: move (push up to hop, pull down to drop through). Right thumb: STRIKE, ROLL, SKILL. Keys: A/D move, W or Space jump, J strike, K roll, L skill, E use.</p>' +
      '<div class="row"><div><div class="rt">Sound</div><div class="rs">Synthesised, no assets.</div></div><button class="btn sm" id="m-sound">' + (AW.Snd.on ? 'On' : 'Off') + '</button></div>' +
      '<div class="row"><div><div class="rt">Turn the layout over</div><div class="rs">Swaps which side of the screen the notch sits on when the phone is locked upright.</div></div><button class="btn sm" id="m-flip">' + ((G.meta.flags && G.meta.flags.landFlip) ? 'Flipped' : 'Normal') + '</button></div>' +
      '<div class="row"><div><div class="rt">How the loop pays</div><div class="rs">Cinders bank only at an Ashwalk. Blueprints are lost if you die carrying one. Masks last one run. Smelted blueprints, the Ledger and the Quench last forever.</div></div></div>';
    if (inRun) h += '<div class="row"><div><div class="rt">Abandon this run</div><div class="rs">' + (abandonArmed ? 'Tap again to lose the hull.' : 'Everything carried is lost.') + '</div></div><button class="btn sm" id="m-abandon">' + (abandonArmed ? 'Confirm' : 'Abandon') + '</button></div>';
    if (G.mode === 'quench') h += '<div class="row"><div><div class="rt">Leave the Quench</div><div class="rs">Back to the forge.</div></div><button class="btn sm" id="m-leavequench">Leave</button></div>';
    h += '<div class="row"><div><div class="rt">Reset all progress</div><div class="rs">' + (wipeArmed ? 'Tap again. Everything is gone.' : 'Wipe cinders, blueprints, Ledger, the lot.') + '</div></div><button class="btn sm" id="m-wipe">' + (wipeArmed ? 'Confirm' : 'Reset') + '</button></div>';
    h += '<div class="btnrow"><button class="btn primary" id="m-close">Back</button></div>';
    openSheet(h);
    on('#m-sound', () => { G.meta.sound = !AW.Snd.on; AW.Snd.setOn(G.meta.sound); G.saveSoon(); drawMenu(); });
    on('#m-flip', () => { G.meta.flags.landFlip = !G.meta.flags.landFlip; G.saveSoon(); AW.Game.resize(); drawMenu(); });
    on('#m-close', () => closeSheet());
    const ab = document.getElementById('m-abandon');
    if (ab) on('#m-abandon', () => {
      if (!abandonArmed) { abandonArmed = true; drawMenu(); return; }
      closeSheet(true); G.abandonRun();
    });
    const lq = document.getElementById('m-leavequench');
    if (lq) on('#m-leavequench', () => { closeSheet(true); G.exitQuench(); });
    on('#m-wipe', () => {
      if (!wipeArmed) { wipeArmed = true; drawMenu(); return; }
      AW.wipeSave(); G.meta = AW.defaultMeta(); G.saveSoon(); closeSheet(); G.initForge(); if (UI.onForge) UI.onForge();
    });
  }

  // ---------------------------------------------------------------- intro
  function intro() {
    G.paused = true;
    openSheet(
      '<div class="kicker">Ashwright</div><h2>You are an ember</h2>' +
      '<p class="lead">You wear a hull of scrap and you carry it down into the Slagfields. When it breaks, you drift home to the forge and whatever you smelted into the ledger stays there.</p>' +
      '<p><b>Cinders</b> bank only at an Ashwalk &mdash; reach one or lose them. <b>Blueprints</b> drop in the deep; you can carry one, and dying carrying one loses it. <b>The Anvil</b> turns carried blueprints into things you keep.</p>' +
      '<p>In the forge, walk to a station and tap it (or press STRIKE). Down the lift, the dungeon is assembled fresh from hand-made rooms every run.</p>' +
      '<div class="btnrow"><button class="btn primary" id="i-go">Wake in the forge</button></div>'
    );
    on('#i-go', () => { G.meta.intro = true; G.saveSoon(); closeSheet(); });
  }

  // ---------------------------------------------------------------- forge hook + HUD tick
  UI.onForge = function () {
    setChrome(); closeSheet();
    if (!G.meta.intro) intro();
  };
  UI.onQuench = function () { setChrome(); UI.toast('Tap ☰ to leave the Quench'); };

  let lastHud = {};
  // explicit HUD updater (called every frame)
  function hud() {
    requestAnimationFrame(hud);
    if (!G.player) return;
    setChrome();
    const run = G.run;
    if (G.mode === 'run' || G.mode === 'quench' || G.mode === 'dying' || G.mode === 'recap' || G.mode === 'ash') {
      if (run) {
        const hp = Math.max(0, run.hp), mx = run.maxhp, pct = Math.max(0, Math.min(1, hp / mx)) * 100;
        if (lastHud.hp !== pct) { lastHud.hp = pct; el.hpfill.style.width = pct + '%'; }
        const ht = Math.ceil(hp) + ' / ' + mx;
        if (lastHud.ht !== ht) { lastHud.ht = ht; el.hptext.textContent = ht; }
        const c = String(run.cindersHeld || 0);
        if (lastHud.c !== c) { lastHud.c = c; el['hud-cinders'].innerHTML = 'Cinders <b>' + c + '</b>'; }
        const sp = String(run.sparks || 0);
        if (lastHud.sp !== sp) { lastHud.sp = sp; el['hud-sparks'].innerHTML = 'Sparks <b>' + sp + '</b>'; }
        const room = G.mode === 'quench' ? ('THE QUENCH &middot; ' + D.enemies[G.quenchId].name.toUpperCase()) : (G.mode === 'ash' && !run.rooms) ? D.stratum : D.stratum + ' &middot; ROOM ' + Math.min(run.roomIdx + 1, run.rooms ? run.rooms.length : 1) + '/' + (run.rooms ? run.rooms.length : 1);
        if (lastHud.room !== room) { lastHud.room = room; el['hud-room'].innerHTML = room; }
        const tm = G.mode === 'quench' ? 'PRACTICE' : U.fmtTime(run.t || 0);
        if (lastHud.tm !== tm) { lastHud.tm = tm; el['hud-time'].textContent = tm; }
        const bp = run.carried || '';
        if (lastHud.bp !== bp) {
          lastHud.bp = bp;
          if (bp) { el['hud-bp'].classList.remove('hide'); el['hud-bp-name'].textContent = G.bpName(bp); }
          else el['hud-bp'].classList.add('hide');
        }
        const ms = (run.masks || []).map(id => D.masks[id].name).join(' · ') || 'no masks';
        if (lastHud.sk !== run.skill + '|' + ms) {
          lastHud.sk = run.skill + '|' + ms;
          el.skillLabel.textContent = D.skills[run.skill].name.split(' ')[0].toUpperCase();
          el['hud-status'].textContent = ms;
          if (el.weaponBtn) el.weaponBtn.textContent = D.weapons[run.weapons[run.curW]].name + (run.weapons.length > 1 ? ' ⇄' : '');
        }
        const cd = run.skillCD > 0 ? Math.ceil(run.skillCD) : 0;
        if (lastHud.cd !== cd) {
          lastHud.cd = cd;
          if (cd) { el.skillcd.classList.add('on'); el.skillcd.textContent = cd; el.btnSkill.classList.add('dim'); }
          else { el.skillcd.classList.remove('on'); el.btnSkill.classList.remove('dim'); }
        }
        // keep weapon label fresh after swaps
        if (el.weaponBtn) { const wl = D.weapons[run.weapons[run.curW]].name + (run.weapons.length > 1 ? ' ⇄' : ''); if (lastHud.wl !== wl) { lastHud.wl = wl; el.weaponBtn.textContent = wl; } }
      }
    }
  }

  // ---------------------------------------------------------------- layout: always sideways.
  // A portrait-locked phone keeps the viewport portrait, so the whole app is rotated 90deg (CSS) and fills the screen.
  UI.rotated = false;
  UI.flipped = false;
  UI.layout = function () {
    const de = document.documentElement;
    const w = de.clientWidth || window.innerWidth, h = de.clientHeight || window.innerHeight;
    const force = h > w * 1.02;
    const flip = force && !!(G.meta && G.meta.flags && G.meta.flags.landFlip);
    UI.rotated = force; UI.flipped = flip;
    document.getElementById('app').classList.toggle('force-land', force);
    document.getElementById('app').classList.toggle('flip', flip);
    el.cv.style.cssText = '';
    el.stickzone.style.top = '0px';
    el.forgehint.style.bottom = ''; el.forgehint.style.top = '';
  };
  UI.onResize = function () { UI.layout(); };

  // pointer client coords -> app coords (undo the 90deg rotation: screen (sx,sy) = (W - y, x))
  UI.pt = function (e) {
    if (!UI.rotated) return { x: e.clientX, y: e.clientY };
    if (UI.flipped) return { x: window.innerWidth - e.clientY, y: e.clientX };
    return { x: e.clientY, y: window.innerWidth - e.clientX };
  };

  // ---------------------------------------------------------------- boot
  function boot() {
    cache();
    // weapon swap chip in the HUD
    const chip = document.createElement('button');
    chip.id = 'weaponBtn'; chip.className = 'pill pill-btn'; chip.textContent = 'Cleaver';
    el.hud.querySelector('.hud-left').appendChild(chip);
    el.weaponBtn = chip;
    chip.addEventListener('click', () => { if (G.mode === 'run' || G.mode === 'quench') G.swapWeapon(); });

    // pointer events
    el.stickzone.addEventListener('pointerdown', stickStart);
    el.stickzone.addEventListener('pointermove', stickMove);
    el.stickzone.addEventListener('pointerup', stickEnd);
    el.stickzone.addEventListener('pointercancel', stickEnd);
    bindButton(el.btnAttack, 'attack');
    bindButton(el.btnRoll, 'roll');
    bindButton(el.btnSkill, 'skill');
    el.btnMenu.addEventListener('click', () => {
      if (sheetLocked()) return; // Ashwalk / recap sheets must be answered, not dismissed
      if (sheetOpen) closeSheet(); else openMenu();
    });
    bindKeyboard();
    // tapping the canvas on the right half can also poke a forge station
    el.cv.addEventListener('pointerdown', e => {
      if (G.mode !== 'forge') return;
      const q = UI.pt(e);
      tapForgeAt(q.x, q.y);
    });
    // kill browser gestures
    ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'dblclick', 'selectstart'].forEach(ev =>
      document.addEventListener(ev, e => e.preventDefault(), { passive: false })
    );
    document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

    window.addEventListener('resize', () => { AW.Game.resize(); });
    window.addEventListener('error', e => UI.reportError(e.error || e.message, 'window'));
    window.addEventListener('unhandledrejection', e => UI.reportError(e.reason, 'promise'));
    window.addEventListener('orientationchange', () => setTimeout(() => AW.Game.resize(), 160));
    window.addEventListener('pageshow', () => setTimeout(() => AW.Game.resize(), 80));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => AW.Game.resize());

    G.init(el.cv);
    UI.onResize();
    // the viewport can still be settling at boot (dvh, rotation lock, standalone launch): re-measure a few times
    [60, 260, 700, 1400].forEach(ms => setTimeout(() => AW.Game.resize(), ms));
    hud();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window.AW);