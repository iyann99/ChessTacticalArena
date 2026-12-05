import { h, modal } from '../dom.js';
import { t, tp, ts, getLang, describeAbility } from '../i18n.js';
import { avatarEl, iconEl } from '../common.js';
import { url, piecePath } from '../assets.js';
import { BoardView } from '../board.js';
import { R, createMatch, applyAction, previewAction, promotionActions, replay, basicMoveTargets, basicAttackTargets, targetsFor, canUseAbility, unitAt, hashSeed, mulberry, shuffle, validateFormation, promotionOptions } from '../../core/index.js';
import { abilityActions } from '../../core/abilities.js';
import { pickLoadout } from '../../ai/loadoutPicker.js';
import * as store from '../../platform/storage.js';
import * as audio from '../../platform/audio.js';
import { vibrate } from '../../platform/haptics.js';
import { toggleFullscreen, fsSupported } from '../../platform/fullscreen.js';
import { encyclopedia } from './encyclopedia.js';
import { endgameInfo } from '../../core/index.js';
import { describeAction, tipText, MARKS, markLabel } from '../notation.js';
import { summarize } from '../summary.js';
import * as Missions from '../missions.js';
import { steps as BASIC_STEPS, lessons as TACTIC_STEPS, tutorialBase } from '../tutorial.js';
import { cloneState } from '../../core/state.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

function buildSetup(app, p, rnd) {
  const army = app.army(), opts = p.opts || {};
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  if (p.mode === 'hotseat') {
    return { setup: { seed, white: { ...army }, black: { ...army }, opts: { suddenDeath: opts.suddenDeath !== false, randomSkill: false } }, level: null };
  }
  const lv = app.levels[(p.level || 1) - 1];
  const r = mulberry(hashSeed(seed + 'setup'));
  const lo = pickLoadout(lv.ai.loadout, r, army.loadout, lv.ai.counterAware);
  let formation = app.bundle.units.formation.default;
  if (opts.botFormation === 'rnd') for (let i = 0; i < 20; i++) { const f = shuffle(formation.slice(), r); if (validateFormation(f)) { formation = f; break; } }
  return {
    level: lv,
    setup: { seed, white: { loadout: army.loadout, variants: army.variants, formation: army.formation }, black: { loadout: lo, variants: {}, formation, hpMult: lv.modifiers.botHpMult },
      opts: { suddenDeath: opts.suddenDeath !== false, randomSkill: !!opts.randomSkill } },
  };
}

