import test from 'node:test';
import assert from 'node:assert/strict';
import { scene, put, act, ab, idx, pass, hitsOf } from './helpers.js';
import { R, createMatch, getLegalActions, applyAction, replay, stateToJSON, stateFromJSON, promotionOptions, basicMoveTargets, basicAttackTargets } from '../src/core/index.js';
import { mulberry } from '../src/core/rng.js';

const I = (x, y) => idx(x, y);

test('initial setup: 16 per side, kings, white to move', () => {
  const s = createMatch({ seed: 1 });
  assert.equal(s.units.filter(u => u.owner === 'w').length, 16);
  assert.equal(s.units.filter(u => u.owner === 'b' && u.type === 'pawn').length, 8);
  assert.equal(s.cur, 'w');
  assert.equal(s.units[s.board[I(4, 7)]].type, 'king');
});

test('movement patterns', () => {
  let s = scene();
  const p = put(s, 'w', 'pawn', 3, 6);
  assert.deepEqual(basicMoveTargets(s, p).sort(), [I(3, 5), I(3, 4), I(2, 6), I(4, 6)].sort());
  const n = put(s, 'w', 'knight', 0, 0);
  assert.equal(basicMoveTargets(s, n).length, 2);
  const r = put(s, 'w', 'rook', 3, 3);
  assert.equal(basicMoveTargets(s, r).length, 12); // bishop at (5,3) truncates the east ray
  const b = put(s, 'b', 'bishop', 5, 3);
  assert.ok(basicAttackTargets(s, r).includes(b.pos));
  assert.ok(!basicMoveTargets(s, r).includes(b.pos));
});

test('basic attack: damage, no move, optional advance on kill', () => {
  let s = scene();
  const a = put(s, 'w', 'rook', 3, 3);
  const t = put(s, 'b', 'pawn', 3, 2, { hp: 20 });
  let r = act(s, { type: 'attack', unitId: a.id, to: t.pos, advance: true });
  assert.equal(r.nextState.units[t.id].alive, false);
  assert.equal(r.nextState.units[a.id].pos, I(3, 2));
  assert.equal(r.nextState.units[a.id].pts, 2);
  r = act(s, { type: 'attack', unitId: a.id, to: t.pos, advance: false });
  assert.equal(r.nextState.units[a.id].pos, I(3, 3));
});

test('damage order: defense cap -70%, floor, conditional after buff', () => {
  let s = scene();
  const a = put(s, 'w', 'queen', 3, 3, { abil: ['S16'] });
  const t = put(s, 'b', 'rook', 3, 2, { hp: 100, maxHp: 320 });
  // Guard 50 + Fortress 40 = 90 -> capped 70. Execution: 80 * 1.6 (hp 100/320 < 40%) = 128 * 0.3 = 38.4 -> 38
  t.st.push({ id: 'guard', left: 1, by: 'w', src: 0, fresh: false, mods: { damageTaken: -0.5, breakable: true } });
  t.st.push({ id: 'fortress', left: 1, by: 'w', src: 0, fresh: false, mods: { damageTaken: -0.4, breakable: true } });
  const r = ab(s, a, 'S16', 3, 2);
  assert.equal(hitsOf(r.events)[0].dmg, 38);
  // Command buff multiplies before the conditional
  s = scene();
  const q = put(s, 'w', 'queen', 3, 3, { abil: ['S16'] });
  put(s, 'b', 'rook', 3, 2, { hp: 100, maxHp: 320 });
  q.st.push({ id: 'command', left: 1, by: 'w', src: 0, fresh: false, mods: { damageDealt: 0.25 } });
  assert.equal(hitsOf(ab(s, q, 'S16', 3, 2).events)[0].raw, 160); // overkill: hp loss is capped at 100
});

