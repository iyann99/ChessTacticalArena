import { h } from '../dom.js';
import { t, tp, ts, getLang, describeAbility } from '../i18n.js';
import { header, screen, iconEl } from '../common.js';
import { R } from '../../core/rules.js';
import { url, piecePath } from '../assets.js';
import { MARKS, markLabel, ORDER } from '../notation.js';

// Everything numeric is read from the ruleset, so the encyclopedia can never drift from the game.
const L = (id, en) => (getLang() === 'id' ? id : en);
const PATTERN = {
  pawn: () => L('Jalan: 1 petak maju atau ke samping (2 maju dari baris awal). Serang: petak depan + 2 diagonal depan.', 'Move: 1 forward or sideways (2 forward from its start row). Attack: the tile ahead + 2 forward diagonals.'),
  knight: () => L('Melompat L (2+1), melewati bidak lain. Serang: petak tujuan L.', 'Jumps in an L (2+1) over other pieces. Attacks the L destination.'),
  bishop: () => L('Meluncur diagonal sampai terhalang. Serang: bidak musuh pertama di diagonal.', 'Slides diagonally until blocked. Attacks the first enemy on a diagonal.'),
  rook: () => L('Meluncur lurus (4 arah) sampai terhalang. Serang: musuh pertama di garis.', 'Slides orthogonally until blocked. Attacks the first enemy on a line.'),
  queen: () => L('Gabungan Rook + Bishop (8 arah).', 'Rook + Bishop combined (8 directions).'),
  king: () => L('1 petak ke 8 arah. Jika tumbang, kamu kalah.', '1 tile in any of 8 directions. If it falls, you lose.'),
};
const STATUS_TXT = {
  damageTaken: v => L(`Damage diterima ${v > 0 ? '+' : '−'}${Math.abs(v) * 100}%`, `Damage taken ${v > 0 ? '+' : '−'}${Math.abs(v) * 100}%`),
  damageDealt: v => L(`Damage yang diberikan +${v * 100}%`, `Damage dealt +${v * 100}%`),
  absorb: () => L('Menyerap damage sebelum HP (jumlah menurut sumbernya)', 'Absorbs damage before HP (amount set by the source)'),
  dodgeSingle: () => L('Menghindari serangan single-target berikutnya (area tetap kena)', 'Dodges the next single-target hit (area attacks still land)'),
  maxTargetRange: v => L(`Tidak bisa ditarget serangan single-target dari jarak > ${v}`, `Cannot be single-targeted from range > ${v}`),
  maxMove: v => L(`Gerak maksimal ${v} petak`, `Moves at most ${v} tile`),
  blocksMove: () => L('Tidak bisa bergerak sendiri (dorong/tarik tetap bisa)', 'Cannot move by itself (push/pull still work)'),
  blocksHeal: () => L('Tidak bisa di-heal, dan tidak bisa memakai ability heal/revive', 'Cannot be healed, and cannot cast heal/revive abilities'),
  blocksSpecial: () => L('Tidak bisa memakai ability Special', 'Cannot use Special abilities'),
  redirectShare: v => L(`${v * 100}% damage dialihkan ke Paladin pemberi`, `${v * 100}% of damage redirected to the casting Paladin`),
  reflectProjectile: () => L('Memantulkan proyektil pertama kembali ke penembak', 'Reflects the first projectile back at the shooter'),
  debuffImmune: () => L('Kebal debuff baru', 'Immune to new debuffs'),
  breakable: () => L('Bisa diabaikan oleh Breaker Strike', 'Ignored by Breaker Strike'),
};
const TARGET_TXT = {
  self: () => L('Diri sendiri', 'Self'), enemyUnit: () => L('Musuh', 'Enemy'), allyUnit: () => L('Sekutu', 'Ally'),
  emptyTile: () => L('Petak kosong', 'Empty tile'), anyTile: () => L('Petak mana saja', 'Any tile'), deadAlly: () => L('Sekutu gugur + petak kosong', 'Fallen ally + empty tile'),
};
const SHAPE_TXT = { ray8: () => L('garis 8 arah', '8-way line'), ray4: () => L('garis lurus', 'straight line'), rayDiag: () => L('garis diagonal', 'diagonal line'), radius: () => L('radius', 'radius'), knightL: () => L('lompatan L', 'L-jump') };
const PIERCE = () => L('menembus semua musuh di garis', 'pierces every enemy on the line');

