'use strict';
// Canvas renderer, 352x192 logical pixels. Reads simulation state directly.
const H = (n) => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
const FONT = '8px "Press Start 2P"';
function txt(c, s, x, y, col = '#fff', al = 'left', sh = '#0b1020') {
  c.font = FONT; c.textBaseline = 'top'; c.textAlign = al;
  if (sh) { c.fillStyle = sh; c.fillText(s, Math.round(x) + 1, Math.round(y) + 1); }
  c.fillStyle = col; c.fillText(s, Math.round(x), Math.round(y));
}
function drawHero(c, x, y, face, on, vy, vx, anim, inv) {
  if (inv > 0 && (anim >> 2) % 2 === 0) return;
  const ph = on && Math.abs(vx) > .2 ? (Math.floor(anim / 5) % 2) : 0;
  c.save(); c.translate(Math.round(x), Math.round(y));
  if (face < 0) { c.translate(HW, 0); c.scale(-1, 1); }
  R(c, '#14507f', 1, 7, 8, 5);
  R(c, '#1c78b8', 1, 7, 8, 2);
  if (!on) { R(c, '#0d3556', 1, 12, 3, 2); R(c, '#0d3556', 6, 12, 3, 2); }
  else { R(c, '#0d3556', 1 + ph, 12, 3, 2); R(c, '#0d3556', 6 - ph, 12, 3, 2); }
  R(c, '#38aaff', 0, 1, 10, 7); R(c, '#6cc4ff', 1, 1, 8, 1);
  R(c, '#10304e', 2, 3, 7, 3); R(c, '#ffffff', 4, 3, 2, 2); R(c, '#ffffff', 7, 3, 2, 2);
  R(c, '#10304e', 5 + (vy < -1 ? 0 : 1), vy < -1 ? 3 : 4, 1, 1); R(c, '#10304e', 8, vy < -1 ? 3 : 4, 1, 1);
  R(c, '#ff4fa3', 4, -1, 2, 2); R(c, '#38aaff', 4, 1, 2, 1);
  c.restore();
}
function drawSlime(c, e, t) {
  if (!e.alive && e.sq <= 0) return;
  const al = e.alive, bob = al ? Math.round(Math.sin(t / 6 + e.x) * 1) : 0, h = al ? 10 + bob : 4, w = al ? 14 : 16;
  const yy = e.y + 10 - h, x = e.x;
  R(c, '#7b3fd1', x, yy, w, h); R(c, '#a66bff', x + 1, yy, w - 2, 2); R(c, '#5a28a6', x, yy + h - 2, w, 2);
  if (al) { R(c, '#fff', x + 3, yy + 3, 3, 3); R(c, '#fff', x + 8, yy + 3, 3, 3); R(c, '#1b1033', x + 4 + (e.dir > 0 ? 1 : 0), yy + 4, 1, 2); R(c, '#1b1033', x + 9 + (e.dir > 0 ? 1 : 0), yy + 4, 1, 2); }
}
function drawBat(c, e, t) {
  if (!e.alive && e.sq <= 0) return;
  const x = e.x, y = e.y, fl = Math.floor(t / 5) % 2;
  if (!e.alive) { R(c, '#3a2468', x, y + 3, 12, 3); return; }
  R(c, '#3a2468', x + 3, y + 2, 6, 6); R(c, '#55368f', x + 4, y + 2, 4, 2);
  R(c, '#2a1850', x - 1, y + (fl ? 0 : 3), 4, 3); R(c, '#2a1850', x + 9, y + (fl ? 0 : 3), 4, 3);
  R(c, '#2a1850', x - 3, y + (fl ? 1 : 4), 3, 2); R(c, '#2a1850', x + 12, y + (fl ? 1 : 4), 3, 2);
  R(c, '#fff', x + 4, y + 4, 1, 1); R(c, '#fff', x + 7, y + 4, 1, 1);
}
function drawSaw(c, w, t) {
  R(c, '#2b3347', w.x - 1, w.y0, 2, w.y - w.y0 + 8);                       // rail
  c.save(); c.translate(Math.round(w.x), Math.round(w.y + 8)); c.rotate(t / 4);
  c.fillStyle = '#c9d3e6'; for (let i = 0; i < 8; i++) { c.save(); c.rotate(i * Math.PI / 4); c.fillRect(-1, -9, 3, 4); c.restore(); }
  c.beginPath(); c.arc(0, 0, 7, 0, 7); c.fill(); c.fillStyle = '#7b87a1'; c.beginPath(); c.arc(0, 0, 3.5, 0, 7); c.fill();
  c.fillStyle = '#2b3347'; c.fillRect(-1, -1, 2, 2); c.restore();
}
function drawFlag(c, x, t) {
  R(c, '#e8ecf5', x + 6, GY * T - 52, 2, 52); R(c, '#2b3347', x + 5, GY * T - 54, 4, 3);
  const w = Math.round(Math.sin(t / 8) * 1);
  R(c, '#ffd23f', x + 8, GY * T - 50, 16 + w, 6); R(c, '#ffe98a', x + 8, GY * T - 50, 16 + w, 2); R(c, '#ffd23f', x + 8, GY * T - 44, 12 + w, 4);
}
function drawCheckpoint(c, x, on, t) {
  R(c, '#e8ecf5', x + 7, GY * T - 22, 2, 22); R(c, '#2b3347', x + 6, GY * T - 24, 4, 3);
  const col = on ? '#52e07a' : '#8b97b8', w = on ? Math.round(Math.sin(t / 8)) : 0;
  R(c, col, x + 9, GY * T - 22, 8 + w, 5); R(c, on ? '#a8f5be' : '#b8c2dc', x + 9, GY * T - 22, 8 + w, 1);
}
function drawHeartPickup(c, x, y, t) {
  const by = Math.round(Math.sin(t / 10 + x) * 2), col = '#ff4f6d', hi = '#ff9db0';
  const px = Math.round(x) - 4, py = Math.round(y) - 3 + by;
  R(c, col, px + 1, py, 2, 2); R(c, col, px + 5, py, 2, 2); R(c, col, px, py + 1, 8, 3); R(c, col, px + 1, py + 4, 6, 1); R(c, col, px + 2, py + 5, 4, 1); R(c, col, px + 3, py + 6, 2, 1);
  R(c, hi, px + 1, py + 1, 1, 1);
}
function drawDeco(c, th, cam, t, li) {
  switch (th.deco) {
    case 'stars': for (let i = 0; i < 26; i++) R(c, i % 3 === 0 && Math.floor(t / 20 + i) % 4 === 0 ? '#fff' : '#cfd8ff', (H(i) * 400 - cam * .1 + 400) % 352, H(i + 9) * 90, 1, 1); break;
    case 'snow': for (let i = 0; i < 40; i++) R(c, '#fff', ((H(i) * 352 + Math.sin(t / 40 + i) * 6 - cam * .15) % 352 + 352) % 352, (H(i + 5) * 192 + t * (.35 + H(i + 2) * .5)) % 192, 1, 1); break;
    case 'embers': for (let i = 0; i < 30; i++) R(c, i % 2 ? '#ff9a3d' : '#ffd23f', ((H(i) * 352 + Math.sin(t / 30 + i) * 5 - cam * .2) % 352 + 352) % 352, 192 - ((H(i + 5) * 192 + t * (.4 + H(i + 2) * .6)) % 192), 1, 1); break;
    case 'spores': for (let i = 0; i < 22; i++) R(c, i % 2 ? '#ffd2f0' : '#9ff0ff', ((H(i) * 352 + Math.sin(t / 50 + i) * 8 - cam * .2) % 352 + 352) % 352, 192 - ((H(i + 5) * 192 + t * (.15 + H(i + 2) * .25)) % 192), 2, 2); break;
    default: for (let i = 0; i < 5; i++) { const cx = ((i * 97 - cam * .25) % 480 + 480) % 480 - 60, cy = 14 + (i * 23) % 50; R(c, '#fff', cx, cy, 30, 7); R(c, '#fff', cx + 6, cy - 5, 16, 6); R(c, '#e6f4ff', cx, cy + 5, 30, 2); }
  }
}

