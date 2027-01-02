# Mahjong and Solitaire campaigns: design

Status: draft, waiting for approval. Items marked **(call)** were chosen by the designer, not asked for; change them freely.

## Intent

Mahjong and Solitaire only offer one-off games. Add a campaign to each that starts easy and gets steadily harder, so there is somewhere to progress to, as Sudoku Quest already has. Both games stay quiet and unhurried.

### Goals
- A separate campaign per game: 5 realms of 10 stages, the tenth being the boss (50 stages per game).
- Ordinary stages only get tougher. Only bosses add a special rule.
- Every stage can be won, and bosses can be won with their rule on.
- Both campaigns share one map, one set of progress rules and one look.
- Free play keeps its current rules, rewards, stats and saved game.

### Non-goals
- No change to Sudoku. Its quest code is not moved into the shared campaign.
- No lives, energy, daily stages or story scenes.
- No campaign achievements in this release.

### Anti-goals
- A stage that cannot be won, or that blocks progress through bad luck.
- A countdown timer.
- Losing a free game by opening a campaign stage, or the reverse.

## Approaches considered

1. **Ready-made stages, one shared campaign (picked).** Stages are found and checked on the laptop and shipped as data. The climb is checked in advance, stages open instantly offline, and the screens are built once. Cost: the stages are fixed, eased by three versions of each.
2. **Stages made on the phone, shared campaign.** Replays never run out, but proving a hard Solitaire deal winnable may be slow and difficulty is less even.
3. **A separate campaign in each game.** Free to diverge, but the same screens are built, tested and fixed twice.

Map styles considered: a winding trail like Sudoku's, a mountain climb, and **turned pieces (picked)**.

## Stages

| Realm | Mahjong stages | Mahjong boss rule | Solitaire stages | Solitaire boss rule |
|---|---|---|---|---|
| 1 | Flat boards, about 24-40 tiles | No hints | Very easy, draw 1 | No hints |
| 2 | Two layers, about 40-64 tiles | No reshuffles | Easy, draw 1 | 3 undos |
| 3 | Garden size, about 64-90 | Tiles stay face down until free | Medium, draw 1 | 3 trips through the deck |
| 4 | Fortress and Pagoda size | 3 undos | Easier deals, draw 3 | Move limit |
| 5 | Shrine size, stacked high | Face down until free, and no reshuffles | Hard deals, draw 3 | 3 trips through the deck |

Difficulty rises within a realm as well as between realms. The first stage of a realm may be a little easier than the previous realm's ninth, so a new realm starts gently **(call)**.

**Measured difficulty decides, not size (call).** In a quick trial of 12 seeds per board, random play cleared Garden 37-95% of the time and Shrine 20-89%, so a bigger board is not reliably harder. The sizes above set the look; stages are chosen and ordered by a measured win rate.

| Realm | Mahjong: how often random play clears it |
|---|---|
| 1 | over 90% |
| 2 | 75-90% |
| 3 | 55-75% |
| 4 | 35-55% |
| 5 | 15-35% |

- Solitaire uses one measure for draw 1 and draw 3: how often a simple automatic player wins the deal. Bands are set once real deals have been measured, each realm's average clearly below the last. "Easier" in realm 4 means easier among draw 3 deals; the realm is still harder than realm 3.
- **The top is challenging, not brutal:** no stage is used if the simple player never wins it in its tries, because there is no way to skip a stage.
- Bosses are measured with their rule on where the rule affects that player, and are at least as hard as their realm's average.
- If new layouts can't reach a band by choosing seeds, change the layout, not the band.

### Realms and bosses **(call)**

| Realm | Mahjong | Boss | Solitaire | Boss |
|---|---|---|---|---|
| 1 | 茶 Tea Garden | 猫 The Teahouse Cat | 紙 Paper Village | 鶴 The Paper Crane |
| 2 | 市 Night Market | 狸 The Market Tanuki | 川 Willow River | 亀 The River Turtle |
| 3 | 灯 Lantern Town | 影 The Lantern Shadow | 橋 Moon Bridge | 鬼 The Bridge Oni |
| 4 | 城 Hill Castle | 侍 The Castle Samurai | 霧 Mist Forest | 狐 The Mist Fox |
| 5 | 寺 Summit Temple | 龍 The Temple Dragon | 月 Moon Palace | 姫 The Moon Princess |

