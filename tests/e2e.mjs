// Phone + offline check on an iPhone 16 Pro viewport, for the hub and each game page.
// Run: node tests/e2e.mjs. The runner lives in the shared ../e2e-kit (Playwright + installed Edge).
// Port = dev port + 1000, so it never collides with a running dev server.
// One page only: node tests/e2e.mjs tatami-sudoku (each has its own port, 9766-9769, so all four can run at once).
import { runPhoneCheck } from '../../e2e-kit/run.mjs';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('..', import.meta.url));

// Sudoku's way back to the hub must sit clear of the Dynamic Island (62px on the iPhone 16 Pro), and must work.
async function sudokuBackToHub(page, { check }) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, bottom: 34 } });
  await page.waitForTimeout(400); // the screen's fade-in moves the button while it runs
  const inset = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#app')).paddingTop));
  check('safe area is emulated', inset >= 62, `#app padding-top ${inset}px`);
  const box = await page.locator('.hub-back').boundingBox();
  check('hub button is below the Dynamic Island', box.y >= 62, `top at ${box.y}px`);
  await page.screenshot({ path: fileURLToPath(new URL('../../e2e-kit/out/tatami-sudoku/safe-area.png', import.meta.url)) });
  await page.locator('.hub-back').tap();
  await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
  check('hub button opens the main menu', new URL(page.url()).pathname === '/', page.url());
  await page.goto(new URL('/sudoku.html', page.url()).href, { waitUntil: 'load' });
}

// As a home-screen app the page must use 100lvh: iOS reports 100dvh one status bar short there, leaving a dead strip
// at the bottom. Edge can't reproduce that shortfall, so this checks the right unit is picked and everything fits.
const fillsScreen = (name) => async (page, { check }) => {
  const cdp = await page.context().newCDPSession(page);
  const unit = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--screen-h').trim());
  check('browser tab uses dvh', (await unit()) === '100dvh', await unit());
  // Edge can't emulate display-mode, so find the stylesheet's own standalone rule and switch it on
  const setStandalone = (on) => page.evaluate((on) => {
    const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.media && (r.wasStandalone || /display-mode:\s*standalone/.test(r.media.mediaText)));
    for (const r of rules) { r.wasStandalone ??= r.media.mediaText; r.media.mediaText = on ? 'all' : r.wasStandalone; }
  }, on);
  await setStandalone(true);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, bottom: 34 } });
  await page.waitForTimeout(400);
  check('home-screen app uses lvh', (await unit()) === '100lvh', await unit());
  const m = await page.evaluate(() => {
    const tools = document.querySelector('.play-page .tools');
    return { app: document.querySelector('#app').getBoundingClientRect().height, bg: parseFloat(getComputedStyle(document.body, '::before').height),
      tools: tools && tools.getBoundingClientRect().bottom, h: innerHeight };
  });
  check('page and wallpaper reach the bottom', m.app >= m.h && m.bg >= m.h, JSON.stringify(m));
  if (m.tools) check('toolbar sits above the home bar', m.tools <= m.h - 34 && m.tools > m.h - 80, `bottom at ${m.tools} of ${m.h}`);
  await page.screenshot({ path: fileURLToPath(new URL(`../../e2e-kit/out/${name}/standalone.png`, import.meta.url)) });
  await setStandalone(false);
  // Cards and tiles carry high z-indexes; none may show through a pop-up
  const poking = await page.evaluate(() => {
    const el = document.querySelector('#modal'), was = el.classList.contains('hidden');
    el.classList.remove('hidden');
    let n = 0;
    for (let x = 10; x < innerWidth; x += 20) for (let y = 10; y < innerHeight; y += 20) if (!document.elementFromPoint(x, y)?.closest('#modal')) n++;
    el.classList.toggle('hidden', was);
    return n;
  });
  check('pop-ups cover everything', poking === 0, `${poking} points show through`);
};

let failed = 0;
const only = process.argv[2];
const pages = [['tatami-games', '/'], ['tatami-sudoku', '/sudoku.html', { back: sudokuBackToHub }], ['tatami-solitaire', '/solitaire.html'], ['tatami-mahjong', '/mahjong.html']];
if (only && !pages.some(([name]) => name === only)) throw new Error(`unknown page ${only}`);
for (const [i, [name, path, extra]] of pages.entries()) {
  if (only && name !== only) continue;
  const flow = async (page, ctx) => { await fillsScreen(name)(page, ctx); if (extra) await extra.back(page, ctx); };
  failed += (await runPhoneCheck({ name, appDir, port: 9766 + i, path, flow, offline: extra && extra.back })).failed;
}
process.exitCode = failed ? 1 : 0;
