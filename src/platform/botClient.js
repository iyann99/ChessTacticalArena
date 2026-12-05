import { botTurn } from '../ai/bot.js';
import { analyzeMove, adviseMove } from '../ai/analysis.js';

// Worker-first; falls back to the main thread when module workers are unavailable (older Safari).
export function createBotClient(bundle) {
  let worker = null, ready = null, seq = 0;
  const pending = new Map();
  try {
    worker = new Worker(new URL('../ai/botWorker.js', import.meta.url), { type: 'module' });
    ready = new Promise((res, rej) => {
      worker.onmessage = e => {
        const m = e.data;
        if (m.type === 'ready') res();
        else if (m.type === 'move' || m.type === 'analysis' || m.type === 'advice') { pending.get(m.id)?.(m); pending.delete(m.id); }
      };
      worker.onerror = err => { worker = null; rej(err); };
    });
    worker.postMessage({ type: 'init', bundle });
  } catch { worker = null; }
  const ask = async (msg, fallback) => {
    if (worker) {
      try { await ready; const id = ++seq; return await new Promise(res => { pending.set(id, res); worker.postMessage({ ...msg, id }); }); }
      catch { worker = null; }
    }
    await new Promise(r => setTimeout(r, 20));
    return fallback();
  };
  return {
    async analyze(state, action) { const r = await ask({ type: 'analyze', state, action }, () => ({ result: analyzeMove(state, action, { topK: 5 }) })); return r.result; },
    async advise(state) { const r = await ask({ type: 'advise', state }, () => ({ result: adviseMove(state, { topK: 6 }) })); return r.result; },
    async think(state, params, opts) {
      if (worker) {
        try {
          await ready;
          const id = ++seq;
          return await new Promise(res => { pending.set(id, res); worker.postMessage({ type: 'think', id, state, params, opts }); });
        } catch { worker = null; }
      }
      // Main-thread fallback blocks rendering, so cap the search hard to keep the UI responsive.
      await new Promise(r => setTimeout(r, 30));
      return botTurn(state, { ...params, depth: Math.min(params.depth, 2) }, { ...opts, timeBudgetMs: Math.min(opts?.timeBudgetMs ?? 300, 300) });
    },
  };
}
