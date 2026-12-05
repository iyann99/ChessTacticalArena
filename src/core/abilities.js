import { R, meetsReq } from './rules.js';
import { xy, idx, inB, cheb, other, livingUnits } from './state.js';
import { hasMod } from './statuses.js';
import { dirsFor, step, targetable, KNIGHT_OFFSETS } from './movement.js';
import { sealBlocks } from './effects.js';

export const abilityDef = id => R().abilities[id];

export function canUseAbility(s, u, def) {
  if (!u.alive || (u.cd[def.id] | 0) > 0) return false;
  if (def.oncePerMatch && s.players[u.owner].used[def.id]) return false;
  if (def.category === 'special' && hasMod(u, 'blocksSpecial')) return false;
  if ((def.tags.includes('heal') || def.tags.includes('revive')) && hasMod(u, 'blocksHeal')) return false;
  if (def.condition?.selfHpPctLt != null && !(u.hp * 100 < def.condition.selfHpPctLt * u.maxHp)) return false;
  return true;
}

export function quotaFree(s, side, type) {
  return livingUnits(s, side).filter(x => x.type === type).length < R().pieces[type].quota;
}

const adjacentEnemy = (s, u, p) => {
  const [x, y] = xy(p);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((dx || dy) && inB(x + dx, y + dy)) {
      const i = s.board[idx(x + dx, y + dy)];
      if (i >= 0 && s.units[i].owner !== u.owner && s.units[i].type !== 'wall') return true;
    }
  }
  return false;
};

export function targetsFor(s, u, def) {
  const T = def.target, out = [];
  if (T.kind === 'self') return [{ to: u.pos }];
  const occ = p => (s.board[p] < 0 ? null : s.units[s.board[p]]);
  const accept = (p, o) => {
    switch (T.kind) {
      case 'enemyUnit': return !!o && o.owner !== u.owner && targetable(u, o) && (T.shape.startsWith('ray') || o.type !== 'wall');
      case 'allyUnit': return !!o && o.owner === u.owner && o.type !== 'wall' && (o.id !== u.id || T.includeSelf);
      case 'emptyTile': return !o && (!T.adjacentToEnemy || adjacentEnemy(s, u, p));
      case 'anyTile': return true;
    }
    return false;
  };
  if (T.shape.startsWith('ray')) {
    for (const d of dirsFor(T.shape)) {
      for (let n = 1; n <= T.range; n++) {
        const p = step(u.pos, d, n);
        if (p < 0) break;
        const o = occ(p);
        if (T.kind === 'emptyTile') {
          if (o) { if (T.requiresClearPath || T.requiresClearLine) break; continue; }
          out.push({ to: p });
        } else if (o) {
          if (accept(p, o)) out.push({ to: p });
          break;
        }
      }
    }
  } else if (T.shape === 'knightL') {
    const [x, y] = xy(u.pos);
    for (const [dx, dy] of KNIGHT_OFFSETS) if (inB(x + dx, y + dy)) { const p = idx(x + dx, y + dy); if (accept(p, occ(p))) out.push({ to: p }); }
  } else if (T.kind === 'deadAlly') {
    const maxAge = T.maxAge ?? R().config.revive.maxAge;
    const dead = s.units.filter(d => !d.alive && d.owner === u.owner && d.type !== 'wall' && d.diedAt >= 0 &&
      s.turns[u.owner] - d.diedAt <= maxAge && quotaFree(s, u.owner, d.type));
    if (!dead.length) return out;
    const [x, y] = xy(u.pos);
    for (let dy = -T.range; dy <= T.range; dy++) for (let dx = -T.range; dx <= T.range; dx++) {
      if (!inB(x + dx, y + dy)) continue;
      const p = idx(x + dx, y + dy);
      if (occ(p)) continue;
      for (const d of dead) out.push({ to: p, extra: d.id });
    }
  } else {
    const [x, y] = xy(u.pos);
    const min = T.includeSelf ? 0 : 1;
    for (let dy = -T.range; dy <= T.range; dy++) for (let dx = -T.range; dx <= T.range; dx++) {
      const c = Math.max(Math.abs(dx), Math.abs(dy));
      if (c < min || !inB(x + dx, y + dy)) continue;
      const p = idx(x + dx, y + dy);
      if (accept(p, occ(p))) out.push({ to: p });
    }
  }
  // Pure relocation abilities: drop targets that Anchor Seal / Immobilize would waste.
  const e0 = def.effects[0];
  if ((e0.op === 'move' || e0.op === 'teleport') && e0.tag === 'selfRelocate' && T.kind === 'emptyTile') {
    if (hasMod(u, 'blocksMove')) return [];
    return out.filter(t => !sealBlocks(s, u.pos, t.to));
  }
  return out;
}

export function rayTargetsFor(s, u, def, to) {
  if (!def.target.pierceUnits) return null;
  const d = [Math.sign((to & 7) - (u.pos & 7)), Math.sign((to >> 3) - (u.pos >> 3))];
  const out = [];
  for (let n = 1; n <= def.target.range; n++) {
    const p = step(u.pos, d, n);
    if (p < 0 || s.board[p] < 0) { if (p < 0) break; continue; }
    const o = s.units[s.board[p]];
    if (o.owner === u.owner) break;
    if (o.type === 'wall') { out.push(o.id); break; }
    if (targetable(u, o)) out.push(o.id);
  }
  return out;
}

export function abilityActions(s, u) {
  const acts = [];
  for (const id of u.abil) {
    const def = R().abilities[id];
    if (!canUseAbility(s, u, def)) continue;
    for (const t of targetsFor(s, u, def)) acts.push({ type: 'ability', unitId: u.id, abilityId: id, to: t.to, ...(t.extra != null ? { extra: t.extra } : {}) });
  }
  return acts;
}
export { cheb, other, meetsReq };
