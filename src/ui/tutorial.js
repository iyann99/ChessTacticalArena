import { createMatch, idx } from '../core/index.js';

const keep = (s, ids) => { for (const u of s.units) if (!ids.includes(u.id) && u.alive) { u.alive = false; s.board[u.pos] = -1; u.pos = -1; } };
const place = (s, id, x, y) => { const u = s.units[id]; if (u.pos >= 0) s.board[u.pos] = -1; if (!u.alive || u.hp <= 0) u.hp = u.maxHp; u.st = []; u.pos = idx(x, y); u.alive = true; s.board[u.pos] = id; };
// ids: white back row 0-7 (king 4, knight 1), white pawns 8-15; black back row 16-23 (king 20), black pawns 24-31.
export function tutorialBase(presets) {
  return createMatch({ seed: 1, white: { loadout: presets.Aggressive }, black: { loadout: presets.Balanced }, opts: { suddenDeath: false } });
}
const T = (id, en) => ({ id, en });
export const steps = [
  { text: T('1/5 — Ketuk pawn di d2 (petak hijau = bisa jalan), lalu ketuk petak hijau untuk melangkah.', '1/5 — Tap the pawn on d2 (green = movable), then tap a green tile to move.'),
    setup: s => keep(s, [4, 11, 20, 27]), expect: a => a.type === 'move' && a.unitId === 11 },
  { text: T('2/5 — Serang! Pilih pawn, lalu ketuk petak MERAH. Penyerang tidak bergerak; jika target mati kamu boleh maju.', '2/5 — Attack! Select the pawn, then tap the RED tile. The attacker stays put; if the target dies you may advance.'),
    setup: s => { keep(s, [4, 11, 20, 27]); place(s, 11, 3, 4); place(s, 27, 3, 3); }, expect: a => a.type === 'attack' },
  { text: T('3/5 — Ability: pilih Knight, ketuk tombol ability, ketuk target (ungu), lalu Konfirmasi. Angka prediksi damage muncul sebelum konfirmasi.', '3/5 — Abilities: select the Knight, tap an ability button, tap a purple target, then Confirm. A damage preview shows before you commit.'),
    setup: s => { keep(s, [4, 1, 20, 27]); place(s, 1, 3, 4); place(s, 27, 3, 3); }, expect: a => a.type === 'ability' },
  { text: T('4/5 — Kill memberi poin (kill 2, assist 1). Pawn ini sudah cukup poin: pilih promosi!', '4/5 — Kills give points (kill 2, assist 1). This pawn has enough points: choose a promotion!'),
    // earlier steps remove this pawn from the board, so it has to be brought back alive and healthy
    setup: s => { keep(s, [4, 11, 20]); const u = s.units[11]; u.alive = true; u.hp = u.maxHp; u.st = []; u.pts = 4; place(s, 11, 3, 5); }, expect: a => a.type === 'promote' },
  { text: T('5/5 — Selesai! Ingat: satu aksi per giliran, CD dihitung dari giliranmu, status dari giliran lawan. Rebut King lawan atau unggul total HP di giliran ke-60.', '5/5 — Done! One action per turn; cooldowns tick on your turns, statuses on the opponent\'s. Take the enemy King or lead on total HP at turn 60.'),
    setup: s => keep(s, [4, 20]), expect: null },
];

// ---------- Tactics trainer: teaches WHEN and WHY, not just how ----------
import { applyAction, getLegalActions } from '../core/index.js';
const ringOf = p => Math.min(p & 7, p >> 3, 7 - (p & 7), 7 - (p >> 3));
const stat = (s, id, extra = {}) => ({ id, left: 2, by: 'b', src: 0, fresh: false, mods: { ...(s.__m?.[id] || {}), ...extra } });
// Does `unitId` survive the opponent's best reply? (simulates every enemy action)
const survives = (n, unitId) => {
  if (n.over) return n.units[unitId].alive;
  for (const b of getLegalActions(n)) if (!applyAction(n, b, { trusted: true }).nextState.units[unitId].alive) return false;
  return true;
};

