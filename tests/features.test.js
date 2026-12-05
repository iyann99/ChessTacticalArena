import test from 'node:test';
import assert from 'node:assert/strict';
import { scene, put, act, idx, pass } from './helpers.js';
import { readData } from '../tools/load-data.js';
import { getLegalActions, applyAction, endgameInfo, suddenDeathRings, createMatch, R } from '../src/core/index.js';
import { cloneState } from '../src/core/state.js';
import { analyzeMove, adviseMove } from '../src/ai/analysis.js';
import { lessons, steps, tutorialBase } from '../src/ui/tutorial.js';
import * as Missions from '../src/ui/missions.js';
import { summarize } from '../src/ui/summary.js';
import { mulberry } from '../src/core/rng.js';

const I = (x, y) => idx(x, y), M = readData('missions.json');

test('tutorial + every tactics lesson is solvable and rejects the wrong move', () => {
  for (const [name, list] of [['basic', steps], ['tactics', lessons]]) {
    let s = tutorialBase(R().config.defaultPresets);
    list.forEach((st, i) => {
      s = cloneState(s); s.cur = 'w'; s.over = false; s.winner = null; st.setup(s);
      if (!st.expect) return;
      const legal = getLegalActions(s, 'w', { promotions: true });
      const good = legal.filter(a => st.expect(a, s)), bad = legal.filter(a => !st.expect(a, s));
      assert.ok(good.length >= 1, `${name} step ${i + 1} has a valid answer`);
      assert.ok(bad.length >= 1 || name === 'basic', `${name} step ${i + 1} has wrong answers`);
      if (name === 'tactics') { const ok = applyAction(s, good[0]); assert.notEqual(ok.events[0].t, 'invalid'); s = ok.nextState; }
    });
  }
});

test('tactics lesson 1: basic attack and Heavy Strike are rejected, Breaker accepted', () => {
  let s = tutorialBase(R().config.defaultPresets); s.cur = 'w'; lessons[0].setup(s);
  const ex = a => lessons[0].expect(a, s);
  assert.equal(ex({ type: 'attack', unitId: 0, to: I(3, 3), advance: false }), false);
  assert.equal(ex({ type: 'ability', unitId: 0, abilityId: 'B02', to: I(3, 3) }), false);
  assert.equal(ex({ type: 'ability', unitId: 0, abilityId: 'B12', to: I(3, 3) }), true);
});

test('tactics lesson 4: only leaving the hazard rings avoids damage', () => {
  let s = tutorialBase(R().config.defaultPresets); s.cur = 'w'; lessons[3].setup(s);
  assert.equal(lessons[3].expect({ type: 'pass' }, s), false);
  const good = getLegalActions(s).filter(a => lessons[3].expect(a, s));
  assert.ok(good.length > 0 && good.every(a => a.type === 'move' && a.unitId === 1));
});

test('Sudden Death overlay: ahead=1 matches the damage that actually lands this turn', () => {
  const s = scene(); s.opts.suddenDeath = true; s.turns.w = 40;
  assert.equal(suddenDeathRings(s, 'w'), -1);       // nothing yet from completed turns
  assert.equal(suddenDeathRings(s, 'w', 1), 0);     // but ring 0 hits at the end of THIS turn
  const u = put(s, 'w', 'pawn', 0, 3, { abil: [] });
  assert.equal(pass(s).units[u.id].hp, u.maxHp - 20);
  s.turns.w = 38; assert.equal(suddenDeathRings(s, 'w', 3), 0, 'warning ring appears 2 turns out');
});

test('endgameInfo reports HP lead and distance to Sudden Death / limit', () => {
  const s = createMatch({ seed: 1 });
  let e = endgameInfo(s); assert.deepEqual([e.pct.w, e.pct.b, e.toSD, e.toLimit], [1, 1, 40, 60]);
  s.units[16].hp = 0; s.units[16].alive = false; s.turns.w = s.turns.b = 10;
  e = endgameInfo(s); assert.ok(e.pct.b < e.pct.w); assert.equal(e.toSD, 30); assert.equal(e.toLimit, 50);
});

