# Tatami Games

Sudoku Quest, Solitaire and Mahjong in one Japanese-themed, offline-capable PWA for the iPhone home screen.

**Live:** https://guitarmanj55.github.io/tatami-games/

## Run it
Serve the folder with any static server on port 8766 and open it. No build step, no dependencies (fonts are vendored; see `scripts/README.md`).

```bash
node --test tests/*.test.mjs             # game rules and every campaign stage
node tests/e2e.mjs                       # phone-viewport and offline check (needs Playwright via e2e-kit)
node tests/e2e.mjs tatami-mahjong-map    # one part of it; the parts use their own ports and can run side by side
```

## Campaigns
Mahjong and Solitaire each have 50 stages in five realms, ending in a boss with a special rule. Realms, rules, stars and rewards are in `campaign-core.js`; the map and pop-ups both games share are in `campaign.js`. Win = pay once: `CampaignUI.win()` does it all.

The stages in `campaign-stages.js` are generated, each one picked by a player program so that it can be won and is as hard as its place asks. After changing a realm's plan (`scripts/campaign/plan.mjs`) or a board (`mahjong-layouts.js`), rebuild with:

```bash
node scripts/campaign/build.mjs
```

## Notes
Repo standards: `node scripts/check.mjs` (see `Code/STANDARDS.md`). Pure game logic lives in `*-core.js` files so it can be tested in Node.
