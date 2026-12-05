import { R } from './rules.js';
import { other } from './state.js';
import { tickStatuses } from './statuses.js';
import { hit } from './combat.js';
import { ringOf } from './movement.js';

export function checkEnd(s, ev) {
  if (s.over) return;
  const kw = s.units.find(u => u.type === 'king' && u.owner === 'w');
  const kb = s.units.find(u => u.type === 'king' && u.owner === 'b');
  if (kw.alive && kb.alive) return;
  s.over = true;
  s.winner = !kw.alive && !kb.alive ? 'draw' : !kw.alive ? 'b' : 'w';
  s.reason = 'king';
  ev.push({ t: 'win', winner: s.winner, reason: 'king' });
}

export function teamHp(s, side) {
  let hp = 0, max = 0;
  for (const u of s.units) if (u.owner === side && u.type !== 'wall') { max += u.maxHp; if (u.alive) hp += u.hp; }
  return { hp, max };
}

function hardLimit(s, ev) {
  const lim = R().config.hardLimitTurns;
  if (s.over || s.turns.w < lim || s.turns.b < lim) return;
  const a = teamHp(s, 'w'), b = teamHp(s, 'b');
  const l = a.hp * b.max, r = b.hp * a.max; // cross-multiplied: exact comparison, no float ties
  s.over = true;
  s.winner = l === r ? 'draw' : l > r ? 'w' : 'b';
  s.reason = 'hardLimit';
  ev.push({ t: 'win', winner: s.winner, reason: 'hardLimit' });
}

// ahead = how many of `side`'s turns into the future (1 = the damage that lands at the end of the turn being played now).
export function suddenDeathRings(s, side, ahead = 0) {
  const sd = R().config.suddenDeath;
  const n = s.turns[side] + ahead;
  if (!s.opts.suddenDeath || n <= sd.after) return -1;
  return Math.min(sd.rings - 1, Math.floor((n - sd.after - 1) / sd.interval));
}

// fresh: [{uid, aid}] abilities used this turn; skipped so CD N means ready on the owner's (N+1)th next turn.
export function endTurn(s, ev, fresh = []) {
  const side = s.cur;
  s.turns[side]++;
  const used = new Set(fresh.map(f => f.uid + ':' + f.aid));
  for (const u of s.units) {
    if (u.owner !== side || !u.alive) continue;
    for (const k of Object.keys(u.cd)) {
      if (used.has(u.id + ':' + k)) continue;
      if (--u.cd[k] <= 0) { delete u.cd[k]; ev.push({ t: 'cooldownReady', unit: u.id, ability: k }); }
    }
  }
  tickStatuses(s, side, ev);
  const foe = other(side);
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i];
    if (other(z.owner) !== side) continue;
    if (z.fresh) { z.fresh = false; continue; }
    if (--z.left <= 0) { s.zones.splice(i, 1); ev.push({ t: 'zone', op: 'expire', id: z.id, kind: z.kind, tiles: z.tiles }); }
  }
  for (const w of s.units) {
    if (w.type !== 'wall' || !w.alive || other(w.owner) !== side) continue;
    if (w.fresh) { w.fresh = false; continue; }
    if (--w.left <= 0) { w.alive = false; s.board[w.pos] = -1; ev.push({ t: 'wall', op: 'expire', unit: w.id, pos: w.pos }); w.pos = -1; }
  }
  const k = suddenDeathRings(s, side);
  if (k >= 0) {
    ev.push({ t: 'suddenDeath', side, rings: k + 1 });
    for (const u of s.units) {
      if (u.owner === side && u.alive && u.type !== 'wall' && ringOf(u.pos) <= k)
        hit(s, ev, { src: null, tgt: u, base: R().config.suddenDeath.damage, truth: true });
    }
  }
  checkEnd(s, ev);
  hardLimit(s, ev);
  s.cur = foe;
  ev.push({ t: 'turn', side: foe, n: s.turns[foe] + 1 });
}

// Read-only summary for the UI: how close are we to Sudden Death / the turn limit, and who leads on team HP.
export function endgameInfo(s) {
  const C = R().config, a = teamHp(s, 'w'), b = teamHp(s, 'b');
  const done = Math.max(s.turns.w, s.turns.b);
  return {
    pct: { w: a.max ? a.hp / a.max : 0, b: b.max ? b.hp / b.max : 0 },
    toSD: s.opts.suddenDeath ? Math.max(0, C.suddenDeath.after - done) : null,
    rings: Math.max(suddenDeathRings(s, 'w'), suddenDeathRings(s, 'b')) + 1,
    toLimit: Math.max(0, C.hardLimitTurns - Math.min(s.turns.w, s.turns.b)),
  };
}
