import { applyAction, getLegalActions } from '../core/engine.js';
import { evaluate, defaultWeights } from './eval.js';
import { R } from '../core/rules.js';
import { cheb } from '../core/state.js';

// Thresholds are in eval points (~1 pawn). Calibrated with tools/calibrate-analysis.js.
export const THRESH = { inaccuracy: 1.2, mistake: 2.6, blunder: 5.0, good: 1.8, great: 4.0, same: 0.25, quietGap: 0.6 };

const key = a => JSON.stringify(a);

// Value of an action = static eval after the opponent's best 1-ply reply. Catches hanging pieces without a full search.
function replyValue(n, side, W) {
  if (n.over) return evaluate(n, side, W);
  const acts = getLegalActions(n);
  if (!acts.length) return evaluate(n, side, W);
  let worst = Infinity;
  for (const b of acts) {
    const v = evaluate(applyAction(n, b, { trusted: true }).nextState, side, W);
    if (v < worst) worst = v;
  }
  return worst;
}

/** Rank root actions: 1-ply for all, reply-aware for the top K (+ `extra`). */
export function rankActions(state, o = {}) {
  const W = o.weights || defaultWeights(), side = state.cur, K = o.topK ?? 8;
  const legal = getLegalActions(state);
  const first = legal.map(a => { const n = applyAction(state, a, { trusted: true }).nextState; return { a, n, s1: evaluate(n, side, W) }; });
  first.sort((x, y) => y.s1 - x.s1);
  const medianS1 = first.length ? first[Math.floor(first.length / 2)].s1 : 0;
  const picked = new Map(first.slice(0, K).map((x, i) => [key(x.a), { ...x, r1: i }]));
  if (o.extra) { const k = key(o.extra), x = first.findIndex(y => key(y.a) === k); if (x >= 0 && !picked.has(k)) picked.set(k, { ...first[x], r1: x }); }
  const out = [];
  for (const c of picked.values()) out.push({ action: c.a, v: replyValue(c.n, side, W), s1: c.s1, r1: c.r1, next: c.n });
  out.sort((x, y) => y.v - x.v);
  return { ranked: out, count: legal.length, medianS1 };
}

/** Classify a played action. Returns null for forced moves (nothing to compare). */
export function analyzeMove(state, action, o = {}) {
  if (action.type === 'promote') return null;
  const side = state.cur;
  const { ranked, count, medianS1 } = rankActions(state, { ...o, extra: action });
  if (count <= 2) return null;
  const k = key(action);
  const played = ranked.find(x => key(x.action) === k);
  if (!played) return null;
  const best = ranked[0], loss = best.v - played.v;
  const second = ranked.find(x => key(x.action) !== key(best.action));
  const gap = second ? best.v - second.v : 0;
  const T = THRESH;
  const before = state, after = played.next;
  // tactical facts straight from state diffs (no event plumbing needed)
  let kills = 0, kingHit = 0;
  for (const u of after.units) {
    const b = before.units[u.id];
    if (!b || u.owner === side || u.type === 'wall') continue;
    if (b.alive && !u.alive) kills++;
    if (u.type === 'king' && b.alive) kingHit = Math.max(kingHit, (b.hp - u.hp) / u.maxHp);
  }
  const marks = [];
  if (loss >= T.blunder) marks.push('??'); else if (loss >= T.mistake) marks.push('?'); else if (loss >= T.inaccuracy) marks.push('?!');
  else if (loss < T.same) {
    if (gap >= T.great) marks.push('!!'); else if (gap >= T.good) marks.push('!');
  }
  // '!?': near-best, not an obvious 1-ply pick, and far above what a typical move here achieves (rare by construction)
  if (!marks.length && loss < T.same && played.r1 >= 3 && played.v - medianS1 >= 1.5) marks.push('!?');
  if (kills > 0 || kingHit >= 0.15) marks.push('⚔');
  return { marks, loss: +loss.toFixed(2), gap: +gap.toFixed(2), kills, kingHit: +kingHit.toFixed(2), best: { action: best.action, v: +best.v.toFixed(2) }, played: { v: +played.v.toFixed(2) }, isBest: key(best.action) === k };
}

/** Tip: best action plus *why*, derived from the position (not a canned string). */
export function adviseMove(state, o = {}) {
  const side = state.cur, foe = side === 'w' ? 'b' : 'w';
  const { ranked } = rankActions(state, { ...o, topK: 10 });
  if (!ranked.length) return null;
  // Tips favour a clean kill over a slightly higher-scoring poke: the engine overvalues King damage (that is what makes the bot
  // finish games), but for a human a kill removes a threat, scores promotion points, and is easy to understand.
  const killsOf = n => n.units.filter(u => u.owner === foe && u.type !== 'wall' && state.units[u.id].alive && !u.alive).length;
  const killer = ranked.find(x => killsOf(x.next) > 0);
  const best = killer && killer.v >= ranked[0].v - 5 ? killer : ranked[0], a = best.action, before = state, after = best.next;
  const facts = { action: a, reason: 'position', params: {} };
  const unit = before.units[a.unitId];
  let killed = null, dealt = 0, target = null, hitCount = 0;
  for (const u of after.units) {
    const b = before.units[u.id]; if (!b || u.owner === side || u.type === 'wall') continue;
    if (b.alive && !u.alive) killed = u; dealt += Math.max(0, b.hp - u.hp); if (b.hp > u.hp) hitCount++;
    if (b.hp > u.hp && (!target || b.hp - u.hp > before.units[target.id].hp - target.hp)) target = u;
  }
  const threatened = s => {
    const ids = new Set(), acts = getLegalActions({ ...s, cur: foe });
    for (const b of acts) { const n = applyAction({ ...s, cur: foe }, b, { trusted: true }).nextState; for (const u of n.units) if (u.owner === side && u.type !== 'wall' && s.units[u.id].alive && !u.alive) ids.add(u.id); }
    return ids;
  };
  if (killed) { facts.reason = 'kill'; facts.params = { target: killed.id }; return facts; }
  const t0 = threatened(before);
  if (t0.size) {
    const t1 = threatened(after);
    const saved = [...t0].filter(id => !t1.has(id) && after.units[id].alive);
    if (saved.length) { facts.reason = 'save'; facts.params = { unit: saved[0] }; return facts; }
  }
  if (a.type === 'ability') {
    const def = R().abilities[a.abilityId];
    if (def.tags.includes('heal')) { facts.reason = 'heal'; return facts; }
    if (def.tags.includes('defense') || def.tags.includes('buff')) { facts.reason = 'buff'; return facts; }
    if (def.tags.includes('debuff')) { const tu = state.board[a.to] >= 0 ? state.units[state.board[a.to]] : target; facts.reason = 'debuff'; facts.params = { target: tu?.id }; return facts; }
  }
  if (dealt > 0 && target) { facts.reason = 'damage'; facts.params = { target: target.id, dmg: dealt, count: hitCount }; return facts; }
  if (unit && cheb(unit.pos, unit.pos) === 0 && a.type === 'move') {
    const ring = p => Math.min(p & 7, p >> 3, 7 - (p & 7), 7 - (p >> 3));
    if (state.opts.suddenDeath && ring(a.to) > ring(unit.pos) && ring(unit.pos) <= 1) { facts.reason = 'ring'; return facts; }
  }
  return facts;
}
