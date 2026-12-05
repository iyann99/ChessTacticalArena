import { createMatch } from '../core/state.js';
import { applyAction } from '../core/engine.js';
import { R } from '../core/rules.js';

// Deterministic replay -> per-match stats for the human (white). Used by missions (live + final) and replays.
export function summarize(setup, actions, meta = {}) {
  let s = createMatch(setup);
  const S = { kills: 0, killsMeteor: 0, kingKill: false, kingKillBySpecial: false, abilityUses: 0, specialUses: 0, promotions: 0, crits: 0, maxHit: 0, healed: 0, lostQueen: 0, barrierBreaks: 0, damage: 0, kingMinFrac: 1 };
  const used = new Set();
  const king = () => s.units.find(u => u.type === 'king' && u.owner === 'w');
  for (const a of actions) {
    const prev = s, r = applyAction(s, a, { trusted: true });
    s = r.nextState;
    const mine = prev.cur === 'w', def = a.type === 'ability' ? R().abilities[a.abilityId] : null;
    if (mine && a.type === 'ability') { S.abilityUses++; used.add(a.abilityId); if (def.category === 'special') S.specialUses++; }
    if (mine && a.type === 'promote' && a.to !== 'bonus') S.promotions++;
    for (const e of r.events) {
      if (e.t === 'kill') {
        const v = prev.units[e.unit], src = prev.units[e.src];
        if (v.owner === 'w' && v.type === 'queen') S.lostQueen++;
        if (mine && v.owner === 'b' && v.type !== 'wall' && src?.owner === 'w') {
          S.kills++;
          if (a.abilityId === 'S17') S.killsMeteor++;
          if (v.type === 'king') { S.kingKill = true; if (def?.category === 'special') S.kingKillBySpecial = true; }
        }
      } else if (e.t === 'hit' && mine && prev.units[e.unit].owner === 'b' && e.src >= 0 && prev.units[e.src]?.owner === 'w') {
        S.damage += e.dmg; S.maxHit = Math.max(S.maxHit, e.dmg); if (e.crit) S.crits++;
      } else if (e.t === 'heal' && prev.units[e.unit].owner === 'w') S.healed += e.amount;
      else if (e.t === 'barrierBreak' && mine && prev.units[e.unit].owner === 'b') S.barrierBreaks++;
    }
    const k = king(); S.kingMinFrac = Math.min(S.kingMinFrac, k.hp / k.maxHp);
  }
  S.distinctAbilities = used.size;
  S.lost = s.units.filter(u => u.owner === 'w' && u.type !== 'wall' && !u.alive).length;
  S.turns = s.turns.w; S.over = s.over; S.won = s.over && s.winner === 'w';
  S.randomSkill = !!setup.opts?.randomSkill; S.mode = meta.mode; S.level = meta.level || 0;
  return S;
}
