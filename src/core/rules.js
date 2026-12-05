// Module-level registry: applyAction(state, action) has a fixed 2-arg signature,
// so data (JSON) is injected once per realm (main thread, Worker, Node).
let RULES = null;

export function initRules(bundle) {
  const abilities = {};
  for (const a of bundle.abilities.abilities) abilities[a.id] = a;
  RULES = {
    units: bundle.units,
    pieces: bundle.units.pieces,
    statuses: bundle.statuses.statuses,
    damageTakenCap: bundle.statuses.damageTakenCap,
    abilities,
    abilityList: bundle.abilities.abilities,
    config: bundle.config,
  };
  return RULES;
}
export const R = () => {
  if (!RULES) throw new Error('rules not initialised: call initRules(bundle)');
  return RULES;
};

export function slotsFor(u) {
  const s = R().units.slots;
  if (u.type === 'pawn') return s.pawn;
  if (u.type === 'queen') return s.queen;
  if (u.type === 'king') return s.king;
  return u.elite ? s.elite : s.tierII;
}

export function meetsReq(def, u) {
  if (!def.req) return true;
  return def.req.some(c =>
    c.types.includes(u.type) &&
    (!c.variant || u.variant === c.variant) &&
    (!c.elite || u.elite));
}

// Static loadout validation (no unit instance): can `type` (+variant, elite) equip ability?
export function eligible(def, type, variant, elite) {
  return meetsReq(def, { type, variant, elite });
}

export function validateLoadout(lo) {
  const errs = [];
  const { abilities } = R();
  for (const type of Object.keys(R().pieces)) {
    const e = lo[type] || {};
    const basic = e.basic || [], special = e.special || [];
    const [sb, ss] = type === 'pawn' ? R().units.slots.pawn
      : type === 'queen' ? R().units.slots.queen
      : type === 'king' ? R().units.slots.king : R().units.slots.elite;
    if (basic.length > sb) errs.push(`${type}: basic > ${sb}`);
    if (special.length > ss) errs.push(`${type}: special > ${ss}`);
    const all = [...basic, ...special];
    if (new Set(all).size !== all.length) errs.push(`${type}: duplicate ability`);
    for (const id of basic) if (!abilities[id] || abilities[id].category !== 'basic') errs.push(`${type}: ${id} not basic`);
    for (const id of special) if (!abilities[id] || abilities[id].category !== 'special') errs.push(`${type}: ${id} not special`);
  }
  return errs;
}
