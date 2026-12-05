// Imperfection layer: blunder (lower-half pick) then softmax over the remaining candidates.
export function pickFromRanked(ranked, p, rnd) {
  if (ranked.length === 1) return ranked[0].action;
  if (rnd() < p.blunder) {
    const lo = Math.ceil(ranked.length / 2);
    return ranked[lo + Math.floor(rnd() * (ranked.length - lo))].action;
  }
  const T = Math.max(0.05, p.temperature);
  const best = ranked[0].score;
  const w = ranked.map(r => Math.exp((r.score - best) / T));
  let x = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return ranked[i].action; }
  return ranked[0].action;
}
