import { applyAction, getLegalActions } from '../core/engine.js';
import { evaluate, defaultWeights } from './eval.js';
import { counterBonus } from './counter.js';

class Timeout extends Error {}

function prelim(s, a, side, W, counter) {
  const n = applyAction(s, a, { trusted: true }).nextState;
  return evaluate(n, side, W) + (counter ? counterBonus(s, a, counter) : 0) - (a.type === 'pass' ? W.passPenalty || 0 : 0);
}

function negamax(s, depth, alpha, beta, W, K, dl) {
  if (Date.now() > dl) throw new Timeout();
  if (depth === 0 || s.over) return evaluate(s, s.cur, W);
  const side = s.cur;
  const acts = getLegalActions(s);
  if (!acts.length) return evaluate(s, side, W);
  // Inner nodes: rank by 1-ply static eval, keep a narrower K than the root to bound branching.
  const scored = acts.map(a => ({ a, n: applyAction(s, a, { trusted: true }).nextState }));
  for (const x of scored) x.v = evaluate(x.n, side, W);
  scored.sort((p, q) => q.v - p.v);
  if (depth === 1) return scored[0].v;
  let best = -Infinity;
  for (const x of scored.slice(0, K)) {
    const v = -negamax(x.n, depth - 1, -beta, -alpha, W, K, dl);
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * Root search with iterative deepening. Returns candidates ranked by score so personality
 * can sample imperfectly. Falls back to the last fully completed depth on timeout.
 */
export function search(state, p, o = {}) {
  const W = o.weights || defaultWeights();
  const side = state.cur;
  const pool = o.actions || getLegalActions(state);
  if (!pool.length) return { ranked: [], depth: 0 };
  const dl = Date.now() + (o.timeBudgetMs ?? p.timeBudgetMs ?? 1000);
  const counter = p.counterAware > 0 ? { state, strength: p.counterAware } : null;
  const first = pool.map(a => ({ action: a, score: prelim(state, a, side, W, counter) }));
  first.sort((x, y) => y.score - x.score);
  let ranked = first.slice(0, p.topK);
  let reached = 1;
  const innerK = Math.max(3, Math.ceil(p.topK / 2));
  for (let d = 2; d <= p.depth; d++) {
    try {
      const next = [];
      let alpha = -Infinity;
      for (const c of ranked) {
        const child = applyAction(state, c.action, { trusted: true }).nextState;
        const v = -negamax(child, d - 1, -Infinity, -alpha + 1e-9, W, innerK, dl) + (counter ? counterBonus(state, c.action, counter) : 0);
        next.push({ action: c.action, score: v });
        if (v > alpha) alpha = v;
      }
      // alpha-beta with a shared window only guarantees the best score exactly; re-sorting keeps ranking usable.
      next.sort((x, y) => y.score - x.score);
      ranked = next; reached = d;
    } catch (e) {
      if (e instanceof Timeout) break;
      throw e;
    }
  }
  return { ranked, depth: reached };
}
