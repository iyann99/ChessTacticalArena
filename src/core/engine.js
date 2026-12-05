import { R } from './rules.js';
import { cloneState, unitAt, unitDamage, other, livingUnits, cheb } from './state.js';
import { hit } from './combat.js';
import { basicMoveTargets, basicAttackTargets } from './movement.js';
import { relocate, runEffects } from './effects.js';
import { canUseAbility, targetsFor, rayTargetsFor, abilityActions } from './abilities.js';
import { promotionOptions, applyPromotion } from './promotion.js';
import { endTurn, checkEnd } from './turn.js';
import { minMod } from './statuses.js';

export function promotionActions(s, side = s.cur) {
  const out = [];
  for (const u of livingUnits(s, side)) for (const to of promotionOptions(s, u)) out.push({ type: 'promote', unitId: u.id, to });
  return out;
}

export function getLegalActions(s, side = s.cur, o = {}) {
  if (s.over || side !== s.cur) return [];
  const acts = [{ type: 'pass' }];
  for (const u of livingUnits(s, side)) {
    for (const to of basicMoveTargets(s, u)) acts.push({ type: 'move', unitId: u.id, to });
    const dmg = unitDamage(u);
    for (const to of basicAttackTargets(s, u)) {
      acts.push({ type: 'attack', unitId: u.id, to, advance: false });
      // Advance only offered when the hit can plausibly kill (target hp <= raw damage): keeps branching small.
      if (s.units[s.board[to]].hp <= dmg) acts.push({ type: 'attack', unitId: u.id, to, advance: true });
    }
    for (const a of abilityActions(s, u)) acts.push(a);
  }
  if (o.promotions) acts.push(...promotionActions(s, side));
  return acts;
}

export function validateAction(s, a) {
  if (s.over) return 'over';
  if (a.type === 'pass') return null;
  const u = s.units[a.unitId];
  if (!u || !u.alive || u.owner !== s.cur || u.type === 'wall') return 'unit';
  switch (a.type) {
    case 'move': return basicMoveTargets(s, u).includes(a.to) ? null : 'move';
    case 'attack': return basicAttackTargets(s, u).includes(a.to) ? null : 'attack';
    case 'promote': return promotionOptions(s, u).includes(a.to) ? null : 'promote';
    case 'ability': {
      const def = R().abilities[a.abilityId];
      if (!def || !u.abil.includes(def.id) || !canUseAbility(s, u, def)) return 'ability';
      return targetsFor(s, u, def).some(t => t.to === a.to && t.extra === a.extra) ? null : 'target';
    }
  }
  return 'type';
}

function doAbility(s, ev, a) {
  const u = s.units[a.unitId], def = R().abilities[a.abilityId];
  const t = unitAt(s, a.to);
  const ctx = {
    caster: u, def, tile: a.to, extra: a.extra,
    target: def.target.kind === 'enemyUnit' || def.target.kind === 'allyUnit' ? t : null,
    dir: def.target.kind === 'self' ? null : [Math.sign((a.to & 7) - (u.pos & 7)), Math.sign((a.to >> 3) - (u.pos >> 3))],
  };
  if (def.target.kind === 'self') ctx.target = u;
  ctx.rayTargets = rayTargetsFor(s, u, def, a.to);
  ev.push({ t: 'ability', unit: u.id, id: def.id, from: u.pos, to: a.to, extra: a.extra });
  if (def.oncePerMatch) s.players[u.owner].used[def.id] = true;
  runEffects(s, ev, def.effects, ctx);
  if (u.alive) u.cd[def.id] = def.cooldown;
  return [{ uid: u.id, aid: def.id }];
}

export function applyActionMut(s, a, ev) {
  let fresh = [];
  switch (a.type) {
    case 'promote':
      applyPromotion(s, ev, s.units[a.unitId], a.to);
      return;
    case 'pass': ev.push({ t: 'pass', side: s.cur }); break;
    case 'move': {
      const u = s.units[a.unitId];
      ev.push({ t: 'act', kind: 'move', unit: u.id });
      relocate(s, ev, u, a.to, null);
      break;
    }
    case 'attack': {
      const u = s.units[a.unitId], tgt = unitAt(s, a.to);
      ev.push({ t: 'act', kind: 'attack', unit: u.id, to: a.to });
      hit(s, ev, { src: u, tgt, base: unitDamage(u), tags: ['basic'] });
      if (a.advance && !tgt.alive && u.alive && s.board[a.to] < 0) {
        const cap = minMod(u, 'maxMove');
        const blocked = u.st.some(x => x.mods.blocksMove) || (cap !== Infinity && cheb(u.pos, a.to) > cap);
        if (!blocked) { ev.push({ t: 'advance', unit: u.id }); relocate(s, ev, u, a.to, null); }
      }
      break;
    }
    case 'ability': fresh = doAbility(s, ev, a); break;
  }
  checkEnd(s, ev);
  if (!s.over) endTurn(s, ev, fresh);
}

/** Single entry point for every state mutation. Pure: never mutates `state`. */
export function applyAction(state, action, opts = {}) {
  if (!opts.trusted) {
    const err = validateAction(state, action);
    if (err) return { nextState: state, events: [{ t: 'invalid', reason: err }] };
  }
  const s = cloneState(state), ev = [];
  applyActionMut(s, action, ev);
  return { nextState: s, events: ev };
}

export function previewAction(state, action) {
  const { nextState, events } = applyAction(state, action);
  const hits = events.filter(e => e.t === 'hit' || e.t === 'miss').map(e => ({ unit: e.unit, dmg: e.dmg ?? 0, miss: e.t === 'miss' }));
  const kills = events.filter(e => e.t === 'kill').map(e => e.unit);
  return { nextState, events, hits, kills };
}
export { other };
