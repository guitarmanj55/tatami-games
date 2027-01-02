# Mahjong and Solitaire Campaigns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Mahjong and Solitaire a 50-stage campaign each, easy to hard, with a rule-bending boss at the end of every realm.

**Architecture:** Stages are chosen and proved winnable by Node scripts on the laptop and shipped as one small data file. Pure rules (unlocking, stars, rewards, boss limits) live in `campaign-core.js`; one shared screen module, `campaign.js`, draws the map and pop-ups for both games. Each game keeps its campaign progress and stage in play as extra fields in its existing save, beside the free game.

**Tech Stack:** Plain HTML/CSS/JS, no build step or runtime dependencies. Node 24 for scripts and `node --test`. Playwright through `../e2e-kit`.

**Spec:** `docs/superpowers/specs/2027-01-02-campaigns-design.md`

## Global Constraints

- No change to Sudoku (`app.js`, `sudoku.js`, `sudoku.html`).
- Free play keeps its rules, rewards, stats, streak and saved game. Campaign games never change them.
- No lives and no countdown timer. Every stage winnable; bosses winnable with their rule on.
- Pure logic goes in files that run in Node and attach to `globalThis`, as `solitaire-core.js` does.
- Saves stay under `tatami.solitaire.v1` and `tatami.mahjong.v1`. Everything stored must pass `safeSave` in `hub.js`: nesting of 7 at most, strings and keys matching `[\w .:-]{0,40}`.
- 402 x 874 first: menu, map and game screens don't scroll, nothing tappable in the top 104px or under the home bar, tap targets at least 44px. All nine themes must work.
- Works offline: every new runtime file goes in `ASSETS` in `sw.js`.
- `campaign-stages.js` stays under 50KB.
- Edit code with Edit/Write, not sed. Commit after each task; push only in Task 8.
- Scripts that search or measure run their parts in parallel (`worker_threads`, at most 6 workers) and aim to finish in about a minute. They stop on fixed counts, never on the clock, so output is repeatable.

## Review Focus

1. Closing the app in the moment between the last move and the win pop-up: reopening the stage must still award the win, once. (Tasks 6, 7)
2. A damaged or outdated stage in the save: only the stage is dropped; campaign progress and the free game survive. (Tasks 6, 7)
3. Switching between a free game and a stage, several times: each resumes exactly where it was. (Tasks 6, 7)
4. Everything cleared: the menu, map and last win pop-up make sense with no next stage. (Tasks 1, 5)
5. Restoring a backup taken in the middle of a stage with undo history. (Task 8)

## Files

| File | Job |
|---|---|
| `campaign-core.js` (new) | Realms, rules, unlocking, stars, rewards, choosing a stage's version |
| `campaign-stages.js` (new, generated) | The stage data |
| `campaign.js` (new) | Map, stage and boss pop-ups, win buttons, start-menu buttons |
| `campaign.css` (new) | Their styles |
| `mahjong-layouts.js` (new) | Campaign-only board layouts |
| `scripts/campaign/*.mjs` (new) | Solver, simple players, stage builder |
| `solitaire-core.js`, `mahjong-core.js` | Limits, seeded deck, legal moves |
| `solitaire.js`, `mahjong.js` | Start menus, stage play |
| `hub.js`, `sw.js`, both game HTML files, `README.md` | Wiring |

---

### Task 1: Campaign rules

**Files:** Create `campaign-core.js`, `tests/campaign-core.test.mjs`

**Interfaces — Produces** `globalThis.Campaign`; `game` is `'mahjong' | 'solitaire'`, `r` is 0-4, `s` is 0-9, `cleared` is `{ 'r-s': { stars, best, clears } }`:
- `REALMS[game][r]` → `{ seal, name, lore, boss, bossSeal, rules, perStar }`
- `RULES[id]` → `{ name, text }` for `noHints`, `noShuffle`, `undo3`, `faceDown`, `trips3`, `moves`
- `stageId(r, s)`, `realmOpen(cleared, r)`, `stageOpen(cleared, r, s)`, `next(cleared)` → `{ r, s } | null`
- `starsIn(cleared, r)`, `starsTotal(cleared)`
- `mahjongStars(hints, shuffles)`, `solitaireStars(hints, undos)`
- `payout(game, r, s, stars, prev)` → `{ gold, xp }`
- `record(cleared, r, s, stars, seconds)` → a new `cleared`
- `spec(stages, game, r, s, clears)` → `{ r, s, boss, rules, v, seed, layout?, draw?, moveLimit? }`, `stages` being the Task 3/4 data

