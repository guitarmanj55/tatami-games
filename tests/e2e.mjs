// Phone + offline check on an iPhone 16 Pro viewport, for the hub and each game page.
// Run: node tests/e2e.mjs. The runner lives in the shared ../e2e-kit (Playwright + installed Edge).
// Port = dev port + 1000, so it never collides with a running dev server.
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

let failed = 0;
for (const [name, path, extra] of [['tatami-games', '/'], ['tatami-sudoku', '/sudoku.html', { flow: sudokuBackToHub, offline: sudokuBackToHub }], ['tatami-solitaire', '/solitaire.html'], ['tatami-mahjong', '/mahjong.html']]) {
  failed += (await runPhoneCheck({ name, appDir, port: 9766, path, ...extra })).failed;
}
process.exitCode = failed ? 1 : 0;
