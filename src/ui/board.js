import { img, imgSync, preload, onImageLoaded, piecePath, overlayPath, skinBoard, url } from './assets.js';
import { R } from '../core/rules.js';
import { suddenDeathRings } from '../core/turn.js';
import { ringOf } from '../core/movement.js';
import { t } from './i18n.js';
import { mulberry } from '../core/rng.js';
import { sfx, abilitySfx } from '../platform/audio.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const VB = 1120, FIELD = 72, CELL = 122; // board.svg geometry
// Quality tiers trade glow/particles/resolution for frame time on weak GPUs.
export const QUALITY = {
  low: { dpr: 1.25, parts: 0.3, additive: 0, streaks: false, shake: 0.7 },
  medium: { dpr: 1.6, parts: 0.7, additive: 1, streaks: false, shake: 1 },
  high: { dpr: 2, parts: 1.25, additive: 2, streaks: true, shake: 1.15 },
};
export function resolveQuality(setting) {
  if (QUALITY[setting]) return setting;
  const n = globalThis.navigator || {}, cores = n.hardwareConcurrency || 4, mem = n.deviceMemory || 4;
  return cores <= 4 || mem <= 2 ? 'low' : cores <= 6 || mem <= 4 ? 'medium' : 'high';
}
const LINE_FX = new Set(['energy_projectile', 'holy_beam', 'dash_trail', 'hook_chain', 'root_chain']);
const ROT_FX = new Set(['slash', 'heavy_slash']);
const ease = x => 1 - (1 - x) * (1 - x);

