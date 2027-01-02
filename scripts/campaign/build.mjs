// Picks the campaign stages and writes campaign-stages.js. Run on the laptop, one game at a time:
//   node scripts/campaign/build.mjs solitaire
//   node scripts/campaign/build.mjs mahjong
// Each realm is searched in its own worker. Seeds are walked in order until there are enough, so a rebuild gives the same file.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { BANDS, BOSS_RULES, MAHJONG_PLAN } from './plan.mjs';

const root = new URL('../../', import.meta.url), OUT = new URL('campaign-stages.js', root), FIX = new URL('tests/fixtures/', root);
const VERSIONS = 3, MAX_TRIES = 3000;
const inBand = (x, [lo, hi]) => x >= lo && x <= hi;
// Evenly spaced picks from a list sorted easiest first
const spread = (list, n) => Array.from({ length: n }, (_, i) => list[Math.round(i * (list.length - 1) / (n - 1))]);
const fill = (what, need, from, test) => {
  const got = [];
  let seed = from;
  for (; got.length < need; seed++) {
    if (seed - from > MAX_TRIES) throw new Error(`${what}: only ${got.length} of ${need} after ${MAX_TRIES} seeds`);
    const hit = test(seed);
    if (hit) got.push(hit);
  }
  return { got, tried: seed - from };
};

async function solitaireRealm(r) {
  const { solve, playerRate } = await import('./solver.mjs');
  const draw = r < 3 ? 1 : 3, rule = { draw }, band = BANDS.solitaire[r];
  const near = [band.stages[0] - 20, band.stages[1] + 20];
  const main = fill(`solitaire realm ${r + 1}`, 40, r * 1e6 + 1, (seed) => {
    if (!inBand(playerRate(seed, rule, 20), near)) return null; // a quick look first
    const rate = playerRate(seed, rule);
    if (!inBand(rate, band.stages)) return null;
    const line = solve(seed, rule);
    return line && { seed, rate, ...line };
  });
  const picks = spread(main.got.sort((a, b) => b.rate - a.rate || a.seed - b.seed), 9 * VERSIONS);
  const stages = Array.from({ length: 9 }, (_, s) => picks.slice(s * VERSIONS, (s + 1) * VERSIONS));
  const bossRule = { draw, ...BOSS_RULES[r] };
  const boss = fill(`solitaire boss ${r + 1}`, VERSIONS, r * 1e6 + 500001, (seed) => {
    const line = solve(seed, bossRule);
    if (!line) return null;
    const moveLimit = bossRule.moves && Math.ceil(line.moves * 1.4 / 10) * 10;
    const rate = playerRate(seed, { ...bossRule, moveLimit });
    return inBand(rate, band.boss) ? { seed, rate, ...line, moveLimit } : null;
  });
  return {
    note: `${main.tried} + ${boss.tried} seeds`,
    stages: [...stages, boss.got].map((v) => ({ draw, seeds: v.map((x) => x.seed), ...(v[0].moveLimit ? { limits: v.map((x) => x.moveLimit) } : {}) })),
    proof: [...stages, boss.got].map((v) => v.map(({ rate, steps, moves }) => ({ rate, moves, steps }))),
  };
}

async function mahjongRealm(r) {
  const { boardOf, openRate, startPairs } = await import('./tiles.mjs');
  const band = BANDS.mahjong[r], { stages: ids, boss } = MAHJONG_PLAN[r];
  const minPairs = r < 2 ? 3 : 1;
  const notes = [];
  const pick = (id, s, want, need) => {
    const B = boardOf(id);
    const res = fill(`mahjong realm ${r + 1} ${id}`, need, r * 1e6 + s * 1e4 + 1, (seed) => {
      if (startPairs(B, seed) < minPairs) return null;
      if (!inBand(openRate(B, seed, 30), [want[0] - 20, want[1] + 20])) return null;
      const rate = openRate(B, seed);
      return inBand(rate, want) ? { seed, rate } : null;
    });
    notes.push(`${id} ${res.tried}`);
    return res.got;
  };
  // each stage aims at its own slice of the realm's band, so the climb is steady
  const [lo, hi] = band.stages, slice = (hi - lo) / 9;
  const stages = ids.map((id, s) => pick(id, s, [Math.floor(hi - slice * (s + 1)), Math.ceil(hi - slice * s)], VERSIONS));
  const all = [...stages, pick(boss, 9, band.boss, VERSIONS)];
  return {
    note: `seeds tried: ${notes.join(', ')}`,
    stages: all.map((v, s) => ({ layout: s < 9 ? ids[s] : boss, seeds: v.map((x) => x.seed) })),
    proof: all.map((v) => v.map((x) => x.rate)),
  };
}

if (!isMainThread) {
  const { game, r } = workerData;
  parentPort.postMessage(await (game === 'solitaire' ? solitaireRealm : mahjongRealm)(r));
} else {
  const game = process.argv[2];
  if (!['solitaire', 'mahjong'].includes(game)) throw new Error('say which game: solitaire or mahjong');
  const t0 = Date.now();
  const realms = await Promise.all([0, 1, 2, 3, 4].map((r) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { game, r } });
    w.once('message', (m) => {
      const rates = m.proof.map((v) => v.map((x) => x.rate ?? x).join('/')).join('  ');
      console.log(`realm ${r + 1} in ${Math.round((Date.now() - t0) / 1000)}s, ${m.note}\n  wins %: ${rates}`);
      resolve(m);
    });
    w.once('error', reject);
  })));
  if (existsSync(OUT)) await import(pathToFileURL(fileURLToPath(OUT)).href);
  const data = { ...globalThis.CampaignStages, [game]: realms.map((m) => m.stages) };
  const body = Object.keys(data).sort().map((g) => `    ${g}: [\n${data[g].map((R) => `      [\n${R.map((s) => `        ${JSON.stringify(s)},`).join('\n')}\n      ],`).join('\n')}\n    ],`).join('\n');
  writeFileSync(OUT, `// Made by scripts/campaign/build.mjs, which proves every stage can be won. Don't edit by hand.\n// [realm][stage], each with the seeds of its three versions.\n(function (global) {\n  'use strict';\n  global.CampaignStages = {\n${body}\n  };\n})(typeof window !== 'undefined' ? window : globalThis);\n`);
  mkdirSync(FIX, { recursive: true });
  writeFileSync(new URL(`${game}-stages.json`, FIX), JSON.stringify(realms.map((m) => m.proof), null, 1) + '\n');
  console.log(`done in ${Math.round((Date.now() - t0) / 1000)}s`);
}
