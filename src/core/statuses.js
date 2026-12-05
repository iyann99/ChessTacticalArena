import { R } from './rules.js';
import { other } from './state.js';

export const getStatus = (u, id) => u.st.find(s => s.id === id) || null;
export const hasMod = (u, k) => u.st.some(s => s.mods[k]);
export const sumMod = (u, k) => u.st.reduce((a, s) => a + (s.mods[k] || 0), 0);
export const minMod = (u, k) => u.st.reduce((a, s) => (s.mods[k] != null ? Math.min(a, s.mods[k]) : a), Infinity);

export function removeStatus(u, id, ev, why = 'remove') {
  const i = u.st.findIndex(s => s.id === id);
  if (i < 0) return;
  u.st.splice(i, 1);
  ev.push({ t: 'status', unit: u.id, id, op: why });
}

export function addStatus(state, u, id, duration, by, srcId, ev, extraMods) {
  const def = R().statuses[id];
  if (!def || !u.alive) return false;
  if (def.kind === 'debuff' && hasMod(u, 'debuffImmune')) { ev.push({ t: 'resisted', unit: u.id, id }); return false; }
  const mods = { ...def.mods, ...extraMods };
  const ex = getStatus(u, id);
  if (ex && def.stackRule === 'none') return false;
  // Applied during the tick-owner's own turn (e.g. trap springing on enemy move): skip that turn's tick,
  // otherwise a "1 turn" debuff would expire before the victim ever acts under it.
  const tickSide = def.clock === 'own' ? by : other(by);
  const fresh = state.cur === tickSide;
  const inst = { id, left: duration, by, src: srcId, fresh, mods };
  if (ex) Object.assign(ex, inst); else u.st.push(inst);
  ev.push({ t: 'status', unit: u.id, id, op: 'add', left: duration });
  return true;
}

export function tickStatuses(state, endingSide, ev) {
  for (const u of state.units) {
    if (!u.alive || !u.st.length) continue;
    for (let i = u.st.length - 1; i >= 0; i--) {
      const s = u.st[i], def = R().statuses[s.id];
      const tickSide = def.clock === 'own' ? s.by : other(s.by);
      if (tickSide !== endingSide) continue;
      if (s.fresh) { s.fresh = false; continue; }
      if (--s.left <= 0) { u.st.splice(i, 1); ev.push({ t: 'status', unit: u.id, id: s.id, op: 'expire' }); }
    }
  }
}
