import { h, modal } from '../dom.js';
import { t } from '../i18n.js';
import { header, screen, unlockedSkin } from '../common.js';
import * as store from '../../platform/storage.js';
import { toggleFullscreen, fsSupported } from '../../platform/fullscreen.js';

export function settings(app) {
  const S = app.settings, root = screen('settings');
  const upd = (k, v) => { S[k] = v; app.saveSettings(); };
  const row = (label, el) => h('label', { class: 'field' }, h('span', null, label), el);
  const range = (k, min, max, step) => h('input', { type: 'range', min, max, step, value: S[k], onInput: e => upd(k, +e.target.value) });
  const chk = k => h('input', { type: 'checkbox', checked: S[k], onChange: e => upd(k, e.target.checked) });
  const sel = (k, opts, cb) => h('select', { onChange: e => { upd(k, e.target.value); cb && cb(); } }, opts.map(([v, l]) => h('option', { value: v, selected: S[k] === v }, l)));
  const skins = app.bundle.config.unlocks.skins;
  const file = h('input', { type: 'file', accept: 'application/json', style: { display: 'none' }, onChange: async e => {
    try { store.importAll(await e.target.files[0].text()); location.reload(); } catch { modal(app, h('p', null, 'Invalid save file')); }
  } });
  root.append(header(app, t('settings')), h('div', { class: 'form' },
    row(t('language'), sel('lang', [['id', 'Bahasa Indonesia'], ['en', 'English']], () => app.go('settings'))),
    row(t('sfxVol'), range('sfx', 0, 1, 0.05)), row(t('bgmVol'), range('bgm', 0, 1, 0.05)),
    row(t('fxQuality'), sel('fxQuality', [['auto', t('qAuto')], ['low', t('qLow')], ['medium', t('qMed')], ['high', t('qHigh')]])),
    row(t('annotate'), chk('annotate')), row(t('tipsOpt'), chk('tips')),
    row(t('haptics'), chk('haptics')), row(t('colorblind'), chk('colorblind')), row(t('reduceMotion'), chk('reduceMotion')),
    row(t('textSize'), range('textScale', 0.85, 1.4, 0.05)),
    row(t('orientation'), sel('orientation', [['auto', t('auto')], ['landscape', t('landscape')], ['portrait', t('portrait')]])),
    row(t('skin'), sel('skin', Object.keys(skins).map(id => [id, id + (unlockedSkin(app, id) ? '' : ` 🔒 ${skins[id]}★`)]), () => { if (!unlockedSkin(app, S.skin)) { S.skin = 'classic'; app.saveSettings(); app.go('settings'); } })),
    fsSupported() && h('button', { class: 'btn', onClick: toggleFullscreen }, t('fullscreen')),
    h('div', { class: 'row' },
      h('button', { class: 'btn', onClick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([store.exportAll()], { type: 'application/json' })), download: 'cta-save.json' }); a.click(); } }, t('exportSave')),
      h('button', { class: 'btn', onClick: () => file.click() }, t('importSave')), file),
    h('button', { class: 'btn danger', onClick: () => { if (confirm(t('resetAll') + '?')) { for (const k of ['settings', 'progress', 'presets', 'stats', 'autosave', 'custom', 'customOpts']) store.del(k); location.reload(); } } }, t('resetAll'))));
  app.root.append(root);
}
