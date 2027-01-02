// Klondike engine: laying out a deal, and telling when a game can't get any further.
// A card is 0..51: suit = c / 13 (spades, hearts, diamonds, clubs), rank = c % 13 + 1.
(function (global) {
  'use strict';
  const suit = c => Math.floor(c / 13), rank = c => c % 13 + 1, red = c => suit(c) === 1 || suit(c) === 2;
  const MAX_BOARDS = 4000; // give up (and say "not stuck") past this many arrangements

  // `deck` is kept on the game so the same deal can be laid out again
  function deal(deck, draw) {
    const stock = deck.slice(), tab = [], hid = [];
    for (let c = 0; c < 7; c++) { tab.push(stock.splice(0, c + 1)); hid.push(c); }
    return { draw, deck: deck.slice(), stock, waste: [], found: [[], [], [], []], tab, hid, moves: 0, trip: 1, elapsed: 0, counted: false };
  }

  // A repeatable shuffle, so a campaign stage is just a number
  function seededDeck(seed) {
    let s = seed >>> 0 || 1;
    const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const a = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* Moves. `from` is { pile: 'waste' | 'found' | 'tab', col, idx }, `to` is { pile: 'found' | 'tab', col }.
     Bosses can set `maxTrips` (times through the deck; `trip` counts from 1) and `moveLimit`. */
  const lastTrip = g => !!g.maxTrips && (g.trip || 1) >= g.maxTrips;
  const canTurn = g => g.stock.length > 0 || (g.waste.length > 0 && !lastTrip(g));
  function turn(g) {
    if (g.stock.length) for (let k = 0; k < g.draw && g.stock.length; k++) g.waste.push(g.stock.pop());
    else { g.stock = g.waste.reverse(); g.waste = []; g.trip = (g.trip || 1) + 1; }
    g.moves++;
  }
  const pile = (g, at) => (at.pile === 'waste' ? g.waste : at.pile === 'found' ? g.found[at.col] : g.tab[at.col]);
  function legal(g, from, to) {
    const arr = pile(g, from), c = arr[from.idx], alone = from.idx === arr.length - 1;
    if (c === undefined || (from.pile === 'tab' ? from.idx < g.hid[from.col] : !alone)) return false;
    if (to.pile === 'found') return alone && from.pile !== 'found' && g.found[suit(c)].length === rank(c) - 1;
    if (from.pile === 'tab' && from.col === to.col) return false;
    const col = g.tab[to.col], top = col[col.length - 1];
    return col.length ? red(top) !== red(c) && rank(top) === rank(c) + 1 : rank(c) === 13;
  }
  function play(g, from, to) {
    const ids = pile(g, from).splice(from.idx);
    (to.pile === 'found' ? g.found[suit(ids[0])] : g.tab[to.col]).push(...ids);
    let flipped = false;
    if (from.pile === 'tab') {
      const col = g.tab[from.col];
      if (col.length && g.hid[from.col] >= col.length) { g.hid[from.col] = col.length - 1; flipped = true; }
    }
    g.moves++;
    return { flipped };
  }
  // Every card face up and no deck left: the rest plays itself, so a move limit no longer matters
  const finished = g => !g.stock.length && !g.waste.length && g.hid.every(h => h === 0);
  const outOfMoves = g => !!g.moveLimit && g.moves >= g.moveLimit && !finished(g);

  // Every deck card that comes to the top by turning cards: the rest of this pass, then any full pass after it
  function deckCards(g) {
    const order = [...g.waste, ...g.stock.slice().reverse()], n = order.length, out = new Set();
    if (g.waste.length) out.add(order[g.waste.length - 1]);
    for (const from of lastTrip(g) ? [g.waste.length] : [g.waste.length, 0]) for (let at = from; at < n;) { at = Math.min(n, at + g.draw); out.add(order[at - 1]); }
    return [...out];
  }

  // Getting somewhere means turning over a hidden card or playing one from the deck; a win needs both to run out.
  // Tries every way of moving the face-up cards about, and is only true when none of them leads to either.
  const stuck = g => !route(g, deckCards(g));
  // The first move of the shortest way to get somewhere without turning the deck: { from, to }, or null
  function nextStep(g) {
    const way = route(g, g.waste.slice(-1));
    return way && way.from ? way : null;
  }
  // null when nothing leads anywhere, else the first move on the way ({} when there is a way but no move to name)
  function route(g, deck) {
    if (!deck.length && g.hid.every(h => h === 0)) return {}; // all face up: the game finishes itself
    const start = { found: g.found.map(f => f.length), cols: g.tab.map((c, i) => ({ hidden: g.hid[i] > 0, up: c.slice(g.hid[i]) })) };
    const key = s => s.found.join() + '/' + s.cols.map(c => (c.hidden ? 'h' : '') + c.up.join()).sort().join('/');
    const seen = new Set([key(start)]), queue = [start];
    for (let q = 0; q < queue.length; q++) {
      const s = queue[q];
      const home = c => s.found[suit(c)] === rank(c) - 1;
      const fits = (c, col) => {
        if (!col.up.length) return !col.hidden && rank(c) === 13;
        const top = col.up[col.up.length - 1];
        return red(top) !== red(c) && rank(top) === rank(c) + 1;
      };
      const use = deck.find(c => home(c) || s.cols.some(col => fits(c, col)));
      if (use !== undefined) return s.first || { from: { pile: 'waste', idx: g.waste.length - 1 }, to: home(use) ? { pile: 'found' } : { pile: 'tab', col: s.cols.findIndex(col => fits(use, col)) } };
      const at = (col, i) => ({ pile: 'tab', col, idx: g.hid[col] + i }); // only right on the board as it stands, which is all `first` needs
      const next = (found, change, step) => {
        const n = { first: s.first || step, found, cols: s.cols.map((c, i) => (change[i] ? { hidden: c.hidden, up: change[i] } : c)) }, k = key(n);
        if (!seen.has(k)) { seen.add(k); queue.push(n); }
      };
      const foundWith = (f, d) => s.found.map((n, i) => (i === f ? n + d : n));
      for (let a = 0; a < 7; a++) {
        const { hidden, up } = s.cols[a];
        if (!up.length) continue;
        const last = up[up.length - 1];
        if (home(last)) {
          const step = { from: at(a, up.length - 1), to: { pile: 'found' } };
          if (hidden && up.length === 1) return s.first || step;
          next(foundWith(suit(last), 1), { [a]: up.slice(0, -1) }, step);
        }
        for (let i = 0; i < up.length; i++) for (let b = 0; b < 7; b++) {
          if (b === a || !fits(up[i], s.cols[b])) continue;
          const step = { from: at(a, i), to: { pile: 'tab', col: b } };
          if (i === 0 && hidden) return s.first || step;
          if (i === 0 && !s.cols[b].up.length) continue; // a whole column into an empty one changes nothing
          next(s.found, { [a]: up.slice(0, i), [b]: [...s.cols[b].up, ...up.slice(i)] }, step);
        }
      }
      for (let f = 0; f < 4; f++) {
        if (!s.found[f]) continue;
        const c = f * 13 + s.found[f] - 1;
        for (let b = 0; b < 7; b++) if (fits(c, s.cols[b])) next(foundWith(f, -1), { [b]: [...s.cols[b].up, c] }, { from: { pile: 'found', col: f, idx: s.found[f] - 1 }, to: { pile: 'tab', col: b } });
      }
      if (queue.length > MAX_BOARDS) return {};
    }
    return null;
  }

  // A board out of a save, before it is trusted: every card once, and each pile in a shape the game can draw
  function validBoard(g) {
    if (!g || typeof g !== 'object') return false;
    const piles = (p, n) => Array.isArray(p) && p.length === n && p.every(Array.isArray);
    if (!Array.isArray(g.stock) || !Array.isArray(g.waste) || !piles(g.found, 4) || !piles(g.tab, 7) || !Array.isArray(g.hid) || g.hid.length !== 7) return false;
    const cards = [...g.stock, ...g.waste, ...g.found.flat(), ...g.tab.flat()];
    return cards.length === 52 && new Set(cards).size === 52 && cards.every(c => Number.isInteger(c) && c >= 0 && c < 52)
      && g.found.every((f, s) => f.every((c, k) => c === s * 13 + k))
      && g.hid.every((h, t) => Number.isInteger(h) && h >= 0 && h <= Math.max(0, g.tab[t].length - 1)) && Number.isFinite(g.moves);
  }

  global.Solitaire = { deal, seededDeck, canTurn, turn, legal, play, finished, outOfMoves, deckCards, stuck, nextStep, validBoard };
})(typeof window !== 'undefined' ? window : globalThis);
