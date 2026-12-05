import { h, modal } from '../dom.js';
import { t, getLang } from '../i18n.js';
import { header, screen, avatarEl } from '../common.js';

export function campaign(app, p = {}) {
  const stars = app.progress.stars;
  let reached = 1; for (let i = 1; i <= 50; i++) if (stars[i] > 0) reached = Math.min(50, i + 1);
  let world = p.world || Math.ceil(Math.min(reached, 50) / 10);
  const root = screen('campaign');
  const draw = () => {
    root.replaceChildren(
      header(app, `${t('campaign')} — ${t('stars')} ${app.totalStars()}/150`),
      h('div', { class: 'tabs' }, [1, 2, 3, 4, 5].map(w => h('button', { class: 'tab' + (w === world ? ' on' : ''), onClick: () => { world = w; draw(); } }, `${w}. ${t('worldName')[w - 1]}`))),
      h('div', { class: 'grid10' }, app.levels.filter(l => l.world === world).map(l => {
        const open = l.id <= reached, st = stars[l.id] || 0;
        return h('button', { class: 'node' + (open ? '' : ' lock') + (l.boss ? ' boss' : ''), disabled: !open, onClick: () => pre(l) },
          h('b', null, l.id), h('span', { class: 'stars' }, open ? '★'.repeat(st) + '☆'.repeat(3 - st) : '🔒'));
      })));
  };
  const pre = l => {
    const m = modal(app, h('div', { class: 'pre' },
      avatarEl(app, l.avatar, 'avatar big'),
      h('h3', null, `${t('level')} ${l.id}${l.boss ? ' ★' : ''}`), h('p', null, l.name),
      h('p', { class: 'muted small' }, `${l.persona} · depth ${l.ai.depth} · ${l.ai.abilityPolicy}${l.modifiers.botHpMult > 1 ? ` · HP ×${l.modifiers.botHpMult}` : ''}`),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onClick: () => m.close() }, t('cancel')),
        h('button', { class: 'btn accent', onClick: () => app.go('match', { mode: 'campaign', level: l.id, opts: { suddenDeath: true, chat: true } }) }, t('start')))));
  };
  draw();
  app.root.append(root);
}
