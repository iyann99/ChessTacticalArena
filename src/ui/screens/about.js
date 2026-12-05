import { h } from '../dom.js';
import { t } from '../i18n.js';
import { header, screen, footer, GITHUB } from '../common.js';
import { url } from '../assets.js';

export function about(app) {
  app.root.append(screen('about', header(app, t('about')),
    h('img', { class: 'logo', src: url('chess-tactical-arena-brand/icon-192.png'), alt: '', width: 96, height: 96 }),
    h('h2', { class: 'center' }, t('title')),
    h('p', { class: 'muted center' }, `${t('version')} ${app.bundle.config.version}`),
    h('p', { class: 'center' }, t('aboutText')),
    h('div', { class: 'card' }, h('h3', null, t('credits')),
      h('p', { class: 'small' }, `${t('designer')}: `, h('a', { href: GITHUB, target: '_blank', rel: 'noopener noreferrer' }, 'iyann99')),
      h('p', { class: 'small' }, `${t('license')}: MIT`),
      h('p', { class: 'small' }, h('a', { href: GITHUB, target: '_blank', rel: 'noopener noreferrer' }, t('source') + ' ↗'))),
    h('p', { class: 'muted center small' }, t('thanks')),
    footer()));
}