Names, seals and bosses: copy the spec's table. `perStar`: Mahjong 5, 7, 9, 12, 16; Solitaire 7, 9, 11, 14, 17. Boss `rules` by realm: Mahjong `noHints`, `noShuffle`, `faceDown`, `undo3`, `faceDown + noShuffle`; Solitaire `noHints`, `undo3`, `trips3`, `moves`, `trips3`. Write a one-line `lore` and `text` for each in plain words.

- [ ] **Step 1: Write failing tests**

```js
test('only the first stage is open at the start', () => {
  assert.equal(C.stageOpen({}, 0, 0), true);
  assert.equal(C.stageOpen({}, 0, 1), false);
  assert.equal(C.realmOpen({}, 1), false);
});
test('a boss opens the next realm', () => {
  const c = clearAll(0); // helper: stages 0-0 to 0-9 cleared
  assert.deepEqual(C.next(c), { r: 1, s: 0 });
});
test('nothing is next once everything is cleared', () => assert.equal(C.next(clearAll(4)), null));
test('mahjong stars', () => assert.deepEqual([[0,0],[1,1],[2,1]].map((a) => C.mahjongStars(...a)), [3, 2, 1]));
test('solitaire stars', () => assert.deepEqual([[0,5],[0,6],[2,15],[3,0],[0,16]].map((a) => C.solitaireStars(...a)), [3, 2, 2, 1, 1]));
test('gold pays new stars, plus a fifth for a replay', () => {
  assert.equal(C.payout('mahjong', 0, 0, 3, undefined).gold, 15);
  assert.equal(C.payout('mahjong', 0, 9, 3, undefined).gold, 30);
  assert.equal(C.payout('mahjong', 0, 0, 3, { stars: 2 }).gold, 6);   // 5 + 1
  assert.equal(C.payout('mahjong', 0, 0, 1, { stars: 3 }).gold, 1);
});
test('xp is paid every time', () => assert.deepEqual([1, 2, 3].map((n) => C.payout('solitaire', 0, 0, n, { stars: 3 }).xp), [21, 32, 42]));
test('record keeps the best stars and time and counts clears', () =>
  assert.deepEqual(C.record({ '0-0': { stars: 3, best: 50, clears: 1 } }, 0, 0, 1, 40)['0-0'], { stars: 3, best: 40, clears: 2 }));
test('each clear moves on to the next version', () => assert.deepEqual([0, 1, 2, 3].map((n) => C.spec(DATA, 'solitaire', 0, 0, n).v), [0, 1, 2, 0]));
```

- [ ] **Step 2:** Run `node --test tests/campaign-core.test.mjs`. Expected: FAIL, file not found.
- [ ] **Step 3:** Write `campaign-core.js`. Round gold and XP with `Math.round`.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit "Campaign: rules for unlocking, stars and rewards".

---

### Task 2: Solitaire rules in one place, with limits

**Files:** Modify `solitaire-core.js`, `solitaire.js`; test `tests/solitaire-core.test.mjs`

**Interfaces — Produces** on `globalThis.Solitaire`, beside `deal`, `deckCards`, `stuck`:
- `seededDeck(seed)` → 52 cards, repeatable (same generator as `rng` in `mahjong-core.js`)
- `canTurn(g)`, `turn(g)`: turn the deck or start the next trip; counts one move
- `legal(g, from, to)`, `play(g, from, to)`: `from` is `{ pile: 'waste'|'found'|'tab', col?, idx }`, `to` is `{ pile: 'found'|'tab', col? }`, as `solitaire.js` uses today. `play` returns `{ flipped }` and counts one move
- `finished(g)`: no stock or waste, and every card face up
- `outOfMoves(g)`: `g.moveLimit && g.moves >= g.moveLimit && !finished(g)`
- Optional game fields: `trip` (starts at 1, goes up when the pile is turned over), `maxTrips`, `moveLimit`

- [ ] **Step 1: Write failing tests**