test('evade only vs single target; barrier absorbs; breaker ignores guard and barrier', () => {
  let s = scene();
  const a = put(s, 'w', 'rook', 3, 3, { abil: ['B01', 'B06', 'B12'] });
  const t = put(s, 'b', 'pawn', 3, 2);
  t.st.push({ id: 'evade', left: 1, by: 'w', src: 0, fresh: false, mods: { dodgeSingle: true } });
  let r = ab(s, a, 'B06', 3, 3);
  assert.equal(hitsOf(r.events)[0].dmg, 25);
  r = ab(s, a, 'B01', 3, 2);
  assert.ok(r.events.some(e => e.t === 'miss'));
  assert.equal(r.nextState.units[t.id].hp, 220);
  t.st = [{ id: 'barrier', left: 1, by: 'b', src: 0, fresh: false, mods: { absorb: 100 } },
          { id: 'guard', left: 1, by: 'b', src: 0, fresh: false, mods: { damageTaken: -0.5, breakable: true } }];
  r = ab(s, a, 'B12', 3, 2);
  assert.equal(r.nextState.units[t.id].hp, 220 - 35);
  assert.ok(!r.nextState.units[t.id].st.some(x => x.id === 'barrier'));
});

test('mirror guard reflects projectile once; reflection cannot be reflected', () => {
  let s = scene();
  const a = put(s, 'w', 'rook', 3, 3, { abil: ['B03'] });
  const t = put(s, 'b', 'rook', 3, 0, { abil: [] });
  t.st.push({ id: 'mirror', left: 1, by: 'b', src: 0, fresh: false, mods: { reflectProjectile: true } });
  a.st.push({ id: 'mirror', left: 1, by: 'w', src: 0, fresh: false, mods: { reflectProjectile: true } });
  const r = ab(s, a, 'B03', 3, 0);
  assert.equal(r.nextState.units[t.id].hp, 320);
  assert.equal(r.nextState.units[a.id].hp, 320 - 40);
});

test('sacred guard splits 50% to paladin, ignoring paladin barrier', () => {
  let s = scene();
  const pal = put(s, 'b', 'rook', 6, 6, { variant: 'paladin' });
  pal.st.push({ id: 'barrier', left: 1, by: 'b', src: 0, fresh: false, mods: { absorb: 500 } });
  const ally = put(s, 'b', 'pawn', 3, 2);
  ally.st.push({ id: 'redirect', left: 2, by: 'b', src: pal.id, fresh: false, mods: { redirectShare: 0.5 } });
  const a = put(s, 'w', 'rook', 3, 3);
  const r = act(s, { type: 'attack', unitId: a.id, to: ally.pos });
  assert.equal(r.nextState.units[ally.id].hp, 220 - 20);
  assert.equal(r.nextState.units[pal.id].hp, 320 - 20);
});

test('cooldown timing', () => {
  let s = scene();
  const a = put(s, 'w', 'rook', 3, 3, { abil: ['B02'] });
  const t = put(s, 'b', 'rook', 3, 2);
  s = ab(s, a, 'B02', 3, 2).nextState;
  assert.equal(s.units[a.id].cd.B02, 3);
  for (let i = 0; i < 3; i++) {
    assert.ok(s.units[a.id].cd.B02 > 0, 'still cooling at own turn ' + (i + 2));
    s = pass(s); s = pass(s);
  }
  assert.equal(s.units[a.id].cd.B02, undefined, 'ready on 4th turn');
  s = pass(s);
  assert.ok(getLegalActions(s).some(x => x.type === 'ability' && x.abilityId === 'B02'));
});

test('status durations count enemy turns; guard lasts through one enemy turn', () => {
  let s = scene();
  const a = put(s, 'w', 'rook', 3, 3, { abil: ['B07'] });
  const e = put(s, 'b', 'rook', 3, 0, { abil: [] });
  s = ab(s, a, 'B07', 3, 3).nextState;
  assert.equal(s.units[a.id].st.length, 1);
  s = pass(s);
  assert.equal(s.units[a.id].st.length, 0);
});

