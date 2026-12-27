/* Ashwright core: rng, utils, save, sound, input */
window.AW = window.AW || {};
(function (AW) {
  'use strict';
  const U = AW.U = {};
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  U.aabb = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  U.pad = n => (n < 10 ? '0' + n : '' + n);
  U.fmtTime = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + U.pad(s % 60); };
  U.esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // seeded rng
  U.hashStr = str => { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  U.mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  U.rngFrom = seed => U.mulberry(typeof seed === 'string' ? U.hashStr(seed) : (seed >>> 0));
  U.pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  U.shuffle = (rng, arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  U.newSeed = () => (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;

  // ---------------- save ----------------
  const KEY = 'ashwright_save_v1';
  AW.META_KEY = KEY;
  AW.defaultMeta = function () {
    const bp = {};
    Object.keys(AW.DATA.blueprints).forEach(id => { bp[id] = { found: false, smelted: false }; });
    return {
      v: 1, cinders: 0, totalCinders: 0, runs: 0, deaths: 0, clears: 0,
      bestTime: null, heat: 0, heatMax: 0, kiln: 0, intro: false, depth: 1, // depth = deepest stratum the Lift can reach (1-based)
      ledger: {},           // enemyId -> {seen, killed, deaths, attacks:{id:true}, lastKillerAttack}
      blueprints: bp,
      stats: { kills: 0, vaultsSwift: 0, vaultsUnbroken: 0, blueprintsDelivered: 0 },
      sound: false,
      flags: {}
    };
  };
  AW.loadMeta = function () {
    try {
      const raw = localStorage.getItem(KEY);
      const d = AW.defaultMeta();
      if (!raw) return d;
      const m = JSON.parse(raw) || {};
      const out = Object.assign({}, d, m);
      // merge (not replace) the per-id maps so a save made by an older build picks up every blueprint
      // a newer build added — otherwise the Anvil / Lift / Threshold throw on the missing ids
      const bp = Object.assign({}, d.blueprints);
      const saved = m.blueprints || {};
      for (const id in saved) bp[id] = Object.assign({ found: false, smelted: false }, saved[id] || {});
      out.blueprints = bp;
      out.stats = Object.assign({}, d.stats, m.stats || {});
      out.ledger = m.ledger || {};
      out.flags = Object.assign({}, m.flags || {});
      // depth is clamped to the strata this build actually has (an old save has none: 1)
      const nStrata = (AW.DATA && AW.DATA.strata && AW.DATA.strata.length) || 1;
      out.depth = Math.max(1, Math.min(nStrata, m.depth || 1));
      if (out.flags.startStratum) out.flags.startStratum = Math.max(1, Math.min(out.depth, out.flags.startStratum));
      return out;
    } catch (e) { return AW.defaultMeta(); }
  };
  AW.saveMeta = function (m) {
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* private mode */ }
  };
  AW.wipeSave = function () { try { localStorage.removeItem(KEY); } catch (e) {} };

  // ---------------- sound (all synthesised, no assets) ----------------
  const Snd = AW.Snd = {
    ctx: null, master: null, on: false,
    ensure() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    },
    setOn(v) {
      this.on = !!v;
      if (this.on) { this.ensure(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
    },
    tone(freq, dur, type, vol, slideTo, delay) {
      if (!this.on || !this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
    },
    noise(dur, vol, freq, q, delay) {
      if (!this.on || !this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900; f.Q.value = q || 0.9;
      const g = this.ctx.createGain(); g.gain.value = vol || 0.2;
      src.connect(f); f.connect(g); g.connect(this.master); src.start(t0);
    }
  };
  AW.sfx = function (name) {
    const s = Snd; if (!s.on) return;
    switch (name) {
      case 'swing': s.noise(0.09, 0.10, 1500, 1.2); break;
      case 'hit': s.noise(0.08, 0.34, 700, 0.7); s.tone(150, 0.10, 'sine', 0.30, 60); break;
      case 'crit': s.noise(0.10, 0.40, 900, 0.7); s.tone(220, 0.14, 'square', 0.16, 80); s.tone(880, 0.07, 'triangle', 0.12, 1320, 0.02); break;
      case 'hurt': s.tone(240, 0.16, 'sawtooth', 0.20, 90); s.noise(0.12, 0.22, 400, 0.8); break;
      case 'roll': s.noise(0.16, 0.14, 600, 0.5); break;
      case 'jump': s.tone(260, 0.10, 'triangle', 0.10, 420); break;
      case 'die': s.tone(180, 0.5, 'sawtooth', 0.22, 40); s.noise(0.4, 0.2, 300, 0.5); break;
      case 'ecoil': s.tone(160, 0.45, 'sine', 0.1, 60); break;
      case 'spark': s.tone(1100, 0.05, 'triangle', 0.08, 1500); break;
      case 'cinder': s.tone(700, 0.08, 'triangle', 0.13, 1050); s.tone(1050, 0.09, 'sine', 0.08, 1400, 0.05); break;
      case 'bp': s.tone(520, 0.1, 'triangle', 0.14, 780); s.tone(780, 0.14, 'triangle', 0.12, 1170, 0.09); s.tone(1170, 0.2, 'sine', 0.1, 1560, 0.2); break;
      case 'chest': s.tone(330, 0.12, 'triangle', 0.15, 500); s.tone(500, 0.18, 'triangle', 0.1, 660, 0.1); break;
      case 'bell': s.tone(440, 0.7, 'sine', 0.2, 392); s.tone(660, 0.5, 'sine', 0.08, 600, 0.02); break;
      case 'ui': s.tone(520, 0.04, 'triangle', 0.07, 560); break;
      case 'deny': s.tone(160, 0.14, 'square', 0.1, 120); break;
      case 'unlock': s.tone(392, 0.12, 'triangle', 0.15, 523); s.tone(523, 0.12, 'triangle', 0.14, 659, 0.1); s.tone(784, 0.3, 'triangle', 0.14, 1046, 0.2); break;
      case 'vault': s.tone(300, 0.1, 'sine', 0.16, 420); s.tone(420, 0.12, 'sine', 0.14, 600, 0.09); s.tone(600, 0.24, 'sine', 0.13, 900, 0.19); break;
      case 'slam': s.noise(0.2, 0.4, 240, 0.5); s.tone(90, 0.22, 'sine', 0.35, 40); break;
      case 'breath': s.noise(0.28, 0.22, 500, 0.4); break;
      case 'step': s.noise(0.04, 0.05, 300, 0.6); break;
    }
  };

  // ---------------- input ----------------
  const I = AW.In = {
    move: { x: 0, y: 0 },
    held: { attack: false, roll: false, skill: false },
    pressed: { attack: false, roll: false, skill: false, jump: false, drop: false, use: false, menu: false },
    keys: {},
    press(k) { if (this.pressed[k] !== undefined) this.pressed[k] = true; },
    endFrame() { const p = this.pressed; p.attack = p.roll = p.skill = p.jump = p.drop = p.use = p.menu = false; }
  };
})(window.AW);
