// The campaign's screens and flows on the phone, for Mahjong and Solitaire alike. Used by e2e.mjs.
import '../mahjong-layouts.js';
import '../mahjong-core.js';
import '../solitaire-core.js';
import '../campaign-core.js';
import '../campaign-stages.js';

const C = globalThis.Campaign, MJ = globalThis.Mahjong, SOL = globalThis.Solitaire;
const PROFILE = 'tatami.sudoku.v1';
const sleep = (page, ms) => page.waitForTimeout(ms);
const read = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const spec = (game, r, s, v = 0) => C.spec(globalThis.CampaignStages, game, r, s, v);
/** The first `n` stages won, with a mix of stars */
export const won = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [C.stageId(Math.floor(i / 10), i % 10), { stars: 3 - (i % 3), best: 95 + i, clears: 1 }]));

const mahjong = {
  game: 'mahjong', path: '/mahjong.html', key: 'tatami.mahjong.v1', stats: { played: 4, won: 2, streak: 2, bestStreak: 2 },
  stage(r, s) {
    const sp = spec('mahjong', r, s);
    return { r, s, v: sp.v, layout: sp.layout, faces: MJ.deal(MJ.build(MJ.layoutById(sp.layout)), sp.seed), history: [], elapsed: 42, hints: 0, shuffles: 0, undos: 0 };
  },
  free: () => ({ layout: 'garden', faces: MJ.deal(MJ.build(MJ.layoutById('garden')), 5), history: [], elapsed: 75, hints: 1, shuffles: 0, counted: true }),
  // pairs to take, in order, to clear a stage
  order: (g) => MJ.dealWithOrder(MJ.build(MJ.layoutById(g.layout)), spec('mahjong', g.r, g.s).seed).order,
  // every match made but the last `left`
  nearly(r, s, left = 1) {
    const g = this.stage(r, s), take = this.order(g);
    for (const [a, b] of take.slice(0, take.length - left)) { g.history.push([a, b, g.faces[a], g.faces[b]]); g.faces[a] = g.faces[b] = -1; }
    return g;
  },
  finished(r, s) { return this.nearly(r, s, 0); },
  async finish(page) { // plays the last pair
    for (const t of await page.locator('#board .mt:not(.gone)').all()) await t.click();
  },
  async move(page, g) { for (const i of this.order(g)[0]) await page.click(`#board .mt[data-i="${i}"]`); },
  stuck(r, s) {
    const g = this.stage(r, s), keep = [0, g.faces.findIndex((f) => !MJ.matches(f, g.faces[0]))], gone = g.faces.map((_, i) => i).filter((i) => !keep.includes(i));
    for (let k = 0; k < gone.length; k += 2) g.history.push([gone[k], gone[k + 1], g.faces[gone[k]], g.faces[gone[k + 1]]]);
    g.faces = g.faces.map((f, i) => (keep.includes(i) ? f : -1));
    return g;
  },
  broken: (g) => ({ ...g, faces: g.faces.slice(1) }),
  position: (g) => [g.faces, g.history, g.hints, g.shuffles],
};
const solitaire = {
  game: 'solitaire', path: '/solitaire.html', key: 'tatami.solitaire.v1', stats: { played: 4, won: 2, streak: 2, bestStreak: 2 },
  stage(r, s) {
    const sp = spec('solitaire', r, s);
    return { ...SOL.deal(SOL.seededDeck(sp.seed), sp.draw), r, s, v: sp.v, elapsed: 42, hints: 0, undos: 0, undo: [], ...(sp.moveLimit ? { moveLimit: sp.moveLimit } : {}), ...(sp.rules.includes('trips3') ? { maxTrips: 3 } : {}) };
  },
  free: () => ({ ...SOL.deal(SOL.seededDeck(99), 1), moves: 0, elapsed: 75, counted: true }),
  // all home but the four kings and one queen, which has to be played by hand
  nearly(r, s) {
    const g = this.stage(r, s), home = (n) => Array.from({ length: 4 }, (_, q) => Array.from({ length: n }, (_, k) => q * 13 + k));
    return { ...g, stock: [], waste: [11], found: home(12).map((f, q) => (q ? f : f.slice(0, 11))), tab: [[12], [25], [38], [51], [], [], []], hid: Array(7).fill(0), moves: 99 };
  },
  finished(r, s) {
    return { ...this.nearly(r, s), waste: [], found: Array.from({ length: 4 }, (_, q) => Array.from({ length: 13 }, (_, k) => q * 13 + k)), tab: Array(7).fill([]) };
  },
  async finish(page) { await page.click('.pc[data-id="11"]'); },
  async move(page) { await page.click('[data-slot="stock"]', { force: true }); },
  // nothing fits anywhere, and no deck is left
  stuck(r, s) {
    const g = this.stage(r, s), c = (name) => 'shdc'.indexOf(name.at(-1)) * 13 + ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(name.slice(0, -1));
    const top = ['9s', '9c', '7s', '7c', '5c', '3c', 'Js'].map(c), under = ['2s', '3s', '4s', '5s', '6s', '8s', '10s'].map(c);
    const rest = Array.from({ length: 52 }, (_, i) => i).filter((x) => !top.includes(x) && !under.includes(x));
    const tab = top.map((t, i) => [...(i === 6 ? rest : []), under[i], t]);
    return { ...g, stock: [], waste: [], found: [[], [], [], []], tab, hid: tab.map((t) => t.length - 1), moves: 60 };
  },
  broken: (g) => ({ ...g, tab: g.tab.slice(1) }),
  position: (g) => [g.tab, g.stock, g.waste, g.found, g.hid, g.moves],
};
export const GAMES = { mahjong, solitaire };

