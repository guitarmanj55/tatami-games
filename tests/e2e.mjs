// Phone + offline check on an iPhone 16 Pro viewport, for the hub and each game page.
// Run: node tests/e2e.mjs. The runner lives in the shared ../e2e-kit (Playwright + installed Edge).
// Port = dev port + 1000, so it never collides with a running dev server.
// One page only: node tests/e2e.mjs tatami-sudoku (each has its own port, 9766 and up, so they can run side by side).
// The kit turns on the safe areas and copies iOS's short 100dvh. Every screen and pop-up a page has belongs in its
// SCREENS list below.
import { runPhoneCheck } from '../../e2e-kit/run.mjs';
import { fileURLToPath } from 'node:url';
import '../solitaire-core.js';
import { campaignFlow, campaignScreens, GAMES, hubCampaign, hubStageFirst, hubStages, mahjongBosses, mahjongGuards, solitaireBosses, solitaireGuards } from './campaign-e2e.mjs';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const go = (name) => (page) => page.locator(`[data-go="${name}"]:visible`).first().click();
const popup = (name, open, more = {}) => ({ name, open, overlay: '#modal', ...more });

// The games keep their state to themselves, so awkward screens start from an edited save. Edit it on the hub: a game
// page writes its own save back when you leave it.
const SUDOKU = 'tatami.sudoku.v1', SOLITAIRE = 'tatami.solitaire.v1', MAHJONG = 'tatami.mahjong.v1';
async function withSave(page, path, key, edit) {
  await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
  const save = edit ? edit(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)) : null;
  await page.evaluate(([k, v]) => { localStorage.clear(); if (v) localStorage.setItem(k, JSON.stringify(v)); }, [key, save]);
  await page.goto(new URL(path, page.url()).href, { waitUntil: 'load' });
}

const newSudoku = async (page) => {
  await withSave(page, '/sudoku.html', SUDOKU);
  await startSudoku(page);
};
// Same, on the save that is there
const newSudokuKeep = async (page) => {
  await withSave(page, '/sudoku.html', SUDOKU, (s) => ({ ...s, current: null }));
  await startSudoku(page);
};
const startSudoku = async (page) => {
  await go('quick')(page);
  await page.click('[data-act=pick][data-k=easy]');
  await page.locator('#board').waitFor();
};
// One square left: fill it with the right digit to win, or the wrong one on the last heart to lose
const lastSquare = (right) => async (page) => {
  await newSudoku(page);
  let cell, digit;
  await withSave(page, '/sudoku.html', SUDOKU, (s) => {
    const g = s.current;
    cell = g.puzzle.findIndex((v) => !v);
    digit = right ? g.solution[cell] : g.solution[cell] % 9 + 1;
    g.values = g.solution.map((v, i) => (i === cell ? 0 : v));
    g.lives = 1;
    return s;
  });
  await go('resume')(page);
  await page.locator('#board > *').nth(cell).click();
  await page.keyboard.press(String(digit));
  await page.locator('#modal:visible').waitFor();
};

