import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, W, H, DIR_LIST, DIRS, HOME_DISTANCE, isOpen } from '../js/maze.js';
import { makeJacket, CATALOG_SIZE } from '../js/jackets.js';
import { Game, BONUS_PACK } from '../js/game.js';

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test('store is rectangular, fully connected and has no dead ends', () => {
  assert.equal(H, 22);
  for (const row of MAP) assert.equal(row.length, W);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isOpen(x, y)) continue;
      assert.ok(HOME_DISTANCE.has(`${x},${y}`), `unreachable ${x},${y}`);
      const exits = DIR_LIST.filter((d) => isOpen(x + d.x, y + d.y)).length;
      assert.ok(exits >= 2, `dead end at ${x},${y}`);
    }
  }
});

test('no two jackets in the catalog are the same', () => {
  const seen = new Set();
  for (let i = 0; i < CATALOG_SIZE; i++) {
    const j = makeJacket(i);
    seen.add(`${j.name}|${j.hardware.name}|${j.detail.name}`);
  }
  assert.equal(seen.size, CATALOG_SIZE);
});

test('newest jacket is worn and older ones go in the cart', () => {
  const g = new Game({ random: seeded(1) });
  g.newGame();
  const own = g.wearing;
  while (g.count < 3) g.update(1 / 60);
  assert.equal(g.wearing, g.jackets[2]);
  assert.deepEqual(g.cart, g.jackets.slice(0, 2));
  assert.ok(!g.jackets.includes(own));
});

test('hot dog combo lets him ram spies for jackets', () => {
  const g = new Game({ random: seeded(2) });
  g.newGame();
  g.setState('play');
  g.eatCombo();
  const s = g.spies[0];
  [s.x, s.y] = [g.player.x, g.player.y];
  g.checkBumps();
  assert.equal(s.state, 'caught');
  assert.equal(g.count, 2);
  for (let i = 0; i < 60 * 8 && s.state !== 'leave'; i++) {
    g.player.x = 1; g.player.y = 20;
    g.update(1 / 60);
  }
  assert.equal(s.state, 'leave', 'rammed spy got back to the tire center');
});

test('tunnel wraps both ways', () => {
  for (const [start, dir, end] of [[1, DIRS.left, 19], [19, DIRS.right, 1]]) {
    const e = { x: start, y: 10, dir };
    new Game().travel(e, 4, () => dir);
    assert.ok(Math.abs(e.x - end) < 1e-6, `${dir.name} ended at ${e.x}`);
  }
});

// A crude shopper: heads for the nearest jacket by a path that keeps clear of spies.
function botMove(g) {
  const p = g.player;
  const start = [Math.round(p.x), Math.round(p.y)];
  const danger = (x, y) => g.spies.some((s) => s.state === 'roam' && !s.scared && Math.hypot(s.x - x, s.y - y) < 3);
  const seen = new Set([start.join()]);
  const queue = [[...start, null]];
  while (queue.length) {
    const [x, y, first] = queue.shift();
    if (first && g.pellets.has(`${x},${y}`)) return g.steer(first);
    for (const d of DIR_LIST) {
      const [nx, ny] = [x + d.x, y + d.y];
      if (!isOpen(nx, ny) || seen.has(`${nx},${ny}`) || danger(nx, ny)) continue;
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny, first ?? d]);
    }
  }
  return undefined;
}

test('full games play through to a score without anyone leaving the floor', (t) => {
  const scores = [];
  let levels = 1;
  for (let seed = 1; seed <= 25; seed++) {
    const g = new Game({ random: seeded(seed) });
    g.newGame();
    let steps = 0;
    while (g.state !== 'over' && steps++ < 60 * 60 * 20) {
      if (g.state === 'play') botMove(g);
      g.update(1 / 60);
      for (const e of [g.player, ...g.spies.filter((s) => s.state === 'roam')]) {
        assert.ok(isOpen(Math.round(e.x), Math.round(e.y)), `off the floor at ${e.x},${e.y}`);
      }
    }
    levels = Math.max(levels, g.level);
    scores.push(g.count);
    assert.equal(g.state, 'over');
  }
  t.diagnostic(`scores ${scores.join(' ')} | furthest store ${levels} | pack ${BONUS_PACK}`);
  assert.ok(Math.max(...scores) > 100);
});