/** Opens a game on a made-up save. `profile` is the shared wallet. */
async function open(page, K, save, profile = { xp: 0, gold: 100 }) {
  await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
  await page.evaluate(([k, v, p, pv]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(v)); localStorage.setItem(p, JSON.stringify(pv)); }, [K.key, { stats: K.stats, ...save }, PROFILE, profile]);
  await page.goto(new URL(K.path, page.url()).href, { waitUntil: 'load' });
}
const campaign = (page) => page.click('[data-go=campaign]');
const modal = (page) => page.locator('#modal:visible').waitFor({ timeout: 5000 });
const playing = async (page, K, g, save = {}) => { await open(page, K, { campaign: won(g.r * 10 + g.s), stage: g, ...save }); await campaign(page); await sleep(page, 700); };
const back = (page) => page.locator('.screen.active .icon-btn').click();

/** Every campaign screen a game has: the menus and maps, then the stages themselves */
export function campaignScreens(K, part) {
  const map = (n) => async (page) => { await open(page, K, { campaign: won(n) }, { xp: 987654, gold: 99999 }); await campaign(page); };
  const pop = (name, go) => ({ name, open: go, overlay: '#modal' });
  if (part === 'map') return [
    { name: 'menu with both games under way', locked: true, open: (page) => open(page, K, { campaign: won(28), stage: K.stage(2, 8), current: { ...K.free(), elapsed: 35999, moves: 1288 } }, { xp: 987654, gold: 99999 }) },
    { name: 'map new', locked: true, open: map(0) },
    { name: 'map part done', locked: true, open: map(25) },
    { name: 'map boss next', locked: true, open: map(39) },
    { name: 'map locked realm', locked: true, open: async (page) => { await map(4)(page); await page.click('[data-realm="1"]'); } },
    { name: 'map complete', locked: true, open: map(50) },
    pop('stage', async (page) => { await map(4)(page); await page.click('[data-stage="3"]'); }),
    pop('boss', async (page) => { await map(49)(page); await page.click('[data-stage="9"]'); }),
    pop('free play', async (page) => { await open(page, K, {}); await page.click('[data-go=free]'); }),
    pop('campaign records', async (page) => { await open(page, K, { campaign: won(25) }); await page.click('[data-go=stats]'); }),
  ];
  return [
    ...[0, 1, 2, 3, 4].map((r) => ({ name: `boss ${r + 1} playing`, locked: true, open: (page) => playing(page, K, K.stage(r, 9)) })),
    pop('boss stuck', async (page) => { await playing(page, K, K.stuck(4, 9)); await modal(page); }),
    pop('stage won', async (page) => { await playing(page, K, K.nearly(0, 0)); await K.finish(page); await modal(page); }),
    pop('stage won again with one star', async (page) => { await playing(page, K, { ...K.nearly(0, 0), hints: 3 }, { campaign: won(1) }); await K.finish(page); await modal(page); }),
    pop('last boss won', async (page) => { await playing(page, K, K.nearly(4, 9)); await K.finish(page); await modal(page); }),
  ];
}

