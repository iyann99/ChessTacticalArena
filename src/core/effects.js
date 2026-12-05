import { R } from './rules.js';
import { other, idx, xy, inB } from './state.js';
import { hit, heal } from './combat.js';
import { addStatus, removeStatus, hasMod } from './statuses.js';
import { step, tilesInSquare } from './movement.js';

export function sealBlocks(state, from, to) {
  for (const z of state.zones) if (z.kind === 'anchorSeal' && (z.tiles.includes(from) || z.tiles.includes(to))) return true;
  return false;
}

function springTrap(state, ev, u, z) {
  state.zones.splice(state.zones.indexOf(z), 1);
  ev.push({ t: 'zone', op: 'trigger', id: z.id, kind: 'trap', tiles: z.tiles, unit: u.id });
  const caster = state.units[z.src];
  const def = R().abilities[z.ref.abil];
  runEffects(state, ev, def.effects[z.ref.i].zone.effects, { caster, target: u, tile: u.pos, def: { tags: ['trap'] }, dir: null });
}

function arrive(state, ev, u, tag) {
  if (!u.alive) return;
  if (!tag) {
    const pz = state.zones.find(z => z.kind === 'portal' && z.owner === u.owner && z.tiles.includes(u.pos));
    if (pz) {
      const to = pz.tiles[0] === u.pos ? pz.tiles[1] : pz.tiles[0];
      if (state.board[to] < 0) {
        const from = u.pos;
        state.board[from] = -1; state.board[to] = u.id; u.pos = to;
        ev.push({ t: 'move', unit: u.id, from, to, kind: 'portal' });
      }
    }
  }
  const tz = state.zones.find(z => z.kind === 'trap' && z.owner !== u.owner && z.tiles[0] === u.pos);
  if (tz) springTrap(state, ev, u, tz);
}

// tag: null (walk) | 'selfRelocate' | 'forcedMove'. Seal blocks only selfRelocate; forced moves pass through.
export function relocate(state, ev, u, to, tag) {
  if (to < 0) return false;
  if (tag === 'selfRelocate') {
    if (hasMod(u, 'blocksMove')) { ev.push({ t: 'blocked', unit: u.id, reason: 'immobilize' }); return false; }
    if (to !== u.pos && sealBlocks(state, u.pos, to)) { ev.push({ t: 'blocked', unit: u.id, reason: 'anchorSeal', pos: to }); return false; }
  }
  if (to === u.pos) return true;
  if (state.board[to] >= 0) return false;
  const from = u.pos;
  state.board[from] = -1; state.board[to] = u.id; u.pos = to;
  ev.push({ t: 'move', unit: u.id, from, to, kind: tag || 'walk' });
  arrive(state, ev, u, tag);
  return true;
}

function whoUnits(state, ctx, e) {
  const c = ctx.caster, w = e.who || 'target';
  if (w === 'target') return ctx.target && ctx.target.alive ? [ctx.target] : [];
  if (w === 'self') return c.alive ? [c] : [];
  if (w === 'enemiesOnRay') return (ctx.rayTargets || []).map(i => state.units[i]).filter(u => u.alive);
  const center = e.area.center === 'target' ? ctx.tile : c.pos;
  if (center < 0) return [];
  const out = [];
  for (const p of tilesInSquare(center, e.area.radius)) {
    const i = state.board[p]; if (i < 0) continue;
    const u = state.units[i];
    if (u.type === 'wall') continue;
    if (w === 'enemiesInArea' ? u.owner !== c.owner
      : w === 'alliesInArea' ? u.owner === c.owner && u.id !== c.id
      : u.owner === c.owner) out.push(u);
  }
  return out;
}

