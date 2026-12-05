import { h } from '../dom.js';
import { t, getLang } from '../i18n.js';
import { MARKS, markLabel, describeAction } from '../notation.js';
import { header, screen } from '../common.js';
import { BoardView } from '../board.js';
import { createMatch } from '../../core/state.js';
import { applyAction } from '../../core/engine.js';
import * as store from '../../platform/storage.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export function replays(app, p = {}) {
  if (p.index != null) return viewer(app, store.get('replays', [])[p.index], p.index);
  const list = store.get('replays', []);
  app.root.append(screen('replays', header(app, t('replays')),
    list.length === 0 ? h('p', { class: 'muted' }, t('noReplays')) :
      h('div', { class: 'col' }, list.map((r, i) => h('button', { class: 'btn big', onClick: () => app.go('replays', { index: i }) },
        `${new Date(r.date).toLocaleString()} · ${r.mode}${r.level ? ' L' + r.level : ''} · ${t(r.outcome === 'win' ? 'victory' : r.outcome === 'draw' ? 'draw' : 'defeat')} · ${r.actions.length}`)))));
}

function viewer(app, rec, recIndex) {
  // States are precomputed once: determinism makes stepping backwards free (no undo needed).
  const states = [createMatch(rec.setup)], evs = [];
  for (const a of rec.actions) { const r = applyAction(states[states.length - 1], a, { trusted: true }); states.push(r.nextState); evs.push(r.events); }
  let i = 0, playing = false, speed = 1, token = 0, analysing = false;
  const annots = rec.annots || (rec.annots = {});
  const abName = d => app.map.abilities[d.id]?.name;
  const annLine = h('div', { class: 'annot-line' }), ticks = h('div', { class: 'ticks' });
  const persist = () => { const all = store.get('replays', []); if (all[recIndex]) { all[recIndex].annots = annots; store.set('replays', all); } };
  const canvas = h('canvas', { class: 'board' }), wrap = h('div', { class: 'board-wrap' }, canvas);
  const lbl = h('div', { class: 'turn' });
  const S = app.settings;
  const view = new BoardView(canvas, { map: app.map, fxManifest: app.fxManifest, opts: { skin: S.skin, colorblind: S.colorblind, reduceMotion: S.reduceMotion, fxQuality: S.fxQuality } });
  const ro = new ResizeObserver(() => view.resize()); ro.observe(wrap);
  const markColor = a => (a?.marks?.length ? MARKS[a.marks[0]].color : '#2b3149');
  const drawTicks = () => ticks.replaceChildren(...rec.actions.map((_, k) => h('i', { style: { background: markColor(annots[k]) }, title: String(k + 1) })));
  const upd = () => {
    lbl.textContent = `${i}/${rec.actions.length}`; slider.value = i; playBtn.textContent = playing ? '⏸' : '▶';
    const a = i > 0 ? annots[i - 1] : null, act = i > 0 ? rec.actions[i - 1] : null;
    if (!act) { annLine.replaceChildren(); return; }
    const who = states[i - 1].cur === 'w' ? '♙' : '♟';
    annLine.replaceChildren(h('span', { class: 'mk-g', style: { color: markColor(a) } }, a?.marks?.join(' ') || '·'),
      h('span', { class: 'mk-t' }, h('b', null, `${who} ${describeAction(states[i - 1], act, abName)}`),
        a?.marks?.length ? h('small', null, a.marks.map(markLabel).join(' · ') + (a.best ? ` — ${t('bestWas')}: ${a.best}` : '')) : h('small', null, a ? '' : '—')));
  };
  const analyseAll = async () => {
    if (analysing) return; analysing = true; analyseBtn.disabled = true;
    for (let k = 0; k < rec.actions.length && analysing; k++) {
      if (annots[k] === undefined && rec.actions[k].type !== 'pass' && rec.actions[k].type !== 'promote') {
        const r = await app.bot.analyze(states[k], rec.actions[k]);
        annots[k] = r ? { marks: r.marks, loss: r.loss, best: r.isBest ? null : describeAction(states[k], r.best.action, abName) } : { marks: [] };
      }
      analyseBtn.textContent = `${t('analyzing')} ${k + 1}/${rec.actions.length}`; drawTicks(); if (k === i - 1) upd();
    }
    analysing = false; analyseBtn.textContent = t('analyze'); analyseBtn.disabled = false; persist(); drawTicks(); upd();
  };
  const jump = async n => {
    token++; playing = false; i = Math.max(0, Math.min(rec.actions.length, n));
    view.clearDecals(); view.setState(states[i]); view.syncHp(); upd();
  };
  const stepFwd = async () => {
    if (i >= rec.actions.length) { playing = false; upd(); return false; }
    const prev = states[i]; i++;
    view.setState(states[i]); upd();
    await view.playEvents(evs[i - 1], prev);
    return true;
  };
  const play = async () => {
    if (playing) { playing = false; token++; upd(); return; }
    if (i >= rec.actions.length) await jump(0);
    playing = true; const my = ++token; upd();
    while (playing && my === token && await stepFwd()) await sleep(350 / speed);
    if (my === token) { playing = false; upd(); }
  };
  const analyseBtn = h('button', { class: 'btn', onClick: analyseAll }, t('analyze'));
  const playBtn = h('button', { class: 'btn icon', onClick: play }, '▶');
  const slider = h('input', { type: 'range', min: 0, max: rec.actions.length, value: 0, onInput: e => jump(+e.target.value) });
  const spd = h('button', { class: 'btn icon', onClick: () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; spd.textContent = speed + '×'; } }, '1×');
  app.root.append(h('main', { class: 'screen match replay' },
    h('div', { class: 'topbar' }, h('button', { class: 'btn icon', onClick: () => app.go('replays') }, '←'), lbl),
    h('div', { class: 'stage' }, wrap),
    h('div', { class: 'bottom' }, annLine, ticks, slider, h('div', { class: 'row' },
      h('button', { class: 'btn icon', onClick: () => jump(i - 1) }, '⏮'), playBtn, h('button', { class: 'btn icon', onClick: async () => { token++; playing = false; await stepFwd(); } }, '⏭'), spd), analyseBtn)));
  view.setState(states[0]); drawTicks(); upd();
  view.preload();
  return { destroy() { token++; playing = false; analysing = false; ro.disconnect(); view.destroy(); }, onBack() { app.go('replays'); } };
}
