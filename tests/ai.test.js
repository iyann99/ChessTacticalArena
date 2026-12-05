import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.js';
import { readData } from '../tools/load-data.js';
import { createMatch, getLegalActions, applyAction, validateLoadout } from '../src/core/index.js';
import { chooseAction, botTurn } from '../src/ai/bot.js';
import { pickLoadout } from '../src/ai/loadoutPicker.js';
import { mulberry } from '../src/core/rng.js';

const levels = readData('levels.json').levels;

test('bot always returns a legal action and is deterministic', () => {
  for (const L of [1, 15, 35, 50]) {
    const s = createMatch({ seed: 7 });
    const p = { ...levels[L - 1].ai, timeBudgetMs: 10000 };
    const a = chooseAction(s, { ...p, depth: Math.min(p.depth, 2) });
    const b = chooseAction(s, { ...p, depth: Math.min(p.depth, 2) });
    assert.deepEqual(a.action, b.action);
    const key = JSON.stringify(a.action);
    assert.ok(getLegalActions(s).some(x => JSON.stringify(x) === key), 'level ' + L);
  }
});

test('generated loadouts are valid for every picker', () => {
  const rnd = mulberry(3), player = pickLoadout('random', rnd);
  for (const kind of ['random', 'roleAware', 'counterPick']) {
    for (let i = 0; i < 30; i++) assert.deepEqual(validateLoadout(pickLoadout(kind, rnd, player, 1)), [], kind);
  }
});

test('bot promotes for free before acting', () => {
  const s = createMatch({ seed: 2 });
  s.units[8].pts = 4;
  const r = botTurn(s, { ...levels[0].ai, timeBudgetMs: 50 });
  assert.equal(r.promos.length, 1);
  assert.notEqual(applyAction(applyAction(s, r.promos[0]).nextState, r.action).events[0].t, 'invalid');
});

test('stronger level beats weaker level over a short series', async () => {
  const { playMatch } = await import('../tools/sim.js');
  let wins = 0;
  for (let g = 0; g < 4; g++) {
    const r = playMatch({ seed: g + 1, lvW: g % 2 ? 5 : 35, lvB: g % 2 ? 35 : 5, budget: 60 });
    if (r.winner === (g % 2 ? 'b' : 'w')) wins++;
  }
  assert.ok(wins >= 3, 'strong bot won ' + wins + '/4');
});
