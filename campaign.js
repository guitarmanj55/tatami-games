'use strict';
// The campaign's screens, shared by Mahjong and Solitaire: the map of turned pieces, the stage and boss pop-ups, the
// start-menu button and the win. Each game says how to deal and resume a stage, and draws the face of its own pieces.
//
// CampaignUI({
//   game: 'mahjong' | 'solitaire',
//   cleared(), current()          the save: stages won, and the stage in play ({ r, s }) or null
//   setCleared(cleared)           saves a win and drops the stage in play, together
//   face(r, s), describe(spec)    a piece's face as HTML, and one line about a stage
//   start(spec), resume()         deal a stage, or go back to the one in play
// })
const CampaignUI = (() => {
const C = Campaign;
const { $, profile, award, sfx, ICON, fmtTime, show, modal, closeModal, modalOpen, confirmModal, toast, topbar, winModal, confetti } = Common;
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const NAMES = { mahjong: 'Mahjong', solitaire: 'Solitaire' };
const starStr = n => `<b>${'★'.repeat(n)}</b>${'★'.repeat(3 - n)}`;
const stageName = s => (s === C.BOSS ? 'Boss' : `Stage ${s + 1}`);

return function create(opts) {
  const { game } = opts, REALMS = C.REALMS[game];
  const recordOf = (r, s) => opts.cleared()[C.stageId(r, s)];
  const specOf = (r, s) => C.spec(CampaignStages, game, r, s, (recordOf(r, s) || {}).clears || 0);
  const playing = (r, s) => { const c = opts.current(); return !!c && c.r === r && c.s === s; };
  let realm = 0;

  /* ---------- Map ---------- */
  function renderMap(turned) {
    const cleared = opts.cleared(), R = REALMS[realm], open = C.realmOpen(cleared, realm), next = C.next(cleared);
    const tabs = REALMS.map((x, i) => {
      const ok = C.realmOpen(cleared, i);
      return `<button class="ctab ${i === realm ? 'on' : ''} ${ok ? '' : 'locked'}" data-realm="${i}" aria-label="${x.name}${ok ? '' : ', locked'}" aria-pressed="${i === realm}">${ok ? x.seal : LOCK}</button>`;
    }).join('');
    const piece = s => {
      const rec = recordOf(realm, s), isNext = !!next && next.r === realm && next.s === s;
      const state = rec ? 'done' : isNext ? 'next' : 'locked';
      const label = `Stage ${s + 1}, ${rec ? `cleared, ${rec.stars} of 3 stars` : isNext ? 'next to play' : 'locked'}`;
      return `<button class="cstage ${state} ${s === turned ? 'turned' : ''}" data-stage="${s}" aria-label="${label}">
        <span class="cpiece">${rec ? `<span class="cface">${opts.face(realm, s)}</span>` : ''}${!rec || s === turned ? `<span class="cback">${s + 1}</span>` : ''}</span>
        <span class="cstars">${rec ? starStr(rec.stars) : ''}</span></button>`;
    };
    const boss = recordOf(realm, C.BOSS), bossOpen = C.stageOpen(cleared, realm, C.BOSS);
    const body = open ? `<div class="cgrid">${Array.from({ length: C.BOSS }, (_, s) => piece(s)).join('')}</div>
      <button class="cboss ${boss ? 'done' : bossOpen ? 'next' : 'locked'}" data-stage="${C.BOSS}">
        <span class="cseal boss">${R.bossSeal}</span>
        <span class="cwho"><b>${R.boss}</b><small>${boss || bossOpen ? R.rules.map(k => C.RULES[k].name).join(', ') : 'Clear all nine stages to face the boss'}</small></span>
        ${boss ? `<span class="cstars">${starStr(boss.stars)}</span>` : bossOpen ? '<span class="chev">›</span>' : LOCK}</button>`
      : `<div class="card clocked">${LOCK}<p>Beat <b>${REALMS[realm - 1].boss}</b> to open ${R.name}.</p></div>`;
    $('#screen-map').innerHTML = `${topbar(`${NAMES[game]} campaign`, `★ ${C.starsTotal(cleared)} of 150`, `<div class="pill" style="color:var(--gold)">${ICON.coin}${profile().gold || 0}</div>`, 'menu')}
      <div class="ctabs">${tabs}</div>
      <div class="card crealm"><span class="cseal">${R.seal}</span><span class="cwho"><b>${R.name}</b><small>${R.lore}</small></span>
        <span class="ctotal">★ ${C.starsIn(cleared, realm)}<small>of 30</small></span></div>
      ${body}`;
  }
  // `turned` is a stage just won for the first time: its piece turns over as the map opens
  function openMap(r, { turned } = {}) {
    const next = C.next(opts.cleared()), cur = opts.current();
    realm = r ?? (cur ? cur.r : next ? next.r : REALMS.length - 1);
    renderMap(turned);
    show('map');
  }

  /* ---------- Starting a stage ---------- */
  function begin(r, s) {
    const go = () => { closeModal(); opts.start(specOf(r, s)); }, c = opts.current();
    if (!c) return go();
    if (playing(r, s)) return confirmModal('Start this stage again?', 'Your game there will be lost.', 'Start again', go, true);
    confirmModal(`Leave ${c.s === C.BOSS ? REALMS[c.r].boss : `stage ${c.s + 1}`}?`, `Your game there, in ${REALMS[c.r].name}, will be lost.`, 'Leave and start', go, true);
  }
  function stageModal(r, s) {
    const R = REALMS[r], boss = s === C.BOSS, rec = recordOf(r, s), spec = specOf(r, s), here = playing(r, s);
    const rules = boss ? `<div class="banner crule">${R.rules.map(k => `<b>${C.RULES[k].name}</b><p>${C.RULES[k].text}</p>`).join('')}</div>` : '';
    const best = rec ? `<p class="cbest"><span class="cstars">${starStr(rec.stars)}</span> Best time ${fmtTime(rec.best)}</p>` : '';
    const main = here ? '<button class="btn primary" data-act="resume">Continue</button><button class="btn" data-act="go">Start again</button>'
      : `<button class="btn primary" data-act="go">${rec ? 'Replay' : boss ? 'Face the boss' : 'Begin'}</button>`;
    modal(`<span class="cseal xl ${boss ? 'boss' : ''}">${boss ? R.bossSeal : R.seal}</span>
      <h2>${boss ? R.boss : stageName(s)}</h2><p class="muted" style="margin-top:0">${R.name}</p>
      <p>${opts.describe(spec)}</p>${rules}${best}
      ${boss && !rec ? `<p class="muted">Double gold${r + 1 < REALMS.length ? `, and the way to ${REALMS[r + 1].name}` : ''}.</p>` : ''}
      <div class="m-btns">${main}<button class="btn" data-act="close">${here || rec ? 'Close' : 'Not yet'}</button></div>`,
      { go: () => begin(r, s), resume: () => { closeModal(); opts.resume(); } });
  }
  function tapStage(s) {
    sfx.tap();
    if (C.stageOpen(opts.cleared(), realm, s)) return stageModal(realm, s);
    const next = C.next(opts.cleared());
    toast(s === C.BOSS ? 'Clear all nine stages first' : `Clear stage ${next.s + 1} first`);
  }

  /* ---------- Winning ---------- */
  // Saves the win, pays for it and shows it. `g` is the stage just won; `stats` is for the pop-up.
  function win(g, stars, stats) {
    const { r, s } = g, prev = recordOf(r, s), pay = C.payout(game, r, s, stars, prev), R = REALMS[r];
    opts.setCleared(C.record(opts.cleared(), r, s, stars, g.elapsed));
    const { levelUp } = award(pay.gold, pay.xp);
    const next = C.next(opts.cleared()), fresh = !prev, boss = s === C.BOSS;
    sfx.win(); confetti();
    let main = '<button class="btn primary" data-act="again">Play again</button>', extra = '';
    if (fresh && next) main = `<button class="btn primary" data-act="next">${next.s === C.BOSS ? 'Face the boss' : boss ? `Enter ${REALMS[next.r].name}` : 'Next stage'}</button>`;
    if (fresh && boss) extra = `<div class="banner gold">${next ? `${R.boss} is beaten. ${REALMS[next.r].name} is open.` : 'You have finished the campaign. Every realm is yours to replay.'}</div>`;
    const turned = fresh && !boss ? s : undefined;
    winModal({
      icon: `<span class="cseal xl ${boss ? 'boss' : ''}">${boss ? R.bossSeal : R.seal}</span>`,
      title: boss ? `${R.boss} is beaten!` : 'Stage cleared!', sub: `${R.name}, ${boss ? 'boss' : `stage ${s + 1}`}`, stars, stats,
      gold: pay.gold, xp: pay.xp, levelUp, extra,
      btns: `${main}<button class="btn" data-act="map">Map</button>`,
      handlers: {
        again: () => begin(r, s),
        next: () => {
          if (!boss && next.s !== C.BOSS) return begin(next.r, next.s);
          closeModal(); openMap(next.r, { turned });
          if (!boss) stageModal(next.r, next.s);
        },
        map: () => { closeModal(); openMap(r, { turned }); },
      },
    });
  }

  /* ---------- Start menu ---------- */
  function menuButton() {
    const cleared = opts.cleared(), cur = opts.current(), at = cur || C.next(cleared);
    const R = REALMS[at ? at.r : REALMS.length - 1];
    const text = at ? `${R.name}, ${at.s === C.BOSS ? 'the boss' : `stage ${at.s + 1}`}` : `Every realm cleared, ★ ${C.starsTotal(cleared)} of 150`;
    return `<button class="big primary" data-go="campaign"><span class="bi cseal">${R.seal}</span><span><b>${cur ? 'Continue campaign' : 'Campaign'}</b><small>${text}</small></span><span class="chev">›</span></button>`;
  }
  // The same version again, from the start
  const restart = g => opts.start(C.spec(CampaignStages, game, g.r, g.s, g.v));
  const title = g => `${REALMS[g.r].name}, ${g.s === C.BOSS ? 'boss' : `stage ${g.s + 1}`}`;

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-realm], [data-stage], [data-go="campaign"]');
    if (!t || modalOpen()) return;
    if (t.dataset.realm) { sfx.tap(); realm = +t.dataset.realm; return renderMap(); }
    if (t.dataset.stage) return tapStage(+t.dataset.stage);
    if (opts.current()) opts.resume(); else openMap();
  });
  // Two lines for a game's Records pop-up
  const records = () => `<div class="stat-grid two" style="margin-top:10px"><div class="stat"><b>${Object.keys(opts.cleared()).length} of 50</b><small>Stages cleared</small></div><div class="stat"><b>${C.starsTotal(opts.cleared())} of 150</b><small>Campaign stars</small></div></div>`;
  return { openMap, menuButton, records, win, restart, title, rulesOf: g => (g.s === C.BOSS ? REALMS[g.r].rules : []) };
};
})();
