// Distribution of eval loss for random vs bot moves -> sanity-check the mark thresholds.
import { boot, readData } from './load-data.js';
import { createMatch, applyAction, getLegalActions } from '../src/core/index.js';
import { analyzeMove, rankActions, THRESH } from '../src/ai/analysis.js';
import { botTurn } from '../src/ai/bot.js';
import { mulberry } from '../src/core/rng.js';
boot();
const lv = readData('levels.json').levels;
const rnd = mulberry(7), tally = (arr) => { const c = {}; for (const m of arr) c[m] = (c[m] || 0) + 1; return c; };
const randMarks = [], botMarks = [], t0 = Date.now(); let n = 0;
for (let g = 0; g < 6; g++) {
  let s = createMatch({ seed: g + 1 });
  for (let ply = 0; ply < 70 && !s.over; ply++) {
    // alternate: analyse a RANDOM legal move and the BOT's move from the same position
    const legal = getLegalActions(s);
    if (ply > 4 && ply % 3 === 0) {
      const ra = legal[Math.floor(rnd() * legal.length)], r1 = analyzeMove(s, ra);
      const ba = botTurn(s, { ...lv[24].ai, timeBudgetMs: 60 }).action, r2 = analyzeMove(s, ba);
      if (r1) randMarks.push(r1.marks.filter(m => m !== '⚔')[0] || '·');
      if (r2) botMarks.push(r2.marks.filter(m => m !== '⚔')[0] || '·');
      n++;
    }
    const a = botTurn(s, { ...lv[10].ai, timeBudgetMs: 40 }).action;
    s = applyAction(s, a, { trusted: true }).nextState;
  }
}
console.log('positions', n, 'secs', ((Date.now() - t0) / 1000).toFixed(1), 'thresholds', JSON.stringify(THRESH));
console.log('random moves:', JSON.stringify(tally(randMarks)));
console.log('bot(L25) moves:', JSON.stringify(tally(botMarks)));
