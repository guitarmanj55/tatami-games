// Every shipped stage is dealt here and won by the game's own rules, so no campaign can hold an impossible one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import '../solitaire-core.js';
import '../campaign-core.js';
import '../campaign-stages.js';
import { BANDS } from '../scripts/campaign/plan.mjs';

const { deal, seededDeck, canTurn, turn, legal, play, finished, outOfMoves } = globalThis.Solitaire;
const C = globalThis.Campaign, STAGES = globalThis.CampaignStages;
const at = (p) => new URL(p, import.meta.url);
const fixture = (g) => JSON.parse(readFileSync(at(`fixtures/${g}-stages.json`), 'utf8'));
const each = (g, fn) => STAGES[g].forEach((R, r) => R.forEach((_, s) => [0, 1, 2].forEach((v) => fn(C.spec(STAGES, g, r, s, v), `${g} ${r + 1}-${s + 1} version ${v + 1}`))));
const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;

function shape(g) {
  assert.equal(STAGES[g].length, 5);
  for (const R of STAGES[g]) {
    assert.equal(R.length, 10);
    const ids = R.flatMap((s) => s.seeds.map((seed) => `${s.layout}:${seed}`));
    assert.equal(new Set(ids).size, 30, 'every version in a realm is different');
  }
}
function climbs(g, rates) {
  const realms = rates.map((R) => average(R.slice(0, 9).flat()));
  for (let r = 1; r < 5; r++) assert.ok(realms[r] < realms[r - 1], `realm ${r + 1} is harder: ${realms}`);
  rates.forEach((R, r) => R.forEach((v, s) => v.forEach((x) => {
    const [lo, hi] = s === 9 ? BANDS[g][r].boss : BANDS[g][r].stages;
    assert.ok(x >= lo && x <= hi, `${g} ${r + 1}-${s + 1}: ${x}% is outside ${lo}-${hi}%`);
  })));
  rates.forEach((R, r) => assert.ok(average(R[9]) <= realms[r] + 0.001, `${g} boss ${r + 1} is at least as hard as its realm`));
}

test('five realms of ten solitaire stages, three different deals each', () => shape('solitaire'));
test('every solitaire version replays to a win under its rule', () => {
  const proof = fixture('solitaire');
  each('solitaire', (sp, name) => {
    const g = { ...deal(seededDeck(sp.seed), sp.draw), maxTrips: sp.rules.includes('trips3') ? 3 : undefined, moveLimit: sp.moveLimit };
    const line = proof[sp.r][sp.s][sp.v];
    const place = (t, top) => {
      if (t === 'w') return { pile: 'waste', idx: g.waste.length - 1 };
      if (t[0] === 'f') return { pile: 'found', col: +t[1], idx: g.found[+t[1]].length - 1 };
      const [col, idx] = t.split('.').map(Number);
      return { pile: 'tab', col, idx: idx ?? top(col) };
    };
    for (const step of line.steps.split(' ')) {
      assert.ok(!outOfMoves(g), `${name} runs out of moves`);
      if (step[0] === 't') { for (let k = +step.slice(1); k; k--) { assert.ok(canTurn(g), `${name} can't turn`); turn(g); } continue; }
      const [a, b] = step.split('>'), from = place(a, (c) => g.tab[c].length - 1), to = b === 'f' ? { pile: 'found' } : { pile: 'tab', col: +b };
      assert.ok(legal(g, from, to), `${name} illegal ${step}`);
      play(g, from, to);
    }
    assert.ok(finished(g) && !outOfMoves(g), `${name} isn't won`);
    assert.equal(g.moves, line.moves, name);
  });
});
test('the move-limit boss leaves room to spare', () => {
  fixture('solitaire')[3][9].forEach((line, v) => assert.equal(STAGES.solitaire[3][9].limits[v], Math.ceil(line.moves * 1.4 / 10) * 10));
});
test('solitaire gets harder', () => climbs('solitaire', fixture('solitaire').map((R) => R.map((v) => v.map((x) => x.rate)))));
test('the stage file is under 50KB', () => assert.ok(statSync(at('../campaign-stages.js')).size < 50_000));
