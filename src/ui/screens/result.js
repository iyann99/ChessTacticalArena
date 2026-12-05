import { h } from '../dom.js';
import { t, getLang } from '../i18n.js';
import { screen } from '../common.js';
import * as audio from '../../platform/audio.js';

export function result(app, p) {
  audio.music('menu');
  const win = p.outcome === 'win';
  audio.sfx(win ? 'win' : p.outcome === 'draw' ? 'ui_back' : 'lose');
  const camp = p.mode === 'campaign';
  app.root.append(screen('result',
    h('h1', null, t(win ? 'victory' : p.outcome === 'draw' ? 'draw' : 'defeat')),
    h('p', { class: 'muted' }, t(p.reason === 'hardLimit' ? 'reasonHard' : 'reasonKing')),
    camp && win && h('div', { class: 'big-stars' }, '★'.repeat(p.stars) + '☆'.repeat(3 - p.stars)),
    h('p', null, `${t('turn')} ${p.turns} · ${t('kills')} ${p.kills}`),
    p.unlocked?.length > 0 && h('p', { class: 'accent-txt' }, `${t('unlocked')}: ${p.unlocked.join(', ')}`),
    p.missions?.length > 0 && h('div', { class: 'card' }, h('b', null, '★ ' + t('missionDone')), p.missions.map(m => h('p', { class: 'small' }, `${m.text[getLang()]}  +${m.pts}`))),
    h('div', { class: 'col' },
      camp && win && p.level < 50 && h('button', { class: 'btn big accent', onClick: () => app.go('match', { mode: 'campaign', level: p.level + 1, opts: p.opts }) }, t('next')),
      h('button', { class: 'btn big', onClick: () => app.go('match', { mode: p.mode, level: p.level, opts: p.opts }) }, t('retry')),
      h('button', { class: 'btn big', onClick: () => app.go(camp ? 'campaign' : 'menu') }, t('toMenu')))));
}
