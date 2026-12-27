/* Ashwright level assembly: hand-authored room tiles, arranged by a per-stratum graph */
(function (AW) {
  'use strict';
  const D = () => AW.DATA;
  const COLS = 32, ROWS = 10, TILE = 40;

  // tiles carry a stratum id (data.js defaults old tiles to the first stratum)
  function strata() { return D().strata || [{ id: 'slag', name: 'THE SLAGFIELDS', pool: [['scrap', 0.4], ['spitter', 0.3], ['hound', 0.3]], elite: ['ironbound'] }]; }
  function stratumOf(depth) { const S = strata(); return S[Math.max(0, Math.min(S.length - 1, depth | 0))] || S[0]; }
  function tileStratum(t) { return t.stratum || strata()[0].id; }

  function parse(tile) {
    const grid = [];
    const spawns = { start: null, enemy: [], elite: [], boss: [], chest: null, exit: null, exits: [], urns: [], shrines: [], hazards: [] };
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
        else if (ch === 'B') spawns.boss.push({ col: c, row: r });
        else if (ch === 'c') spawns.chest = { col: c, row: r };
        else if (ch === 'x') spawns.exit = { col: c, row: r };
        else if (ch === 'v' || ch === 'u') spawns.exits.push({ col: c, row: r });
        else if (ch === 'o') spawns.urns.push({ col: c, row: r });
        else if (ch === 's') spawns.shrines.push({ col: c, row: r });
        else if (ch === '^') spawns.hazards.push({ col: c, row: r });
        line.push(g);
      }
      grid.push(line);
    }
    return { grid, spawns };
  }

  // weighted pick from [ [name, weight], ... ]
  function weighted(rng, list) {
    let r = rng(), acc = 0;
    for (const it of list) { acc += it[1]; if (r < acc) return it[0]; }
    return list[list.length - 1][0];
  }

  function enemyFor(rng, depth, purpose) {
    const S = stratumOf(depth);
    if (purpose === 'elite') return AW.U.pick(rng, S.elite && S.elite.length ? S.elite : ['ironbound']);
    const pool = S.pool && S.pool.length ? S.pool : [['scrap', 0.4], ['spitter', 0.3], ['hound', 0.3]];
    return weighted(rng, pool);
  }

  // The graph for one stratum: a start room, ROOM_COUNT-2 middle columns and the last room.
  // Two of the middle columns are forks (a way that holds an elite beside the open way, and a way that
  // holds a chest beside the open way); the columns between them narrow back to one room. A run visits
  // one room per column, so the run length stays D.ROOM_COUNT whatever the choices.
  // The last room is the exit door on the way down, or the boss arena in the deepest stratum.
  function planCols(depth) {
    const d = D();
    const n = Math.max(3, d.ROOM_COUNT || 6);
    const last = depth >= strata().length - 1;
    const cols = [['start']];
    const mids = n - 2;
    for (let i = 0; i < mids; i++) {
      if (i === 1 && mids >= 3) cols.push(['elite', 'combat']);        // the guarded way or the open way
      else if (i === 3 && mids >= 4) cols.push(['chest', 'combat']);   // a chest somewhere or the open way
      else cols.push(['combat']);
    }
    cols.push([last ? 'boss' : 'exit']);
    return cols;
  }

  function build(seed, depth) {
    depth = depth | 0;
    const rng = AW.U.rngFrom(seed ^ (0x9e3779b9 * (depth + 1)));
    const d = D();
    const S = stratumOf(depth);
    const cols = planCols(depth);
    const inStratum = pred => d.tiles.filter(t => tileStratum(t) === S.id && pred(t));
    const hasTag = tag => t => t.tags.indexOf(tag) >= 0;
    const hasChest = t => t.rows.some(r => r.indexOf('c') >= 0);
    const used = {};
    const rooms = [];
    const colIdx = [];
    let prevTile = null;
    for (let c = 0; c < cols.length; c++) {
      const idxs = [];
      const opts = cols[c];
      const forksNext = !!(cols[c + 1] && cols[c + 1].length > 1) && opts.length === 1;
      for (let k = 0; k < opts.length; k++) {
        let purpose = opts[k];
        if (forksNext) purpose = 'fork';
        let pool;
        if (purpose === 'fork') pool = inStratum(t => hasTag('fork')(t) && hasTag('combat')(t));
        else if (purpose === 'chest') pool = inStratum(t => hasTag('combat')(t) && !hasTag('fork')(t) && hasChest(t));
        else if (purpose === 'combat') pool = inStratum(t => hasTag('combat')(t) && !hasTag('fork')(t));
        else pool = inStratum(hasTag(purpose));
        if (!pool.length) pool = d.tiles.filter(hasTag(purpose === 'fork' ? 'combat' : purpose));
        // prefer a tile not used yet this stratum and not the one just before
        let fresh = pool.filter(t => t.id !== prevTile && !used[t.id]);
        if (!fresh.length) fresh = pool.filter(t => t.id !== prevTile);
        if (!fresh.length) fresh = pool;
        const tile = AW.U.pick(rng, fresh);
        used[tile.id] = true; prevTile = tile.id;
        const p = parse(tile);
        const spawns = [];
        if (purpose === 'elite') {
          const et = enemyFor(rng, depth, 'elite');
          p.spawns.elite.forEach(a => spawns.push({ type: et, col: a.col, row: a.row, elite: true }));
          p.spawns.enemy.forEach(a => spawns.push({ type: enemyFor(rng, depth, 'combat'), col: a.col, row: a.row }));
        } else if (purpose === 'boss') {
          p.spawns.boss.forEach(a => spawns.push({ type: S.boss || 'boss', col: a.col, row: a.row }));
          p.spawns.enemy.forEach(a => spawns.push({ type: enemyFor(rng, depth, 'combat'), col: a.col, row: a.row }));
        } else {
          p.spawns.enemy.forEach(a => spawns.push({ type: enemyFor(rng, depth, 'combat'), col: a.col, row: a.row }));
        }
        idxs.push(rooms.length);
        rooms.push({
          index: rooms.length, col: c, purpose: purpose, isFork: forksNext, tileId: tile.id, tile: tile,
          grid: p.grid, spawns, start: p.spawns.start, chest: p.spawns.chest, exit: p.spawns.exit,
          exits: p.spawns.exits, urns: p.spawns.urns, shrines: p.spawns.shrines, hazards: p.spawns.hazards,
          cleared: false, enemies: [], chestOpen: false, next: []
        });
      }
      colIdx.push(idxs);
    }
    // link each column to the rooms of the column after it
    for (let c = 0; c < colIdx.length; c++) {
      const nexts = colIdx[c + 1] || [];
      colIdx[c].forEach(ri => { rooms[ri].next = nexts.slice(); });
    }
    return { seed, depth, rooms, rng, cols: colIdx };
  }

  AW.Gen = { build, parse, planCols, enemyFor, stratumOf, tileStratum, COLS, ROWS, TILE };
})(window.AW);
