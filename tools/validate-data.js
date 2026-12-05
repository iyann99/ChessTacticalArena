// Schema + cross-reference checks for every JSON data file and asset path. Exit 1 on any error.
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot, readData } from './load-data.js';
import { validateLoadout, R, validateFormation } from '../src/core/index.js';

boot();
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errs = [], A = p => join(root, 'assets', p);
const map = JSON.parse((await import('node:fs')).readFileSync(A('asset-map.json'), 'utf8'));
const fx = JSON.parse((await import('node:fs')).readFileSync(A('chess-tactical-arena-fx/manifest.json'), 'utf8'));
const fxIds = new Set(fx.effects.map(e => e.id));
const OPS = ['damage', 'heal', 'applyStatus', 'shield', 'push', 'pull', 'move', 'teleport', 'swap', 'createZone', 'spawnWall', 'reviveUnit', 'resetCooldown', 'reduceCooldown', 'cleanse'];
const E = m => errs.push(m);

for (const d of R().abilityList) {
  if (!OPS.length) break;
  const m = map.abilities[d.id];
  if (!m) { E(`${d.id}: missing asset-map entry`); continue; }
  if (!existsSync(A(m.icon))) E(`${d.id}: icon missing ${m.icon}`);
  for (const f of m.fx) if (!fxIds.has(f)) E(`${d.id}: unknown fx ${f}`);
  for (const ext of ['ogg', 'mp3']) if (m.sfx && !existsSync(A(`chess-tactical-arena-audio/sfx/${m.sfx}.${ext}`))) E(`${d.id}: sfx ${m.sfx}.${ext}`);
  for (const e of d.effects) {
    if (!OPS.includes(e.op)) E(`${d.id}: unknown op ${e.op}`);
    if (e.status && !R().statuses[e.status]) E(`${d.id}: unknown status ${e.status}`);
    if (e.who?.endsWith('InArea') && !e.area) E(`${d.id}: ${e.who} needs area`);
  }
  for (const c of d.req || []) for (const t of c.types) if (!R().pieces[t]) E(`${d.id}: bad type ${t}`);
  for (const k of d.counteredBy) if (!R().abilityList.some(x => x.key === k)) E(`${d.id}: counter ${k} unknown`);
}
for (const id of Object.keys(R().statuses)) {
  const d = R().statuses[id];
  if (!(map.statuses[id] || map.statuses[d.icon])) E(`status ${id}: no icon mapping`);
}
for (const [n, p] of Object.entries(R().config.defaultPresets)) for (const e of validateLoadout(p)) E(`preset ${n}: ${e}`);
if (!validateFormation(R().units.formation.default)) E('default formation invalid');
const levels = readData('levels.json').levels;
if (levels.length !== 50) E('levels != 50');
for (const l of levels) if (!map || !l.name || !(l.avatar >= 1 && l.avatar <= 10)) E(`level ${l.id} malformed`);
for (const id of fxIds) if (!existsSync(A(`chess-tactical-arena-fx/spritesheets/${id}.png`))) E(`fx sheet ${id}`);
for (const n of ['healing_pulse', 'critical_burst', 'sudden_death_hit', 'slash', 'heavy_slash', 'impact', 'kill_burst', 'promotion_burst']) if (!fxIds.has(n)) E(`fx used in renderer missing: ${n}`);
for (const n of ['hit_light', 'hit_heavy', 'crit', 'kill', 'promote', 'move', 'teleport', 'hook', 'heal', 'revive', 'wall', 'trap', 'area', 'invalid', 'chat_pop', 'turn_start', 'cooldown_ready', 'sudden_death', 'select', 'deselect', 'ui_click', 'ui_back', 'win', 'lose'])
  if (!existsSync(A(`chess-tactical-arena-audio/sfx/${n}.mp3`))) E(`sfx used in code missing: ${n}`);
for (const t of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'])
  for (const c of ['white', 'black']) if (!existsSync(A(`chess_tactical_assets/pieces/${c}-${t}.svg`))) E(`piece ${c}-${t}`);
for (const v of Object.values(R().units.variants)) for (const a of Object.values(v.assets)) if (!existsSync(A(`chess_tactical_assets/variants/${a}.svg`))) E(`variant ${a}`);
for (const s of map.skins.ids) if (!existsSync(A(`chess_tactical_assets/skins/${s}/board.svg`))) E(`skin ${s}`);
for (const f of ['bgm/menu', 'bgm/match', 'bgm/boss']) if (!existsSync(A(`chess-tactical-arena-audio/${f}.mp3`))) E(`bgm ${f}`);

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log('data OK:', R().abilityList.length, 'abilities,', Object.keys(R().statuses).length, 'statuses,', levels.length, 'levels');
