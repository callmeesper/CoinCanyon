'use strict';
// Coin Canyon engine: deterministic fixed-step (60 Hz) simulation. No DOM, no rendering.
// Ported from the original single-file game; adds checkpoints, hearts, per-enemy speed and a jump buffer.
const T = 16, VW = 352, VH = 192, GY = 9, HW = 10, HH = 14, MAXLIVES = 3;

// The level source is plugged in by levels.js (100 generated levels).
let LV = () => { throw new Error('no level provider'); };
function setLevelProvider(f) { LV = f; }

// ---------- level builder (tile units) ----------
function level(w, f) {
  const L = { w, g: Array.from({ length: 12 }, () => Array(w).fill('.')), coins: [], hearts: [], cps: [], en: [], saws: [], flag: w - 3, name: '', num: '' };
  const api = {
    ground(a, b) { for (let x = a; x <= b; x++) for (let y = GY; y < 12; y++) L.g[y][x] = 'G'; },
    plat(x, y, n) { for (let i = 0; i < n; i++) L.g[y][x + i] = 'P'; },
    spike(x, n = 1) { for (let i = 0; i < n; i++) L.g[GY - 1][x + i] = 'S'; },
    coin(x, y) { L.coins.push([x, y]); },
    coins(x, y, n, dx = 1) { for (let i = 0; i < n; i++) L.coins.push([x + i * dx, y]); },
    arc(x, y, n) { for (let i = 0; i < n; i++) L.coins.push([x + i, y - Math.round(Math.sin(Math.PI * (i + .5) / n) * 2)]); },
    heart(x, y) { L.hearts.push([x, y]); },
    cp(x) { L.cps.push(x); },
    slime(x, a, b, spd = 1) { L.en.push({ k: 'slime', x, y: GY - 10 / T, x0: a, x1: b, spd }); },
    bat(x, y, a, b, ph = 0, spd = 1) { L.en.push({ k: 'bat', x, y, x0: a, x1: b, ph, spd }); },
    saw(x, y0, y1, per, ph = 0) { L.saws.push({ x, y0, y1, per, ph }); },
    flag(x) { L.flag = x; },
  };
  f(api, L); L.cps.sort((a, b) => a - b); return L;
}

// ---------- simulation ----------
const tileAt = (L, tx, ty) => (tx < 0 || tx >= L.w) ? 'G' : (ty < 0 ? '.' : (ty >= 12 ? '.' : L.g[ty][tx]));

function newGame(li = 0, o = {}) {
  const L = LV(li);
  const sx = (o.startX ?? 2);
  const s = {
    li, t: 0, state: o.state || 'play', ev: [],
    hero: { x: sx * T + 3, y: GY * T - HH, vx: 0, vy: 0, on: true, face: 1, inv: 0, dead: 0, coy: 0, jh: 0, jb: 0, anim: 0 },
    lives: o.lives ?? MAXLIVES, score: o.score ?? 0, got: 0, total: L.coins.length, kills: 0, clearT: 0, respX: sx * T + 3, cam: 0, stT: 0, cpI: -1, bonus: 0,
    coins: L.coins.map(c => ({ x: c[0] * T + 4, y: c[1] * T + 4, g: 0 })),
    hearts: L.hearts.map(c => ({ x: c[0] * T + 4, y: c[1] * T + 4, g: 0 })),
    en: L.en.map(e => ({ k: e.k, x: e.x * T, y: e.y * T, x0: e.x0 * T, x1: e.x1 * T, y0: e.y * T, dir: -1, alive: 1, sq: 0, ph: e.ph || 0, spd: e.spd || 1 })),
    saws: L.saws.map(w => ({ x: w.x * T + 8, y: w.y0 * T, y0: w.y0 * T, y1: w.y1 * T, per: w.per, ph: w.ph })),
  };
  s.cam = Math.max(0, Math.min(L.w * T - VW, s.hero.x - VW * .38));
  return s;
}

const ev = (s, k) => s.ev.push(k);

function hurt(s, why) {
  const h = s.hero; if (h.inv > 0 || h.dead > 0) return;
  s.lives--; ev(s, why === 'fall' ? 'fall' : 'hurt');
  if (s.lives <= 0) { s.state = 'over'; s.stT = 0; ev(s, 'over'); return; }
  if (why === 'fall') { h.dead = 45; } else { h.inv = 100; h.vy = -3.4; h.vx = -h.face * 1.6; h.on = false; }
}