/** What a campaign must get right in either game */
export async function campaignFlow(page, { check }, K) {
  const ok = (name, pass, detail) => check(`${K.game}: ${name}`, pass, detail);

  // free game and stage, side by side
  const free = K.free(), stage = K.stage(0, 1);
  await open(page, K, { campaign: won(1), current: free, stage });
  await campaign(page); await sleep(page, 900);
  await K.move(page, stage); await sleep(page, 400);
  await back(page); await back(page);
  const s1 = await read(page, K.key);
  ok('a stage leaves the free game and its records alone', same(K.position(s1.current), K.position(free)) && same([s1.stats.played, s1.stats.streak, s1.stats.won], [4, 2, 2]), JSON.stringify(s1.stats));
  ok('a move in a stage is saved', !same(K.position(s1.stage), K.position(stage)));
  await page.click('[data-go=resume]'); await sleep(page, 500); await back(page);
  await campaign(page); await sleep(page, 500); await back(page);
  const s2 = await read(page, K.key);
  ok('switching back and forth changes neither game', same([K.position(s2.current), K.position(s2.stage)], [K.position(s1.current), K.position(s1.stage)]));

  // starting another stage asks first
  await page.click('[data-stage="0"]'); await page.click('[data-act=go]');
  ok('starting another stage asks before dropping this one', (await page.locator('#modal h2').textContent()) === 'Leave stage 2?');
  await page.click('[data-act=close]');

  // winning
  await playing(page, K, K.nearly(0, 0));
  await K.finish(page); await modal(page);
  const gold = async () => (await read(page, PROFILE)).gold, per = C.REALMS[K.game][0].perStar;
  ok('winning a stage pays its stars', (await gold()) === 100 + per * 3, `${await gold()}`);
  await page.click('[data-act=map]');
  ok('the won piece turns over', (await page.locator('.cstage.turned.done').count()) === 1);
  ok('the next stage is open', await page.locator('[data-stage="1"]').evaluate((e) => e.classList.contains('next')));
  await page.reload({ waitUntil: 'load' });
  const s3 = await read(page, K.key);
  ok('a win pays once and ends the stage', (await gold()) === 100 + per * 3 && s3.stage === null && s3.campaign['0-0'].clears === 1);

  // closed between the last move and the pop-up
  await playing(page, K, K.finished(0, 0));
  await modal(page);
  ok('a win interrupted by closing still counts', (await read(page, K.key)).campaign['0-0']?.stars >= 1 && (await gold()) > 100);

  // a damaged stage
  await open(page, K, { campaign: won(12), current: free, stage: K.broken(K.stage(1, 2)) });
  await campaign(page);
  ok('a broken stage is dropped on its own', (await page.locator('#screen-map.active').count()) === 1 && (await page.locator('.crealm b').textContent()) === C.REALMS[K.game][1].name);
  await back(page);
  ok('the free game survives a broken stage', (await page.locator('[data-go=resume]').count()) === 1);

  // finishing the lot
  await playing(page, K, K.nearly(4, 9)); await K.finish(page); await modal(page);
  ok('beating the last boss finishes the campaign', (await page.locator('#modal').textContent()).includes('You have finished the campaign'));
  await page.click('[data-act=map]'); await back(page);
  ok('the menu says every realm is cleared', (await page.locator('[data-go=campaign]').textContent()).includes('Every realm cleared'));

  // retry from stuck
  await playing(page, K, K.stuck(0, 3)); await modal(page);
  await page.click('[data-act=retry]'); await sleep(page, 900);
  const s4 = (await read(page, K.key)).stage;
  ok('retry keeps the stage and resets its counts', s4.r === 0 && s4.s === 3 && !s4.hints && !s4.undos && !s4.elapsed);
}

