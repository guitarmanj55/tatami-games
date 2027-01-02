// Laptop only: measures how hard a Mahjong deal is, by taking open pairs at random and seeing how often the board clears.
import '../../mahjong-layouts.js';
import '../../mahjong-core.js';
import { rng } from './rng.mjs';

const { layoutById, build, deal, isFree, matchKey, freePairs } = globalThis.Mahjong;
export const boardOf = (id) => build(layoutById(id));
export const startPairs = (B, seed) => freePairs(B, deal(B, seed)).length;

export function openRate(B, seed, games = 150) {
  const dealt = deal(B, seed).map(matchKey), rnd = rng(seed ^ 0x5bd1e995), n = dealt.length;
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const present = new Array(n).fill(true);
    let left = n;
    while (left) {
      const byFace = new Map();
      for (let i = 0; i < n; i++) {
        if (!present[i] || !isFree(B, i, present)) continue;
        if (!byFace.has(dealt[i])) byFace.set(dealt[i], []);
        byFace.get(dealt[i]).push(i);
      }
      const pairs = [];
      for (const list of byFace.values()) for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) pairs.push([list[a], list[b]]);
      if (!pairs.length) break;
      const [a, b] = pairs[Math.floor(rnd() * pairs.length)];
      present[a] = present[b] = false;
      left -= 2;
    }
    if (!left) wins++;
  }
  return Math.round(wins / games * 100);
}
