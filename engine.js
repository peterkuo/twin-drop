'use strict';

(function (root) {
  const COLS = 6;
  const ROWS = 12;
  const TYPES = 4; // 1..4
  const DIRS = [
    { dc: 0, dr: -1 }, // 0: satellite above pivot
    { dc: 1, dr: 0 },  // 1: right
    { dc: 0, dr: 1 },  // 2: below
    { dc: -1, dr: 0 }  // 3: left
  ];

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str ?? 'twin-drop');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }

  function nextRand(rngState) {
    let a = ((rngState >>> 0) + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return { nextState: a, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }

  function todaySeed(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function drawPair(rngState) {
    const r1 = nextRand(rngState);
    const r2 = nextRand(r1.nextState);
    return {
      pair: [1 + Math.floor(r1.value * TYPES), 1 + Math.floor(r2.value * TYPES)],
      rngState: r2.nextState
    };
  }

  function getCells(piece) {
    const d = DIRS[piece.rot];
    return [
      { c: piece.c, r: piece.r, t: piece.a },
      { c: piece.c + d.dc, r: piece.r + d.dr, t: piece.b }
    ];
  }

  function fits(grid, piece) {
    const cells = getCells(piece);
    for (const cell of cells) {
      if (cell.c < 0 || cell.c >= COLS || cell.r >= ROWS) return false;
      if (cell.r >= 0 && grid[cell.r * COLS + cell.c] !== 0) return false;
    }
    return true;
  }

  function createGame(options = {}) {
    const mode = ['zen', 'arcade', 'daily'].includes(options.mode) ? options.mode : 'zen';
    const seed = options.seed
      ? String(options.seed)
      : (mode === 'daily' ? todaySeed() : `T${Math.floor(Math.random() * 1e9).toString(36)}`);
    let rngState = hashSeed(seed);
    const first = drawPair(rngState);
    rngState = first.rngState;
    const second = drawPair(rngState);
    rngState = second.rngState;

    return {
      mode,
      seed,
      targetScore: Number(options.targetScore) > 0 ? Math.floor(Number(options.targetScore)) : 0,
      cols: COLS,
      rows: ROWS,
      grid: new Array(COLS * ROWS).fill(0),
      rngState,
      active: { c: 2, r: 1, rot: 0, a: first.pair[0], b: first.pair[1] },
      nextPair: second.pair,
      score: 0,
      level: 1,
      cleared: 0,
      piecesDropped: 0,
      lastChain: 0,
      maxChain: 0,
      dropTimer: 0,
      status: 'playing', // 'playing' | 'paused' | 'gameover'
      lastClearCells: []
    };
  }

  function moveHorizontal(state, dc) {
    if (state.status !== 'playing' || !state.active) return false;
    const cand = { ...state.active, c: state.active.c + dc };
    if (!fits(state.grid, cand)) return false;
    state.active = cand;
    return true;
  }

  function rotate(state, dir = 1) {
    if (state.status !== 'playing' || !state.active) return false;
    const nextRot = (state.active.rot + dir + 4) % 4;
    // Try in-place, then wall-kicks left, right, up
    const kicks = [
      { dc: 0, dr: 0 },
      { dc: -1, dr: 0 },
      { dc: 1, dr: 0 },
      { dc: 0, dr: -1 }
    ];
    for (const k of kicks) {
      const cand = { ...state.active, c: state.active.c + k.dc, r: state.active.r + k.dr, rot: nextRot };
      if (fits(state.grid, cand)) {
        state.active = cand;
        return true;
      }
    }
    return false;
  }

  function applyColumnGravity(grid) {
    let moved = false;
    for (let c = 0; c < COLS; c++) {
      let writeR = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const v = grid[r * COLS + c];
        if (v !== 0) {
          if (writeR !== r) {
            grid[writeR * COLS + c] = v;
            grid[r * COLS + c] = 0;
            moved = true;
          }
          writeR--;
        }
      }
    }
    return moved;
  }

  function findMatches(grid) {
    const visited = new Uint8Array(COLS * ROWS);
    const toClear = [];
    const groups = [];
    const offsets = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    for (let i = 0; i < grid.length; i++) {
      const color = grid[i];
      if (color === 0 || visited[i]) continue;
      const queue = [i];
      visited[i] = 1;
      const comp = [];
      while (queue.length) {
        const cur = queue.pop();
        comp.push(cur);
        const cr = Math.floor(cur / COLS);
        const cc = cur % COLS;
        for (const [dc, dr] of offsets) {
          const nc = cc + dc;
          const nr = cr + dr;
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
          const ni = nr * COLS + nc;
          if (!visited[ni] && grid[ni] === color) {
            visited[ni] = 1;
            queue.push(ni);
          }
        }
      }
      if (comp.length >= 4) {
        groups.push(comp);
        for (const idx of comp) toClear.push(idx);
      }
    }
    return { toClear, groups };
  }

  function getGhostCells(state) {
    if (!state.active) return [];
    const cells = getCells(state.active);
    // Compute independent landing rows per cell (sort lower row first when same column)
    const sorted = cells.slice().sort((a, b) => b.r - a.r);
    const colHeights = new Array(COLS).fill(ROWS);
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (state.grid[r * COLS + c] !== 0) {
          colHeights[c] = r;
          break;
        }
      }
    }
    const result = [];
    for (const cell of sorted) {
      const targetR = colHeights[cell.c] - 1;
      colHeights[cell.c] = targetR;
      result.push({ c: cell.c, r: targetR, t: cell.t });
    }
    return result;
  }

  function lockAndResolve(state) {
    const cells = getCells(state.active);
    // Place lower cell first so column gravity handles stacked pieces cleanly
    const sorted = cells.slice().sort((a, b) => b.r - a.r);
    for (const cell of sorted) {
      if (cell.r >= 0 && cell.r < ROWS) {
        state.grid[cell.r * COLS + cell.c] = cell.t;
      }
    }
    applyColumnGravity(state.grid);

    let chain = 0;
    let totalCleared = 0;
    let scoreGain = 0;
    let lastClearCells = [];

    while (true) {
      const { toClear } = findMatches(state.grid);
      if (toClear.length === 0) break;
      chain += 1;
      totalCleared += toClear.length;
      lastClearCells = toClear.slice();
      const mult = Math.pow(2, Math.min(5, chain - 1));
      scoreGain += toClear.length * 40 * mult;
      for (const idx of toClear) {
        state.grid[idx] = 0;
      }
      applyColumnGravity(state.grid);
    }

    // Check All Clear bonus
    let allClear = false;
    if (totalCleared > 0 && state.grid.every(v => v === 0)) {
      allClear = true;
      scoreGain += 1000;
    }

    state.piecesDropped += 1;
    state.cleared += totalCleared;
    state.score += scoreGain + 10;
    state.lastChain = chain;
    if (chain > state.maxChain) state.maxChain = chain;
    state.level = Math.min(12, 1 + Math.floor(state.cleared / 20));
    state.lastClearCells = lastClearCells;
    state.dropTimer = 0;

    // Spawn next pair
    const next = { c: 2, r: 1, rot: 0, a: state.nextPair[0], b: state.nextPair[1] };
    const drawn = drawPair(state.rngState);
    state.rngState = drawn.rngState;
    state.nextPair = drawn.pair;

    if (!fits(state.grid, next)) {
      state.active = null;
      state.status = 'gameover';
    } else {
      state.active = next;
    }

    return { locked: true, chain, cleared: totalCleared, scoreGain, allClear, gameOver: state.status === 'gameover' };
  }

  function softDrop(state) {
    if (state.status !== 'playing' || !state.active) return { locked: false };
    const cand = { ...state.active, r: state.active.r + 1 };
    if (fits(state.grid, cand)) {
      state.active = cand;
      return { locked: false, moved: true };
    }
    return lockAndResolve(state);
  }

  function hardDrop(state) {
    if (state.status !== 'playing' || !state.active) return { locked: false };
    while (fits(state.grid, { ...state.active, r: state.active.r + 1 })) {
      state.active = { ...state.active, r: state.active.r + 1 };
    }
    return lockAndResolve(state);
  }

  function dropIntervalSec(state) {
    if (state.mode === 'zen') return Infinity;
    return Math.max(0.22, 0.88 - (state.level - 1) * 0.06);
  }

  function stepGravity(state, dt) {
    if (state.status !== 'playing' || state.mode === 'zen') return { locked: false };
    state.dropTimer += dt;
    const interval = dropIntervalSec(state);
    if (state.dropTimer >= interval) {
      state.dropTimer -= interval;
      return softDrop(state);
    }
    return { locked: false };
  }

  const api = {
    COLS,
    ROWS,
    TYPES,
    hashSeed,
    todaySeed,
    getCells,
    getGhostCells,
    createGame,
    moveHorizontal,
    rotate,
    softDrop,
    hardDrop,
    stepGravity,
    dropIntervalSec,
    findMatches
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.TwinDropEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
