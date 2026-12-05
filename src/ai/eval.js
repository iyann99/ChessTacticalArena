import { R } from '../core/rules.js';
import { cheb, unitDamage } from '../core/state.js';
import { ringOf } from '../core/movement.js';
import { suddenDeathRings } from '../core/turn.js';

export const defaultWeights = () => R().config.ai.weights;

const ONE_TIME = ['S19', 'S20', 'S24'];

function sideScore(s, side, W) {
  let sc = 0, once = 0;
  const foe = side === 'w' ? 'b' : 'w';
  const foeKing = s.units.find(u => u.type === 'king' && u.owner === foe);
  const ring = suddenDeathRings(s, side);
  const seen = {};
  for (const u of s.units) {
    if (u.owner !== side || !u.alive || u.type === 'wall') continue;
    const p = R().pieces[u.type], frac = u.hp / u.maxHp;
    sc += W.material * (p.value + (u.elite ? R().units.elite.valueBonus : 0)) * frac;
    sc += W.promo * u.pts * 0.25;
    let ready = 0;
    for (const id of u.abil) {
      if (!(u.cd[id] > 0)) ready++;
      if (ONE_TIME.includes(id) && !s.players[side].used[id]) seen[id] = 1;
    }
    sc += W.abilityReady * ready;
    if (W.aggression) { // pressure: being close to enemies makes fights (and kills) happen instead of shuffling
      let d = 8;
      for (const e of s.units) if (e.alive && e.owner === foe && e.type !== 'wall') d = Math.min(d, cheb(u.pos, e.pos));
      sc += W.aggression * Math.sqrt(p.value) * (1 - Math.min(d, 7) / 7) * frac;
    }
    sc += W.center * (3.5 - Math.max(Math.abs((u.pos & 7) - 3.5), Math.abs((u.pos >> 3) - 3.5)));
    if (ring >= 0 && ringOf(u.pos) <= ring + 1) sc -= W.hazard * p.value * frac;
    if (foeKing && foeKing.alive && u.type !== 'king') {
      const d = cheb(u.pos, foeKing.pos);
      if (d <= 2) sc += W.kingThreat * (unitDamage(u) / foeKing.maxHp) * 10 * frac;
    }
  }
  once = Object.keys(seen).length;
  return sc + once * W.oneTimeChargeValue;
}

// Positive = good for `side`.
export function evaluate(s, side, W = defaultWeights()) {
  if (s.over) return s.winner === side ? 1e5 : s.winner === 'draw' ? 0 : -1e5;
  return sideScore(s, side, W) - sideScore(s, side === 'w' ? 'b' : 'w', W);
}