/** Mahjong's own boss rules */
export async function mahjongBosses(page, { check }) {
  const K = mahjong, tool = (t) => page.locator(`[data-tool=${t}]`), undo = tool('undo');
  await playing(page, K, K.stage(0, 9));
  check('mahjong: the first boss puts hints away', await tool('hint').isDisabled());
  await playing(page, K, K.stage(1, 9));
  check('mahjong: the second boss allows no reshuffles', await tool('shuffle').isDisabled());
  await playing(page, K, K.stuck(1, 9)); await modal(page);
  check('mahjong: its stuck pop-up offers no reshuffle', !(await page.locator('[data-act=shuffle]').count()) && (await page.locator('[data-act=undo]').count()) === 1);

  await playing(page, K, K.nearly(3, 9, 8));
  check('mahjong: three undos to start with', (await undo.textContent()).trim() === 'Undo 3');
  await undo.click(); await undo.click();
  await page.reload({ waitUntil: 'load' }); await campaign(page); await sleep(page, 400);
  check('mahjong: used undos stay used after closing', (await undo.textContent()).trim() === 'Undo 1');
  await undo.click();
  check('mahjong: three undos is three', await undo.isDisabled());

  await playing(page, K, K.stage(2, 9));
  const leaks = () => page.locator('#board .mt.blocked').evaluateAll((list) => list.filter((e) => e.firstChild.innerHTML || e.getAttribute('aria-label') !== 'Face-down tile' || (e.dataset.f ?? 'back') !== 'back').length);
  const hidden = await page.locator('#board .mt.back').count();
  check('mahjong: blocked tiles are face down and give nothing away', hidden > 10 && (await leaks()) === 0, `${hidden} face down`);
  await K.move(page, K.stage(2, 9)); await sleep(page, 500);
  check('mahjong: freed tiles turn over, the rest stay hidden', (await leaks()) === 0 && !(await page.locator('#board .mt.back:not(.blocked):not(.gone)').count()));
  await undo.click(); await sleep(page, 300);
  check('mahjong: undo turns tiles back down', (await page.locator('#board .mt.back:not(.gone)').count()) === hidden && (await leaks()) === 0);
}

/** Solitaire's own boss rules */
export async function solitaireBosses(page, { check }) {
  const K = solitaire, tool = (t) => page.locator(`[data-tool=${t}]`), undo = tool('undo'), stock = () => K.move(page);
  const stage = async () => (await read(page, K.key)).stage;
  await open(page, K, {});
  check('solitaire: opens on the menu', (await page.locator('#screen-menu.active').count()) === 1);
  await playing(page, K, K.stage(0, 9));
  check('solitaire: the first boss puts hints away', await tool('hint').isDisabled());

  // undo history and counts
  const g = K.stage(1, 9);
  await playing(page, K, g);
  for (let i = 0; i < 4; i++) { await stock(); await sleep(page, 300); }
  await page.reload({ waitUntil: 'load' }); await campaign(page); await sleep(page, 400);
  check('solitaire: three undos to start with', (await undo.textContent()).trim() === 'Undo 3');
  await undo.click(); await undo.click(); await sleep(page, 300);
  const two = await stage();
  check('solitaire: undo survives closing a stage', two.waste.length === 2 && two.stock.length === 22, `${two.waste.length} in the waste`);
  check('solitaire: undo does not give back undos or moves', two.undos === 2 && two.moves === 4, JSON.stringify([two.undos, two.moves]));
  await undo.click();
  check('solitaire: three undos is three', await undo.isDisabled());
  await playing(page, K, K.stage(1, 1));
  await stock(); await sleep(page, 300); await tool('hint').click(); await undo.click(); await sleep(page, 300);
  check('solitaire: undo does not give back a hint', (await stage()).hints === 1);

  // trips
  const trips = { ...K.stage(2, 9), trip: 3, stock: [], waste: K.stage(2, 9).stock };
  await playing(page, K, trips);
  check('solitaire: the trip shows', (await page.locator('#sol-draw').textContent()) === 'Trip 3 of 3');
  const before = (await stage()).moves; await page.click('[data-slot="stock"]', { force: true }); await sleep(page, 300);
  check('solitaire: a fourth trip is refused', (await stage()).moves === before && (await stage()).stock.length === 0);

  // move limit
  const limit = K.stage(3, 9);
  await playing(page, K, { ...limit, moves: limit.moveLimit - 1 });
  check('solitaire: moves left show', (await page.locator('#sol-draw').textContent()) === '1 moves left' || (await page.locator('#sol-draw').textContent()) === '1 move left');
  await stock(); await stock(); await modal(page);
  check('solitaire: the last move of the limit ends the game', (await page.locator('#modal').textContent()).includes(`You've used all ${limit.moveLimit} moves`) && (await stage()).moves === limit.moveLimit);
  check('solitaire: no undo once the moves are gone', !(await page.locator('[data-act=undo]').count()) && (await page.locator('[data-act=map]').count()) === 1);
  await page.click('[data-act=retry]'); await sleep(page, 900);
  const again = await stage();
  check('solitaire: retry deals the same stage with its limit', again.moves === 0 && again.moveLimit === limit.moveLimit && same(again.tab, limit.tab));
}

