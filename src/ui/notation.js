import { t, tp, getLang } from './i18n.js';
import { R } from '../core/rules.js';

export const sq = p => 'abcdefgh'[p & 7] + (8 - (p >> 3));
const L = (id, en) => (getLang() === 'id' ? id : en);

export const MARKS = {
  '!!': { color: '#26d0c6', en: 'Exceptional play', id: 'Permainan luar biasa' },
  '!': { color: '#6ee7a8', en: 'Excellent tactical decision', id: 'Keputusan taktis sangat baik' },
  '!?': { color: '#8ab4ff', en: 'Interesting / unconventional', id: 'Menarik / tidak lazim' },
  '?!': { color: '#fbbf24', en: 'Questionable', id: 'Meragukan' },
  '?': { color: '#fb923c', en: 'Mistake', id: 'Kesalahan' },
  '??': { color: '#ef4444', en: 'Critical mistake', id: 'Kesalahan fatal' },
  '★': { color: '#ffd24a', en: 'Mission objective achieved', id: 'Tujuan misi tercapai' },
  '⚔': { color: '#ff7a7a', en: 'Tactical kill / decisive attack', id: 'Kill taktis / serangan menentukan' },
};
export const markLabel = m => MARKS[m][getLang()] || MARKS[m].en;
export const ORDER = ['!!', '!', '!?', '?!', '?', '??', '★', '⚔'];

const unitTxt = u => `${tp(u.type)}${u.elite ? '★' : ''}`;
export function describeAction(state, a, abilityName) {
  if (a.type === 'pass') return t('pass');
  const u = state.units[a.unitId];
  if (a.type === 'promote') return `${t('promote')}: ${unitTxt(u)} → ${a.to}`;
  const here = `${unitTxt(u)} ${sq(u.pos)}`;
  if (a.type === 'move') return `${here} → ${sq(a.to)}`;
  if (a.type === 'attack') { const tg = state.units[state.board[a.to]]; return `${here} ⚔ ${tg ? unitTxt(tg) + ' ' : ''}${sq(a.to)}${a.advance ? ' ➜' : ''}`; }
  const def = R().abilities[a.abilityId], nm = abilityName?.(def) || def.name;
  return `${here}: ${nm}${def.target.kind === 'self' ? '' : ' → ' + sq(a.to)}`;
}

export function tipText(state, facts, abilityName) {
  const act = describeAction(state, facts.action, abilityName), p = facts.params || {};
  const tu = p.target != null ? state.units[p.target] : null;
  const tg = tu ? unitTxt(tu) + ' ' + (tu.pos >= 0 ? sq(tu.pos) : '') + ' ' : '';
  const why = {
    kill: L(`Bisa mengalahkan ${tg}: kill memberi 2 poin menuju promosi dan menghapus sumber damage.`, `You can finish ${tg}: a kill gives 2 promotion points and removes a damage dealer.`),
    save: p.unit != null ? L(`${unitTxt(state.units[p.unit])} terancam dibunuh giliran depan; gerakan ini menyelamatkannya.`, `${unitTxt(state.units[p.unit])} could be killed next turn; this move saves it.`) : '',
    heal: L('Pulihkan HP sebelum musuh bisa memanfaatkan unit yang lemah.', 'Restore HP before the enemy can exploit a weakened unit.'),
    buff: L('Pertahanan/buff ini mengurangi damage yang akan kamu terima atau menguatkan seranganmu.', 'This defence/buff cuts incoming damage or strengthens your attacks.'),
    debuff: L(`Melemahkan ${tg}; efeknya bertahan beberapa giliran lawan.`, `Weakens ${tg}; the effect lasts several enemy turns.`),
    damage: p.count > 1 ? L(`Serangan area: total ±${p.dmg} damage ke ${p.count} musuh sekaligus (termasuk ${tg.trim()}), tanpa membuka unitmu ke balasan berbahaya.`, `Area attack: ~${p.dmg} total damage to ${p.count} enemies at once (including ${tg.trim()}), without exposing your unit to a dangerous reply.`)
      : L(`Memberi ±${p.dmg} damage ke ${tg}tanpa membuka unitmu ke balasan berbahaya.`, `Deals ~${p.dmg} damage to ${tg}without exposing your unit to a dangerous reply.`),
    ring: L('Cincin terluar sudah/akan kena Sudden Death: geser masuk ke area aman.', 'The outer ring is (about to be) hit by Sudden Death: step into the safe area.'),
    position: L('Tidak ada serangan bagus; ini memperbaiki posisi dan menjaga ancamanmu.', 'No strong attack available; this improves position and keeps your threats.'),
  }[facts.reason];
  return { act, why };
}
