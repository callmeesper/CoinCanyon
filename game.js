'use strict';
// Coin Canyon for YouTube Playables: shell (SDK, save, audio, input, screens, layout).
// engine.js = simulation, levels.js = 100 generated levels, render.js = canvas drawing.

const $ = (id) => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;
const FRAME = 1000 / 60;

// ---------------------------------------------------------------- platform (YouTube Playables SDK)
const yt = window.ytgame;
const inYT = !!(yt && yt.IN_PLAYABLES_ENV);
const LS_KEY = 'coincanyon.save.v1';
let canSave = true;           // false when the cloud load failed: never overwrite data we could not read
let platAudio = true;         // platform audio switch (YouTube mute button)
let sdkPaused = false;

function logErr(e) { try { if (inYT && yt.health && yt.health.logError) yt.health.logError(); } catch (_) {} }
let errCount = 0;
addEventListener('error', () => { if (errCount++ < 5) logErr(); });
addEventListener('unhandledrejection', () => { if (errCount++ < 5) logErr(); });

const withTimeout = (p, ms) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('timeout')), ms);
  p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
});

// ---------------------------------------------------------------- save data
const blank = () => ({ v: 1, best: 0, sent: 0, bests: Array(LEVEL_COUNT).fill(0), stars: Array(LEVEL_COUNT).fill(0), unlocked: 1, sfx: 1, mus: 1 });
let save = blank();

function sanitize(o) {
  const s = blank();
  if (!o || typeof o !== 'object') return s;
  const num = (x, max) => (Number.isFinite(x) && x >= 0 ? Math.min(max, Math.floor(x)) : 0);
  if (Array.isArray(o.bests)) for (let i = 0; i < LEVEL_COUNT; i++) s.bests[i] = num(o.bests[i], 99999);
  if (Array.isArray(o.stars)) for (let i = 0; i < LEVEL_COUNT; i++) s.stars[i] = Math.min(3, num(o.stars[i], 3));
  s.unlocked = Math.max(1, Math.min(LEVEL_COUNT, num(o.unlocked, LEVEL_COUNT)));
  s.sfx = o.sfx === 0 ? 0 : 1; s.mus = o.mus === 0 ? 0 : 1;
  s.best = s.bests.reduce((a, b) => a + b, 0);
  s.sent = Math.min(num(o.sent, 1e9), s.best);
  return s;
}

async function loadSave() {
  try {
    let raw = '';
    if (inYT) raw = await withTimeout(yt.game.loadData(), 4000);
    else { try { raw = localStorage.getItem(LS_KEY) || ''; } catch (_) {} }
    save = sanitize(raw ? JSON.parse(raw) : null);
    canSave = true;
  } catch (e) { save = blank(); canSave = false; logErr(e); }
}

function writeSave() {
  if (!canSave) return;
  const raw = JSON.stringify(save);
  try {
    if (inYT) { const p = yt.game.saveData(raw); if (p && p.catch) p.catch(logErr); }
    else localStorage.setItem(LS_KEY, raw);
  } catch (e) { logErr(e); }
}

function pushScore() {
  const total = save.bests.reduce((a, b) => a + b, 0);
  save.best = total;
  if (total > save.sent) {
    try {
      if (inYT) { const p = yt.engagement.sendScore({ value: total }); if (p && p.catch) p.catch(logErr); }
      save.sent = total;      // the save always carries a best that equals what was sent
    } catch (e) { logErr(e); }
  }
}

// ---------------------------------------------------------------- audio
let AC = null, master, sfxG, musG;
function applyVol() {
  if (!AC) return;
  master.gain.value = platAudio ? 1 : 0;
  sfxG.gain.value = save.sfx ? .9 : 0;
  musG.gain.value = save.mus ? .32 : 0;
}
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); sfxG = AC.createGain(); musG = AC.createGain();
    sfxG.connect(master); musG.connect(master); master.connect(AC.destination);
    applyVol();
  } catch (e) { AC = null; }
}
function audioUnlock() {
  audioInit();
  if (AC && AC.state === 'suspended' && !sdkPaused && !document.hidden) AC.resume().catch(() => {});
}
function tone(f0, f1, d, type = 'square', v = .12, delay = 0, bus = sfxG) {
  if (!AC || AC.state !== 'running') return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.linearRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(v, t); g.gain.linearRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(bus || sfxG); o.start(t); o.stop(t + d + .02);
}
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
const SFX = {
  jump: () => tone(330, 780, .14),
  coin: () => { tone(988, 988, .06); tone(1319, 1319, .2, 'square', .12, .06); },
  stomp: () => tone(520, 110, .14),
  hurt: () => tone(520, 120, .28),
  fall: () => tone(800, 110, .5, 'sine', .2),
  over: () => tone(400, 90, .7),
  win: () => [72, 76, 79, 84].forEach((m, i) => tone(mf(m), mf(m), .18, 'square', .12, i * .09)),
  heart: () => [76, 83].forEach((m, i) => tone(mf(m), mf(m), .16, 'triangle', .2, i * .08)),
  cp: () => { tone(660, 660, .08, 'triangle', .18); tone(880, 880, .14, 'triangle', .18, .08); },
};
function sfx(k) { const f = SFX[k]; if (f) f(); }