export function match(app, p) {
  const tut = p.mode === 'tutorial' || p.mode === 'tactics' ? { i: 0, tactics: p.mode === 'tactics' } : null;
  const TUT_STEPS = tut?.tactics ? TACTIC_STEPS : BASIC_STEPS;
  const resume = p.resume;
  const mode = resume ? resume.mode : p.mode, opts = resume ? resume.opts : (p.opts || {}), levelNo = resume ? resume.level : p.level;
  const built = tut ? { setup: { seed: 1 }, level: null } : resume ? { setup: resume.setup, level: levelNo ? app.levels[levelNo - 1] : null } : buildSetup(app, p);
  const lv = built.level, hot = mode === 'hotseat' || !!tut, setup = built.setup;
  let actions = resume ? resume.actions.slice() : [];
  let s = tut ? tutorialBase(app.bundle.config.defaultPresets) : replay(setup, actions);
  if (tut) { TUT_STEPS[0].setup(s); s.cur = 'w'; }
  audio.music(lv?.boss ? 'boss' : 'match');

  const ai = lv?.ai;
  const S = app.settings;
  const annots = resume?.annots ? { ...resume.annots } : {};
  const MD = app.missionData, MS = (!tut && mode !== 'hotseat') ? Missions.load(MD) : null, seenMission = new Set();
  const st = { tips: app.bundle.config.tips ?? 3, kills: 0, kingMin: 1, lost0: 0, dismissed: -1, busy: false, dead: false, sel: null, mode: null, pending: null, timer: null, chatCd: 0 };
  const persona = lv?.persona || 'calm';

  // ---- DOM ----
  const canvas = h('canvas', { class: 'board', 'aria-label': 'board' });
  const wrap = h('div', { class: 'board-wrap' }, canvas);
  const wrapHost = wrap; 
  const turnLbl = h('div', { class: 'turn' }), timerLbl = h('div', { class: 'timer' });
  const tutBox = tut ? h('div', { class: 'tutbox' }) : null;
  const info = h('div', { class: 'info' }), abBar = h('div', { class: 'abbar' }), confirmBar = h('div', { class: 'confirm hidden' });
  const oppBubble = h('div', { class: 'bubble hidden' }), meBubble = h('div', { class: 'bubble hidden' });
  const oppPanel = h('div', { class: 'panel opp' }, lv ? avatarEl(app, lv.avatar, 'avatar') : h('b', null, 'P2'), h('div', null, h('b', null, lv ? lv.name : 'Player 2'), h('small', null, lv ? `${t('level')} ${lv.id}` : '')), oppBubble);
  const mePanel = h('div', { class: 'panel me' }, h('b', null, hot ? 'P1' : '♔'), meBubble);
  const toast = h('div', { class: 'toast hidden' });
  const endBar = h('div', { class: 'endbar' });
  const markChip = h('div', { class: 'markchip hidden', onClick: () => markChip.classList.add('hidden') });
  const tipBtn = (!tut && app.settings.tips !== false) && h('button', { class: 'btn icon', 'aria-label': 'Tip', onClick: () => human(() => giveTip()) }, '💡');
  const passBtn = h('button', { class: 'btn', onClick: () => human(() => commit({ type: 'pass' })) }, t('pass'));
  const chatBtn = !hot && opts.chat !== false && h('button', { class: 'btn icon', 'aria-label': t('chat'), onClick: () => openChat() }, '💬');
  const root = h('main', { class: 'screen match' },
    h('div', { class: 'topbar' },
      h('button', { class: 'btn icon', 'aria-label': t('menu'), onClick: () => pauseMenu() }, '☰'), turnLbl, timerLbl, tipBtn, chatBtn,
      fsSupported() && h('button', { class: 'btn icon', 'aria-label': t('fullscreen'), onClick: toggleFullscreen }, '⛶')),
    endBar,
    h('div', { class: 'stage' }, oppPanel, wrap, mePanel),
    h('div', { class: 'bottom' }, tutBox, info, abBar, confirmBar, h('div', { class: 'row' }, passBtn)),
    toast, h('div', { class: 'rotate-hint' }, t('rotate')));
  app.root.append(root);
  wrap.append(markChip);

  const view = new BoardView(canvas, { map: app.map, fxManifest: app.fxManifest, opts: { skin: S.skin, colorblind: S.colorblind, reduceMotion: S.reduceMotion, fxQuality: S.fxQuality } });
  const ro = new ResizeObserver(() => view.resize()); ro.observe(wrap);
  view.setState(s);
  const tutShow = () => { if (tut) tutBox.replaceChildren(TUT_STEPS[tut.i].text[getLang()]); };
  tutShow();

  const say = (txt, ms = 1400) => { toast.textContent = txt; toast.classList.remove('hidden'); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.add('hidden'), ms); };
  const isHumanTurn = () => !s.over && (hot || s.cur === 'w');
  const human = fn => { if (st.busy || st.dead || !isHumanTurn()) return; fn(); };
  const unitName = u => `${tp(u.type)}${u.elite ? '★' : ''}`;
  const sq = pos => 'abcdefgh'[pos & 7] + (8 - (pos >> 3));

  // ---- selection / highlights ----
  function clearSel() { st.sel = null; st.mode = null; st.pending = null; view.setHighlights({}); view.setPreview(null); confirmBar.classList.add('hidden'); renderInfo(); }
  function select(u) {
    audio.sfx('select');
    const abils = u.abil.map(id => R().abilities[id]).map(def => ({ def, ok: canUseAbility(s, u, def), targets: canUseAbility(s, u, def) ? targetsFor(s, u, def) : [] }));
    st.sel = { id: u.id, moves: new Set(basicMoveTargets(s, u)), attacks: new Set(basicAttackTargets(s, u)), abils };
    st.mode = null; st.pending = null; view.setPreview(null); confirmBar.classList.add('hidden');
    view.setHighlights({ selected: u.pos, moves: st.sel.moves, attacks: st.sel.attacks });
    renderInfo();
  }
  function startAbility(a) {
    const u = s.units[st.sel.id];
    audio.sfx('select');
    st.mode = a; st.pending = null; view.setPreview(null);
    if (a.def.target.kind === 'self') { setPending({ to: u.pos }); return; }
    view.setHighlights({ selected: u.pos, abilities: new Set(a.targets.map(x => x.to)) });
    renderInfo();
  }
  function setPending(tg) {
    st.pending = tg;
    const u = s.units[st.sel.id], def = st.mode.def;
    const act = { type: 'ability', unitId: u.id, abilityId: def.id, to: tg.to, ...(tg.extra != null ? { extra: tg.extra } : {}) };
    const pv = previewAction(s, act), m = new Map();
    for (const e of pv.events) {
      const pos = x => (pv.nextState.units[x].pos >= 0 ? pv.nextState.units[x].pos : s.units[x].pos);
      if (e.t === 'hit' && e.dmg > 0) { const o = m.get(pos(e.unit)); const d = (o?.n || 0) + e.dmg; m.set(pos(e.unit), { n: d, text: '-' + d, color: '#ff8a80' }); }
      else if (e.t === 'miss') m.set(pos(e.unit), { n: 0, text: t('miss'), color: '#cbd5e1' });
      else if (e.t === 'heal') m.set(pos(e.unit), { n: e.amount, text: '+' + e.amount, color: '#86efac' });
    }
    for (const id of pv.kills) { const pp = s.units[id].pos; const o = m.get(pp); m.set(pp, { text: (o?.text || '') + ' ☠', color: '#ffd24a' }); }
    view.setPreview(m);
    view.setHighlights({ selected: u.pos, abilities: def.target.kind === 'self' ? new Set() : new Set(st.mode.targets.map(x => x.to)), pending: tg.to });
    confirmBar.replaceChildren(h('button', { class: 'btn accent', onClick: () => human(() => { const a = act; clearSel(); commit(a); }) }, `${t('confirm')} — ${app.map.abilities[def.id].name}`),
      h('button', { class: 'btn', onClick: () => { st.mode = null; st.pending = null; select(u); } }, t('cancel')));
    confirmBar.classList.remove('hidden');
  }

  function renderInfo() {
    abBar.replaceChildren();
    const u = st.sel && s.units[st.sel.id];
    if (!u) { info.textContent = isHumanTurn() ? t('selectUnit') : ''; return; }
    const P = R().units.promotion;
    const next = u.type === 'pawn' ? P.points[0] : u.type === 'queen' || u.type === 'king' ? null : u.elite ? P.points[2] : P.points[1];
    info.replaceChildren(h('b', null, `${unitName(u)} @${sq(u.pos)}`), ` ${t('hp')} ${u.hp}/${u.maxHp}`, next != null ? ` · ${t('pts')} ${u.pts}/${next}` : '',
      u.st.length ? ` · ${u.st.map(x => `${ts(x.id)}${x.left}`).join(' ')}` : '', st.mode ? h('div', { class: 'muted small' }, describeAbility(st.mode.def)) : '');
    for (const a of st.sel.abils) {
      const cd = u.cd[a.def.id] || 0;
      abBar.append(h('button', { class: 'ab' + (st.mode?.def.id === a.def.id ? ' on' : ''), disabled: !a.ok || !a.targets.length, title: describeAbility(a.def), onClick: () => human(() => startAbility(a)) },
        iconEl(app, a.def.id), h('span', null, app.map.abilities[a.def.id].name), cd > 0 && h('i', { class: 'cd' }, cd)));
    }
    const po = promotionOptions(s, u);
    if (po.length && isHumanTurn()) abBar.append(h('button', { class: 'ab promo', onClick: () => promoModal() }, '⬆ ' + t('promote')));
  }
  function renderHud() {
    turnLbl.textContent = s.over ? '' : `${t('turn')} ${s.turns[s.cur] + 1} · ${hot ? (s.cur === 'w' ? 'P1' : 'P2') : isHumanTurn() ? t('yourTurn') : t('botThinking')}`;
    passBtn.disabled = !isHumanTurn() || st.busy;
    renderEndBar();
    view.setFlip(hot && s.cur === 'b' && S.reduceMotion !== undefined && !!opts.flip);
    renderInfo();
  }

  function renderEndBar() {
    if (tut) return;
    const e = endgameInfo(s), w = Math.round(e.pct.w * 100), b = Math.round(e.pct.b * 100);
    const sd = e.toSD == null ? '' : e.toSD > 0 ? `${t('sdIn')} ${e.toSD}` : `${t('sdActive')} ${e.rings}/${R().config.suddenDeath.rings}`;
    endBar.className = 'endbar' + (e.toLimit <= 5 ? ' warn' : '');
    endBar.replaceChildren(
      h('span', { class: 'hpmeter', title: t('teamHp') }, h('i', { class: 'w', style: { width: w + '%' } }), h('i', { class: 'b', style: { width: b + '%' } })),
      h('span', null, `${w}% : ${b}%`), sd && h('span', { class: 'chip-s' }, sd),
      h('span', { class: 'chip-s' + (e.toLimit <= 5 ? ' hot' : '') }, `${t('limitIn')} ${e.toLimit}`));
  }

  // ---- annotations, tips, missions ----
  function showMarks(marks, extra, ms = 4200) {
    if (!marks.length) return;
    const prim = marks[0];
    markChip.replaceChildren(
      h('span', { class: 'mk-g', style: { color: MARKS[prim].color } }, marks.join(' ')),
      h('span', { class: 'mk-t' }, h('b', null, marks.map(markLabel).join(' · ')), extra && h('small', null, extra)));
    markChip.style.borderColor = MARKS[prim].color; markChip.classList.remove('hidden');
    clearTimeout(showMarks.t); showMarks.t = setTimeout(() => markChip.classList.add('hidden'), ms);
  }
  const abName = def => app.map.abilities[def.id]?.name;
  async function annotate(prev, action, idx) {
    if (app.settings.annotate === false || tut) return;
    try {
      const r = await app.bot.analyze(prev, action);
      if (st.dead || !r) return;
      annots[idx] = { ...(annots[idx] || {}), marks: [...r.marks, ...(annots[idx]?.marks?.includes('★') ? ['★'] : [])], loss: r.loss, best: r.isBest ? null : describeAction(prev, r.best.action, abName) };
      const bad = r.marks.some(m => ['?!', '?', '??'].includes(m));
      showMarks(annots[idx].marks, bad ? `${t('bestWas')}: ${annots[idx].best}` : null);
    } catch { /* analysis is best-effort */ }
  }
  function missionCheck(idx) {
    if (!MS) return;
    const live = summarize(setup, actions, { mode, level: levelNo });
    for (const m of Missions.preview(MD, MS, live, seenMission)) {
      seenMission.add(m.id);
      (annots[idx] ||= { marks: [] }).marks.push('★');
      showMarks(['★'], m.text[getLang()], 5200); audio.sfx('promote');
    }
  }
  async function giveTip() {
    if (st.tips <= 0) return say(t('noTips'));
    const promo = promotionActions(s, s.cur);
    st.tips--; tipBtn.dataset.left = st.tips; st.busy = true; renderHud();
    info.textContent = '💡 …';
    let facts = null;
    try { facts = promo.length ? null : await app.bot.advise(s); } catch { /* fall through */ }
    st.busy = false;
    if (st.dead) return;
    renderHud();
    if (promo.length) { info.textContent = '💡 ' + t('tipPromo'); return promoModal(); }
    if (!facts) { info.textContent = '💡 ' + t('tipNone'); return; }
    const { act, why } = tipText(s, facts, abName), a = facts.action, u = s.units[a.unitId];
    view.setHighlights({ selected: u?.pos, abilities: a.type === 'pass' ? new Set() : new Set([a.to]), pulse: true });
    info.replaceChildren(h('b', null, '💡 ' + act), h('div', { class: 'muted small' }, why));
  }

  // ---- input ----
  const getPos = e => view.tileAt(e.clientX, e.clientY);
  canvas.addEventListener('pointerdown', e => {
    audio.unlock();
    const pos = getPos(e); if (pos < 0) return;
    human(() => onTap(pos));
  });
  function onTap(pos) {
    const u = unitAt(s, pos);
    if (st.mode) {
      const c = st.mode.targets.filter(x => x.to === pos);
      if (c.length === 1) return setPending(c[0]);
      if (c.length > 1) return pickExtra(c);
      if (u && u.owner === s.cur && u.type !== 'wall') return select(u);
      audio.sfx('invalid'); return clearSel();
    }
    if (st.sel) {
      const U = s.units[st.sel.id];
      if (st.sel.moves.has(pos)) { clearSel(); return commit({ type: 'move', unitId: U.id, to: pos }); }
      if (st.sel.attacks.has(pos)) return attack(U, pos);
    }
    if (u && u.owner === s.cur && u.type !== 'wall') return select(u);
    if (st.sel) { audio.sfx('deselect'); clearSel(); }
  }
  function attack(U, pos) {
    const base = { type: 'attack', unitId: U.id, to: pos, advance: false };
    const pv = previewAction(s, base);
    clearSel();
    if (pv.kills.includes(s.board[pos])) {
      const m = modal(app, h('div', null, h('p', null, t('advance')), h('div', { class: 'row' },
        h('button', { class: 'btn accent', onClick: () => { m.close(); commit({ ...base, advance: true }); } }, t('yes')),
        h('button', { class: 'btn', onClick: () => { m.close(); commit(base); } }, t('no')))), { onClose: false });
    } else commit(base);
  }
  function pickExtra(c) {
    const m = modal(app, h('div', { class: 'opts' }, h('h3', null, t('pickDead')), c.map(x => {
      const d = s.units[x.extra];
      return optCard(d, unitName(d), `${t('pts')} ${d.pts}`, () => { m.close(); setPending(x); });
    })));
  }
  function promoModal() {
    const acts = promotionActions(s, s.cur);
    if (!acts.length) return;
    const m = modal(app, h('div', { class: 'opts' }, h('h3', null, t('pickPromo')),
      acts.map(a => {
        const u = s.units[a.unitId], label = a.to === 'bonus' ? t('bonus') : a.to === 'elite' ? `${tp(u.type)} → ${t('elite')} ★` : `${tp(u.type)} → ${tp(a.to)}`;
        return optCard(a.to === 'bonus' || a.to === 'elite' ? u : { ...u, type: a.to, variant: null }, label, `@${sq(u.pos)} · ${t('hp')} ${u.hp}/${u.maxHp}`, () => { m.close(); commit(a); });
      }),
      h('button', { class: 'btn ghost full', onClick: () => { st.dismissed = s.turns[s.cur]; m.close(); } }, t('later'))), { onClose: () => { st.dismissed = s.turns[s.cur]; } });
  }
  // One uniform card per choice (same height/width, piece art left, two text lines).
  function optCard(u, title, sub, onClick) {
    const va = u.variant && R().units.variants[u.variant]?.assets.w;
    return h('button', { class: 'opt', onClick },
      h('img', { src: url(piecePath(u.type, 'w', va)), alt: '', width: 40, height: 40 }),
      h('span', { class: 'opt-t' }, h('b', null, title), h('small', null, sub)));
  }

  // ---- commit pipeline ----
  async function commit(action) {
    if (st.busy || st.dead) return;
    if (tut && TUT_STEPS[tut.i].expect && !TUT_STEPS[tut.i].expect(action, s)) {
      audio.sfx('invalid'); const hn = TUT_STEPS[tut.i].hint?.(action, s);
      if (hn) { tutBox.replaceChildren(h('div', null, TUT_STEPS[tut.i].text[getLang()]), h('div', { class: 'why' }, '↻ ' + t('tryAgain') + ' ' + hn[getLang()])); clearSel(); return; }
      say(getLang() === 'id' ? 'Ikuti instruksi di atas' : 'Follow the instruction above'); return;
    }
    const prev = s, r = applyAction(s, action);
    if (r.events[0]?.t === 'invalid') { audio.sfx('invalid'); say('✗ ' + r.events[0].reason); return; }
    st.busy = true; renderHud();
    const mover = prev.cur, human = hot || mover === 'w';
    s = r.nextState; actions.push(action);
    const idx = actions.length - 1;
    if (human && action.type !== 'pass' && action.type !== 'promote') annotate(prev, action, idx);
    view.setState(s);
    track(r.events, prev);
    await view.playEvents(r.events, prev);
    st.busy = false;
    if (!tut && action.type !== 'promote') store.set('autosave', { mode, level: levelNo, opts, setup, actions, annots });
    if (human && !tut) missionCheck(idx);
    after(r.events, action);
  }
  function track(events, prev) {
    for (const e of events) {
      if (e.t === 'kill' && s.units[e.src]?.owner === 'w' && s.units[e.unit].owner === 'b' && s.units[e.unit].type !== 'wall') st.kills++;
      if (e.t === 'hit' && e.dmg > 0 && s.units[e.unit].owner === 'w') vibrate(S.haptics, 25);
      if (e.t === 'kill' && s.units[e.unit].owner === 'w') vibrate(S.haptics, [40, 30, 40]);
    }
    const k = s.units.find(u => u.type === 'king' && u.owner === 'w'); st.kingMin = Math.min(st.kingMin, k.hp / k.maxHp);
    const b = s.units.find(u => u.type === 'king' && u.owner === 'b');
    if (b.alive && b.hp / b.maxHp < 0.3) botSay('kingLow');
    if (events.some(e => e.t === 'kill' && s.units[e.unit].owner === 'w' && s.units[e.unit].type !== 'wall')) botSay('botKill');
    if (events.some(e => e.t === 'promote' && s.units[e.unit].owner === 'w')) botSay('playerPromote');
  }
  function after(events, action) {
    if (tut) {
      const why = TUT_STEPS[tut.i].why;
      if (why) { tutBox.replaceChildren(h('div', { class: 'why' }, h('b', null, t('whyL') + ' '), why[getLang()]), h('button', { class: 'btn accent', onClick: () => tutNext() }, t('nextL') + ' →')); return; }
      return tutNext();
    }
    if (s.over) return finish();
    clearSel(); renderHud();
    if (action.type === 'promote') { if (isHumanTurn()) { st.sel = null; } return; }
    startTurn();
  }
  function tutNext() {
    clearSel();
    if (tut.i >= TUT_STEPS.length - 1) { store.set(tut.tactics ? 'tacticsDone' : 'tutorialDone', true); app.go('menu'); return; }
    tut.i++;
    const n = cloneState(s); n.cur = 'w'; n.over = false; n.winner = null;
    TUT_STEPS[tut.i].setup(n);
    s = n; view.setState(s); tutShow(); renderHud();
    if (TUT_STEPS[tut.i].expect === null) tutBox.append(h('div', { class: 'row' }, h('button', { class: 'btn accent', onClick: () => { store.set('tutorialDone', true); app.go('menu'); } }, t('toMenu'))));
    else if (promotionActions(s, 'w').length) promoModal();
  }
  function startTurn() {
    if (tut) return;
    clearTimeout(st.timer); clearInterval(st.tick); timerLbl.textContent = '';
    if (isHumanTurn()) {
      if (hot) { view.setFlip(!!opts.flip && s.cur === 'b'); }
      if (promotionActions(s, s.cur).length && st.dismissed !== s.turns[s.cur]) promoModal();
      if (opts.timer > 0) {
        let left = opts.timer; timerLbl.textContent = left + 's';
        st.tick = setInterval(() => { left--; timerLbl.textContent = left + 's'; if (left <= 0) { clearInterval(st.tick); document.querySelectorAll('.modal-back').forEach(x => x.remove()); st.busy = false; clearSel(); commit({ type: 'pass' }); } }, 1000);
      }
    } else botMove();
  }
  async function botMove() {
    st.busy = true; renderHud();
    const t0 = Date.now(), [a, b] = ai.thinkMs;
    const res = await app.bot.think(s, ai, { timeBudgetMs: Math.min(ai.timeBudgetMs, 1200) });
    await sleep(Math.max(0, a + Math.random() * (b - a) - (Date.now() - t0)));
    if (st.dead) return;
    st.busy = false;
    for (const pa of res.promos) await commit(pa);
    if (st.dead) return;
    const chk = applyAction(s, res.action);
    await commit(chk.events[0]?.t === 'invalid' ? { type: 'pass' } : res.action);
  }

  // ---- chat ----
  function bubble(el, text) { el.textContent = text; el.classList.remove('hidden'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.add('hidden'), 3200); audio.sfx('chat_pop'); }
  function botSay(trigger) {
    if (!lv || opts.chat === false || S.muteBot || hot) return;
    const tr = app.chat.triggers.find(x => x.event === trigger); if (!tr || Math.random() > tr.p) return;
    const now = s.turns.w + s.turns.b; if (trigger !== 'matchEnd' && trigger !== 'matchStart' && now - st.chatCd < app.bundle.config.chat.botCooldownTurns) return;
    st.chatCd = now;
    const cat = tr.cats[Math.floor(Math.random() * tr.cats.length)];
    if (cat === 'emoji') return bubble(oppBubble, app.chat.emoji[Math.floor(Math.random() * 12)]);
    const lines = app.chat.botLines[cat]; if (!lines) return;
    const L = lines[Math.floor(Math.random() * lines.length)][getLang()], d = app.chat.persona[persona] || {};
    bubble(oppBubble, (d.pre || '') + L + (d.suf || ''));
  }
  function openChat() {
    const m = modal(app, h('div', { class: 'chat' },
      h('div', { class: 'emoji' }, app.chat.emoji.map(e => h('button', { class: 'btn icon', onClick: () => { m.close(); bubble(meBubble, e); setTimeout(() => botSay('playerEmoji'), 700); } }, e))),
      app.chat.groups.map(g => h('div', null, h('small', null, g.label[getLang()]), h('div', { class: 'row wrap' }, g.msgs.map(x => h('button', { class: 'btn small', onClick: () => { m.close(); bubble(meBubble, x[getLang()]); } }, x[getLang()])))) ),
      h('label', null, h('input', { type: 'checkbox', checked: S.muteBot, onChange: e => { S.muteBot = e.target.checked; app.saveSettings(); } }), ' ' + t('mute'))));
  }

  function pauseMenu() {
    const m = modal(app, h('div', { class: 'col' }, h('h3', null, t('menu')),
      h('button', { class: 'btn accent', onClick: () => m.close() }, t('resume')),
      h('button', { class: 'btn', onClick: () => { m.close(); const ov = h('div', { class: 'overlay' }); app.root.append(ov); encyclopedia(app, { host: ov, onClose: () => ov.remove() }); } }, t('encyclopedia')),
      h('button', { class: 'btn', onClick: () => { m.close(); app.go('settings'); } }, t('settings')),
      h('button', { class: 'btn danger', onClick: () => { m.close(); app.go(mode === 'campaign' ? 'campaign' : 'menu'); } }, t('quit'))));
  }

  function finish() {
    clearInterval(st.tick); store.del('autosave');
    const outcome = s.winner === 'draw' ? 'draw' : s.winner === 'w' || (hot) ? 'win' : 'loss';
    botSay('matchEnd');
    const turns = s.turns.w;
    const lost = s.units.filter(u => u.owner === 'w' && u.type !== 'wall' && !u.alive).length;
    let stars = 0; const unlocked = [];
    if (mode === 'campaign' && outcome === 'win') {
      stars = 1 + (st.kingMin >= 0.5 ? 1 : 0) + (turns <= 35 && lost <= 6 ? 1 : 0);
      const before = app.totalStars();
      app.progress.stars[levelNo] = Math.max(app.progress.stars[levelNo] || 0, stars);
      app.saveProgress();
      const U = app.bundle.config.unlocks, now = app.totalStars();
      for (const grp of [U.variants, U.skins]) for (const [k, need] of Object.entries(grp)) if (before < need && now >= need) unlocked.push(k);
    }
    let missionsDone = [];
    if (MS) { const sm = summarize(setup, actions, { mode, level: levelNo }); missionsDone = Missions.apply(MD, MS, sm).map(m => ({ text: m.text, pts: m.pts })); }
    if (!hot) { const r = store.get('replays', []); r.unshift({ date: Date.now(), mode, level: levelNo, outcome, setup, actions, annots }); store.set('replays', r.slice(0, 5)); }
    const g = store.get('stats', { games: 0, wins: 0, losses: 0, kills: 0 });
    g.games++; if (outcome === 'win') g.wins++; else if (outcome === 'loss') g.losses++; g.kills += st.kills;
    store.set('stats', g);
    setTimeout(() => app.go('result', { outcome: hot ? 'win' : outcome, reason: s.reason, stars, turns: Math.max(s.turns.w, s.turns.b), kills: st.kills, unlocked, missions: missionsDone, mode, level: levelNo, opts }), 900);
  }

  renderHud();
  botSay('matchStart');
  view.preload().then(() => { if (!st.dead) startTurn(); });
  return {
    destroy() { st.dead = true; clearInterval(st.tick); ro.disconnect(); view.destroy(); },
    onBack() { pauseMenu(); },
  };
}
