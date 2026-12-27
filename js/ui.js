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
    ['cv', 'hud', 'hpfill', 'hptext', 'hud-status', 'hud-room', 'hud-time', 'hud-cinders', 'hud-sparks', 'btnMenu', 'hud-bp', 'hud-bp-name', 'bossbar', 'bossname', 'bossfill',
      'forgehint', 'touch', 'stickzone', 'stick', 'sticknub', 'btnAttack', 'btnRoll', 'btnSkill', 'skillLabel', 'skillcd',
      'sheet', 'sheetBody', 'toast', 'rotate', 'title', 't-go'].forEach(id => { el[id] = document.getElementById(id); });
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
    el.touch.classList.toggle('hide', !(m === 'forge' || m === 'run' || m === 'quench' || m === 'ash'));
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
    for (const s of G.forge.stations) {
      if (s.id === 'kiln' && !(G.kilnOpen && G.kilnOpen())) continue; // locked kiln has no pedestal to tap
      if (Math.abs(wx - s.x) < 74) { AW.sfx('ui'); UI.openStation(s.id); return; }
    }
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
  function openSheet(html, st) {
    el.sheetBody.innerHTML = html;
    const inner = el.sheet.querySelector('.sheet-inner');
    inner.className = 'sheet-inner' + (st ? ' st st-' + st : '');
    el.sheet.classList.remove('hide');
    sheetOpen = true;
    if (st) { try { paintThumbs(); } catch (err) { UI.reportError(err, 'thumbs'); } }
    el.sheetBody.scrollTop = 0;
    inner.scrollTop = 0;
  }
  function closeSheet(keepPaused) {
    el.sheet.classList.add('hide');
    sheetOpen = false;
    el.sheet.querySelector('.sheet-inner').className = 'sheet-inner';
    if (!keepPaused && (G.mode === 'run' || G.mode === 'quench' || G.mode === 'forge' || G.mode === 'ash' || G.mode === 'lift')) G.paused = false;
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
    if (G.forge && G.forge.smelt) return; // a blueprint is on the anvil: STRIKE hammers it, nothing opens
    if (id === 'kiln' && !(G.kilnOpen && G.kilnOpen())) return; // kiln opens after the first Ironbound kill
    G.paused = true;
    try {
      if (id === 'lift') return sheetLift();
      if (id === 'anvil') return sheetAnvil();
      if (id === 'ledger') return sheetLedger();
      if (id === 'quench') return sheetQuench();
      if (id === 'embersight') return sheetEmbersight();
      if (id === 'kiln') return sheetKiln();
      G.paused = false; // unknown station: never stay paused with no sheet
    } catch (err) {
      // a sheet that fails to build must not freeze the forge
      G.paused = false; sheetOpen = false; el.sheet.classList.add('hide');
      UI.reportError(err, 'station:' + id);
    }
  };

  // ---- station sheet helpers -------------------------------------------------
  // the five Forge stations are drawn as their own artifacts (a lift panel, a workbench, a journal,
  // a cold tank, a brazier), not as a titled list. Thumbnails are canvases painted after the HTML lands.
  function paintThumbs() {
    const root = el.sheetBody;
    Array.prototype.forEach.call(root.querySelectorAll('canvas[data-gear]'), cv => {
      const ctx = cv.getContext('2d');
      G.drawGear(ctx, cv.getAttribute('data-gear'), cv.width / 2, cv.height / 2, +(cv.getAttribute('data-gs')) || 1.5, cv.getAttribute('data-owned') !== '0');
    });
    Array.prototype.forEach.call(root.querySelectorAll('canvas[data-enemy]'), cv => {
      G.portrait(cv.getAttribute('data-enemy'), cv, {
        state: cv.getAttribute('data-state') || 'chase',
        tint: cv.getAttribute('data-tint') || null,
        glowA: cv.getAttribute('data-glowa') ? +cv.getAttribute('data-glowa') : 0.32
      });
    });
    const rack = root.querySelector('canvas[data-rack]');
    if (rack) G.drawRackStrip(rack);
  }
  // one-line numbers under a gear card, read straight from data.js so they can never drift
  function gearStats(kind, ref) {
    const d = kind === 'weapon' ? D.weapons[ref] : D.skills[ref];
    if (!d) return '';
    if (kind === 'weapon') {
      const c = d.combo[0];
      if (c && c.throw) return (c.throw.type === 'arrow' ? 'loosed' : 'thrown') + ' \u00b7 ' + c.throw.dmg + ' dmg \u00b7 ' + (c.throw.type === 'arrow' ? 'flat and fast' : 'bounces once');
      const dmgs = d.combo.map(x => x.dmg).join('/');
      const reach = d.combo.reduce((m, x) => Math.max(m, x.reach || 0), 0);
      return d.combo.length + ' swing' + (d.combo.length > 1 ? 's' : '') + ' \u00b7 ' + dmgs + ' dmg \u00b7 reach ' + reach;
    }
    let s = 'recharges in ' + d.cd + ' s \u00b7 ' + d.dmg + ' dmg';
    if (d.reach) s += ' \u00b7 reach ' + d.reach;
    else if (d.radius) s += ' \u00b7 radius ' + d.radius;
    else if (d.dist) s += ' \u00b7 ' + d.dist + ' px';
    if (d.dur) s += ' \u00b7 ' + d.dur + ' s';
    return s;
  }
  const TELLNAME = { glint: 'white glint', orb: 'amber orb', ring: 'ground ring' };
  function windup(a) { return a.windup.toFixed(2) + ' s'; }
  // the Quench's one-line read of a creature: only the blows the Ledger has actually written
  function threatLine(def, L) {
    const groups = {};
    let any = 0;
    for (const aid in def.attacks) {
      if (!(L && L.attacks && L.attacks[aid])) continue;
      const a = def.attacks[aid];
      (groups[a.tell] = groups[a.tell] || []).push(a.name + ' ' + windup(a));
      any++;
    }
    if (!any) return '';
    return Object.keys(groups).map(t => TELLNAME[t] + ': ' + groups[t].join(', ')).join(' \u00b7 ');
  }
  // only what the player has actually met is ever counted — never the size of the pool (it will keep growing)
  function bpCounts() {
    let found = 0, smelted = 0, owed = 0, delivering = 0;
    for (const id in D.blueprints) {
      const b = G.meta.blueprints[id];
      if (b.smelted) { smelted++; found++; }
      else if (b.found) { found++; delivering++; }
      else owed++;
    }
    return { found: found, smelted: smelted, owed: owed, delivering: delivering };
  }

  // ---------------------------------------------------------------- The Lift: a cage control panel
  function sheetLift() {
    const m = G.meta;
    const strata = D.strata || [];
    const reach = Math.min(strata.length || 1, Math.max(1, m.depth || 1));
    const pickD = Math.min(reach, Math.max(1, (m.flags && m.flags.startStratum) || 1));
    const startName = strata[pickD - 1] ? (strata[pickD - 1].short || strata[pickD - 1].name) : 'Slagfields';
    const unlocked = G.unlockedGear();
    const ws = unlocked.filter(g => g.kind === 'weapon');
    const ss = unlocked.filter(g => g.kind === 'skill');
    const curW = G.startWeapon && D.weapons[G.startWeapon] ? G.startWeapon : 'cleaver';
    const curS = G.startSkill && D.skills[G.startSkill] ? G.startSkill : 'bellows';
    const pad2 = n => (n < 10 ? '0' + n : '' + n);
    // the floor lamps come from the room count, not a fixed list: Threshold, rooms 1..N (the middle ones are
    // the fights + the Ironbound, in any order), the far Ashwalk. Change ROOM_COUNT and the strip follows.
    const rooms = Math.max(3, D.ROOM_COUNT || 6);
    const lamps = [{ cls: 'on', b: '\u25c6', em: 'Mask' }];
    for (let i = 1; i <= rooms; i++) {
      if (i === 1) lamps.push({ cls: 'in', b: '1', em: 'In' });
      else if (i === rooms) lamps.push({ cls: 'in', b: String(i), em: 'Out' });
      else lamps.push({ cls: 'mid', b: String(i), em: 'Fight' });
    }
    lamps.push({ cls: 'on', b: '\u25c6', em: 'Bank' });
    const lampHtml = lamps.map(l => '<div class="lamp ' + l.cls + '"><i class="bulb"></i><b>' + l.b + '</b><em>' + l.em + '</em></div>').join('');
    const hook = (kind, g, i, attr) => '<button class="hook' + (g.ref === (kind === 'weapon' ? curW : curS) ? ' sel' : '') + '" ' + attr + '="' + g.ref + '">' +
      '<canvas class="hk-ic" data-gear="' + kind + '" data-gs="2.8" width="68" height="68"></canvas>' +
      '<span class="hk-t"><span class="hk-k">' + (kind === 'weapon' ? 'Weapon ' : 'Skill ') + (i + 1) + '</span><span class="hk-n">' + esc(g.name) + '</span><span class="hk-d">' + esc(g.desc) + '</span><span class="hk-s">' + esc(gearStats(kind, g.ref)) + '</span></span></button>';
    const sole = (kind, ref) => {
      const d = kind === 'weapon' ? D.weapons[ref] : D.skills[ref];
      return '<div class="hook static sel"><canvas class="hk-ic" data-gear="' + kind + '" data-gs="2.8" width="68" height="68"></canvas>' +
        '<span class="hk-t"><span class="hk-k">' + (kind === 'weapon' ? 'Weapon' : 'Skill') + ' \u00b7 the only one on the rack</span><span class="hk-n">' + esc(d.name) + '</span><span class="hk-d">' + esc(d.desc) + '</span><span class="hk-s">' + esc(gearStats(kind, ref)) + '</span></span></div>';
    };
    let h = '<div class="stage lift">' +
      '<div class="lift-strip"></div>' +
      '<div class="lift-top">' +
        '<div class="lift-plate"><b>The Lift</b><em>' + esc(startName) + ' descent</em></div>' +
        '<div class="lift-meters">' +
          '<div class="odo"><span>Runs</span><b>' + pad2(m.runs) + '</b></div>' +
          '<div class="odo"><span>Best</span><b>' + (m.bestTime == null ? '--:--' : U.fmtTime(m.bestTime)) + '</b></div>' +
          '<div class="odo"><span>Cinders</span><b>' + pad2(m.cinders) + '</b></div>' +
          '<div class="odo"><span>Heat</span><b>' + m.heat + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="lift-shaft" style="grid-template-columns:repeat(' + lamps.length + ',1fr)">' + lampHtml + '</div>' +
      depthRow(m) +
      heatRow(m, (strata[pickD - 1] && (strata[pickD - 1].short || strata[pickD - 1].name)) ? (strata[pickD - 1].short || strata[pickD - 1].name).toLowerCase() : 'slagfields') +
      '<div class="hooks">' +
        '<div class="hrow"><span class="hlbl">Weapon in hand</span><div class="hscroll">' + (ws.length > 1 ? ws.map((g, i) => hook('weapon', g, i, 'data-startw')).join('') : sole('weapon', curW)) + '</div></div>' +
        '<div class="hrow"><span class="hlbl">Skill in hand</span><div class="hscroll">' + (ss.length > 1 ? ss.map((g, i) => hook('skill', g, i, 'data-starts')).join('') : sole('skill', curS)) + '</div></div>' +
      '</div>' +
      '<div class="lift-bar"><button class="lever" id="s-descend"><i class="lv-arm"></i><span>Pull the lever &middot; Descend</span></button><button class="btn ghost" id="s-back">Step back</button></div>' +
      '</div>';
    openSheet(h, 'lift');
    onAll('[data-startw]', (e, n) => { G.startWeapon = n.getAttribute('data-startw'); G.meta.flags.startWeapon = G.startWeapon; G.saveSoon(); AW.sfx('ui'); sheetLift(); });
    onAll('[data-starts]', (e, n) => { G.startSkill = n.getAttribute('data-starts'); G.meta.flags.startSkill = G.startSkill; G.saveSoon(); AW.sfx('ui'); sheetLift(); });
    const stepHeat = d => { const m2 = G.meta, v = Math.min(m2.heatMax || 0, Math.max(0, (m2.heat || 0) + d)); if (v !== m2.heat) { m2.heat = v; G.saveSoon(); AW.sfx('ui'); sheetLift(); } };
    on('#h-down', () => stepHeat(-1)); on('#h-up', () => stepHeat(1));
    onAll('[data-heat]', (e, n) => { const v = +n.getAttribute('data-heat'); if (v >= 0 && v <= (G.meta.heatMax || 0)) { G.meta.heat = v; G.saveSoon(); AW.sfx('ui'); sheetLift(); } });
    onAll('[data-depth]', (e, n) => { const v = +n.getAttribute('data-depth'); if (v >= 1 && v <= (G.meta.depth || 1)) { G.meta.flags.startStratum = v; G.saveSoon(); AW.sfx('ui'); sheetLift(); } });
    on('#s-descend', () => { closeSheet(true); G.descend(); });
    on('#s-back', () => closeSheet());
  }

  // 0.3 Depth: which stratum the Lift drops into. Strata deeper than meta.depth read as chained (no numbers anywhere)
  function depthRow(m) {
    const S = D.strata || [];
    if (S.length < 2) return '';
    const reach = Math.min(S.length, Math.max(1, m.depth || 1));
    const sel = Math.min(reach, Math.max(1, (m.flags && m.flags.startStratum) || 1));
    let picks = '';
    S.forEach((s, i) => {
      const open = i < reach;
      picks += open
        ? '<button class="dpick' + (i + 1 === sel ? ' on' : '') + '" data-depth="' + (i + 1) + '">' + esc(s.short || s.name) + '</button>'
        : '<span class="dpick locked" aria-label="sealed">chained</span>';
    });
    const note = (reach === 1 || sel > 1) ? 'A fork picks the way.' : 'A fork picks the way; deeper is open.';
    return '<div class="heatrow depthrow"><span class="hlbl">Depth</span><div class="dpicks">' + picks + '</div>' +
      (note ? '<span class="heatnote">' + note + '</span>' : '') + '</div>';
  }

  // 0.2 Heat: the difficulty you choose to carry down (pips up to what a Coal has opened)
  function heatRow(m, floorName) {
    const hMax = D.HEAT.max, unlocked = Math.min(hMax, m.heatMax || 0), sel = Math.min(unlocked, Math.max(0, m.heat || 0));
    let pips = '';
    for (let i = 0; i < hMax; i++) {
      const on = i < sel, open = i < unlocked;
      pips += '<button class="hpip' + (on ? ' on' : '') + (open ? '' : ' locked') + '" data-heat="' + (i + 1) + '"' + (open ? '' : ' disabled') + ' aria-label="Heat ' + (i + 1) + '"></button>';
    }
    const parts = [];
    if (sel > 0) {
      parts.push('+' + Math.round(D.HEAT.dmg * sel * 100) + '% enemy damage');
      if (D.HEAT.cinder[sel] > 1) parts.push('cinders \u00d7' + D.HEAT.cinder[sel]);
      // 0.3: the mid-run Ashwalk mends here, so Heat's mend cost is finally felt
      parts.push('Ashwalks mend ' + Math.round(D.HEAT.mend * sel * 100) + '% less');
    }
    const note = parts.length ? parts.join(' &middot; ') : (unlocked === 0 ? 'Beat the Ironbound at your highest Heat for a Coal.' : 'No Heat: ' + (floorName || 'this floor') + ' at its own temperature.');
    return '<div class="heatrow"><span class="hlbl">Heat</span><div class="hpips">' + pips + '</div>' +
      (unlocked > 0 ? '<button class="btn sm heatb" id="h-down"' + (sel <= 0 ? ' disabled' : '') + '>&minus;</button><button class="btn sm heatb" id="h-up"' + (sel >= unlocked ? ' disabled' : '') + '>+</button>' : '') +
      '<span class="heatnote">' + note + '</span></div>';
  }

  // ---------------------------------------------------------------- The Kiln: temper the forge
  function sheetKiln() {
    const m = G.meta, t = m.kiln || 0, cost = G.kilnCost(), odds = t ? D.KILN.odds[t - 1] : 0;
    const next = (cost != null && t < D.KILN.odds.length) ? D.KILN.odds[t] : null;
    const pct = v => Math.round(v * 100) + '%';
    let pips = '';
    for (let i = 0; i < D.KILN.costs.length; i++) pips += '<i class="' + (i < t ? 'lit' : '') + '"></i>';
    const h = '<div class="stage kiln">' +
      '<div class="k-head"><b>The Kiln</b><em>' + (t ? 'tier ' + t + ' &mdash; the forge runs hot' : 'the forge fire, banked high') + '</em></div>' +
      '<div class="k-body">' +
        '<div class="k-oven"><div class="k-dome"><div class="k-mouth"><i></i><i></i><i></i></div></div><div class="k-pips">' + pips + '</div></div>' +
        '<div class="k-txt">' +
          '<span class="k-line">' + (odds > 0 ? 'Gear offered to you comes out <b>tempered ' + pct(odds) + '</b> of the time.' : 'A cold forge tempers nothing it offers you.') + '</span>' +
          '<p class="k-desc">A tempered weapon deals <b>+' + Math.round(D.KILN.temprice * 100) + '%</b> damage for the whole run; a tempered boon gives twice as much. Chests, vaults and shrines all draw from the same fire.</p>' +
          '<span class="k-next">' + (cost == null ? 'It is as hot as it will go.' : (next != null ? 'The next stoke makes it <b>tempered ' + pct(next) + '</b>.' : '')) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="k-foot"><span class="k-cin">Cinders <b>' + m.cinders + '</b></span><span class="e-btns">' +
        (cost != null ? '<button class="btn ' + (m.cinders >= cost ? 'primary' : '') + ' sm" id="s-stoke">' + (m.cinders >= cost ? 'Stoke the fire &middot; ' + cost : cost + ' cinders to stoke') + '</button>' : '') +
        '<button class="btn ghost" id="s-back">Step back</button></span></div></div>';
    openSheet(h, 'kiln');
    on('#s-stoke', () => { if (G.kilnTemper()) sheetKiln(); });
    on('#s-back', () => closeSheet());
  }

  // ---------------------------------------------------------------- The Anvil: the workbench
  function sheetAnvil() {
    const m = G.meta;
    const ids = Object.keys(D.blueprints);
    const delivered = ids.filter(id => m.blueprints[id].found && !m.blueprints[id].smelted);
    const smelted = ids.filter(id => m.blueprints[id].smelted);
    const c = bpCounts(), ri = G.rackInfo();
    let h = '<div class="stage anvil">' +
      '<div class="bench-rack"><canvas data-rack width="1440" height="80"></canvas></div>' +
      '<div class="bench-head"><div class="bench-sign"><b>The Anvil</b><em>what you carried out</em></div>' +
        '<div class="bench-meta"><span class="rack-count">On the rack <b>' + ri.owned + '</b>' + (delivered.length ? ' &middot; ' + delivered.length + ' paper' + (delivered.length > 1 ? 's' : '') + ' on the bench' : '') + '</span>' +
        '<div class="heap">Cinders <b>' + m.cinders + '</b></div></div></div>' +
      '<div class="bench">';
    if (delivered.length) {
      h += '<div class="papers">';
      delivered.forEach((id, i) => {
        const b = D.blueprints[id], can = m.cinders >= b.cost, short = b.cost - m.cinders;
        h += '<div class="paper' + (i % 2 ? ' alt' : '') + '">' +
          '<canvas class="p-seal" data-gear="' + b.kind + '" data-gs="3" width="80" height="80"></canvas>' +
          '<div class="p-txt"><span class="p-kind">' + G.bpKindLabel(id) + ' blueprint</span><span class="p-name">' + esc(G.bpName(id)) + '</span><span class="p-desc">' + esc(G.bpDesc(id)) + '</span></div>' +
          (can ? '<button class="stamp" data-lay="' + id + '">Lay on the anvil &middot; ' + b.cost + '</button>'
               : '<span class="stamp short">' + short + ' more cinder' + (short > 1 ? 's' : '') + ' needed</span>') +
          '</div>';
      });
      h += '</div>';
    } else {
      h += '<div class="bench-empty"><span>The bench is clear.</span><em>Blueprints drop in the deep &mdash; carry one out to an Ashwalk to the far side and it will be lying here when you get home.</em></div>';
    }
    h += '</div>';
    const kept = [['Weapons', ri.byKind.weapon], ['Skills', ri.byKind.skill], ['Masks', ri.byKind.mask]].filter(p => p[1].length);
    if (kept.length) {
      h += '<div class="hung">' + kept.map(p => '<div><b>' + p[0] + '</b> ' + esc(p[1].join(' \u00b7 ')) + '</div>').join('') + '</div>';
    }
    h += '<div class="bench-foot"><span>' + (c.owed ? 'More still out in the deep.' : 'Every blueprint is smelted and hung.') + '</span>' +
      '<button class="btn ghost" id="s-back">Step back from the bench</button></div></div>';
    openSheet(h, 'anvil');
    onAll('[data-lay]', (e, n) => {
      const id = n.getAttribute('data-lay');
      if (G.layOnAnvil(id)) closeSheet();
    });
    on('#s-back', () => closeSheet());
  }

  // ---------------------------------------------------------------- The Ledger: an open journal
  let ledgerSel = null;
  function sheetLedger(sel) {
    const m = G.meta;
    const types = Object.keys(D.enemies);
    const seen = types.filter(t => m.ledger[t] && m.ledger[t].seen);
    if (sel && m.ledger[sel] && m.ledger[sel].seen) ledgerSel = sel;
    if (!ledgerSel || !m.ledger[ledgerSel] || !m.ledger[ledgerSel].seen) ledgerSel = seen[0] || null;
    let blowsSeen = 0, kills = 0, unwritten = false;
    types.forEach(t => {
      const def = D.enemies[t], L = m.ledger[t];
      if (L && L.seen) { kills += L.killed || 0; for (const a in def.attacks) if (L.attacks && L.attacks[a]) blowsSeen++; }
      else unwritten = true;
    });
    // tiles exist only for creatures that have been met; anything still out there is one unnamed page
    let tiles = '';
    for (const t of types) {
      const def = D.enemies[t], L = m.ledger[t];
      if (!L || !L.seen) continue;
      tiles += '<button class="etile' + (t === ledgerSel ? ' sel' : '') + '" data-entry="' + t + '">' +
        '<canvas data-enemy="' + t + '" data-glowa="0.3" width="300" height="208"></canvas>' +
        '<span class="et-n">' + esc(def.name) + '</span><span class="et-k">killed ' + (L.killed || 0) + '</span></button>';
    }
    if (unwritten) tiles += '<div class="etile unknown"><span class="et-q">?</span><span class="et-n">not yet written</span></div>';
    let page;
    if (ledgerSel) {
      const def = D.enemies[ledgerSel], L = m.ledger[ledgerSel];
      let hits = '';
      for (const aid in def.attacks) {
        const a = def.attacks[aid];
        if (L.attacks && L.attacks[aid]) hits += '<div class="ink-hit"><i>' + esc(a.name) + '</i><span>' + esc(TELLS[a.tell] || '') + '</span><b>' + windup(a) + '</b></div>';
        else hits += '<div class="ink-hit unk"><i>? ? ?</i><span>not yet seen</span></div>';
      }
      page = '<canvas class="page-pic" data-enemy="' + ledgerSel + '" data-glowa="0.34" width="480" height="300"></canvas>' +
        '<div class="ink-name">' + esc(def.name) + (def.boss ? ' <em>boss</em>' : def.elite ? ' <em>elite</em>' : '') + '</div>' +
        '<div class="ink-meta">killed ' + (L.killed || 0) + ' &middot; put you out ' + (L.deaths || 0) + ' time' + ((L.deaths || 0) === 1 ? '' : 's') + ' &middot; drilled ' + (L.drills || 0) + '\u00d7</div>' +
        '<div class="ink-lore">' + esc(def.lore) + '</div>' + hits;
    } else {
      page = '<div class="ink-blank"><b>The pages are blank.</b><span>What walks down there has not shown a first blow yet. What a thing does is written here the first time you watch it wind up.</span></div>';
    }
    const h = '<div class="stage ledger"><div class="book">' +
      '<div class="page left"><div class="ink-title">The Ledger</div><div class="ink-sub">What the fire remembers</div>' +
      '<div class="ink-stats"><span>Pages written <b>' + seen.length + '</b></span><span>Kills <b>' + kills + '</b></span><span>Blows witnessed <b>' + blowsSeen + '</b></span><span>Put out <b>' + (m.deaths || 0) + '</b></span></div>' +
      '<div class="tile-grid">' + tiles + '</div></div>' +
      '<div class="spine"></div>' +
      '<div class="page right">' + page + '</div></div>' +
      '<div class="book-foot"><button class="btn ghost" id="s-back">Close the book</button></div></div>';
    openSheet(h, 'ledger');
    onAll('[data-entry]', (e, n) => { AW.sfx('ui'); sheetLedger(n.getAttribute('data-entry')); });
    on('#s-back', () => closeSheet());
  }

  // ---------------------------------------------------------------- The Quench: a cold tank
  let quenchSel = null;
  function sheetQuench(sel) {
    const m = G.meta;
    const killed = Object.keys(D.enemies).filter(t => m.ledger[t] && m.ledger[t].killed > 0);
    // anything you have put out can be drilled — elites and the boss included (the recap already offers it,
    // and the tank is where an elite's or the boss's wind-ups are meant to be learned)
    const drillable = killed;
    if (sel && drillable.indexOf(sel) >= 0) quenchSel = sel;
    if (quenchSel && drillable.indexOf(quenchSel) < 0) quenchSel = null;
    if (!quenchSel) quenchSel = drillable[0] || null;
    let h = '<div class="stage quench"><div class="q-head"><b>The Quench</b><em>a cold tank &middot; nothing at stake</em></div>';
    if (quenchSel) {
      const def = D.enemies[quenchSel], L = m.ledger[quenchSel];
      const threat = threatLine(def, L);
      h += '<div class="q-body"><div class="q-tank">' +
          '<div class="q-water"></div>' +
          '<div class="q-line-w"></div>' +
          '<canvas class="q-spec" data-enemy="' + quenchSel + '" data-tint="rgba(64,150,160,.16)" data-glowa="0.34" width="520" height="380"></canvas>' +
          '<i class="q-bub b1"></i><i class="q-bub b2"></i><i class="q-bub b3"></i><i class="q-bub b4"></i>' +
          '<div class="q-glass"></div><div class="q-label">' + esc(def.name) + '</div></div>' +
        '<div class="q-panel">' +
          '<div class="q-line">killed ' + (L.killed || 0) + ' &middot; put you out ' + (L.deaths || 0) + ' time' + ((L.deaths || 0) === 1 ? '' : 's') + ' &middot; drilled ' + (L.drills || 0) + '\u00d7</div>' +
          '<div class="q-tells">' + (threat ? esc(threat) : 'No blow written in the Ledger yet &mdash; go one round and watch the wind-up.') + '</div>' +
          '<button class="valve" data-drill="' + quenchSel + '"><i class="wheel"></i><span>Release it</span></button>' +
          '<p class="q-note">Nothing is lost in here. It cannot bank you anything, and it cannot take anything.</p>' +
        '</div></div>';
    } else {
      h += '<div class="q-empty"><div class="q-tank cold"></div><p>The tank is cold. Nothing has died to you yet &mdash; go down, kill something, and it will be waiting in the water when you come back.</p></div>';
    }
    if (killed.length) {
      h += '<div class="q-tags">';
      for (const t of killed) {
        const def = D.enemies[t];
        h += '<button class="q-tag' + (t === quenchSel ? ' sel' : '') + (def.elite ? ' heavy' : '') + '" data-spec="' + t + '">' + esc(def.name) + (def.elite ? '<em>' + (def.boss ? 'boss' : 'elite') + '</em>' : '') + '</button>';
      }
      h += '</div>';
    }
    h += '<div class="q-foot"><button class="btn ghost" id="s-back">Leave the tank</button></div></div>';
    openSheet(h, 'quench');
    onAll('[data-spec]', (e, n) => { AW.sfx('ui'); sheetQuench(n.getAttribute('data-spec')); });
    onAll('[data-drill]', (e, n) => { const t = n.getAttribute('data-drill'); closeSheet(true); G.startQuench(t); });
    on('#s-back', () => closeSheet());
  }

  // ---------------------------------------------------------------- The Ember-Sight: the brazier
  // No totals, ever: the brazier shows debts, not a checklist. Its sight grows with the Ledger —
  // it shows one debt while the fire is still learning, two once half the creatures are written,
  // three once all of them are — and it can only name a carrier it has actually met.
  function emberSight() {
    const m = G.meta;
    const types = Object.keys(D.enemies);
    const pages = types.filter(t => m.ledger[t] && m.ledger[t].seen).length;
    const frac = types.length ? pages / types.length : 1;
    const tier = frac >= 1 ? 3 : frac >= 0.5 ? 2 : 1;
    return { tier: tier, pages: pages, types: types };
  }
  function carrierLine(id, tier) {
    const b = D.blueprints[id];
    if (tier >= 2) {
      const met = (b.carriers || []).filter(c => G.meta.ledger[c] && G.meta.ledger[c].seen);
      if (met.length) {
        const d = D.enemies[met[0]];
        return 'Carried by ' + (d.elite ? '' : 'a ') + d.name + '.';
      }
    }
    return 'Something down there is carrying it &mdash; the fire cannot say what yet.';
  }
  function sheetEmbersight() {
    const m = G.meta;
    const owed = Object.keys(D.blueprints).filter(id => !m.blueprints[id].found && !m.blueprints[id].smelted);
    const es = emberSight();
    const nShow = owed.length ? Math.min(es.tier, owed.length) : 0;
    const sub = !owed.length ? 'nothing is owed'
      : es.tier === 3 ? 'the fire sees all of this place'
      : es.tier === 2 ? 'the fire sees more than it did'
      : 'the fire is still learning';
    let h = '<div class="stage ember">' +
      '<div class="e-head"><b>The Ember-Sight</b><em>' + sub + '</em></div>' +
      '<div class="e-body"><div class="brazier"><div class="flames"><i></i><i></i><i></i></div><div class="bowl"></div><div class="stem"></div><div class="base"></div></div><div class="visions"><div class="smoke"><i></i><i></i><i></i></div>';
    if (!owed.length) {
      h += '<div class="vision"><div class="v-txt"><span class="v-name">Nothing is owed</span><span class="v-desc">Every blueprint has been smelted and hung. The brazier burns down to coals.</span></div></div>';
    } else {
      const show = U.shuffle(Math.random, owed).slice(0, nShow);
      for (const id of show) {
        const b = D.blueprints[id];
        h += '<div class="vision"><canvas class="v-seal" data-gear="' + b.kind + '" data-gs="3" width="80" height="80"></canvas>' +
          '<div class="v-txt"><span class="v-kind">' + G.bpKindLabel(id) + ' blueprint</span><span class="v-name">' + esc(G.bpName(id)) + '</span>' +
          '<span class="v-desc">' + esc(G.bpDesc(id)) + '</span>' +
          '<span class="v-meta">' + carrierLine(id, es.tier) + ' &middot; ' + b.cost + ' cinders to smelt</span></div></div>';
      }
    }
    const hint = !owed.length ? ''
      : es.tier === 3 ? 'Three debts at a time. The rest change when you look away.'
      : 'More when the fire has learned more &mdash; every page the Ledger writes widens its sight.';
    h += '</div></div><div class="e-foot">' +
      '<span class="e-hint">' + hint + '</span>' +
      '<span class="e-btns">' + (owed.length > 1 ? '<button class="btn sm" id="s-look">Turn the brazier</button>' : '') + '<button class="btn ghost" id="s-back">Step back</button></span></div></div>';
    openSheet(h, 'embersight');
    on('#s-look', () => { AW.sfx('ui'); sheetEmbersight(); });
    on('#s-back', () => closeSheet());
  }

  // if a required sheet fails to build, show the error and one button that keeps the game moving
  function fallbackSheet(where, err, next) {
    UI.reportError(err, where);
    UI.closeSheet(true);
    openSheet('<div class="kicker">Ashwright</div><h2>Something broke</h2>' +
      '<p class="lead">' + esc(String((err && err.message) || err)) + '</p>' +
      '<div class="btnrow sticky"><button class="btn primary" id="s-fb">Continue</button></div>');
    on('#s-fb', () => { closeSheet(true); if (next) next(); });
  }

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
    // the run's clock is per stratum (Swift bell / bestTime reset going deeper), so say which floor this was
    const fdef = (info.depth != null && D.strata) ? D.strata[info.depth] : null;
    h += '<div class="sum"><span>Time <b>' + U.fmtTime(info.time) + '</b></span>' +
      (fdef ? '<span>Floor <b>' + esc(fdef.short || fdef.name) + '</b></span>' : '') +
      '<span>Rooms <b>' + info.room + '/' + info.rooms + '</b></span><span>Kills <b>' + info.kills + '</b></span></div>';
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
  // sheets in these modes are the only way forward (recap, death); never drop or cover them
  function sheetLocked() { return G.mode === 'recap' || G.mode === 'dying'; }
  function openMenu() {
    if (sheetLocked()) return;
    G.paused = true; abandonArmed = false; wipeArmed = false;
    try { drawMenu(); } catch (err) { G.paused = false; UI.reportError(err, 'menu'); }
  }
  function drawMenu() {
    const inRun = !!G.run && !G.run.quench;
    let h = '<div class="kicker">Ashwright ' + esc(D.version) + '</div><h2>Menu</h2>' +
      '<p class="lead">Left thumb: move (push up to hop, pull down to drop through). Right thumb: STRIKE, ROLL, SKILL. Keys: A/D move, W or Space jump, J strike, K roll, L skill, E use.</p>' +
      '<div class="row"><div><div class="rt">Sound</div><div class="rs">Synthesised, no assets.</div></div><button class="btn sm" id="m-sound">' + (AW.Snd.on ? 'On' : 'Off') + '</button></div>' +
      '<div class="row"><div><div class="rt">Frame rate</div><div class="rs">Live reading &mdash; close and reopen this menu to read it again.</div></div><span class="btn sm" style="pointer-events:none">' + (G.fps ? Math.round(G.fps) + ' fps &middot; ' + (G.frameMs || 0).toFixed(1) + ' ms' : '&mdash;') + '</span></div>' +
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

  // ---------------------------------------------------------------- title screen
  // Once per page load: the logo sits over the forge until you wake it. First boot still gets the intro sheet after.
  function showTitle() {
    const t = el.title; if (!t) { if (!G.meta.intro) intro(); return; }
    UI._titleShown = true;
    G.paused = true;
    t.classList.remove('hide');
    const wake = () => {
      if (t.classList.contains('hide')) return;
      t.classList.add('hide');
      G.paused = false;
      if (!G.meta.intro) intro(); else closeSheet(true);
      AW.sfx && AW.sfx('ui');
    };
    el['t-go'].addEventListener('click', wake);
    t.addEventListener('pointerdown', wake);
    UI.wakeTitle = wake;
  }

  // ---------------------------------------------------------------- intro
  function intro() {
    G.paused = true;
    openSheet(
      '<div class="kicker">Ashwright</div><h2>You are an ember</h2>' +
      '<p class="lead">You wear a hull of scrap and you carry it down into the Slagfields. When it breaks, you drift home to the forge and whatever you smelted into the ledger stays there.</p>' +
      '<p><b>Cinders</b> bank only at an Ashwalk &mdash; reach one or lose them. <b>Blueprints</b> drop in the deep; carry them out to an Ashwalk or they die with the hull. <b>The Anvil</b> turns carried blueprints into things you keep.</p>' +
      '<p>In the forge, walk to a station and tap it (or press STRIKE): the rack on the wall is what you keep, the heap by the furnace is what you have banked. Lay a blueprint on the anvil and hammer it.</p>' +
      '<div class="btnrow"><button class="btn primary" id="i-go">Wake in the forge</button></div>'
    );
    on('#i-go', () => { G.meta.intro = true; G.saveSoon(); closeSheet(); });
  }

  // ---------------------------------------------------------------- forge hook + HUD tick
  UI.onForge = function () {
    setChrome(); closeSheet();
    if (!UI._titleShown) return showTitle();   // boot only: title screen, then the intro sheet on a first run
    if (!G.meta.intro) intro();
  };
  UI.onQuench = function () { setChrome(); UI.toast('Tap ☰ to leave the Quench'); };

  let lastHud = {};
  // the weapon chip reads the hull while you are wearing one
  function weaponLabel(run) {
    if (run.hull && D.hulls && D.hulls[run.hull]) return D.hulls[run.hull].name;
    return D.weapons[run.weapons[run.curW]].name + (run.weapons.length > 1 ? ' ⇄' : '');
  }
  // explicit HUD updater (called every frame)
  function hud() {
    requestAnimationFrame(hud);
    if (!G.player) return;
    setChrome();
    if (G.mode === 'forge') {
      // the bottom hint names the station you are standing at (and the hammer, while a blueprint is on the anvil)
      const near = G.forge && G.forge.near;
      const fh = G.forge && G.forge.smelt ? 'STRIKE to hammer \u00b7 ROLL puts it back'
        : near ? D.stations[near.id].name + ' \u2014 tap it or STRIKE'
        : 'Walk to a station \u2014 tap it or press STRIKE';
      if (lastHud.fh !== fh) { lastHud.fh = fh; el.forgehint.textContent = fh; }
    }
    const run = G.run;
    if (G.mode === 'run' || G.mode === 'quench' || G.mode === 'dying' || G.mode === 'recap' || G.mode === 'ash') {
      if (run) {
        const hp = Math.max(0, run.hp), mx = run.maxhp, pct = Math.max(0, Math.min(1, hp / mx)) * 100;
        if (lastHud.hp !== pct) { lastHud.hp = pct; el.hpfill.style.width = pct + '%'; }
        const ht = Math.ceil(hp) + ' / ' + mx;
        if (lastHud.ht !== ht) { lastHud.ht = ht; el.hptext.textContent = ht; }
        const c = String((G.mode === 'ash' && !(G.ash && G.ash.phase === 'between')) ? (G.meta.cinders || 0) : (run.cindersHeld || 0));
        if (lastHud.c !== c) { lastHud.c = c; el['hud-cinders'].innerHTML = 'Cinders <b>' + c + '</b>'; }
        const sp = String(run.sparks || 0);
        if (lastHud.sp !== sp) { lastHud.sp = sp; el['hud-sparks'].innerHTML = 'Sparks <b>' + sp + '</b>'; }
        const sdef = (D.strata && D.strata.length) ? D.strata[Math.max(0, Math.min(D.strata.length - 1, run.depth || 0))] : null;
        const sname = sdef ? sdef.name : 'THE SLAGFIELDS';
        const colNo = (G.room && G.room.col != null) ? G.room.col + 1 : run.roomIdx + 1;
        const room = G.mode === 'quench' ? ('THE QUENCH &middot; ' + D.enemies[G.quenchId].name.toUpperCase())
          : G.mode === 'ash' ? ((G.ash && G.ash.phase === 'entry') ? 'THE THRESHOLD' : 'THE ASHWALK')
          : sname + ' &middot; ROOM ' + Math.min(colNo, run.roomTotal || (D.ROOM_COUNT || 6)) + '/' + (run.roomTotal || (D.ROOM_COUNT || 6));
        if (lastHud.room !== room) { lastHud.room = room; el['hud-room'].innerHTML = room; }
        const tm = G.mode === 'quench' ? 'PRACTICE' : U.fmtTime(run.t || 0);
        if (lastHud.tm !== tm) { lastHud.tm = tm; el['hud-time'].textContent = tm; }
        const bp = run.carried || '';
        if (lastHud.bp !== bp) {
          lastHud.bp = bp;
          if (bp) { el['hud-bp'].classList.remove('hide'); el['hud-bp-name'].textContent = G.bpName(bp); }
          else el['hud-bp'].classList.add('hide');
        }
        // masks worn: one small painted mask-chip each (same icon as the rack), plain line when empty
        const mk = (run.masks || []).join('|');
        if (lastHud.masks !== mk) {
          lastHud.masks = mk;
          const st = el['hud-status'];
          st.innerHTML = '';
          if (!run.masks || !run.masks.length) { st.classList.remove('chips'); st.textContent = 'no masks'; }
          else {
            st.classList.add('chips');
            run.masks.forEach(id => {
              const c = document.createElement('canvas'); c.width = 40; c.height = 40; c.className = 'mchip';
              c.title = D.masks[id].name; st.appendChild(c);
              G.drawGear(c.getContext('2d'), 'mask', 20, 20, 1.6, true);
            });
          }
        }
        const ms = (run.masks || []).map(id => D.masks[id].name).join(' · ') || 'no masks';
        if (lastHud.sk !== run.skill + '|' + ms) {
          lastHud.sk = run.skill + '|' + ms;
          el.skillLabel.textContent = D.skills[run.skill].name.split(' ')[0].toUpperCase();
          if (el.weaponBtn) el.weaponBtn.textContent = weaponLabel(run);
        }
        const cd = run.skillCD > 0 ? Math.ceil(run.skillCD) : 0;
        if (lastHud.cd !== cd) {
          lastHud.cd = cd;
          if (cd) { el.skillcd.classList.add('on'); el.skillcd.textContent = cd; el.btnSkill.classList.add('dim'); }
          else { el.skillcd.classList.remove('on'); el.btnSkill.classList.remove('dim'); }
        }
        // keep weapon label fresh after swaps
        if (el.weaponBtn) { const wl = weaponLabel(run); if (lastHud.wl !== wl) { lastHud.wl = wl; el.weaponBtn.textContent = wl; } }
      }
    }
    // 0.3 C4: the boss bar, a DOM pill under the HUD row (name + hp)
    if (el.bossbar) {
      const boss = (G.mode === 'run' || G.mode === 'dying') ? G.enemies.find(e => e.def && e.def.boss && e.state !== 'dead' && e.hp > 0) : null;
      const show = !!boss;
      if (lastHud.bossShow !== show) { lastHud.bossShow = show; el.bossbar.classList.toggle('hide', !show); }
      if (boss) {
        const nm = boss.def.name.toUpperCase();
        if (lastHud.bossName !== nm) { lastHud.bossName = nm; el.bossname.textContent = nm; }
        const bpct = Math.max(0, Math.min(100, (boss.hp / boss.maxhp) * 100));
        const bq = Math.round(bpct * 10) / 10;
        if (lastHud.bossHp !== bq) { lastHud.bossHp = bq; el.bossfill.style.width = bq + '%'; }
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