// per-world chiptune: a seeded arpeggio + bass, scheduled against AudioContext time
const ROOTS = [60, 57, 55, 62, 59, 64, 53, 67, 58, 57];
const MINOR = [0, 3, 5, 7, 10, 12, 15], MAJOR = [0, 2, 4, 7, 9, 12, 14];
const songs = {};
function songFor(w) {
  if (songs[w]) return songs[w];
  const r = rng(w * 131 + 17), sc = (w % 2 === 0 || w === 7 || w === 9) ? MAJOR : MINOR;
  const lead = [], bass = [];
  for (let i = 0; i < 32; i++) lead.push(r() < .72 ? ROOTS[w] + 12 + sc[Math.floor(r() * sc.length)] : -1);
  for (let i = 0; i < 8; i++) bass.push(ROOTS[w] - 12 + sc[[0, 0, 3, 4, 2, 0, 4, 3][i] % sc.length]);
  return songs[w] = { lead, bass, bpm: 112 + w * 5 };
}
let mNext = 0, mStep = 0, musWorld = 0;
function musTick() {
  if (!AC || AC.state !== 'running' || !save.mus || !platAudio || sdkPaused) return;
  const sg = songFor(musWorld), spb = 60 / sg.bpm / 2;
  if (mNext < AC.currentTime) mNext = AC.currentTime + .05;
  while (mNext < AC.currentTime + .3) {
    const i = mStep % 32, dly = mNext - AC.currentTime;
    if (sg.lead[i] >= 0) tone(mf(sg.lead[i]), mf(sg.lead[i]), spb * .9, 'square', .1, dly, musG);
    if (i % 4 === 0) tone(mf(sg.bass[(i >> 2) % 8]), mf(sg.bass[(i >> 2) % 8]), spb * 3.6, 'triangle', .22, dly, musG);
    mNext += spb; mStep++;
  }
}
setInterval(musTick, 80);

// ---------------------------------------------------------------- state
let S = null;                 // engine state (the level being shown)
let mode = 'boot';            // boot | title | levels | play | menu | clear | fail | end
let curLevel = 0, cleared = false, failShown = false, lastClear = null;
let acc = 0, last = 0, firstDrawn = false;
let titleT = 0;

const screens = { title: $('sTitle'), levels: $('sLevels'), menu: $('sMenu'), clear: $('sClear'), fail: $('sFail'), end: $('sEnd') };
function showScreen(name) {
  for (const k in screens) screens[k].hidden = k !== name;
  mode = name || mode;
  const a = document.activeElement; if (a && a.blur && a !== document.body) a.blur();
  refreshChrome();
}
function hideScreens() { for (const k in screens) screens[k].hidden = true; const a = document.activeElement; if (a && a.blur) a.blur(); }

function titleState() {
  const li = Math.min(save.unlocked - 1, LEVEL_COUNT - 1);
  musWorld = worldOf(li);
  const s = newGame(li, { state: 'title' }); titleT = 0; return s;
}

// ---------------------------------------------------------------- input
let kL = 0, kR = 0, kJ = 0, padL = 0, padR = 0, padJ = 0, jl = 0, usedKeys = false, padWanted = false;
const JUMP_HOLD = 7;
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'j', KeyW: 'j', Space: 'j' };
function setKey(k, v) { if (k === 'l') kL = v; else if (k === 'r') kR = v; else kJ = v; }
function clearInputs() { kL = kR = kJ = 0; padL = padR = padJ = 0; jl = 0; dpadAct.clear(); jumpAct.clear(); updPad(); }

