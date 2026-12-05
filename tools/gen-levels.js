// Generates src/data/levels.json from the GDD 6.4 curve. Hand-edit the output freely afterwards.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readData } from './load-data.js';

const names = readData('names.json').entries;
const lerp = (pts, x) => {
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};
const round = (n, d = 2) => +n.toFixed(d);
const personas = ['cheerful', 'calm', 'shy', 'arrogant'];
const avatarPersona = { 1: 'cheerful', 2: 'calm', 3: 'shy', 4: 'arrogant', 5: 'arrogant', 6: 'calm', 7: 'cheerful', 8: 'shy', 9: 'calm', 10: 'arrogant' };

const levels = [];
for (let L = 1; L <= 50; L++) {
  const t = (L - 1) / 49;
  const boss = L % 10 === 0;
  const depth = L <= 14 ? 1 : L <= 32 ? 2 : L <= 45 ? 3 : 4;
  const avatar = L === 50 ? 10 : boss ? [5, 6, 8, 9][(L / 10 - 1) % 4] : ((L * 7) % 9) + 1;
  const e = names[(L * 37) % names.length];
  levels.push({
    id: L,
    world: Math.ceil(L / 10),
    boss,
    name: `${e.name} ${e.title}`,
    avatar,
    persona: avatarPersona[avatar] || personas[L % 4],
    ai: {
      depth,
      topK: Math.round(lerp([[1, 4], [10, 5], [25, 7], [40, 10], [50, 12]], L)),
      blunder: round(0.45 * Math.pow(1 - t, 1.6)),
      temperature: Math.max(0.05, round(1.2 * Math.pow(1 - t, 2))),
      abilityPolicy: L <= 10 ? 'random' : L <= 30 ? 'heuristic' : 'counterAware',
      abilityRate: round(0.25 + 0.75 * t),
      counterAware: round(L < 31 ? 0 : lerp([[31, 0], [40, 0.6], [50, 1]], L)),
      loadout: L <= 10 ? 'random' : L <= 30 ? 'roleAware' : 'counterPick',
      thinkMs: [Math.round(500 + L * 4), Math.round(900 + L * 8)],
      timeBudgetMs: Math.min(2500, 150 + L * 45),
    },
    modifiers: { botHpMult: L === 50 ? 1.1 : boss ? 1.05 : 1.0 },
    stars: { two: 'kingHpOver50', three: 'turnsMax35_lossMax6' },
  });
}
const out = join(dirname(fileURLToPath(import.meta.url)), '../src/data/levels.json');
writeFileSync(out, JSON.stringify({ levels }, null, 1));
console.log('levels:', levels.length);
