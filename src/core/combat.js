import { R } from './rules.js';
import { other, unitDamage } from './state.js';
import { getStatus, removeStatus, sumMod } from './statuses.js';

function condMatch(when, t) {
  if (when.targetHpPctLt != null && !(t.hp * 100 < when.targetHpPctLt * t.maxHp)) return false;
  return true;
}

export function kill(state, ev, t, src) {
  t.alive = false;
  state.board[t.pos] = -1;
  ev.push({ t: 'kill', unit: t.id, src: src ? src.id : -1, pos: t.pos });
  t.pos = -1;
  t.st = [];
  t.diedAt = state.turns[t.owner];
  if (t.type === 'wall') return;
  if (src && src.alive && src.owner !== t.owner && src.type !== 'wall') {
    const P = R().units.points;
    src.pts += P.lastHit;
    ev.push({ t: 'points', unit: src.id, pts: src.pts, add: P.lastHit });
    let best = null;
    for (const k of Object.keys(t.dmg)) {
      const id = +k, d = t.dmg[k], a = state.units[id];
      if (id === src.id || !a.alive || a.owner !== src.owner || a.type === 'wall') continue;
      if (d >= P.assistRatio * t.maxHp && (!best || d > best.d || (d === best.d && id < best.id))) best = { id, d };
    }
    if (best) {
      const a = state.units[best.id];
      a.pts += P.assist;
      ev.push({ t: 'points', unit: a.id, pts: a.pts, add: P.assist });
    }
  }
}

export function loseHp(state, ev, t, amount, src, meta = {}) {
  if (amount <= 0 || !t.alive) return 0;
  const lost = Math.min(amount, t.hp);
  t.hp -= lost;
  if (src) t.dmg[src.id] = (t.dmg[src.id] || 0) + lost;
  ev.push({ t: 'hit', unit: t.id, src: src ? src.id : -1, dmg: lost, hp: t.hp, ...meta });
  if (t.hp <= 0) kill(state, ev, t, src);
  return lost;
}

/**
 * Damage pipeline, GDD 2.7. Order matters:
 * 0 intercept -> 1 base -> 2 attacker mult -> 3 conditional % -> 4 defense (cap) ->
 * 5 evade -> 6 sacred guard -> 7 floor -> 8 barrier -> 9 HP.
 * o: {src, tgt, base, tags, cond, ignoreGuard, breakBarrier, aoe, truth, noReflect}
 */
export function hit(state, ev, o) {
  const t = o.tgt, src = o.src, tags = o.tags || [];
  if (!t.alive) return { dealt: 0 };
  if (o.truth) {
    const d = loseHp(state, ev, t, Math.floor(o.base), null, { truth: true });
    return { dealt: d };
  }
  // 0
  if (tags.includes('projectile') && !o.noReflect && src && src.alive && t.type !== 'wall') {
    const m = getStatus(t, 'mirror');
    if (m) {
      removeStatus(t, 'mirror', ev, 'consume');
      ev.push({ t: 'reflect', unit: t.id, to: src.id });
      return hit(state, ev, { ...o, src: t, tgt: src, tags: tags.filter(x => x !== 'projectile'), noReflect: true });
    }
  }
  // 1 (a 'set' conditional replaces the base so attacker buffs still apply afterwards)
  let base = o.base, crit = false;
  for (const c of o.cond || []) if (c.set != null && condMatch(c.when, t)) { base = c.set; crit = true; break; }
  // 2
  let dmg = base;
  if (src && src.alive && !tags.includes('trap')) dmg *= 1 + sumMod(src, 'damageDealt');
  // 3
  for (const c of o.cond || []) if (c.addPct != null && condMatch(c.when, t)) { dmg *= 1 + c.addPct / 100; crit = true; }
  // 3b: debuffs that raise damage taken (Mark) multiply here, before the defence cap, so they can't be capped away
  for (const s of t.st) if (s.mods.damageTaken > 0) dmg *= 1 + s.mods.damageTaken;
  // 4
  let red = 0;
  for (const s of t.st) if (s.mods.damageTaken < 0 && !(o.ignoreGuard && s.mods.breakable)) red += -s.mods.damageTaken;
  red = Math.min(R().damageTakenCap, red);
  dmg *= 1 - red;
  // 5
  if (!o.aoe && t.type !== 'wall') {
    const ev8 = t.st.find(s => s.mods.dodgeSingle);
    if (ev8) {
      removeStatus(t, ev8.id, ev, 'consume');
      ev.push({ t: 'miss', unit: t.id, src: src ? src.id : -1 });
      return { dealt: 0, missed: true };
    }
  }
  // 6
  let redirected = 0;
  const rd = t.st.find(s => s.mods.redirectShare);
  if (rd) {
    const pal = state.units[rd.src];
    if (pal && pal.alive && pal.id !== t.id) {
      redirected = dmg * rd.mods.redirectShare;
      dmg -= redirected;
    }
  }
  // 7: floor once here. For integer barrier b, floor(x-b) == floor(x)-b, so this equals GDD step 10 exactly.
  dmg = Math.floor(dmg + 1e-6);
  redirected = Math.floor(redirected + 1e-6);
  if (redirected > 0) {
    const pal = state.units[rd.src];
    ev.push({ t: 'redirect', unit: t.id, to: pal.id });
    loseHp(state, ev, pal, redirected, src, { redirected: true });
  }
  // 8
  let absorbed = 0;
  const b = getStatus(t, 'barrier');
  if (b) {
    if (o.breakBarrier) { removeStatus(t, 'barrier', ev, 'break'); ev.push({ t: 'barrierBreak', unit: t.id }); }
    else {
      absorbed = Math.min(b.mods.absorb, dmg);
      b.mods.absorb -= absorbed; dmg -= absorbed;
      if (b.mods.absorb <= 0) removeStatus(t, 'barrier', ev, 'break');
    }
  }
  // 9
  const lost = loseHp(state, ev, t, dmg, src, { absorbed, crit, tags, raw: dmg });
  if (!lost && absorbed) ev.push({ t: 'hit', unit: t.id, src: src ? src.id : -1, dmg: 0, hp: t.hp, absorbed, crit, tags });
  return { dealt: lost, absorbed };
}

export function heal(state, ev, t, amount) {
  if (!t.alive || t.type === 'wall') return 0;
  if (t.st.some(s => s.mods.blocksHeal)) { ev.push({ t: 'healBlocked', unit: t.id }); return 0; }
  const a = Math.min(amount, t.maxHp - t.hp);
  t.hp += a;
  if (a > 0) ev.push({ t: 'heal', unit: t.id, amount: a, hp: t.hp });
  return a;
}
export { other, unitDamage };