/** The hub with a save of each game's. `make` gives one game's save. */
export async function openHub(page, make) {
  await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
  await page.evaluate((list) => { localStorage.clear(); for (const [k, v] of list) localStorage.setItem(k, JSON.stringify(v)); },
    [...Object.values(GAMES).map((K) => [K.key, { stats: K.stats, ...make(K) }]), [PROFILE, { xp: 987654, gold: 99999 }]]);
  await page.reload({ waitUntil: 'load' });
}
export const hubStages = (page) => openHub(page, (K) => ({ campaign: won(28), stage: K.stage(2, 8), current: null }));

/** What the hub says about campaigns, and a backup made in the middle of one */
export async function hubCampaign(page, { check }) {
  const line = (K) => page.locator(`a[href="${K.path.slice(1)}"] small`).textContent();
  for (const K of Object.values(GAMES)) {
    const says = async (name, save, text) => { await openHub(page, () => save); const t = await line(K); check(`hub: ${K.game} card shows ${name}`, t.includes(text), t); };
    await says('a stage in progress', { campaign: won(28), stage: K.stage(2, 8), current: null }, `Campaign: ${C.REALMS[K.game][2].name}, stage 9`);
    await says('a boss in progress', { campaign: won(29), stage: K.stage(2, 9), current: null }, `Campaign: ${C.REALMS[K.game][2].name}, boss`);
    check(`hub: ${K.game} campaign line is not cut off`, await page.locator(`a[href="${K.path.slice(1)}"] small`).evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    await says('campaign stars', { campaign: won(10), stage: null, current: null }, '★ 21 of 150 campaign stars');
  }

  // play a little of each stage, so both saves hold what a real one does
  const before = {};
  await openHub(page, (K) => ({ campaign: won(18), stage: K.stage(1, 8), current: K.free() }));
  for (const K of Object.values(GAMES)) {
    await page.goto(new URL(K.path, page.url()).href, { waitUntil: 'load' });
    await campaign(page); await sleep(page, 900);
    await K.move(page, K.stage(1, 8)); await sleep(page, 500);
    if (K === solitaire) { for (let i = 0; i < 7; i++) { await K.move(page); await sleep(page, 300); } }
    await back(page); await back(page);
    before[K.key] = await read(page, K.key);
  }
  check('backup: the stage itself keeps every undo', before[solitaire.key].stage.undo.length === 8, `${before[solitaire.key].stage.undo.length}`);
  before[solitaire.key].stage.undo.splice(0, 3); // the code holds the last five, so it stays short enough to paste
  await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
  await page.click('[data-go=settings]'); await page.click('[data-act=backup]');
  const code = await page.locator('#modal textarea').inputValue();
  await page.click('[data-act=back]'); await page.click('[data-act=reset]'); await page.locator('#modal .btn.primary, #modal .btn.danger').first().click();
  check('backup: reset wipes both campaigns', (await read(page, solitaire.key)) === null && (await read(page, mahjong.key)) === null);
  await page.click('[data-go=settings]'); await page.click('[data-act=restore]');
  await page.locator('#modal textarea').fill(code); await page.click('[data-act=apply]'); await sleep(page, 300);
  for (const K of Object.values(GAMES)) check(`backup: ${K.game} taken mid-stage restores exactly`, same(await read(page, K.key), before[K.key]));
}

/** Found in review: damaged progress, tools used in the moment after the last move, and losing a game in one tap */
export async function campaignGuards(page, { check }, K) {
  const ok = (name, pass, detail) => check(`${K.game}: ${name}`, pass, detail);
  const errors = []; const note = (e) => errors.push(e.message); page.on('pageerror', note);
  const onMap = () => page.locator('#screen-map.active').count(), playingNow = () => page.locator('#screen-game.active').count();
  const stage = K.stage(1, 2);

  for (const [name, bad] of Object.entries(K.damaged(stage))) {
    await open(page, K, { campaign: won(12), stage: bad }); await campaign(page); await sleep(page, 600);
    ok(`damaged stage (${name}) still lets you into the campaign`, ((await onMap()) || (await playingNow())) === 1 && !(await page.locator('#modal:visible').count()) && !errors.length, errors.splice(0).join(' | '));
  }
  await open(page, K, { campaign: { ...won(3), '0-3': { stars: 9, best: 'x', clears: null }, '9-9': { stars: 1 }, '0-4': 5 } }); await campaign(page);
  ok('damaged progress still opens the map', (await onMap()) === 1 && !errors.length, errors.splice(0).join(' | '));
  ok('damaged progress keeps the good stages', (await page.locator('.cstage.done').count()) === 4);

  await open(page, K, { campaign: won(12), stage: { ...stage, elapsed: 300 } }); await campaign(page); await sleep(page, 500); await back(page);
  await page.click('[data-stage="2"]'); await page.click('[data-act=go]'); await sleep(page, 300);
  ok('starting a stage again asks first', (await page.locator('#modal:visible').count()) === 1 && (await read(page, K.key)).stage.elapsed >= 300);

  await playing(page, K, K.nearly(0, 3));
  const tool = K === mahjong ? 'shuffle' : 'hint';
  await K.finish(page); await page.evaluate((t) => document.querySelector(`[data-tool=${t}]`).click(), tool);
  await modal(page);
  ok('a tool tapped just after the last move costs nothing', (await read(page, K.key)).campaign['0-3'].stars === 3 && (await page.locator('#modal h2').textContent()) === 'Stage cleared!');
  ok('no errors along the way', !errors.length, errors.join(' | '));
  page.off('pageerror', note);
}
/** Fewer than three stars, and replays. The help is really tapped, right up to each limit, and the pay is written out
 *  rather than worked out with the game's own sums. */
async function starWins(page, { check }, K) {
  const text = (sel) => page.locator(sel).textContent();
  let campaign = {};
  for (const { s = 0, help, stars, saved = stars, gold, xp, clears } of K.starWins) {
    const name = `${K.game}: ${s === 9 ? 'boss' : clears > 1 ? `replay ${clears - 1}` : 'first win'} with ${Object.entries(help).map(([k, n]) => `${n} ${k}${n > 1 ? 's' : ''}`).join(' and ') || 'no help'}`;
    if (s === 9) campaign = won(9);
    await playing(page, K, K.lastMove(0, s), { campaign });
    for (const [tool, n] of Object.entries(help)) await K.help(page, tool, n);
    await K.playLast(page); await modal(page);
    const shown = await page.locator('#modal .star.on').count(), xpShown = await text('#modal .rewards .xp'), goldShown = (await text('#modal .rewards .g')).trim();
    check(`${name} shows ${stars} star${stars > 1 ? 's' : ''}`, shown === stars, `${shown}`);
    const wallet = await read(page, PROFILE);
    check(`${name} pays ${gold} gold and ${xp} XP`, goldShown === `+${gold}` && xpShown === `+${xp} XP` && wallet.gold === 100 + gold && wallet.xp === xp, `${goldShown}, ${xpShown}, wallet ${JSON.stringify(wallet)}`);
    campaign = (await read(page, K.key)).campaign;
    const rec = campaign[C.stageId(0, s)];
    check(`${name} saves the best stars, ${saved}`, rec.stars === saved && rec.clears === clears, JSON.stringify(rec));
    const main = await text('#modal .btn.primary'), want = s === 9 ? `Enter ${C.REALMS[K.game][1].name}` : clears > 1 ? 'Play again' : 'Next stage';
    check(`${name} offers "${want}"`, main === want, main);
    await page.click('[data-act=map]');
    const lit = await text(`[data-stage="${s}"] .cstars b`);
    check(`${name} leaves ${saved} on the map`, lit === '★'.repeat(saved), lit);
  }
}
// One stage won again and again, then a boss. Every star pays once, and a replay adds a fifth of a star's gold.
mahjong.starWins = [
  { help: { hint: 3 }, stars: 1, gold: 5, xp: 15, clears: 1 },
  { help: { hint: 1, shuffle: 1 }, stars: 2, gold: 6, xp: 23, clears: 2 },
  { help: { shuffle: 3 }, stars: 1, saved: 2, gold: 1, xp: 15, clears: 3 },
  { help: {}, stars: 3, gold: 6, xp: 30, clears: 4 },
  { help: {}, stars: 3, gold: 1, xp: 30, clears: 5 },
  { s: 9, help: { shuffle: 1 }, stars: 2, gold: 20, xp: 45, clears: 1 },
];
mahjong.lastMove = (r, s) => mahjong.nearly(r, s);
mahjong.playLast = mahjong.finish;
mahjong.help = async (page, tool, n) => { for (let i = 0; i < n; i++) { await page.click(`[data-tool=${tool}]`); await sleep(page, 200); } };
solitaire.starWins = [
  { help: { hint: 3 }, stars: 1, gold: 7, xp: 21, clears: 1 },
  { help: { hint: 2, undo: 15 }, stars: 2, gold: 8, xp: 32, clears: 2 },
  { help: { undo: 16 }, stars: 1, saved: 2, gold: 1, xp: 21, clears: 3 },
  { help: { undo: 5 }, stars: 3, gold: 8, xp: 42, clears: 4 },
  { help: {}, stars: 3, gold: 1, xp: 42, clears: 5 },
  { s: 9, help: { undo: 6 }, stars: 2, gold: 28, xp: 63, clears: 1 },
];
// The queen is still in the deck, so there is a card to turn and take back
solitaire.lastMove = (r, s) => ({ ...solitaire.nearly(r, s), stock: [11], waste: [] });
solitaire.help = async (page, tool, n) => {
  for (let i = 0; i < n; i++) {
    if (tool === 'undo') { await solitaire.move(page); await sleep(page, 120); }
    await page.click(`[data-tool=${tool}]`); await sleep(page, 120);
  }
};
solitaire.playLast = async (page) => { await solitaire.move(page); await sleep(page, 300); await solitaire.finish(page); };

mahjong.damaged = (g) => ({ 'a face that does not exist': { ...g, faces: g.faces.map((f, i) => (i ? f : 99)) }, 'an empty face': { ...g, faces: g.faces.map((f, i) => (i ? f : null)) }, 'bad history': { ...g, history: [5, null] }, 'half a stage number': { ...g, s: 1.5 } });
solitaire.damaged = (g) => ({ 'undo is not a list': { ...g, undo: 7 }, 'a broken undo board': { ...g, undo: [{ tab: 3 }] }, 'no foundations': { ...g, found: [], tab: g.tab }, 'a card that does not exist': { ...g, stock: [99, ...g.stock.slice(1)] }, 'the same card twice': { ...g, stock: [g.stock[1], ...g.stock.slice(1)] }, 'half a stage number': { ...g, s: 1.5 } });

export async function mahjongGuards(page, ctx) {
  const { check } = ctx, K = mahjong;
  await campaignGuards(page, ctx, K);
  await starWins(page, ctx, K);
  // a free win, leaving and coming back before its pop-up
  const g = { ...K.free() }, take = MJ.dealWithOrder(MJ.build(MJ.layoutById('garden')), 5).order;
  for (const [a, b] of take.slice(0, -1)) { g.history.push([a, b, g.faces[a], g.faces[b]]); g.faces[a] = g.faces[b] = -1; }
  await open(page, K, { current: g }); await page.click('[data-go=resume]'); await sleep(page, 300);
  await page.evaluate((pair) => {
    for (const i of pair) { const e = document.querySelector(`#board .mt[data-i="${i}"]`), r = e.getBoundingClientRect(), at = { bubbles: true, clientX: r.x + 9, clientY: r.y + 9, pointerId: 1 }; for (const t of ['pointerdown', 'pointerup', 'click']) e.dispatchEvent(new (t === 'click' ? MouseEvent : PointerEvent)(t, at)); }
    document.querySelector('#screen-game [data-go=menu]').click(); document.querySelector('[data-go=resume]').click();
  }, take.at(-1));
  await sleep(page, 900);
  const s = await read(page, K.key);
  check('mahjong: a free win counts once', s.stats.won === K.stats.won + 1, `${s.stats.won - K.stats.won} wins`);
  // a hint still glowing when a smaller board opens
  const errors = [], note = (e) => errors.push(e.message); page.on('pageerror', note);
  await open(page, K, { campaign: won(1), stage: K.stage(0, 0), current: { ...K.free() } });
  await page.click('[data-go=resume]'); await sleep(page, 300);
  await page.evaluate(() => { const q = Math.random; Math.random = () => 0.999; for (let i = 0; i < 1; i++) document.querySelector('[data-tool=hint]').click(); Math.random = q; document.querySelector('#screen-game [data-go=menu]').click(); document.querySelector('[data-go=campaign]').click(); });
  await sleep(page, 1900); page.off('pageerror', note);
  check('mahjong: a hint left glowing does no harm on the next board', !errors.length, errors[0]);
  // the stuck pop-up waits for another pop-up to close
  await open(page, K, { campaign: won(9), stage: K.stuck(0, 9) });
  await page.evaluate(() => { document.querySelector('[data-go=campaign]').click(); document.querySelector('[data-tool=new]').click(); }); // before the pop-up's half second is up
  await sleep(page, 900); await page.click('[data-act=close]');
  await page.waitForTimeout(1200);
  check('mahjong: no more moves still shows after another pop-up', (await page.locator('#modal:visible h2').textContent().catch(() => '')) === 'No more moves');
}
export async function solitaireGuards(page, ctx) {
  const { check } = ctx, K = solitaire, g = K.stage(2, 9);
  await campaignGuards(page, ctx, K);
  await starWins(page, ctx, K);
  await solitaireUndo(page, ctx);
  // last trip, a dead deck, and one useful move: 6 of hearts onto the 7 of clubs frees the 7 of spades
  const tops = [[6, 18], [45], [48], [9], [50], [11], [41]], used = new Set([0, 1, 2, 3, 4, 5, 25, ...tops.flat()]);
  const rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c));
  const tab = tops.map((t, i) => [...(i === 6 ? rest.slice(6) : [rest[i]]), ...t]);
  await playing(page, K, { ...g, trip: 3, stock: [], waste: [25], found: [[0, 1, 2, 3, 4, 5], [], [], []], tab, hid: tab.map((t, i) => t.length - tops[i].length), moves: 60 });
  await page.click('[data-tool=hint]');
  const lit = await page.locator('#board .hint').evaluateAll((l) => l.map((e) => e.dataset.id || e.dataset.slot));
  check('solitaire: on the last trip a hint shows the useful move, not the spent deck', same([...lit].sort(), ['18', '45']), lit.join());
  // the move counter stops at nothing while the board finishes itself
  const end = K.nearly(3, 9); end.waste = []; end.tab = [[11, 12].reverse(), [25], [38], [51], [], [], []]; end.found[1] = end.found[1].slice(0, 11); end.tab[1] = [25, 24];
  await open(page, K, { campaign: won(39), stage: { ...end, moves: end.moveLimit - 1 } });
  await page.evaluate(() => { window.low = []; new MutationObserver(() => window.low.push(document.querySelector('#sol-draw')?.textContent)).observe(document.body, { subtree: true, childList: true, characterData: true }); });
  await campaign(page); await modal(page);
  const low = await page.evaluate(() => window.low.filter((t) => t?.startsWith('-')));
  check('solitaire: moves left never goes below zero', !low.length, low[0]);
}
/** A free game must not hide a stage in play */
export async function hubStageFirst(page, { check }) {
  await openHub(page, (K) => ({ campaign: won(18), stage: K.stage(1, 8), current: K === mahjong ? { ...K.free(), history: [[0, 1, 1, 1]] } : { ...K.free(), moves: 9 } }));
  for (const K of Object.values(GAMES)) { const t = await page.locator(`a[href="${K.path.slice(1)}"] small`).textContent(); check(`hub: ${K.game} stage shows even with a free game under way`, t.includes('Campaign: '), t); }
}

