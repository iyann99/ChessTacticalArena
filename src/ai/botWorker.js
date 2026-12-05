// Thin Worker glue; all logic lives in bot.js / analysis.js so Node and the main-thread fallback share it.
import { initRules } from '../core/rules.js';
import { botTurn } from './bot.js';
import { analyzeMove, adviseMove } from './analysis.js';

globalThis.onmessage = e => {
  const m = e.data;
  if (m.type === 'init') { initRules(m.bundle); globalThis.postMessage({ type: 'ready' }); return; }
  if (m.type === 'think') globalThis.postMessage({ type: 'move', id: m.id, ...botTurn(m.state, m.params, m.opts) });
  else if (m.type === 'analyze') globalThis.postMessage({ type: 'analysis', id: m.id, result: analyzeMove(m.state, m.action) });
  else if (m.type === 'advise') globalThis.postMessage({ type: 'advice', id: m.id, result: adviseMove(m.state) });
};
