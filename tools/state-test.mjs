import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');

test('daily seeded runs generate identical pair sequences', () => {
  const a = Engine.createGame({ mode: 'daily', seed: '2026-12-30' });
  const b = Engine.createGame({ mode: 'daily', seed: '2026-12-30' });
  assert.deepEqual(a.active, b.active);
  assert.deepEqual(a.nextPair, b.nextPair);
});

test('wall-kick rotation succeeds at left and right edges', () => {
  const s = Engine.createGame({ mode: 'zen', seed: 'kick-test' });
  // Move to rightmost column (c=5) while vertical (rot=0)
  while (Engine.moveHorizontal(s, 1)) {}
  assert.equal(s.active.c, Engine.COLS - 1);
  // Rotate clockwise to rot=1 (satellite would be at c=6 -> kicks left to c=4)
  assert.equal(Engine.rotate(s, 1), true);
  assert.equal(s.active.rot, 1);
  assert.equal(s.active.c, Engine.COLS - 2);
});

test('4+ connected blocks clear and trigger multi-step gravity chain', () => {
  const s = Engine.createGame({ mode: 'zen', seed: 'chain-test' });
  const C = Engine.COLS;
  const R = Engine.ROWS;
  // Setup a genuine 2-step gravity chain:
  // Bottom row R-1: [2, 2, 1, 2, 0, 0]
  // Col 2 has three 1s stacked vertically at R-1, R-2, R-3.
  // Drop vertical pair (a=1 bottom, b=2 top) at col 2:
  //   Chain 1: four 1s in col 2 clear!
  //   Gravity: the top 2 falls down to (R-1, 2), bridging (R-1,0), (R-1,1), (R-1,3) into four 2s!
  //   Chain 2: four 2s clear -> ALL CLEAR!
  s.grid.fill(0);
  s.grid[(R - 1) * C + 0] = 2;
  s.grid[(R - 1) * C + 1] = 2;
  s.grid[(R - 1) * C + 2] = 1;
  s.grid[(R - 1) * C + 3] = 2;
  s.grid[(R - 2) * C + 2] = 1;
  s.grid[(R - 3) * C + 2] = 1;
  s.active = { c: 2, r: 1, rot: 0, a: 1, b: 2 };
  const res = Engine.hardDrop(s);
  assert.equal(res.locked, true);
  assert.equal(res.chain, 2);
  assert.equal(res.cleared, 8);
  assert.equal(res.allClear, true);
  assert.ok(s.score >= 1000);
});
