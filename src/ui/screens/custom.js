import { h } from '../dom.js';
import { t } from '../i18n.js';
import { header, screen } from '../common.js';
import * as store from '../../platform/storage.js';

export function custom(app) {
  const o = { level: 10, timer: 0, suddenDeath: true, chat: true, botFormation: 'std', randomSkill: false, ...store.get('customOpts', {}) };
  const root = screen('custom');
  const row = (label, el) => h('label', { class: 'field' }, h('span', null, label), el);
  const sel = (key, opts, num) => h('select', { onChange: e => { o[key] = num ? +e.target.value : e.target.value; } },
    opts.map(([v, l]) => h('option', { value: v, selected: String(o[key]) === String(v) }, l)));
  const chk = key => h('input', { type: 'checkbox', checked: o[key], onChange: e => { o[key] = e.target.checked; } });
  const lvl = h('output', null, String(o.level));
  root.append(header(app, t('custom')),
    h('div', { class: 'form' },
      row(`${t('botLevel')}`, h('div', { class: 'row' }, h('input', { type: 'range', min: 1, max: 50, value: o.level, onInput: e => { o.level = +e.target.value; lvl.textContent = o.level; } }), lvl)),
      row(t('timer'), sel('timer', [[0, t('off')], [30, '30s'], [60, '60s']], true)),
      row(t('suddenDeath'), chk('suddenDeath')), row(t('randomSkill'), chk('randomSkill')), row(t('chatOpt'), chk('chat')),
      row(t('botFormation'), sel('botFormation', [['std', t('std')], ['rnd', t('rnd')]])),
      h('button', { class: 'btn big accent', onClick: () => { store.set('customOpts', o); app.go('match', { mode: 'custom', level: o.level, opts: { ...o } }); } }, t('start'))));
  app.root.append(root);
}
