// Headless balance simulation: node tools/sim.js [games] [levelA] [levelB] [msBudget]
import { boot, readData } from './load-data.js';
import { createMatch, applyAction, getLegalActions } from '../src/core/index.js';
import { botTurn } from '../src/ai/bot.js';
import { pickLoadout } from '../src/ai/loadoutPicker.js';
import { mulberry } from '../src/core/rng.js';
import { fileURLToPath } from 'node:url';

boot();
const levels = readData('levels.json').levels;

export function playMatch({ seed, lvW, lvB, budget = 150, maxPlies = 260, randomSkill = false }) {
  const rnd = mulberry(seed * 7919 + 13);
  const aiW = levels[lvW - 1].ai, aiB = levels[lvB - 1].ai;
  const loW = pickLoadout(aiW.loadout, rnd), loB = pickLoadout(aiB.loadout, rnd, loW, aiB.counterAware);
  let s = createMatch({
    seed, white: { loadout: loW, hpMult: levels[lvW - 1].modifiers.botHpMult },
    black: { loadout: loB, hpMult: levels[lvB - 1].modifiers.botHpMult }, opts: { randomSkill },
  });
  const stats = { plies: 0, abilityUses: {}, kills: 0, killsBy: { w: 0, b: 0 } };
  while (!s.over && stats.plies < maxPlies) {
    const ai = s.cur === 'w' ? aiW : aiB;
    const { promos, action } = botTurn(s, ai, { timeBudgetMs: budget });
    for (const p of promos) s = applyAction(s, p, { trusted: true }).nextState;
    if (action.type === 'ability') stats.abilityUses[action.abilityId] = (stats.abilityUses[action.abilityId] || 0) + 1;
    const rr = applyAction(s, action, { trusted: true });
    s = rr.nextState; for (const e of rr.events) if (e.t === 'kill' && s.units[e.unit].type !== 'wall') { stats.kills++; if (e.src >= 0) stats.killsBy[s.units[e.src].owner]++; }
    stats.plies++;
  }
  const hp = side => { let a = 0, m = 0; for (const u of s.units) if (u.owner === side && u.type !== 'wall') { m += u.maxHp; if (u.alive) a += u.hp; } return a / m; };
  const kg = side => { const k = s.units.find(u => u.type === 'king' && u.owner === side); return k.alive ? k.hp / k.maxHp : 0; };
  const hl = s.reason === 'hardLimit' && s.winner !== 'draw';
  const W = s.winner, Lo = W === 'w' ? 'b' : 'w';
  return { hl, hlFewerKills: hl && stats.killsBy[W] < stats.killsBy[Lo], hlLowerKing: hl && kg(W) < kg(Lo) - 0.001, hlNarrow: hl && Math.abs(hp('w') - hp('b')) < 0.1, winner: s.over ? s.winner : 'draw', reason: s.reason || 'plyCap', kingKill: s.reason === 'king', turns: Math.max(s.turns.w, s.turns.b), ...stats };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [games = 20, a = 1, b = 1, budget = 100] = process.argv.slice(2).map(Number);
  const res = { w: 0, b: 0, draw: 0 }, turns = [], uses = {};
  let sd = 0, t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const r = playMatch({ seed: g + 1, lvW: a, lvB: b, budget });
    res[r.winner]++; turns.push(r.turns); if (r.turns > 40) sd++;
    for (const [k, v] of Object.entries(r.abilityUses)) uses[k] = (uses[k] || 0) + v;
  }
  const avg = turns.reduce((x, y) => x + y, 0) / turns.length;
  console.log(JSON.stringify({ games, levelW: a, levelB: b, ...res, avgTurns: +avg.toFixed(1), pctPast40: +(sd / games).toFixed(2), secs: +((Date.now() - t0) / 1000).toFixed(1) }));
  console.log('top abilities', Object.entries(uses).sort((x, y) => y[1] - x[1]).slice(0, 8).map(e => e.join(':')).join(' '));
}
