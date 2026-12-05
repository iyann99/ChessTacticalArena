import { createEngine, makeNoise, sampleGain } from './sfxEngine.js';

const BASE = './assets/chess-tactical-arena-audio/';
const ext = (() => { try { return new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3'; } catch { return 'mp3'; } })();
let sfxVol = 0.8, bgmVol = 0.4, unlocked = false, bgm = null, bgmName = null;
let ctx = null, bus = null, engine = null, noise = null, data = { recipes: {}, abilities: {} };
const buffers = new Map(), loading = new Map();
const SAMPLES = ['area', 'buff', 'chat_pop', 'cooldown_ready', 'crit', 'dash', 'debuff', 'deselect', 'heal', 'hit_heavy', 'hit_light', 'hook', 'invalid', 'kill', 'lose', 'move', 'projectile', 'promote', 'revive', 'select', 'shield', 'slash', 'sudden_death', 'teleport', 'trap', 'turn_start', 'ui_back', 'ui_click', 'wall', 'win'];

export const init = d => { data = d; };
export const abilitySfx = (id, fallback) => data.abilities[id] || fallback;
export function setVolumes(s, b) { sfxVol = s; bgmVol = b; if (bus) bus.gain.value = s; if (bgm) bgm.volume = bgmVol; }

function ensure() {
  if (ctx) return true;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  // Master limiter-ish compressor: lets thick layered hits stay loud without clipping.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.14;
  bus = ctx.createGain(); bus.gain.value = sfxVol;
  const master = ctx.createGain(); master.gain.value = 0.85; // headroom: layered hits otherwise peak above 0 dBFS
  bus.connect(comp); comp.connect(master); master.connect(ctx.destination);
  noise = makeNoise(ctx);
  engine = createEngine(ctx, bus, buffers, noise);
  return true;
}
async function load(name) {
  if (buffers.has(name)) return;
  if (!loading.has(name)) {
    loading.set(name, fetch(`${BASE}sfx/${name}.${ext}`).then(r => r.arrayBuffer()).then(a => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej)))
      .then(b => { b._gain = sampleGain(b); buffers.set(name, b); }).catch(() => {}));
  }
  await loading.get(name);
}
// Browsers block audio until a gesture: called from the first tap.
export function unlock() {
  unlocked = true;
  if (ensure()) { if (ctx.state === 'suspended') ctx.resume(); SAMPLES.forEach(load); }
  if (bgmName && bgm && bgm.paused && bgmVol > 0) bgm.play().catch(() => {});
}

export function sfx(name) {
  if (!name || !unlocked || sfxVol <= 0 || !ensure()) return;
  const layers = data.recipes[name] || (buffers.has(name) ? [{ sample: name }] : null);
  if (layers) engine.play(layers, ctx.currentTime + 0.005);
}
export function music(name) {
  if (name === bgmName) return;
  if (bgm) bgm.pause();
  bgmName = name;
  if (!name) { bgm = null; return; }
  bgm = new Audio(`${BASE}bgm/${name}.${ext}`);
  bgm.loop = true; bgm.volume = bgmVol;
  if (unlocked && bgmVol > 0) bgm.play().catch(() => {});
}
export function pauseMusic(p) { if (bgm) { if (p) bgm.pause(); else if (unlocked && bgmVol > 0) bgm.play().catch(() => {}); } }
