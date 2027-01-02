// How hard each realm should be: the percentage of games a simple automatic player wins, lowest and highest allowed.
// Solitaire's player picks good-looking moves with some randomness; Mahjong's takes open pairs at random.
export const BANDS = {
  solitaire: [
    { stages: [90, 100], boss: [88, 95] },
    { stages: [72, 90], boss: [70, 80] },
    { stages: [48, 72], boss: [12, 60] },
    { stages: [25, 48], boss: [10, 36] },
    { stages: [8, 25], boss: [3, 16] },
  ],
  mahjong: [
    { stages: [90, 100], boss: [90, 95] },
    { stages: [75, 90], boss: [75, 82] },
    { stages: [55, 75], boss: [55, 65] },
    { stages: [35, 55], boss: [35, 45] },
    { stages: [15, 35], boss: [15, 25] },
  ],
};
// Rules the solver has to play by. Hint and undo limits don't change what can be won.
export const BOSS_RULES = [{}, {}, { maxTrips: 3 }, { moves: true }, { maxTrips: 3 }];

// Which board each Mahjong stage uses, in order, then the boss's
export const MAHJONG_PLAN = [
  { stages: ['steps', 'fan', 'gate', 'pond', 'steps', 'fan', 'gate', 'pond', 'lattice'], boss: 'cat' },
  { stages: ['stall', 'bridge', 'parasol', 'wave', 'stall', 'bridge', 'parasol', 'wave', 'stall'], boss: 'drum' },
  { stages: ['lantern', 'garden', 'boat', 'lantern', 'garden', 'boat', 'lantern', 'garden', 'boat'], boss: 'moth' },
  { stages: ['fortress', 'moat', 'watchtower', 'fortress', 'moat', 'watchtower', 'fortress', 'moat', 'watchtower'], boss: 'helmet' },
  { stages: ['pagoda', 'shrine', 'bell', 'pagoda', 'shrine', 'bell', 'pagoda', 'shrine', 'bell'], boss: 'dragon' },
];
