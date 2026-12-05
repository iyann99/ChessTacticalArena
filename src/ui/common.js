import { h } from './dom.js';
import { t } from './i18n.js';
import { url } from './assets.js';
import * as audio from '../platform/audio.js';

export const header = (app, title, back = 'menu', params) =>
  h('header', { class: 'hdr' },
    h('button', { class: 'btn ghost', 'aria-label': t('back'), onClick: () => { audio.sfx('ui_back'); app.go(back, params); } }, '← ' + t('back')),
    h('h2', null, title), h('span'));
export const avatarEl = (app, id, cls = 'avatar') => {
  const a = app.avatars.find(x => x.id === id) || app.avatars[0];
  return h('img', { class: cls, src: url('chess_tactical_assets/' + a.file), alt: a.name, width: 64, height: 64 });
};
export const iconEl = (app, abilityId) => h('img', { class: 'sk-icon', src: url(app.map.abilities[abilityId].icon), alt: '', width: 36, height: 36 });
export const screen = (cls, ...kids) => h('main', { class: 'screen ' + cls }, ...kids);
export const unlockedVariant = (app, id) => app.totalStars() >= app.bundle.config.unlocks.variants[id];
export const unlockedSkin = (app, id) => app.totalStars() >= app.bundle.config.unlocks.skins[id];

export const GITHUB = 'https://github.com/iyann99';
export const footer = () => h('footer', { class: 'foot' }, '© 2026 | ',
  h('a', { href: GITHUB, target: '_blank', rel: 'noopener noreferrer' }, 'iyann99'));
