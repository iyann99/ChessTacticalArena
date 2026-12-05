// Compare pacing variants WITHOUT touching shipped data: each variant mutates an in-memory copy of the ruleset.
// node tools/tempo.js [gamesPerVariant] [level] [msBudget]
import { loadBundle } from './load-data.js';
import { initRules } from '../src/core/rules.js';
import { playMatch } from './sim.js';

const [games = 12, level = 25, budget = 80] = process.argv.slice(2).map(Number);
const VARIANTS = [
  { name: 'baseline' },
  { name: 'SD@25', sd: 25 },
  { name: 'SD@25 interval 3', sd: 25, sdInt: 3 },
  { name: 'SD@30 interval 3', sd: 30, sdInt: 3 },
  { name: 'king x0.7 + SD@25', kingHp: 0.7, sd: 25 },
  { name: 'king x0.7 + SD@25 + dmg1.3', kingHp: 0.7, sd: 25, dmg: 1.3 },
];

function build(v) {
  const b = loadBundle();
  if (v.dmg) {
    for (const p of Object.values(b.units.pieces)) p.dmg = Math.round(p.dmg * v.dmg);
    const scale = e => { if (e.op === 'damage') { e.value = Math.round(e.value * v.dmg); for (const c of e.conditional || []) if (c.set) c.set = Math.round(c.set * v.dmg); } };
    for (const a of b.abilities.abilities) { a.effects.forEach(scale); for (const e of a.effects) if (e.zone?.effects) e.zone.effects.forEach(scale); }
  }
  if (v.hp) for (const p of Object.values(b.units.pieces)) p.hp = Math.round(p.hp * v.hp);
  if (v.aiOld) { b.config.ai.weights.aggression = 0; b.config.ai.weights.passPenalty = 0; }
  if (v.kingVal) b.units.pieces.king.value = v.kingVal;
  if (v.kingHp) b.units.pieces.king.hp = Math.round(b.units.pieces.king.hp * v.kingHp);
  if (v.sd) b.config.suddenDeath.after = v.sd;
  if (v.sdInt) b.config.suddenDeath.interval = v.sdInt;
  if (v.killPts) b.units.points.lastHit = v.killPts;
  return b;
}

console.log('variant'.padEnd(26), 'avgTurns  kingKill%  kills/match  median  HL-fewerKills  HL-lowerKingHP  HL-narrow(<10%)');
for (const v of VARIANTS) {
  initRules(build(v));
  const turns = [], kills = []; let kk = 0, hl = 0, fk = 0, lk = 0, nr = 0;
  for (let g = 0; g < games; g++) {
    const r = playMatch({ seed: g + 1, lvW: level, lvB: level, budget });
    turns.push(r.turns); kills.push(r.kills); if (r.kingKill) kk++; if (r.hl) { hl++; if (r.hlFewerKills) fk++; if (r.hlLowerKing) lk++; if (r.hlNarrow) nr++; }
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const med = [...turns].sort((a, b) => a - b)[Math.floor(turns.length / 2)];
  console.log(v.name.padEnd(26), avg(turns).toFixed(1).padStart(8), String(Math.round(kk / games * 100)).padStart(9), avg(kills).toFixed(1).padStart(12), String(med).padStart(8), `${fk}/${hl}`.padStart(13), `${lk}/${hl}`.padStart(15), `${nr}/${hl}`.padStart(16));
}