```js
test('the same seed gives the same deck', () => {
  assert.deepEqual(seededDeck(5), seededDeck(5));
  assert.equal(new Set(seededDeck(5)).size, 52);
});
test('three trips means turning the pile over twice', () => {
  const g = { ...deal(seededDeck(5), 1), maxTrips: 3 };
  let overs = 0;
  while (canTurn(g)) { if (!g.stock.length) overs++; turn(g); }
  assert.equal(overs, 2); assert.equal(g.trip, 3);
});
test('on the last trip, cards already passed are out of reach', () => {
  // Kd is under Qd in the waste and only another trip would bring it back
  const b = { tab: [...filler, '|'], waste: 'Kd Qd', draw: 1 };
  assert.equal(stuck({ ...board(b), trip: 3, maxTrips: 3 }), true);
  assert.equal(stuck({ ...board(b), trip: 2, maxTrips: 3 }), false);
});
test('the move limit stops counting once the game can finish itself', () => {
  const g = board({ tab: ['| Ks', '| Kh', '| Kd', '| Kc'], found: [12, 12, 12, 12] });
  assert.equal(outOfMoves({ ...g, moves: 90, moveLimit: 90 }), false);
});
```

- [ ] **Step 2:** Run `node --test tests/solitaire-core.test.mjs`. Expected: the new tests FAIL, the old ones PASS.
- [ ] **Step 3:** Implement. In `deckCards`, leave out the pass from 0 when `trip >= maxTrips`. Games without the new fields behave exactly as today.
- [ ] **Step 4:** Make `solitaire.js` use `turn`, `legal` and `play` in place of its own copies, keeping sounds, `snapshot` and `counted` where they are.
- [ ] **Step 5:** Run the unit tests and `node tests/e2e.mjs tatami-solitaire`, in parallel. Expected: both PASS with no change in play.
- [ ] **Step 6:** Commit "Solitaire: shared move rules, seeded deals, trip and move limits".

---

### Task 3: Solver and Solitaire stages

**Files:** Create `scripts/campaign/solver.mjs`, `scripts/campaign/build.mjs`, `campaign-stages.js`, `tests/fixtures/solitaire-lines.json`, `tests/campaign-stages.test.mjs`

**Interfaces**
- Consumes: Task 2.
- Produces: `solve(seed, { draw, maxTrips }, budget)` → `{ steps, moves } | null`; `playerRate(seed, { draw, maxTrips, moveLimit }, games)` → 0-100; and `globalThis.CampaignStages = { solitaire, mahjong }`, where `solitaire[r][s]` is `{ draw, seeds: [3], limits?: [3] }`. `steps` are `'t'` for a turn, otherwise `from>to` such as `w>f`, `w>3`, `2.5>4` (column 2 from card 5 to column 4), `f1>3`.

**What a trial of the method showed** (search limit of 2,000 positions, 25 seconds each): depth-first search over legal moves, best-looking first, remembering boards already seen, proved 224 of 335 draw 1 deals, 122 of 252 draw 3, 59 of 190 draw 1 with three trips and 21 of 208 draw 3 with three trips. Raising the limit to 60,000 took about ten times longer per deal for few extra wins, so keep 2,000 and move on to another seed.

Move order that worked: safe cards home first, then deck cards home, moves that turn over a hidden card, deck cards to columns (fewer turns first), cards home that turn one over, other whole-column moves, then the rest. Treat "turn the deck n times and play that card" as one search step that costs n + 1 moves. With a trip limit, rank a move that needs another trip well below the others.

The simple player uses the same order with random noise added to each move's rank, never returns to a board it has seen, and stops after 250 steps.

**Bands**, by the simple player's win rate over 100 games:

| Realm | Stages 1-9 | Boss |
|---|---|---|
| 1, draw 1 | 90-100 | 88-95, no hints |
| 2, draw 1 | 72-90 | 70-80, 3 undos |
| 3, draw 1 | 48-72 | at least 12 under its rule, 3 trips |
| 4, draw 3 | 25-48 | at least 10 under its rule, move limit |
| 5, draw 3 | 8-25 | at least 3 under its rule, 3 trips |

Order stages 1-9 easiest first by the average of their three versions. Move limit: `Math.ceil(moves * 1.4 / 10) * 10`.

