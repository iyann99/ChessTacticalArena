import { R } from '../core/rules.js';
import { cheb } from '../core/state.js';

const hasReady = (u, pred) => u.abil.some(id => !(u.cd[id] > 0) && pred(R().abilities[id]));
const isMover = d => d.effects.some(e => (e.op === 'move' || e.op === 'teleport') && e.tag === 'selfRelocate');

// Score bonus (material points) for actions that answer a visible threat. Mirrors GDD 6.3 counterAware rules.
export function counterBonus(s, a, c) {
  if (a.type !== 'ability') return 0;
  const u = s.units[a.unitId], foe = u.owner === 'w' ? 'b' : 'w';
  const enemies = s.units.filter(x => x.alive && x.owner === foe && x.type !== 'wall');
  const t = s.board[a.to] >= 0 ? s.units[s.board[a.to]] : null;
  let b = 0;
  switch (a.abilityId) {
    case 'B12': if (t && t.st.some(x => x.id === 'barrier' || x.mods.breakable)) b = 3; break;
    case 'S13': if (enemies.some(e => hasReady(e, isMover) && cheb(e.pos, a.to) <= 2)) b = 2.5; break;
    case 'B15': if (t && (t.hp < t.maxHp || t.abil.some(id => R().abilities[id].tags.includes('heal')))) b = 2; break;
    case 'B16': if (enemies.some(e => hasReady(e, d => d.tags.includes('projectile')))) b = 1.5; break;
    case 'S21': if (t && t.abil.some(id => R().abilities[id].category === 'special' && !(t.cd[id] > 0))) b = 2; break;
  }
  return b * c.strength;
}
export { isMover, hasReady };
