/* Ashwright level assembly: hand-authored room tiles, arranged by a per-stratum plan */
(function (AW) {
  'use strict';
  const D = () => AW.DATA;
  const COLS = 32, ROWS = 10, TILE = 40;

  function parse(tile) {
    const grid = [];
    const spawns = { start: null, enemy: [], elite: [], chest: null, exit: null, urns: [], shrines: [], hazards: [] };
    for (let r = 0; r < ROWS; r++) {
      const row = (tile.rows[r] || '').padEnd(COLS, '.');
      const line = [];
      for (let c = 0; c < COLS; c++) {
        const ch = row[c];
        let g = '.';
        if (ch === '#' || ch === '=') g = ch;
        else if (ch === 'p') spawns.start = { col: c, row: r };
        else if (ch === 'e') spawns.enemy.push({ col: c, row: r });
        else if (ch === 'E') spawns.elite.push({ col: c, row: r });
        else if (ch === 'c') spawns.chest = { col: c, row: r };
        else if (ch === 'x') spawns.exit = { col: c, row: r };
        else if (ch === 'o') spawns.urns.push({ col: c, row: r });
        else if (ch === 's') spawns.shrines.push({ col: c, row: r });
        else if (ch === '^') spawns.hazards.push({ col: c, row: r });
        line.push(g);
      }
      grid.push(line);
    }
    return { grid, spawns };
  }

  function enemyFor(rng, depth, purpose) {
    // depth 0 pool (0.1)
    const r = rng();
    if (purpose === 'elite') return r < 0.55 ? 'hound' : (r < 0.85 ? 'scrap' : 'spitter');
    if (r < 0.40) return 'scrap';
    if (r < 0.70) return 'spitter';
    return 'hound';
  }

  // The plan for one stratum: which kind of room goes where. Room count comes from ROOM_COUNT in data.js —
  // start, one elite and combats in the middle (in any order), exit last — so a deeper stratum is just a bigger number.
  function plan(rng, depth) {
    const n = Math.max(3, AW.DATA.ROOM_COUNT || 6);
    const middle = ['elite'];
    while (middle.length < n - 2) middle.push('combat');
    return ['start', ...AW.U.shuffle(rng, middle), 'exit'];
  }

  function build(seed, depth) {
    const rng = AW.U.rngFrom(seed ^ (0x9e3779b9 * (depth + 1)));
    const d = D();
    const purposes = plan(rng, depth);
    const byTag = {};
    d.tiles.forEach(t => t.tags.forEach(tag => { (byTag[tag] = byTag[tag] || []).push(t); }));
    const used = {};
    const rooms = [];
    const planList = purposes.slice();
    // entry room always the plain combat-ish start; exit picks the vault variant most times
    for (let i = 0; i < planList.length; i++) {
      const purpose = planList[i];
      let pool = (byTag[purpose] || []).filter(t => !used[t.id]);
      if (!pool.length) pool = (byTag[purpose] || []).slice();
      // avoid the same tile twice in a row when possible
      const prev = rooms[rooms.length - 1] && rooms[rooms.length - 1].tileId;
      const fresh = pool.filter(t => t.id !== prev);
      const tile = AW.U.pick(rng, fresh.length ? fresh : pool);
      used[tile.id] = true;
      const p = parse(tile);
      const spawns = [];
      if (purpose === 'elite') {
        p.spawns.elite.forEach(a => spawns.push({ type: 'ironbound', col: a.col, row: a.row }));
        p.spawns.enemy.forEach(a => spawns.push({ type: 'hound', col: a.col, row: a.row }));
      } else {
        p.spawns.enemy.forEach(a => spawns.push({ type: enemyFor(rng, depth, purpose), col: a.col, row: a.row }));
      }
      rooms.push({
        index: i, purpose, tileId: tile.id, tile,
        grid: p.grid, spawns,
        start: p.spawns.start, chest: p.spawns.chest, exit: p.spawns.exit,
        urns: p.spawns.urns, shrines: p.spawns.shrines, hazards: p.spawns.hazards,
        cleared: false, enemies: [], chestOpen: false
      });
    }
    return { seed, depth, rooms, rng };
  }

  AW.Gen = { build, parse, COLS, ROWS, TILE };
})(window.AW);
