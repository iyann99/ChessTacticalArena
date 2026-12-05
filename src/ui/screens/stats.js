import { h } from '../dom.js';
import { t } from '../i18n.js';
import { header, screen } from '../common.js';
import * as store from '../../platform/storage.js';

export function stats(app) {
  const s = store.get('stats', { games: 0, wins: 0, losses: 0, kills: 0 });
  app.root.append(screen('stats', header(app, t('stats')),
    h('dl', { class: 'kv' }, [['games', s.games], ['wins', s.wins], ['losses', s.losses], ['kills', s.kills]].flatMap(([k, v]) => [h('dt', null, t(k)), h('dd', null, String(v))])),
    h('p', null, `${t('stars')}: ${app.totalStars()}/150`)));
}