- [ ] **Step 1: Write failing tests** in `tests/campaign-stages.test.mjs`:
  - `'five realms of ten solitaire stages, three different seeds each'`
  - `'every solitaire version replays to a win under its rule'`: for all 150, deal the seed with its limits, apply the fixture's steps, assert `legal` or `canTurn` before each, then `finished(g)` and not `outOfMoves(g)`.
  - `'solitaire gets harder'`: the fixture also stores each version's measured rate; assert every rate is in its band and realm averages of stages 1-9 strictly fall.
  - `'the stage file is under 50KB'`
- [ ] **Step 2:** Run `node --test tests/campaign-stages.test.mjs`. Expected: FAIL, no stage file.
- [ ] **Step 3:** Write the solver and player, then `build.mjs`: `node scripts/campaign/build.mjs solitaire`. One worker per realm, walking seeds upward from `realm * 1e6 + 1` until its stages are filled. Print seeds tried, rates and time. It rewrites only its own game's half of `campaign-stages.js` and marks the file as generated.
- [ ] **Step 4:** Run it twice and compare. Expected: identical files. If a band can't be filled in about a minute, report the rates and widen the search, not the band.
- [ ] **Step 5:** Run the tests. Expected: PASS. Commit "Campaign: solver-checked Solitaire stages".

---

### Task 4: Mahjong layouts and stages

**Files:** Create `mahjong-layouts.js`; modify `mahjong-core.js`, `scripts/campaign/build.mjs`, `campaign-stages.js`, `tests/campaign-stages.test.mjs`

**Interfaces — Produces:** `globalThis.MahjongLayouts`, an array in the same shape as `LAYOUTS` without `level` and `gold`; `Mahjong.layoutById(id)` finding both free and campaign layouts; `mahjong[r][s]` = `{ layout, seeds: [3] }`.

Draw about 16 layouts: realm 1 one layer of 24-40 tiles; realm 2 two layers, 40-64; realm 3 64-90; realms 4 and 5 use the existing large boards plus new ones of 100-144. At least four layouts per realm, all at most 8 tiles wide and 10 rows tall. Every board has an even number of tiles. Give each an id, a name and a shape you can recognise (bridge, fan, gate, lantern, wave).

**Bands**, by how often random play of open pairs clears the board over 150 games: realm 1 over 90, realm 2 75-90, realm 3 55-75, realm 4 35-55, realm 5 15-35. Bosses sit in the harder half of their band. In realms 1 and 2, reject deals with fewer than three open pairs at the start.

