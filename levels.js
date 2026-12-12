'use strict';
// 100 generated levels: 10 worlds x 10 levels. Each level has its own seed, so no two are alike,
// and every parameter that controls difficulty rises with the level number.
// Limits below were measured against the engine physics (see README): flat gap <= 3 tiles (7-frame window),
// gap up to a platform <= 2 tiles, spike group <= 2 tiles wide.
const WORLDS = [
  { name: 'MEADOW',        sky: ['#6ec6ff', '#86d0ff', '#a4dcff', '#c4e8ff'], a: '#5cbf7a', b: '#3e9f62', g: '#58c25a', d: '#8a5a3c', deco: 'clouds' },
  { name: 'SUNSET RIDGE',  sky: ['#ffb27a', '#ffc58f', '#ffd7a8', '#ffe6c2'], a: '#b97fa8', b: '#9a6592', g: '#7ec850', d: '#7a4f3a', deco: 'clouds' },
  { name: 'MOON CAVE',     sky: ['#2a1f55', '#3a2a73', '#4e3a8f', '#6a4fa8'], a: '#4a3a86', b: '#3a2d6e', g: '#6dd1b0', d: '#4a3a5e', deco: 'stars' },
  { name: 'FROST PEAKS',   sky: ['#9fc8ee', '#b4d6f4', '#cde5f8', '#e6f3fc'], a: '#a9c4de', b: '#86a6c8', g: '#eef8ff', d: '#6f8fb0', deco: 'snow' },
  { name: 'SAND DUNES',    sky: ['#ffd98a', '#ffe3a0', '#ffecb8', '#fff3cf'], a: '#e0b866', b: '#caa050', g: '#f0d27a', d: '#b8884a', deco: 'clouds' },
  { name: 'MUSHROOM WOOD', sky: ['#5a3a8c', '#74479e', '#8f58ae', '#a96cbc'], a: '#7a3f8a', b: '#5f2f72', g: '#ff7ab0', d: '#5a3550', deco: 'spores' },
  { name: 'LAVA FORGE',    sky: ['#3a0f14', '#541a1a', '#6e2a1c', '#8c3a1e'], a: '#5a2a24', b: '#3f1c1c', g: '#ff8a3d', d: '#4a2a2a', deco: 'embers' },
  { name: 'SKY ISLES',     sky: ['#4fb4f0', '#6ec4f6', '#90d4fa', '#b4e4fc'], a: '#7fc8f0', b: '#5aa8e0', g: '#9be7ff', d: '#6a8fd8', deco: 'clouds' },
  { name: 'NEON NIGHT',    sky: ['#0a0a22', '#14123a', '#201a52', '#2e2468'], a: '#2a1a5e', b: '#1c1248', g: '#39ffb6', d: '#1b1b44', deco: 'stars' },
  { name: 'GOLDEN CANYON', sky: ['#ffc94a', '#ffd563', '#ffe07c', '#ffeb9a'], a: '#e09a3a', b: '#c07a28', g: '#ffd23f', d: '#a8641f', deco: 'clouds' },
];
const LEVEL_COUNT = 100;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Pattern weights per world (0 = not introduced yet). World 1 teaches gaps/spikes/slimes, then one new idea per world.
const PATTERN_W = [
  /*        gap spike slime bat saw island */
  /* w0 */ [3, 2, 3, 0, 0, 0],
  /* w1 */ [2, 2, 2, 4, 0, 0],
  /* w2 */ [2, 2, 2, 1, 4, 0],
  /* w3 */ [2, 1, 1, 1, 2, 4],
  /* w4 */ [2, 4, 3, 1, 1, 2],
  /* w5 */ [2, 2, 2, 4, 1, 2],
  /* w6 */ [3, 2, 1, 1, 4, 2],
  /* w7 */ [2, 1, 1, 2, 2, 5],
  /* w8 */ [3, 3, 3, 3, 3, 3],
  /* w9 */ [3, 3, 3, 3, 3, 3],
];
const PNAMES = ['gap', 'spike', 'slime', 'bat', 'saw', 'island'];