export const lessons = [
  { text: T('1/5 — Musuh memakai Barrier dan Guard (lihat ikon di bidaknya). Pilih aksi terbaik untuk Rook-mu.', '1/5 — The enemy runs Barrier and Guard (see the icons on its piece). Pick the best action for your Rook.'),
    setup: s => { keep(s, [4, 0, 20, 16]); place(s, 0, 3, 4); place(s, 16, 3, 3); s.units[0].abil = ['B12', 'B02', 'B07']; s.units[0].cd = {}; s.units[16].abil = [];
      s.units[16].st = [{ id: 'barrier', left: 2, by: 'b', src: 16, fresh: false, mods: { absorb: 100 } }, { id: 'guard', left: 2, by: 'b', src: 16, fresh: false, mods: { damageTaken: -0.5, breakable: true } }]; },
    expect: (a, s) => a.type === 'ability' && a.abilityId === 'B12',
    hint: a => T('Serangan biasa dan Heavy Strike akan diserap Barrier (100) dan dikurangi Guard (−50%). Cari ability yang menembus keduanya.', 'Basic attacks and Heavy Strike get soaked by Barrier (100) and halved by Guard. Find the ability that ignores both.'),
    why: T('Breaker Strike menghancurkan Barrier dan mengabaikan Guard, jadi 35 damage penuh masuk ke HP. Aturan emas: baca status lawan dulu, lalu pilih alat yang menjawabnya — ability bukan sekadar "lebih kuat", tapi "lebih tepat".', 'Breaker Strike shatters Barrier and ignores Guard, so the full 35 hits HP. Rule of thumb: read the enemy\'s statuses first, then pick the tool that answers them — an ability is not just "stronger", it is "more fitting".') },
  { text: T('2/5 — Musuh hampir kalah. Pilih aksi yang MEMBUNUH Rook musuh (HP-nya tinggal 100).', '2/5 — The enemy is nearly dead. Pick the action that KILLS the enemy Rook (it has 100 HP left).'),
    setup: s => { keep(s, [4, 3, 20, 16]); place(s, 3, 3, 4); place(s, 16, 3, 3); s.units[3].abil = ['B02', 'B03', 'S16']; s.units[3].cd = {}; s.units[16].hp = 100; s.units[16].abil = []; },
    expect: (a, s) => applyAction(s, a).nextState.units[16].alive === false,
    hint: () => T('Serangan biasa Queen = 45 dan Heavy Strike = 55: keduanya meninggalkan Rook hidup. Adakah ability yang memberi bonus pada target HP rendah?', 'Queen basic = 45 and Heavy Strike = 55: both leave the Rook alive. Is there an ability with a bonus against low-HP targets?'),
    why: T('Execution memberi +60% jika HP target <40%: 80 × 1,6 = 128. Membunuh bukan sekadar mengurangi HP: kill memberi 2 poin menuju promosi, menghapus sumber damage, dan unit yang mati tidak bisa memberi tekanan lagi.', 'Execution gets +60% against targets under 40% HP: 80 × 1.6 = 128. A kill is more than lost HP: it earns 2 promotion points, removes a damage dealer, and a dead piece applies no more pressure.') },
  { text: T('3/5 — Bishop-mu (HP 40) akan dibunuh Queen musuh di lajur yang sama (damage 45). Pilih aksi yang membuatnya SELAMAT.', '3/5 — Your Bishop (40 HP) will be killed by the enemy Queen on the same file (45 damage). Pick an action that keeps it ALIVE.'),
    setup: s => { keep(s, [4, 2, 19, 20]); place(s, 2, 2, 4); place(s, 19, 2, 0); const b = s.units[2]; b.hp = 40; b.abil = ['B09', 'B07', 'B10', 'B08']; b.cd = {}; s.units[19].abil = []; },
    expect: (a, s) => survives(applyAction(s, a).nextState, 2),
    hint: () => T('Simulasi: setelah aksi itu, Queen musuh masih bisa membunuh Bishop. Ada beberapa jalan: menyembuhkan, mengurangi damage, menghindar, atau keluar dari garis serang.', 'Simulation: after that action the enemy Queen can still kill the Bishop. There are several ways: heal, cut damage, dodge, or leave the line of fire.'),
    why: T('Pertanyaan yang benar: "apa balasan terkuat lawan?" Bidak pendukung (heal/buff area) dan bidak yang hampir promosi bernilai lebih dari HP-nya saja, karena kehilangannya menghapus nilai masa depan. Heal +50, Guard −50%, Barrier 100, Evade, atau melangkah keluar garis — semuanya valid; pilih yang paling murah bagimu.', 'The right question is "what is the opponent\'s strongest reply?" Support pieces (heal/area buffs) and nearly-promoted pieces are worth more than their HP, since losing them deletes future value. Heal +50, Guard −50%, Barrier 100, Evade, or stepping off the line all work; pick the cheapest for you.') },
  { text: T('4/5 — Sudden Death aktif: petak merah menerima damage di akhir giliranmu, garis putus-putus oranye akan jadi merah sebentar lagi. Selamatkan Knight-mu.', '4/5 — Sudden Death is on: red tiles take damage at the end of your turn, dashed orange tiles turn red soon. Save your Knight.'),
    setup: s => { keep(s, [4, 1, 20]); s.opts.suddenDeath = true; s.turns.w = 45; s.turns.b = 45; place(s, 1, 1, 3); place(s, 4, 4, 5); place(s, 20, 4, 2); s.units[1].abil = []; s.units[20].abil = []; },
    expect: (a, s) => { const n = applyAction(s, a).nextState; return n.units[1].hp === s.units[1].hp; },
    hint: () => T('Knight masih di cincin yang kena damage 20 di akhir giliran ini. Pindahkan ke petak yang tidak merah.', 'The Knight is still on a ring that takes 20 damage at the end of this turn. Move it onto a non-red tile.'),
    why: T('Sudden Death bukan kejutan: cincin luar kena lebih dulu, lalu area bahaya melebar tiap beberapa giliran. Sebelum itu terjadi, geser pasukan ke tengah dan jaga King di area aman. Yang unggul posisi bisa memanfaatkannya: lawan terpaksa keluar dari persembunyian.', 'Sudden Death is no surprise: the outer ring is hit first, then the danger zone widens every few turns. Before it happens, shift your army inward and keep the King safe. The side with better position can exploit it: the opponent is forced out of hiding.') },
  { text: T('5/5 — Musuh punya Meteor (area 3×3). Pasukanmu berkelompok. Lindungi mereka sekaligus.', '5/5 — The enemy has Meteor (3×3 area). Your army is clustered. Protect them all at once.'),
    setup: s => { keep(s, [0, 8, 9, 4, 19, 20]); s.opts.suddenDeath = false; s.turns = { w: 0, b: 0 }; place(s, 0, 3, 5); place(s, 8, 2, 5); place(s, 9, 4, 5); place(s, 4, 4, 6); s.units[0].abil = ['S10', 'B02']; s.units[0].cd = {}; s.units[19].abil = ['S17']; place(s, 19, 3, 1); },
    expect: (a, s) => { const n = applyAction(s, a).nextState; return n.units.filter(u => u.owner === 'w' && u.alive && u.st.some(x => x.id === 'fortress')).length >= 3; },
    hint: () => T('Cari ability bertipe area pertahanan yang menutup banyak sekutu dalam radius 1.', 'Look for an area-defence ability that covers several allies within radius 1.'),
    why: T('Formasi rapat itu pedang bermata dua: buff area (Fortress −40%, Royal Command, Divine Barrier) hanya bernilai kalau sekutu berdekatan, tetapi musuh dengan Meteor/Shockwave/Earthquake juga menghukum formasi rapat. Rapatkan saat punya pertahanan area siap; renggang saat tidak.', 'A tight formation cuts both ways: area buffs (Fortress −40%, Royal Command, Divine Barrier) only pay off when allies are close, yet Meteor/Shockwave/Earthquake punish tight formations too. Close up when your area defence is ready; spread out when it is not.') },
];
