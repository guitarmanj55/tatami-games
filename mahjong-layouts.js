// Boards used only by the Mahjong campaign, in the same shape as LAYOUTS in mahjong-core.js. Load this before it.
// At most 8 tiles wide and 10 tall, so the faces stay readable on a phone. scripts/campaign/plan.mjs says which stage uses which.
(function (global) {
  'use strict';
  global.MahjongLayouts = [
    /* Tea Garden: one layer */
    { id: 'steps', name: 'Stepping Stones', layers: [
      { ox: 0, oy: 0, rows: ['XXX.....', 'XXXX....', '.XXXX...', '..XXXX..', '...XXXX.', '....XXXX', '.....XXX'] },
    ] },
    { id: 'fan', name: 'Folding Fan', layers: [
      { ox: 0, oy: 0, rows: ['XXXXXXXX', '.XXXXXX.', '.XXXXXX.', '..XXXX..', '..XXXX..', '...XX...'] },
    ] },
    { id: 'gate', name: 'Garden Gate', layers: [
      { ox: 0, oy: 0, rows: ['XXXXXXXX', '.XX..XX.', '.XXXXXX.', '.XX..XX.', '.XX..XX.', '.XX..XX.', '.XX..XX.'] },
    ] },
    { id: 'pond', name: 'Lily Pond', layers: [
      { ox: 0, oy: 0, rows: ['..XXXX..', '.XX..XX.', 'XX....XX', 'XX.XX.XX', 'XX....XX', '.XX..XX.', '..XXXX..'] },
    ] },
    { id: 'lattice', name: 'Lattice Screen', layers: [
      { ox: 0, oy: 0, rows: ['XX.XX.XX', '.XXXXXX.', 'XX.XX.XX', '.XXXXXX.', 'XX.XX.XX', '.XXXXXX.'] },
    ] },
    { id: 'cat', name: 'The Cat', layers: [
      { ox: 0, oy: 0, rows: ['X......X', 'XX....XX', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..'] },
    ] },

    /* Night Market: two layers */
    { id: 'stall', name: 'Market Stall', layers: [
      { ox: 0, oy: 0, rows: ['XXXXXXXX', '.XXXXXX.', '.XX..XX.', '.XX..XX.', 'XXXXXXXX', 'XXXXXXXX'] },
      { ox: 2, oy: 8, rows: ['XXXXXX', '..XX..'] },
    ] },
    { id: 'bridge', name: 'Arched Bridge', layers: [
      { ox: 0, oy: 0, rows: ['..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XXX..XXX', 'XX....XX', 'XX....XX'] },
      { ox: 2, oy: 0, rows: ['.XXXX.', 'XXXXXX', 'XX..XX'] },
    ] },
    { id: 'parasol', name: 'Paper Parasol', layers: [
      { ox: 0, oy: 0, rows: ['...XX...', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', '...XX...', '...XX...', '...XX...', '..XX....'] },
      { ox: 2, oy: 2, rows: ['.XXXX.', 'XXXXXX', 'XXXXXX'] },
    ] },
    { id: 'wave', name: 'Great Wave', layers: [
      { ox: 0, oy: 0, rows: ['..XXX...', '.XXXXX..', 'XXX.XXXX', 'XX...XXX', 'XXXXXXXX', 'XXXXXXXX'] },
      { ox: 1, oy: 8, rows: ['XXXXXXX', 'XXXXXXX'] },
    ] },
    { id: 'drum', name: 'Festival Drum', layers: [
      { ox: 0, oy: 0, rows: ['.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.'] },
      { ox: 4, oy: 4, rows: ['XXXX', 'XXXX', 'XXXX'] },
    ] },

    /* Lantern Town: three layers, about the size of Garden */
    { id: 'lantern', name: 'Paper Lantern', layers: [
      { ox: 0, oy: 0, rows: ['...XX...', '..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...'] },
      { ox: 2, oy: 4, rows: ['.XXXX.', 'XXXXXX', 'XXXXXX', 'XXXXXX', '.XXXX.'] },
      { ox: 6, oy: 8, rows: ['XX', 'XX'] },
    ] },
    { id: 'boat', name: 'River Boat', layers: [
      { ox: 0, oy: 0, rows: ['...XX...', '...XXXX.', '...XXXX.', '...XX...', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '.XXXXXX.'] },
      { ox: 2, oy: 8, rows: ['XXXXXX', 'XXXXXX', '.XXXX.'] },
      { ox: 6, oy: 2, rows: ['XXXX', 'XXXX'], z: 1 },
      { ox: 4, oy: 8, rows: ['XXXX', 'XXXX'], z: 2 },
    ] },
    { id: 'moth', name: 'The Moth', layers: [
      { ox: 0, oy: 0, rows: ['XX....XX', 'XXX..XXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXX..XXX'] },
      { ox: 0, oy: 2, rows: ['XX....XX', 'XXX..XXX', '.XXXXXX.', '..XXXX..', '.XXXXXX.', 'XXX..XXX'] },
      { ox: 6, oy: 6, rows: ['XX', 'XX'] },
    ] },

    /* Hill Castle */
    { id: 'moat', name: 'Castle Moat', layers: [
      { ox: 0, oy: 0, rows: ['XXXXXXXX', 'XX....XX', 'XX.XX.XX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XX.XX.XX', 'XX....XX', 'XXXXXXXX'] },
      { ox: 0, oy: 0, rows: ['XXXXXXXX', 'X......X', '........', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '........', 'X......X', 'XXXXXXXX'] },
      { ox: 4, oy: 6, rows: ['XXXX', 'XXXX', 'XXXX', 'XXXX'] },
    ] },
    { id: 'watchtower', name: 'Watchtower', layers: [
      { ox: 0, oy: 0, rows: ['..XXXX..', '..XXXX..', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.'] },
      { ox: 2, oy: 0, rows: ['.XXXX.', '.XXXX.', '.XXXX.', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX'] },
      { ox: 4, oy: 4, rows: ['.XX.', 'XXXX', 'XXXX', 'XXXX', 'XXXX'] },
    ] },
    { id: 'helmet', name: 'The Helmet', layers: [
      { ox: 0, oy: 0, rows: ['XX....XX', 'XXX..XXX', '.XXXXXX.', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..'] },
      { ox: 2, oy: 4, rows: ['XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', '.XXXX.'] },
      { ox: 4, oy: 6, rows: ['XXXX', 'XXXX', 'XXXX', 'XXXX'] },
      { ox: 6, oy: 8, rows: ['XX', 'XX'] },
    ] },

    /* Summit Temple */
    { id: 'bell', name: 'Temple Bell', layers: [
      { ox: 0, oy: 0, rows: ['..XXXX..', '.XXXXXX.', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '...XX...'] },
      { ox: 2, oy: 2, rows: ['.XXXX.', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX'] },
      { ox: 4, oy: 4, rows: ['XXXX', 'XXXX', 'XXXX', 'XXXX', 'XXXX', 'XXXX'] },
      { ox: 6, oy: 6, rows: ['XX', 'XX', 'XX'] },
    ] },
    { id: 'dragon', name: 'The Dragon', layers: [
      { ox: 0, oy: 0, rows: ['XXXXXX..', 'XXXXXXX.', '.XXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXX.', '.XXXXXXX', '..XXXXXX'] },
      { ox: 2, oy: 2, rows: ['XXXXX.', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXX.', '.XXXX.'] },
      { ox: 4, oy: 6, rows: ['XXXX', 'XXXX', 'XXXX', 'XXXX'] },
      { ox: 6, oy: 8, rows: ['XX', 'XX'] },
      { ox: 6, oy: 9, rows: ['XX'] },
    ] },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