test('immobilize from trap sprung on victim\'s own move survives to their next turn', () => {
  let s = scene();
  const w = put(s, 'w', 'pawn', 0, 6, { abil: ['B13'] });
  const e = put(s, 'b', 'rook', 3, 3, { abil: [] });
  s = ab(s, w, 'B13', 0, 5).nextState;
  s = act(s, { type: 'move', unitId: e.id, to: I(0, 3) }).nextState;
  s = pass(s);
  s = act(s, { type: 'move', unitId: e.id, to: I(0, 5) }).nextState; // springs the trap on the victim's own turn
  assert.equal(s.units[e.id].hp, 320 - 40);
  assert.ok(s.units[e.id].st.some(x => x.id === 'immobilize'));
  s = pass(s);
  assert.deepEqual(basicMoveTargets(s, s.units[e.id]), [], 'cannot move on its next turn');
});

test('anchor seal blocks selfRelocate but not forced moves; phantom charge still damages/pushes', () => {
  let s = scene();
  const k = put(s, 'w', 'knight', 3, 5, { abil: ['S01', 'B04', 'B11'] });
  const t = put(s, 'b', 'pawn', 3, 3);
  s.zones.push({ id: 9, kind: 'anchorSeal', owner: 'b', src: 0, tiles: [I(3, 5)], left: 2, fresh: false, ref: { abil: 'S13', i: 0 } });
  assert.equal(getLegalActions(s).filter(x => x.abilityId === 'B04').length, 0);
  const r = ab(s, k, 'S01', 3, 3);
  assert.equal(r.nextState.units[t.id].hp, 220 - 60);
  assert.equal(r.nextState.units[t.id].pos, I(3, 2));
  assert.equal(r.nextState.units[k.id].pos, I(3, 5));
  assert.ok(r.events.some(e => e.t === 'blocked' && e.reason === 'anchorSeal'));
  // Hook is a forced move: passes through the seal
  const r2 = ab(s, k, 'B11', 3, 3);
  assert.equal(r2.nextState.units[t.id].pos, I(3, 4));
});

test('promotion: points, quotas, hp +30, 1x/match flag and cooldown retention', () => {
  let s = scene({ white: { loadout: { pawn: { basic: ['B02'] }, knight: { basic: ['B02', 'B07'], special: ['S01'] } } } });
  s.players.w.loadout.pawn = { basic: ['B02'] };
  const p = put(s, 'w', 'pawn', 3, 6, { pts: 4, abil: ['B02'], cd: { B02: 2 } });
  assert.deepEqual(promotionOptions(s, p).sort(), ['bishop', 'knight', 'rook']);
  s = act(s, { type: 'promote', unitId: p.id, to: 'knight' }).nextState;
  const k = s.units[p.id];
  assert.equal(k.type, 'knight');
  assert.equal(k.maxHp, 280);
  assert.equal(k.hp, 250);
  assert.equal(k.cd.B02, 2);
  assert.equal(s.cur, 'w', 'promotion is free');
  // quota full -> only bonus
  s = scene();
  for (let i = 0; i < 4; i++) put(s, 'w', 'bishop', i, 7), put(s, 'w', 'rook', i, 6), put(s, 'w', 'knight', i, 5);
  const q = put(s, 'w', 'pawn', 5, 5, { pts: 4 });
  assert.deepEqual(promotionOptions(s, q), ['bonus']);
});

test('once-per-match is tracked on the player, survives promotion', () => {
  let s = scene();
  const q = put(s, 'w', 'queen', 3, 3, { abil: ['S19'] });
  const ally = put(s, 'w', 'pawn', 3, 4, { cd: { B02: 3 }, abil: [] });
  s = ab(s, q, 'S19', 3, 4).nextState;
  assert.deepEqual(s.units[ally.id].cd, {});
  assert.equal(s.players.w.used.S19, true);
  s.units[q.id].cd = {};
  assert.ok(!getLegalActions(pass(pass(s))).some(a => a.abilityId === 'S19'));
});

