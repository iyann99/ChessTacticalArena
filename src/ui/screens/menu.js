import { h } from '../dom.js';
import { t } from '../i18n.js';
import { screen, footer } from '../common.js';
import * as Missions from '../missions.js';
import * as store from '../../platform/storage.js';
import * as audio from '../../platform/audio.js';
import { url } from '../assets.js';

export function menu(app) {
  audio.music('menu');
  const save = store.get('autosave', null);
  const M = Missions.load(app.missionData), dailyDone = M.daily.ids.filter(i => M.daily.done[i]).length;
  const b = (label, fn, cls = '') => h('button', { class: 'btn big ' + cls, onClick: fn }, label);
  app.root.append(screen('menu',
    h('img', { class: 'logo', src: url('chess-tactical-arena-brand/icon-192.png'), alt: '', width: 96, height: 96 }),
    h('h1', null, t('title')),
    h('nav', { class: 'menu-list' },
      save && b(`${t('continueMatch')} (${save.mode})`, () => app.go('match', { resume: save }), 'accent'),
      b(t('campaign'), () => app.go('campaign'), save ? '' : 'accent'),
      b(t('custom'), () => app.go('custom')),
      b(t('hotseat'), () => app.go('match', { mode: 'hotseat', opts: { suddenDeath: true } })),
      b(t('randomSkill'), () => app.go('match', { mode: 'custom', level: 15, opts: { suddenDeath: true, randomSkill: true, chat: true } })),
      b(t('customize'), () => app.go('customize')),
      b(`${t('missions')} ${dailyDone}/${M.daily.ids.length}`, () => app.go('missions'), dailyDone < M.daily.ids.length ? 'accent' : ''),
      b(t('encyclopedia'), () => app.go('encyclopedia')),
      h('div', { class: 'row' }, b(t('tutorial'), () => app.go('match', { mode: 'tutorial' }), store.get('tutorialDone', false) ? '' : 'accent'), b(t('replays'), () => app.go('replays'))),
      b(t('tactics'), () => app.go('match', { mode: 'tactics' }), store.get('tacticsDone', false) ? '' : ''),
      h('div', { class: 'row' }, b(t('stats'), () => app.go('stats')), b(t('settings'), () => app.go('settings')), b(t('about'), () => app.go('about'))),
    ),
    !store.persistent() && h('p', { class: 'warn small' }, t('memoryOnly')),
    footer()));
}