- [ ] **Step 1: Write failing tests:** `'layouts fit the phone'` (even count, `x + 2 <= 16`, `y + 2 <= 20`, unique ids, no two tiles in the same space); `'every upper tile rests on something'`; `'every mahjong version deals and clears'` (for all 150, `deal` is not null, and replaying the deal's own removal order clears the board, each pair free and matching when taken); `'each realm has at least four layouts'`; `'mahjong gets harder'`, as for Solitaire, with rates in `tests/fixtures/mahjong-rates.json`.
- [ ] **Step 2:** Run the file. Expected: the Mahjong tests FAIL.
- [ ] **Step 3:** Have `assign` also return its removal order through a separate export, `dealWithOrder(B, seed)` → `{ faces, order }`, leaving `deal`'s result unchanged.
- [ ] **Step 4:** Draw the layouts and add `node scripts/campaign/build.mjs mahjong`. If seeds can't reach a band, change the layout.
- [ ] **Step 5:** Run the tests. Expected: PASS. Commit "Campaign: Mahjong boards and stages".

---

### Task 5: Shared map and pop-ups

**Files:** Create `campaign.js`, `campaign.css`

**Interfaces**
- Consumes: `Campaign`, `CampaignStages`, `Common`.
- Produces: `CampaignUI(opts)` → `{ openMap(r?, { turned }?), menuButton(), winView(spec, stars, prev), ruleBadge(spec) }`.
  - `opts`: `game`, `cleared()`, `current()` → `{ r, s, text } | null`, `face(r, s)` → HTML for a turned piece, `start(spec)`, `resume()`.
  - `winView` returns `{ btns, handlers, extra }` for `Common.winModal`.
  - It draws into `<section id="screen-map" class="screen">`, which each game adds.

Build what mockup B and the spec's Screens section describe:
- Title "<Game> campaign" and "★ n of 150"; five tabs; the realm card; a 3 x 3 grid of pieces; the boss plaque.
- Piece states: `done` (face up, stars), `next` (gold outline), `locked` (dimmed). Each is a button with a label such as "Stage 4, cleared, 2 of 3 stars".
- Tapping a locked stage shows a toast: "Clear stage 4 first". A locked realm shows "Beat The Teahouse Cat to open Night Market" where the grid would be.
- `turned` flips that one piece over after a first win. Under reduced motion it is already face up.
- Starting a stage while another is in play asks first: "Leave stage 4? Your game there will be lost."
- Win buttons: "Next stage", "Face the boss" or "Enter <realm>" when something new is open, otherwise "Play again"; always "Map". Beating the last boss shows "You have finished the campaign".
- With nothing next, the menu button reads "Every realm cleared, ★ n of 150" and opens the map.
- Piece backs use theme variables, so they work in all nine themes.

- [ ] **Step 1:** Write `campaign.js` and `campaign.css`. Screen tests arrive with each game, in Tasks 6 and 7.
- [ ] **Step 2:** Run `node scripts/check.mjs` and `npx --yes @biomejs/biome@2.6.7 lint .`. Expected: both clean.
- [ ] **Step 3:** Commit "Campaign: shared map and pop-ups".

---

### Task 6: Mahjong campaign

**Files:** Modify `mahjong.html`, `mahjong.js`, `games.css`, `tests/e2e.mjs`

**Interfaces — Produces** in the save: `S.campaign` (`cleared`) and `S.stage`, a game like `S.current` plus `{ r, s, v, undos }`. `G` is whichever is in play; `G.r !== undefined` means a stage.

Behaviour:
- Start menu as in the spec. Free play opens a pop-up with the four boards, their bests and the dim switch.
- `noHints` and `noShuffle` disable their tools, and the stuck pop-up leaves out a reshuffle. `undo3` shows "Undo 2" and disables at 0.
- `faceDown`: blocked tiles get class `back`, an empty face and the label "Face-down tile". Recompute after every match, undo and reshuffle.
- In a stage, "New board" becomes "Restart" and asks first. Restart and Retry reset `undos`, `hints` and `shuffles`. Back goes to the map.
- A stage win calls `Campaign.payout`, `Campaign.record` and `award`, clears `S.stage`, and leaves `S.stats` and `S.current` alone.
- `validGame` also checks `S.stage`; a bad one is set to null and nothing else changes.
- Opening a stage with no tiles left goes straight to the win.

- [ ] **Step 1: Write failing phone checks.** Screens: menu with both games in play (`locked: true`), map new, map part done, map locked realm, map complete (all `locked: true`), stage pop-up, boss pop-up, free play pop-up, playing each of the five bosses, boss stuck, stage won, last boss won. Flow checks:
  - `'mahjong: a stage leaves the free game alone'`: save a free game, play a pair in a stage, compare `current` and `stats` before and after; resume the free game, then the stage, and compare both again.
  - `'mahjong: clearing a stage opens the next and pays once'`: finish stage 1, reload, check gold went up once by 15 and stage 2 is open.
  - `'mahjong: a win interrupted by closing still counts'`: save a stage with every tile gone, open it, expect the win pop-up.
  - `'mahjong: a broken stage is dropped on its own'`: save a stage with one face missing, expect progress and the free game intact.
  - `'mahjong: three undos is three, even after a reload'`.
  - `'mahjong: face-down tiles do not give themselves away'`: no blocked tile has face markup or a naming label.
- [ ] **Step 2:** Run `node tests/e2e.mjs tatami-mahjong`. Expected: the new checks FAIL.
- [ ] **Step 3:** Implement, loading the new scripts in order: `common.js`, `mahjong-core.js`, `mahjong-layouts.js`, `campaign-core.js`, `campaign-stages.js`, `campaign.js`, `mahjong.js`. Add all new files to `ASSETS` in `sw.js` now, so the offline check passes.
- [ ] **Step 4:** Run it again. Expected: PASS. Look at every new screenshot in `../e2e-kit/out/tatami-mahjong/`.
- [ ] **Step 5:** Commit "Mahjong: campaign".

---

### Task 7: Solitaire campaign

**Files:** Modify `solitaire.html`, `solitaire.js`, `games.css`, `tests/e2e.mjs`

**Interfaces — Produces** in the save: `S.campaign` and `S.stage`, a game like `S.current` plus `{ r, s, v, hints, undos, undo }`. `undo` holds the last five boards as plain `{ stock, waste, found, tab, hid, moves, trip }`.

Behaviour:
- Solitaire opens on the start menu. A new `#screen-menu` is the active screen, and the board is laid out when its screen shows, since it has no size before that. Free play opens the existing New deal pop-up; "Continue free game" resumes.
- First-time "How to play" opens from the menu.
- Hints and undos are counted only in stages. Undoing a board must keep `hints` and `undos`, and for the move limit must not return the spent move.
- `persist` writes `undo` for stages only. Reopening a stage fills `history` from it.
- The stats line replaces "Draw n" with "Trip 2 of 3" or "34 moves left" for those bosses.
- Out of moves: the stuck pop-up says "You've used all 180 moves." with Retry and Map, and no undo. Out of trips and stuck: "No trips through the deck are left, and nothing on the board can move on."
- Stage wins, drop rules, Restart and Back work as in Task 6.
- Opening a stage with every card home goes straight to the win; one that can finish itself does so.

- [ ] **Step 1: Write failing phone checks:** the same screens and the same first five flow checks as Task 6, for Solitaire, with these extra:
  - `'solitaire: opens on the menu'`
  - `'solitaire: undo survives closing a stage'`: make two moves, reload, undo twice, compare with the start.
  - `'solitaire: undo does not give back hints, undos or moves'`
  - `'solitaire: the last move of the limit ends the game'`, with no undo button in the pop-up.

  Update the existing Solitaire checks to resume from the menu first.
- [ ] **Step 2:** Run `node tests/e2e.mjs tatami-solitaire`. Expected: the new checks FAIL.
- [ ] **Step 3:** Implement, with the same script order as Task 6 minus the layouts file.
- [ ] **Step 4:** Run it with `node --test`, in parallel. Expected: both PASS. Look at every new screenshot.
- [ ] **Step 5:** Commit "Solitaire: campaign and start menu".

---

### Task 8: Hub, records and release

**Files:** Modify `hub.js`, `hub`-related styles if needed, `mahjong.js`, `solitaire.js`, `sw.js`, `tests/e2e.mjs`, `README.md`

- Hub card line, first that applies: free game in progress (as today); "Campaign stage in progress: <realm>, stage n"; "★ n of 150 campaign stars"; today's text.
- Each Records pop-up adds "Stages cleared n of 50" and "Campaign stars n of 150". Solitaire gains a Records pop-up for its menu: won, streak, minutes, best per draw count.
- Both "How to play" pop-ups add: "The campaign has 50 stages that get harder. Each realm ends with a boss who changes one rule."
- `index.html` needs no campaign scripts: count stars straight from the save.

- [ ] **Step 1: Write failing checks:** hub with both stages in progress (`locked: true`), both Records pop-ups, and `'a backup taken mid-stage restores exactly'`: full progress, a stage in play with undo history and a free game in both games; copy the code, reset, restore, compare both saves.
- [ ] **Step 2:** Run `node tests/e2e.mjs tatami-games`. Expected: FAIL. Implement. Expected: PASS.
- [ ] **Step 3:** Set `CACHE` to `tatami-games-v15`. Describe the campaign and `scripts/campaign/build.mjs` in `README.md`.
- [ ] **Step 4:** Run everything, in parallel: `node --test`, `node scripts/check.mjs`, the Biome lint, and the four e2e pages by name. Expected: all PASS.
- [ ] **Step 5:** Check the maps and a boss in the preview at 402 x 874 in the lacquer, parchment, sakura and neon themes, and once in landscape.
- [ ] **Step 6:** Commit "Campaigns for Mahjong and Solitaire, bump cache to v15", push, and wait for the Pages build to say `built`.
- [ ] **Step 7:** On the live site at 402 x 874, play one stage of each game through to its win and check the console is clean. Then reload offline and open both maps.
