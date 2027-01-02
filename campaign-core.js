// Campaign rules shared by Mahjong and Solitaire: realms, bosses, unlocking, stars and rewards. No screens in here.
// `cleared` is what a save holds: { 'realm-stage': { stars, best, clears } }, both counted from 0.
(function (global) {
  'use strict';
  const STAGES = 10, BOSS = STAGES - 1; // the last stage of a realm is its boss

  const REALMS = {
    mahjong: [
      { seal: '茶', name: 'Tea Garden', lore: 'Small, flat boards to warm up on', boss: 'The Teahouse Cat', bossSeal: '猫', rules: ['noHints'], perStar: 5 },
      { seal: '市', name: 'Night Market', lore: 'Tiles start to pile up in two layers', boss: 'The Market Tanuki', bossSeal: '狸', rules: ['noShuffle'], perStar: 7 },
      { seal: '灯', name: 'Lantern Town', lore: 'Fuller boards with more to dig through', boss: 'The Lantern Shadow', bossSeal: '影', rules: ['faceDown'], perStar: 9 },
      { seal: '城', name: 'Hill Castle', lore: 'Big boards where the order matters', boss: 'The Castle Samurai', bossSeal: '侍', rules: ['undo3'], perStar: 12 },
      { seal: '寺', name: 'Summit Temple', lore: 'Tall stacks that punish a careless match', boss: 'The Temple Dragon', bossSeal: '龍', rules: ['faceDown', 'noShuffle'], perStar: 16 },
    ],
    solitaire: [
      { seal: '紙', name: 'Paper Village', lore: 'Gentle deals, one card at a time', boss: 'The Paper Crane', bossSeal: '鶴', rules: ['noHints'], perStar: 7 },
      { seal: '川', name: 'Willow River', lore: 'Easy deals with a few snags', boss: 'The River Turtle', bossSeal: '亀', rules: ['undo3'], perStar: 9 },
      { seal: '橋', name: 'Moon Bridge', lore: 'Deals that need some planning', boss: 'The Bridge Oni', bossSeal: '鬼', rules: ['trips3'], perStar: 11 },
      { seal: '霧', name: 'Mist Forest', lore: 'The deck now turns three cards at a time', boss: 'The Mist Fox', bossSeal: '狐', rules: ['moves'], perStar: 14 },
      { seal: '月', name: 'Moon Palace', lore: 'Hard deals, three cards at a time', boss: 'The Moon Princess', bossSeal: '姫', rules: ['trips3'], perStar: 17 },
    ],
  };
  const RULES = {
    noHints: { name: 'No hints', text: 'The hint button is put away.' },
    noShuffle: { name: 'No reshuffles', text: 'The tiles stay where they were dealt. You can still undo or start again.' },
    undo3: { name: 'Three undos', text: 'You can take back three moves in the whole game.' },
    faceDown: { name: 'Face-down tiles', text: 'A tile only turns over once it is free.' },
    trips3: { name: 'Three trips', text: 'You can go through the deck three times, then it stays empty.' },
    moves: { name: 'Move limit', text: 'Solve it before your moves run out. Turning the deck counts as a move, and undo does not give one back.' },
  };

  const stageId = (r, s) => `${r}-${s}`;
  const realmOpen = (cleared, r) => r === 0 || !!cleared[stageId(r - 1, BOSS)];
  const stageOpen = (cleared, r, s) => realmOpen(cleared, r) && (s === 0 || !!cleared[stageId(r, s - 1)]);
  // The first stage that is open but not cleared yet; null once the campaign is finished
  function next(cleared) {
    for (let r = 0; r < 5; r++) for (let s = 0; s < STAGES; s++) if (!cleared[stageId(r, s)]) return stageOpen(cleared, r, s) ? { r, s } : null;
    return null;
  }
  const starsIn = (cleared, r) => Array.from({ length: STAGES }, (_, s) => (cleared[stageId(r, s)] || {}).stars || 0).reduce((a, b) => a + b, 0);
  const starsTotal = cleared => [0, 1, 2, 3, 4].reduce((a, r) => a + starsIn(cleared, r), 0);

  const mahjongStars = (hints, shuffles) => (hints + shuffles === 0 ? 3 : hints + shuffles <= 2 ? 2 : 1);
  const solitaireStars = (hints, undos) => (hints === 0 && undos <= 5 ? 3 : hints <= 2 && undos <= 15 ? 2 : 1);

  // Gold for stars not earned before, plus a fifth of a star's gold for any replay; XP every time. Bosses pay double.
  function payout(game, r, s, stars, prev) {
    const per = REALMS[game][r].perStar, mult = s === BOSS ? 2 : 1;
    return {
      gold: Math.round(per * mult * Math.max(0, stars - (prev ? prev.stars : 0)) + (prev ? per * 0.2 : 0)),
      xp: Math.round(per * 6 * mult * [0.5, 0.75, 1][stars - 1]),
    };
  }
  function record(cleared, r, s, stars, seconds) {
    const id = stageId(r, s), p = cleared[id];
    return { ...cleared, [id]: { stars: Math.max(stars, p ? p.stars : 0), best: p ? Math.min(p.best, seconds) : seconds, clears: (p ? p.clears : 0) + 1 } };
  }
  // What to deal for a stage. Each has three versions, and every win moves on to the next one.
  function spec(stages, game, r, s, clears) {
    const { seeds, limits, ...rest } = stages[game][r][s], v = clears % seeds.length, boss = s === BOSS;
    return { r, s, boss, rules: boss ? REALMS[game][r].rules : [], v, seed: seeds[v], ...rest, ...(limits ? { moveLimit: limits[v] } : {}) };
  }

  /* ---------- Trusting a save ---------- */
  const count = n => Number.isInteger(n) && n >= 0;
  // Keeps the stages that make sense, so one damaged entry can't shut the map
  function clean(cleared) {
    const out = {};
    for (const [id, c] of Object.entries(cleared && typeof cleared === 'object' ? cleared : {})) {
      if (!/^[0-4]-[0-9]$/.test(id) || !c || !(c.stars >= 1)) continue;
      out[id] = { stars: Math.min(3, Math.floor(c.stars)), best: Number.isFinite(c.best) ? c.best : 0, clears: count(c.clears) && c.clears ? c.clears : 1 };
    }
    return out;
  }
  // The part of a stage in play both games share; each game checks its own board
  const validStage = (game, g) => !!g && count(g.r) && count(g.s) && g.r < REALMS[game].length && g.s <= BOSS && count(g.v) && Number.isFinite(g.elapsed) && count(g.hints) && count(g.undos);

  global.Campaign = { clean, validStage, STAGES, BOSS, REALMS, RULES, stageId, realmOpen, stageOpen, next, starsIn, starsTotal, mahjongStars, solitaireStars, payout, record, spec };
})(typeof window !== 'undefined' ? window : globalThis);