addEventListener('keydown', (e) => {
  audioUnlock();
  if (e.code === 'Escape') { if (mode === 'play') openMenu(); else if (mode === 'menu') closeMenu(); else if (mode === 'levels') toTitle(); return; }
  const k = KEYMAP[e.code];
  if (mode === 'play') {
    if (e.code === 'KeyP') { openMenu(); return; }
    if (k) {
      e.preventDefault();
      if (!usedKeys) { usedKeys = true; refreshChrome(); }
      if (k === 'j' && !kJ && !e.repeat) jl = JUMP_HOLD;
      setKey(k, 1);
    }
    return;
  }
  if (e.code === 'Enter' || e.code === 'Space') {
    const a = document.activeElement;
    if (a && a.tagName === 'BUTTON') return;          // let the focused button handle it
    const main = { title: 'bPlay', clear: 'bNext', fail: 'bRetry2', menu: 'bResume', end: 'bEnLevels' }[mode];
    if (main) { e.preventDefault(); $(main).click(); }
  }
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) setKey(k, 0); });
addEventListener('blur', clearInputs);

// on-screen pad (touch and mouse): one pointer id per active control
const pbL = $('pbL'), pbR = $('pbR'), dpad = $('dpad'), jumpEl = $('jump');
const dpadAct = new Map(), jumpAct = new Set();
function updPad() {
  let l = 0, r = 0; dpadAct.forEach(d => { if (d < 0) l = 1; else r = 1; });
  padL = l; padR = r; padJ = jumpAct.size ? 1 : 0;
  pbL.classList.toggle('on', !!l); pbR.classList.toggle('on', !!r); jumpEl.classList.toggle('on', !!padJ);
}
function bindDpad() {
  const dirOf = (e) => { const b = dpad.getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? -1 : 1; };
  dpad.addEventListener('pointerdown', (e) => { e.preventDefault(); audioUnlock(); try { dpad.setPointerCapture(e.pointerId); } catch (_) {} dpadAct.set(e.pointerId, dirOf(e)); updPad(); });
  dpad.addEventListener('pointermove', (e) => { if (dpadAct.has(e.pointerId)) { dpadAct.set(e.pointerId, dirOf(e)); updPad(); } });
  const end = (e) => { if (dpadAct.delete(e.pointerId)) updPad(); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => dpad.addEventListener(n, end));
  jumpEl.addEventListener('pointerdown', (e) => { e.preventDefault(); audioUnlock(); try { jumpEl.setPointerCapture(e.pointerId); } catch (_) {} jumpAct.add(e.pointerId); jl = JUMP_HOLD; updPad(); });
  const endJ = (e) => { if (jumpAct.delete(e.pointerId)) updPad(); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => jumpEl.addEventListener(n, endJ));
}
bindDpad();
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerdown', (e) => {
  audioUnlock();
  if (mode === 'play' && !padWanted && (e.pointerType === 'touch' || usedKeys) && e.target === cv) { padWanted = true; refreshChrome(); }
  if (e.pointerType === 'touch' && !padWanted) { padWanted = true; refreshChrome(); }
}, true);

// ---------------------------------------------------------------- layout
let VWpx = 0, VHpx = 0;
function refreshChrome() {
  const touchy = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || padWanted;
  const showPad = mode === 'play' && (touchy || !usedKeys);
  $('pad').hidden = !showPad;
  $('bMenu').hidden = mode !== 'play';
  document.body.classList.toggle('touch', touchy);
  layout();
}
function layout() {
  const W = Math.max(1, Math.floor(innerWidth)), H = Math.max(1, Math.floor(innerHeight));
  const portrait = H > W * 1.05;
  document.body.classList.toggle('portrait', portrait);
  const u = Math.max(8, Math.min(14, Math.min(W, H) / 30));
  const pb = Math.max(52, Math.min(86, Math.min(W, H) * .17));
  const root = document.documentElement.style;
  root.setProperty('--u', u + 'px'); root.setProperty('--pb', pb + 'px');
  const padOn = !$('pad').hidden;
  const reserve = padOn && portrait ? Math.round(pb * 1.45 + 36) : 0;
  const aw = W, ah = Math.max(40, H - reserve);
  let sc = Math.min(aw / VW, ah / VH);
  if (sc >= 1) { const fl = Math.floor(sc); if (fl / sc >= .88) sc = fl; }
  const cw = Math.max(1, Math.round(VW * sc)), ch = Math.max(1, Math.round(VH * sc));
  cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  const cl = Math.round((aw - cw) / 2), ct = Math.round((ah - ch) / 2);
  cv.style.left = cl + 'px'; cv.style.top = ct + 'px';
  // MENU sits just under the HUD bar, inside the canvas's top-right corner
  const mb = $('bMenu').style;
  mb.right = Math.max(4, W - (cl + cw) + 6) + 'px'; mb.top = Math.max(4, ct + Math.round(16 * sc) + 6) + 'px';
}
addEventListener('resize', layout);
addEventListener('orientationchange', () => setTimeout(layout, 60));

