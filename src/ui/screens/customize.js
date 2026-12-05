import { h, modal } from '../dom.js';
import { t, tp, describeAbility } from '../i18n.js';
import { header, screen, iconEl, unlockedVariant } from '../common.js';
import { R, eligible, validateFormation } from '../../core/index.js';
import * as store from '../../platform/storage.js';
import { encyclopedia } from './encyclopedia.js';
import { url, piecePath } from '../assets.js';

const TYPES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

export function customize(app, p = {}) {
  const cfg = app.bundle.config, A = R().abilities;
  let army = JSON.parse(JSON.stringify(app.army()));
  let tab = p.tab || 'abilities', type = p.type || 'knight', swap = null;
  const save = () => store.set('custom', army);
  const root = screen('customize');
  const slotsOf = ty => ty === 'pawn' ? [1, 0] : ty === 'queen' ? [3, 2] : ty === 'king' ? [2, 1] : [3, 1];
  const variantsOf = ty => Object.entries(R().units.variants).filter(([, v]) => v.type === ty);

  const pick = (ty, cat, i) => {
    const variant = army.variants[ty] || null;
    const list = R().abilityList.filter(d => d.category === cat && eligible(d, ty, variant, true));
    const m = modal(app, h('div', { class: 'picker' }, h('h3', null, `${tp(ty)} — ${t(cat)}`),
      h('div', { class: 'plist' }, list.map(d => {
        const used = [...(army.loadout[ty].basic || []), ...(army.loadout[ty].special || [])].includes(d.id);
        return h('button', { class: 'pitem' + (used ? ' used' : ''), disabled: used, onClick: () => { army.loadout[ty][cat][i] = d.id; save(); m.close(); draw(); } },
          iconEl(app, d.id), h('div', null, h('b', null, `${d.id} ${app.map.abilities[d.id].name}`), h('small', null, describeAbility(d)),
            d.counteredBy.length > 0 && h('small', { class: 'muted' }, '⚔ ' + d.counteredBy.join(', ')),
            d.req?.every(c => c.elite) && h('small', { class: 'muted' }, t('elite'))));
      }))));
  };

  const abilitiesTab = () => {
    const [nb, ns] = slotsOf(type), lo = army.loadout[type] ||= { basic: [], special: [] };
    const slot = (cat, i) => {
      const id = lo[cat][i];
      return h('button', { class: 'slot', onClick: () => pick(type, cat, i) }, id ? [iconEl(app, id), h('span', null, app.map.abilities[id].name)] : h('span', { class: 'muted' }, '+ ' + t(cat)));
    };
    return h('div', null,
      h('p', { class: 'muted small' }, type !== 'pawn' && type !== 'queen' && type !== 'king' ? `Tier II: 2 ${t('basic')} · Elite: 3 ${t('basic')}` : ''),
      h('div', { class: 'slots' }, Array.from({ length: nb }, (_, i) => slot('basic', i)), Array.from({ length: ns }, (_, i) => slot('special', i))),
      variantsOf(type).length > 0 && h('div', { class: 'variants' }, h('h4', null, t('variant')),
        h('div', { class: 'chips' }, [['', { name: 'Standard', assets: { w: null } }], ...variantsOf(type)].map(([id, v]) => {
          const ok = !id || unlockedVariant(app, id), on = (army.variants[type] || '') === id;
          return h('button', { class: 'chip' + (on ? ' on' : '') + (ok ? '' : ' lock'), disabled: !ok, onClick: () => { if (id) army.variants[type] = id; else delete army.variants[type]; save(); draw(); } },
            h('img', { src: url(piecePath(type, 'w', v.assets.w)), alt: '', width: 40, height: 40 }),
            h('span', null, v.name), !ok && h('small', null, `🔒 ${cfg.unlocks.variants[id]}★`));
        }))));
  };
  const armyTab = () => h('table', { class: 'tbl' }, h('tr', null, ['', t('hp'), t('dmg'), 'N'].map(x => h('th', null, x))),
    TYPES.map(ty => { const pc = R().pieces[ty]; return h('tr', null, h('td', null, tp(ty)), h('td', null, pc.hp), h('td', null, pc.dmg), h('td', null, pc.quota)); }));
  const formationTab = () => {
    const f = army.formation;
    return h('div', null, h('div', { class: 'form-row' }, f.map((ty, i) => h('button', { class: 'slot' + (swap === i ? ' sel' : ''), onClick: () => {
      if (swap == null) swap = i;
      else { const n = f.slice(); [n[swap], n[i]] = [n[i], n[swap]]; if (validateFormation(n)) { army.formation = n; save(); } swap = null; }
      draw();
    } }, tp(ty)))), h('p', { class: 'muted small' }, 'King: tidak boleh di tepi / not on an edge.'));
  };
  const presetTab = () => {
    const list = store.get('presets', []);
    const name = h('input', { type: 'text', placeholder: t('name'), maxlength: 20 });
    const row = (n, a, del) => h('div', { class: 'row' }, h('span', null, n),
      h('button', { class: 'btn', onClick: () => { army = { ...army, loadout: JSON.parse(JSON.stringify(a.loadout)), variants: { ...(a.variants || {}) }, formation: a.formation || army.formation }; save(); draw(); } }, t('load')),
      del && h('button', { class: 'btn danger', onClick: () => { store.set('presets', list.filter(x => x !== a)); draw(); } }, t('del')));
    return h('div', null,
      Object.entries(cfg.defaultPresets).map(([n, l]) => row(n, { loadout: l })),
      list.map(a => row(a.name, a, true)),
      h('div', { class: 'row' }, name, h('button', { class: 'btn accent', onClick: () => { if (list.length < 8 && name.value.trim()) { list.push({ name: name.value.trim(), loadout: army.loadout, variants: army.variants, formation: army.formation }); store.set('presets', list); draw(); } } }, t('save'))));
  };
  const validate = () => {
    const ids = new Set(Object.values(army.loadout).flatMap(e => [...(e.basic || []), ...(e.special || [])]));
    const has = f => [...ids].some(id => f(A[id]));
    const w = [];
    if (!ids.has('B16') && !ids.has('B10') && !ids.has('B17')) w.push('warnProj');
    if (!ids.has('B12')) w.push('warnBarrier');
    if (!ids.has('B15')) w.push('warnHeal');
    if (!ids.has('S13') && !ids.has('B13')) w.push('warnMove');
    modal(app, h('div', null, w.length ? w.map(k => h('p', null, '⚠ ' + t(k))) : h('p', null, '✓ ' + t('validOk'))));
  };
  function draw() {
    const tabs = [['abilities', t('abilities')], ['army', t('statsTab')], ['formation', t('formation')], ['preset', t('preset')]];
    root.replaceChildren(header(app, t('customize')),
      h('div', { class: 'tabs' }, tabs.map(([k, l]) => h('button', { class: 'tab' + (tab === k ? ' on' : ''), onClick: () => { tab = k; draw(); } }, l))),
      tab === 'abilities' && h('div', { class: 'tabs sub' }, TYPES.map(ty => h('button', { class: 'tab' + (type === ty ? ' on' : ''), onClick: () => { type = ty; draw(); } }, tp(ty)))),
      tab === 'abilities' ? abilitiesTab() : tab === 'army' ? armyTab() : tab === 'formation' ? formationTab() : presetTab(),
      h('div', { class: 'row' }, h('button', { class: 'btn', onClick: validate }, t('validate')),
        h('button', { class: 'btn', onClick: () => { const ov = h('div', { class: 'overlay' }); app.root.append(ov); encyclopedia(app, { tab: 'abilities', host: ov, onClose: () => ov.remove() }); } }, '📖 ' + t('encyclopedia'))));
  }
  draw();
  app.root.append(root);
}