// Offline-validated seed variants (tools/validate.js picks the first variant a test bot clears fairly).
const LEVEL_VARIANT = [
  8,5,3,10,13,7,11,7,2,1,
  8,8,2,9,9,9,6,4,1,10,
  8,7,4,10,11,13,2,8,4,11,
  4,1,4,12,7,12,7,10,5,4,
  1,9,9,3,10,1,13,0,2,11,
  13,12,8,13,5,10,3,11,12,2,
  5,4,4,1,13,11,13,11,8,3,
  3,0,0,2,2,10,11,3,5,4,
  1,7,7,1,13,9,6,11,4,5,
  10,8,2,0,3,5,6,12,5,6,
];

function genLevel(n, variant) {
  const w = Math.floor(n / 10), s = n % 10, k = n / (LEVEL_COUNT - 1);
  const seed = n * 7919 + variant * 104729 + 12345;
  let R = rng(seed);
  const rnd = (a, b) => a + R() * (b - a), ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const target = 64 + Math.round(n * .75) + (s === 9 ? 8 : 0);
  const spd = 1 + k * .9 + (w >= 8 ? .15 : 0);       // enemy speed multiplier
  let endX = 0;
  const pass = (W) => level(W, (a, L) => {
    R = rng(seed);                                     // identical random stream in both passes
    L.name = WORLDS[w].name; L.num = (w + 1) + '-' + (s + 1);
    const G = new Array(W + 80).fill(0);
    const solid = (x0, x1) => { for (let x = x0; x <= x1; x++) G[x] = 1; };
    const weights = PATTERN_W[w].slice();
    let x = 0, last = -1, lastCp = 0;
    solid(0, 9); x = 10;
    const cpDist = Math.round(36 - k * 8);

    const gap = () => {
      const gwMax = 1 + (k >= .22 ? 1 : 0);                       // 1 early, 2 from ~level 22
      let gw = ri(Math.max(1, gwMax - 1), gwMax);
      if (k >= .8 && R() < .15) gw = 3;                         // the rare 3-tile leap (7-frame timing window)
      solid(x, x + 2); const gx = x + 3;
      a.arc(gx - 1, 8, gw + 2);
      solid(gx + gw, gx + gw + 2); x = gx + gw + 3;
      return gw * gw + 1 + (gw === 3 ? 3 : 0);
    };
    const spike = () => {
      const groups = 1 + (k > .3 && R() < .35 + k * .4 ? 1 : 0) + (k > .7 && R() < .5 ? 1 : 0);
      solid(x, x + 1); x += 2; let cost = 0;
      for (let i = 0; i < groups; i++) {
        const sw = (k >= .3 && R() < .1 + k * .3) ? 2 : 1;
        solid(x, x + sw + 3); a.spike(x + 1, sw); a.arc(x, 7, sw + 2);
        x += sw + 4; cost += 2 * sw + 1;
      }
      return cost;
    };
    const slime = () => {
      const cnt = 1 + (k > .3 && R() < .3 + k * .4 ? 1 : 0) + (k > .7 && R() < .5 ? 1 : 0);
      solid(x, x); x += 1; let cost = 0;
      for (let i = 0; i < cnt; i++) {
        const len = ri(6, 9) - (k > .6 ? 1 : 0);
        solid(x, x + len - 1);
        const sv = +(spd * rnd(.9, 1.1)).toFixed(2); cost += 2.5 * sv;
        a.slime(x + 1, x, x + len - 2, sv);
        a.arc(x + 1, 7, Math.min(5, len - 2));
        x += len;
      }
      return cost;
    };
    const bat = () => {
      const len = ri(9, 13); solid(x, x + len - 1);
      const cnt = 1 + (k > .45 && R() < .5 ? 1 : 0); let cost = 0;
      for (let i = 0; i < cnt; i++) {
        const y0 = +(6.2 + k * .9 + rnd(-.1, .1)).toFixed(2), bv = +(spd * rnd(.9, 1.1)).toFixed(2); cost += 3.5 * bv;
        a.bat(x + 2 + i * 3, y0, x + 1, x + len - 3, i * 55 + ri(0, 40), bv);
      }
      a.coins(x + 3, 8, 3); a.coins(x + len - 6, 8, 2);
      x += len; return cost;
    };
    const saw = () => {
      const cnt = 1 + (k > .25 && R() < .4 + k * .3 ? 1 : 0) + (k > .6 && R() < .5 ? 1 : 0);
      solid(x, x + 2); x += 3; let cost = 0;
      for (let i = 0; i < cnt; i++) {
        const per = Math.round(lerp(175, 95, k) + rnd(-8, 8));
        const y0 = +(4 + k * 2.2 + rnd(-.3, .3)).toFixed(2), y1 = +(7.6 + rnd(0, .4)).toFixed(2);
        solid(x, x + 5); a.saw(x + 3, y0, y1, per, ri(0, per - 1)); a.coins(x + 0.5, 8, 2);
        x += 6; cost += 5 * 150 / per;
      }
      return cost;
    };
    const lerp = (p, q, t) => p + (q - p) * t;
    const island = () => {
      const m = 2 + Math.floor(k * 3 * R() + k * 1.2);            // 2..5 stepping stones
      solid(x, x + 2); let c = x + 3, row = 9, cost = 1;
      for (let i = 0; i < m; i++) {
        const nr = row === 9 ? ri(7, 8) : (row === 8 ? (R() < .5 ? 8 : 7) : (R() < .5 ? 7 : 8));
        const up = nr < row;
        const ge = ri(1, 2);
        const pw = ri(2, 3) - (k > .7 ? 0 : 0);
        a.plat(c + ge, nr, pw); a.coins(c + ge + .25, nr - 1, pw);
        c += ge + pw; row = nr; cost += ge * ge + 1.2;
      }
      const ge = ri(1, 2); solid(c + ge, c + ge + 2); x = c + ge + 3; cost += ge * ge + 1.2;
      return cost;
    };
    const fns = [gap, spike, slime, bat, saw, island];

    // Difficulty budget: hazard cost per tile follows a target that rises with the level number.
    // Each level also eases in over its first third. Rest between patterns is whatever keeps the density on target.
    const dens = (.14 + .36 * k) * (s === 9 ? 1.08 : 1);
    let nextRest = 4, total = 0;
    while (x < target - 10) {
      solid(x, x + nextRest - 1);
      if (nextRest >= 3 && R() < .45) { a.plat(x, 7, 3); a.coins(x + .5, 6, 3); }
      x += nextRest;
      // checkpoint zone
      if (x - lastCp >= cpDist && x < target - 18) {
        solid(x, x + 6); a.cp(x + 2); if (n >= 10) a.heart(x + 4, 8);
        x += 7; lastCp = x;
      }
      // pick a pattern (never the same twice in a row)
      let tot = 0; for (let i = 0; i < 6; i++) if (i !== last) tot += weights[i];
      let r = R() * tot, p = 0;
      for (let i = 0; i < 6; i++) { if (i === last) continue; if ((r -= weights[i]) < 0) { p = i; break; } }
      last = p;
      const x0 = x, cost = fns[p](); total += cost;
      const local = dens * (.65 + .35 * Math.min(1, x / (target * .35)));
      nextRest = clamp(Math.round(cost / local - (x - x0)), 2, 12);
    }
    L.diff = total * 100 / W;
    solid(x, x + 7); endX = x + 8;
    for (let i = 0; i < W; i++) if (G[i]) { let j = i; while (j + 1 < W && G[j + 1]) j++; a.ground(i, Math.min(j, W - 1)); i = j; }
    a.flag(W - 3);
  });
  pass(target + 80); const W = endX;
  return pass(W);
}

// Levels are built lazily and cached.
const _cache = [];
function getLevel(i) { return _cache[i] || (_cache[i] = genLevel(i, LEVEL_VARIANT[i] || 0)); }
function worldOf(i) { return Math.floor(i / 10); }
setLevelProvider(getLevel);
