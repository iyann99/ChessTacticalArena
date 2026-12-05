import { R } from './rules.js';
import { baseStats, resolveAbilities, livingUnits } from './state.js';

export function promotionOptions(s, u) {
  if (!u.alive || u.bonus || u.type === 'wall' || u.type === 'king' || u.type === 'queen') return [];
  const P = R().units.promotion;
  let opts;
  if (u.type === 'pawn') { if (u.pts < P.points[0]) return []; opts = P.from.pawn; }
  else if (!u.elite) { if (u.pts < P.points[1]) return []; return ['elite']; }
  else { if (u.pts < P.points[2]) return []; opts = ['queen']; }
  const free = opts.filter(t => livingUnits(s, u.owner).filter(x => x.type === t).length < R().pieces[t].quota);
  return free.length ? free : ['bonus'];
}

export function applyPromotion(s, ev, u, to) {
  const P = R().units.promotion;
  if (to === 'bonus') {
    u.bonus = true; u.maxHp += P.bonusHp; u.hp += P.bonusHp;
    ev.push({ t: 'promote', unit: u.id, to: 'bonus', hp: u.hp, maxHp: u.maxHp });
    return;
  }
  let type = u.type, elite = u.elite;
  if (to === 'elite') elite = true; else { type = to; elite = false; }
  const newMax = baseStats(type, elite, s.players[u.owner].hpMult).hp;
  // Max HP follows the stat gap but current HP only gains hpGain (anti-snowball).
  u.hp = Math.min(newMax, u.hp + P.hpGain);
  u.maxHp = newMax;
  u.type = type; u.elite = elite;
  u.variant = s.players[u.owner].variants[type] || null;
  const old = u.cd;
  u.abil = resolveAbilities(s, u);
  u.cd = {};
  for (const id of u.abil) if (old[id] > 0) u.cd[id] = old[id];
  ev.push({ t: 'promote', unit: u.id, to, type, elite, hp: u.hp, maxHp: u.maxHp });
}