test('move analysis: kills get the tactical mark, never an error mark; forced moves are skipped', () => {
  const s = scene();
  const a = put(s, 'w', 'queen', 3, 4, { abil: [] }); put(s, 'b', 'rook', 3, 3, { abil: [], hp: 30 });
  put(s, 'w', 'pawn', 0, 6, { abil: [] }); put(s, 'b', 'pawn', 6, 1, { abil: [] });
  const r = analyzeMove(s, { type: 'attack', unitId: a.id, to: I(3, 3), advance: false });
  assert.ok(r.marks.includes('⚔') && r.kills === 1);
  assert.ok(!r.marks.some(m => ['?!', '?', '??'].includes(m)));
  const dumb = analyzeMove(s, { type: 'pass' });
  assert.ok(dumb.loss > r.loss, 'passing up a free kill scores worse');
  assert.equal(analyzeMove(s, { type: 'promote', unitId: a.id, to: 'x' }), null);
});

test('tip explains a kill when one is available', () => {
  const s = scene();
  const a = put(s, 'w', 'queen', 3, 4, { abil: [] }); const v = put(s, 'b', 'rook', 3, 3, { abil: [], hp: 30 });
  put(s, 'w', 'pawn', 0, 6, { abil: [] });
  const f = adviseMove(s);
  assert.equal(f.reason, 'kill'); assert.equal(f.params.target, v.id);
});

test('daily missions: deterministic, 3 distinct categories, mixed difficulty, one reroll', () => {
  const a = Missions.pickDaily(M, '2026-11-29'), b = Missions.pickDaily(M, '2026-11-29');
  assert.deepEqual(a, b); assert.equal(a.length, 3);
  const defs = a.map(id => M.pool.find(m => m.id === id));
  assert.equal(new Set(defs.map(d => d.cat)).size, 3);
  assert.deepEqual(defs.map(d => d.diff).sort(), [1, 2, 3]);
  const next = Missions.pickDaily(M, '2026-11-30', a);
  assert.ok(next.every(id => !a.includes(id)), 'no repeats from the previous day');
});

test('missions: progress kinds, cond matching, points awarded once, rank thresholds', () => {
  const Ms = { points: 0, special: { progress: {}, done: {} }, daily: { date: 'x', ids: ['d_win', 'd_kills', 'd_hit'], progress: {}, done: {}, rerolled: 0 }, history: 0 };
  const sum = { won: true, kills: 4, maxHit: 95, mode: 'campaign', level: 3, turns: 30, lost: 2, lostQueen: 0, kingMinFrac: 0.8, randomSkill: false, distinctAbilities: 2, healed: 0, barrierBreaks: 1 };
  let done = Missions.apply(M, Ms, sum);
  assert.deepEqual(done.map(m => m.id).sort(), ['d_hit', 'd_win']);
  assert.equal(Ms.daily.progress.d_kills, 4);
  done = Missions.apply(M, Ms, { ...sum, kills: 3 });
  assert.deepEqual(done.map(m => m.id), ['d_kills']);              // 4+3 >= 6
  const pts = Ms.points; Missions.apply(M, Ms, { ...sum, barrierBreaks: 0 }); assert.equal(Ms.points, pts, 'no double award');
  assert.equal(Missions.rank(M, 0).cur.en, 'Recruit'); assert.equal(Missions.rank(M, 130).cur.en, 'Knight');
  assert.equal(Missions.condOk({ level: { min: 5 }, mode: ['campaign'] }, { level: 4, mode: 'campaign' }), false);
});

test('summarize: stats from a deterministic replay match what the engine did', () => {
  const setup = { seed: 11 }, rnd = mulberry(5); let s = createMatch(setup); const acts = [];
  for (let i = 0; i < 80 && !s.over; i++) { const l = getLegalActions(s); const a = l[Math.floor(rnd() * l.length)]; acts.push(a); s = applyAction(s, a).nextState; }
  const S = summarize(setup, acts, { mode: 'custom', level: 5 });
  assert.equal(S.turns, s.turns.w); assert.equal(S.lost, s.units.filter(u => u.owner === 'w' && !u.alive && u.type !== 'wall').length);
  assert.ok(S.kingMinFrac <= 1 && S.kingMinFrac >= 0);
  assert.equal(S.abilityUses >= S.specialUses, true);
});