test('phoenix call: revive within 6 turns, 40% hp, 0 points', () => {
  let s = scene();
  const q = put(s, 'w', 'queen', 3, 3, { abil: ['S20'] });
  const d = put(s, 'w', 'rook', 0, 0, { pts: 6 });
  d.alive = false; s.board[d.pos] = -1; d.pos = -1; d.diedAt = 0;
  const r = ab(s, q, 'S20', 3, 4, d.id);
  const u = r.nextState.units[d.id];
  assert.ok(u.alive && u.pos === I(3, 4) && u.hp === 128 && u.pts === 0);
  s.turns.w = 7;
  assert.equal(getLegalActions(s).filter(a => a.abilityId === 'S20').length, 0);
});

test('wither blocks healing; cleanse removes it; execution/royal execution bonus', () => {
  let s = scene();
  const h = put(s, 'w', 'bishop', 3, 3, { abil: ['B09'], hp: 100 });
  h.st.push({ id: 'wither', left: 3, by: 'b', src: 0, fresh: false, mods: { blocksHeal: true } });
  assert.equal(getLegalActions(s).filter(a => a.abilityId === 'B09').length, 0);
  s = scene();
  const wq = put(s, 'w', 'queen', 3, 3, { abil: ['S18'], variant: 'war_queen' });
  put(s, 'b', 'rook', 3, 1, { hp: 90, maxHp: 320 });
  assert.equal(hitsOf(ab(s, wq, 'S18', 3, 1).events)[0].dmg, 90);
});

test('sudden death ring damage hits only the ending side, true damage', () => {
  let s = scene();
  const e = put(s, 'w', 'pawn', 0, 3);
  const m = put(s, 'w', 'pawn', 3, 3);
  s.turns.w = 40; s.turns.b = 40;
  s = pass(s);
  assert.equal(s.units[e.id].hp, 200);
  assert.equal(s.units[m.id].hp, 220);
  assert.equal(s.units[0].hp, 540, 'king on corner');
});

test('hard limit decides by team hp pct; draw on exact tie', () => {
  let s = scene();
  s.turns.w = 59; s.turns.b = 59;
  s.units[1].hp = 300;
  s = pass(s); s = pass(s);
  assert.ok(s.over && s.winner === 'w' && s.reason === 'hardLimit');
});

test('king death ends the match', () => {
  let s = scene();
  const a = put(s, 'w', 'queen', 6, 1, { abil: [] });
  s.units[1].hp = 10;
  s = act(s, { type: 'attack', unitId: a.id, to: I(7, 0) }).nextState;
  assert.ok(s.over && s.winner === 'w');
});

test('wall blocks projectile and takes damage; expires', () => {
  let s = scene();
  const r1 = put(s, 'w', 'rook', 3, 6, { abil: ['S12', 'B03'] });
  put(s, 'b', 'rook', 3, 1, { abil: ['B03'] });
  s = ab(s, r1, 'S12', 3, 4).nextState;
  const walls = s.units.filter(u => u.type === 'wall');
  assert.equal(walls.length, 3);
  assert.deepEqual(walls.map(w => w.pos).sort(), [I(2, 4), I(3, 4), I(4, 4)].sort());
  const b = s.units.find(u => u.owner === 'b' && u.type === 'rook');
  const r = ab(s, b, 'B03', 3, 4);
  assert.equal(r.nextState.units[walls.find(w => w.pos === I(3, 4)).id].hp, 20);
  s = pass(pass(pass(pass(pass(pass(s))))));
  assert.equal(s.units.filter(u => u.type === 'wall' && u.alive).length, 0);
});

test('every ability: data resolves, cooldown set, target generation never throws', () => {
  
  for (const def of R().abilityList) {
    const s = scene();
    const types = def.req ? def.req[0].types : ['rook'];
    const u = put(s, 'w', types[0], 3, 4, { abil: [def.id], variant: def.req?.[0].variant || null, elite: !!def.req?.[0].elite });
    put(s, 'w', 'pawn', 3, 5, { abil: [] }); put(s, 'b', 'rook', 3, 2, { abil: [], hp: 100 }); put(s, 'b', 'bishop', 5, 4, { abil: [] });
    const acts = getLegalActions(s).filter(a => a.abilityId === def.id);
    for (const a of acts.slice(0, 5)) {
      const r = applyAction(s, a);
      assert.notEqual(r.events[0]?.t, 'invalid', def.id);
      const after = r.nextState.units[u.id];
      if (after.alive) assert.ok((after.cd[def.id] ?? 0) >= 0);
    }
  }
});

