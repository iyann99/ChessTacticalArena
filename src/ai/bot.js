import { R } from '../core/rules.js';
import { getLegalActions, promotionActions, applyAction } from '../core/engine.js';
import { mulberry, hashSeed } from '../core/rng.js';
import { cheb } from '../core/state.js';
import { search } from './search.js';
import { pickFromRanked } from './personality.js';

const abilityValue = d => d.cooldown * 0.35;

// Gates for 1x/match skills (GDD 6.2): not even considered unless the situation clearly pays off.
function gated(s, a) {
  if (a.type !== 'ability') return false;
  const u = s.units[a.unitId], foe = u.owner === 'w' ? 'b' : 'w';
  switch (a.abilityId) {
    case 'S19': {
      const t = s.units[s.board[a.to]];
      let v = 0;
      for (const id of Object.keys(t.cd)) v += abilityValue(R().abilities[id]) * (t.cd[id] / R().abilities[id].cooldown) * 3;
      return v < 6;
    }
    case 'S20': {
      const d = s.units[a.extra];
      return !(d.type !== 'pawn' || d.pts >= 4);
    }
    case 'S24': {
      const k = u;
      return !s.units.some(e => e.alive && e.owner === foe && e.type !== 'wall' && cheb(e.pos, k.pos) <= 2);
    }
  }
  return false;
}

export function botPromotions(s, rnd) {
  const acts = [];
  let cur = s;
  for (let guard = 0; guard < 16; guard++) {
    const opts = promotionActions(cur, cur.cur);
    if (!opts.length) break;
    // Elite/queen/bonus first; for pawns prefer a front-line piece mix via rnd.
    const a = opts.find(o => o.to === 'elite' || o.to === 'queen') || opts[Math.floor(rnd() * opts.length)];
    acts.push(a);
    cur = applyAction(cur, a, { trusted: true }).nextState;
  }
  return acts;
}

/**
 * params = levels.json `ai` block. Deterministic for (state.seed, turn counters) so replays/tests reproduce.
 * Returns {action, depth}.
 */
export function chooseAction(state, params, o = {}) {
  const rnd = mulberry(hashSeed(`${state.seed}:${state.turns.w}:${state.turns.b}:${state.cur}`));
  let legal = getLegalActions(state).filter(a => !gated(state, a));
  if (!legal.length) return { action: { type: 'pass' }, depth: 0 };
  if (params.abilityPolicy === 'random') {
    const abil = legal.filter(a => a.type === 'ability');
    if (abil.length && rnd() < params.abilityRate) return { action: abil[Math.floor(rnd() * abil.length)], depth: 0 };
    legal = legal.filter(a => a.type !== 'ability');
    if (!legal.length) return { action: { type: 'pass' }, depth: 0 };
  }
  const res = search(state, params, { actions: legal, timeBudgetMs: o.timeBudgetMs, weights: o.weights });
  return { action: res.ranked.length ? pickFromRanked(res.ranked, params, rnd) : legal[0], depth: res.depth };
}

// One full bot turn: free promotions first (they cost no action), then the main action on the promoted state.
export function botTurn(state, params, o = {}) {
  const rnd = mulberry(hashSeed(`${state.seed}:promo:${state.turns.w + state.turns.b}`));
  const promos = botPromotions(state, rnd);
  let s = state;
  for (const a of promos) s = applyAction(s, a, { trusted: true }).nextState;
  return { promos, ...chooseAction(s, params, o) };
}
