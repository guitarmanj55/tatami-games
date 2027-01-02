import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../solitaire-core.js';

const { deal, stuck, deckCards, seededDeck, canTurn, turn, legal, play, finished, outOfMoves } = globalThis.Solitaire;

// 'K♠' style names keep the boards readable; suits run spades, hearts, diamonds, clubs as in the game
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const card = (name) => 'shdc'.indexOf(name.at(-1)) * 13 + RANKS.indexOf(name.slice(0, -1));
const cards = (names) => (names ? names.split(' ').map(card) : []);
// Columns are written 'hidden cards | face-up cards'
function board({ tab = [], stock = '', waste = '', found = [0, 0, 0, 0], draw = 1 }) {
  const cols = Array.from({ length: 7 }, (_, i) => (tab[i] || '|').split('|').map((s) => cards(s.trim())));
  return {
    draw, stock: cards(stock), waste: cards(waste), found: found.map((n, s) => Array.from({ length: n }, (_, r) => s * 13 + r)),
    tab: cols.map(([h, up]) => [...h, ...up]), hid: cols.map(([h]) => h.length),
  };
}
const filler = ['2s | 9s', '3s | 9c', '4s | 7s', '5s | 7c', '6s | 5c', '8s | 3c'];

test('nothing fits anywhere: stuck', () => {
  assert.equal(stuck(board({ tab: [...filler, '10s | Js'] })), true);
});
test('a card that can go home is a move', () => {
  assert.equal(stuck(board({ tab: [...filler, '10s | Ah'] })), false);
});
test('a card that turns over a hidden one is a move', () => {
  assert.equal(stuck(board({ tab: [...filler, '10s | 8h'] })), false);
});
test('a playable card buried in the deck is a move, face down or already turned', () => {
  const tab = [...filler, '10s | Js'];
  assert.equal(stuck(board({ tab, stock: 'Kd 8h Kh' })), false);
  assert.equal(stuck(board({ tab, waste: 'Kd 8h Kh' })), false);
  assert.equal(stuck(board({ tab, stock: 'Kd Qs Kh' })), true);
});
test('draw 3 only counts the cards you can reach', () => {
  const tab = [...filler, '10s | Js'];
  // the deck turns from the end: Kh, 8h, Kd, so only Kd is ever on top
  assert.equal(stuck(board({ tab, stock: 'Kd 8h Kh', draw: 3 })), true);
  assert.equal(stuck(board({ tab, stock: '8h Kd Kh', draw: 3 })), false);
});
test('draw 3 sees what the pile reaches before it is turned over', () => {
  // waste Kh then 8h next: this pass stops on 8h, later passes do too
  assert.deepEqual(deckCards(board({ draw: 3, waste: 'Kh', stock: '2h 3h 4h 5h' })).sort((a, b) => a - b), cards('2h 3h 4h Kh').sort((a, b) => a - b));
});
test('sliding a card between two places for ever is not a move', () => {
  // 6h can sit on either black 7, and nothing else changes
  assert.equal(stuck(board({ tab: ['2s | 9s', '3s | 9c', '4s | 7s 6h', '5s | 7c', '6s | 2c', '8s | 3c', '10s | Js'] })), true);
});
test('a slide that lets another card move is a move', () => {
  // 6h to 7c frees 7s, which goes on 8d and turns over 4s
  assert.equal(stuck(board({ tab: ['2s | 9s', '3s | 9c', '4s | 7s 6h', '5s | 7c', '6s | 8d', '10s | Js'] })), false);
});
test('bringing a card back from the foundation can be the way out', () => {
  // 5h comes down onto 6c so 4s can go on it
  assert.equal(stuck(board({ tab: ['2c | 9s', '3c | 9c', '7c | 6c', '5c | 4s', '8c | Js'], found: [0, 5, 0, 0] })), false);
});
test('a king needs an empty column', () => {
  assert.equal(stuck(board({ tab: [...filler, '|'], stock: 'Kd' })), false);
  assert.equal(stuck(board({ tab: [...filler, '|'], stock: 'Qd' })), true);
});
test('everything face up and no deck left is a win, not stuck', () => {
  assert.equal(stuck(board({ tab: ['| Ks', '| Kh', '| Kd', '| Kc'], found: [12, 12, 12, 12] })), false);
});