export class BoardView {
  constructor(canvas, ctxInfo) {
    this.c = canvas; this.g = canvas.getContext('2d');
    Object.assign(this, { map: ctxInfo.map, fxMan: ctxInfo.fxManifest, opts: ctxInfo.opts, skin: ctxInfo.opts.skin || 'classic' });
    this.fxById = {}; for (const e of this.fxMan.effects) this.fxById[e.id] = e;
    this.s = null; this.flip = false; this.hl = {}; this.preview = new Map();
    this.q = QUALITY[resolveQuality(ctxInfo.opts.fxQuality)]; this.rcache = new Map();
    this.decals = []; this.lastDraw = 0;
    this.parts = []; this.rings = []; this.cam = null; this.zoom = null; this.flash = null;
    this.hold = {}; this.moves = {}; this.shake = {}; this.sprites = []; this.floats = []; this.ghosts = []; this.dispHp = {};
    this.raf = 0; this.busy = 0; this.ready = false; this.t0 = performance.now();
    this.offImg = onImageLoaded(() => this.kick());
    this.bg = null; img(skinBoard(this.skin)).then(i => { this.bg = i; this.kick(); });
    this.resize();
  }
  // Drawing before art is decoded shows HP bars on an empty board, so the first frame waits for these.
  async preload() {
    const P = [skinBoard(this.skin), ...['highlight-move', 'highlight-attack', 'highlight-ability', 'highlight-selected', 'marker-trap', 'wall-segment', 'hazard-sudden-death'].map(overlayPath)];
    for (const o of ['w', 'b']) for (const ty of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']) P.push(piecePath(ty, o));
    for (const v of Object.values(R().units.variants)) for (const a of Object.values(v.assets)) P.push(piecePath('', '', a));
    for (const m of Object.values(this.map.statuses)) P.push(m.icon);
    for (const e of this.fxMan.effects) P.push('chess-tactical-arena-fx/' + e.spriteSheet);
    await preload(P);
    this.ready = true; this.kick();
  }
  destroy() { this.offImg(); cancelAnimationFrame(this.raf); }
  // SVGs are re-rasterised by the browser on every drawImage at a new scale; cache one bitmap per (art, size).
  raster(path, w) {
    const key = path + '@' + w;
    let c = this.rcache.get(key);
    if (c) return c;
    const i = imgSync(path); if (!i) return null;
    c = document.createElement('canvas'); c.width = c.height = w;
    c.getContext('2d').drawImage(i, 0, 0, w, w);
    this.rcache.set(key, c);
    return c;
  }
  resize() {
    const r = this.c.parentElement.getBoundingClientRect();
    const size = Math.max(160, Math.floor(Math.min(r.width, r.height)));
    const dpr = Math.min(this.q.dpr, globalThis.devicePixelRatio || 1);
    const px = Math.floor(size * dpr);
    if (this.c.width !== px) {
      this.c.style.width = this.c.style.height = size + 'px';
      this.rcache.clear();
      this.c.width = this.c.height = px; // assigning width clears the canvas, so redraw synchronously (no black flash)
    }
    this.S = this.c.width; this.k = this.S / VB; this.cell = CELL * this.k; this.o = FIELD * this.k;
    this.draw(performance.now()); this.kick();
  }
  setState(s) { this.s = s; for (const u of s.units) if (this.dispHp[u.id] === undefined) this.dispHp[u.id] = u.hp; this.kick(); }
  syncHp() { for (const u of this.s.units) this.dispHp[u.id] = u.hp; this.kick(); }
  setHighlights(h) { this.hl = h || {}; this.hl.pulse = !!((h?.moves?.size) || (h?.attacks?.size) || (h?.abilities?.size)); this.kick(); }
  setPreview(m) { this.preview = m || new Map(); this.kick(); }
  setFlip(f) { this.flip = f; this.kick(); }
  scale() { return this.opts.reduceMotion ? 0.3 : 1; }

  xyOf(pos) { let x = pos & 7, y = pos >> 3; if (this.flip) { x = 7 - x; y = 7 - y; } return [this.o + x * this.cell, this.o + y * this.cell]; }
  centerOf(pos) { const [x, y] = this.xyOf(pos); return [x + this.cell / 2, y + this.cell / 2]; }
  tileAt(cx, cy) {
    const r = this.c.getBoundingClientRect();
    const px = (cx - r.left) * (this.c.width / r.width), py = (cy - r.top) * (this.c.height / r.height);
    let x = Math.floor((px - this.o) / this.cell), y = Math.floor((py - this.o) / this.cell);
    if (x < 0 || y < 0 || x > 7 || y > 7) return -1;
    if (this.flip) { x = 7 - x; y = 7 - y; }
    return y * 8 + x;
  }

  kick() { if (!this.raf) this.raf = requestAnimationFrame(() => this.frame()); }
  frame() {
    this.raf = 0;
    const now = performance.now();
    // Decals alone (a slow lava glow) don't need 60 fps: throttle to ~30 so idle boards stay cheap on weak devices.
    const busyAnim = this.sprites.length || this.floats.length || this.parts.length || this.rings.length || Object.keys(this.moves).length || Object.keys(this.shake).length || this.busy || this.ghosts.length || (this.cam && now - this.cam.t0 < this.cam.dur) || (this.flash && now - this.flash.t0 < this.flash.dur) || this.hl.pulse;
    if (!busyAnim && this.decals.length && now - this.lastDraw < 33) { this.raf = requestAnimationFrame(() => this.frame()); return; }
    this.lastDraw = now;
    this.draw(now);
    this.decals = this.decals.filter(d => now - d.t0 < d.life);
    this.sprites = this.sprites.filter(s => now - s.t0 < s.dur);
    this.floats = this.floats.filter(f => now - f.t0 < f.dur);
    this.ghosts = this.ghosts.filter(f => now - f.t0 < f.dur);
    this.parts = this.parts.filter(q => now - q.t0 < q.life);
    this.rings = this.rings.filter(q => now - q.t0 < q.dur);
    const fxOn = this.parts.length || this.rings.length || (this.cam && now - this.cam.t0 < this.cam.dur) || (this.zoom && now - this.zoom.t0 < this.zoom.dur) || (this.flash && now - this.flash.t0 < this.flash.dur);
    for (const id of Object.keys(this.moves)) if (now - this.moves[id].t0 >= this.moves[id].dur) delete this.moves[id];
    for (const id of Object.keys(this.shake)) if (now - this.shake[id] > 260) delete this.shake[id];
    const hpAnim = this.s && this.s.units.some(u => this.dispHp[u.id] !== u.hp && u.alive);
    if (fxOn || this.decals.length || this.sprites.length || this.floats.length || this.ghosts.length || Object.keys(this.moves).length || Object.keys(this.shake).length || this.busy || hpAnim || this.hl.pulse) this.kick();
  }

  drawOverlay(name, pos, alpha = 1) {
    const i = this.raster(overlayPath(name), Math.round(this.cell)); if (!i) return;
    const [x, y] = this.xyOf(pos);
    this.g.globalAlpha = alpha; this.g.drawImage(i, x, y); this.g.globalAlpha = 1;
  }
  mark(pos, shape, color) { // colour-blind aid: distinct shapes per highlight type
    const [cx, cy] = this.centerOf(pos), r = this.cell * 0.14, g = this.g;
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = this.cell * 0.04;
    g.beginPath();
    if (shape === 'dot') g.arc(cx, cy, r * 0.8, 0, 7);
    else if (shape === 'x') { g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); }
    else { g.moveTo(cx, cy - r * 1.2); g.lineTo(cx + r * 1.2, cy); g.lineTo(cx, cy + r * 1.2); g.lineTo(cx - r * 1.2, cy); g.closePath(); }
    shape === 'dot' ? g.fill() : g.stroke();
    g.restore();
  }