const OPS = {
  damage(state, ev, e, ctx) {
    const tags = ctx.def.tags || [];
    for (const u of whoUnits(state, ctx, e)) {
      hit(state, ev, {
        src: ctx.caster, tgt: u, base: e.value, tags, cond: e.conditional,
        ignoreGuard: e.ignoreGuard, breakBarrier: e.breakBarrier, aoe: e.who === 'enemiesInArea',
      });
    }
  },
  heal(state, ev, e, ctx) { for (const u of whoUnits(state, ctx, e)) heal(state, ev, u, e.value); },
  applyStatus(state, ev, e, ctx) {
    for (const u of whoUnits(state, ctx, e)) addStatus(state, u, e.status, e.duration, ctx.caster.owner, ctx.caster.id, ev, e.mods);
  },
  shield(state, ev, e, ctx) {
    for (const u of whoUnits(state, ctx, e)) addStatus(state, u, 'barrier', e.duration, ctx.caster.owner, ctx.caster.id, ev, { absorb: e.value });
  },
  push(state, ev, e, ctx) {
    const t = ctx.target;
    if (!t || !t.alive || t.type === 'wall' || !ctx.dir) return;
    for (let i = 0; i < e.tiles && t.alive; i++) {
      const p = step(t.pos, ctx.dir, 1);
      if (p < 0 || state.board[p] >= 0) break;
      relocate(state, ev, t, p, 'forcedMove');
    }
  },
  pull(state, ev, e, ctx) {
    const t = ctx.target;
    if (!t || !t.alive || t.type === 'wall' || !ctx.caster.alive || !ctx.dir) return;
    const p = step(ctx.caster.pos, ctx.dir, 1);
    if (p >= 0 && p !== t.pos && state.board[p] < 0) relocate(state, ev, t, p, 'forcedMove');
  },
  move(state, ev, e, ctx) {
    const c = ctx.caster;
    if (!c.alive) return;
    let dest;
    if (e.to === 'target') dest = ctx.tile;
    else {
      const ref = ctx.target && ctx.target.alive ? ctx.target.pos : ctx.tile;
      dest = step(ref, ctx.dir, -1);
    }
    ctx.moved = relocate(state, ev, c, dest, e.tag);
  },
  swap(state, ev, e, ctx) {
    const a = ctx.caster, b = ctx.target;
    if (!a.alive || !b || !b.alive) return;
    if (hasMod(a, 'blocksMove')) { ev.push({ t: 'blocked', unit: a.id, reason: 'immobilize' }); ctx.moved = false; return; }
    if (sealBlocks(state, a.pos, b.pos)) { ev.push({ t: 'blocked', unit: a.id, reason: 'anchorSeal', pos: b.pos }); ctx.moved = false; return; }
    const pa = a.pos, pb = b.pos;
    state.board[pa] = b.id; state.board[pb] = a.id; a.pos = pb; b.pos = pa;
    ev.push({ t: 'move', unit: a.id, from: pa, to: pb, kind: 'swap' });
    ev.push({ t: 'move', unit: b.id, from: pb, to: pa, kind: 'swap' });
    arrive(state, ev, a, 'selfRelocate'); arrive(state, ev, b, 'selfRelocate');
    ctx.moved = true;
  },
  createZone(state, ev, e, ctx, i, def) {
    const c = ctx.caster, z = e.zone;
    let tiles;
    if (z.kind === 'portal') tiles = [c.pos, ctx.tile];
    else if (z.area) tiles = tilesInSquare(ctx.tile, z.area.radius);
    else tiles = [ctx.tile];
    const zone = { id: state.nextZone++, kind: z.kind, owner: c.owner, src: c.id, tiles, left: z.duration, fresh: false, ref: { abil: def.id, i } };
    state.zones.push(zone);
    ev.push({ t: 'zone', op: 'add', id: zone.id, kind: z.kind, tiles, owner: c.owner, left: z.duration });
  },
  spawnWall(state, ev, e, ctx) {
    const c = ctx.caster, d = ctx.dir || [1, 0];
    const perp = [-d[1], d[0]], half = (e.length - 1) / 2;
    const [cx, cy] = xy(ctx.tile);
    for (let k = -half; k <= half; k++) {
      const x = cx + perp[0] * k, y = cy + perp[1] * k;
      if (!inB(x, y) || state.board[idx(x, y)] >= 0) continue;
      const w = {
        id: state.units.length, owner: c.owner, type: 'wall', elite: false, variant: null, pos: idx(x, y),
        hp: R().units.wall.hp, maxHp: R().units.wall.hp, alive: true, pts: 0, bonus: false, cd: {}, abil: [], st: [], dmg: {},
        diedAt: -1, left: e.duration, fresh: false,
      };
      state.units.push(w); state.board[w.pos] = w.id;
      ev.push({ t: 'wall', op: 'add', unit: w.id, pos: w.pos });
    }
  },
  reviveUnit(state, ev, e, ctx) {
    const u = state.units[ctx.extra];
    u.alive = true; u.pos = ctx.tile; u.hp = Math.max(1, Math.floor(u.maxHp * e.hpPct));
    u.pts = 0; u.st = []; u.cd = {}; u.dmg = {}; u.diedAt = -1;
    state.board[u.pos] = u.id;
    ev.push({ t: 'revive', unit: u.id, pos: u.pos, hp: u.hp });
  },
  resetCooldown(state, ev, e, ctx) {
    for (const u of whoUnits(state, ctx, e)) { u.cd = {}; ev.push({ t: 'cdReset', unit: u.id }); }
  },
  reduceCooldown(state, ev, e, ctx) {
    for (const u of whoUnits(state, ctx, e)) {
      for (const k of Object.keys(u.cd)) { u.cd[k] = Math.max(0, u.cd[k] - e.amount); if (!u.cd[k]) delete u.cd[k]; }
      ev.push({ t: 'cdReduce', unit: u.id, amount: e.amount });
    }
  },
  cleanse(state, ev, e, ctx) {
    for (const u of whoUnits(state, ctx, e)) {
      for (const s of u.st.slice()) {
        const d = R().statuses[s.id];
        if (d.kind === 'debuff' && d.dispellable) removeStatus(u, s.id, ev, 'cleanse');
      }
    }
  },
};
OPS.teleport = OPS.move;

export function runEffects(state, ev, effects, ctx, def = ctx.def) {
  ctx.moved = null;
  for (let i = 0; i < effects.length; i++) {
    const e = effects[i];
    if (e.onlyIfMoved && ctx.moved === false) continue;
    OPS[e.op](state, ev, e, ctx, i, def);
  }
}
export { other };