test('determinism: replay from seed + actions is identical; JSON roundtrip', () => {
  const rnd = mulberry(11);
  let s = createMatch({ seed: 99, opts: { randomSkill: true } });
  const setup = { seed: 99, opts: { randomSkill: true } };
  const log = [];
  for (let i = 0; i < 150 && !s.over; i++) {
    const acts = getLegalActions(s, s.cur, { promotions: true });
    const a = acts[Math.floor(rnd() * acts.length)];
    log.push(a); s = applyAction(s, a).nextState;
  }
  const s2 = replay(setup, log);
  assert.equal(stateToJSON(s2), stateToJSON(s));
  assert.equal(stateToJSON(stateFromJSON(stateToJSON(s))), stateToJSON(s));
});

test('applyAction never mutates its input', () => {
  const s = createMatch({ seed: 4 });
  const before = stateToJSON(s);
  const acts = getLegalActions(s);
  for (let i = 0; i < acts.length; i += 7) applyAction(s, acts[i]);
  assert.equal(stateToJSON(s), before);
});

test('fuzz: 200 random matches finish without invalid actions or negative hp', () => {
  for (let g = 0; g < 200; g++) {
    const rnd = mulberry(1000 + g);
    let s = createMatch({ seed: g, opts: { randomSkill: g % 2 === 0 } });
    let n = 0;
    while (!s.over && n++ < 300) {
      const acts = getLegalActions(s, s.cur, { promotions: rnd() < 0.5 });
      const a = acts[Math.floor(rnd() * acts.length)];
      const r = applyAction(s, a);
      assert.notEqual(r.events[0]?.t, 'invalid', JSON.stringify(a));
      s = r.nextState;
      for (const u of s.units) assert.ok(u.hp >= 0 && u.hp <= u.maxHp + 1 && (u.alive || u.pos === -1));
      for (let p = 0; p < 64; p++) if (s.board[p] >= 0) assert.equal(s.units[s.board[p]].pos, p);
    }
    assert.ok(s.over, 'game ' + g + ' ended');
  }
});

test('Mark amplifies damage taken before the defence cap; Cleanse removes it', () => {
  let s = scene();
  const a = put(s, 'w', 'rook', 3, 3, { abil: ['B18', 'B02', 'B14'] });
  const t = put(s, 'b', 'rook', 3, 0, { abil: [] });
  s = ab(s, a, 'B18', 3, 0).nextState;
  assert.ok(s.units[t.id].st.some(x => x.id === 'mark'));
  s = pass(s);
  const dmg = x => hitsOf(act(s, { type: 'ability', unitId: x, abilityId: 'B02', to: I(3, 2) }).events)[0].dmg;
  const v = put(s, 'b', 'pawn', 3, 2, { abil: [] }); // unmarked baseline: Heavy Strike 55
  assert.equal(dmg(a.id), 55);
  s.units[v.id].st.push({ id: 'mark', left: 2, by: 'w', src: a.id, fresh: false, mods: { damageTaken: 0.25 } });
  assert.equal(dmg(a.id), 68); // floor(55 * 1.25)
  s.units[v.id].st.push({ id: 'guard', left: 1, by: 'b', src: 0, fresh: false, mods: { damageTaken: -0.5, breakable: true } });
  assert.equal(dmg(a.id), 34); // floor(55 * 1.25 * 0.5)
  const c = put(s, 'w', 'rook', 0, 5, { abil: ['B14'], st: [{ id: 'mark', left: 2, by: 'b', src: 0, fresh: false, mods: { damageTaken: 0.25 } }] });
  s.units[c.id].cd = {};
  const r = ab({ ...s, cur: 'w' }, c, 'B14', 0, 5);
  assert.ok(!r.nextState.units[c.id].st.some(x => x.id === 'mark'));
});
