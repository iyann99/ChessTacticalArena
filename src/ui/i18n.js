import { R } from '../core/rules.js';

const S = {
  id: {
    title: 'Chess Tactical Arena', play: 'Mulai', customize: 'Kustomisasi', settings: 'Pengaturan', stats: 'Statistik', about: 'Tentang',
    back: 'Kembali', campaign: 'Campaign', custom: 'Custom', randomSkill: 'Random Skill', hotseat: 'Hot-seat (2 pemain)',
    start: 'Mulai Match', level: 'Level', world: 'Dunia', locked: 'Terkunci', stars: 'Bintang',
    yourTurn: 'Giliranmu', botThinking: 'Lawan berpikir…', turn: 'Giliran', pass: 'Lewati', cancel: 'Batal', confirm: 'Konfirmasi',
    advance: 'Maju ke petak target?', yes: 'Ya', no: 'Tidak', later: 'Nanti', promote: 'Promosi', bonus: '+10 Max HP (bonus)',
    menu: 'Menu', resume: 'Lanjut', quit: 'Keluar match', chat: 'Chat', mute: 'Bisukan BOT', hp: 'HP', dmg: 'Damage', pts: 'Poin',
    victory: 'Menang!', defeat: 'Kalah', draw: 'Seri', next: 'Level berikutnya', retry: 'Ulangi', toMenu: 'Ke menu',
    reasonKing: 'King lawan tumbang', reasonHard: 'Batas giliran tercapai (total HP)', unlocked: 'Terbuka',
    botLevel: 'Kesulitan BOT', counterAware: 'Counter-aware', timer: 'Timer giliran', off: 'Mati', on: 'Hidup', suddenDeath: 'Sudden Death', chatOpt: 'Chat', botFormation: 'Formasi BOT', std: 'Standar', rnd: 'Acak',
    army: 'Pasukan', abilities: 'Ability', statsTab: 'Stat', formation: 'Formasi', preset: 'Preset', validate: 'Validasi', save: 'Simpan', load: 'Muat', del: 'Hapus', name: 'Nama',
    language: 'Bahasa', sfxVol: 'Volume SFX', bgmVol: 'Volume BGM', haptics: 'Getar', colorblind: 'Mode buta warna', textSize: 'Ukuran teks', reduceMotion: 'Kurangi animasi',
    orientation: 'Orientasi', auto: 'Auto', landscape: 'Landscape', portrait: 'Portrait', fullscreen: 'Layar penuh', skin: 'Skin papan', exportSave: 'Ekspor save', importSave: 'Impor save', resetAll: 'Reset semua',
    rotate: 'Putar perangkat ke landscape agar lebih nyaman', games: 'Pertandingan', wins: 'Menang', losses: 'Kalah', kills: 'Kill', variant: 'Variasi',
    miss: 'MISS', blocked: 'BLOKIR', crit: 'CRIT!', promoted: 'PROMOSI!', revived: 'HIDUP!', cd: 'CD', range: 'Range', ready: 'Siap', once: '1x/match', special: 'Special', basic: 'Basic',
    warnProj: 'Tidak ada pertahanan terhadap proyektil (Mirror Guard/Evade/Smoke Veil).', warnBarrier: 'Tidak ada anti-barrier (Breaker Strike).', warnHeal: 'Tidak ada anti-heal (Wither Mark).', warnMove: 'Tidak ada jawaban untuk teleport (Anchor Seal/Spike Trap).', validOk: 'Loadout punya jawaban untuk ancaman umum.',
    aboutText: 'Catur taktis turn-based dengan HP, ability, dan promosi berbasis kill. Satu aksi per giliran, semua angka tetap, tanpa keberuntungan dalam combat.',
    pickPromo: 'Pilih promosi', pickDead: 'Pilih sekutu yang dihidupkan', passDevice: 'Serahkan perangkat ke pemain', ok: 'OK', selectUnit: 'Pilih bidak', noAbility: 'Tidak ada ability', worldName: ['Dataran', 'Hutan', 'Gurun', 'Es', 'Kegelapan'],
    sdIn: 'Sudden Death dalam', sdActive: 'Sudden Death cincin', teamHp: 'Total HP pasukan', limitIn: 'Sisa giliran', bestWas: 'Lebih baik', noTips: 'Tip habis untuk match ini', tipPromo: 'Ada bidak yang bisa dipromosikan. Ambil dulu, gratis dan tidak memakai aksi.', tipNone: 'Tidak ada saran yang jelas; pertahankan posisi.', missions: 'Misi', daily: 'Harian', specialM: 'Spesial', points: 'Poin', rankL: 'Pangkat', reroll: 'Ganti (1x/hari)', missionDone: 'Misi selesai', annotate: 'Anotasi gerakan', tipsOpt: 'Tombol tip', analyze: 'Analisis', analyzing: 'Menganalisis…', strategy: 'Strategi', marksL: 'Anotasi', policy: 'Tanpa streak dan tanpa penalti jika absen. Maksimal 3 misi harian; poin hanya menaikkan pangkat (tidak dibelanjakan).', tactics: 'Latihan Taktik', whyL: 'Mengapa?', nextL: 'Lanjut', tryAgain: 'Belum tepat — coba lagi.', progress: 'Progres', done: 'Selesai', total: 'Total',
    fxQuality: 'Kualitas efek', qAuto: 'Otomatis', qLow: 'Rendah', qMed: 'Sedang', qHigh: 'Tinggi', credits: 'Kredit', designer: 'Perancang & pengembang', license: 'Lisensi', version: 'Versi', source: 'Sumber di GitHub', thanks: 'Terima kasih sudah bermain!', encyclopedia: 'Ensiklopedia', tutorial: 'Tutorial', replays: 'Replay', noReplays: 'Belum ada replay. Selesaikan sebuah match dulu.', exitHint: 'Tekan back sekali lagi untuk keluar', saved: 'Tersimpan', continueMatch: 'Lanjutkan match', newMatch: 'Match baru', memoryOnly: 'Penyimpanan permanen tidak tersedia (mode privat); progres hilang saat tab ditutup.', theme: 'Mulai',
    pieces: { pawn: 'Pawn', knight: 'Knight', bishop: 'Bishop', rook: 'Rook', queen: 'Queen', king: 'King', wall: 'Dinding' }, elite: 'Elite',
    st: { guard: 'Guard', barrier: 'Barrier', evade: 'Evade', smoke: 'Smoke', chill: 'Chill', immobilize: 'Immobilize', wither: 'Wither', silence: 'Silence', mark: 'Mark', command: 'Command', fortress: 'Fortress', redirect: 'Redirect', mirror: 'Mirror', immune: 'Immune', resolve: 'Resolve' },
  },
  en: {
    title: 'Chess Tactical Arena', play: 'Play', customize: 'Customize', settings: 'Settings', stats: 'Statistics', about: 'About',
    back: 'Back', campaign: 'Campaign', custom: 'Custom', randomSkill: 'Random Skill', hotseat: 'Hot-seat (2 players)',
    start: 'Start Match', level: 'Level', world: 'World', locked: 'Locked', stars: 'Stars',
    yourTurn: 'Your turn', botThinking: 'Opponent thinking…', turn: 'Turn', pass: 'Pass', cancel: 'Cancel', confirm: 'Confirm',
    advance: 'Advance to the target tile?', yes: 'Yes', no: 'No', later: 'Later', promote: 'Promotion', bonus: '+10 Max HP (bonus)',
    menu: 'Menu', resume: 'Resume', quit: 'Quit match', chat: 'Chat', mute: 'Mute BOT', hp: 'HP', dmg: 'Damage', pts: 'Points',
    victory: 'Victory!', defeat: 'Defeat', draw: 'Draw', next: 'Next level', retry: 'Retry', toMenu: 'Main menu',
    reasonKing: 'Enemy King fell', reasonHard: 'Turn limit reached (total HP)', unlocked: 'Unlocked',
    botLevel: 'BOT difficulty', counterAware: 'Counter-aware', timer: 'Turn timer', off: 'Off', on: 'On', suddenDeath: 'Sudden Death', chatOpt: 'Chat', botFormation: 'BOT formation', std: 'Standard', rnd: 'Random',
    army: 'Army', abilities: 'Abilities', statsTab: 'Stats', formation: 'Formation', preset: 'Presets', validate: 'Validate', save: 'Save', load: 'Load', del: 'Delete', name: 'Name',
    language: 'Language', sfxVol: 'SFX volume', bgmVol: 'BGM volume', haptics: 'Haptics', colorblind: 'Colour-blind mode', textSize: 'Text size', reduceMotion: 'Reduce motion',
    orientation: 'Orientation', auto: 'Auto', landscape: 'Landscape', portrait: 'Portrait', fullscreen: 'Fullscreen', skin: 'Board skin', exportSave: 'Export save', importSave: 'Import save', resetAll: 'Reset all',
    rotate: 'Rotate your device to landscape for comfort', games: 'Games', wins: 'Wins', losses: 'Losses', kills: 'Kills', variant: 'Variant',
    miss: 'MISS', blocked: 'BLOCKED', crit: 'CRIT!', promoted: 'PROMOTED!', revived: 'REVIVED!', cd: 'CD', range: 'Range', ready: 'Ready', once: '1x/match', special: 'Special', basic: 'Basic',
    warnProj: 'No defence against projectiles (Mirror Guard/Evade/Smoke Veil).', warnBarrier: 'No anti-barrier (Breaker Strike).', warnHeal: 'No anti-heal (Wither Mark).', warnMove: 'No answer to teleports (Anchor Seal/Spike Trap).', validOk: 'Loadout answers the common threats.',
    aboutText: 'Turn-based tactical chess with HP, abilities and kill-based promotion. One action per turn, all numbers fixed, no luck in combat.',
    pickPromo: 'Choose promotion', pickDead: 'Choose ally to revive', passDevice: 'Hand the device to the next player', ok: 'OK', selectUnit: 'Select a piece', noAbility: 'No abilities', worldName: ['Plains', 'Forest', 'Desert', 'Ice', 'Darkness'],
    sdIn: 'Sudden Death in', sdActive: 'Sudden Death ring', teamHp: 'Team HP', limitIn: 'Turns left', bestWas: 'Better was', noTips: 'No tips left this match', tipPromo: 'You have a piece ready to promote. Take it first; it is free and uses no action.', tipNone: 'No clear suggestion; hold your position.', missions: 'Missions', daily: 'Daily', specialM: 'Special', points: 'Points', rankL: 'Rank', reroll: 'Swap (1x/day)', missionDone: 'Mission complete', annotate: 'Move annotations', tipsOpt: 'Tip button', analyze: 'Analyse', analyzing: 'Analysing…', strategy: 'Strategy', marksL: 'Annotations', policy: 'No streaks and no penalty for missing a day. At most 3 daily missions; points only raise your rank (nothing to spend).', tactics: 'Tactics Trainer', whyL: 'Why?', nextL: 'Next', tryAgain: 'Not quite — try again.', progress: 'Progress', done: 'Done', total: 'Total',
    fxQuality: 'Effects quality', qAuto: 'Auto', qLow: 'Low', qMed: 'Medium', qHigh: 'High', credits: 'Credits', designer: 'Design & development', license: 'License', version: 'Version', source: 'Source on GitHub', thanks: 'Thanks for playing!', encyclopedia: 'Encyclopedia', tutorial: 'Tutorial', replays: 'Replays', noReplays: 'No replays yet. Finish a match first.', exitHint: 'Press back again to exit', saved: 'Saved', continueMatch: 'Continue match', newMatch: 'New match', memoryOnly: 'Permanent storage unavailable (private mode); progress is lost when the tab closes.', theme: 'Start',
    pieces: { pawn: 'Pawn', knight: 'Knight', bishop: 'Bishop', rook: 'Rook', queen: 'Queen', king: 'King', wall: 'Wall' }, elite: 'Elite',
    st: { guard: 'Guard', barrier: 'Barrier', evade: 'Evade', smoke: 'Smoke', chill: 'Chill', immobilize: 'Immobilize', wither: 'Wither', silence: 'Silence', mark: 'Mark', command: 'Command', fortress: 'Fortress', redirect: 'Redirect', mirror: 'Mirror', immune: 'Immune', resolve: 'Resolve' },
  },
};
let lang = 'id';
export const setLang = l => { lang = S[l] ? l : 'id'; };
export const getLang = () => lang;
export const t = k => S[lang][k] ?? S.en[k] ?? k;
export const tp = type => S[lang].pieces[type] || type;
export const ts = id => S[lang].st[id] || id;

