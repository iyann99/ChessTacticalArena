import { SCHEMA_VERSION, createMatch } from './state.js';
import { applyAction } from './engine.js';

export function stateToJSON(s) { return JSON.stringify(s); }
export function stateFromJSON(txt) {
  const s = JSON.parse(txt);
  if (!s || s.v !== SCHEMA_VERSION) throw new Error('save schema mismatch');
  return s;
}
// A whole match is setup + action list; replay is bit-identical because all randomness lives in state.rng.
export function replay(setup, actions) {
  let s = createMatch(setup);
  for (const a of actions) s = applyAction(s, a).nextState;
  return s;
}
export function matchRecord(setup, actions) { return JSON.stringify({ v: SCHEMA_VERSION, setup, actions }); }
export function replayRecord(txt) {
  const r = JSON.parse(txt);
  if (r.v !== SCHEMA_VERSION) throw new Error('record schema mismatch');
  return replay(r.setup, r.actions);
}