### What is shipped
- Each stage has three versions. The version played is `clears % 3`, so a replay after a win gives a different game. Retrying after getting stuck gives the same one.
- **Mahjong:** a layout id and three seeds. Dealing is already repeatable from a seed and always clearable. About 20 layouts in all, including the existing four, with at least four different layouts per realm **(call)**. New layouts are at most 8 tiles wide so faces stay readable at 402px. Free play keeps showing only its existing four.
- **Solitaire:** three seeds and the draw count. The deck comes from a repeatable seeded shuffle in the Solitaire rules file. The move-limit boss also has a limit for each version.

### The laptop tool
A Node script, never loaded by the app, writes the stage data file.
- **Solitaire:** a solver must find a full winning line for every version, with the boss rule on. Deals it cannot solve within its search budget are thrown away. Rank deals by how often a simple automatic player wins them over many tries, then by the solver's effort.
- **Mahjong:** rank seeds by how often a player picking random available pairs clears the board without help. Boards that start with too few open pairs are thrown away for realms 1 and 2.
- **Move limit:** the solver's winning line plus 40%, rounded up to the next ten **(call)**. The solver's line counts moves exactly as the game does, including turning the deck.
- Running it again with the same inputs gives the same file.

## Boss rules, exactly

- **No hints:** the Hint button is disabled.
- **No reshuffles:** the Shuffle button is disabled, and the "No more moves" pop-up doesn't offer a reshuffle. Retry and undo still work.
- **3 undos:** the Undo button shows how many are left. Used undos are not given back by undoing, and the count survives closing the app. Retry resets it. Solitaire only keeps its undo history in memory today, so stages must also save at least their last three boards, in a form the restore check accepts; otherwise reopening a boss would show undos left with nothing to undo. Free play is unchanged.
- **Face down until free (Mahjong):** a blocked tile shows its back. It turns over when it becomes free. If an undo blocks it again, it turns back. Screen-reader labels must not reveal it. "Matches open" counts only free tiles, as now.
- **3 trips (Solitaire):** the first pass through the deck is trip 1, so the pile can be turned over twice. The stats line shows the trip. Undo restores the trip.
- **Move limit (Solitaire):** the stats line shows moves left. Undo does not give the spent move back. Once every card is face up with no deck left, the game finishes itself and the limit no longer applies.

When a limit means nothing useful is left, the usual "No more moves" pop-up appears with wording for that rule. The stuck check has to understand limited trips; today it assumes endless ones. Running out of moves always shows the pop-up, with Retry first and no undo.

Buttons the rule forbids are disabled, and the boss pop-up explains the rule before the start.

## Progress, stars and rewards

- Clearing a stage opens the next; beating a boss opens the next realm. Cleared stages can be replayed.
- **Mahjong stars:** as now. None used of hints and reshuffles = 3, one or two = 2, more = 1. The free reshuffle offered when stuck still doesn't count.
- **Solitaire stars (call for the middle tier):** 3 for no hints and at most 5 undos; 2 for at most 2 hints and at most 15 undos; otherwise 1. Solitaire must start counting hints and undos in the saved game, and an undo must not roll those counts back.
- Retry clears the counts, as Mahjong does now.
- **Gold:** as Sudoku. Gold per star times newly earned stars, plus 20% of the gold per star for any replay. Bosses double the newly earned part.
- Gold per star by realm **(call)**: Mahjong 5, 7, 9, 12, 16. Solitaire 7, 9, 11, 14, 17.
- **XP (call):** six times the realm's gold per star, times 0.5, 0.75 or 1 for 1, 2 or 3 stars, doubled for bosses, paid on every clear.
- The best time is kept and shown, but never affects stars or gold.