/** Solitaire's undo goes all the way back, however often the game was left or closed */
async function solitaireUndo(page, { check }) {
  const K = solitaire, free = K.free(), stage = K.stage(0, 1), undo = page.locator('[data-tool=undo]');
  await open(page, K, { campaign: won(1), current: free, stage });
  for (const [name, go, field, start] of [['free game', 'resume', 'current', free], ['stage', 'campaign', 'stage', stage]]) {
    const enter = async () => { await page.click(`[data-go=${go}]`); await sleep(page, 500); };
    const moves = async (n) => { for (let i = 0; i < n; i++) { await K.move(page); await sleep(page, 300); } };
    await enter(); await moves(4); await back(page);
    if (field === 'stage') await back(page); // by way of the map
    await enter(); await moves(4);
    await page.reload({ waitUntil: 'load' }); await enter();
    let n = 0;
    while (n < 12 && await undo.isEnabled()) { await undo.click(); await sleep(page, 60); n++; }
    const now = (await read(page, K.key))[field];
    check(`solitaire: every move of a ${name} can be undone after leaving and closing`, n === 8 && same([now.stock, now.waste, now.tab, now.hid], [start.stock, start.waste, start.tab, start.hid]), `${n} of 8`);
    await back(page); if (field === 'stage') await back(page);
  }
}