function drawGame(c, S) {
  const L = getLevel(S.li), th = WORLDS[worldOf(S.li)], t = S.t, cam = Math.round(S.cam);
  c.imageSmoothingEnabled = false;
  for (let i = 0; i < 4; i++) R(c, th.sky[i], 0, i * 48, VW, 48);
  drawDeco(c, th, cam, t, S.li);
  for (let x = 0; x < VW; x += 2) { const wx = x + cam * .5, hh = 38 + Math.sin(wx / 38) * 12 + Math.sin(wx / 15) * 4; R(c, th.b, x, GY * T - hh, 2, hh); }
  for (let x = 0; x < VW; x += 2) { const wx = x + cam * .7, hh = 22 + Math.sin(wx / 26 + 2) * 9; R(c, th.a, x, GY * T - hh, 2, hh); }
  c.save(); c.translate(-cam, 0);
  const x0 = Math.max(0, Math.floor(cam / T)), x1 = Math.min(L.w - 1, x0 + 23);
  for (let ty = 0; ty < 12; ty++) for (let tx = x0; tx <= x1; tx++) {
    const k = L.g[ty][tx], px = tx * T, py = ty * T;
    if (k === 'G') {
      const top = L.g[ty - 1]?.[tx] !== 'G';
      R(c, th.d, px, py, T, T); if (H(tx * 7 + ty * 3) > .6) R(c, 'rgba(0,0,0,.18)', px + 3 + (tx % 3) * 3, py + 6 + (ty % 2) * 4, 3, 2);
      if (top) { R(c, th.g, px, py, T, 4); R(c, 'rgba(255,255,255,.25)', px, py, T, 1); R(c, 'rgba(0,0,0,.2)', px, py + 4, T, 1); }
      if (L.g[ty][tx + 1] !== 'G' && tx + 1 < L.w) R(c, 'rgba(0,0,0,.2)', px + T - 1, py, 1, T);
    } else if (k === 'P') {
      R(c, '#7d8fb3', px, py, T, 7); R(c, '#aab8d6', px, py, T, 2); R(c, '#586a8f', px, py + 5, T, 2);
      if (L.g[ty][tx - 1] !== 'P') R(c, '#586a8f', px, py, 1, 7); if (L.g[ty][tx + 1] !== 'P') R(c, '#586a8f', px + T - 1, py, 1, 7);
    } else if (k === 'S') {
      for (let i = 0; i < 2; i++) { const bx = px + i * 8; c.fillStyle = '#dfe6f3'; c.beginPath(); c.moveTo(bx, py + T); c.lineTo(bx + 4, py + 8); c.lineTo(bx + 8, py + T); c.fill(); c.fillStyle = '#8c98b4'; c.beginPath(); c.moveTo(bx + 4, py + 8); c.lineTo(bx + 8, py + T); c.lineTo(bx + 4, py + T); c.fill(); }
    }
  }
  for (let i = 0; i < L.cps.length; i++) if (L.cps[i] >= x0 - 1 && L.cps[i] <= x1 + 1) drawCheckpoint(c, L.cps[i] * T, S.cpI >= i, t);
  S.coins.forEach((cc, i) => { if (cc.g) return; const x = L.coins[i][0] * T + 4; if (x < cam - 16 || x > cam + VW + 16) return; const y = L.coins[i][1] * T + 4, w = Math.abs(Math.cos((t + i * 5) / 9)) * 6 + 1; R(c, '#c98f00', x + 4 - w / 2 - .5, y + 1, w + 1, 8); R(c, '#ffd23f', x + 4 - w / 2, y, w, 8); R(c, '#fff3a8', x + 4 - w / 2, y, Math.max(1, w / 3), 3); });
  S.hearts.forEach(hh => { if (!hh.g) drawHeartPickup(c, hh.x + 4, hh.y + 4, t); });
  drawFlag(c, L.flag * T, t);
  S.en.forEach(e => { if (e.x < cam - 24 || e.x > cam + VW + 24) return; (e.k === 'slime') ? drawSlime(c, e, t) : drawBat(c, e, t); });
  S.saws.forEach(w => { if (w.x > cam - 20 && w.x < cam + VW + 20) drawSaw(c, w, t); });
  if (S.state !== 'over') { const h = S.hero; if (!h.dead) drawHero(c, h.x, h.y, h.face, h.on, h.vy, h.vx, h.anim, h.inv); }
  c.restore();
  // HUD
  if (S.state !== 'title') {
    R(c, 'rgba(10,16,40,.55)', 0, 0, VW, 15);
    txt(c, 'SCORE ' + String(S.score).padStart(5, '0'), 6, 4, '#fff');
    for (let i = 0; i < MAXLIVES; i++) { const x = 160 + i * 11, col = i < S.lives ? '#ff4f6d' : '#3b4565'; R(c, col, x, 5, 3, 3); R(c, col, x + 5, 5, 3, 3); R(c, col, x, 7, 8, 2); R(c, col, x + 2, 9, 4, 2); R(c, col, x + 3, 11, 2, 1); }
    R(c, '#ffd23f', 206, 4, 7, 7); txt(c, 'x' + String(S.got).padStart(2, '0'), 216, 4, '#ffd23f');
    txt(c, 'LV ' + (S.li + 1), VW - 6, 4, '#fff', 'right');
  }
  if (S.state === 'play' && t < 130) {                          // level banner
    const a = Math.min(1, (130 - t) / 30); c.globalAlpha = a;
    R(c, 'rgba(8,12,34,.55)', 0, 52, VW, 40);
    txt(c, 'LEVEL ' + (S.li + 1), VW / 2, 60, '#ffd23f', 'center', '#7a4b00');
    txt(c, L.num + '  ' + L.name, VW / 2, 76, '#fff', 'center');
    c.globalAlpha = 1;
  }
  if (S.state === 'clear' || S.state === 'next') { R(c, 'rgba(8,12,34,.5)', 0, 60, VW, 60); txt(c, 'LEVEL CLEAR!', VW / 2, 82, '#ffd23f', 'center'); txt(c, '+' + S.bonus, VW / 2, 98, '#fff', 'center'); }
  if (S.state === 'over') {
    const a = Math.min(.8, S.stT / 30); R(c, `rgba(20,4,12,${a})`, 0, 0, VW, VH);
    if (S.stT > 12) txt(c, 'OUT OF LIVES', VW / 2, 86, '#ff4f6d', 'center', '#3a0a18');
  }
}
