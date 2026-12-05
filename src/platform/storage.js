// All persistence goes through here: localStorage may throw (Private mode, quota) so we fall back to memory.
export const SCHEMA = 1;
const PREFIX = 'cta:';
const mem = new Map();
let ls = null;
try {
  ls = globalThis.localStorage;
  ls.setItem(PREFIX + '__probe', '1'); ls.removeItem(PREFIX + '__probe');
} catch { ls = null; }

export const persistent = () => !!ls;

export function get(key, fallback) {
  let raw = mem.get(key);
  if (raw === undefined && ls) { try { raw = ls.getItem(PREFIX + key); } catch { raw = null; } }
  if (raw == null) return fallback;
  try {
    const o = JSON.parse(raw);
    return o && o.v === SCHEMA ? o.d : fallback; // schema mismatch -> ignore stale data rather than crash
  } catch { return fallback; }
}
export function set(key, value) {
  const raw = JSON.stringify({ v: SCHEMA, d: value });
  mem.set(key, raw);
  if (ls) { try { ls.setItem(PREFIX + key, raw); } catch { /* quota: memory copy still valid this session */ } }
}
export function del(key) { mem.delete(key); if (ls) { try { ls.removeItem(PREFIX + key); } catch { /* ignore */ } } }

const KEYS = ['settings', 'progress', 'presets', 'stats', 'autosave', 'custom', 'customOpts', 'missions', 'replays', 'tutorialDone', 'tacticsDone'];
export function exportAll() {
  const out = { schema: SCHEMA, data: {} };
  for (const k of KEYS) { const v = get(k, undefined); if (v !== undefined) out.data[k] = v; }
  return JSON.stringify(out);
}
export function importAll(txt) {
  const o = JSON.parse(txt);
  if (!o || o.schema !== SCHEMA || typeof o.data !== 'object') throw new Error('schema');
  for (const k of KEYS) if (k in o.data) set(k, o.data[k]);
}
