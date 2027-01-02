// Laptop only: proves a Klondike deal can be won, and measures how hard it is with a simple automatic player.
// The app never loads this. tests/campaign-stages.test.mjs replays every winning line through the game's own rules.
import '../../solitaire-core.js';
import { rng } from './rng.mjs';

const { deal, seededDeck } = globalThis.Solitaire;
const suit = (c) => Math.floor(c / 13), rank = (c) => c % 13 + 1, red = (c) => suit(c) === 1 || suit(c) === 2;
const COLS = [0, 1, 2, 3, 4, 5, 6];

// `deck` is the order cards come out of it; the first `used` of them are in the waste
function start(seed, draw) {
  const g = deal(seededDeck(seed), draw);
  return { deck: g.stock.slice().reverse(), used: 0, trip: 1, moves: 0, found: [0, 0, 0, 0], tab: g.tab, hid: g.hid, step: null };
}
const won = (s) => !s.deck.length && s.hid.every((h) => h === 0);
const fits = (s, c, k) => {
  const col = s.tab[k], top = col[col.length - 1];
  return col.length ? red(top) !== red(c) && rank(top) === rank(c) + 1 : rank(c) === 13;
};

// Every sensible move as [how good it looks, make it], best first. Turning the deck and playing the card that comes up
// is one move here, costing its turns as well.
function options(s, { draw, maxTrips = Infinity }) {
  const out = [], n = s.deck.length, tight = maxTrips < Infinity;
  const next = (step) => ({ ...s, moves: s.moves + 1, found: s.found.slice(), tab: s.tab.slice(), hid: s.hid.slice(), step });
  const home = (c) => s.found[suit(c)] === rank(c) - 1;
  // nothing could still need this card in the columns
  const safe = (c) => rank(c) <= 2 || (red(c) ? [0, 3] : [1, 2]).every((o) => s.found[o] >= rank(c) - 1);
  for (const a of COLS) {
    const col = s.tab[a];
    if (!col.length) continue;
    const c = col[col.length - 1], turns = s.hid[a] > 0 && s.hid[a] === col.length - 1;
    if (home(c)) out.push([safe(c) ? 100 : turns ? 60 : 25, () => {
      const x = next(`${a}>f`); x.found[suit(c)]++; x.tab[a] = col.slice(0, -1); if (turns) x.hid[a]--; return x;
    }]);
    for (let i = s.hid[a]; i < col.length; i++) for (const b of COLS) {
      if (a === b || !fits(s, col[i], b) || (i === 0 && !s.tab[b].length)) continue;
      const whole = i === s.hid[a];
      if (!whole && !home(col[i - 1])) continue; // splitting a run is only worth it to free the card above
      out.push([!whole ? 15 : i > 0 ? 55 + i : 30, () => {
        const x = next(`${a}.${i}>${b}`); x.tab[a] = col.slice(0, i); x.tab[b] = s.tab[b].concat(col.slice(i)); if (whole && i > 0) x.hid[a]--; return x;
      }]);
    }
  }
  const seen = new Set();
  let at = s.used, turns = 0, trip = s.trip;
  for (let pass = 0; pass < 3; pass++) {
    for (;;) {
      if (at > 0 && !seen.has(at)) {
        seen.add(at);
        const p = at, t = turns, tr = trip, c = s.deck[p - 1];
        const take = (to) => {
          const x = next(`${t ? `t${t} ` : ''}w>${to}`);
          x.deck = s.deck.slice(0, p - 1).concat(s.deck.slice(p)); x.used = p - 1; x.trip = tr; x.moves += t; return x;
        };
        if (home(c)) out.push([(safe(c) ? 90 : 28) - t * 0.1, () => { const x = take('f'); x.found[suit(c)]++; return x; }]);
        for (const b of COLS) {
          if (!fits(s, c, b)) continue;
          out.push([40 - t * 0.3 - (tr - s.trip) * (tight ? 30 : 2), () => { const x = take(b); x.tab[b] = s.tab[b].concat(c); return x; }]);
          if (!s.tab[b].length) break; // one empty column is as good as another
        }
      }
      if (at >= n) break;
      at = Math.min(n, at + draw); turns++;
    }
    if (trip >= maxTrips || !n) break;
    at = 0; turns++; trip++;
  }
  for (let q = 0; q < 4; q++) {
    if (s.found[q] < 2) continue;
    const c = q * 13 + s.found[q] - 1;
    for (const b of COLS) if (s.tab[b].length && fits(s, c, b)) out.push([2, () => { const x = next(`f${q}>${b}`); x.found[q]--; x.tab[b] = s.tab[b].concat(c); return x; }]);
  }
  return out.sort((a, b) => b[0] - a[0]);
}
const keyOf = (s, tight) => s.found.join() + '|' + s.tab.map((c, i) => s.hid[i] + ':' + c.slice(s.hid[i]).join()).sort().join('/') + `|${s.deck.length},${s.used}${tight ? `,${s.trip}` : ''}`;

// Depth first, best-looking move first. Gives up after `budget` boards: another seed is quicker than a deeper search.
// Returns { steps, moves } or null when no win was found, which doesn't prove there is none.
export function solve(seed, rule, budget = 2000) {
  const seen = new Set(), path = [], stack = [[[0, () => start(seed, rule.draw)]]];
  for (let boards = 0; stack.length;) {
    const top = stack[stack.length - 1];
    if (!top.length) { stack.pop(); path.pop(); continue; }
    const s = top.shift()[1](), k = keyOf(s, rule.maxTrips);
    if (seen.has(k)) continue;
    seen.add(k);
    if (won(s)) return { steps: [...path, s.step].filter(Boolean).join(' '), moves: s.moves };
    if (++boards > budget) return null;
    path.push(s.step);
    stack.push(options(s, rule));
  }
  return null;
}

function playOnce(seed, rule, rnd) {
  const noise = rule.maxTrips ? 12 : 30, seen = new Set();
  let s = start(seed, rule.draw);
  for (let n = 0; n < 250; n++) {
    if (won(s)) return true;
    if (rule.moveLimit && s.moves >= rule.moveLimit) return false;
    seen.add(keyOf(s));
    const ms = options(s, rule).map(([p, f]) => [p + rnd() * noise, f]).sort((a, b) => b[0] - a[0]);
    const to = ms.map(([, f]) => f).find((f) => !seen.has(keyOf(f())));
    if (!to) return false;
    s = to();
  }
  return false;
}
// How many games in a hundred the simple player wins
export function playerRate(seed, rule, games = 100) {
  const rnd = rng(seed ^ 0x5bd1e995);
  let wins = 0;
  for (let i = 0; i < games; i++) if (playOnce(seed, rule, rnd)) wins++;
  return Math.round(wins / games * 100);
}