test('a deal can be laid out again exactly', () => {
  const deck = Array.from({ length: 52 }, (_, i) => (i * 7) % 52), before = deck.slice();
  const a = deal(deck, 3);
  assert.deepEqual(a.tab.map((c) => c.length), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(a.stock.length, 24);
  a.tab[6].pop(); a.stock.pop();
  assert.deepEqual(deal(a.deck, 3), deal(before, 3));
});

test('random games: a stuck board stays stuck however you shuffle it about', () => {
  let seed = 7;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 2 ** 32 * n); };
  const rank = (c) => c % 13, suit = (c) => Math.floor(c / 13), red = (c) => suit(c) === 1 || suit(c) === 2;
  // a plain second copy of the rules: every legal move, with whether it got anywhere
  const moves = (g) => {
    const out = [], fits = (c, t) => (g.tab[t].length ? red(g.tab[t].at(-1)) !== red(c) && rank(g.tab[t].at(-1)) === rank(c) + 1 : rank(c) === 12);
    const home = (c) => g.found[suit(c)].length === rank(c);
    if (g.stock.length || g.waste.length) out.push([false, () => {
      if (!g.stock.length) { g.stock = g.waste.reverse(); g.waste = []; } else for (let k = 0; k < g.draw && g.stock.length; k++) g.waste.push(g.stock.pop());
    }]);
    if (g.waste.length) {
      const c = g.waste.at(-1);
      if (home(c)) out.push([true, () => g.found[suit(c)].push(g.waste.pop())]);
      for (let t = 0; t < 7; t++) if (fits(c, t)) out.push([true, () => g.tab[t].push(g.waste.pop())]);
    }
    g.found.forEach((f) => { if (f.length) for (let t = 0; t < 7; t++) if (fits(f.at(-1), t)) out.push([false, () => g.tab[t].push(f.pop())]); });
    g.tab.forEach((col, from) => {
      const lift = (i, put) => () => { put(col.splice(i)); if (col.length && g.hid[from] >= col.length) g.hid[from] = col.length - 1; };
      if (col.length && home(col.at(-1))) out.push([col.length - 1 === g.hid[from] && g.hid[from] > 0, lift(col.length - 1, (x) => g.found[suit(x[0])].push(...x))]);
      for (let i = g.hid[from]; i < col.length; i++) for (let t = 0; t < 7; t++) if (t !== from && fits(col[i], t)) out.push([i === g.hid[from] && i > 0, lift(i, (x) => g.tab[t].push(...x))]);
    });
    return out;
  };
  let stuckGames = 0;
  for (let n = 0; n < 40; n++) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const g = deal(deck, n % 2 ? 3 : 1);
    for (let k = 0; k < 200; k++) {
      if (k % 10 === 0 && stuck(g)) { // every 10th step: long endgames make the widest, slowest searches
        stuckGames++;
        for (let j = 0; j < 300; j++) {
          const ms = moves(g); if (!ms.length) break;
          assert.ok(!ms.some(([useful]) => useful), 'called stuck with a useful move still reachable');
          ms[rnd(ms.length)][1]();
        }
        break;
      }
      const ms = moves(g); if (!ms.length) break;
      const useful = ms.filter(([u]) => u), from = useful.length && rnd(4) ? useful : ms;
      from[rnd(from.length)][1]();
    }
  }
  assert.ok(stuckGames > 5, `random play should often get stuck, got ${stuckGames}`);
});

test('the same seed gives the same deck', () => {
  assert.deepEqual(seededDeck(5), seededDeck(5));
  assert.notDeepEqual(seededDeck(5), seededDeck(6));
  assert.equal(new Set(seededDeck(5)).size, 52);
});
test('three trips means turning the pile over twice', () => {
  const g = { ...deal(seededDeck(5), 1), maxTrips: 3 };
  let overs = 0, turns = 0;
  while (canTurn(g)) { if (!g.stock.length) overs++; turn(g); turns++; }
  assert.equal(overs, 2);
  assert.equal(g.trip, 3);
  assert.equal(g.moves, turns);
  assert.equal(g.waste.length, 24);
});
test('without a trip limit the deck turns for ever', () => {
  const g = deal(seededDeck(5), 3);
  for (let i = 0; i < 100; i++) { assert.ok(canTurn(g)); turn(g); }
});
test('on the last trip, cards already passed are out of reach', () => {
  // Kd is under Qd in the waste and only another trip would bring it back
  const b = { tab: [...filler, '|'], waste: 'Kd Qd', draw: 1 };
  assert.equal(stuck({ ...board(b), trip: 3, maxTrips: 3 }), true);
  assert.equal(stuck({ ...board(b), trip: 2, maxTrips: 3 }), false);
});
test('the move limit stops counting once the game can finish itself', () => {
  const up = board({ tab: ['| Ks', '| Kh', '| Kd', '| Kc'], found: [12, 12, 12, 12] });
  assert.equal(finished(up), true);
  assert.equal(outOfMoves({ ...up, moves: 90, moveLimit: 90 }), false);
  const g = board({ tab: ['2s | Ks'] });
  assert.equal(outOfMoves({ ...g, moves: 89, moveLimit: 90 }), false);
  assert.equal(outOfMoves({ ...g, moves: 90, moveLimit: 90 }), true);
  assert.equal(outOfMoves({ ...g, moves: 900 }), false);
});
test('playing a card turns over the one below and counts a move', () => {
  const g = { ...board({ tab: ['2s | 9s', '| 10h'] }), moves: 0 };
  const from = { pile: 'tab', col: 0, idx: 1 };
  assert.equal(legal(g, from, { pile: 'tab', col: 1 }), true);
  assert.equal(legal(g, from, { pile: 'tab', col: 0 }), false);
  assert.equal(legal(g, from, { pile: 'found' }), false);
  assert.equal(legal(g, { pile: 'tab', col: 0, idx: 0 }, { pile: 'found' }), false); // face down
  assert.deepEqual(play(g, from, { pile: 'tab', col: 1 }), { flipped: true });
  assert.deepEqual([g.tab[0], g.tab[1].length, g.hid[0], g.moves], [cards('2s'), 2, 0, 1]);
});