// Every card home but the four kings, then Finish
const solitaireWon = async (page) => {
  const suits = [0, 1, 2, 3];
  await withSave(page, '/solitaire.html', SOLITAIRE, () => ({ draw: 1, stats: { played: 1 }, current: {
    draw: 1, stock: [], waste: [], found: suits.map((s) => Array.from({ length: 12 }, (_, r) => s * 13 + r)),
    tab: [...suits.map((s) => [s * 13 + 12]), [], [], []], hid: Array(7).fill(0), moves: 99, elapsed: 200, counted: true } }));
  await go('resume')(page);
  await page.locator('#modal:visible').waitFor();
};
// A deal where sending one ace home leaves nothing else to do, found by trying shuffles.
// Draw 3, because turning one card at a time reaches the whole deck and a fresh deal is never that stuck.
function oneMoveDeal() {
  const { deal, stuck } = globalThis.Solitaire;
  for (;;) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    for (let t = 0; t < 7; t++) {
      const g = deal(deck, 3), ace = g.tab[t].at(-1);
      if (ace % 13) continue;
      g.tab[t].pop(); g.found[ace / 13].push(ace); g.hid[t] = Math.max(0, t - 1);
      if (stuck(g) && !stuck(deal(deck, 3))) return { game: deal(deck, 3), ace };
    }
  }
}
const solitaireStuck = async (page) => {
  const { game, ace } = oneMoveDeal();
  await withSave(page, '/solitaire.html', SOLITAIRE, () => ({ draw: 3, stats: { played: 1, streak: 3 }, current: { ...game, moves: 1 } }));
  await go('resume')(page);
  await page.locator(`.pc[data-id="${ace}"]`).click();
  await page.locator('#modal:visible').waitFor();
  return { game, ace };
};
const solitaireMenu = (page) => withSave(page, '/solitaire.html', SOLITAIRE, () => ({ stats: { played: 1 } }));
const solitairePlaying = async (page) => {
  await solitaireMenu(page);
  await go('free')(page);
  await page.click('[data-draw="1"]');
};

const mahjongMenu = (page) => withSave(page, '/mahjong.html', MAHJONG, () => ({ stats: { played: 1 } }));
const mahjongPlaying = async (page) => {
  await mahjongMenu(page);
  await go('free')(page);
  await page.locator('[data-layout]').first().click();
  await page.waitForTimeout(1500); // tiles drop in
};
// Two tiles left: a pair to win with
const lastPair = async (page) => {
  await mahjongPlaying(page);
  let last;
  await withSave(page, '/mahjong.html', MAHJONG, (s) => {
    last = s.current.faces.length - 1;
    s.current.faces = s.current.faces.map((_, i) => (i === 0 || i === last ? 1 : -1));
    return s;
  });
  await go('resume')(page);
  for (const i of [0, last]) await page.click(`#board .mt[data-i="${i}"]`);
  await page.locator('#modal:visible').waitFor();
};

// Every match made except two tiles that don't go together, with the moves that led there
const mahjongStuck = async (page) => {
  await mahjongPlaying(page);
  let dealt;
  await withSave(page, '/mahjong.html', MAHJONG, (s) => {
    dealt = s.current.faces.slice();
    const keep = [0, dealt.findIndex((f) => f !== dealt[0] && f < 34)], gone = dealt.map((_, i) => i).filter((i) => !keep.includes(i));
    for (let k = 0; k < gone.length; k += 2) s.current.history.push([gone[k], gone[k + 1], dealt[gone[k]], dealt[gone[k + 1]]]);
    s.current.faces = dealt.map((f, i) => (keep.includes(i) ? f : -1));
    Object.assign(s.current, { counted: true, elapsed: 90, hints: 2 });
    s.stats.streak = 3;
    return s;
  });
  await go('resume')(page);
  await page.locator('#modal:visible').waitFor();
  return dealt;
};

// The fullest each home gets: every game under way, big numbers, a long title. It must still fit without scrolling.
const richSudoku = (s) => Object.assign(s, { xp: 987654, gold: 99999 });
const hubFull = async (page) => {
  await solitairePlaying(page);
  const sol = await saved(page, SOLITAIRE);
  await mahjongPlaying(page);
  const mj = await saved(page, MAHJONG);
  await newSudoku(page);
  const su = richSudoku(await saved(page, SUDOKU));
  Object.assign(sol.current, { moves: 1288, draw: 3 });
  su.current.elapsed = 35999;
  mj.current.history.push([0, 1, 1, 1]);
  await withSave(page, '/', SUDOKU, () => su);
  await page.evaluate(([a, b, c, d]) => { localStorage.setItem(a, JSON.stringify(b)); localStorage.setItem(c, JSON.stringify(d)); }, [SOLITAIRE, sol, MAHJONG, mj]);
  await page.reload({ waitUntil: 'load' });
  if (await page.locator('.live').count() !== 3) throw new Error('not every game is under way');
};
const sudokuHomeFull = async (page) => {
  await newSudoku(page);
  await withSave(page, '/sudoku.html', SUDOKU, (s) => { s.current.elapsed = 35999; return richSudoku(s); });
  await page.locator('[data-go=resume]').waitFor();
};

