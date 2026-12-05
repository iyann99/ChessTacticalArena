import * as store from '../platform/storage.js';
import { hashSeed, mulberry, shuffle } from '../core/rng.js';

const KEY = 'missions';
export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterdayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return todayKey(d); };

export function condOk(c, s) {
  if (!c) return true;
  return Object.entries(c).every(([k, v]) => {
    const x = s[k];
    if (Array.isArray(v)) return v.includes(x);
    if (v && typeof v === 'object') return (v.min == null || x >= v.min) && (v.max == null || x <= v.max);
    return x === v;
  });
}

// One easy, one medium, one hard-or-medium; never two of the same category; avoids yesterday's picks so days feel different.
export function pickDaily(data, key, avoid = []) {
  const rnd = mulberry(hashSeed('cta-daily:' + key)), out = [], cats = new Set();
  const by = d => shuffle(data.pool.filter(m => m.diff === d && !avoid.includes(m.id)), rnd);
  const want = [1, 2, 3];
  for (const d of want) {
    const m = by(d).find(x => !cats.has(x.cat)) || by(d)[0];
    if (m) { out.push(m.id); cats.add(m.cat); }
  }
  for (const m of shuffle(data.pool.slice(), rnd)) { if (out.length >= data.dailyCount) break; if (!out.includes(m.id) && !cats.has(m.cat)) { out.push(m.id); cats.add(m.cat); } }
  return out.slice(0, data.dailyCount);
}

export function load(data) {
  const key = todayKey();
  const M = store.get(KEY, { points: 0, special: { progress: {}, done: {} }, daily: null, history: 0 });
  if (!M.daily || M.daily.date !== key) {
    const yday = pickDaily(data, yesterdayKey());
    M.daily = { date: key, ids: pickDaily(data, key, yday), progress: {}, done: {}, rerolled: 0 };
    store.set(KEY, M);
  }
  return M;
}
export const save = M => store.set(KEY, M);
export const byId = (data, id) => data.pool.find(m => m.id === id) || data.special.find(m => m.id === id);

export function reroll(data, M, id) {
  if (M.daily.rerolled >= data.rerolls || M.daily.done[id]) return false;
  const rnd = mulberry(hashSeed(`cta-reroll:${M.daily.date}:${id}`)), cur = byId(data, id);
  const cand = shuffle(data.pool.filter(m => m.diff === cur.diff && !M.daily.ids.includes(m.id)), rnd);
  if (!cand.length) return false;
  M.daily.ids[M.daily.ids.indexOf(id)] = cand[0].id; delete M.daily.progress[id]; M.daily.rerolled++;
  save(M); return true;
}

function gain(m, prog, s) {
  if (!condOk(m.cond, s)) return prog;
  if (m.kind === 'count') return prog + 1;
  if (m.kind === 'sum') return prog + (s[m.stat] || 0);
  return Math.max(prog, s[m.stat] || 0);
}
// Credits finished matches only. Returns completed missions and points gained.
export function apply(data, M, s) {
  const done = [];
  const run = (list, store_) => {
    for (const m of list) {
      if (store_.done[m.id]) continue;
      store_.progress[m.id] = Math.min(m.target, gain(m, store_.progress[m.id] || 0, s));
      if (store_.progress[m.id] >= m.target) { store_.done[m.id] = true; M.points += m.pts; done.push(m); }
    }
  };
  run(M.daily.ids.map(i => byId(data, i)), M.daily);
  run(data.special, M.special);
  save(M);
  return done;
}
// Missions that the *live* match stats would already complete (win-based ones can only finish at the end).
export function preview(data, M, s, seen = new Set()) {
  const out = [];
  const chk = (m, st) => {
    if (st.done[m.id] || seen.has(m.id) || m.kind === 'count') return;
    if (gain(m, st.progress[m.id] || 0, s) >= m.target) out.push(m);
  };
  M.daily.ids.forEach(i => chk(byId(data, i), M.daily)); data.special.forEach(m => chk(m, M.special));
  return out;
}
export function rank(data, pts) {
  let i = 0; while (i + 1 < data.ranks.length && pts >= data.ranks[i + 1].min) i++;
  const cur = data.ranks[i], next = data.ranks[i + 1];
  return { index: i, cur, next, frac: next ? (pts - cur.min) / (next.min - cur.min) : 1 };
}
