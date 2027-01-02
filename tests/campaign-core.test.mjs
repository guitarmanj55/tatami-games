import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../campaign-core.js';

const C = globalThis.Campaign;
// every stage up to and including realm r's boss
const clearAll = (r) => Object.fromEntries(Array.from({ length: (r + 1) * 10 }, (_, i) => [C.stageId(Math.floor(i / 10), i % 10), { stars: 3, best: 60, clears: 1 }]));
const DATA = {
  solitaire: [[{ draw: 1, seeds: [11, 12, 13] }, ...Array(8).fill({ draw: 1, seeds: [1, 2, 3] }), { draw: 1, seeds: [1, 2, 3] }], null, null,
    [...Array(9).fill({ draw: 3, seeds: [1, 2, 3] }), { draw: 3, seeds: [1, 2, 3], limits: [150, 160, 170] }]],
  mahjong: [[{ layout: 'bridge', seeds: [7, 8, 9] }]],
};

test('only the first stage is open at the start', () => {
  assert.equal(C.stageOpen({}, 0, 0), true);
  assert.equal(C.stageOpen({}, 0, 1), false);
  assert.equal(C.realmOpen({}, 1), false);
  assert.deepEqual(C.next({}), { r: 0, s: 0 });
});
test('clearing a stage opens the one after it', () => {
  const c = C.record({}, 0, 0, 1, 30);
  assert.equal(C.stageOpen(c, 0, 1), true);
  assert.equal(C.stageOpen(c, 0, 2), false);
});
test('a boss opens the next realm', () => {
  const c = clearAll(0);
  assert.equal(C.realmOpen(c, 1), true);
  assert.deepEqual(C.next(c), { r: 1, s: 0 });
});
test('nothing is next once everything is cleared', () => {
  assert.equal(C.next(clearAll(4)), null);
  assert.equal(C.starsTotal(clearAll(4)), 150);
  assert.equal(C.starsIn(clearAll(4), 2), 30);
});
test('mahjong stars', () => assert.deepEqual([[0, 0], [1, 1], [2, 1]].map((a) => C.mahjongStars(...a)), [3, 2, 1]));
test('solitaire stars', () => assert.deepEqual([[0, 5], [0, 6], [2, 15], [3, 0], [0, 16]].map((a) => C.solitaireStars(...a)), [3, 2, 2, 1, 1]));
test('gold pays new stars, plus a fifth for a replay', () => {
  assert.equal(C.payout('mahjong', 0, 0, 3, undefined).gold, 15);
  assert.equal(C.payout('mahjong', 0, 9, 3, undefined).gold, 30);
  assert.equal(C.payout('mahjong', 0, 0, 3, { stars: 2 }).gold, 6);
  assert.equal(C.payout('mahjong', 0, 0, 1, { stars: 3 }).gold, 1);
});
test('xp is paid every time, double for bosses', () => {
  assert.deepEqual([1, 2, 3].map((n) => C.payout('solitaire', 0, 0, n, { stars: 3 }).xp), [21, 32, 42]);
  assert.equal(C.payout('solitaire', 0, 9, 3, undefined).xp, 84);
});
test('record keeps the best stars and time and counts clears', () => {
  const before = { '0-0': { stars: 3, best: 50, clears: 1 } };
  assert.deepEqual(C.record(before, 0, 0, 1, 40)['0-0'], { stars: 3, best: 40, clears: 2 });
  assert.equal(before['0-0'].clears, 1);
});
test('each clear moves on to the next version', () => {
  assert.deepEqual([0, 1, 2, 3].map((n) => C.spec(DATA, 'solitaire', 0, 0, n).v), [0, 1, 2, 0]);
  assert.deepEqual([0, 1, 2].map((n) => C.spec(DATA, 'solitaire', 0, 0, n).seed), [11, 12, 13]);
});
test('a boss carries its rule and limit, an ordinary stage none', () => {
  const b = C.spec(DATA, 'solitaire', 3, 9, 1);
  assert.deepEqual([b.boss, b.rules, b.moveLimit, b.draw], [true, ['moves'], 160, 3]);
  const s = C.spec(DATA, 'mahjong', 0, 0, 0);
  assert.deepEqual([s.boss, s.rules, s.moveLimit, s.layout], [false, [], undefined, 'bridge']);
});
test('five realms per game, every rule explained', () => {
  for (const g of ['mahjong', 'solitaire']) {
    assert.equal(C.REALMS[g].length, 5);
    for (const R of C.REALMS[g]) for (const k of R.rules) assert.ok(C.RULES[k].name && C.RULES[k].text, k);
  }
});
