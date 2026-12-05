import { h } from '../dom.js';
import { t, getLang } from '../i18n.js';
import { header, screen } from '../common.js';
import * as Missions from '../missions.js';

export function missions(app) {
  const D = app.missionData, M = Missions.load(D), root = screen('missions');
  const tx = m => m.text[getLang()];
  const bar = (v, max) => h('span', { class: 'bar' }, h('i', { style: { width: Math.min(100, (v / max) * 100) + '%' } }));
  const row = (m, st, canReroll) => {
    const v = st.progress[m.id] || 0, done = !!st.done[m.id];
    return h('div', { class: 'card mrow' + (done ? ' done' : '') },
      h('div', { class: 'row' }, h('b', null, (done ? '✓ ' : '') + tx(m)), h('small', { class: 'pts' }, `+${m.pts}`)),
      h('div', { class: 'row' }, bar(v, m.target), h('small', null, `${Math.min(v, m.target)}/${m.target}`),
        canReroll && h('button', { class: 'btn small', onClick: () => { Missions.reroll(D, M, m.id); draw(); } }, t('reroll'))));
  };
  function draw() {
    const rk = Missions.rank(D, M.points), L = getLang();
    root.replaceChildren(header(app, t('missions')),
      h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', null, `${t('rankL')}: ${rk.cur[L]}`), h('small', { class: 'pts' }, `${M.points} ${t('points')}`)),
        bar(rk.frac, 1), rk.next && h('small', { class: 'muted' }, `→ ${rk.next[L]} (${rk.next.min})`)),
      h('h3', null, t('daily')),
      ...M.daily.ids.map(id => row(Missions.byId(D, id), M.daily, M.daily.rerolled < D.rerolls && !M.daily.done[id])),
      h('h3', null, t('specialM')),
      ...[...D.special].sort((a, b) => !!M.special.done[a.id] - !!M.special.done[b.id]).map(m => row(m, M.special, false)),
      h('p', { class: 'muted small' }, t('policy')));
  }
  draw();
  app.root.append(root);
}
