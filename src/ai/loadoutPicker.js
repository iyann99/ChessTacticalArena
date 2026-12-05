import { R, meetsReq } from '../core/rules.js';

const TYPES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const maxSlots = type => {
  const s = R().units.slots;
  return type === 'pawn' ? s.pawn : type === 'queen' ? s.queen : type === 'king' ? s.king : s.elite;
};
const pickN = (arr, n, rnd) => {
  const a = arr.slice(), out = [];
  while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]);
  return out;
};
const pool = (type, cat) => R().abilityList.filter(d => d.category === cat && (cat === 'basic' || meetsReq(d, { type, variant: null, elite: type !== 'pawn' })));

export function randomLoadout(rnd) {
  const lo = {};
  for (const t of TYPES) {
    const [nb, ns] = maxSlots(t);
    lo[t] = { basic: pickN(pool(t, 'basic'), nb, rnd).map(d => d.id), special: pickN(pool(t, 'special'), ns, rnd).map(d => d.id) };
  }
  return lo;
}

export function roleAwareLoadout(rnd) {
  const presets = Object.values(R().config.defaultPresets);
  const base = JSON.parse(JSON.stringify(presets[Math.floor(rnd() * presets.length)]));
  for (const ty of TYPES) { base[ty] ||= {}; base[ty].basic ||= []; base[ty].special ||= []; } // presets may omit empty slot lists
  for (const t of TYPES) {
    if (rnd() < 0.3) {
      const alt = pickN(pool(t, 'basic'), 1, rnd)[0];
      if (alt && !base[t].basic.includes(alt.id)) base[t].basic[base[t].basic.length - 1] = alt.id;
    }
  }
  return base;
}

// What the player's loadout threatens -> candidate counters, in priority order.
function counterWishlist(lo) {
  const ids = new Set(Object.values(lo).flatMap(e => [...(e.basic || []), ...(e.special || [])]));
  const has = f => [...ids].some(id => f(R().abilities[id]));
  const w = [];
  if (has(d => d.tags.includes('projectile'))) w.push('B16', 'B10', 'B17');
  if (has(d => d.tags.includes('defense'))) w.push('B12');
  if (has(d => d.tags.includes('movement'))) w.push('S13', 'B13');
  if (has(d => d.tags.includes('heal'))) w.push('B15');
  if (has(d => d.category === 'special')) w.push('S21');
  if (has(d => d.tags.includes('aoe'))) w.push('B08');
  return w;
}

// Caps replaced slots at 60% * strength so the bot never "reads" the whole build.
export function counterPickLoadout(rnd, playerLoadout, strength = 1) {
  const lo = roleAwareLoadout(rnd);
  const wish = counterWishlist(playerLoadout);
  let total = 0;
  for (const t of TYPES) total += lo[t].basic.length + lo[t].special.length;
  let budget = Math.floor(total * 0.6 * strength);
  for (const id of wish) {
    if (budget <= 0) break;
    const def = R().abilities[id];
    const order = TYPES.slice().sort(() => rnd() - 0.5);
    for (const t of order) {
      const slot = def.category === 'basic' ? 'basic' : 'special';
      if (lo[t][slot].includes(id)) break;
      if (!meetsReq(def, { type: t, variant: null, elite: t !== 'pawn' }) || !lo[t][slot].length) continue;
      if (t === 'pawn' && slot === 'special') continue;
      lo[t][slot][lo[t][slot].length - 1] = id;
      budget--;
      break;
    }
  }
  return lo;
}

export function pickLoadout(kind, rnd, playerLoadout, strength) {
  if (kind === 'random') return randomLoadout(rnd);
  if (kind === 'counterPick' && playerLoadout) return counterPickLoadout(rnd, playerLoadout, strength);
  return roleAwareLoadout(rnd);
}