// ---------------------------------------------------------------- screens and flow
const STAR = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const pad5 = (n) => String(n).padStart(5, '0');

function startLevel(li) {
  li = Math.max(0, Math.min(LEVEL_COUNT - 1, li));
  curLevel = li; musWorld = worldOf(li);
  S = newGame(li, { lives: MAXLIVES });
  cleared = false; failShown = false; acc = 0; jl = 0;
  hideScreens(); mode = 'play'; refreshChrome();
}
function toTitle() {
  S = titleState();
  $('bPlay').textContent = save.unlocked > 1 ? 'CONTINUE LV ' + save.unlocked : 'PLAY';
  clearInputs();
  showScreen('title');
}
function openMenu() { if (mode !== 'play') return; clearInputs(); showScreen('menu'); $('bMenu').hidden = true; setTimeout(() => $('bResume').focus(), 0); }
function closeMenu() { if (mode !== 'menu') return; hideScreens(); mode = 'play'; acc = 0; last = performance.now(); refreshChrome(); }

function onClear() {
  cleared = true; clearInputs();
  const li = S.li, score = S.score, stars = starsFor(S);
  const improved = score > save.bests[li];
  if (improved) save.bests[li] = score;
  save.stars[li] = Math.max(save.stars[li], stars);
  save.unlocked = Math.max(save.unlocked, Math.min(LEVEL_COUNT, li + 2));
  pushScore(); writeSave();
  lastClear = { li, score, stars, improved, got: S.got, total: S.total };
  if (li === LEVEL_COUNT - 1) {
    $('enStars').textContent = save.stars.reduce((a, b) => a + b, 0) + ' / ' + LEVEL_COUNT * 3 + ' ★';
    $('enScore').textContent = 'TOTAL SCORE ' + save.best;
    showScreen('end'); setTimeout(() => $('bEnLevels').focus(), 0); return;
  }
  const L = getLevel(li);
  $('clName').textContent = 'LEVEL ' + (li + 1) + '  ' + L.name;
  $('clStars').textContent = STAR(stars);
  $('clScore').textContent = 'SCORE ' + score + (improved ? '  NEW BEST!' : '');
  $('clCoins').textContent = 'COINS ' + S.got + '/' + S.total;
  showScreen('clear'); setTimeout(() => $('bNext').focus(), 0);
}
function onFail() {
  failShown = true; clearInputs();
  $('flName').textContent = 'LEVEL ' + (S.li + 1) + '  ' + getLevel(S.li).name;
  showScreen('fail'); setTimeout(() => $('bRetry2').focus(), 0);
}

// level select
const lvBtns = [];
function buildGrid() {
  const grid = $('grid'); grid.textContent = '';
  for (let w = 0; w < 10; w++) {
    const h = document.createElement('div'); h.className = 'world';
    const b = document.createElement('b'); b.textContent = 'WORLD ' + (w + 1);
    h.appendChild(b); h.appendChild(document.createTextNode('  ' + WORLDS[w].name));
    const cells = document.createElement('div'); cells.className = 'cells';
    for (let k = 0; k < 10; k++) {
      const i = w * 10 + k, btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'lv'; btn.dataset.i = i;
      const n = document.createElement('span'); n.className = 'n'; n.textContent = i + 1;
      const s = document.createElement('span'); s.className = 'st';
      btn.appendChild(n); btn.appendChild(s); cells.appendChild(btn); lvBtns[i] = btn;
    }
    grid.appendChild(h); grid.appendChild(cells);
  }
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.lv'); if (!b || b.disabled) return;
    startLevel(+b.dataset.i);
  });
}
function openLevels() {
  let stars = 0;
  for (let i = 0; i < LEVEL_COUNT; i++) {
    const b = lvBtns[i], open = i < save.unlocked;
    b.disabled = !open; b.classList.toggle('cur', i === save.unlocked - 1 && save.unlocked < LEVEL_COUNT);
    b.querySelector('.st').textContent = open ? (save.stars[i] ? STAR(save.stars[i]) : '') : '--';
    b.setAttribute('aria-label', 'Level ' + (i + 1) + (open ? '' : ' locked'));
    stars += save.stars[i];
  }
  $('lvStars').textContent = stars + '/' + LEVEL_COUNT * 3;
  $('lvScore').textContent = save.bests.reduce((a, b) => a + b, 0);
  showScreen('levels');
  const cur = lvBtns[Math.min(save.unlocked - 1, LEVEL_COUNT - 1)];
  setTimeout(() => { try { cur.scrollIntoView({ block: 'center' }); } catch (_) {} }, 0);
}