// The theme shop and journal open from the hub only
const hub = (page) => page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
const openShop = async (page) => {
  await hub(page);
  await page.click('a[href="sudoku.html#shop"]');
  await page.locator('#screen-shop.active').waitFor();
};
const openJournal = async (page) => {
  await hub(page);
  await go('records')(page);
  await page.click('[data-act=journal]');
  await page.locator('#screen-journal.active').waitFor();
};

const SCREENS = {
  'tatami-games': [{ name: 'every game under way', open: hubFull, locked: true }, { name: 'campaign stages under way', open: hubStages, locked: true }, popup('records', go('records')), popup('settings', go('settings'))],
  'tatami-sudoku': [
    { name: 'home with a puzzle to continue', open: sudokuHomeFull, locked: true },
    { name: 'playing', open: newSudoku },
    { name: 'paused', open: async (page) => { await newSudoku(page); await page.click('#g-pause'); } },
    popup('won', lastSquare(true)),
    popup('lost', lastSquare(false)),
    popup('quick play', go('quick')),
    { name: 'quest map', open: go('map') },
    { name: 'shop', open: openShop },
    { name: 'journal', open: openJournal },
  ],
  'tatami-solitaire': [
    { name: 'playing', open: solitairePlaying, wait: 1500 },
    popup('new deal', async (page) => { await solitairePlaying(page); await page.click('[data-tool=new]'); }),
    { name: 'menu', open: solitaireMenu, locked: true },
    popup('how to play', async (page) => { await solitaireMenu(page); await go('rules')(page); }),
    popup('no more moves', solitaireStuck),
    popup('won', solitaireWon),
  ],
  'tatami-solitaire-map': campaignScreens(GAMES.solitaire, 'map'),
  'tatami-solitaire-stages': campaignScreens(GAMES.solitaire, 'stages'),
  'tatami-mahjong': [
    { name: 'menu', open: mahjongMenu, locked: true },
    { name: 'playing', open: mahjongPlaying },
    popup('how to play', async (page) => { await mahjongMenu(page); await go('rules')(page); }),
    popup('records', async (page) => { await mahjongMenu(page); await go('stats')(page); }),
    popup('no more moves', mahjongStuck),
    popup('won', lastPair),
  ],
  'tatami-mahjong-map': campaignScreens(GAMES.mahjong, 'map'),
  'tatami-mahjong-stages': campaignScreens(GAMES.mahjong, 'stages'),
};

// Sudoku's way back to the hub must work, not just sit clear of the Dynamic Island.
async function sudokuBackToHub(page, { check }) {
  await page.locator('.hub-back').tap();
  await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
  check('hub button opens the main menu', new URL(page.url()).pathname === '/', page.url());
  for (const [name, open] of [['shop', openShop], ['journal', openJournal]]) {
    await open(page);
    await page.locator('.screen.active [data-go=home]').tap();
    await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
    check(`back from the ${name} returns to the main menu`, new URL(page.url()).pathname === '/', page.url());
  }
  // Sudoku's options are switched in the hub's settings and must reach the game
  const timerSwitch = async () => { await hub(page); await go('settings')(page); await page.click('[data-k=timer]'); };
  const clocks = async () => { await newSudokuKeep(page); return page.locator('#screen-game').getByText('⏱').count(); };
  await timerSwitch();
  check('timer switched off in the main menu is hidden in Sudoku', (await clocks()) === 0);
  await timerSwitch();
  check('timer switched back on shows in Sudoku', (await clocks()) === 1);
  await page.goto(new URL('/sudoku.html', page.url()).href, { waitUntil: 'load' });
  check('Sudoku menu has no themes, journal or settings', !(await page.locator('#screen-home .mini-row').count()));
  await page.goto(new URL('/sudoku.html', page.url()).href, { waitUntil: 'load' });
}