const OPNAMES = {
  id: { damage: 'Damage', heal: 'Heal', shield: 'Barrier', push: 'Dorong', pull: 'Tarik', move: 'Pindah', teleport: 'Teleport', swap: 'Tukar posisi', createZone: 'Zona', spawnWall: 'Dinding', reviveUnit: 'Hidupkan', resetCooldown: 'Reset CD', reduceCooldown: 'Kurangi CD', cleanse: 'Hapus debuff' },
  en: { damage: 'Damage', heal: 'Heal', shield: 'Barrier', push: 'Push', pull: 'Pull', move: 'Move', teleport: 'Teleport', swap: 'Swap', createZone: 'Zone', spawnWall: 'Wall', reviveUnit: 'Revive', resetCooldown: 'Reset CD', reduceCooldown: 'Reduce CD', cleanse: 'Cleanse' },
};
// Descriptions are generated from the ability data so adding JSON never needs new strings.
export function describeAbility(def) {
  const parts = [];
  for (const e of def.effects) {
    let s = OPNAMES[lang][e.op] || e.op;
    if (e.value != null) s += ' ' + e.value;
    if (e.op === 'applyStatus') s = `${ts(e.status)} ${e.duration}`;
    if (e.op === 'push') s += ' ' + e.tiles;
    if (e.op === 'reduceCooldown') s += ' ' + e.amount;
    if (e.op === 'reviveUnit') s += ` ${e.hpPct * 100}% HP`;
    if (e.area) s += ` r${e.area.radius}`;
    parts.push(s);
  }
  const T = def.target;
  const rng = T.kind === 'self' ? 'self' : `${t('range')} ${T.range}`;
  return `${parts.join(' · ')} — ${rng} · ${t('cd')} ${def.cooldown}${def.oncePerMatch ? ' · ' + t('once') : ''}`;
}
export const abilityName = (def, map) => map?.abilities?.[def.id]?.name || def.name;
export { R };