## Saved games

- Campaign progress and the stage in play live inside each game's existing save (`tatami.solitaire.v1`, `tatami.mahjong.v1`) as new fields, so backup, restore and reset cover them. Old saves load unchanged.
- The free game and the campaign stage are separate saved games. Opening one never touches the other.
- Opening a different stage while one is under way asks before dropping it.
- Campaign games don't change the free-play streak, best times or win counts **(call)**. Leaving a stage has no penalty.
- The restore check limits nesting to 7 levels and text to simple ids. Keep the campaign stage at the top level of the save: Mahjong's undo history is already deep.

## Screens

Everything uses the existing themes and fonts and works in all of them.

### Start menu (both games)
Top to bottom: title bar with gold; three sample pieces; **Campaign** (the main button, naming the realm and stage, or "Continue" when one is in play); **Continue free game** (only if there is one); **Free play**; How to play and Records.
- Mahjong's Free play opens a pop-up with the four boards, their best times and the switch for dimming blocked tiles.
- Solitaire's Free play opens its existing New deal pop-up. Solitaire now opens on this menu instead of straight into a deal.
- Back from a free game goes to the menu; back from the menu goes to the hub.

### Campaign map: turned pieces
- Title bar with total stars out of 150, five realm tabs, a realm card with its stars out of 30, then a 3 x 3 grid of stages and a wide boss plaque below.
- A stage not yet cleared is a face-down tile (Mahjong) or card (Solitaire) with its number. A cleared stage is face up with its stars. The next stage has a gold outline. Locked stages are dimmer and explain themselves when tapped.
- Returning from a first win turns that piece over: the one deliberate animation. Reduced motion shows it already turned.
- It opens on the realm in progress. A locked realm's tab says which boss to beat.
- The whole realm fits at 402 x 874 with no scrolling.

### Pop-ups
- **Stage:** name, a short description, best stars and time if cleared, Begin or Replay.
- **Boss:** seal, name, rule in a sentence, double gold, "Face the boss", "Not yet".
- **Win:** the existing win pop-up, with Next stage (or Face the boss, or Enter the next realm) and Map. Finishing realm 5 shows a completion message.
- **No more moves:** Retry first, then whatever the stage allows, then Map.

### In play
The title shows realm and stage, and the subtitle shows any boss rule. The "New" tool becomes **Restart** in a stage and asks first. Back goes to the map.

### Elsewhere
- Hub cards mention a campaign stage in progress, otherwise campaign stars once there are any.
- Each game's Records pop-up adds stages cleared and campaign stars.
- How to play gains a line about the campaign.

## Constraints

- Plain HTML, CSS and JavaScript with no build step or runtime dependencies. Pure rules stay in `*-core.js` files that run in Node.
- iPhone 16 Pro first: 402 x 874, nothing tappable in the top 104px or under the home bar, no scrolling on menu, map or game screens, and a quick landscape check.
- Works offline. New files go into the service worker's list and the cache version goes up.
- The stage data should stay small, well under 50KB.

## Checks

- **Node tests:** unlocking, stars and gold; every shipped Mahjong stage deals and can be cleared; measured difficulty falls in each realm's band and rises from realm to realm; every shipped Solitaire version's winning line replays to a win under its rule; counts survive undo; the stuck check respects limited trips; old saves load; a save with both a free game and a stage passes backup and restore.
- Winning lines are kept in a test fixture, not shipped in the app.
- **Phone check (`tests/e2e.mjs`):** menus, maps (new, part done, locked realm, complete), stage and boss pop-ups, a game under each boss rule, wins and stuck pop-ups, for both games, online and offline. Existing Solitaire checks change because it now opens on the menu.
- After deploying, play a stage of each game on the live site at 402 x 874 with a clean console.

## Left to the builder

File layout, save field names, solver method and search budget, exact layouts, wording of short texts, and how each theme colours the piece backs, within the rules above.