const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const popupOpen = (page) => page.locator('#modal:visible').count();

// Out of moves: the pop-up comes by itself, survives a reload, and its buttons do what they say
async function solitaireRetry(page, { check }) {
  const { game, ace } = await solitaireStuck(page);
  check('solitaire: pop-up says no more moves', (await page.locator('#modal h2').textContent()) === 'No more moves');
  await page.click('[data-act=undo]');
  await page.waitForTimeout(900);
  check('solitaire: undo goes back to a board with a move', !(await popupOpen(page)));
  await page.locator(`.pc[data-id="${ace}"]`).click();
  await page.locator('#modal:visible').waitFor();
  await page.reload({ waitUntil: 'load' });
  await go('resume')(page);
  await page.locator('#modal:visible').waitFor({ timeout: 4000 }).catch(() => {});
  check('solitaire: pop-up is back after reopening a stuck game', !!(await popupOpen(page)));
  await page.click('[data-act=retry]');
  await page.waitForTimeout(1500);
  const s = await saved(page, SOLITAIRE), c = s.current;
  check('solitaire: retry lays out the same deal from the start', JSON.stringify([c.tab, c.stock, c.hid, c.moves, c.elapsed]) === JSON.stringify([game.tab, game.stock, game.hid, 0, 0]));
  check('solitaire: retry keeps the win streak', s.stats.streak === 3, `${s.stats.streak}`);
}
async function mahjongRetry(page, { check }) {
  const dealt = await mahjongStuck(page);
  await page.click('[data-act=retry]');
  await page.waitForTimeout(1500);
  const s = await saved(page, MAHJONG), c = s.current;
  check('mahjong: retry puts back the same tiles', JSON.stringify(c.faces) === JSON.stringify(dealt));
  check('mahjong: retry resets time and hints, keeps the streak', !c.elapsed && !c.hints && !c.history.length && s.stats.streak === 3, JSON.stringify([c.elapsed, c.hints, s.stats.streak]));
  check('mahjong: pop-up is gone after retry', !(await popupOpen(page)));
}

// In a Safari tab dvh keeps things clear of the toolbar; the kit checks the home-screen side.
async function tabUnit(page, { check }) {
  const unit = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--screen-h').trim());
  check('browser tab uses dvh', unit === '100dvh', unit);
}

const solitaireCampaign = (page, ctx) => campaignFlow(page, ctx, GAMES.solitaire);
const mahjongCampaign = (page, ctx) => campaignFlow(page, ctx, GAMES.mahjong);

let failed = 0;
const only = process.argv[2];
const pages = [['tatami-games', '/', async (page, ctx) => { await hubCampaign(page, ctx); await hubStageFirst(page, ctx); }], ['tatami-sudoku', '/sudoku.html', sudokuBackToHub], ['tatami-solitaire', '/solitaire.html', solitaireRetry], ['tatami-mahjong', '/mahjong.html', mahjongRetry],
  ['tatami-mahjong-map', '/mahjong.html', mahjongCampaign], ['tatami-mahjong-stages', '/mahjong.html', mahjongBosses],
  ['tatami-solitaire-map', '/solitaire.html', solitaireCampaign], ['tatami-solitaire-stages', '/solitaire.html', solitaireBosses],
  ['tatami-mahjong-guards', '/mahjong.html', mahjongGuards], ['tatami-solitaire-guards', '/solitaire.html', solitaireGuards]];
if (only && !pages.some(([name]) => name === only)) throw new Error(`unknown page ${only}`);
for (const [i, [name, path, back]] of pages.entries()) {
  if (only && name !== only) continue;
  const flow = async (page, ctx) => { await tabUnit(page, ctx); if (back) await back(page, ctx); };
  failed += (await runPhoneCheck({ name, appDir, port: 9766 + i, path, flow, offline: back, screens: SCREENS[name] })).failed;
}
process.exitCode = failed ? 1 : 0;