  draw(now) {
    const g = this.g, s = this.s, c = this.cell;
    g.clearRect(0, 0, this.S, this.S);
    g.save();
    let sx = 0, sy = 0, zs = 1;
    if (this.cam && now - this.cam.t0 < this.cam.dur) { const a = 1 - (now - this.cam.t0) / this.cam.dur, m = this.cam.amp * a * c; sx = (Math.random() - 0.5) * 2 * m; sy = (Math.random() - 0.5) * 2 * m; }
    if (this.zoom && now - this.zoom.t0 < this.zoom.dur) zs = 1 + this.zoom.amp * Math.sin(Math.PI * (now - this.zoom.t0) / this.zoom.dur);
    g.translate(this.S / 2 + sx, this.S / 2 + sy); g.scale(zs, zs); g.translate(-this.S / 2, -this.S / 2);
    const bgc = this.raster(skinBoard(this.skin), this.S);
    if (bgc) g.drawImage(bgc, 0, 0);
    if (!s || !this.ready) { g.restore(); return; }
    // sudden-death hazard
    // Show what will actually hit at the end of THIS turn (ahead=1), and warn about the next expansion 2 turns out.
    const k = Math.max(suddenDeathRings(s, s.cur, 1), suddenDeathRings(s, s.cur === 'w' ? 'b' : 'w', 0)), kw = suddenDeathRings(s, s.cur, 3);
    if (k >= 0 || kw >= 0) for (let p = 0; p < 64; p++) {
      const rg = ringOf(p);
      if (rg <= k) {
        this.drawOverlay('hazard-sudden-death', p, 0.55);
        if (this.q.additive > 0 && !this.opts.reduceMotion) { const [hx, hy] = this.centerOf(p), pu = 0.5 + 0.5 * Math.sin(now / 420 + p * 1.7); const gr = g.createRadialGradient(hx, hy, 0, hx, hy, c * 0.6); gr.addColorStop(0, `rgba(255,70,30,${0.10 + 0.14 * pu})`); gr.addColorStop(1, 'rgba(255,70,30,0)'); g.fillStyle = gr; g.fillRect(hx - c / 2, hy - c / 2, c, c); }
      } else if (rg <= kw) { // upcoming ring: dashed warning, not yet damaging
        const [x, y] = this.xyOf(p); g.save(); g.strokeStyle = 'rgba(255,150,60,.75)'; g.lineWidth = Math.max(1.5, c * 0.03); g.setLineDash([c * 0.12, c * 0.1]); g.strokeRect(x + 3, y + 3, c - 6, c - 6); g.restore();
      }
    }
    // zones
    for (const z of s.zones) {
      for (const p of z.tiles) {
        const [x, y] = this.xyOf(p);
        if (z.kind === 'trap') this.drawOverlay('marker-trap', p, z.owner === s.cur ? 0.95 : 0.6);
        else if (z.kind === 'anchorSeal') { g.fillStyle = 'rgba(150,90,255,.22)'; g.fillRect(x, y, c, c); g.strokeStyle = 'rgba(190,150,255,.8)'; g.lineWidth = 2; g.strokeRect(x + 3, y + 3, c - 6, c - 6); }
        else if (z.kind === 'portal') { const [cx, cy] = this.centerOf(p); g.strokeStyle = '#6ee7ff'; g.lineWidth = c * 0.06; g.beginPath(); g.ellipse(cx, cy, c * 0.3, c * 0.38, 0, 0, 7); g.stroke(); }
      }
    }
    for (const d of this.decals) this.drawDecal(d, now);
    // highlights
    const h = this.hl, pl = h.pulse ? 0.7 + 0.25 * Math.sin((now - this.t0) / 260) : 0.9;
    if (h.selected != null) this.drawOverlay('highlight-selected', h.selected);
    const cb = this.opts.colorblind;
    for (const p of h.moves || []) { this.drawOverlay('highlight-move', p, pl); if (cb) this.mark(p, 'dot', '#7CFC9A'); }
    for (const p of h.attacks || []) { this.drawOverlay('highlight-attack', p, pl); if (cb) this.mark(p, 'x', '#ff7a7a'); }
    for (const p of h.abilities || []) { this.drawOverlay('highlight-ability', p, pl); if (cb) this.mark(p, 'dia', '#b79bff'); }
    if (h.pending != null) { const [x, y] = this.xyOf(h.pending); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(x + 2, y + 2, c - 4, c - 4); }
    // units
    for (const u of s.units) if (u.alive) this.drawUnit(u, now);
    // Units killed by the action being played stay visible until their kill event, so hits can be seen landing.
    for (const id of Object.keys(this.hold)) { const u = this.hold[id]; this.drawUnitAt(u, u.pos, now, false); }
    for (const gh of this.ghosts) { const a = 1 - (now - gh.t0) / gh.dur; g.globalAlpha = Math.max(0, a); this.drawUnitAt(gh.u, gh.pos, now, true); g.globalAlpha = 1; }
    // sprites
    for (const sp of this.sprites) this.drawSprite(sp, now);
    // preview labels
    for (const [p, v] of this.preview) this.label(p, v.text, v.color);
    // particles + shock rings (additive so they glow over the art)
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const q of this.parts) {
      const age = (now - q.t0) / 1000, a = 1 - (now - q.t0) / q.life; if (a <= 0) continue;
      g.globalAlpha = a; g.fillStyle = q.color;
      g.beginPath(); g.arc(q.x + q.vx * age, q.y + q.vy * age + q.g * age * age, q.size * (0.5 + a * 0.5), 0, 7); g.fill();
    }
    for (const q of this.rings) {
      const a = (now - q.t0) / q.dur; if (a < 0) continue;
      g.globalAlpha = (1 - a) * 0.9; g.strokeStyle = q.color; g.lineWidth = c * 0.09 * (1 - a) + 1;
      g.beginPath(); g.arc(q.x, q.y, c * q.r * ease(a), 0, 7); g.stroke();
      if (q.streaks && this.q.streaks) {
        g.lineWidth = c * 0.05 * (1 - a) + 1;
        for (let k = 0; k < q.streaks; k++) {
          const ang = (k / q.streaks) * 6.283 + q.t0 % 1, r0 = c * q.r * ease(a) * 0.7, r1 = c * q.r * ease(a) * 1.5;
          g.beginPath(); g.moveTo(q.x + Math.cos(ang) * r0, q.y + Math.sin(ang) * r0); g.lineTo(q.x + Math.cos(ang) * r1, q.y + Math.sin(ang) * r1); g.stroke();
        }
      }
    }
    g.restore();
    // floaters
    for (const f of this.floats) {
      const a = (now - f.t0) / f.dur; if (a < 0) continue;
      const [cx, cy] = this.centerOf(f.pos);
      g.save(); g.globalAlpha = a < 0.7 ? 1 : 1 - (a - 0.7) / 0.3;
      g.font = `800 ${c * f.size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = c * 0.08; g.strokeStyle = 'rgba(0,0,0,.85)'; g.fillStyle = f.color;
      const y = cy - c * 0.2 - ease(a) * c * 0.7, sc = a < 0.12 ? 0.6 + a / 0.12 * 0.5 : 1.1 - Math.min(0.1, (a - 0.12));
      g.translate(cx, y); g.scale(sc, sc); g.strokeText(f.text, 0, 0); g.fillText(f.text, 0, 0);
      g.restore();
    }
    g.restore();
    if (this.flash && now - this.flash.t0 < this.flash.dur) { g.globalAlpha = this.flash.a * (1 - (now - this.flash.t0) / this.flash.dur); g.fillStyle = this.flash.color; g.fillRect(0, 0, this.S, this.S); g.globalAlpha = 1; }
  }
  label(pos, text, color) {
    const g = this.g, [cx, cy] = this.centerOf(pos), c = this.cell;
    g.save(); g.font = `800 ${c * 0.26}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(text).width + c * 0.2;
    g.fillStyle = 'rgba(10,12,20,.82)'; g.beginPath(); g.roundRect(cx - w / 2, cy - c * 0.62, w, c * 0.3, c * 0.1); g.fill();
    g.fillStyle = color; g.fillText(text, cx, cy - c * 0.47); g.restore();
  }
  drawUnit(u, now) {
    const m = this.moves[u.id];
    let pos = u.pos, off = null;
    if (m) { const a = ease(Math.min(1, (now - m.t0) / m.dur)); const [fx, fy] = this.xyOf(m.from), [tx, ty] = this.xyOf(m.to); off = [fx + (tx - fx) * a, fy + (ty - fy) * a]; }
    this.drawUnitAt(u, pos, now, false, off);
  }
  drawUnitAt(u, pos, now, ghost, off) {
    const g = this.g, c = this.cell;
    let [x, y] = off || this.xyOf(pos);
    if (this.shake[u.id] && !this.opts.reduceMotion) x += Math.sin((now - this.shake[u.id]) / 18) * c * 0.06;
    if (u.type === 'wall') {
      const i = this.raster(overlayPath('wall-segment'), Math.round(c)); if (i) g.drawImage(i, x, y);
    } else {
      const va = u.variant && R().units.variants[u.variant]?.assets[u.owner];
      const pad = c * 0.06, i = this.raster(piecePath(u.type, u.owner, va), Math.round(c - pad * 2));
      if (i) g.drawImage(i, x + pad, y + pad);
      if (u.elite) { g.fillStyle = '#ffd24a'; g.strokeStyle = '#000'; g.lineWidth = c * 0.03; g.font = `700 ${c * 0.26}px system-ui`; g.textAlign = 'right'; g.textBaseline = 'top'; g.strokeText('★', x + c * 0.96, y + c * 0.02); g.fillText('★', x + c * 0.96, y + c * 0.02); }
    }
    if (ghost) return;
    // hp bar
    const hp = this.dispHp[u.id] ?? u.hp;
    const d = hp + (u.hp - hp) * 0.18; this.dispHp[u.id] = Math.abs(u.hp - d) < 0.6 ? u.hp : d;
    const f = Math.max(0, Math.min(1, hp / u.maxHp)), bw = c * 0.8, bx = x + c * 0.1, by = y + c * 0.9;
    g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(bx - 1, by - 1, bw + 2, c * 0.075 + 2);
    g.fillStyle = f > 0.5 ? '#4ade80' : f > 0.25 ? '#facc15' : '#ef4444'; g.fillRect(bx, by, bw * f, c * 0.075);
    const bar = u.st.find(s => s.id === 'barrier');
    if (bar) { g.fillStyle = '#60a5fa'; g.fillRect(bx, by - c * 0.045, Math.min(bw, bw * bar.mods.absorb / u.maxHp), c * 0.04); }
    // status icons
    let n = 0;
    for (const st of u.st.slice(0, 4)) {
      const ic = this.statusIcon(st.id);
      const sz = c * 0.24, i = ic && this.raster(ic, Math.round(sz));
      if (i) { g.drawImage(i, x + c * 0.02 + n * sz * 0.95, y + c * 0.02); n++; }
    }
  }
  statusIcon(id) {
    const m = this.map.statuses, d = R().statuses[id];
    return (m[id] || m[d?.icon] || m.buff)?.icon;
  }
  drawSprite(sp, now) {
    const a = (now - sp.t0) / sp.dur; if (a < 0) return;
    const e = sp.e, fi = Math.min(e.frameCount - 1, Math.floor(a * e.frameCount));
    const i = imgSync(sp.sheet); if (!i) return;
    const g = this.g;
    const frame = [fi * e.frameWidth, 0, e.frameWidth, e.frameHeight];
    if (sp.line) {
      // Sheets are authored left-to-right: stretch across the whole path and rotate to the firing direction.
      const [ax, ay] = this.centerOf(sp.line.from), [bx, by] = this.centerOf(sp.pos);
      const len = Math.hypot(bx - ax, by - ay) + this.cell * 0.5, ang = Math.atan2(by - ay, bx - ax);
      g.save(); g.translate((ax + bx) / 2, (ay + by) / 2); g.rotate(ang);
      g.drawImage(i, ...frame, -len / 2, -this.cell * 0.55, len, this.cell * 1.1);
      if (this.q.additive) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.8; g.drawImage(i, ...frame, -len / 2, -this.cell * 0.8, len, this.cell * 1.6); }
      g.restore(); return;
    }
    const [cx, cy] = this.centerOf(sp.pos), sz = this.cell * sp.scale;
    g.save(); g.translate(cx, cy); if (sp.angle) g.rotate(sp.angle);
    g.drawImage(i, ...frame, -sz / 2, -sz / 2, sz, sz);
    if (this.q.additive) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.65; const s2 = sz * 1.3; g.drawImage(i, ...frame, -s2 / 2, -s2 / 2, s2, s2); }
    if (this.q.additive > 1) { g.globalAlpha = 0.35; const s3 = sz * 1.7; g.drawImage(i, ...frame, -s3 / 2, -s3 / 2, s3, s3); }
    g.restore();
  }

  // ---- tile decals (visual only; no gameplay effect) ----
  // kinds: lava (cools and fades), crack, frost, scorch, scuff, ash. Shapes are seeded so they stay stable across frames.
  decal(pos, kind, life, o = {}) {
    const rnd = mulberry((pos * 2654435761 + kind.length * 97 + Math.floor(performance.now())) >>> 0);
    const d = { pos, kind, life: life * (this.opts.reduceMotion ? 0.6 : 1), fade: Math.min(life * 0.35, o.fade ?? 3000), t0: performance.now(), s: o.size ?? 1, pts: [], cr: [] };
    const n = 11;
    for (let i = 0; i < n; i++) d.pts.push([i / n * 6.283, 0.62 + rnd() * 0.3]);
    const cn = kind === 'crack' ? 5 : 4;
    for (let i = 0; i < cn; i++) { const a = rnd() * 6.283, seg = []; let r = 0.12, ang = a; for (let k = 0; k < 4; k++) { r += 0.1 + rnd() * 0.1; ang += (rnd() - 0.5) * 0.7; seg.push([Math.cos(ang) * r, Math.sin(ang) * r]); } d.cr.push(seg); }
    this.decals.push(d); if (this.decals.length > 40) this.decals.shift(); this.kick();
  }
  drawDecal(d, now) {
    const age = now - d.t0, g = this.g, c = this.cell;
    const fa = Math.min(1, Math.max(0, (d.life - age) / d.fade)), ia = Math.min(1, age / 220);
    const a = fa * ia; if (a <= 0) return;
    const [cx, cy] = this.centerOf(d.pos), R = c * 0.5 * d.s, hi = this.q.additive > 0 && !this.opts.reduceMotion;
    const blob = (r) => { g.beginPath(); d.pts.forEach(([an, k], i) => { const x = cx + Math.cos(an) * R * k * r, y = cy + Math.sin(an) * R * k * r * 0.92; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
    g.save(); g.beginPath(); const [x0, y0] = this.xyOf(d.pos); g.rect(x0, y0, c, c); g.clip();
    if (d.kind === 'lava') {
      const heat = Math.max(0, Math.min(1, (d.life - age) / (d.life * 0.75)));  // 1 = molten, 0 = cooled crust
      const pulse = hi ? 0.85 + 0.15 * Math.sin(now / 170 + d.pos) : 1;
      g.globalAlpha = a * 0.92; g.fillStyle = heat > 0.15 ? '#1a0d08' : '#3a342f'; blob(1.12); g.fill();      // scorched rim
      const grad = g.createRadialGradient(cx, cy, R * 0.05, cx, cy, R * 0.85);
      const hot = Math.round(255 * heat);
      grad.addColorStop(0, `rgba(255,${180 + Math.round(60 * heat)},${60 + Math.round(60 * heat)},${0.95 * heat * pulse})`);
      grad.addColorStop(0.55, `rgba(${hot},${Math.round(90 * heat)},20,${0.8 * heat * pulse})`);
      grad.addColorStop(1, 'rgba(40,12,6,0)');
      g.globalAlpha = a; g.fillStyle = grad; blob(0.96); g.fill();
      if (this.q.parts >= 0.7) { g.strokeStyle = `rgba(255,${120 + Math.round(100 * heat)},40,${0.85 * heat})`; g.lineWidth = Math.max(1, c * 0.02); for (const sg of d.cr) { g.beginPath(); g.moveTo(cx, cy); for (const [px, py] of sg) g.lineTo(cx + px * R * 1.7, cy + py * R * 1.7); g.stroke(); } }
      if (hi && heat > 0.3 && Math.sin(now / 90 + d.pos * 3) > 0.92) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,200,90,.7)'; g.beginPath(); g.arc(cx + Math.cos(now / 400 + d.pos) * R * 0.5, cy - R * 0.4, c * 0.03, 0, 7); g.fill(); }
    } else if (d.kind === 'crack') {
      g.globalAlpha = a * 0.85; g.lineCap = 'round';
      for (const sg of d.cr) { g.strokeStyle = 'rgba(15,10,8,.9)'; g.lineWidth = c * 0.045; g.beginPath(); g.moveTo(cx, cy); for (const [px, py] of sg) g.lineTo(cx + px * R * 2, cy + py * R * 2); g.stroke(); g.strokeStyle = 'rgba(255,170,90,.35)'; g.lineWidth = c * 0.012; g.stroke(); }
    } else if (d.kind === 'frost') {
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.95); grad.addColorStop(0, 'rgba(220,245,255,.65)'); grad.addColorStop(1, 'rgba(120,190,255,0)');
      g.globalAlpha = a; g.fillStyle = grad; blob(1); g.fill();
      g.strokeStyle = 'rgba(235,250,255,.9)'; g.lineWidth = Math.max(1, c * 0.015);
      for (let k = 0; k < 6; k++) { const an = k * 1.047; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * R * 0.7, cy + Math.sin(an) * R * 0.7); g.stroke(); }
    } else if (d.kind === 'scorch') {
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, R); grad.addColorStop(0, 'rgba(10,6,4,.7)'); grad.addColorStop(1, 'rgba(10,6,4,0)');
      g.globalAlpha = a; g.fillStyle = grad; blob(1.1); g.fill();
    } else { // scuff / ash: soft pale smudge
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, R); grad.addColorStop(0, d.kind === 'ash' ? 'rgba(210,210,215,.35)' : 'rgba(190,165,130,.4)'); grad.addColorStop(1, 'rgba(190,165,130,0)');
      g.globalAlpha = a; g.fillStyle = grad; blob(1); g.fill();
    }
    g.restore();
  }
  aoeDecals(center, radius, kind, life, o) {
    const [cx, cy] = [center & 7, center >> 3];
    for (let y = cy - radius; y <= cy + radius; y++) for (let x = cx - radius; x <= cx + radius; x++) if (x >= 0 && x < 8 && y >= 0 && y < 8) {
      const p = y * 8 + x, centre = p === center;
      this.decal(p, kind, life * (centre ? 1.15 : 1), { ...o, size: (o?.size ?? 1) * (centre ? 1.15 : 0.95) });
    }
  }
  // Decals follow the ability's own timing: the meteor lands ~0.5 s after cast, so its crater waits for impact.
  tileFx(e) {
    const later = (ms, fn) => setTimeout(fn, ms * this.scale());
    switch (e.id) {
      case 'S17': later(520, () => this.aoeDecals(e.to, 1, 'lava', 14000, { fade: 4000 })); break;
      case 'S11': later(120, () => this.aoeDecals(e.from, 2, 'crack', 9000, { fade: 3000 })); break;
      case 'S09': later(150, () => this.decal(e.to, 'frost', 7000, { size: 1.1 })); break;
      case 'B06': later(80, () => this.aoeDecals(e.from, 1, 'scorch', 5000)); break;
      case 'S03': case 'S04': later(120, () => this.aoeDecals(e.to, 1, 'scuff', 3500)); break;
      case 'B13': later(60, () => this.decal(e.to, 'scorch', 6000, { size: 0.8 })); break;
    }
  }
  clearDecals() { this.decals = []; this.kick(); }

  // ---- juice ----
  burst(pos, color, n, speed = 1, size = 0.07, up = false) {
    n = this.opts.reduceMotion ? Math.ceil(n / 3) : Math.max(1, Math.round(n * this.q.parts));
    const [cx, cy] = this.centerOf(pos), c = this.cell, now = performance.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = (0.4 + Math.random()) * speed * c * 2.2;
      this.parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: up ? -Math.abs(Math.sin(a)) * v - c : Math.sin(a) * v, g: up ? -c * 0.5 : c * 3, size: c * size * (0.5 + Math.random()), color, t0: now, life: 450 + Math.random() * 450 });
    }
    this.kick();
  }
  ring(pos, color, r = 1.1, dur = 420, streaks = 0) { const [x, y] = this.centerOf(pos); this.rings.push({ x, y, color, r, dur, streaks, t0: performance.now() }); this.kick(); }
  shakeCam(amp, dur = 260) { if (!this.opts.reduceMotion) { this.cam = { amp: amp * this.q.shake, dur, t0: performance.now() }; this.kick(); } }
  pulseZoom(amp, dur = 280) { if (!this.opts.reduceMotion) { this.zoom = { amp, dur, t0: performance.now() }; this.kick(); } }
  flashScreen(color, a = 0.3, dur = 220) { this.flash = { color, a: this.opts.reduceMotion ? a / 3 : a, dur, t0: performance.now() }; this.kick(); }
  trail(from, to, color) { const n = 10; for (let i = 0; i < n; i++) setTimeout(() => this.burst(this.lerpPos(from, to, i / n), color, 2, 0.15, 0.09), i * 14); }
  lerpPos(a, b, q) { const x = Math.round((a & 7) + ((b & 7) - (a & 7)) * q), y = Math.round((a >> 3) + ((b >> 3) - (a >> 3)) * q); return y * 8 + x; }

  // ---- event playback ----
  fx(id, pos, o = {}) {
    const e = this.fxById[id]; if (!e) return;
    const sheet = `chess-tactical-arena-fx/${e.spriteSheet}`; img(sheet);
    const dur = (o.dur ?? e.frameCount * e.frameDurationMs) * (this.opts.reduceMotion ? 0.6 : 1);
    this.sprites.push({ e, sheet, pos, line: o.line, angle: o.angle, scale: (o.scale ?? 1.5) * 1.25, t0: performance.now(), dur }); this.kick();
  }
  float(text, color, pos, size = 0.34, dur = 950) {
    this.floats.push({ text, color, pos, size, t0: performance.now(), dur: dur * (this.opts.reduceMotion ? 0.7 : 1) }); this.kick();
  }
  async playEvents(events, prev) {
    this.busy++;
    for (const e of events) if (e.t === 'kill') { const u = prev.units[e.unit]; this.hold[e.unit] = { ...u, st: u.st.map(x => ({ ...x })) }; this.dispHp[e.unit] = u.hp; }
    const sc = this.scale(), unit = id => (prev.units[id] || this.s.units[id]);
    try {
      for (const e of events) {
        switch (e.t) {
          case 'ability': {
            const am = this.map.abilities[e.id]; if (!am) break;
            sfx(abilitySfx(e.id, am.sfx));
            const u = unit(e.unit);
            this.tileFx(e);
            this.ring(e.from, '#8fd3ff', this.fxAtCaster(e.id) ? 1.8 : 0.9, 360); this.burst(e.from, '#9ad8ff', 8, 0.6);
            const ang = this.angleBetween(e.from, e.to);
            for (const f of am.fx) {
              if (LINE_FX.has(f) && e.to !== e.from) this.fx(f, e.to, { line: { from: e.from }, dur: f === 'energy_projectile' ? 320 : 420 });
              else if (ROT_FX.has(f)) this.fx(f, e.to, { angle: ang, scale: 1.4 });
              else this.fx(f, this.fxAtCaster(e.id) ? e.from : e.to);
            }
            this.cast = u; await sleep(220 * sc); break;
          }
          case 'act': if (e.kind === 'attack') { this.fx('slash', e.to, { scale: 1.3, angle: this.angleBetween(prev.units[e.unit].pos, e.to) }); } break;
          case 'move': {
            this.moves[e.unit] = { from: e.from, to: e.to, t0: performance.now(), dur: (e.kind === 'walk' ? 240 : 180) * sc };
            sfx(e.kind === 'walk' ? 'move' : e.kind === 'forcedMove' ? 'hook' : 'teleport'); this.kick();
            if (e.kind !== 'walk') this.trail(e.from, e.to, e.kind === 'forcedMove' ? '#ffd0a0' : '#b79bff');
            await sleep((e.kind === 'walk' ? 250 : 190) * sc); break;
          }
          case 'hit': {
            const u = unit(e.unit), pos = u.pos >= 0 ? u.pos : e.pos ?? u.lastPos;
            const p = this.s.units[e.unit].pos >= 0 ? this.s.units[e.unit].pos : (prev.units[e.unit]?.pos ?? 0);
            if (e.truth) { this.fx('sudden_death_hit', p, { scale: 1.2 }); sfx('hit_heavy'); }
            else if (e.dmg > 0 || e.absorbed) {
              const heavy = e.crit || e.dmg >= 50, big = Math.min(1, e.dmg / 120);
              sfx(e.crit ? 'crit' : heavy ? 'hit_heavy' : 'hit_light'); if (e.crit) setTimeout(() => sfx('hit_heavy'), 60);
              this.burst(p, e.crit ? '#ffb02e' : heavy ? '#ff6a4d' : '#ffd0c0', Math.round(8 + big * 26), 0.8 + big);
              this.ring(p, e.crit ? '#ffd24a' : '#ff8a70', 0.8 + big * 0.9, 420, heavy ? 12 : 0);
              this.shakeCam(e.crit ? 0.2 : heavy ? 0.12 : 0.04, e.crit ? 340 : 240);
              if (this.s.units[e.unit].type === 'king') this.flashScreen('#ff2a2a', 0.28, 260);
              else if (e.crit) this.flashScreen('#ffe8a0', 0.18, 140);
              this.fx(e.crit ? 'critical_burst' : heavy ? 'heavy_slash' : 'impact', p, { scale: 1.3 });
              if (e.dmg > 0) this.float(String(e.dmg), e.crit ? '#ffb02e' : '#ff5a4d', p, 0.34 + big * 0.3 + (e.crit ? 0.08 : 0), 1000 + big * 400);
              else this.float(t('blocked'), '#60a5fa', p, 0.26);
              if (e.crit) this.float(t('crit'), '#ffb02e', p, 0.24, 1100);
            }
            this.shake[e.unit] = performance.now(); this.dispHp[e.unit] = this.dispHp[e.unit] ?? e.hp;
            if (this.hold[e.unit]) this.hold[e.unit].hp = e.hp;
            await sleep((e.crit || e.dmg >= 50 ? 340 : 260) * sc); break; // longer dwell on heavy hits = hit-stop feel
          }
          case 'miss': { const p = this.s.units[e.unit].pos; this.float(t('miss'), '#cbd5e1', p, 0.34); sfx('invalid'); await sleep(220 * sc); break; }
          case 'heal': { const p = this.s.units[e.unit].pos; sfx('heal'); this.fx('healing_pulse', p, { scale: 1.4 }); this.burst(p, '#86efac', 14, 0.5, 0.07, true); this.float('+' + e.amount, '#4ade80', p, 0.36); await sleep(240 * sc); break; }
          case 'kill': {
            const u = prev.units[e.unit] || this.s.units[e.unit];
            delete this.hold[e.unit];
            sfx(u.type === 'wall' ? 'wall' : 'kill'); if (u.type !== 'wall') setTimeout(() => sfx('hit_heavy'), 80);
            this.fx('kill_burst', e.pos, { scale: 1.9 }); if (u.type !== 'wall') this.decal(e.pos, 'ash', 4500, { size: 0.9 }); this.burst(e.pos, u.owner === 'w' ? '#cfe3ff' : '#ffd24a', 34, 1.4, 0.09); this.ring(e.pos, '#ffffff', 1.7, 520, 16);
            if (u.type !== 'wall') { this.shakeCam(0.2, 360); this.pulseZoom(0.04, 300); this.flashScreen(u.type === 'king' ? '#ffffff' : '#fff3d0', u.type === 'king' ? 0.6 : 0.25, u.type === 'king' ? 500 : 180); }
            if (u.type !== 'wall') this.ghosts.push({ u: { ...u, st: [] }, pos: e.pos, t0: performance.now(), dur: 500 * sc + 1 });
            await sleep((u.type === 'king' ? 700 : 380) * sc); break;
          }
          case 'status': if (e.op === 'add') { const u = this.s.units[e.unit]; const m = this.map.statuses[e.id] || this.map.statuses[R().statuses[e.id]?.icon]; if (m && u.pos >= 0) { this.fx(m.fx, u.pos, { scale: 1.3 }); sfx(m.sfx); this.burst(u.pos, R().statuses[e.id]?.kind === 'debuff' ? '#c084fc' : '#7dd3fc', 10, 0.6, 0.06, true); } } break;
          case 'promote': { const p = this.s.units[e.unit].pos; sfx('promote'); this.fx('promotion_burst', p, { scale: 1.9 }); this.burst(p, '#ffd24a', 40, 1.2, 0.08, true); this.ring(p, '#ffd24a', 2, 600); this.flashScreen('#ffd24a', 0.25, 300); this.float(t('promoted'), '#ffd24a', p, 0.28, 1200); await sleep(380 * sc); break; }
          case 'revive': sfx('revive'); this.fx('revive_pillar' in this.fxById ? 'revive_pillar' : 'healing_pulse', e.pos, { scale: 1.6 }); this.float(t('revived'), '#ffd24a', e.pos, 0.28); await sleep(300 * sc); break;
          case 'blocked': { const p = this.s.units[e.unit].pos; this.float(t('blocked'), '#60a5fa', p, 0.28); sfx('invalid'); await sleep(160 * sc); break; }
          case 'reflect': this.float('↺', '#a5f3fc', this.s.units[e.unit].pos, 0.4); break;
          case 'zone': if (e.op === 'add') { sfx(e.kind === 'trap' ? 'trap' : 'area'); this.ring(e.tiles[Math.floor(e.tiles.length / 2)], '#c084fc', 1.4, 500); } else if (e.op === 'trigger') { sfx('trap'); this.decal(e.tiles[0], 'scorch', 8000, { size: 0.9 }); this.fx('impact', e.tiles[0]); this.burst(e.tiles[0], '#ff9a4d', 22, 1); this.shakeCam(0.1); } break;
          case 'wall': if (e.op === 'add') { sfx('wall'); } break;
          case 'suddenDeath': sfx('sudden_death'); this.flashScreen('#ff3b30', 0.35, 500); this.shakeCam(0.14, 500); await sleep(420 * sc); break;
          case 'cooldownReady': sfx('cooldown_ready'); break;
          case 'turn': sfx('turn_start'); break;
        }
      }
      await sleep(80 * sc);
    } finally { this.busy--; this.hold = {}; this.syncHp(); }
  }
  angleBetween(a, b) { const [ax, ay] = this.centerOf(a), [bx, by] = this.centerOf(b); return Math.atan2(by - ay, bx - ax); }
  fxAtCaster(id) { return ['B07', 'B08', 'B09', 'B10', 'B14', 'B16', 'B17', 'S07', 'S10', 'S14', 'S22', 'S23', 'S24', 'B06', 'S11'].includes(id); }
}