function rulesText() {
  const C = R().config, P = R().units.promotion, Pt = R().units.points;
  return [
    [L('Giliran', 'Turns'), L('Satu aksi per giliran: gerak, serang dasar, ability, atau lewati. Promosi gratis dan tidak memakai aksi. Menang: King lawan tumbang.', 'One action per turn: move, basic attack, ability, or pass. Promotion is free and uses no action. You win by felling the enemy King.')],
    [L('Serangan dasar', 'Basic attack'), L('Penyerang tetap di tempatnya dan target menerima damage. Jika target mati, penyerang boleh maju ke petaknya (opsional).', 'The attacker stays put and the target takes damage. If the target dies, the attacker may advance into its tile (optional).')],
    [L('Cooldown', 'Cooldown'), L('CD N: siap lagi di giliranmu yang ke-(N+1) setelah dipakai. Dihitung di giliran pemilik unit.', 'CD N: ready again on your (N+1)th turn after use. Counted on the unit owner\'s turns.')],
    [L('Status', 'Statuses'), L('Durasi dihitung dalam giliran lawan dari pemberi efek, jadi Guard 1 melindungi tepat satu giliran lawan.', 'Durations count turns of the opponent of whoever applied them, so Guard 1 covers exactly one enemy turn.')],
    [L('Urutan damage', 'Damage order'), L('1 Intercept proyektil (Mirror) → 2 Dasar → 3 Buff penyerang + Mark target → 4 Bonus kondisional → 5 Pertahanan (maks −70%) → 6 Evade → 7 Sacred Guard → 8 Pembulatan ke bawah → 9 Barrier → 10 HP.', '1 Projectile intercept (Mirror) → 2 Base → 3 Attacker buffs + target Mark → 4 Conditional bonus → 5 Defence (max −70%) → 6 Evade → 7 Sacred Guard → 8 Round down → 9 Barrier → 10 HP.')],
    [L('Poin & promosi', 'Points & promotion'), L(`Kill ${Pt.lastHit} poin, assist ${Pt.assist} (≥${Pt.assistRatio * 100}% max HP korban oleh satu unit). Promosi di ${P.points.join(' / ')} poin: Pawn → Tier II → Elite → Queen. HP saat ini naik +${P.hpGain}. Jika kuota penuh, ambil bonus +${P.bonusHp} Max HP.`, `Kill ${Pt.lastHit} pts, assist ${Pt.assist} (one unit dealing ≥${Pt.assistRatio * 100}% of the victim's max HP). Promote at ${P.points.join(' / ')} pts: Pawn → Tier II → Elite → Queen. Current HP gains +${P.hpGain}. If the quota is full, take +${P.bonusHp} Max HP instead.`)],
    [L('Perpindahan', 'Movement tags'), L('Gerak mandiri lewat ability (Dash, Teleport, Swap) diblokir Anchor Seal dan Immobilize. Dorong/tarik (Hook, Phantom Charge) menembus Anchor Seal.', 'Self-relocation via abilities (Dash, Teleport, Swap) is blocked by Anchor Seal and Immobilize. Forced moves (Hook, Phantom Charge push) pass through Anchor Seal.')],
    [L('Zona & dinding', 'Zones & walls'), L('Spike Trap aktif saat musuh menginjaknya. Dinding adalah unit (HP 60) yang menghalangi gerak dan proyektil dan bisa diserang.', 'Spike Traps spring when an enemy steps on them. Walls are units (60 HP) that block movement and projectiles and can be attacked.')],
    [L('1x per match', 'Once per match'), L('Time Rewind, Phoenix Call, dan Last Stand dicatat per pemain, jadi tidak ter-reset oleh promosi.', 'Time Rewind, Phoenix Call and Last Stand are tracked per player, so promotion never resets them.')],
    [L('Sudden Death', 'Sudden Death'), L(`Setelah giliran ke-${C.suddenDeath.after}, di akhir giliran masing-masing pemain, unit miliknya di cincin terluar kena ${C.suddenDeath.damage} damage (true damage). Area bahaya melebar satu cincin tiap ${C.suddenDeath.interval} giliran.`, `After turn ${C.suddenDeath.after}, at the end of each player's turn their units on the outer ring take ${C.suddenDeath.damage} true damage. The danger zone grows one ring every ${C.suddenDeath.interval} turns.`)],
    [L('Batas giliran', 'Turn limit'), L(`Di giliran ke-${C.hardLimitTurns} per pemain, pemenang ditentukan dari persentase total HP pasukan (bidak gugur dihitung 0).`, `At turn ${C.hardLimitTurns} per player the winner is whoever has the higher total team HP percentage (fallen pieces count as 0).`)],
  ];
}

