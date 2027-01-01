// Phone + offline check on an iPhone 16 Pro viewport, for the hub and each game page.
// Run: node tests/e2e.mjs. The runner lives in the shared ../e2e-kit (Playwright + installed Edge).
// Port = dev port + 1000, so it never collides with a running dev server.
// One page only: node tests/e2e.mjs tatami-sudoku (each has its own port, 9766-9769, so all four can run at once).
// The kit turns on the safe areas and copies iOS's short 100dvh. Every screen and pop-up a page has belongs in its
// SCREENS list below.
import { runPhoneCheck } from '../../e2e-kit/run.mjs';
import { fileURLToPath } from 'node:url';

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
  await page.click('[data-tool=auto]');
  await page.locator('#modal:visible').waitFor();
};
const solitairePlaying = (page) => withSave(page, '/solitaire.html', SOLITAIRE, () => ({ stats: { played: 1 } }));

const mahjongMenu = (page) => withSave(page, '/mahjong.html', MAHJONG, () => ({ stats: { played: 1 } }));
const mahjongPlaying = async (page) => {
  await mahjongMenu(page);
  await page.locator('[data-layout]').first().click();
  await page.waitForTimeout(1500); // tiles drop in
};
// Two tiles left: a pair to win with, or two that don't match
const lastTiles = (pair) => async (page) => {
  await mahjongPlaying(page);
  let last;
  await withSave(page, '/mahjong.html', MAHJONG, (s) => {
    last = s.current.faces.length - 1;
    s.current.faces = s.current.faces.map((_, i) => (i === 0 ? 1 : i === last ? (pair ? 1 : 2) : -1));
    return s;
  });
  await go('resume')(page);
  if (pair) for (const i of [0, last]) await page.click(`#board .mt[data-i="${i}"]`);
  else await page.click('[data-tool=hint]');
  await page.locator('#modal:visible').waitFor();
};

const SCREENS = {
  'tatami-games': [popup('records', go('records')), popup('settings', go('settings'))],
  'tatami-sudoku': [
    { name: 'playing', open: newSudoku },
    { name: 'paused', open: async (page) => { await newSudoku(page); await page.click('#g-pause'); } },
    popup('won', lastSquare(true)),
    popup('lost', lastSquare(false)),
    popup('quick play', go('quick')),
    popup('settings', go('settings')),
    { name: 'quest map', open: go('map') },
    { name: 'shop', open: go('shop') },
    { name: 'journal', open: go('journal') },
  ],
  'tatami-solitaire': [
    { name: 'playing', open: solitairePlaying, wait: 1500 },
    popup('new deal', async (page) => { await solitairePlaying(page); await page.click('[data-tool=new]'); }),
    popup('how to play', async (page) => { await solitairePlaying(page); await page.click('[data-tool=new]'); await page.click('[data-act=rules]'); }),
    popup('won', solitaireWon),
  ],
  'tatami-mahjong': [
    { name: 'menu', open: mahjongMenu },
    { name: 'playing', open: mahjongPlaying },
    popup('how to play', async (page) => { await mahjongMenu(page); await go('rules')(page); }),
    popup('records', async (page) => { await mahjongMenu(page); await go('stats')(page); }),
    popup('no moves left', lastTiles(false)),
    popup('won', lastTiles(true)),
  ],
};

// Sudoku's way back to the hub must work, not just sit clear of the Dynamic Island.
async function sudokuBackToHub(page, { check }) {
  await page.locator('.hub-back').tap();
  await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
  check('hub button opens the main menu', new URL(page.url()).pathname === '/', page.url());
  await page.goto(new URL('/sudoku.html', page.url()).href, { waitUntil: 'load' });
}

// In a Safari tab dvh keeps things clear of the toolbar; the kit checks the home-screen side.
async function tabUnit(page, { check }) {
  const unit = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--screen-h').trim());
  check('browser tab uses dvh', unit === '100dvh', unit);
}

let failed = 0;
const only = process.argv[2];
const pages = [['tatami-games', '/'], ['tatami-sudoku', '/sudoku.html', sudokuBackToHub], ['tatami-solitaire', '/solitaire.html'], ['tatami-mahjong', '/mahjong.html']];
if (only && !pages.some(([name]) => name === only)) throw new Error(`unknown page ${only}`);
for (const [i, [name, path, back]] of pages.entries()) {
  if (only && name !== only) continue;
  const flow = async (page, ctx) => { await tabUnit(page, ctx); if (back) await back(page, ctx); };
  failed += (await runPhoneCheck({ name, appDir, port: 9766 + i, path, flow, offline: back, screens: SCREENS[name] })).failed;
}
process.exitCode = failed ? 1 : 0;