function step(s, inp) {
  s.ev.length = 0;
  if (s.state === 'over' || s.state === 'victory') { s.stT++; return; }
  if (s.state === 'clear') { s.clearT++; if (s.clearT > 80) s.state = 'next'; return; }
  if (s.state !== 'play') return;
  const L = LV(s.li), h = s.hero;
  s.t++; h.anim++;
  const g = .34, jv = -6.0, maxF = 6.2;
  if (h.dead > 0) { h.dead--; if (h.dead === 0) { h.x = s.respX; h.y = GY * T - HH - 40; h.vx = h.vy = 0; h.inv = 90; } return; }
  if (h.inv > 0) h.inv--;
  const sp = 1.4, acc = h.on ? .26 : .18;
  if (inp.r && !inp.l) { h.vx = Math.min(sp, h.vx + acc); h.face = 1; }
  else if (inp.l && !inp.r) { h.vx = Math.max(-sp, h.vx - acc); h.face = -1; }
  else { h.vx *= h.on ? .72 : .94; if (Math.abs(h.vx) < .05) h.vx = 0; }
  if (h.on) h.coy = 6; else if (h.coy > 0) h.coy--;
  // jump: coyote time (6 frames) + input buffer (6 frames) so early or late presses are not ignored
  if (inp.j && !h.jh) h.jb = 6;
  if (h.jb > 0) { if (h.coy > 0) { h.vy = jv; h.on = false; h.coy = 0; h.jb = 0; ev(s, 'jump'); } else h.jb--; }
  h.jh = inp.j ? 1 : 0;
  if (!inp.j && h.vy < -2.4) h.vy *= .6;
  h.vy = Math.min(maxF, h.vy + g);
  // x
  let nx = h.x + h.vx; nx = Math.max(0, Math.min(L.w * T - HW, nx));
  const solidAt = (x, y) => tileAt(L, Math.floor(x / T), Math.floor(y / T)) === 'G';
  const y0 = h.y + 1, y1 = h.y + HH - 1;
  if (h.vx > 0 && (solidAt(nx + HW, y0) || solidAt(nx + HW, y1))) { nx = Math.floor((nx + HW) / T) * T - HW - .01; h.vx = 0; }
  if (h.vx < 0 && (solidAt(nx, y0) || solidAt(nx, y1))) { nx = (Math.floor(nx / T) + 1) * T + .01; h.vx = 0; }
  h.x = nx;
  // y
  const pb = h.y + HH; let ny = h.y + h.vy, landed = false;
  if (h.vy >= 0) {
    const nb = ny + HH;
    for (const px of [h.x + 1, h.x + HW - 1]) {
      const ty = Math.floor(nb / T), c = tileAt(L, Math.floor(px / T), ty);
      if (c === 'G' || (c === 'P' && pb <= ty * T + .5)) { if (nb > ty * T) { ny = ty * T - HH; landed = true; h.vy = 0; } }
    }
  } else {
    for (const px of [h.x + 1, h.x + HW - 1]) if (solidAt(px, ny)) { ny = (Math.floor(ny / T) + 1) * T; h.vy = 0; }
  }
  if (landed && !h.on) ev(s, 'land');
  h.y = ny; h.on = landed;
  if (h.y > VH + 30) { hurt(s, 'fall'); if (s.state === 'play' && h.dead === 0 && s.lives > 0) h.dead = 45; }
  // checkpoints
  for (let i = s.cpI + 1; i < L.cps.length; i++) {
    if (h.on && h.x >= L.cps[i] * T) { s.cpI = i; s.respX = L.cps[i] * T + 3; ev(s, 'cp'); } else break;
  }
  // spikes
  const bx = h.x, bb = h.y + HH;
  for (let tx = Math.floor(bx / T); tx <= Math.floor((bx + HW) / T); tx++) if (tileAt(L, tx, GY - 1) === 'S' && bb > (GY - 1) * T + 8 && bx + HW > tx * T + 2 && bx < tx * T + T - 2) hurt(s, 'spike');
  // coins and hearts
  const cx = h.x + HW / 2, cy = h.y + HH / 2;
  for (const c of s.coins) if (!c.g && Math.abs(c.x - cx) < 9 && Math.abs(c.y - cy) < 11) { c.g = 1; s.score += 10; s.got++; ev(s, 'coin'); }
  for (const c of s.hearts) if (!c.g && s.lives < MAXLIVES && Math.abs(c.x - cx) < 9 && Math.abs(c.y - cy) < 11) { c.g = 1; s.lives++; ev(s, 'heart'); }
  // enemies
  for (const e of s.en) {
    if (!e.alive) { if (e.sq > 0) e.sq--; continue; }
    if (e.k === 'slime') { e.x += e.dir * .35 * e.spd; if (e.x <= e.x0) e.dir = 1; if (e.x >= e.x1) e.dir = -1; }
    else { e.x += e.dir * .55 * e.spd; if (e.x <= e.x0) e.dir = 1; if (e.x >= e.x1) e.dir = -1; e.y = e.y0 + Math.sin((s.t * e.spd + e.ph) / 20) * 14; }
    const ew = e.k === 'slime' ? 14 : 12, eh = e.k === 'slime' ? 10 : 8;
    if (h.x + HW > e.x + 1 && h.x < e.x + ew - 1 && h.y + HH > e.y && h.y < e.y + eh) {
      if (h.vy > .5 && h.y + HH - e.y < 9) { e.alive = 0; e.sq = 14; h.vy = -4.4; s.score += 100; s.kills++; ev(s, 'stomp'); }
      else hurt(s, 'enemy');
    }
  }
  for (const w of s.saws) {
    w.y = w.y0 + (w.y1 - w.y0) * (.5 - .5 * Math.cos(2 * Math.PI * (s.t + w.ph) / w.per));
    if (Math.hypot(w.x - cx, w.y + 8 - cy) < 11) hurt(s, 'saw');
  }
  // flag
  if (h.x + HW / 2 > L.flag * T + 6 && s.state === 'play') {
    s.state = 'clear'; s.clearT = 0; s.bonus = 500 + 200 * s.lives; s.score += s.bonus; ev(s, 'win');
  }
  // camera
  const tgt = Math.max(0, Math.min(L.w * T - VW, h.x + HW / 2 - VW * .4 + h.vx * 14));
  s.cam += (tgt - s.cam) * .1;
}

// stars: 1 for clearing, +1 for >= 70% of the coins, +1 for finishing with all lives
function starsFor(s) {
  let n = 1;
  if (s.total === 0 || s.got / s.total >= .7) n++;
  if (s.lives >= MAXLIVES) n++;
  return n;
}