export function encyclopedia(app, p = {}) {
  let tab = p.tab || 'pieces', q = '', cat = 'all';
  const root = screen('ency');
  const A = R().abilities, nameOf = id => app.map.abilities[id]?.name || A[id].name;
  const byKey = key => R().abilityList.find(a => a.key === key);

  const piecesTab = () => h('div', { class: 'col' }, ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'].map(ty => {
    const pc = R().pieces[ty], [nb, ns] = ty === 'pawn' ? R().units.slots.pawn : ty === 'queen' ? R().units.slots.queen : ty === 'king' ? R().units.slots.king : R().units.slots.tierII;
    const vars = Object.entries(R().units.variants).filter(([, v]) => v.type === ty);
    return h('div', { class: 'card' },
      h('div', { class: 'row' }, h('img', { class: 'sk-icon big', src: url(piecePath(ty, 'w')), alt: '', width: 48, height: 48 }), h('div', null, h('h3', null, tp(ty)), h('small', { class: 'muted' }, `${t('hp')} ${pc.hp} · ${t('dmg')} ${pc.dmg} · max ${pc.quota}`))),
      h('p', null, PATTERN[ty]()),
      h('p', { class: 'muted small' }, L(`Slot: ${nb} Basic + ${ns} Special`, `Slots: ${nb} Basic + ${ns} Special`) + (ty !== 'pawn' && ty !== 'queen' && ty !== 'king' ? L(` · Elite: +1 Basic, +${R().units.elite.hp} HP, +${R().units.elite.dmg} dmg`, ` · Elite: +1 Basic, +${R().units.elite.hp} HP, +${R().units.elite.dmg} dmg`) : '')),
      vars.length > 0 && h('p', { class: 'muted small' }, `${t('variant')}: ` + vars.map(([id, v]) => `${v.name} (🔒 ${app.bundle.config.unlocks.variants[id]}★)`).join(', ')));
  }));

  // The toolbar is built once per tab visit; typing only re-renders the list. Re-creating the <input> on every
  // keystroke is what made the caret jump to the start (typed text appeared reversed).
  const abilitiesTab = () => {
    const list = h('div', { class: 'col' });
    const card = d => {
      const T = d.target, who = (d.req || []).map(c => `${c.types.map(tp).join('/')}${c.elite ? ' ' + t('elite') : ''}${c.variant ? ` (${R().units.variants[c.variant].name})` : ''}`).join(' · ') || L('Semua bidak', 'Any piece');
      const answers = R().abilityList.filter(x => x.counteredBy.includes(d.key)).map(x => nameOf(x.id));
      return h('details', { class: 'card' },
        h('summary', null, iconEl(app, d.id), h('b', null, `${d.id} ${nameOf(d.id)}`), h('small', { class: 'muted' }, ' ' + t(d.category))),
        h('p', null, describeAbility(d)),
        h('p', { class: 'small' }, `${L('Target', 'Target')}: ${TARGET_TXT[T.kind]()}${T.shape && T.kind !== 'self' ? ` · ${SHAPE_TXT[T.shape]()}${T.range ? ' ' + T.range : ''}` : ''}${T.pierceUnits ? ' · ' + PIERCE() : ''}${T.stopAtFirstUnit ? ' · ' + L('mengenai unit pertama', 'hits the first unit') : ''}`),
        h('p', { class: 'small' }, `${L('Bisa dipakai', 'Usable by')}: ${who}`),
        d.counteredBy.length > 0 && h('p', { class: 'small' }, `⚔ ${L('Dilawan oleh', 'Countered by')}: ` + d.counteredBy.map(k => byKey(k) ? nameOf(byKey(k).id) : k).join(', ')),
        answers.length > 0 && h('p', { class: 'small' }, `🛡 ${L('Efektif melawan', 'Answers')}: ${answers.join(', ')}`));
    };
    const fillList = () => {
      const items = R().abilityList.filter(d => (cat === 'all' || d.category === cat) && (!q || (nameOf(d.id) + ' ' + d.id + ' ' + d.tags.join(' ')).toLowerCase().includes(q)));
      list.replaceChildren(...(items.length ? items.map(card) : [h('p', { class: 'muted' }, L('Tidak ada hasil.', 'No results.'))]));
    };
    const input = h('input', { type: 'search', placeholder: '🔍', value: q, autocomplete: 'off', onInput: e => { q = e.target.value.trim().toLowerCase(); fillList(); } });
    const sel = h('select', { onChange: e => { cat = e.target.value; fillList(); } }, [['all', t('abilities')], ['basic', t('basic')], ['special', t('special')]].map(([v, l]) => h('option', { value: v, selected: cat === v }, l)));
    fillList();
    return h('div', { class: 'col' }, h('div', { class: 'row' }, input, sel), list);
  };

  const statusTab = () => h('div', { class: 'col' }, Object.entries(R().statuses).map(([id, d]) => {
    const m = app.map.statuses[id] || app.map.statuses[d.icon] || app.map.statuses.buff;
    return h('div', { class: 'card' }, h('div', { class: 'row' }, h('img', { class: 'sk-icon', src: url(m.icon), alt: '', width: 36, height: 36 }),
      h('div', null, h('b', null, ts(id)), h('small', { class: 'muted' }, ` ${d.kind === 'buff' ? 'Buff' : 'Debuff'}${d.kind === 'debuff' && d.dispellable ? ' · ' + L('bisa di-Cleanse', 'Cleansable') : ''}`))),
      Object.entries(d.mods).filter(([k, v]) => STATUS_TXT[k] && (k === 'absorb' || (v !== 0 && v !== false))).map(([k, v]) => h('p', { class: 'small' }, '• ' + STATUS_TXT[k](v))),
      id === 'mark' && h('p', { class: 'small muted' }, L('Diberikan oleh Hunter\'s Mark (B18).', 'Applied by Hunter\'s Mark (B18).')));
  }));

  const strategyTab = () => {
    const C = R().config, P = R().units.promotion;
    const S = [
      [L('Kapan ability, kapan serangan biasa?', 'Ability or basic attack?'), L(
        'Serangan biasa gratis (tanpa CD) dan tidak bisa dibungkam Silence: pakai saat target tidak punya pertahanan. Simpan ability untuk 4 situasi: (1) membunuh — damage lebih besar atau bonus HP rendah, (2) menembus pertahanan — Breaker Strike vs Barrier/Guard, (3) kontrol — Chill, Immobilize, Silence, (4) area — mengenai beberapa target. Ability yang siap tetapi tidak dipakai adalah nilai yang terbuang; baca status lawan dulu, baru pilih alat yang menjawabnya.',
        'Basic attacks are free (no cooldown) and cannot be Silenced: use them when the target has no defence. Save abilities for four situations: (1) kills — bigger damage or low-HP bonus, (2) piercing defences — Breaker Strike vs Barrier/Guard, (3) control — Chill, Immobilize, Silence, (4) area — hitting several targets. A ready ability left unused is wasted value; read the enemy\'s statuses first, then pick the tool that answers them.')],
      [L('Siapa yang harus diselamatkan?', 'Who should you save?'), L(
        `Urutan prioritas: (1) King — tumbang = kalah; (2) unit dengan ability 1x/match yang belum dipakai (Time Rewind, Phoenix Call, Last Stand); (3) unit pendukung (heal, buff area, Fortress); (4) bidak yang hampir promosi — poin hilang saat mati (promosi di ${P.points.join('/')} poin); (5) unit Tier tinggi karena HP dan damage-nya. Bidak yang gugur ≤${C.revive.maxAge} giliran masih bisa dihidupkan Phoenix Call. Tanyakan setiap giliran: "apa balasan terkuat lawan?"`,
        `Priority: (1) the King — fall and you lose; (2) units holding an unused once-per-match skill (Time Rewind, Phoenix Call, Last Stand); (3) support units (heal, area buffs, Fortress); (4) nearly-promoted pieces — points are lost on death (promotion at ${P.points.join('/')} pts); (5) high-tier units for their HP and damage. Pieces that fell ≤${C.revive.maxAge} turns ago can still be revived by Phoenix Call. Each turn ask: "what is the opponent's strongest reply?"`)],
      [L('Formasi yang efektif', 'What makes a formation effective'), L(
        'Buff area (Fortress, Royal Command, Divine Barrier, Mend) hanya bernilai bila sekutu rapat dalam radius 1–3. Tetapi formasi rapat dihukum oleh serangan area (Meteor 3×3, Shockwave, Earthquake). Rapatkan saat pertahanan area siap, renggang saat tidak. Taruh Rook/Paladin di depan, pendukung 2–3 petak di belakang (jangkauan Mend 3), dan King di tengah blok — bukan di tepi, karena Sudden Death menyerang tepi lebih dulu.',
        'Area buffs (Fortress, Royal Command, Divine Barrier, Mend) only pay off when allies are within radius 1–3. But tight formations are punished by area attacks (Meteor 3×3, Shockwave, Earthquake). Close up when your area defence is ready, spread out when it is not. Put Rook/Paladin in front, support 2–3 tiles behind (Mend range 3), and the King inside the block — not on the edge, since Sudden Death hits the edge first.')],
      [L('Tempo, Sudden Death, dan batas giliran', 'Tempo, Sudden Death and the turn limit'), L(
        `Sudden Death mulai setelah giliran ke-${C.suddenDeath.after}: cincin terluar kena ${C.suddenDeath.damage} damage di akhir gilirannya, lalu melebar tiap ${C.suddenDeath.interval} giliran. Garis putus-putus oranye di papan menandai cincin berikutnya, jadi geser pasukan ke tengah lebih awal. Jika unggul posisi, tekanan ini bekerja untukmu. Di giliran ke-${C.hardLimitTurns}, pemenang ditentukan total HP% pasukan — menjaga HP (heal, Guard) berarti, tetapi memburu King jauh lebih pasti.`,
        `Sudden Death starts after turn ${C.suddenDeath.after}: the outer ring takes ${C.suddenDeath.damage} damage at the end of its owner's turn, then widens every ${C.suddenDeath.interval} turns. Dashed orange tiles mark the next ring, so shift inward early. If you lead on position, this pressure works for you. At turn ${C.hardLimitTurns} the winner is decided by team HP% — keeping HP (heal, Guard) matters, but hunting the King is far more certain.`)],
      [L('Poin & promosi', 'Points & promotion'), L(
        `Kill = ${R().units.points.lastHit} poin, assist = ${R().units.points.assist}. Pawn yang mendapat kill cepat naik pangkat (${P.points[0]} poin → Tier II) dan membawa ability baru. Fokuskan kill terakhir ke unit yang paling dekat promosi, tetapi jangan mengejar poin jika membuat King terbuka.`,
        `Kill = ${R().units.points.lastHit} pts, assist = ${R().units.points.assist}. A Pawn that scores kills early ranks up (${P.points[0]} pts → Tier II) and gains new abilities. Route last hits to the unit closest to promotion, but do not chase points if it exposes your King.`)],
    ];
    // Threat -> answers, computed from the ability data so it never goes stale.
    const rows = R().abilityList.filter(d => d.counteredBy.length).map(d => h('tr', null, h('td', null, nameOf(d.id)), h('td', null, d.counteredBy.map(k => byKey(k) ? nameOf(byKey(k).id) : k).join(', '))));
    return h('div', { class: 'col' }, S.map(([hd, tx]) => h('div', { class: 'card' }, h('b', null, hd), h('p', { class: 'small' }, tx))),
      h('div', { class: 'card' }, h('b', null, L('Ancaman → jawaban', 'Threat → answer')), h('div', { class: 'scroll-x' }, h('table', { class: 'tbl small' }, h('tr', null, h('th', null, L('Ancaman', 'Threat')), h('th', null, L('Dilawan oleh', 'Answered by'))), rows))),
      h('div', { class: 'card' }, h('b', null, t('marksL')), h('p', { class: 'small muted' }, L('Ditampilkan setelah gerakanmu dan di replay. Dihitung dari evaluasi posisi (material, HP, ancaman) dengan satu balasan terbaik lawan — panduan, bukan vonis.', 'Shown after your moves and in replays. Computed from position evaluation (material, HP, threats) against the opponent\'s best reply — a guide, not a verdict.')),
        ORDER.map(m => h('p', { class: 'small' }, h('b', { style: { color: MARKS[m].color, display: 'inline-block', minWidth: '2.2em' } }, m), markLabel(m)))));
  };
  const rulesTab = () => h('div', { class: 'col' }, rulesText().map(([hd, tx]) => h('div', { class: 'card' }, h('b', null, hd), h('p', { class: 'small' }, tx))));

  const body = h('div', { class: 'ency-body' });
  const tabs = h('div', { class: 'tabs' });
  const content = () => tab === 'pieces' ? piecesTab() : tab === 'abilities' ? abilitiesTab() : tab === 'status' ? statusTab() : tab === 'strategy' ? strategyTab() : rulesTab();
  function fill() { body.replaceChildren(content()); }
  function draw() {
    tabs.replaceChildren(...[['pieces', t('army')], ['abilities', t('abilities')], ['status', L('Status', 'Statuses')], ['rules', L('Aturan', 'Rules')], ['strategy', t('strategy')]].map(([k, l]) => h('button', { class: 'tab' + (tab === k ? ' on' : ''), onClick: () => { tab = k; draw(); } }, l)));
    fill();
  }
  // p.host: rendered as an overlay (e.g. over a running match) so leaving never loses the game.
  const hdr = p.host ? h('header', { class: 'hdr' }, h('button', { class: 'btn ghost', onClick: p.onClose }, '← ' + t('back')), h('h2', null, t('encyclopedia')), h('span')) : header(app, t('encyclopedia'));
  root.append(hdr, tabs, body);
  draw();
  (p.host || app.root).append(root);
}
