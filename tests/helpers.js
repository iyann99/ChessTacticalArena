import { boot } from '../tools/load-data.js';
import { createMatch, makeUnit, idx, applyAction, R } from '../src/core/index.js';
boot();
export { idx, R };
export { applyAction };

// Empty arena with both kings parked on far tiles (a match needs kings to be "alive").
export function scene(setup = {}) {
  const s = createMatch({ seed: 1, ...setup });
  for (const u of s.units) { u.alive = false; u.pos = -1; }
  s.board.fill(-1);
  s.units.length = 0;
  put(s, 'w', 'king', 7, 7, { abil: [] });
  put(s, 'b', 'king', 7, 0, { abil: [] });
  return s;
}
export function put(s, owner, type, x, y, o = {}) {
  const u = makeUnit(s, owner, type, idx(x, y));
  Object.assign(u, o);
  return u;
}
export function act(s, a) {
  const r = applyAction(s, a);
  if (r.events[0]?.t === 'invalid') throw new Error('invalid ' + JSON.stringify(a) + ' ' + r.events[0].reason);
  return r;
}
export const ab = (s, u, id, x, y, extra) => act(s, { type: 'ability', unitId: u.id, abilityId: id, to: idx(x, y), ...(extra != null ? { extra } : {}) });
export const hitsOf = ev => ev.filter(e => e.t === 'hit');
export const pass = s => act(s, { type: 'pass' }).nextState;
