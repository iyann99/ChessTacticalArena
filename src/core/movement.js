import { xy, idx, inB, cheb, DIRS8, DIRS4, DIRSD, fwd, other } from './state.js';
import { hasMod, minMod } from './statuses.js';

const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
export const KNIGHT_OFFSETS = KN;

export function dirsFor(shape) {
  return shape === 'ray4' ? DIRS4 : shape === 'rayDiag' ? DIRSD : DIRS8;
}
export function step(p, d, n = 1) {
  const x = (p & 7) + d[0] * n, y = (p >> 3) + d[1] * n;
  return inB(x, y) ? idx(x, y) : -1;
}
export const sliderDirs = type => (type === 'bishop' ? DIRSD : type === 'rook' ? DIRS4 : DIRS8);

// Smoke Veil: single-target attacks are only legal from within maxTargetRange.
export function targetable(attacker, target) {
  const m = minMod(target, 'maxTargetRange');
  return m === Infinity || cheb(attacker.pos, target.pos) <= m;
}

export function basicMoveTargets(s, u) {
  if (!u.alive || hasMod(u, 'blocksMove')) return [];
  const out = [], b = s.board;
  if (u.type === 'pawn') {
    const f = fwd(u.owner), [x, y] = xy(u.pos);
    const startY = u.owner === 'w' ? 6 : 1;
    for (const [dx, dy] of [[0, f], [1, 0], [-1, 0]]) {
      if (inB(x + dx, y + dy) && b[idx(x + dx, y + dy)] < 0) out.push(idx(x + dx, y + dy));
    }
    if (y === startY && b[idx(x, y + f)] < 0 && b[idx(x, y + 2 * f)] < 0) out.push(idx(x, y + 2 * f));
  } else if (u.type === 'knight') {
    const [x, y] = xy(u.pos);
    for (const [dx, dy] of KN) if (inB(x + dx, y + dy) && b[idx(x + dx, y + dy)] < 0) out.push(idx(x + dx, y + dy));
  } else {
    const range = u.type === 'king' ? 1 : 7;
    const dirs = u.type === 'king' ? DIRS8 : sliderDirs(u.type);
    for (const d of dirs) {
      for (let n = 1; n <= range; n++) {
        const p = step(u.pos, d, n);
        if (p < 0 || b[p] >= 0) break;
        out.push(p);
      }
    }
  }
  const cap = minMod(u, 'maxMove');
  return cap === Infinity ? out : out.filter(p => cheb(u.pos, p) <= cap);
}

export function basicAttackTargets(s, u) {
  if (!u.alive) return [];
  const out = [], b = s.board;
  const push = p => {
    if (p < 0 || b[p] < 0) return;
    const t = s.units[b[p]];
    if (t.owner !== u.owner && targetable(u, t)) out.push(p);
  };
  const [x, y] = xy(u.pos);
  if (u.type === 'pawn') {
    const f = fwd(u.owner);
    for (const dx of [0, 1, -1]) if (inB(x + dx, y + f)) push(idx(x + dx, y + f));
  } else if (u.type === 'knight') {
    for (const [dx, dy] of KN) if (inB(x + dx, y + dy)) push(idx(x + dx, y + dy));
  } else if (u.type === 'king') {
    for (const [dx, dy] of DIRS8) if (inB(x + dx, y + dy)) push(idx(x + dx, y + dy));
  } else {
    for (const d of sliderDirs(u.type)) {
      for (let n = 1; n <= 7; n++) {
        const p = step(u.pos, d, n);
        if (p < 0) break;
        if (b[p] >= 0) { push(p); break; }
      }
    }
  }
  return out;
}

export function tilesInSquare(center, radius) {
  const [cx, cy] = xy(center), out = [];
  for (let y = cy - radius; y <= cy + radius; y++)
    for (let x = cx - radius; x <= cx + radius; x++) if (inB(x, y)) out.push(idx(x, y));
  return out;
}
export const ringOf = p => { const [x, y] = xy(p); return Math.min(x, y, 7 - x, 7 - y); };
export { other };
