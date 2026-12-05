import { R, slotsFor, meetsReq } from './rules.js';
import { rngNext, hashSeed } from './rng.js';

export const xy = p => [p & 7, p >> 3];
export const idx = (x, y) => y * 8 + x;
export const inB = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;
export const cheb = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
export const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export const DIRS4 = DIRS8.slice(0, 4);
export const DIRSD = DIRS8.slice(4);
export const other = s => (s === 'w' ? 'b' : 'w');
export const fwd = s => (s === 'w' ? -1 : 1);

/**
 * @typedef {Object} Unit
 * @property {number} id            index in state.units
 * @property {'w'|'b'} owner
 * @property {string} type          pawn|knight|bishop|rook|queen|king|wall
 * @property {boolean} elite
 * @property {string|null} variant  black_knight|paladin|frost_bishop|war_queen
 * @property {number} pos           y*8+x, -1 if dead
 * @property {number} hp @property {number} maxHp @property {boolean} alive
 * @property {number} pts           contribution points (cumulative)
 * @property {boolean} bonus        promotion right consumed for the fixed bonus
 * @property {Object<string,number>} cd   abilityId -> remaining owner turns
 * @property {string[]} abil
 * @property {Array<{id:string,left:number,by:'w'|'b',src:number,fresh:boolean,mods:Object}>} st
 * @property {Object<string,number>} dmg  damage received this life per source unit id
 * @property {number} diedAt        owner's completed-turn count at death
 *
 * @typedef {Object} State
 * @property {number} v @property {number} seed @property {number} rng
 * @property {'w'|'b'} cur
 * @property {{w:number,b:number}} turns   completed turns per side
 * @property {Unit[]} units @property {number[]} board  unit id or -1
 * @property {Array<Object>} zones
 * @property {{w:Object,b:Object}} players  loadout, variants, hpMult, used (1x/match, player-level)
 * @property {Object} opts @property {boolean} over @property {'w'|'b'|'draw'|null} winner
 *
 * @typedef {{type:'move',unitId:number,to:number}
 *  |{type:'attack',unitId:number,to:number,advance?:boolean}
 *  |{type:'ability',unitId:number,abilityId:string,to:number,extra?:number}
 *  |{type:'promote',unitId:number,to:string}
 *  |{type:'pass'}} Action
 */

export const SCHEMA_VERSION = 1;

export function cloneUnit(u) {
  return {
    ...u,
    cd: { ...u.cd },
    abil: u.abil.slice(),
    dmg: { ...u.dmg },
    st: u.st.map(s => ({ ...s, mods: { ...s.mods } })),
  };
}
// Hand-rolled clone: ~10x faster than structuredClone and keeps search nodes cheap.
export function cloneState(s) {
  return {
    ...s,
    turns: { ...s.turns },
    units: s.units.map(cloneUnit),
    board: s.board.slice(),
    zones: s.zones.map(z => ({ ...z, tiles: z.tiles.slice(), effects: z.effects })),
    players: {
      w: { ...s.players.w, used: { ...s.players.w.used } },
      b: { ...s.players.b, used: { ...s.players.b.used } },
    },
    opts: { ...s.opts },
  };
}

export const unitAt = (s, p) => { const i = s.board[p]; return i < 0 ? null : s.units[i]; };
export const isWall = u => u.type === 'wall';
export const livingUnits = (s, side) => s.units.filter(u => u.alive && u.type !== 'wall' && (!side || u.owner === side));

export function baseStats(type, elite, hpMult = 1) {
  const p = R().pieces[type];
  const e = R().units.elite;
  return {
    hp: Math.round((p.hp + (elite ? e.hp : 0)) * hpMult),
    dmg: p.dmg + (elite ? e.dmg : 0),
  };
}
export const unitDamage = u => baseStats(u.type, u.elite).dmg;

export function resolveAbilities(s, u) {
  const [nb, ns] = slotsFor(u);
  const { abilityList, abilities } = R();
  if (s.opts.randomSkill) {
    const rnd = () => rngNext(s);
    const pick = (pool, n) => {
      const a = pool.slice(), out = [];
      while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0].id);
      return out;
    };
    const basics = abilityList.filter(d => d.category === 'basic');
    const specials = abilityList.filter(d => d.category === 'special' && meetsReq(d, u));
    return [...pick(basics, nb), ...pick(specials, ns)];
  }
  const lo = s.players[u.owner].loadout[u.type] || {};
  const basic = (lo.basic || []).filter(id => abilities[id]).slice(0, nb);
  const special = (lo.special || []).filter(id => abilities[id] && meetsReq(abilities[id], u)).slice(0, ns);
  return [...basic, ...special];
}

export function makeUnit(s, owner, type, pos) {
  const hpMult = s.players[owner].hpMult;
  const u = {
    id: s.units.length, owner, type, elite: false, variant: null, pos,
    hp: 0, maxHp: 0, alive: true, pts: 0, bonus: false, cd: {}, abil: [], st: [], dmg: {}, diedAt: -1,
  };
  u.maxHp = u.hp = baseStats(type, false, hpMult).hp;
  u.variant = s.players[owner].variants[type] || null;
  s.units.push(u);
  s.board[pos] = u.id;
  return u;
}

export function createMatch(setup = {}) {
  const seed = setup.seed ?? 1;
  const cfg = R().config;
  const s = {
    v: SCHEMA_VERSION, seed, rng: hashSeed(seed), cur: 'w', turns: { w: 0, b: 0 },
    units: [], board: new Array(64).fill(-1), zones: [], nextZone: 1,
    players: {}, opts: {
      suddenDeath: setup.opts?.suddenDeath ?? cfg.suddenDeath.enabled,
      randomSkill: !!setup.opts?.randomSkill,
    },
    over: false, winner: null, reason: null,
  };
  for (const side of ['w', 'b']) {
    const p = (side === 'w' ? setup.white : setup.black) || {};
    s.players[side] = {
      loadout: p.loadout || cfg.defaultPresets.Balanced,
      variants: p.variants || {},
      hpMult: p.hpMult ?? 1,
      formation: p.formation || R().units.formation.default,
      used: {},
    };
  }
  for (const side of ['w', 'b']) {
    const backY = side === 'w' ? 7 : 0, pawnY = side === 'w' ? 6 : 1;
    s.players[side].formation.forEach((t, x) => makeUnit(s, side, t, idx(x, backY)));
    for (let x = 0; x < 8; x++) makeUnit(s, side, 'pawn', idx(x, pawnY));
  }
  for (const u of s.units) u.abil = resolveAbilities(s, u);
  return s;
}

export function validateFormation(f) {
  const need = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'].sort().join();
  if (!Array.isArray(f) || f.length !== 8 || f.slice().sort().join() !== need) return false;
  const k = f.indexOf('king');
  return k > 0 && k < 7;
}
