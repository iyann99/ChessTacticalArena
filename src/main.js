import { initRules } from './core/rules.js';
import * as store from './platform/storage.js';
import * as audio from './platform/audio.js';
import { applyOrientation } from './platform/orientation.js';
import { setLang, t } from './ui/i18n.js';
import { h, clear } from './ui/dom.js';
import { createBotClient } from './platform/botClient.js';
import { menu } from './ui/screens/menu.js';
import { campaign } from './ui/screens/campaign.js';
import { custom } from './ui/screens/custom.js';
import { customize } from './ui/screens/customize.js';
import { settings } from './ui/screens/settings.js';
import { stats } from './ui/screens/stats.js';
import { match } from './ui/screens/match.js';
import { result } from './ui/screens/result.js';
import { replays } from './ui/screens/replays.js';
import { encyclopedia } from './ui/screens/encyclopedia.js';
import { about } from './ui/screens/about.js';
import { missions } from './ui/screens/missions.js';

const J = async p => (await fetch(p)).json();
const DEFAULTS = { lang: 'id', sfx: 0.8, bgm: 0.4, haptics: true, colorblind: false, textScale: 1, reduceMotion: false, orientation: 'auto', skin: 'classic', muteBot: false, fxQuality: 'auto', annotate: true, tips: true };

async function boot() {
  const root = document.getElementById('app');
  const [units, abilities, statuses, config, levels, chat, names, map, fxManifest, avatars, sfxData, missionData] = await Promise.all([
    J('./src/data/units.json'), J('./src/data/abilities.json'), J('./src/data/statuses.json'), J('./src/data/config.json'),
    J('./src/data/levels.json'), J('./src/data/chat.json'), J('./src/data/names.json'),
    J('./assets/asset-map.json'), J('./assets/chess-tactical-arena-fx/manifest.json'), J('./assets/chess_tactical_assets/avatars/avatars.json'), J('./src/data/sfx.json'), J('./src/data/missions.json'),
  ]);
  audio.init(sfxData);
  const bundle = { units, abilities, statuses, config };
  initRules(bundle);
  const app = {
    root, bundle, levels: levels.levels, missionData, chat, names, map, fxManifest, avatars: avatars.avatars,
    settings: { ...DEFAULTS, ...store.get('settings', {}) },
    progress: store.get('progress', { stars: {} }),
    bot: createBotClient(bundle),
    screens: { menu, campaign, custom, customize, settings, stats, match, result, replays, encyclopedia, about, missions },
    name: 'menu',
    cur: null,
    saveSettings() { store.set('settings', this.settings); this.applySettings(); },
    saveProgress() { store.set('progress', this.progress); },
    totalStars() { return Object.values(this.progress.stars).reduce((a, b) => a + b, 0); },
    army() {
      const c = store.get('custom', null);
      return c || { loadout: config.defaultPresets.Balanced, variants: {}, formation: units.formation.default };
    },
    applySettings() {
      const s = this.settings;
      setLang(s.lang); audio.setVolumes(s.sfx, s.bgm);
      document.documentElement.style.setProperty('--text-scale', s.textScale);
      document.documentElement.classList.toggle('cb', s.colorblind);
      document.documentElement.lang = s.lang;
      applyOrientation(s.orientation);
    },
    go(name, params = {}) {
      if (this.cur?.destroy) this.cur.destroy();
      clear(this.root);
      audio.sfx('ui_click');
      this.name = name;
      this.cur = this.screens[name](this, params) || null;
    },
  };
  app.applySettings();
  const unlockAudio = () => { audio.unlock(); removeEventListener('pointerdown', unlockAudio); };
  addEventListener('pointerdown', unlockAudio);
  if (!store.persistent()) console.warn(t('memoryOnly'));
  app.go('menu');
  // Android back: keep a sentinel history entry so back is handled in-app instead of leaving the page.
  const PARENT = { campaign: 'menu', custom: 'menu', customize: 'menu', settings: 'menu', stats: 'menu', result: 'menu', replays: 'menu', encyclopedia: 'menu', about: 'menu', missions: 'menu' };
  history.replaceState({ s: 'root' }, '');
  history.pushState({ s: 'app' }, '');
  let exitArmed = false;
  addEventListener('popstate', () => {
    const modalEl = document.querySelector('.modal-back');
    if (modalEl) { history.pushState({ s: 'app' }, ''); modalEl.remove(); return; }
    if (app.name === 'menu') {
      if (exitArmed) { history.back(); return; }
      exitArmed = true; history.pushState({ s: 'app' }, '');
      const toast = h('div', { class: 'toast' }, t('exitHint')); root.append(toast);
      setTimeout(() => { exitArmed = false; toast.remove(); }, 2000);
      return;
    }
    history.pushState({ s: 'app' }, '');
    if (app.cur?.onBack) app.cur.onBack();
    else app.go(app.name === 'replays' ? 'menu' : PARENT[app.name] || 'menu');
  });
  globalThis.__app = app;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
boot().catch(e => { document.getElementById('app').textContent = 'Boot error: ' + e.message; console.error(e); });