function syncToggles() {
  document.querySelectorAll('.tSfx').forEach(b => { b.textContent = 'SOUND: ' + (save.sfx ? 'ON' : 'OFF'); });
  document.querySelectorAll('.tMus').forEach(b => { b.textContent = 'MUSIC: ' + (save.mus ? 'ON' : 'OFF'); });
}

function bindUI() {
  $('bPlay').onclick = () => { audioUnlock(); startLevel(Math.min(save.unlocked - 1, LEVEL_COUNT - 1)); };
  $('bLevels').onclick = openLevels;
  $('bLvBack').onclick = toTitle;
  $('bMenu').onclick = () => { $('bMenu').blur(); openMenu(); };
  $('bResume').onclick = closeMenu;
  $('bRestart').onclick = () => startLevel(curLevel);
  $('bMenuLevels').onclick = openLevels;
  $('bNext').onclick = () => startLevel(lastClear.li + 1);
  $('bRetry1').onclick = () => startLevel(lastClear.li);
  $('bClLevels').onclick = openLevels;
  $('bRetry2').onclick = () => startLevel(curLevel);
  $('bFlLevels').onclick = openLevels;
  $('bEnLevels').onclick = openLevels;
  $('bEnTitle').onclick = toTitle;
  document.querySelectorAll('.tSfx').forEach(b => b.onclick = () => { save.sfx = save.sfx ? 0 : 1; applyVol(); syncToggles(); writeSave(); if (save.sfx) SFX.coin(); });
  document.querySelectorAll('.tMus').forEach(b => b.onclick = () => { save.mus = save.mus ? 0 : 1; applyVol(); syncToggles(); writeSave(); });
}

// ---------------------------------------------------------------- SDK events, visibility
function suspendAll() { clearInputs(); if (AC && AC.state === 'running') AC.suspend().catch(() => {}); }
function resumeAll() { last = performance.now(); acc = 0; if (AC && AC.state === 'suspended' && !document.hidden && !sdkPaused) AC.resume().catch(() => {}); }
function hookSDK() {
  if (!inYT) return;
  try {
    yt.system.onPause(() => { sdkPaused = true; suspendAll(); });
    yt.system.onResume(() => { sdkPaused = false; resumeAll(); });
    try { platAudio = !!yt.system.isAudioEnabled(); } catch (_) {}
    yt.system.onAudioEnabledChange((on) => { platAudio = !!on; applyVol(); });
  } catch (e) { logErr(e); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) suspendAll(); else resumeAll(); });

// ---------------------------------------------------------------- main loop
function tick() {
  const inp = { l: kL || padL, r: kR || padR, j: kJ || padJ || jl > 0 };
  if (jl > 0) jl--;
  step(S, inp);
  for (let i = 0; i < S.ev.length; i++) sfx(S.ev[i]);
  if (S.state === 'next' && !cleared) onClear();
  else if (S.state === 'over' && S.stT > 45 && !failShown) onFail();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (sdkPaused || document.hidden) { last = now; return; }
  const dt = Math.min(100, now - last); last = now;
  if (S) {
    if (mode === 'play') { acc += dt; let n = 0; while (acc >= FRAME && n++ < 6) { acc -= FRAME; if (mode === 'play') tick(); } if (acc > FRAME * 6) acc = 0; }
    else if (S.state === 'title') { titleT++; S.t++; const L = getLevel(S.li), mx = Math.max(1, L.w * T - VW); S.cam = (titleT * .35) % (mx * 2); if (S.cam > mx) S.cam = mx * 2 - S.cam; }
    drawGame(ctx, S);
    if (!firstDrawn) {
      firstDrawn = true;
      try { if (inYT) yt.game.firstFrameReady(); } catch (e) { logErr(e); }
    }
  }
}

// ---------------------------------------------------------------- boot
async function boot() {
  bindUI(); buildGrid(); syncToggles();
  S = newGame(0, { state: 'title' });            // paint something right away
  layout();
  hookSDK();
  last = performance.now();
  requestAnimationFrame(frame);
  const fontP = withTimeout(document.fonts.load('8px "Press Start 2P"'), 3000).catch(() => {});
  await Promise.all([loadSave(), fontP]);
  applyVol(); syncToggles();
  if (save.best > save.sent) pushScore();         // a best score that never got sent
  writeSave();
  toTitle();
  try { if (inYT) yt.game.gameReady(); } catch (e) { logErr(e); }
}
boot();
