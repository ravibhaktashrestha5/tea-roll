'use strict';
/* Tea Roll - The Hill Garden Harvest
   Original tea-garden platformer. All art is drawn in code, all sound is synthesized. */
(() => {
  const TILE = 30, ROWS = 12, VH = ROWS * TILE;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const touchUI = document.getElementById('touch');
  const pauseBtn = document.getElementById('pauseBtn');
  let VW = 640, scale = 1, dpr = 1, S = 1;
  let tileCache = {};

  /* ---------- storage (optional, never required) ---------- */
  const SAVE_KEY = 'tearoll.v1';
  function loadSave() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.unlocked) return s; } catch (e) {}
    return { unlocked: 1, best: {}, stamps: {}, muted: false };
  }
  function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  const save = loadSave();

  /* ---------- sizing ---------- */
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return; // hidden tab or pane: keep the last good size and try again when it shows
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    VW = Math.round(Math.max(480, Math.min(820, VH * (w / h))));
    scale = Math.min(w / VW, h / VH);
    canvas.style.width = Math.round(VW * scale) + 'px';
    canvas.style.height = Math.round(VH * scale) + 'px';
    canvas.width = Math.round(VW * scale * dpr);
    canvas.height = Math.round(VH * scale * dpr);
    S = canvas.width / VW;
    tileCache = {};
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  /* ---------- input ---------- */
  const keys = { left: false, right: false, jump: false, roll: false };
  let pressed = {};
  function setKey(k, v) { if (v && !keys[k]) pressed[k] = true; keys[k] = v; }
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', KeyK: 'jump',
    ShiftLeft: 'roll', ShiftRight: 'roll', ArrowDown: 'roll', KeyS: 'roll', KeyX: 'roll', KeyJ: 'roll'
  };
  window.addEventListener('keydown', e => {
    unlockAudio();
    const k = KEYMAP[e.code];
    if (k) { setKey(k, true); e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') pressed.pause = true;
    if (e.code === 'Enter') pressed.confirm = true;
    if (e.code === 'KeyM') toggleMute();
  });
  window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) setKey(k, false); });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (state === 'play') state = 'pause'; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') state = 'pause'; });

  // touch pad: each pointer maps to the button under it, so sliding a thumb between buttons works
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const ptrKey = new Map();
  function keyUnder(x, y) { const el = document.elementFromPoint(x, y); return el && el.dataset ? el.dataset.k || null : null; }
  function refreshPad() {
    const held = new Set(ptrKey.values());
    for (const k of ['left', 'right', 'jump', 'roll']) {
      setKey(k, held.has(k));
      const b = touchUI.querySelector(`[data-k="${k}"]`);
      if (b) b.classList.toggle('on', held.has(k));
    }
  }
  touchUI.addEventListener('pointerdown', e => { unlockAudio(); e.preventDefault(); ptrKey.set(e.pointerId, keyUnder(e.clientX, e.clientY)); refreshPad(); });
  window.addEventListener('pointermove', e => { if (ptrKey.has(e.pointerId)) { ptrKey.set(e.pointerId, keyUnder(e.clientX, e.clientY)); refreshPad(); } });
  const ptrEnd = e => { if (ptrKey.delete(e.pointerId)) refreshPad(); };
  window.addEventListener('pointerup', ptrEnd);
  window.addEventListener('pointercancel', ptrEnd);
  touchUI.addEventListener('contextmenu', e => e.preventDefault());
  pauseBtn.addEventListener('click', () => { unlockAudio(); pressed.pause = true; });

  // taps / clicks on canvas menus
  let uiButtons = [], uiSel = 0;
  canvas.addEventListener('pointerdown', e => {
    unlockAudio();
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * VW, y = (e.clientY - r.top) / r.height * VH;
    for (const b of uiButtons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && !b.disabled) { b.action(); sfx('select'); return; }
    }
    if (state === 'pause') resume();
  });

  /* ---------- audio ---------- */
  let actx = null, muted = !!save.muted;
  function unlockAudio() {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (e) { actx = null; }
  }
  function toggleMute() { muted = !muted; save.muted = muted; writeSave(); }
  function tone(f0, f1, dur, type = 'square', vol = 0.12, delay = 0) {
    if (!actx || muted) return;
    try {
      const t = actx.currentTime + delay;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function sfx(n) {
    switch (n) {
      case 'jump': tone(260, 620, 0.14, 'square', 0.08); break;
      case 'letter': tone(990, 990, 0.06, 'square', 0.06); tone(1480, 1480, 0.1, 'square', 0.06, 0.06); break;
      case 'stamp': [660, 880, 1100, 1320].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.12, i * 0.07)); break;
      case 'stomp': tone(320, 70, 0.16, 'square', 0.1); break;
      case 'hurt': tone(420, 90, 0.3, 'sawtooth', 0.1); break;
      case 'spring': tone(180, 900, 0.25, 'triangle', 0.14); break;
      case 'roll': tone(140, 90, 0.1, 'triangle', 0.1); break;
      case 'heart': tone(520, 1040, 0.18, 'triangle', 0.12); break;
      case 'check': tone(520, 520, 0.08, 'triangle', 0.1); tone(780, 780, 0.14, 'triangle', 0.1, 0.08); break;
      case 'die': [400, 300, 200, 120].forEach((f, i) => tone(f, f * 0.9, 0.14, 'square', 0.09, i * 0.12)); break;
      case 'win': [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.12, i * 0.11)); break;
      case 'boss': tone(160, 60, 0.4, 'sawtooth', 0.12); break;
      case 'select': tone(700, 900, 0.07, 'square', 0.05); break;
      case 'bell': tone(1320, 1300, 0.9, 'triangle', 0.14); tone(1980, 1960, 0.7, 'sine', 0.06); break;
      case 'crack': tone(240, 120, 0.12, 'square', 0.05); break;
    }
  }

  /* ---------- levels ---------- */
  // Built with a small API so terrain and pickups line up by column and row.
  // Rows run 0 (top) to 11 (bottom). g(x0, x1, h) fills ground h tiles tall.
  const LEVELS = [
    {
      name: 'Ilam Tea Gardens', width: 120, make(L) {
        L.g(0, 18); L.g(18, 30, 3); L.g(33, 60); L.g(63, 80); L.g(83, 120);
        L.b(66, 8, 2, 2); L.p(36, 7, 3); L.p(76, 7, 4); L.b(102, 7, 4, 1);
        L.on(3, 'P');
        L.on(5, 'T', 'Move: arrows or A/D. Jump: Space or JUMP');
        L.on(15, 'T', 'Hold Shift or ROLL to curl up and knock tea bugs over');
        L.coins(7, 9, 4); L.on(12, 'C');
        L.coins(20, 7, 3); L.on(23, 'S'); L.at(26, 6, '*');
        L.coins(36, 6, 3); L.at(37, 4, '*'); L.on(42, 'S');
        L.on(50, '!'); L.on(54, '^'); L.coins(53, 3, 3); L.on(58, 'N');
        L.on(70, 'C'); L.on(74, 'S'); L.coins(76, 6, 4); L.at(81, 7, 'h');
        L.on(88, 'S'); L.on(92, 'C'); L.coins(95, 9, 5); L.on(99, 'N');
        L.at(104, 5, '*'); L.coins(108, 9, 3);
        L.on(114, 'F');
      }
    },
    {
      name: 'Prayer Flag Pass', width: 150, theme: 'himalaya', make(L) {
        L.g(0, 14); L.g(23, 40); L.g(40, 46, 4); L.g(46, 58); L.g(62, 80); L.g(87, 110); L.g(112, 150);
        L.p(15, 8, 3); L.p(19, 6, 3); L.p(59, 8, 2); L.p(81, 8, 2); L.p(84, 6, 2); L.b(104, 7, 3, 1);
        L.on(2, 'P'); L.on(4, 'T', 'High on the pass, Crowbar Gang crows guard the stolen leaves. Bop them from above');
        L.coins(6, 9, 3); L.on(10, 'S');
        L.at(20, 4, '*'); L.coins(25, 9, 4); L.at(28, 7, 'V'); L.on(31, 'C'); L.on(35, 'S');
        L.on(43, 'N'); L.on(48, '!'); L.on(52, '^'); L.coins(50, 5, 5); L.at(52, 3, '*');
        L.at(66, 7, 'V'); L.on(70, 'S'); L.on(73, 'C'); L.on(76, 'S'); L.at(85, 5, 'h');
        L.at(92, 7, 'V'); L.on(95, 'N'); L.on(99, 'C'); L.coins(100, 9, 3); L.at(105, 5, '*'); L.on(108, 'S');
        L.on(114, '!'); L.at(120, 7, 'V'); L.on(124, 'S'); L.at(127, 6, 'V'); L.on(130, 'C'); L.on(133, 'N');
        L.coins(136, 8, 5); L.on(144, 'F');
      }
    },
    {
      name: 'Durbar Square', width: 162, theme: 'durbar', make(L) {
        L.g(0, 12); L.g(16, 30, 3); L.g(30, 34, 5); L.g(38, 55); L.g(64, 90); L.g(93, 128); L.g(128, 162);
        L.p(13, 8, 2); L.p(27, 6, 3); L.p(55, 8, 2); L.p(58, 7, 2); L.p(61, 8, 2); L.b(68, 4, 3, 1); L.b(118, 7, 3, 1);
        L.on(2, 'P'); L.on(4, 'T', 'Thulo Kaag roosts over the old temple square with the last basket of leaves');
        L.on(8, 'C');
        L.on(19, 'S'); L.on(23, 'S'); L.at(25, 6, 'V'); L.at(28, 4, '*'); L.on(32, 'N');
        L.on(40, '!'); L.coins(42, 9, 5); L.at(46, 7, 'V'); L.on(49, 'C'); L.on(52, 'S'); L.at(59, 5, 'h');
        L.on(66, '^'); L.at(69, 3, '*'); L.coins(72, 9, 3); L.on(73, 'S'); L.on(76, 'S'); L.at(80, 7, 'V');
        L.on(84, 'N'); L.on(87, 'C');
        L.on(95, '!'); L.coins(98, 9, 4); L.at(102, 7, 'V'); L.on(105, 'C'); L.at(108, 6, 'V');
        L.on(111, 'S'); L.on(115, 'N'); L.at(119, 5, '*'); L.on(122, 'S');
        L.on(130, '!'); L.at(135, 8, 'h'); L.at(146, 2, 'K'); L.on(157, 'F');
      }
    },
    {
      // Puzzle level: O = pushable stone, k = key, L = locked door, _ = pressure plate, G = bamboo gate (linked by id)
      name: 'Moonlit Monastery', width: 150, theme: 'night', make(L) {
        L.g(0, 18); L.g(18, 30, 6); L.g(30, 86); L.g(89, 100); L.g(100, 108, 6); L.g(108, 150);
        L.p(34, 7, 3); L.p(38, 5, 3);
        L.b(44, 0, 1, 7); L.b(70, 0, 1, 7); L.b(112, 0, 1, 7);
        L.on(2, 'P');
        L.on(4, 'T', 'Walk into the stone to push it, then climb on it to reach the high wall');
        L.coins(6, 9, 2); L.on(11, 'O');
        L.coins(20, 5, 3); L.on(25, 'S'); L.at(28, 3, '*');
        L.on(32, 'T', 'The monastery door is locked. Find the golden key');
        L.coins(34, 6, 3); L.at(40, 4, 'k'); L.at(39, 3, '*'); L.on(41, 'S');
        L.at(44, 9, 'L');
        L.on(47, '!'); L.on(49, 'T', 'Push a stone onto the plate to hold the bamboo gate open');
        L.on(52, 'O'); L.at(57, 9, '_', 'a'); L.coins(60, 9, 3); L.on(64, 'S'); L.at(70, 9, 'G', 'a');
        L.on(73, '!'); L.at(77, 7, 'V'); L.on(80, 'C'); L.coins(82, 9, 3);
        L.on(91, '!'); L.on(94, 'O'); L.coins(101, 5, 2); L.at(104, 5, 'k'); L.at(106, 3, '*');
        L.at(112, 9, 'L');
        L.on(116, 'S'); L.at(117, 7, 'h'); L.at(121, 7, 'V'); L.on(125, 'N'); L.on(129, 'C');
        L.coins(131, 9, 4); L.on(136, 'S'); L.at(139, 6, 'V');
        L.on(144, 'F');
      }
    },
    {
      // ~ = cracked bamboo, sp() = spike floor, Q = bell ("gate id : frames open")
      name: 'Lantern Steps', width: 170, theme: 'night', make(L) {
        L.g(0, 12); L.g(21, 46); L.g(46, 140); L.g(147, 170);
        L.sp(46, 49); L.sp(100, 103); L.sp(126, 129);
        L.c(13, 8, 2); L.c(16, 7, 2); L.c(19, 8, 1);
        L.c(62, 7, 2); L.c(84, 8, 2); L.c(87, 6, 2); L.c(90, 4, 2); L.c(141, 8, 2); L.c(144, 8, 2);
        L.b(43, 0, 1, 7); L.b(75, 0, 1, 7); L.b(110, 0, 1, 7);
        L.on(2, 'P'); L.on(4, 'T', 'Cracked bamboo drops soon after you land on it. Keep moving!');
        L.coins(13, 7, 2); L.coins(16, 6, 2); L.at(17, 4, '*');
        L.on(22, '!'); L.on(24, 'Q', 'b:330'); L.on(26, 'T', 'Ring the bell and its gate opens for a few seconds. Run!');
        L.coins(28, 9, 3); L.on(31, 'S'); L.on(34, 'C'); L.on(38, 'N'); L.at(43, 9, 'G', 'b');
        L.on(50, '!'); L.on(52, 'T', 'This gate needs a stone on both plates');
        L.on(54, 'O'); L.at(58, 9, '_', 'c'); L.on(61, 'O'); L.at(67, 9, '_', 'c'); L.at(63, 4, '*'); L.coins(69, 9, 3);
        L.at(75, 9, 'G', 'c');
        L.on(78, '!'); L.coins(84, 7, 2); L.at(88, 2, '*'); L.at(91, 3, 'k');
        L.at(95, 6, 'V'); L.on(105, 'S'); L.at(110, 9, 'L');
        L.on(113, '!'); L.on(116, 'S'); L.at(117, 6, 'h'); L.at(119, 7, 'V'); L.on(122, 'N');
        L.on(132, 'C'); L.coins(133, 9, 3); L.on(137, 'S'); L.at(144, 5, 'V');
        L.on(150, 'S'); L.coins(152, 9, 3); L.on(156, 'N'); L.on(163, 'F');
      }
    },
    {
      name: 'Summit Shrine', width: 192, theme: 'night', make(L) {
        L.g(0, 10); L.g(22, 47); L.g(47, 60); L.g(60, 95, 3); L.g(95, 112); L.g(120, 140); L.g(140, 192);
        L.sp(28, 30); L.sp(42, 44); L.sp(54, 60); L.sp(105, 108); L.sp(133, 136);
        L.c(11, 8, 1); L.c(14, 7, 1); L.c(17, 8, 1); L.c(20, 7, 1);
        L.c(113, 8, 1); L.c(115, 7, 1); L.c(117, 8, 1); L.c(119, 7, 1);
        L.b(46, 0, 1, 7); L.b(59, 6, 7, 1); L.b(73, 0, 1, 6); L.b(77, 0, 1, 6); L.b(84, 0, 1, 6);
        L.on(2, 'P'); L.on(4, 'T', 'Summit Shrine. The last of the harvest waits at the top. Watch your step');
        L.at(14, 4, '*'); L.at(17, 3, 'V');
        L.on(23, '!'); L.on(24, 'Q', 'd:340'); L.on(26, 'T', 'Both bells must be ringing to open the gate. Be quick!');
        L.coins(31, 9, 2); L.on(33, 'S'); L.on(36, 'Q', 'd:340'); L.on(40, 'N'); L.at(46, 9, 'G', 'd');
        L.on(49, '!'); L.on(50, 'T', 'Roll into the stone to send it over the spikes, then hop across on it');
        L.on(52, 'O');
        L.at(62, 5, 'O'); L.at(64, 4, '*'); L.at(66, 8, '_', 'e'); L.on(68, 'T', 'Drop the stone onto the plate to open the cage');
        L.at(73, 8, 'G', 'e'); L.at(75, 8, 'k'); L.at(77, 8, 'G', 'e');
        L.at(80, 5, 'V'); L.at(84, 8, 'L');
        L.on(87, '!'); L.on(90, 'S'); L.coins(91, 8, 3); L.on(97, 'N'); L.on(101, 'S'); L.on(102, 'C');
        L.at(116, 3, 'V'); L.at(118, 4, '*');
        L.on(122, '!'); L.at(124, 7, 'h'); L.on(126, 'N'); L.on(130, 'S'); L.on(138, 'C');
        L.on(142, '!'); L.at(146, 8, 'h'); L.b(145, 8, 1, 2); L.b(181, 8, 1, 2); L.on(143, 'T', 'Hiumanche the yeti guards the summit. Too tough to stomp, unless he charges into a pillar'); L.at(166, 8, 'Y', '4'); L.on(186, 'F');
      }
    },
    {
      // wat() = lake water, M = moving boat or lift "h|v:range px:speed"
      name: 'Phewa Lake', width: 170, theme: 'lake', make(L) {
        L.g(0, 14); L.wat(14, 26); L.g(26, 40); L.wat(40, 48); L.g(48, 51); L.wat(51, 58); L.g(58, 64); L.g(64, 80, 6); L.g(80, 100); L.wat(100, 116); L.g(116, 170);
        L.b(84, 0, 1, 7);
        L.on(2, 'P'); L.on(4, 'T', 'Phewa Lake. Ride the boats across. Fall in and you lose a heart');
        L.coins(6, 9, 3); L.at(14, 9, 'M', 'h:296:0.011');
        L.on(27, '!'); L.coins(29, 9, 3); L.on(32, 'S'); L.on(36, 'N');
        L.at(40, 9, 'M', 'h:176:0.013'); L.at(49, 6, '*'); L.at(51, 9, 'M', 'h:146:0.014');
        L.on(59, '!'); L.on(60, 'T', 'Ride the lift up to the high dock'); L.at(61, 8, 'M', 'v:130:0.012');
        L.on(67, 'S'); L.at(70, 3, '*'); L.at(72, 5, 'k'); L.coins(74, 5, 3); L.at(76, 3, 'V');
        L.at(84, 9, 'L'); L.on(87, '!'); L.on(90, 'S'); L.on(94, 'C'); L.coins(95, 9, 3);
        L.at(100, 9, 'M', 'h:416:0.008'); L.at(104, 6, 'V'); L.at(111, 5, 'V'); L.at(108, 6, '*');
        L.on(118, '!'); L.on(122, 'N'); L.on(126, 'S'); L.at(129, 7, 'h'); L.on(132, 'C'); L.coins(134, 9, 4); L.on(140, 'S');
        L.at(144, 7, 'V'); L.on(148, 'N'); L.on(152, 'S'); L.coins(155, 9, 3); L.on(163, 'F');
      }
    },
    {
      // R = rhino "from col:to col". Rhinos are friendly: ride them over the thorny grass
      name: 'Chitwan Jungle', width: 172, theme: 'jungle', make(L) {
        L.g(0, 36); L.wat(36, 50); L.g(50, 112); L.wat(112, 119); L.g(119, 121); L.wat(121, 128); L.g(128, 172);
        L.b(76, 0, 1, 7);
        L.on(2, 'P'); L.on(4, 'T', 'Chitwan. Thorny grass ahead. Hop on the rhino and let it carry you across');
        L.coins(6, 9, 3); L.on(14, '!');
        for (let x = 18; x <= 30; x++) L.on(x, 'C');
        L.at(16, 9, 'R', '16:33'); L.at(25, 5, '*'); L.coins(21, 7, 3); L.on(35, 'S');
        L.at(36, 9, 'M', 'h:356:0.01'); L.at(43, 6, '*'); L.at(46, 5, 'V');
        L.on(51, '!'); L.on(52, 'Q', 'j:330'); L.on(53, 'T', 'This gate needs the plate held down AND the bell ringing');
        L.on(55, 'O'); L.at(61, 9, '_', 'j'); L.coins(64, 9, 3); L.on(68, 'S'); L.on(72, 'N'); L.at(76, 9, 'G', 'j');
        L.on(80, '!');
        for (let x = 86; x <= 100; x++) L.on(x, 'C');
        L.at(83, 9, 'R', '83:104'); L.at(93, 5, '*'); L.at(97, 5, 'V');
        L.on(106, 'S'); L.coins(107, 9, 3);
        L.at(112, 9, 'M', 'h:146:0.013'); L.at(121, 9, 'M', 'h:146:0.013');
        L.on(130, '!'); L.on(134, 'N'); L.on(138, 'S'); L.at(141, 7, 'h'); L.on(144, 'C'); L.coins(146, 9, 4);
        L.on(152, 'S'); L.at(156, 7, 'V'); L.on(159, 'N'); L.on(165, 'F');
      }
    },
    {
      // ice() = slippery floor, I = icicle, wind = gust zones (tiles, push px/frame, cycle, frames blowing)
      name: 'Khumbu Icefall', width: 176, theme: 'snow', wind: [{ x0: 40, x1: 70, force: -3.2, period: 300, on: 120 }], make(L) {
        L.g(0, 30); L.ice(12, 30); L.sp(22, 24);
        L.p(30, 10, 6); L.g(36, 46); L.c(46, 10, 6); L.g(52, 90); L.sp(60, 62);
        L.b(74, 5, 12, 1); L.g(90, 104); L.ice(90, 104); L.g(104, 112, 6); L.g(112, 140); L.g(146, 176);
        L.b(116, 0, 1, 7); L.b(152, 5, 8, 1);
        L.on(2, 'P'); L.on(4, 'T', 'Khumbu Icefall. Ice is slippery, so start braking early!');
        L.coins(13, 9, 3); L.on(18, 'S'); L.coins(31, 9, 3); L.at(33, 6, '*');
        L.on(37, '!'); L.on(39, 'T', 'Gusts blow you back. Cross the cracked ladder between gusts');
        L.coins(53, 9, 3); L.on(56, 'S'); L.on(66, 'N');
        L.on(71, '!'); L.at(76, 6, 'I'); L.at(79, 6, 'I'); L.at(82, 6, 'I'); L.at(85, 6, 'I'); L.at(80, 7, '*'); L.coins(76, 9, 3);
        L.on(91, '!'); L.on(93, 'O'); L.on(95, 'T', 'The stone slides a long way on ice. Use it to climb the ledge');
        L.coins(105, 5, 2); L.at(108, 5, 'k'); L.at(110, 3, '*');
        L.at(116, 9, 'L'); L.on(119, '!'); L.on(123, 'S'); L.at(127, 7, 'V'); L.on(131, 'N'); L.at(134, 7, 'h'); L.coins(136, 9, 3);
        L.at(140, 9, 'M', 'h:116:0.014');
        L.on(148, '!'); L.at(154, 6, 'I'); L.at(157, 6, 'I'); L.on(162, 'S'); L.coins(164, 9, 3); L.on(170, 'F');
      }
    },
    {
      // the long climb: three boss arenas, each gate opens when its boss ("hp:id") is beaten
      name: 'Everest Summit', width: 290, theme: 'summit',
      wind: [{ x0: 9, x1: 24, force: -2.0, period: 280, on: 100 }, { x0: 98, x1: 124, force: -2.4, period: 300, on: 110 }, { x0: 216, x1: 236, force: -2.6, period: 300, on: 120 }],
      make(L) {
        L.g(0, 10); L.c(11, 8, 1); L.c(14, 7, 1); L.c(17, 6, 1); L.c(20, 7, 1);
        L.g(22, 48); L.ice(26, 44); L.sp(32, 34); L.b(46, 0, 1, 7);
        L.g(48, 66); L.ice(48, 58); L.b(58, 9, 1, 1); L.b(64, 0, 1, 7);
        L.g(66, 98); L.b(97, 0, 1, 7);
        L.g(98, 126); L.b(104, 5, 12, 1); L.c(126, 10, 6);
        L.g(132, 168); L.g(140, 152, 7); L.b(160, 0, 1, 7);
        L.g(166, 208); L.b(168, 8, 1, 2); L.b(200, 8, 1, 2); L.b(204, 0, 1, 7);
        L.g(216, 236); L.sp(224, 226); L.g(236, 290);
        L.on(2, 'P'); L.on(4, 'T', 'Everest. The gang has the last of the harvest at the top. Three bosses stand in the way');
        L.at(14, 4, '*'); L.coins(11, 7, 1); L.coins(17, 5, 1);
        L.on(23, '!'); L.on(24, 'Q', 'z:360'); L.on(25, 'T', 'Ring both bells, then race over the ice before they stop');
        L.coins(28, 9, 3); L.on(36, 'S'); L.on(38, 'Q', 'z:360'); L.on(42, 'N'); L.at(46, 9, 'G', 'z');
        L.on(49, '!'); L.on(50, 'O'); L.on(52, 'T', 'Slide the stone onto the plate. The block will stop it'); L.at(57, 9, '_', 'y'); L.at(64, 9, 'G', 'y');
        L.on(67, '!'); L.on(68, 'T', 'Thulo Kaag is back. Beat him to open the gate'); L.at(70, 7, 'h'); L.at(84, 2, 'K', '3:b1'); L.at(97, 9, 'G', 'b1');
        L.on(99, '!'); L.at(106, 6, 'I'); L.at(109, 6, 'I'); L.at(112, 6, 'I'); L.at(115, 6, 'I'); L.at(110, 7, '*'); L.coins(117, 9, 3); L.on(121, 'S');
        L.on(133, '!'); L.on(134, 'T', 'Ride the lift to the ledge for the key'); L.at(136, 8, 'M', 'v:140:0.011');
        L.at(146, 4, 'k'); L.at(148, 2, '*'); L.coins(142, 4, 3); L.at(160, 9, 'L');
        L.on(164, '!'); L.on(166, 'T', 'Hiumanche again! Make him charge a pillar, then stomp'); L.at(171, 7, 'h'); L.at(184, 8, 'Y', '4:b2'); L.at(204, 9, 'G', 'b2');
        L.at(208, 9, 'M', 'h:176:0.013');
        L.on(217, '!'); L.on(220, 'S'); L.coins(227, 9, 3); L.at(230, 7, 'V');
        L.on(238, '!'); L.on(240, 'T', 'Kaag Raja, king of the crows! Roll under his swoop, then stomp him while he rests');
        L.at(242, 8, 'h'); L.at(270, 8, 'h'); L.at(260, 2, 'Z', '5:b3'); L.on(284, 'F');
      }
    }
  ];

  function buildLevel(def) {
    const W = def.width;
    const grid = Array.from({ length: ROWS }, () => new Array(W).fill(' '));
    const ents = [];
    const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < ROWS) grid[y][x] = c; };
    const L = {
      g(x0, x1, h = 2) { for (let x = x0; x < x1; x++) for (let y = ROWS - h; y < ROWS; y++) set(x, y, '#'); },
      b(x, y, w = 1, h = 1) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) set(x + i, y + j, 'B'); },
      p(x, y, len) { for (let i = 0; i < len; i++) set(x + i, y, '='); },
      c(x, y, len) { for (let i = 0; i < len; i++) set(x + i, y, '~'); },          // cracked bamboo: drops after you step on it
      sp(x0, x1) { for (let x = x0; x < x1; x++) { set(x, ROWS - 2, 'x'); set(x, ROWS - 1, '#'); } }, // spike floor
      wat(x0, x1) { for (let x = x0; x < x1; x++) { set(x, ROWS - 2, 'w'); set(x, ROWS - 1, 'w'); } }, // lake or river: costs a heart
      ice(x0, x1) { for (let x = x0; x < x1; x++) { set(x, ROWS - 2, 'i'); set(x, ROWS - 1, '#'); } }, // slippery ice floor
      top(x) { for (let y = 0; y < ROWS; y++) if (grid[y][x] !== ' ') return y; return ROWS; },
      at(x, y, ch, text) { ents.push({ ch, x, y, text }); },
      on(x, ch, text) { ents.push({ ch, x, y: L.top(x) - 1, text }); },
      coins(x, y, n) { for (let i = 0; i < n; i++) ents.push({ ch: 'o', x: x + i, y }); }
    };
    def.make(L);
    return { grid, ents, W, name: def.name, top: L.top, theme: def.theme || 'day', wind: def.wind || [] };
  }

  /* ---------- world state ---------- */
  let state = 'title', levelIdx = 0, lvl = null, frame = 0;
  let player, enemies, items, fx, shots, camX = 0, banner = 0;
  let lives = 3, score = 0, levelStartScore = 0, letters = 0, lettersTotal = 0, stampsGot = [], levelTime = 0;
  let respawn = { x: 0, y: 0 }, deathT = 0, clearT = 0, shake = 0, boss = null, totalRun = 0;
  let boulders = [], gates = [], plates = [], hasKey = false, keyNag = 0;
  let movers = [], rhinos = [], bosses = [];

  const solid = c => c === '#' || c === 'B' || c === 'x' || c === 'i';
  function solidAt(tx, ty) {
    if (tx < 0 || tx >= lvl.W) return true;
    if (ty < 0 || ty >= ROWS) return false;
    return solid(lvl.grid[ty][tx]);
  }
  function plankAt(tx, ty) { return tx >= 0 && tx < lvl.W && ty >= 0 && ty < ROWS && (lvl.grid[ty][tx] === '=' || lvl.grid[ty][tx] === '~'); }

  function startLevel(i, keepScore) {
    levelIdx = i;
    lvl = buildLevel(LEVELS[i]);
    if (!keepScore) score = 0;
    levelStartScore = score;
    enemies = []; items = []; fx = []; shots = []; boss = null;
    boulders = []; gates = []; plates = []; hasKey = false; keyNag = 0;
    movers = []; rhinos = []; bosses = [];
    letters = 0; lettersTotal = 0; stampsGot = []; levelTime = 0; deathT = 0; clearT = 0;
    let stampN = 0;
    for (const e of lvl.ents) {
      const px = e.x * TILE, py = e.y * TILE;
      switch (e.ch) {
        case 'P': respawn = { x: px + 4, y: py + TILE - 26 }; break;
        case 'S': enemies.push({ type: 'scorp', x: px + 3, y: py + TILE - 16, w: 24, h: 16, vx: -0.8, vy: 0, alive: true, t: 0 }); break;
        case 'N': enemies.push({ type: 'snake', x: px + 6, y: py + TILE - 28, w: 18, h: 28, baseY: py + TILE, alive: true, t: (e.x * 37) % 150 }); break;
        case 'V': enemies.push({ type: 'crow', x: px, y: py, w: 26, h: 18, bx: px, by: py, alive: true, t: e.x * 13, face: -1 }); break;
        // bosses take "hp:id"; a gate with the same id opens once that boss is beaten
        case 'K': {
          const ground = lvl.top(e.x) * TILE, [hp, id] = String(e.text || '3').split(':');
          boss = { type: 'boss', name: 'THULO KAAG', label: 'Thulo Kaag', id, x: px, y: 60, w: 56, h: 40, hp: +hp || 3, maxHp: +hp || 3, st: 'hover', t: 0, inv: 0, dir: -1, minX: px - 9 * TILE, maxX: px + 7 * TILE, ground, alive: true, dropT: 60, face: -1, dead: false };
          enemies.push(boss); bosses.push(boss); break;
        }
        case 'Y': { // Hiumanche the yeti: ground boss, arena bounded by the nearest stone pillars
          const ground = lvl.top(e.x) * TILE, [hp, id] = String(e.text || '4').split(':');
          let lx = e.x, rx = e.x;
          while (lx > 0 && lvl.grid[ROWS - 3][lx] !== 'B') lx--;
          while (rx < lvl.W - 1 && lvl.grid[ROWS - 3][rx] !== 'B') rx++;
          boss = { type: 'yeti', name: 'HIUMANCHE', label: 'Hiumanche', id, x: px - 15, y: ground - 64, w: 60, h: 64, sx: px - 15,
            hp: +hp || 4, maxHp: +hp || 4, st: 'walk', t: 0, inv: 0, face: -1, throwT: 90,
            minX: (lx + 1) * TILE, maxX: rx * TILE - 60, ground, alive: true, dead: false };
          enemies.push(boss); bosses.push(boss); break;
        }
        case 'Z': { // Kaag Raja, the Crow King
          const ground = lvl.top(e.x) * TILE, [hp, id] = String(e.text || '5').split(':');
          boss = { type: 'king', name: 'KAAG RAJA', label: 'Kaag Raja', id, x: px, y: 50, w: 70, h: 48, sx: px,
            hp: +hp || 5, maxHp: +hp || 5, st: 'hover', t: 0, inv: 0, dir: -1, face: -1, dropT: 60,
            minX: px - 16 * TILE, maxX: px + 11 * TILE - 70, ground, alive: true, dead: false };
          enemies.push(boss); bosses.push(boss); break;
        }
        case 'M': { // moving platform "h|v:range px:speed"
          const [kind, range, sp] = String(e.text).split(':');
          movers.push({ kind, range: +range, sp: +sp, x: px, y: py + 20, ox: px, oy: py + 20, w: 64, h: 12, t: 0, dx: 0, dy: 0 });
          break;
        }
        case 'R': { // rhino: walks between two columns "from:to"; you can ride on its back
          const [a, b] = String(e.text).split(':').map(Number), ground = lvl.top(e.x) * TILE;
          const r = { minX: a * TILE, maxX: b * TILE - 58, x: a * TILE, y: ground - 34, w: 58, h: 34, dir: 1, pause: 0, dx: 0, dy: 0, t: 0 };
          rhinos.push(r); break;
        }
        case 'I': items.push({ type: 'icicle', x: px + 9, y: py, oy: py, w: 12, h: 24, st: 'hang', t: 0, vy: 0 }); break;
        case 'o': items.push({ type: 'letter', x: px + 7, y: py + 9, w: 16, h: 12 }); lettersTotal++; break;
        case '*': items.push({ type: 'stamp', x: px + 4, y: py + 4, w: 22, h: 22, n: stampN++ }); break;
        case 'h': items.push({ type: 'heart', x: px + 6, y: py + 7, w: 18, h: 16 }); break;
        case 'C': items.push({ type: 'cactus', x: px + 8, y: py + 5, w: 14, h: 25, dx: px, dy: py }); break;
        case '^': items.push({ type: 'spring', x: px + 2, y: py + TILE - 14, w: 26, h: 14, sq: 0 }); break;
        case '!': items.push({ type: 'check', x: px + 6, y: py - TILE + 4, w: 18, h: 56, on: false }); break;
        case 'F': items.push({ type: 'mailbox', x: px - 2, y: py - 14, w: 34, h: 44 }); break;
        case 'T': items.push({ type: 'sign', x: px + 2, y: py + 8, w: 26, h: 22, text: e.text }); break;
        case 'O': boulders.push({ x: px + 1, y: py + 2, w: 28, h: 28, ox: px + 1, oy: py + 2, vx: 0, vy: 0, vel: 0, ang: 0, dx: 0 }); break;
        case 'k': items.push({ type: 'key', x: px + 6, y: py + 6, w: 18, h: 18 }); break;
        case 'L': gates.push({ kind: 'lock', x: px, y: py - 2 * TILE, w: TILE, h: 3 * TILE, open: 0, unlocked: false }); break;
        case 'G': gates.push({ kind: 'plate', id: e.text, x: px, y: py - 2 * TILE, w: TILE, h: 3 * TILE, open: 0 }); break;
        case '_': plates.push({ id: e.text, x: px, y: py + TILE - 6, w: TILE, h: 6, down: false }); break;
        case 'Q': { // temple bell: "id:frames" opens gate id for that long
          const [id, dur] = String(e.text).split(':');
          items.push({ type: 'bell', id, dur: +dur || 300, timer: 0, swing: 0, x: px + 3, y: py - 12, w: 24, h: 42 }); break;
        }
      }
    }
    lvl.crumb = new Map();
    const hasCrumble = lvl.grid.some(row => row.includes('~'));
    lvl.dyn = boulders.length > 0 || gates.length > 0 || hasCrumble || movers.length > 0 || rhinos.length > 0 || items.some(it => it.type === 'icicle');
    lvl.safe = { x: respawn.x, bottom: respawn.y + 26 };
    spawnPlayer(true);
    camX = Math.max(0, player.x - VW / 3);
    banner = 150;
    state = 'play';
  }

  function spawnPlayer(fresh) {
    player = { x: respawn.x, y: respawn.y, w: 22, h: 26, vx: 0, vy: 0, face: 1, onGround: false, roll: false,
      hp: 3, inv: fresh ? 0 : 90, coyote: 0, buffer: 0, anim: 0, rollAng: 0, jumpHeld: false, dead: false };
  }

  /* ---------- physics ---------- */
  function moveX(e) {
    e.x += e.vx; e.hitWall = false;
    const top = Math.floor(e.y / TILE), bot = Math.floor((e.y + e.h - 0.01) / TILE);
    if (e.vx > 0) {
      const tx = Math.floor((e.x + e.w - 0.01) / TILE);
      for (let ty = top; ty <= bot; ty++) if (solidAt(tx, ty)) { e.x = tx * TILE - e.w; e.vx = 0; e.hitWall = true; break; }
    } else if (e.vx < 0) {
      const tx = Math.floor(e.x / TILE);
      for (let ty = top; ty <= bot; ty++) if (solidAt(tx, ty)) { e.x = (tx + 1) * TILE; e.vx = 0; e.hitWall = true; break; }
    }
    if (lvl.dyn) for (const b of solidBoxes(e)) if (overlap(e, b)) {
      if (e.x + e.w / 2 < b.x + b.w / 2) e.x = b.x - e.w; else e.x = b.x + b.w;
      e.vx = 0; e.hitWall = true;
    }
  }
  // stones and closed doors/gates are solid boxes that move or open
  function gateBox(g) { const h = g.h * (1 - g.open); return h > 1 ? { x: g.x, y: g.y, w: g.w, h } : null; }
  function solidBoxes(e) {
    const out = [];
    for (const g of gates) { const b = gateBox(g); if (b) out.push(b); }
    for (const b of boulders) if (b !== e) out.push(b);
    for (const m of movers) if (m !== e) out.push(m);
    for (const r of rhinos) if (r !== e) out.push(r);
    return out;
  }
  function shiftX(e, dx) { const v = e.vx; e.vx = dx; moveX(e); const hit = e.hitWall; e.vx = v; return hit; }
  function moveY(e) {
    const prevBottom = e.y + e.h, prevTop = e.y;
    e.y += e.vy; e.onGround = false; e.bonk = false; e.standOn = null;
    const l = Math.floor(e.x / TILE), r = Math.floor((e.x + e.w - 0.01) / TILE);
    if (e.vy > 0) {
      const ty = Math.floor((e.y + e.h - 0.01) / TILE);
      for (let tx = l; tx <= r; tx++) {
        if (solidAt(tx, ty) || (plankAt(tx, ty) && prevBottom <= ty * TILE + 0.5)) { e.y = ty * TILE - e.h; e.vy = 0; e.onGround = true; break; }
      }
    } else if (e.vy < 0) {
      const ty = Math.floor(e.y / TILE);
      for (let tx = l; tx <= r; tx++) if (solidAt(tx, ty)) { e.y = (ty + 1) * TILE; e.vy = 0; e.bonk = true; break; }
    }
    if (lvl.dyn) for (const b of solidBoxes(e)) if (overlap(e, b)) {
      if (prevBottom <= b.y + 0.5) { e.y = b.y - e.h; e.vy = 0; e.onGround = true; e.standOn = b; }
      else if (e.vy < 0 && prevTop >= b.y + b.h - 0.5) { e.y = b.y + b.h; e.vy = 0; e.bonk = true; }
    }
  }
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  function headroom(p, h) {
    const ny = p.y + p.h - h;
    const l = Math.floor(p.x / TILE), r = Math.floor((p.x + p.w - 0.01) / TILE);
    for (let tx = l; tx <= r; tx++) if (solidAt(tx, Math.floor(ny / TILE))) return false;
    return true;
  }

  function puff(x, y, n, color, spread = 2, up = 1.5) {
    for (let i = 0; i < n; i++) fx.push({ x, y, vx: (Math.random() - 0.5) * spread * 2, vy: -Math.random() * up * 2, life: 30 + Math.random() * 20, max: 50, c: color, s: 2 + Math.random() * 3 });
  }
  function popText(x, y, text, c = '#fff') { fx.push({ x, y, vx: 0, vy: -0.6, life: 50, max: 50, text, c }); }

  /* ---------- update ---------- */
  const G = 0.55, MAXFALL = 11, RUN = 3.6, ROLLMAX = 5.6;

  function hurt() {
    const p = player;
    if (p.inv > 0 || p.dead) return;
    p.hp--; p.inv = 90; shake = 10;
    p.vy = -6; p.vx = -p.face * 3;
    if (p.roll) { p.roll = false; p.y -= 26 - p.h; p.h = 26; }
    sfx('hurt'); puff(p.x + p.w / 2, p.y + p.h / 2, 10, '#ffd2a0');
    if (p.hp <= 0) die();
  }
  function die() {
    const p = player;
    if (p.dead) return;
    p.dead = true; p.vy = -9; p.vx = 0; deathT = 110; shake = 14; sfx('die');
  }
  function afterDeath() {
    lives--;
    if (lives <= 0) { state = 'over'; uiSel = 0; return; }
    spawnPlayer(false);
    camX = Math.max(0, Math.min(lvl.W * TILE - VW, player.x - VW / 3));
    for (const b of bosses) if (b.alive && !b.dead) {
      if (b.type === 'yeti') { b.st = 'walk'; b.x = b.sx; b.t = 0; b.throwT = 90; }
      else if (b.type === 'king') { b.st = 'hover'; b.x = b.sx; b.y = 50; b.t = 0; }
      else { b.st = 'hover'; b.y = 60; b.t = 0; }
      b.awake = false;
    }
    shots = [];
    for (const b of boulders) { b.x = b.ox; b.y = b.oy; b.vel = 0; b.vy = 0; b.dx = 0; } // a stuck stone can always be retried
    lvl.safe = { x: respawn.x, bottom: respawn.y + 26 };
    for (const [k, c] of lvl.crumb) { const [tx, ty] = k.split(',').map(Number); lvl.grid[ty][tx] = '~'; } // rebuild cracked bamboo
    lvl.crumb.clear();
    for (const it of items) if (it.type === 'bell') it.timer = 0;
  }

  function hazardBack(color) {
    const p = player;
    puff(p.x + p.w / 2, p.y + p.h, 10, color, 2);
    if (p.inv === 0) hurt();
    if (!p.dead) { p.x = lvl.safe.x; p.y = lvl.safe.bottom - p.h; p.vx = 0; p.vy = 0; p.carry = 0; }
  }
  // wind zones: {x0, x1 (tiles), force px/frame, period, on (frames of each period the gust blows)}
  function windPhase(z) { return levelTime % z.period; }
  function windAt(px) {
    for (const z of lvl.wind) if (px >= z.x0 * TILE && px <= z.x1 * TILE && windPhase(z) < z.on) return z.force;
    return 0;
  }
  function updatePlayer() {
    const p = player;
    if (p.dead) {
      p.vy = Math.min(p.vy + G, MAXFALL); p.y += p.vy;
      if (--deathT <= 0) afterDeath();
      return;
    }
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir) p.face = dir;

    // roll in / out
    const wantRoll = keys.roll;
    if (wantRoll && !p.roll) {
      p.roll = true; p.y += p.h - 22; p.h = 22; sfx('roll');
      if (Math.abs(p.vx) < 2.5) p.vx = p.face * 2.5;
    } else if (!wantRoll && p.roll && headroom(p, 26)) {
      p.roll = false; p.y -= 26 - p.h; p.h = 26;
    }

    if (p.roll) {
      const target = (dir || p.face) * ROLLMAX;
      p.vx += Math.sign(target - p.vx) * Math.min(Math.abs(target - p.vx), p.onGround ? 0.3 : 0.15);
      p.rollAng += p.vx / 11;
      if (p.onGround && frame % 5 === 0) puff(p.x + p.w / 2, p.y + p.h, 1, '#b9d28c', 1, 0.5);
    } else {
      // on ice you build speed slowly and slide a long way
      const ut = Math.floor((p.y + p.h + 1) / TILE), uc = Math.floor((p.x + p.w / 2) / TILE);
      const onIce = p.onGround && !p.standOn && ut < ROWS && lvl.grid[ut] && lvl.grid[ut][uc] === 'i';
      const acc = onIce ? 0.12 : p.onGround ? 0.45 : 0.3;
      if (dir) {
        if (p.vx * dir < RUN) p.vx = dir > 0 ? Math.min(RUN, p.vx + acc) : Math.max(-RUN, p.vx - acc);
        else p.vx = dir * Math.max(RUN, Math.abs(p.vx) - 0.25); // bleed off extra roll speed
      } else {
        p.vx *= onIce ? 0.985 : p.onGround ? 0.75 : 0.95;
        if (Math.abs(p.vx) < 0.05) p.vx = 0;
      }
    }

    // jump with coyote time and input buffer
    if (pressed.jump) p.buffer = 7;
    if (p.onGround) p.coyote = 7;
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = p.roll ? -9.2 : -10.6; p.onGround = false; p.coyote = 0; p.buffer = 0; p.jumpHeld = true; sfx('jump');
      puff(p.x + p.w / 2, p.y + p.h, 5, '#b9d28c');
    }
    if (p.jumpHeld && !keys.jump && p.vy < -3) { p.vy *= 0.5; p.jumpHeld = false; }
    if (p.vy >= 0) p.jumpHeld = false;
    p.buffer--; p.coyote--;

    p.vy = Math.min(p.vy + G, MAXFALL);
    const wasAir = !p.onGround, fallV = p.vy;
    // ride whatever you stand on: a rolling stone, a boat, a lift, a rhino
    if (p.standOn && p.standOn.dx) shiftX(p, p.standOn.dx);
    else if (!p.onGround && p.carry) shiftX(p, p.carry); // keep a boat's or rhino's speed through a jump
    // mountain wind gusts push you back
    const gust = windAt(p.x + p.w / 2);
    if (gust) shiftX(p, gust);
    // push stones: walking pushes slowly, rolling into one sends it rolling
    if (p.vx !== 0) for (const b of boulders) {
      const nx = p.x + p.vx, dir = Math.sign(p.vx);
      if (!(nx < b.x + b.w && nx + p.w > b.x && p.y + p.h > b.y + 3 && p.y < b.y + b.h)) continue;
      if ((dir > 0) !== (p.x + p.w / 2 < b.x + b.w / 2)) continue;
      if (p.roll && Math.abs(p.vx) > 2.5) { b.vel = p.vx * 0.95; p.vx = -dir * 1.5; sfx('roll'); shake = 4; }
      else { p.vx = dir * Math.min(Math.abs(p.vx), 1.4); const ox = b.x; shiftX(b, p.vx); b.ang += (b.x - ox) / 14; p.pushing = 6; if (tileUnder(b) === 'i') b.vel = p.vx * 1.6; }
    }
    moveX(p); moveY(p);
    p.carry = p.onGround ? (p.standOn && p.standOn.dx) || 0 : p.carry || 0;
    if (p.onGround && wasAir && fallV > 6) puff(p.x + p.w / 2, p.y + p.h, 6, '#b9d28c');
    // spikes: lose a heart and go back to the last safe footing (no hopping across while blinking)
    if (p.onGround && !p.standOn) {
      const ty = Math.floor((p.y + p.h + 1) / TILE), cx = Math.floor((p.x + p.w / 2) / TILE);
      const under = ty < ROWS && cx >= 0 && cx < lvl.W ? lvl.grid[ty][cx] : ' ';
      if (under === 'x') hazardBack('#d0d8e8');
      else if (under === '#' || under === 'B' || under === '=' || under === 'i') lvl.safe = { x: p.x, bottom: p.y + p.h };
    }
    // water: same deal as spikes, you splash and go back to dry land
    if (!p.dead) {
      const r = Math.floor((p.y + p.h - 4) / TILE), l = Math.floor(p.x / TILE), rr2 = Math.floor((p.x + p.w - 0.01) / TILE);
      for (let tx = l; tx <= rr2; tx++) if (r >= 0 && r < ROWS && lvl.grid[r][tx] === 'w') { sfx('stomp'); hazardBack('#9fd8ff'); break; }
    }
    if (p.inv > 0) p.inv--;
    p.anim += Math.abs(p.vx) * 0.12;

    if (p.y > VH + 40) { p.hp = 0; p.dead = true; p.vy = 0; deathT = 60; shake = 8; sfx('die'); }
  }

  function updateEnemies() {
    const p = player;
    for (const e of enemies) {
      if (!e.alive) {
        if (e.fall !== undefined) { e.fall += 0.5; e.y += e.fall; e.rot = (e.rot || 0) + 0.2; }
        continue;
      }
      e.t++;
      if (e.type === 'scorp') {
        e.vy = Math.min(e.vy + G, MAXFALL);
        moveX(e); moveY(e);
        if (e.hitWall) e.vx = e.dirMem = -(e.dirMem || -0.8);
        if (e.vx === 0) e.vx = e.dirMem || -0.8;
        e.dirMem = e.vx;
        // turn at ledges
        const fx_ = e.vx > 0 ? e.x + e.w + 1 : e.x - 1;
        const tx = Math.floor(fx_ / TILE), ty = Math.floor((e.y + e.h + 2) / TILE);
        if (e.onGround && !solidAt(tx, ty) && !plankAt(tx, ty)) { e.vx = -e.vx; e.dirMem = e.vx; }
        if (e.y > VH + 50) e.alive = false;
      } else if (e.type === 'snake') {
        const c = e.t % 150, up = c < 90 ? Math.min(1, c / 12, (90 - c) / 12) : 0;
        e.up = up; e.h = Math.max(1, 28 * up); e.y = e.baseY - e.h;
      } else if (e.type === 'crow') {
        const nx = e.bx + Math.sin(e.t * 0.018) * 70;
        e.face = nx < e.x ? -1 : 1;
        e.x = nx; e.y = e.by + Math.sin(e.t * 0.07) * 10;
      } else if ((e.type === 'boss' || e.type === 'yeti' || e.type === 'king') && !e.awake) {
        if (p.x > e.minX - 3 * TILE) e.awake = true; // bosses wait in their arena until you arrive
        continue;
      } else if (e.type === 'boss') {
        updateBoss(e);
      } else if (e.type === 'yeti') {
        updateYeti(e); continue; // handles its own contact rules
      } else if (e.type === 'king') {
        updateKing(e); continue;
      }
      if (!e.alive || p.dead) continue;
      if (e.type === 'snake' && e.up < 0.5) continue;
      if (e.type === 'boss' && e.inv > 0) continue;
      const hb = e.type === 'boss' ? { x: e.x + 6, y: e.y + 6, w: e.w - 12, h: e.h - 8 } : e;
      if (!overlap(p, hb)) continue;
      const stomp = p.vy > 0 && (p.y + p.h - p.vy) <= hb.y + 10;
      const rollHit = p.roll && (e.type !== 'boss' || e.st === 'ground');
      if (stomp || rollHit) {
        if (e.type === 'boss') { hitBoss(e); p.vy = -10; continue; }
        e.alive = false; e.fall = -5; e.rot = 0;
        score += 50; popText(e.x + e.w / 2, e.y, '+50', '#fff6c8');
        puff(e.x + e.w / 2, e.y + e.h / 2, 8, '#fff2d0'); sfx('stomp');
        if (stomp) p.vy = keys.jump ? -10.5 : -7;
      } else hurt();
    }
  }

  function updateBoss(b) {
    const p = player;
    if (b.dead) return;
    if (b.inv > 0) b.inv--;
    const speed = 1.6 + (b.maxHp - b.hp) * 0.6;
    b.t++;
    if (b.st === 'hover') {
      b.x += b.dir * speed; b.face = b.dir;
      if (b.x < b.minX) b.dir = 1; if (b.x > b.maxX) b.dir = -1;
      b.y += (60 + Math.sin(b.t * 0.06) * 10 - b.y) * 0.1;
      if (--b.dropT <= 0 && Math.abs(p.x - b.x) < 260) {
        shots.push({ x: b.x + b.w / 2 - 6, y: b.y + b.h, w: 12, h: 12, vy: 1 });
        b.dropT = Math.max(45, 100 - (b.maxHp - b.hp) * 22);
      }
      if (b.t > 170 - (b.maxHp - b.hp) * 30) { b.st = 'dive'; b.t = 0; b.tx = Math.max(b.minX, Math.min(b.maxX, p.x - b.w / 2)); }
    } else if (b.st === 'dive') {
      b.face = b.tx > b.x ? 1 : -1;
      b.x += (b.tx - b.x) * 0.08; b.y += 6;
      if (b.y >= b.ground - b.h) { b.y = b.ground - b.h; b.st = 'ground'; b.t = 0; shake = 10; sfx('boss'); puff(b.x + b.w / 2, b.ground, 14, '#b9d28c', 3); }
    } else if (b.st === 'ground') {
      if (b.t > 70) { b.st = 'rise'; b.t = 0; }
    } else if (b.st === 'rise') {
      b.y -= 3.5;
      if (b.y <= 60) { b.st = 'hover'; b.t = 0; }
    }
  }
  // Hiumanche the yeti: stalks and lobs snowballs, roars, then charges. Only a pillar crash leaves him dizzy and open to hits.
  function updateYeti(y) {
    const p = player;
    if (y.inv > 0) y.inv--;
    if (y.arm > 0) y.arm--;
    y.t++;
    const angry = y.maxHp - y.hp, pc = p.x + p.w / 2, yc = y.x + y.w / 2;
    if (y.st === 'walk') {
      y.face = pc < yc ? -1 : 1;
      if (Math.abs(pc - yc) > 24) y.x += y.face * (0.9 + angry * 0.25);
      if (--y.throwT <= 0 && !p.dead) {
        const sx = yc - 6 + y.face * 22;
        shots.push({ x: sx, y: y.y + 8, w: 12, h: 12, vx: Math.max(-8, Math.min(8, (pc - sx - 6) / 46)), vy: -7.5, snow: true });
        y.throwT = Math.max(70, 140 - angry * 20); y.arm = 16; sfx('jump');
      }
      if (y.t > 200 - angry * 25) { y.st = 'roar'; y.t = 0; sfx('boss'); }
    } else if (y.st === 'roar') {
      y.face = pc < yc ? -1 : 1;
      if (y.t % 10 === 0) shake = 4;
      if (y.t > 45) { y.st = 'charge'; y.t = 0; }
    } else if (y.st === 'charge') {
      y.x += y.face * (5.2 + angry * 0.5);
      if (frame % 4 === 0) puff(yc, y.y + y.h, 2, '#ffffff', 1.5, 0.6);
      if (y.x <= y.minX || y.x >= y.maxX) {
        y.st = 'dizzy'; y.t = 0; shake = 14; sfx('stomp'); sfx('boss');
        puff(y.face > 0 ? y.maxX + y.w : y.minX, y.y + 24, 14, '#d0d0d8', 3);
      }
    } else if (y.st === 'dizzy' && y.t > 130) { y.st = 'walk'; y.t = 0; }
    y.x = Math.max(y.minX, Math.min(y.maxX, y.x));
    if (p.dead || y.inv > 0) return;
    const hb = { x: y.x + 8, y: y.y + 6, w: y.w - 16, h: y.h - 6 };
    if (!overlap(p, hb)) return;
    const stomp = p.vy > 0 && (p.y + p.h - p.vy) <= hb.y + 12;
    if (y.st === 'dizzy' && (stomp || p.roll)) {
      y.hp--; y.inv = 50; shake = 12; sfx('boss'); p.vy = -10;
      if (!stomp) p.vx = -Math.sign(p.vx || 1) * 4;
      puff(yc, y.y + 10, 16, '#ffffff', 3);
      if (y.hp <= 0) { y.dead = true; y.alive = false; y.fall = -7; y.rot = 0; score += 1500; popText(yc, y.y, '+1500', '#ffe27a'); sfx('win'); }
      else { y.st = 'walk'; y.t = 0; }
    } else if (stomp) {
      p.vy = -9; sfx('stomp');
      if (frame - (y.nag || -999) > 90) { popText(yc, y.y - 10, 'Too tough! Make him charge a pillar', '#ffd0c0'); y.nag = frame; }
    } else hurt();
  }
  function drawYeti(y) {
    const cx = y.x + y.w / 2, by = y.y + y.h, bob = y.st === 'walk' ? Math.abs(Math.sin(y.t * 0.15)) * 2 : 0;
    ctx.save(); ctx.translate(cx, by); ctx.scale(y.face, 1);
    if (y.inv > 0 && (frame >> 2) % 2 === 0) ctx.globalAlpha = 0.5;
    ctx.rotate(y.st === 'charge' ? 0.16 : y.st === 'roar' ? -0.08 : 0);
    const fur = '#eef2f8', line = '#8a9ab0';
    ell(ctx, -12, -7, 10, 8, '#dfe6f0', line, 1.5); ell(ctx, 12, -7, 10, 8, '#dfe6f0', line, 1.5);
    // back arm
    ctx.save(); ctx.translate(-20, -38 - bob); ctx.rotate(0.5); ell(ctx, 0, 12, 7, 15, '#dfe6f0', line, 1.4); ctx.restore();
    ell(ctx, 0, -32 - bob, 27, 28, fur, line, 1.6);
    ctx.strokeStyle = '#c8d2e0'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) { const a = -2.6 + i * 0.55; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 19, -32 - bob + Math.sin(a) * 19); ctx.lineTo(Math.cos(a) * 25, -29 - bob + Math.sin(a) * 25); ctx.stroke(); }
    ell(ctx, 9, -42 - bob, 13, 11, '#7d8aa8', '#4a5470', 1.3);
    if (y.st === 'dizzy') {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3;
      for (const ex of [4, 14]) { ctx.beginPath(); for (let a = 0; a < 9; a += 0.4) ctx.lineTo(ex + Math.cos(a + frame * 0.2) * a * 0.35, -45 - bob + Math.sin(a + frame * 0.2) * a * 0.35); ctx.stroke(); }
    } else {
      ell(ctx, 4, -45 - bob, 2.6, 2.6, '#fff'); ell(ctx, 14, -45 - bob, 2.6, 2.6, '#fff');
      ell(ctx, 5, -45 - bob, 1.2, 1.5, '#111'); ell(ctx, 15, -45 - bob, 1.2, 1.5, '#111');
      ctx.strokeStyle = '#2a3048'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, -50 - bob); ctx.lineTo(7, -48 - bob); ctx.moveTo(19, -50 - bob); ctx.lineTo(12, -48 - bob); ctx.stroke();
    }
    if (y.st === 'roar' || y.st === 'charge') {
      ell(ctx, 10, -36 - bob, 6, 4.5, '#3a1a2a');
      ctx.fillStyle = '#fff'; ctx.fillRect(6, -40 - bob, 2, 3); ctx.fillRect(12, -40 - bob, 2, 3);
    } else { ctx.strokeStyle = '#2a2a3a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(5, -36 - bob); ctx.quadraticCurveTo(10, y.st === 'dizzy' ? -33 : -38, 15, -36 - bob); ctx.stroke(); }
    // gang bandana
    ctx.fillStyle = '#d8323a'; ctx.fillRect(-6, -56 - bob, 26, 4);
    ctx.beginPath(); ctx.moveTo(-6, -55 - bob); ctx.lineTo(-14, -60 - bob); ctx.lineTo(-13, -50 - bob); ctx.fill();
    // front arm: raised when throwing, forward when charging
    ctx.save(); ctx.translate(18, -38 - bob); ctx.rotate(y.arm > 0 ? -2.3 : y.st === 'charge' ? -0.9 : 0.35);
    ell(ctx, 0, 12, 7, 15, '#e6ecf4', line, 1.4);
    if (y.arm > 8) ell(ctx, 0, 26, 6, 6, '#f4f8ff', '#9ab0d0', 1.2);
    ctx.restore();
    ctx.restore();
    if (y.st === 'dizzy') for (let i = 0; i < 3; i++) { const a = frame * 0.12 + i * 2.1; text('★', cx + Math.cos(a) * 22, y.y - 6 + Math.sin(a) * 6, 12, '#ffe27a', 'center', 900, null); }
  }
  // Kaag Raja: hovers dropping ice shards, screeches, swoops low across the arena (roll under or jump over), then lands panting
  function updateKing(k) {
    const p = player;
    if (k.inv > 0) k.inv--;
    k.t++;
    const angry = k.maxHp - k.hp, pc = p.x + p.w / 2, swoopY = k.ground - 66;
    if (k.st === 'hover') {
      k.x += k.dir * (1.8 + angry * 0.4); k.face = k.dir;
      if (k.x < k.minX) k.dir = 1; if (k.x > k.maxX) k.dir = -1;
      k.y += (50 + Math.sin(k.t * 0.06) * 10 - k.y) * 0.1;
      if (--k.dropT <= 0) { shots.push({ x: k.x + k.w / 2 - 6, y: k.y + k.h, w: 12, h: 12, vy: 2, ice: true }); k.dropT = Math.max(35, 70 - angry * 8); }
      if (k.t > 200 - angry * 20) { k.st = 'warn'; k.t = 0; k.side = pc < (k.minX + k.maxX + k.w) / 2 ? 1 : -1; sfx('boss'); }
    } else if (k.st === 'warn') { // fly to the far side and drop to swoop height, screeching
      const tx = k.side > 0 ? k.maxX : k.minX;
      k.x += (tx - k.x) * 0.08; k.y += (swoopY - k.y) * 0.08; k.face = -k.side;
      if (k.t % 20 === 0) sfx('hurt');
      if (k.t > 60) { k.st = 'swoop'; k.t = 0; k.x = tx; k.y = swoopY; k.dir = -k.side; sfx('boss'); }
    } else if (k.st === 'swoop') {
      k.x += k.dir * (6 + angry * 0.6); k.face = k.dir;
      if (frame % 3 === 0) fx.push({ x: k.x + k.w / 2 - k.dir * 30, y: k.y + 24, vx: -k.dir, vy: 0, life: 20, max: 20, c: '#ffffff', s: 3 });
      if ((k.dir > 0 && k.x >= k.maxX) || (k.dir < 0 && k.x <= k.minX)) { k.st = 'land'; k.t = 0; }
    } else if (k.st === 'land') {
      k.y += (k.ground - k.h - k.y) * 0.25;
      if (k.t > 16) { k.y = k.ground - k.h; k.st = 'perch'; k.t = 0; shake = 8; sfx('stomp'); puff(k.x + k.w / 2, k.ground, 12, '#ffffff', 3); }
    } else if (k.st === 'perch') { if (k.t > 110 - angry * 8) { k.st = 'rise'; k.t = 0; } }
    else if (k.st === 'rise') { k.y -= 3.5; if (k.y <= 50) { k.st = 'hover'; k.t = 0; } }
    k.x = Math.max(k.minX, Math.min(k.maxX, k.x));
    if (p.dead || k.inv > 0) return;
    if (k.st === 'warn') return;
    if (k.st === 'swoop') { // talons sweep a band that clears a rolling Habrey but not a standing one
      if (overlap(p, { x: k.x + 6, y: k.ground - 56, w: k.w - 12, h: 33 })) hurt();
      return;
    }
    const hb = { x: k.x + 8, y: k.y + 6, w: k.w - 16, h: k.h - 8 };
    if (!overlap(p, hb)) return;
    if (k.st === 'perch') {
      const stomp = p.vy > 0 && (p.y + p.h - p.vy) <= hb.y + 12;
      if (!(stomp || p.roll)) return; // brushing a tired king is harmless
      k.hp--; k.inv = 50; shake = 12; sfx('boss'); p.vy = -10;
      puff(k.x + k.w / 2, k.y + 10, 16, '#222', 3);
      if (k.hp <= 0) {
        k.dead = true; k.alive = false; k.fall = -7; k.rot = 0; score += 2000; popText(k.x + k.w / 2, k.y, '+2000', '#ffe27a'); sfx('win');
        for (let i = 0; i < 6; i++) puff(k.x + k.w / 2, k.y + 20, 6, ['#fff', '#ffe27a', '#d8323a'][i % 3], 4, 3);
      } else { k.st = 'rise'; k.t = 0; }
    } else hurt();
  }
  function hitBoss(b) {
    b.hp--; b.inv = 70; shake = 12; sfx('boss');
    puff(b.x + b.w / 2, b.y + b.h / 2, 16, '#222', 3);
    if (b.hp <= 0) {
      b.dead = true; b.alive = false; b.fall = -7; b.rot = 0;
      score += 1000; popText(b.x + b.w / 2, b.y, '+1000', '#ffe27a'); sfx('win');
      for (let i = 0; i < 6; i++) puff(b.x + b.w / 2, b.y + b.h / 2, 6, ['#fff', '#ffe27a', '#ff8a5c'][i % 3], 4, 3);
    } else { b.st = 'rise'; b.t = 0; }
  }

  function updateItems() {
    const p = player;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.type === 'spring' && it.sq > 0) it.sq--;
      if (p.dead) continue;
      if (!overlap(p, it)) continue;
      switch (it.type) {
        case 'letter':
          items.splice(i, 1); letters++; score += 10; sfx('letter'); puff(it.x + 8, it.y + 6, 5, '#a8e07a', 1.5); break;
        case 'stamp':
          items.splice(i, 1); stampsGot.push(it.n); score += 100; sfx('stamp'); popText(it.x + 11, it.y, 'GOLDEN CUP +100', '#ffe27a');
          puff(it.x + 11, it.y + 11, 12, '#ffd24a', 2.5); break;
        case 'heart':
          if (p.hp < 3) { items.splice(i, 1); p.hp++; sfx('heart'); puff(it.x + 9, it.y + 8, 8, '#ff6b7a'); }
          else { items.splice(i, 1); score += 50; sfx('heart'); popText(it.x + 9, it.y, '+50', '#ffb3bd'); }
          break;
        case 'cactus': hurt(); break;
        case 'spring':
          if (p.vy >= 0 && p.y + p.h - p.vy <= it.y + 16) { // landing on it or walking onto it
            p.y = it.y - p.h; p.vy = keys.jump ? -16.5 : -15; p.jumpHeld = false; it.sq = 12; sfx('spring');
          }
          break;
        case 'check':
          if (!it.on) {
            for (const o of items) if (o.type === 'check') o.on = false;
            it.on = true; respawn = { x: it.x - 2, y: it.y + it.h - 26 - 4 }; sfx('check');
            popText(it.x + 9, it.y - 4, 'CHECKPOINT', '#c8ffb0');
            if (p.hp < 3) p.hp = 3;
          }
          break;
        case 'key':
          items.splice(i, 1); hasKey = true; score += 50; sfx('stamp'); popText(it.x + 9, it.y - 4, 'GOT THE KEY', '#ffe27a');
          puff(it.x + 9, it.y + 9, 12, '#ffd24a', 2.5); break;
        case 'mailbox':
          { const left = bosses.find(b => !b.dead); if (left) { if (frame % 60 === 0) popText(it.x + 17, it.y - 6, 'Beat ' + left.label + ' first!', '#ffb3a0'); break; } }
          if (state === 'play' && clearT === 0) levelClear();
          break;
      }
    }
    // signs show when near
    for (const it of items) if (it.type === 'sign') it.near = Math.abs((p.x + p.w / 2) - (it.x + 13)) < 70;
    // bells ring once each time you walk into them
    for (const it of items) if (it.type === 'bell') {
      const on = !p.dead && overlap(p, it);
      if (on && !it.touch) { it.timer = it.dur; it.swing = 50; sfx('bell'); popText(it.x + 12, it.y - 8, 'DONG!', '#ffe27a'); }
      it.touch = on;
    }
  }
  // a plate/bell gate opens while every plate with its id is held down and every bell with its id is still ringing
  function gateWanted(id) {
    const pl = plates.filter(q => q.id === id), bl = items.filter(it => it.type === 'bell' && it.id === id);
    const bs = bosses.filter(b => b.id === id); // boss gates open once their boss is beaten
    if (!pl.length && !bl.length && !bs.length) return false;
    return pl.every(q => q.down) && bl.every(b => b.timer > 0) && bs.every(b => b.dead);
  }

  /* ---------- puzzles: stones, plates, gates, locked doors ---------- */
  function resetBoulder(b) { b.x = b.ox; b.y = b.oy; b.vel = 0; b.vy = 0; b.dx = 0; puff(b.x + 14, b.y + 14, 10, '#c8c4d8', 2); }
  function tileAt(x, y) { const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); return tx >= 0 && tx < lvl.W && ty >= 0 && ty < ROWS ? lvl.grid[ty][tx] : ' '; }
  function tileUnder(e) { return tileAt(e.x + e.w / 2, e.y + e.h + 1); }
  // a moving box (boat, lift, rhino) never overlaps the player: lift them on top or shove them aside
  function pushOut(box) {
    const p = player;
    if (p.dead || !overlap(p, box)) return;
    if (p.y + p.h <= box.y + 8) { p.y = box.y - p.h; if (p.vy > 0) p.vy = 0; }
    else shiftX(p, box.x + box.w / 2 > p.x + p.w / 2 ? box.x - p.w - p.x : box.x + box.w - p.x);
  }
  function updatePuzzle() {
    const p = player;
    for (const it of items) if (it.type === 'bell') {
      if (it.timer > 0) { it.timer--; if (it.timer > 0 && it.timer <= 120 && it.timer % 30 === 0) sfx('crack'); }
      if (it.swing > 0) it.swing--;
    }
    // boats, logs and lifts glide back and forth on a smooth cosine
    for (const m of movers) {
      m.t++;
      const f = (1 - Math.cos(m.t * m.sp)) / 2;
      const nx = m.kind === 'h' ? m.ox + f * m.range : m.ox, ny = m.kind === 'v' ? m.oy - f * m.range : m.oy;
      m.dx = nx - m.x; m.dy = ny - m.y; m.x = nx; m.y = ny;
      pushOut(m);
    }
    // rhinos plod between two points, pausing to snort at each end
    for (const r of rhinos) {
      r.t++; const ox = r.x;
      if (r.pause > 0) r.pause--;
      else {
        r.x += r.dir * 1.3;
        if (r.x >= r.maxX) { r.x = r.maxX; r.dir = -1; r.pause = 50; } else if (r.x <= r.minX) { r.x = r.minX; r.dir = 1; r.pause = 50; }
      }
      r.dx = r.x - ox;
      pushOut(r);
    }
    // icicles shake when you pass under, then drop
    for (const it of items) if (it.type === 'icicle') {
      if (it.st === 'hang') {
        if (!p.dead && Math.abs(p.x + p.w / 2 - (it.x + 6)) < 46 && p.y > it.y) { it.st = 'shake'; it.t = 0; sfx('crack'); }
      } else if (it.st === 'shake') { if (++it.t > 28) { it.st = 'fall'; it.vy = 0; } }
      else if (it.st === 'fall') {
        it.vy = Math.min(it.vy + 0.6, 12); it.y += it.vy;
        if (!p.dead && overlap(p, it)) { hurt(); it.st = 'gone'; it.t = 0; puff(it.x + 6, it.y + 20, 10, '#d8f0ff', 2); }
        else if (solidAt(Math.floor((it.x + 6) / TILE), Math.floor((it.y + it.h) / TILE)) || it.y > VH) { it.st = 'gone'; it.t = 0; puff(it.x + 6, it.y + it.h, 10, '#d8f0ff', 2); sfx('crack'); }
      } else if (it.st === 'gone' && ++it.t > 200) { it.st = 'hang'; it.y = it.oy; }
    }
    // cracked bamboo: starts breaking when stood on, drops, then grows back
    if (p.onGround && !p.dead && !p.standOn) {
      const ty = Math.floor((p.y + p.h + 1) / TILE);
      for (let tx = Math.floor(p.x / TILE); tx <= Math.floor((p.x + p.w - 0.01) / TILE); tx++) {
        if (ty < ROWS && lvl.grid[ty][tx] === '~' && !lvl.crumb.has(tx + ',' + ty)) { lvl.crumb.set(tx + ',' + ty, { t: 1, gone: 0 }); sfx('crack'); }
      }
    }
    for (const [k, c] of lvl.crumb) {
      const [tx, ty] = k.split(',').map(Number);
      if (!c.gone) {
        if (++c.t > 32) {
          lvl.grid[ty][tx] = ' '; c.gone = 220;
          for (let i = 0; i < 5; i++) fx.push({ x: tx * TILE + 5 + i * 5, y: ty * TILE + 4, vx: (Math.random() - 0.5) * 1.5, vy: -Math.random(), life: 40, max: 40, c: '#c9b45a', s: 4 });
        }
      } else if (--c.gone <= 0) {
        if (overlap(p, { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE })) c.gone = 1;
        else { lvl.grid[ty][tx] = '~'; lvl.crumb.delete(k); }
      }
    }
    for (const b of boulders) {
      const ox = b.x;
      if (Math.abs(b.vel) > 0.05) {
        const fast = Math.abs(b.vel) > 2;
        if (shiftX(b, b.vel)) { if (fast) { shake = 5; sfx('boss'); puff(b.x + (b.vel > 0 ? 28 : 0), b.y + 14, 8, '#c8c4d8', 2); } b.vel = tileUnder(b) === 'i' ? 0 : -b.vel * 0.25; }
        if (b.onGround) b.vel *= tileUnder(b) === 'i' ? 0.996 : 0.985;
      } else b.vel = 0;
      b.vy = Math.min(b.vy + G, MAXFALL);
      const wasAir = !b.onGround, fv = b.vy;
      moveY(b);
      if (b.onGround && wasAir && fv > 4) { shake = 6; sfx('stomp'); puff(b.x + 14, b.y + 28, 8, '#c8c4d8', 2); }
      b.dx = b.x - ox; b.ang += b.dx / 14;
      if (b.y > VH + 60 || tileAt(b.x + 14, b.y + 26) === 'w') resetBoulder(b);
      // a rolling or falling stone flattens bugs and snakes
      if (Math.abs(b.vel) > 1.5 || fv > 4) for (const e of enemies) {
        if (e.alive && e.type !== 'boss' && overlap(b, e)) { e.alive = false; e.fall = -5; e.rot = 0; score += 50; popText(e.x + e.w / 2, e.y, '+50', '#fff6c8'); sfx('stomp'); }
      }
      // a rolling stone shoves the player aside instead of overlapping
      if (!p.dead && overlap(p, b)) {
        if (p.y + p.h <= b.y + 8) { p.y = b.y - p.h; p.vy = Math.min(p.vy, 0); }
        else shiftX(p, b.x + b.w / 2 > p.x + p.w / 2 ? b.x - p.w - p.x : b.x + b.w - p.x);
      }
    }
    for (const pl of plates) {
      const box = { x: pl.x + 2, y: pl.y - 3, w: pl.w - 4, h: 9 };
      const was = pl.down;
      pl.down = boulders.some(b => overlap(b, box)) || (!p.dead && overlap(p, box));
      if (pl.down && !was) sfx('check');
    }
    if (keyNag > 0) keyNag--;
    for (const g of gates) {
      const full = { x: g.x, y: g.y, w: g.w, h: g.h };
      if (g.kind === 'lock' && !g.unlocked && !p.dead && overlap(p, { x: g.x - 5, y: g.y, w: g.w + 10, h: g.h })) {
        if (hasKey) { g.unlocked = true; hasKey = false; sfx('stamp'); popText(g.x + 15, g.y - 8, 'UNLOCKED', '#c8ffb0'); }
        else if (keyNag === 0) { popText(g.x + 15, g.y - 8, 'Find the key!', '#ffd0a0'); keyNag = 90; }
      }
      let want = g.kind === 'lock' ? g.unlocked : gateWanted(g.id);
      if (!want && g.open > 0 && (overlap(p, full) || boulders.some(b => overlap(b, full)))) want = true; // never close on someone
      g.open = Math.max(0, Math.min(1, g.open + (want ? 0.05 : -0.08)));
    }
  }

  function updateShots() {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.vy = Math.min(s.vy + 0.35, 9); s.y += s.vy; s.x += s.vx || 0;
      const ty = Math.floor((s.y + s.h) / TILE), tx = Math.floor((s.x + s.w / 2) / TILE);
      if (solidAt(tx, ty) || s.y > VH) { puff(s.x + 6, s.y + s.h, 5, s.snow ? '#ffffff' : '#9b8b7e', 2); shots.splice(i, 1); continue; }
      if (!player.dead && overlap(player, s)) { hurt(); shots.splice(i, 1); }
    }
  }

  function levelClear() {
    clearT = 1; sfx('win');
    const bonus = Math.max(0, 3000 - Math.floor(levelTime / 60) * 20);
    const timeBonus = Math.round(bonus / 10) * 10;
    score += timeBonus;
    lvl.timeBonus = timeBonus;
    const n = levelIdx + 1;
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, n + 1));
    save.best[n] = Math.max(save.best[n] || 0, score - levelStartScore);
    const prev = save.stamps[n] || [];
    save.stamps[n] = [0, 1, 2].map(k => prev[k] || stampsGot.includes(k));
    writeSave();
  }

  function updateCamera() {
    const p = player;
    const target = p.x + p.w / 2 - VW / 2 + p.face * 50;
    camX += (target - camX) * 0.1;
    camX = Math.max(0, Math.min(lvl.W * TILE - VW, camX));
  }

  function resume() { state = 'play'; }

  function update() {
    frame++;
    if (state === 'play') {
      if (pressed.pause) { state = 'pause'; pressed = {}; return; } // clear the press or the next frame would unpause
      if (lvl.dyn) updatePuzzle();
      if (clearT > 0) {
        clearT++; player.vx *= 0.8; player.anim += 0.1;
        if (clearT > 90) { state = levelIdx === LEVELS.length - 1 ? 'end' : 'clear'; uiSel = 0; }
      } else {
        levelTime++;
        updatePlayer();
      }
      updateEnemies(); updateItems(); updateShots();
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; f.x += f.vx; f.y += f.vy; if (!f.text) f.vy += 0.12; if (--f.life <= 0) fx.splice(i, 1);
      }
      if (shake > 0) shake--;
      if (banner > 0) banner--;
      updateCamera();
    } else if (state === 'pause') {
      if (pressed.pause || pressed.confirm) resume();
    } else {
      // menu navigation
      const nav = uiButtons.filter(b => !b.disabled);
      if (nav.length) {
        if (pressed.left) uiSel = (uiSel - 1 + nav.length) % nav.length;
        if (pressed.right) uiSel = (uiSel + 1) % nav.length;
        if (pressed.jump || pressed.confirm) { const b = nav[Math.min(uiSel, nav.length - 1)]; if (b) { sfx('select'); b.action(); } }
      }
    }
    pressed = {};
  }

  /* ---------- drawing helpers ---------- */
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function ell(g, x, y, rx, ry, fill, stroke, lw = 1.5) {
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  }
  function text(str, x, y, size, color = '#fff', align = 'center', weight = 800, outline = 'rgba(60,30,15,.85)') {
    ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (outline) { ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = outline; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }

  /* ---------- tiles (cached per device scale) ---------- */
  function tileImg(key, draw) {
    if (tileCache[key]) return tileCache[key];
    const c = document.createElement('canvas');
    c.width = Math.ceil(TILE * S); c.height = Math.ceil(TILE * S);
    const g = c.getContext('2d'); g.scale(c.width / TILE, c.height / TILE); draw(g);
    return (tileCache[key] = c);
  }
  // terrace soil with a grassy top
  function sandFill(g, v) {
    g.fillStyle = '#7a4f2f'; g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = '#6a4226'; g.fillRect(0, 9 + v * 3, TILE, 3); g.fillRect(0, 22 - v * 2, TILE, 2);
    g.fillStyle = '#86593a'; g.fillRect(0, 15, TILE, 2);
    g.fillStyle = 'rgba(40,20,10,.4)';
    for (let i = 0; i < 3; i++) { const px = hash(v, i) * 26 + 2, py = hash(i, v + 9) * 26 + 2; g.fillRect(px, py, 2, 2); }
  }
  function sandTop(g, v) {
    sandFill(g, v);
    g.fillStyle = '#4f9a3a'; g.fillRect(0, 0, TILE, 7);
    g.beginPath(); g.moveTo(0, 7); for (let x = 0; x <= TILE; x += 5) g.lineTo(x, 7 + ((x / 5 + v) % 2 ? 4 : 0)); g.lineTo(TILE, 0); g.lineTo(0, 0); g.fill();
    g.fillStyle = '#7cc95a'; g.fillRect(0, 0, TILE, 3);
    g.fillStyle = '#5fae46';
    for (let i = 0; i < 4; i++) { const gx = 3 + i * 7 + v; g.fillRect(gx, -3, 2, 4); g.fillRect(gx + 2, -2, 2, 3); }
    if (v === 2) { ell(g, 21, -2, 2, 2, '#fff4a8'); ell(g, 21, -2, 0.9, 0.9, '#e8a020'); }
  }
  function stone(g, v) {
    g.fillStyle = '#8f7f74'; g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = '#a99a8e'; g.fillRect(1, 1, TILE - 2, 5); g.fillRect(1, 1, 4, TILE - 2);
    g.fillStyle = '#6e6058'; g.fillRect(0, TILE - 3, TILE, 3); g.fillRect(TILE - 3, 0, 3, TILE);
    g.strokeStyle = '#6e6058'; g.lineWidth = 1.2; g.beginPath();
    g.moveTo(8 + v * 4, 6); g.lineTo(13 + v * 3, 14); g.lineTo(10 + v * 4, 22); g.stroke();
  }
  // bamboo walkway
  function plank(g) {
    g.fillStyle = '#6b5a2a'; g.fillRect(5, 8, 3, 10); g.fillRect(TILE - 8, 8, 3, 10);
    g.fillStyle = '#c9b45a'; g.fillRect(0, 0, TILE, 10);
    g.fillStyle = '#e3d07a'; g.fillRect(0, 1, TILE, 3);
    g.fillStyle = '#8f7d34'; g.fillRect(0, 9, TILE, 1.5);
    g.fillStyle = '#7a6a2a'; g.fillRect(14, 0, 2, 10);
    g.fillStyle = '#a8963f'; g.fillRect(16, 0, 1, 10);
  }
  function crackedPlank(g) {
    g.fillStyle = '#5a4a24'; g.fillRect(6, 8, 2, 8); g.fillRect(TILE - 8, 8, 2, 6);
    g.fillStyle = '#a8924a'; g.fillRect(0, 0, TILE, 10);
    g.fillStyle = '#c4b064'; g.fillRect(0, 1, TILE, 2);
    g.fillStyle = '#6f5f2a'; g.fillRect(0, 9, TILE, 1.5);
    g.strokeStyle = '#3c3018'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(9, 0); g.lineTo(12, 4); g.lineTo(10, 7); g.lineTo(13, 10); g.moveTo(21, 0); g.lineTo(19, 5); g.lineTo(22, 10); g.stroke();
  }
  function spikeTile(g) {
    g.fillStyle = '#3a3f52'; g.fillRect(0, 16, TILE, 14);
    g.fillStyle = '#2c3040'; g.fillRect(0, 26, TILE, 4);
    for (let i = 0; i < 5; i++) {
      const x = i * 6;
      g.fillStyle = '#c8d0e0'; g.beginPath(); g.moveTo(x, 17); g.lineTo(x + 3, 2); g.lineTo(x + 6, 17); g.fill();
      g.fillStyle = '#8890a8'; g.beginPath(); g.moveTo(x + 3, 2); g.lineTo(x + 6, 17); g.lineTo(x + 3, 17); g.fill();
    }
  }

  // Himalayan trail: rocky earth, alpine grass, rope-lashed wooden bridge
  function rockFill(g, v) {
    g.fillStyle = '#6e625a'; g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = '#7d7168'; ell(g, 8 + v * 4, 10, 6, 4, '#7d7168'); ell(g, 22 - v * 3, 22, 7, 4.5, '#635850');
    g.fillStyle = 'rgba(30,20,15,.35)'; for (let i = 0; i < 4; i++) g.fillRect(hash(v, i) * 26 + 2, hash(i, v + 3) * 26 + 2, 2, 2);
  }
  function rockTop(g, v) {
    rockFill(g, v);
    g.fillStyle = '#5c8f45'; g.fillRect(0, 0, TILE, 5);
    g.beginPath(); g.moveTo(0, 5); for (let x = 0; x <= TILE; x += 5) g.lineTo(x, 5 + ((x / 5 + v) % 2 ? 3 : 0)); g.lineTo(TILE, 0); g.lineTo(0, 0); g.fill();
    g.fillStyle = '#86bf5e'; g.fillRect(0, 0, TILE, 2);
    ell(g, 6 + v * 7, 1, 3.5, 2.2, '#a59a90', '#5a504a', 0.8);
    if (v === 1) { ell(g, 22, -1, 2.2, 2.2, '#e8453a'); ell(g, 25, 0, 1.8, 1.8, '#f06a5a'); } // rhododendron petals
  }
  function ropeBridge(g) {
    g.fillStyle = '#5a3a20'; g.fillRect(0, 2, TILE, 7);
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#9a6a3a' : '#8a5a30'; g.fillRect(i * 6 + 0.5, 2, 5, 7); }
    g.strokeStyle = '#d8c08a'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(0, 3); g.lineTo(TILE, 3); g.moveTo(0, 8); g.lineTo(TILE, 8); g.stroke();
    g.strokeStyle = '#b89a62'; g.beginPath(); g.moveTo(0, 9); g.quadraticCurveTo(15, 15, TILE, 9); g.stroke();
  }
  // Durbar Square: red-brick paving, carved wood
  function paveFill(g, v) {
    g.fillStyle = '#9a3e26'; g.fillRect(0, 0, TILE, TILE);
    g.strokeStyle = '#6e2616'; g.lineWidth = 1.2;
    for (let r = 0; r < 4; r++) {
      const y = r * 7.5;
      g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(TILE, y + 0.5); g.stroke();
      for (let x = (r + v) % 2 ? 0 : 7.5; x <= TILE; x += 15) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 7.5); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,200,160,.08)'; for (let r = 0; r < 4; r++) g.fillRect(1, r * 7.5 + 1.5, TILE - 2, 1.5);
  }
  function paveTop(g, v) {
    paveFill(g, v);
    g.fillStyle = '#c9a27a'; g.fillRect(0, 0, TILE, 6);
    g.fillStyle = '#e0bf94'; g.fillRect(0, 0, TILE, 2);
    g.fillStyle = '#a8825c'; g.fillRect(v * 9 + 4, 2, 1, 4); g.fillRect(v * 9 + 18, 2, 1, 4);
  }
  function carvedBlock(g, v) {
    g.fillStyle = '#5e3420'; g.fillRect(0, 0, TILE, TILE);
    g.strokeStyle = '#3a1e10'; g.lineWidth = 1.4; g.strokeRect(2, 2, TILE - 4, TILE - 4);
    g.strokeStyle = '#8a5a30'; g.lineWidth = 1.2; g.strokeRect(6, 6, TILE - 12, TILE - 12);
    ell(g, 15, 15, 4, 4, null, '#c99a3a', 1.2);
    g.fillStyle = '#c99a3a'; g.fillRect(14, 4, 2, 3); g.fillRect(14, 23, 2, 3); g.fillRect(4, 14, 3, 2); g.fillRect(23, 14, 3, 2);
  }
  function carvedBeam(g) {
    g.fillStyle = '#3a1e10'; g.fillRect(6, 8, 3, 9); g.fillRect(TILE - 9, 8, 3, 9);
    g.fillStyle = '#6a3a20'; g.fillRect(0, 0, TILE, 10);
    g.fillStyle = '#8a5230'; g.fillRect(0, 1, TILE, 2);
    g.fillStyle = '#c99a3a'; for (let i = 0; i < 5; i++) g.fillRect(i * 6 + 2, 5, 3, 2);
    g.fillStyle = '#2e170c'; g.fillRect(0, 9, TILE, 1.5);
  }

  function drawTiles() {
    const c0 = Math.max(0, Math.floor(camX / TILE)), c1 = Math.min(lvl.W - 1, Math.floor((camX + VW) / TILE) + 1);
    for (let y = 0; y < ROWS; y++) for (let x = c0; x <= c1; x++) {
      const c = lvl.grid[y][x];
      if (c === ' ') continue;
      const v = Math.floor(hash(x, y) * 3);
      let img;
      if (c === '#') {
        const above = y > 0 ? lvl.grid[y - 1][x] : ' ';
        const top = !solid(above), th = lvl.theme;
        if (th === 'night') img = top ? tileImg('nt' + v, g => brickTop(g, v)) : tileImg('nf' + v, g => brickFill(g, v));
        else if (th === 'himalaya') img = top ? tileImg('ht' + v, g => rockTop(g, v)) : tileImg('hf' + v, g => rockFill(g, v));
        else if (th === 'durbar') img = top ? tileImg('dt' + v, g => paveTop(g, v)) : tileImg('df' + v, g => paveFill(g, v));
        else if (th === 'snow' || th === 'summit') img = top ? tileImg('wt' + v, g => snowTop(g, v)) : tileImg('wf' + v, g => snowFill(g, v));
        else if (th === 'jungle') img = top ? tileImg('jt' + v, g => jungleTop(g, v)) : tileImg('jf' + v, g => jungleFill(g, v));
        else img = top ? tileImg('st' + v, g => sandTop(g, v)) : tileImg('sf' + v, g => sandFill(g, v));
      } else if (c === 'B') {
        const th = lvl.theme;
        img = th === 'night' ? tileImg('nb' + v, g => brickFill(g, v, true)) : th === 'durbar' ? tileImg('db' + v, g => carvedBlock(g, v))
          : (th === 'snow' || th === 'summit') ? tileImg('ib' + v, g => iceBlock(g, v)) : tileImg('b' + v, g => stone(g, v));
      }
      else if (c === '=') { const th = lvl.theme; img = th === 'himalaya' ? tileImg('hp', ropeBridge) : th === 'durbar' ? tileImg('dp', carvedBeam) : (th === 'snow' || th === 'summit') ? tileImg('lad', ladder) : th === 'lake' ? tileImg('dock', dockPlank) : tileImg('p', plank); }
      else if (c === 'x') img = tileImg('spk', spikeTile);
      else if (c === 'i') img = tileImg('ice' + v, g => iceTile(g, v));
      else if (c === 'w') { drawWater(x, y); continue; }
      else if (c === '~') {
        const cr = lvl.crumb && lvl.crumb.get(x + ',' + y);
        const jig = cr ? (Math.random() - 0.5) * Math.min(3, cr.t / 8) : 0;
        ctx.drawImage(tileImg('cr', crackedPlank), x * TILE + jig, y * TILE + (cr ? cr.t / 16 : 0), TILE + 0.6, TILE + 0.6);
        continue;
      }
      ctx.drawImage(img, x * TILE, y * TILE, TILE + 0.6, TILE + 0.6);
    }
  }

  /* ---------- background ---------- */
  // snowy peaks far away, rolling tea hills with rows of bushes up close
  const PEAKS = [[0, 200, 150], [150, 240, 200], [340, 180, 140], [480, 280, 215], [690, 210, 165], [850, 180, 135]];
  function drawPeaks(par, base, body, shade, snow) {
    const off = camX * par, period = 1040;
    for (let k = Math.floor(off / period) - 1; k <= Math.floor((off + VW) / period) + 1; k++) {
      for (const [mx, mw, mh] of PEAKS) {
        const x = k * period + mx - off, ax = x + mw / 2, top = base - mh;
        if (x > VW + 40 || x + mw < -40) continue;
        ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(ax, top); ctx.lineTo(x + mw, base); ctx.fill();
        ctx.fillStyle = shade; ctx.beginPath(); ctx.moveTo(ax, top); ctx.lineTo(x + mw, base); ctx.lineTo(ax + mw * 0.08, base); ctx.fill();
        const s = 0.22;
        ctx.fillStyle = snow; ctx.beginPath(); ctx.moveTo(ax, top); ctx.lineTo(ax + mw / 2 * s, top + mh * s);
        ctx.lineTo(ax + mw * 0.04, top + mh * s * 0.8); ctx.lineTo(ax - mw * 0.05, top + mh * s * 1.05); ctx.lineTo(ax - mw / 2 * s, top + mh * s); ctx.fill();
      }
    }
  }
  function ridge(x, base, amp, f, seed) { return base - amp * (0.55 + 0.3 * Math.sin(x * f + seed) + 0.15 * Math.sin(x * f * 2.3 + seed * 1.7)); }
  function drawHills(par, base, amp, f, seed, fill, bush, rows) {
    const off = camX * par;
    ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(0, VH);
    for (let x = 0; x <= VW + 10; x += 10) ctx.lineTo(x, ridge(x + off, base, amp, f, seed));
    ctx.lineTo(VW + 10, VH); ctx.fill();
    if (!rows) return;
    const step = 15, start = -(((off % step) + step) % step);
    for (let k = 1; k <= rows; k++) for (let x = start; x <= VW + step; x += step) {
      const y = ridge(x + off, base, amp, f, seed) + k * 13 + 4;
      if (y < VH) ell(ctx, x, y, 8, 4.2, bush);
    }
  }
  // monastery stone bricks, with moss on top
  function brickFill(g, v, wall) {
    g.fillStyle = wall ? '#5a5f78' : '#4a5068'; g.fillRect(0, 0, TILE, TILE);
    g.strokeStyle = wall ? '#40445a' : '#363b50'; g.lineWidth = 1.4;
    for (let r = 0; r < 3; r++) {
      const y = r * 10;
      g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(TILE, y + 0.5); g.stroke();
      for (let x = (r + v) % 2 ? 0 : 15; x <= TILE; x += 15) { g.beginPath(); g.moveTo(x + 0.5, y); g.lineTo(x + 0.5, y + 10); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,255,255,.07)'; for (let r = 0; r < 3; r++) g.fillRect(1, r * 10 + 1.5, TILE - 2, 2);
  }
  function brickTop(g, v) {
    brickFill(g, v);
    g.fillStyle = '#3f7050'; g.fillRect(0, 0, TILE, 5);
    g.beginPath(); g.moveTo(0, 5); for (let x = 0; x <= TILE; x += 6) g.lineTo(x, 5 + ((x / 6 + v) % 3 === 0 ? 5 : 1)); g.lineTo(TILE, 0); g.lineTo(0, 0); g.fill();
    g.fillStyle = '#5f9a6a'; g.fillRect(0, 0, TILE, 2);
  }
  function drawPagoda(x, y, s, col, win) {
    ctx.fillStyle = col;
    ctx.fillRect(x - 9 * s, y - 52 * s, 18 * s, 52 * s);
    for (let i = 0; i < 3; i++) {
      const ty = y - 16 * s - i * 17 * s, w = (24 - i * 5) * s;
      ctx.beginPath(); ctx.moveTo(x - w, ty - 3 * s); ctx.quadraticCurveTo(x - w * 0.5, ty - 6 * s, x, ty - 12 * s);
      ctx.quadraticCurveTo(x + w * 0.5, ty - 6 * s, x + w, ty - 3 * s); ctx.lineTo(x + w * 0.65, ty + 2 * s); ctx.lineTo(x - w * 0.65, ty + 2 * s); ctx.fill();
    }
    ctx.fillRect(x - 1 * s, y - 78 * s, 2 * s, 14 * s);
    ctx.fillStyle = win;
    ctx.fillRect(x - 5 * s, y - 11 * s, 3 * s, 5 * s); ctx.fillRect(x + 2 * s, y - 11 * s, 3 * s, 5 * s); ctx.fillRect(x - 2 * s, y - 29 * s, 4 * s, 4 * s);
  }
  function drawNight() {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#0b1230'); sky.addColorStop(0.55, '#1f2a5a'); sky.addColorStop(1, '#43407a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 70; i++) {
      const w = VW + 40, x = (((hash(i, 1) * 2000 - camX * 0.03) % w) + w) % w - 20, y = hash(i, 2) * 210;
      ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(frame * 0.03 + i));
      ctx.fillStyle = '#fff'; ctx.fillRect(x, y, hash(i, 3) > 0.8 ? 2 : 1.2, hash(i, 3) > 0.8 ? 2 : 1.2);
    }
    ctx.globalAlpha = 1;
    const mx = VW * 0.76, my = 70;
    const glow = ctx.createRadialGradient(mx, my, 10, mx, my, 100);
    glow.addColorStop(0, 'rgba(230,235,255,.6)'); glow.addColorStop(1, 'rgba(230,235,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(mx - 100, my - 100, 200, 200);
    ell(ctx, mx, my, 24, 24, '#fbf6e0'); ell(ctx, mx - 7, my - 5, 5, 4, '#e8e0c4'); ell(ctx, mx + 8, my + 7, 4, 3, '#e8e0c4'); ell(ctx, mx + 4, my - 10, 2.5, 2, '#e8e0c4');
    drawPeaks(0.06, 250, '#2a3158', '#222849', '#aab4dc');
    const mist = ctx.createLinearGradient(0, 200, 0, 270);
    mist.addColorStop(0, 'rgba(160,170,230,0)'); mist.addColorStop(1, 'rgba(160,170,230,.25)');
    ctx.fillStyle = mist; ctx.fillRect(0, 200, VW, 70);
    drawHills(0.18, 270, 70, 0.006, 1.3, '#25384e', '#203246', 5);
    // monasteries on the far hills, windows lit
    const off = camX * 0.18, period = 640;
    for (let k = Math.floor(off / period) - 1; k <= Math.floor((off + VW) / period) + 1; k++) {
      const wx = k * period + 230, x = wx - off;
      if (x < -80 || x > VW + 80) continue;
      drawPagoda(x, ridge(wx, 270, 70, 0.006, 1.3) + 6, 0.9, '#141d2c', '#ffcf6a');
    }
    drawHills(0.4, 320, 75, 0.008, 4.1, '#1d3238', '#182a30', 6);
    // lantern strings between poles
    const lo = camX * 0.65, lp = 300;
    for (let k = Math.floor(lo / lp) - 1; k <= Math.floor((lo + VW) / lp) + 1; k++) {
      const x0 = k * lp - lo, x1 = x0 + lp;
      ctx.fillStyle = '#2a1e18'; ctx.fillRect(x0 - 2, 150, 4, 160);
      ctx.strokeStyle = 'rgba(40,30,25,.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, 152); ctx.quadraticCurveTo((x0 + x1) / 2, 200, x1, 152); ctx.stroke();
      for (let i = 1; i < 6; i++) {
        const t = i / 6, lx = x0 + (x1 - x0) * t, ly = (1 - t) * (1 - t) * 152 + 2 * (1 - t) * t * 200 + t * t * 152;
        const sw = Math.sin(frame * 0.04 + i + k) * 1.5;
        const lg = ctx.createRadialGradient(lx + sw, ly + 12, 2, lx + sw, ly + 12, 22);
        lg.addColorStop(0, 'rgba(255,170,90,.45)'); lg.addColorStop(1, 'rgba(255,170,90,0)');
        ctx.fillStyle = lg; ctx.fillRect(lx + sw - 22, ly - 10, 44, 44);
        ctx.strokeStyle = '#2a1e18'; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + sw, ly + 5); ctx.stroke();
        ell(ctx, lx + sw, ly + 12, 6, 7.5, i % 2 ? '#e0453a' : '#f0a030', '#5a1e10', 1);
        ctx.fillStyle = '#3a2418'; ctx.fillRect(lx + sw - 3, ly + 4, 6, 2); ctx.fillRect(lx + sw - 3, ly + 18, 6, 2);
      }
    }
    // fireflies
    for (let i = 0; i < 14; i++) {
      const x = (((hash(i, 7) * 1500 - camX * 0.8 + Math.sin(frame * 0.01 + i) * 30) % (VW + 40)) + VW + 40) % (VW + 40) - 20;
      const y = 200 + hash(i, 8) * 90 + Math.sin(frame * 0.02 + i * 2) * 10;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(frame * 0.05 + i));
      ell(ctx, x, y, 1.8, 1.8, '#e8ff8a');
    }
    ctx.globalAlpha = 1;
  }
  /* ---------- Nepal scenery: Himalaya pass and Durbar Square ---------- */
  // jagged high range: 1-|sin| makes sharp summits; descending faces get a cool shade
  function rangeY(x, base, k) { return base - k * (70 * (1 - Math.abs(Math.sin(x * 0.008))) + 50 * (1 - Math.abs(Math.sin(x * 0.019 + 1))) + 22 * (1 - Math.abs(Math.sin(x * 0.05 + 2))) + 30); }
  function drawRange(par, base, k, rock, snow, shade) {
    const off = camX * par, pts = [];
    for (let x = -10; x <= VW + 20; x += 8) pts.push([x, rangeY(x + off, base, k)]);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-10, VH); for (const [x, y] of pts) ctx.lineTo(x, y); ctx.lineTo(VW + 20, VH); ctx.closePath();
    ctx.fillStyle = snow; ctx.fill(); ctx.clip();
    // rock below a wavy snow line
    ctx.fillStyle = rock; ctx.beginPath(); ctx.moveTo(-10, VH);
    for (let x = -10; x <= VW + 20; x += 8) ctx.lineTo(x, base - 95 * k + Math.sin((x + off) * 0.06) * 9 + Math.sin((x + off) * 0.17) * 5);
    ctx.lineTo(VW + 20, VH); ctx.fill();
    ctx.fillStyle = shade;
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      if (y2 > y1) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2, VH); ctx.lineTo(x1, VH); ctx.fill(); }
    }
    ctx.restore();
  }
  // a twin "fishtail" summit standing out from the range
  function drawTwinPeak(par, base, rock, snow) {
    const off = camX * par, period = 1500;
    for (let k = Math.floor(off / period) - 1; k <= Math.floor((off + VW) / period) + 1; k++) {
      const x = k * period + 520 - off;
      if (x < -200 || x > VW + 200) continue;
      ctx.fillStyle = rock; ctx.beginPath(); ctx.moveTo(x - 120, base); ctx.lineTo(x - 8, base - 205); ctx.lineTo(x + 4, base - 170); ctx.lineTo(x + 16, base - 192); ctx.lineTo(x + 130, base); ctx.fill();
      ctx.fillStyle = snow; ctx.beginPath(); ctx.moveTo(x - 38, base - 140); ctx.lineTo(x - 8, base - 205); ctx.lineTo(x + 4, base - 170); ctx.lineTo(x + 16, base - 192);
      ctx.lineTo(x + 48, base - 138); ctx.lineTo(x + 22, base - 150); ctx.lineTo(x + 6, base - 135); ctx.lineTo(x - 14, base - 152); ctx.fill();
      ctx.fillStyle = 'rgba(80,110,160,.28)'; ctx.beginPath(); ctx.moveTo(x - 8, base - 205); ctx.lineTo(x + 4, base - 170); ctx.lineTo(x + 6, base); ctx.lineTo(x - 30, base); ctx.fill();
    }
  }
  function drawStupa(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    // prayer flag lines from the spire
    const cols = ['#2f6fd6', '#ffffff', '#d8323a', '#3a9a4a', '#f0c030'];
    for (const side of [-1, 1]) {
      ctx.strokeStyle = 'rgba(80,60,40,.6)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(side * 46, -4); ctx.stroke();
      for (let i = 1; i < 9; i++) { const t = i / 9; ctx.fillStyle = cols[i % 5]; ctx.fillRect(side * 46 * t - 1.5, -58 + 54 * t, 3, 4); }
    }
    ctx.fillStyle = '#f4f0e6'; ctx.fillRect(-30, -6, 60, 6); ctx.fillRect(-24, -11, 48, 6);
    ctx.beginPath(); ctx.arc(0, -11, 20, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e8c060'; ctx.fillRect(-7, -40, 14, 10);
    // painted eyes
    ctx.fillStyle = '#2a2a3a';
    ctx.beginPath(); ctx.ellipse(-3.4, -35, 2.4, 1.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(3.4, -35, 2.4, 1.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8a838'; ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(0, -60); ctx.lineTo(6, -40); ctx.fill();
    ctx.fillStyle = '#b8862a'; for (let i = 0; i < 4; i++) ctx.fillRect(-5 + i * 1.2, -44 - i * 4, 10 - i * 2.4, 1.2);
    ell(ctx, 0, -61, 3, 1.4, '#d8a838');
    ctx.restore();
  }
  function drawRhodo(x, y, s, seed) {
    ctx.fillStyle = '#5a3a28'; ctx.fillRect(x - 2 * s, y - 22 * s, 4 * s, 22 * s);
    ell(ctx, x, y - 30 * s, 18 * s, 12 * s, '#2f5a32'); ell(ctx, x - 11 * s, y - 24 * s, 11 * s, 8 * s, '#36673a'); ell(ctx, x + 11 * s, y - 25 * s, 12 * s, 8 * s, '#2a5230');
    for (let i = 0; i < 9; i++) ell(ctx, x + (hash(seed, i) - 0.5) * 34 * s, y - 22 * s - hash(i, seed) * 18 * s, 2.6 * s, 2.6 * s, i % 3 ? '#e0303a' : '#ff6a78');
  }
  function drawFlagLines(par, y0, sag, period, poleColor) {
    const lo = camX * par, cols = ['#2f6fd6', '#f4f4f4', '#d8323a', '#3a9a4a', '#f0c030'];
    for (let k = Math.floor(lo / period) - 1; k <= Math.floor((lo + VW) / period) + 1; k++) {
      const x0 = k * period - lo, x1 = x0 + period;
      ctx.fillStyle = poleColor; ctx.fillRect(x0 - 1.5, y0 - 4, 3, VH - y0);
      ctx.strokeStyle = 'rgba(60,40,30,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + sag * 2, x1, y0); ctx.stroke();
      for (let i = 1; i < 16; i++) {
        const t = i / 16, fx = x0 + (x1 - x0) * t, fy = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + sag * 2) + t * t * y0;
        const fl = Math.sin(frame * 0.12 + i * 0.9 + k) * 1.8;
        ctx.fillStyle = cols[i % 5]; ctx.beginPath(); ctx.moveTo(fx - 4, fy); ctx.lineTo(fx + 4, fy); ctx.lineTo(fx + 4 + fl, fy + 9); ctx.lineTo(fx - 4 + fl, fy + 9); ctx.fill();
      }
    }
  }
  function drawHimalaya() {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#2f6cc8'); sky.addColorStop(0.55, '#8fc6ee'); sky.addColorStop(1, '#e6f3fa');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    const sx = VW * 0.82, sy = 50;
    const glow = ctx.createRadialGradient(sx, sy, 6, sx, sy, 70);
    glow.addColorStop(0, 'rgba(255,255,240,.95)'); glow.addColorStop(1, 'rgba(255,255,240,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - 70, sy - 70, 140, 140); ell(ctx, sx, sy, 15, 15, '#fffbe8');
    drawRange(0.04, 250, 1, '#7d8fae', '#f6f9ff', 'rgba(70,100,150,.22)');
    drawTwinPeak(0.05, 250, '#71839f', '#fbfdff');
    const co = camX * 0.07 + frame * 0.06;
    for (let i = 0; i < 4; i++) { const x = ((i * 260 - co) % (VW + 260) + VW + 260) % (VW + 260) - 130, y = 150 + (i % 2) * 22; ell(ctx, x, y, 46, 9, 'rgba(255,255,255,.8)'); ell(ctx, x + 26, y - 5, 26, 8, 'rgba(255,255,255,.8)'); }
    // terraced foothills with stupas
    const hillLines = (par, base, amp, f, seed, fill, line, n) => {
      const off = camX * par;
      ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(0, VH);
      for (let x = 0; x <= VW + 10; x += 10) ctx.lineTo(x, ridge(x + off, base, amp, f, seed));
      ctx.lineTo(VW + 10, VH); ctx.fill();
      ctx.strokeStyle = line; ctx.lineWidth = 1.6;
      for (let k = 1; k <= n; k++) { ctx.beginPath(); for (let x = 0; x <= VW + 10; x += 10) { const y = ridge(x + off, base, amp, f, seed) + k * 11; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
    };
    hillLines(0.18, 275, 62, 0.006, 2.2, '#86ad78', '#759c68', 6);
    const off = camX * 0.18;
    for (let k = Math.floor(off / 560) - 1; k <= Math.floor((off + VW) / 560) + 1; k++) {
      const wx = k * 560 + 300, x = wx - off; if (x < -60 || x > VW + 60) continue;
      drawStupa(x, ridge(wx, 275, 62, 0.006, 2.2) + 4, 0.7);
    }
    hillLines(0.38, 318, 72, 0.008, 5.3, '#5f8f50', '#527f45', 6);
    const off2 = camX * 0.38;
    for (let k = Math.floor(off2 / 230) - 1; k <= Math.floor((off2 + VW) / 230) + 1; k++) {
      const wx = k * 230 + 90, x = wx - off2; if (x < -40 || x > VW + 40) continue;
      drawRhodo(x, ridge(wx, 318, 72, 0.008, 5.3) + 8, 0.9, k);
    }
    drawFlagLines(0.65, 150, 22, 340, '#4a3424');
  }
  // Durbar Square at dusk: tiered temples, brick houses, marigold garlands
  function drawTemple(x, base, s, lit) {
    ctx.save(); ctx.translate(x, base); ctx.scale(s, s);
    ctx.fillStyle = '#8a3a24'; for (let i = 0; i < 4; i++) ctx.fillRect(-46 + i * 7, -8 - i * 8, 92 - i * 14, 8);
    ctx.fillStyle = '#9a4428'; ctx.fillRect(-20, -66, 40, 34);
    ctx.fillStyle = '#3a2016'; ctx.fillRect(-6, -54, 12, 22);
    ctx.fillStyle = lit; ctx.fillRect(-15, -60, 5, 6); ctx.fillRect(10, -60, 5, 6);
    const roofs = [[-66, 38], [-90, 30], [-112, 22]];
    for (const [ry, w] of roofs) {
      ctx.fillStyle = '#3a2418'; ctx.beginPath(); ctx.moveTo(-w - 6, ry + 4); ctx.lineTo(-w * 0.5, ry - 12); ctx.lineTo(w * 0.5, ry - 12); ctx.lineTo(w + 6, ry + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d8a838'; ctx.fillRect(-w - 6, ry + 3, (w + 6) * 2, 2);
      ctx.fillStyle = '#7a3a22'; if (ry > -110) ctx.fillRect(-w * 0.5, ry - 22, w, 10);
      for (let i = -2; i <= 2; i++) { ctx.fillStyle = '#d8a838'; ctx.fillRect(i * w * 0.4 - 0.5, ry + 5, 1, 4); }
    }
    ctx.fillStyle = '#e8b840'; ctx.beginPath(); ctx.moveTo(-4, -124); ctx.lineTo(0, -142); ctx.lineTo(4, -124); ctx.fill();
    ell(ctx, 0, -124, 5, 2.4, '#e8b840');
    ctx.restore();
  }
  function drawHouse(x, base, w, h, body, lit, seed) {
    ctx.fillStyle = body; ctx.fillRect(x, base - h, w, h);
    ctx.fillStyle = '#3a2418'; ctx.fillRect(x - 4, base - h - 5, w + 8, 6);
    const rows = Math.floor(h / 22);
    for (let r = 0; r < rows; r++) for (let c = 0; c < Math.floor(w / 16); c++) {
      const wx = x + 5 + c * 16, wy = base - h + 8 + r * 22;
      ctx.fillStyle = '#2a160c'; ctx.fillRect(wx - 1, wy - 1, 10, 12);
      ctx.fillStyle = hash(seed + c, r) > 0.45 ? lit : '#4a2a1a'; ctx.fillRect(wx + 1, wy + 1, 6, 8);
    }
  }
  function drawGarlands(par, y0, sag, period) {
    const lo = camX * par;
    for (let k = Math.floor(lo / period) - 1; k <= Math.floor((lo + VW) / period) + 1; k++) {
      const x0 = k * period - lo, x1 = x0 + period;
      ctx.fillStyle = '#3a2016'; ctx.fillRect(x0 - 2, y0 - 4, 4, VH - y0);
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, gx = x0 + (x1 - x0) * t, gy = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + sag * 2) + t * t * y0;
        ell(ctx, gx, gy + Math.sin(frame * 0.05 + i) * 0.5, 3, 3, i % 3 ? '#f08a1a' : '#f6c228');
      }
      for (let j = 1; j < 4; j++) { const t = j / 4, gx = x0 + (x1 - x0) * t, gy = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + sag * 2) + t * t * y0; for (let d = 1; d < 5; d++) ell(ctx, gx, gy + d * 5, 2.6, 2.6, d % 2 ? '#f08a1a' : '#f6c228'); }
    }
  }
  function drawDurbar() {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#35295e'); sky.addColorStop(0.5, '#b85a4a'); sky.addColorStop(0.85, '#f2a45a'); sky.addColorStop(1, '#f8c27a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    const sx = VW * 0.3, sy = 205;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 140);
    glow.addColorStop(0, 'rgba(255,220,150,.9)'); glow.addColorStop(1, 'rgba(255,200,130,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - 140, sy - 140, 280, 280); ell(ctx, sx, sy, 30, 30, '#ffd98a');
    drawRange(0.04, 240, 0.85, '#9a6a8a', '#ffd6dc', 'rgba(90,50,90,.25)');
    // pigeons
    for (let i = 0; i < 6; i++) {
      const bx = ((hash(i, 4) * 1400 + frame * (0.6 + hash(i, 5)) - camX * 0.1) % (VW + 60) + VW + 60) % (VW + 60) - 30, by = 60 + hash(i, 6) * 80, w = Math.sin(frame * 0.3 + i) * 3;
      ctx.strokeStyle = '#3a2a3a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bx - 5, by - w); ctx.lineTo(bx, by); ctx.lineTo(bx + 5, by - w); ctx.stroke();
    }
    // far city: houses and small temples in silhouette
    const off = camX * 0.22, period = 520;
    for (let k = Math.floor(off / period) - 1; k <= Math.floor((off + VW) / period) + 1; k++) {
      const x = k * period - off;
      if (x > VW + 40 || x + period < -40) continue;
      drawHouse(x + 10, 285, 56, 70, '#6a3438', '#ffcf7a', k * 7);
      drawPagoda(x + 120, 285, 1.1, '#4a2630', '#ffcf6a');
      drawHouse(x + 160, 285, 70, 90, '#5e2e34', '#ffcf7a', k * 7 + 3);
      drawHouse(x + 260, 285, 48, 62, '#6a3438', '#ffcf7a', k * 7 + 5);
      drawPagoda(x + 360, 285, 1.4, '#4a2630', '#ffcf6a');
      drawHouse(x + 400, 285, 80, 76, '#5e2e34', '#ffcf7a', k * 7 + 9);
    }
    ctx.fillStyle = '#4a2630'; ctx.fillRect(0, 284, VW, VH - 284);
    // near temples
    const off2 = camX * 0.45, p2 = 620;
    for (let k = Math.floor(off2 / p2) - 1; k <= Math.floor((off2 + VW) / p2) + 1; k++) {
      const x = k * p2 + 260 - off2; if (x < -160 || x > VW + 160) continue;
      drawTemple(x, 320, 1, '#ffcf6a');
      drawHouse(x + 150, 320, 90, 110, '#8a3a2a', '#ffcf7a', k * 3);
    }
    drawGarlands(0.7, 140, 20, 360);
  }
  /* ---------- tiles for lake, jungle, snow and summit ---------- */
  function snowFill(g, v) {
    g.fillStyle = '#6a7086'; g.fillRect(0, 0, TILE, TILE);
    ell(g, 9 + v * 4, 11, 6, 4, '#7a8098'); ell(g, 21 - v * 3, 22, 7, 4.5, '#5e6478');
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(2 + v * 5, 16, 6, 2);
  }
  function snowTop(g, v) {
    snowFill(g, v);
    g.fillStyle = '#f4f8ff'; g.fillRect(0, 0, TILE, 7);
    g.beginPath(); g.moveTo(0, 7); for (let x = 0; x <= TILE; x += 6) g.lineTo(x, 7 + ((x / 6 + v) % 3 === 0 ? 6 : 2)); g.lineTo(TILE, 0); g.lineTo(0, 0); g.fill();
    g.fillStyle = '#d8e6f6'; g.fillRect(0, 5, TILE, 2);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, TILE, 2);
  }
  function iceBlock(g, v) {
    g.fillStyle = '#9fd0ea'; g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = '#c8ecfa'; g.fillRect(2, 2, TILE - 4, 6); g.fillRect(2, 2, 5, TILE - 4);
    g.fillStyle = '#6aa8cc'; g.fillRect(0, TILE - 3, TILE, 3); g.fillRect(TILE - 3, 0, 3, TILE);
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(8 + v * 3, 8); g.lineTo(18, 20); g.stroke();
  }
  function iceTile(g, v) {
    g.fillStyle = '#6a7086'; g.fillRect(0, 10, TILE, 20);
    g.fillStyle = '#bfe6f6'; g.fillRect(0, 0, TILE, 12);
    g.fillStyle = '#e8f8ff'; g.fillRect(0, 0, TILE, 3);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(4 + v * 6, 5, 8, 1.5); g.fillRect(16 - v * 3, 8, 6, 1.2);
    g.fillStyle = '#8fc8e4'; g.fillRect(0, 11, TILE, 2);
  }
  function ladder(g) {
    g.fillStyle = '#b8c0cc'; g.fillRect(0, 1, TILE, 2.5); g.fillRect(0, 7, TILE, 2.5);
    g.fillStyle = '#8a94a4'; for (let i = 0; i < 4; i++) g.fillRect(i * 8 + 2, 1, 2.5, 8.5);
    g.strokeStyle = '#e8c040'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 10); g.quadraticCurveTo(15, 14, TILE, 10); g.stroke();
  }
  function dockPlank(g) {
    g.fillStyle = '#4a3020'; g.fillRect(4, 8, 4, 20); g.fillRect(TILE - 8, 8, 4, 20);
    g.fillStyle = '#9a6a40'; g.fillRect(0, 0, TILE, 9);
    g.fillStyle = '#b8845a'; g.fillRect(0, 1, TILE, 2);
    g.fillStyle = '#6a4428'; g.fillRect(9, 0, 1, 9); g.fillRect(19, 0, 1, 9);
  }
  function jungleFill(g, v) {
    g.fillStyle = '#4a3424'; g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = '#3e2a1c'; g.fillRect(0, 10 + v * 3, TILE, 3);
    ell(g, 8 + v * 5, 20, 3, 2, '#5a4030');
  }
  function jungleTop(g, v) {
    jungleFill(g, v);
    g.fillStyle = '#2f6a2a'; g.fillRect(0, 0, TILE, 6);
    g.fillStyle = '#4a9a3a';
    for (let i = 0; i < 5; i++) { const fx = i * 6 + v; g.beginPath(); g.moveTo(fx, 4); g.quadraticCurveTo(fx + 2, -6, fx + 5, -3); g.lineTo(fx + 2, 4); g.fill(); }
    g.fillStyle = '#6ac04a'; g.fillRect(0, 0, TILE, 2);
  }
  function drawWater(tx, ty) {
    const x = tx * TILE, y = ty * TILE, th = lvl.theme;
    const deep = th === 'jungle' ? '#3e6a4a' : th === 'lake' ? '#2f78b8' : '#3a7ab0', lite = th === 'jungle' ? '#6a9a6a' : '#8fd0f0';
    ctx.fillStyle = deep; ctx.fillRect(x, y, TILE + 0.6, TILE + 0.6);
    if (lvl.grid[ty - 1] && lvl.grid[ty - 1][tx] !== 'w') {
      ctx.fillStyle = lite;
      ctx.beginPath(); ctx.moveTo(x, y + 6);
      for (let i = 0; i <= 6; i++) ctx.lineTo(x + i * 5, y + 4 + Math.sin((x + i * 5) * 0.12 + frame * 0.08) * 2);
      ctx.lineTo(x + TILE + 0.6, y + 10); ctx.lineTo(x, y + 10); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + ((frame * 0.5 + tx * 13) % 24), y + 12, 6, 1.5);
    }
  }

  /* ---------- scenery: Phewa Lake, Chitwan, Khumbu, Everest summit ---------- */
  function drawParaglider(x, y, c1, c2) {
    ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(x, y, 16, 6, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = c2; ctx.fillRect(x - 5, y - 6, 4, 6); ctx.fillRect(x + 3, y - 6, 4, 6);
    ctx.strokeStyle = 'rgba(40,40,60,.6)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x - 15, y); ctx.lineTo(x, y + 14); ctx.lineTo(x + 15, y); ctx.stroke();
    ell(ctx, x, y + 15, 2, 2.5, '#3a2a2a');
  }
  function drawDoonga(x, y, s, c) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 18 * s, y - 3 * s); ctx.quadraticCurveTo(x, y + 5 * s, x + 18 * s, y - 3 * s); ctx.lineTo(x + 14 * s, y); ctx.lineTo(x - 14 * s, y); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 12 * s, y - 2 * s, 24 * s, 1 * s);
  }
  function drawLake() {
    const sky = ctx.createLinearGradient(0, 0, 0, 240);
    sky.addColorStop(0, '#3a86d8'); sky.addColorStop(1, '#cfe9f8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    ell(ctx, VW * 0.15, 46, 16, 16, '#fffbe6');
    const co = camX * 0.07 + frame * 0.05;
    for (let i = 0; i < 4; i++) { const x = ((i * 250 - co) % (VW + 260) + VW + 260) % (VW + 260) - 130; ell(ctx, x, 70 + (i % 2) * 26, 40, 10, 'rgba(255,255,255,.85)'); }
    drawRange(0.03, 235, 0.85, '#8a9cba', '#f8fbff', 'rgba(70,100,150,.2)');
    drawTwinPeak(0.045, 238, '#7a8cae', '#ffffff');
    // green hills ringing the lake
    drawHills(0.16, 236, 34, 0.009, 0.7, '#5e9a52', '#5e9a52', 0);
    // the lake with a soft reflection of the fishtail
    const lk = ctx.createLinearGradient(0, 232, 0, 300);
    lk.addColorStop(0, '#5aa6d8'); lk.addColorStop(1, '#2f78b8');
    ctx.fillStyle = lk; ctx.fillRect(0, 232, VW, 70);
    ctx.save(); ctx.globalAlpha = 0.25; ctx.translate(0, 470); ctx.scale(1, -1);
    ctx.beginPath(); ctx.rect(0, 170, VW, 70); ctx.clip(); drawTwinPeak(0.045, 238, '#7a8cae', '#ffffff'); ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 10; i++) { const x = ((i * 90 - camX * 0.2 + frame * 0.2) % (VW + 60) + VW + 60) % (VW + 60) - 30, y = 245 + (i % 5) * 10; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18, y); ctx.stroke(); }
    // little island temple and boats
    const off = camX * 0.2;
    for (let k = Math.floor(off / 900) - 1; k <= Math.floor((off + VW) / 900) + 1; k++) {
      const x = k * 900 + 500 - off; if (x < -80 || x > VW + 80) continue;
      ell(ctx, x, 256, 46, 8, '#4f8a42'); drawPagoda(x, 254, 0.7, '#8a3a24', '#ffcf6a');
    }
    const cols = ['#d8323a', '#2f6fd6', '#f0c030', '#3a9a4a'];
    for (let i = 0; i < 5; i++) { const x = ((i * 210 - camX * 0.25 + frame * 0.15 * (i % 2 ? 1 : -1)) % (VW + 80) + VW + 80) % (VW + 80) - 40; drawDoonga(x, 268 + (i % 3) * 9, 0.8, cols[i % 4]); }
    // paragliders over Sarangkot
    for (let i = 0; i < 4; i++) { const x = ((i * 300 + frame * 0.35 - camX * 0.05) % (VW + 100) + VW + 100) % (VW + 100) - 50; drawParaglider(x, 40 + i * 22 + Math.sin(frame * 0.02 + i) * 6, cols[i], cols[(i + 2) % 4]); }
    drawHills(0.4, 330, 40, 0.01, 2.2, '#6aa85a', '#5a984a', 3);
  }
  function drawSalTree(x, y, s, seed) {
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x - 3 * s, y - 120 * s, 6 * s, 120 * s);
    for (let i = 0; i < 7; i++) ell(ctx, x + (rnd(seed, i) - 0.5) * 50 * s, y - 110 * s - rnd(i, seed) * 40 * s, 18 * s, 11 * s, i % 2 ? '#2f5a2a' : '#3a6a32');
  }
  function drawJungle() {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#9ccbb0'); sky.addColorStop(1, '#e6f0d8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    ell(ctx, VW * 0.7, 60, 26, 26, 'rgba(255,250,220,.8)');
    const canopy = (par, base, r, col, seedOff) => {
      const off = camX * par; ctx.fillStyle = col;
      ctx.fillRect(0, base, VW, VH - base);
      for (let k = Math.floor(off / 40) - 2; k <= Math.floor((off + VW) / 40) + 2; k++) {
        const x = k * 40 - off; ell(ctx, x, base - rnd(k, seedOff) * r * 0.8, r, r * 0.75, col);
      }
    };
    canopy(0.1, 170, 30, '#8ab89a', 1);
    canopy(0.2, 200, 34, '#6a9e78', 2);
    const off = camX * 0.32;
    for (let k = Math.floor(off / 120) - 1; k <= Math.floor((off + VW) / 120) + 1; k++) { const x = k * 120 + rnd(k, 5) * 50 - off; drawSalTree(x, 300, 1, k); }
    canopy(0.45, 250, 30, '#3f7a4a', 3);
    // hornbills gliding
    for (let i = 0; i < 3; i++) {
      const bx = ((i * 400 + frame * 0.7 - camX * 0.1) % (VW + 80) + VW + 80) % (VW + 80) - 40, by = 50 + i * 30, w = Math.sin(frame * 0.2 + i) * 4;
      ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx - 9, by - w); ctx.lineTo(bx, by); ctx.lineTo(bx + 9, by - w); ctx.stroke();
      ctx.fillStyle = '#f0c030'; ctx.fillRect(bx + 1, by - 1, 5, 2);
    }
    // tall elephant grass in front
    const go = camX * 0.75;
    ctx.strokeStyle = '#7a9a3a'; ctx.lineWidth = 2;
    for (let k = Math.floor(go / 14) - 1; k <= Math.floor((go + VW) / 14) + 1; k++) {
      const x = k * 14 - go, h = 40 + rnd(k, 9) * 50, sw = Math.sin(frame * 0.03 + k) * 4;
      ctx.beginPath(); ctx.moveTo(x, VH); ctx.quadraticCurveTo(x + sw, VH - h * 0.6, x + sw * 2 + 6, VH - h); ctx.stroke();
    }
  }
  // Ama Dablam style summit: a sharp spire with two shoulders
  function drawSpirePeak(par, x0, base, snow, rock) {
    const off = camX * par, period = 1300;
    for (let k = Math.floor(off / period) - 1; k <= Math.floor((off + VW) / period) + 1; k++) {
      const x = k * period + x0 - off; if (x < -250 || x > VW + 250) continue;
      ctx.fillStyle = rock; ctx.beginPath(); ctx.moveTo(x - 200, base); ctx.lineTo(x - 90, base - 90); ctx.lineTo(x - 30, base - 120); ctx.lineTo(x, base - 215); ctx.lineTo(x + 30, base - 125); ctx.lineTo(x + 100, base - 95); ctx.lineTo(x + 210, base); ctx.fill();
      ctx.fillStyle = snow; ctx.beginPath(); ctx.moveTo(x - 30, base - 120); ctx.lineTo(x, base - 215); ctx.lineTo(x + 30, base - 125); ctx.lineTo(x + 14, base - 140); ctx.lineTo(x, base - 128); ctx.lineTo(x - 14, base - 142); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 100, base - 86); ctx.lineTo(x - 30, base - 120); ctx.lineTo(x - 40, base - 104); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 110, base - 90); ctx.lineTo(x + 30, base - 125); ctx.lineTo(x + 44, base - 106); ctx.fill();
      ell(ctx, x + 8, base - 150, 14, 6, snow); // the hanging glacier
    }
  }
  function drawSnowfall(n, speed, wind) {
    for (let i = 0; i < n; i++) {
      const x = ((rnd(i, 1) * 1500 + frame * wind * (0.6 + rnd(i, 3)) - camX * 0.3) % (VW + 20) + VW + 20) % (VW + 20) - 10;
      const y = ((rnd(i, 2) * 400 + frame * speed * (0.6 + rnd(i, 4))) % (VH + 20)) - 10;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + rnd(i, 5) * 0.5) + ')'; ctx.fillRect(x, y, 2 + rnd(i, 6) * 1.5, 2 + rnd(i, 6) * 1.5);
    }
  }
  function drawManiWall(x, y, s) {
    ctx.fillStyle = '#7a7486'; rr(ctx, x - 40 * s, y - 14 * s, 80 * s, 14 * s, 3 * s); ctx.fill();
    ctx.fillStyle = '#e8e4f0'; for (let i = 0; i < 6; i++) ctx.fillRect(x - 34 * s + i * 12 * s, y - 10 * s, 8 * s, 1.4 * s);
    ctx.fillStyle = '#f4f0e6'; ctx.fillRect(x + 44 * s, y - 20 * s, 14 * s, 20 * s); ctx.beginPath(); ctx.moveTo(x + 42 * s, y - 20 * s); ctx.lineTo(x + 51 * s, y - 32 * s); ctx.lineTo(x + 60 * s, y - 20 * s); ctx.fill();
  }
  function drawKhumbu() {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#1f4fa8'); sky.addColorStop(0.6, '#7ab0e0'); sky.addColorStop(1, '#dceefa');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    ell(ctx, VW * 0.85, 44, 14, 14, '#fffbe8');
    drawRange(0.03, 240, 1.15, '#7d8aa6', '#fbfdff', 'rgba(60,90,150,.25)');
    drawSpirePeak(0.06, 600, 262, '#ffffff', '#6a7896');
    drawHills(0.2, 280, 40, 0.007, 3.1, '#e8f0f8', '#e8f0f8', 0);
    const off = camX * 0.2;
    for (let k = Math.floor(off / 520) - 1; k <= Math.floor((off + VW) / 520) + 1; k++) {
      const wx = k * 520 + 200, x = wx - off; if (x < -80 || x > VW + 80) continue;
      drawManiWall(x, ridge(wx, 280, 40, 0.007, 3.1) + 6, 0.8);
    }
    drawFlagLines(0.45, 170, 26, 380, '#5a4a3a');
    drawHills(0.5, 330, 40, 0.01, 1.1, '#f4f8ff', '#f4f8ff', 0);
    drawSnowfall(40, 0.6, 0.3);
  }
  function drawSummit() {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#0c1236'); sky.addColorStop(0.5, '#2a3a7a'); sky.addColorStop(1, '#8ab0e0');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 30; i++) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff'; ctx.fillRect(((hash(i, 1) * 1600 - camX * 0.02) % VW + VW) % VW, hash(i, 2) * 120, 1.2, 1.2); }
    ctx.globalAlpha = 1;
    ell(ctx, VW * 0.8, 60, 18, 18, '#fff8e0');
    // a sea of clouds with neighbouring summits poking through
    const off = camX * 0.05;
    for (let k = Math.floor(off / 260) - 1; k <= Math.floor((off + VW) / 260) + 1; k++) {
      const x = k * 260 + 100 - off, h = 60 + rnd(k, 3) * 60;
      ctx.fillStyle = '#9aa8c8'; ctx.beginPath(); ctx.moveTo(x - 70, 250); ctx.lineTo(x, 250 - h); ctx.lineTo(x + 70, 250); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - 20, 250 - h + 30); ctx.lineTo(x, 250 - h); ctx.lineTo(x + 22, 250 - h + 32); ctx.fill();
    }
    const co = camX * 0.12 + frame * 0.2;
    for (let k = Math.floor(co / 60) - 1; k <= Math.floor((co + VW) / 60) + 1; k++) ell(ctx, k * 60 - co, 238 + rnd(k, 1) * 10, 50, 18, '#f4f6fc');
    ctx.fillStyle = '#f4f6fc'; ctx.fillRect(0, 245, VW, VH - 245);
    drawFlagLines(0.55, 160, 30, 360, '#4a3a3a');
    drawSnowfall(90, 1.2, 2.6);
  }
  function drawBackground() {
    if (state !== 'title' && lvl) {
      if (lvl.theme === 'night') { drawNight(); return; }
      if (lvl.theme === 'himalaya') { drawHimalaya(); return; }
      if (lvl.theme === 'durbar') { drawDurbar(); return; }
      if (lvl.theme === 'lake') { drawLake(); return; }
      if (lvl.theme === 'jungle') { drawJungle(); return; }
      if (lvl.theme === 'snow') { drawKhumbu(); return; }
      if (lvl.theme === 'summit') { drawSummit(); return; }
    }
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    const t = ['#7fc3ea', '#c8e8f2', '#f1f7da'];
    sky.addColorStop(0, t[0]); sky.addColorStop(0.6, t[1]); sky.addColorStop(1, t[2]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    const sx = VW * 0.78, sy = 62;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 90);
    glow.addColorStop(0, 'rgba(255,250,220,.95)'); glow.addColorStop(0.25, 'rgba(255,240,190,.5)'); glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - 90, sy - 90, 180, 180);
    ell(ctx, sx, sy, 20, 20, '#fff6d6');
    // clouds
    const co = camX * 0.08 + frame * 0.05;
    for (let i = 0; i < 6; i++) {
      const x = ((i * 190 - co) % (VW + 260) + VW + 260) % (VW + 260) - 130, y = 40 + (i % 3) * 28;
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ell(ctx, x, y, 34, 11, 'rgba(255,255,255,.7)'); ell(ctx, x + 22, y - 7, 22, 12, 'rgba(255,255,255,.7)'); ell(ctx, x - 18, y - 4, 18, 9, 'rgba(255,255,255,.7)');
    }
    // Ilam: the great snow massif on the horizon, misty tea estates, shade trees and an old tea factory
    drawRange(0.035, 240, 1.1, '#93a8c6', '#fbfdff', 'rgba(70,100,150,.2)');
    const mist = ctx.createLinearGradient(0, 180, 0, 262);
    mist.addColorStop(0, 'rgba(255,255,255,0)'); mist.addColorStop(1, 'rgba(255,255,255,.6)');
    ctx.fillStyle = mist; ctx.fillRect(0, 180, VW, 82);
    drawHills(0.18, 270, 70, 0.006, 1.3, '#94c47a', '#80b268', 5);
    const off = camX * 0.18;
    for (let k = Math.floor(off / 880) - 1; k <= Math.floor((off + VW) / 880) + 1; k++) {
      const wx = k * 880 + 420, x = wx - off; if (x < -120 || x > VW + 120) continue;
      drawFactory(x, ridge(wx, 270, 70, 0.006, 1.3) + 8, 0.8);
    }
    for (let k = Math.floor(off / 90) - 1; k <= Math.floor((off + VW) / 90) + 1; k++) {
      if (rnd(k, 11) < 0.45) continue;
      const wx = k * 90 + rnd(k, 12) * 40, x = wx - off; if (x < -30 || x > VW + 30) continue;
      drawShadeTree(x, ridge(wx, 270, 70, 0.006, 1.3) + 10, 0.55, k, '#7a9a7a');
    }
    drawHills(0.4, 320, 75, 0.008, 4.1, '#64a64c', '#4f9440', 6);
    const off2 = camX * 0.4;
    for (let k = Math.floor(off2 / 110) - 1; k <= Math.floor((off2 + VW) / 110) + 1; k++) {
      if (rnd(k, 21) < 0.4) continue;
      const wx = k * 110 + rnd(k, 22) * 50, x = wx - off2; if (x < -40 || x > VW + 40) continue;
      drawShadeTree(x, ridge(wx, 320, 75, 0.008, 4.1) + 16, 0.95, k + 50, '#5e8a5a');
    }
  }
  function rnd(a, b) { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); }
  // tall, slender silver oak that shades tea bushes
  function drawShadeTree(x, y, s, seed, leaf) {
    ctx.strokeStyle = '#6a5a4a'; ctx.lineWidth = 2.4 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2 * s, y - 70 * s); ctx.stroke();
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath(); ctx.moveTo(x + 1 * s, y - 40 * s); ctx.lineTo(x - 10 * s, y - 56 * s); ctx.moveTo(x + 2 * s, y - 52 * s); ctx.lineTo(x + 12 * s, y - 64 * s); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const cx = x + (rnd(seed, i) - 0.5) * 26 * s, cy = y - 52 * s - rnd(i, seed) * 32 * s;
      ell(ctx, cx, cy, 9 * s, 6 * s, leaf);
    }
  }
  // old tea factory: long whitewashed shed, green tin roof, chimney with smoke
  function drawFactory(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#6a5a52'; ctx.fillRect(44, -78, 9, 40);
    for (let i = 0; i < 3; i++) { const t = (frame * 0.4 + i * 30) % 90; ctx.globalAlpha = 0.5 * (1 - t / 90); ell(ctx, 48 + t * 0.3, -82 - t * 0.6, 6 + t * 0.12, 5 + t * 0.1, '#ffffff'); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f2eee2'; ctx.fillRect(-60, -38, 120, 38);
    ctx.fillStyle = '#3f8a5a'; ctx.beginPath(); ctx.moveTo(-66, -36); ctx.lineTo(-56, -54); ctx.lineTo(56, -54); ctx.lineTo(66, -36); ctx.fill();
    ctx.strokeStyle = '#2f6e48'; ctx.lineWidth = 1; for (let i = -52; i < 56; i += 6) { ctx.beginPath(); ctx.moveTo(i, -53); ctx.lineTo(i - 2, -37); ctx.stroke(); }
    ctx.fillStyle = '#b8402e'; ctx.fillRect(-60, -10, 120, 3);
    ctx.fillStyle = '#5a6a7a'; for (let i = 0; i < 7; i++) ctx.fillRect(-52 + i * 15, -30, 8, 12);
    ctx.fillStyle = '#7a4a2a'; ctx.fillRect(-6, -18, 12, 18);
    ctx.restore();
  }

  /* ---------- sprites ---------- */
  function drawHabrey(x, y, w, h, face, rollMode, ang, anim, celebrate) {
    ctx.save();
    const FUR = '#c8501e', FUR_D = '#8a3412', LINE = '#4a1a08', DARK = '#2a1610', CREAM = '#fff4e6';
    if (rollMode) { // curled into a fluffy ball, wrapped in the ringed tail
      const cx = x + w / 2, cy = y + h - 12;
      ctx.translate(cx, cy); ctx.rotate(ang);
      ell(ctx, 0, 0, 12, 12, FUR, LINE, 1.8);
      ctx.strokeStyle = FUR_D; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 8, -0.4, Math.PI * 1.2); ctx.stroke();
      ctx.strokeStyle = '#e07a40'; ctx.lineWidth = 5; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(0, 0, 8, -0.4, Math.PI * 1.2); ctx.stroke(); ctx.setLineDash([]);
      ell(ctx, 4, -3, 3.2, 2.6, CREAM); ell(ctx, 6, -3.5, 1, 1, DARK); // a peek of the face
      ell(ctx, -3, -6, 4, 2.5, 'rgba(255,220,190,.35)');
      ctx.restore(); return;
    }
    const cx = x + w / 2, by = y + h;
    ctx.translate(cx, by); ctx.scale(face, 1);
    const step = Math.sin(anim) * 3, bob = celebrate ? -Math.abs(Math.sin(frame * 0.2)) * 6 : 0;
    ctx.translate(0, bob);
    // big bushy ringed tail, swaying
    const sway = Math.sin(frame * 0.08 + anim * 0.3) * 0.12;
    ctx.save(); ctx.translate(-10, -12); ctx.rotate(-0.55 + sway);
    ctx.beginPath(); ctx.ellipse(-10, 0, 12, 5.5, 0, 0, Math.PI * 2); ctx.fillStyle = FUR; ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.save(); ctx.clip(); ctx.fillStyle = FUR_D; for (const rx of [-18, -12, -6]) ctx.fillRect(rx, -6, 3, 12); ctx.restore();
    ctx.restore();
    // legs: dark, as on a real red panda
    ctx.fillStyle = DARK;
    rr(ctx, -8 + step, -7, 5, 7, 2); ctx.fill();
    rr(ctx, 3 - step, -7, 5, 7, 2); ctx.fill();
    // body with a dark belly
    ell(ctx, -1, -13, 12, 8.5, FUR, LINE, 1.6);
    ctx.save(); ctx.beginPath(); ctx.ellipse(-1, -13, 11.3, 7.8, 0, 0, Math.PI * 2); ctx.clip();
    ell(ctx, 0, -6, 11, 4, DARK); ctx.fillStyle = 'rgba(255,200,160,.25)'; ctx.fillRect(-10, -20, 18, 2.5);
    ctx.restore();
    // tea basket on the back, leaves poking out
    ctx.strokeStyle = '#6b4a1e'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-4, -27); ctx.quadraticCurveTo(6, -20, 4, -9); ctx.stroke();
    leafShape(-14, -31, -0.5, 6, '#5dbb4a'); leafShape(-8, -32, 0.4, 6, '#4fa83e');
    ctx.fillStyle = '#c08a40'; ctx.strokeStyle = '#6b4a1e'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-19, -29); ctx.lineTo(-3, -29); ctx.lineTo(-6, -15); ctx.lineTo(-16, -15); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8f6228'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-18.4 + i * 0.9, -25 + i * 4); ctx.lineTo(-3.6 - i * 0.9, -25 + i * 4); ctx.stroke(); }
    // head: rust fur, white-rimmed ears, white muzzle and brows, red "tear" stripes
    ell(ctx, 4, -24, 3.6, 4, CREAM, LINE, 1.2); ell(ctx, 4, -23.5, 2, 2.4, FUR_D);
    ell(ctx, 12, -17, 8, 7, FUR, LINE, 1.4);
    ell(ctx, 17.5, -14.5, 5, 3.6, CREAM, LINE, 1.1);
    ell(ctx, 10.5, -13.5, 3, 2.4, CREAM);
    ell(ctx, 13, -22, 2, 1.2, CREAM);
    ctx.strokeStyle = FUR_D; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(13.5, -17.5); ctx.quadraticCurveTo(13, -14, 14.5, -11.5); ctx.stroke();
    ell(ctx, 14, -19.5, 1.8, 2, DARK); ell(ctx, 14.5, -20, 0.6, 0.6, '#fff');
    ell(ctx, 22, -15.5, 1.7, 1.3, DARK);
    ctx.strokeStyle = DARK; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(19, -13); ctx.quadraticCurveTo(20.5, -12, 22, -13); ctx.stroke();
    // Dhaka topi: brimless Nepali cap with a slanted top, worn with a slight tilt, in patterned Dhaka cloth
    ctx.save(); ctx.translate(12, -22); ctx.rotate(-0.08);
    ctx.beginPath(); ctx.moveTo(-7.5, 0.5); ctx.quadraticCurveTo(0, 1.8, 7.5, 0.2); ctx.lineTo(7, -6.5); ctx.quadraticCurveTo(0, -8.2, -7, -10.5); ctx.closePath();
    ctx.fillStyle = '#c0282e'; ctx.fill();
    ctx.save(); ctx.clip();
    const zig = (y, col, amp) => { ctx.strokeStyle = col; ctx.lineWidth = 1.1; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(-8 + i * 2, y + (i % 2 ? -amp : amp)); ctx.stroke(); };
    zig(-1.6, '#1a1420', 0.9); zig(-4.2, '#ffffff', 0.8); zig(-6.6, '#1a1420', 0.9); zig(-9, '#f09a28', 0.8);
    for (let i = 0; i < 5; i++) { ell(ctx, -6 + i * 3, -2.9, 0.6, 0.6, '#f09a28'); ell(ctx, -4.5 + i * 3, -5.4, 0.6, 0.6, '#3a9a4a'); }
    ctx.restore();
    ctx.strokeStyle = '#4a1018'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#2a1018'; ctx.beginPath(); ctx.moveTo(-7.5, 0.5); ctx.quadraticCurveTo(0, 1.8, 7.5, 0.2); ctx.lineTo(7.4, -0.9); ctx.quadraticCurveTo(0, 0.6, -7.4, -0.8); ctx.closePath(); ctx.fill(); // dark band
    ctx.restore();
    ctx.restore();
  }
  // one tea leaf: tip points along angle a
  function leafShape(x, y, a, len, fill) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = fill; ctx.strokeStyle = '#2f6e25'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, len / 2); ctx.quadraticCurveTo(len * 0.45, 0, 0, -len / 2); ctx.quadraticCurveTo(-len * 0.45, 0, 0, len / 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,255,190,.7)'; ctx.beginPath(); ctx.moveTo(0, len / 2 - 1); ctx.lineTo(0, -len / 2 + 1.5); ctx.stroke();
    ctx.restore();
  }
  function teaSprig(cx, cy, s) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    ctx.strokeStyle = '#5a7a2a'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(0, -3); ctx.stroke();
    leafShape(-4, 2, -1.0, 9, '#5dbb4a'); leafShape(4, 2, 1.0, 9, '#4fa83e'); leafShape(0, -5, 0, 6, '#9ad86a');
    ctx.restore();
  }
  function cupShape(cx, cy, s, gold) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    const body = gold ? '#ffd24a' : '#fff', line = gold ? '#a8741a' : '#8a6a4a';
    ell(ctx, 0, 7, 10, 2.6, gold ? '#f0b830' : '#eee', line, 1);
    ctx.strokeStyle = line; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(7, 1, 3.4, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.fillStyle = body; ctx.strokeStyle = line; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(8, -4); ctx.quadraticCurveTo(8, 6, 0, 6); ctx.quadraticCurveTo(-8, 6, -8, -4); ctx.fill(); ctx.stroke();
    ell(ctx, 0, -4, 8, 1.8, gold ? '#b86a20' : '#a8642a');
    ctx.restore();
  }

  function drawScorpion(e) {
    ctx.save(); ctx.translate(e.x + e.w / 2, e.y + e.h); ctx.scale(e.vx > 0 ? 1 : -1, 1);
    // tea beetle: shiny shell, busy legs, twitchy antennae
    const wig = Math.sin(e.t * 0.3) * 1.5;
    ctx.strokeStyle = '#2a1a30'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5, -4); ctx.lineTo(i * 6 - 2 + (i % 2 ? wig : -wig), 0); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(11, -9); ctx.quadraticCurveTo(15, -16, 18 + wig, -15); ctx.moveTo(10, -9); ctx.quadraticCurveTo(12, -17, 14, -17 - wig); ctx.stroke();
    ell(ctx, 10, -6, 4.5, 4, '#2a1a30');
    ctx.beginPath(); ctx.ellipse(-1, -6, 11, 8, 0, Math.PI, 0); ctx.lineTo(10, -3); ctx.lineTo(-12, -3); ctx.closePath();
    ctx.fillStyle = '#7a3fa8'; ctx.fill(); ctx.strokeStyle = '#2a1a30'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, -14); ctx.lineTo(-1, -3); ctx.stroke();
    ell(ctx, -5, -10, 3, 1.6, 'rgba(255,255,255,.45)');
    ell(ctx, -6, -6, 1.5, 1.5, '#e8d040'); ell(ctx, 4, -7, 1.5, 1.5, '#e8d040');
    ell(ctx, 11.5, -7, 1.3, 1.3, '#fff'); ell(ctx, 11.9, -7, 0.6, 0.6, '#000');
    ctx.restore();
  }
  function drawSnake(e) {
    const bx = e.x + e.w / 2, by = e.baseY;
    ell(ctx, bx, by - 1, 13, 4, '#5a3216');
    if (e.up <= 0.02) return;
    ctx.save(); ctx.beginPath(); ctx.rect(bx - 20, by - 40, 40, 39); ctx.clip();
    const h = 28 * e.up, sway = Math.sin(e.t * 0.12) * 3;
    ctx.strokeStyle = '#5f9a3e'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by + 2); ctx.quadraticCurveTo(bx - 8 + sway, by - h * 0.5, bx + sway, by - h + 6); ctx.stroke();
    ctx.strokeStyle = '#d9c35a'; ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(bx, by + 2); ctx.quadraticCurveTo(bx - 8 + sway, by - h * 0.5, bx + sway, by - h + 6); ctx.stroke(); ctx.setLineDash([]);
    ell(ctx, bx + sway + 2, by - h + 4, 7, 5, '#6fae48', '#2f5a1e', 1.3);
    ell(ctx, bx + sway + 4, by - h + 2, 1.8, 1.8, '#fff'); ell(ctx, bx + sway + 4.5, by - h + 2, 0.9, 1.3, '#000');
    if ((e.t >> 3) % 3 === 0) { ctx.strokeStyle = '#e0303a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(bx + sway + 9, by - h + 5); ctx.lineTo(bx + sway + 14, by - h + 4); ctx.stroke(); }
    ctx.restore();
  }
  function drawCrow(x, y, w, h, face, t, big, flash, king) {
    const sc = king ? 2.7 : big ? 2.1 : 1;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(face * sc, sc);
    if (flash) ctx.globalAlpha = 0.5;
    const flap = Math.sin(t * 0.35) * 7;
    if (king) { // royal red cape trailing behind
      ctx.fillStyle = '#a8202a'; ctx.beginPath(); ctx.moveTo(-4, -5); ctx.quadraticCurveTo(-14, 2 + Math.sin(t * 0.2) * 2, -20, 9); ctx.lineTo(-6, 6); ctx.fill();
      ctx.fillStyle = '#e8b840'; ctx.fillRect(-6, -6, 3, 12);
    }
    ctx.fillStyle = '#20202c';
    ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(-12, -6 - flap); ctx.lineTo(4, -3); ctx.fill();
    ell(ctx, 0, 0, 11, 7, '#2b2b3a', '#11111a', 1.2);
    ctx.beginPath(); ctx.moveTo(-10, -1); ctx.lineTo(-16, -4); ctx.lineTo(-15, 3); ctx.fillStyle = '#20202c'; ctx.fill();
    ell(ctx, 9, -3, 5.5, 5, '#2b2b3a', '#11111a', 1.2);
    ctx.fillStyle = '#f0a030'; ctx.beginPath(); ctx.moveTo(13, -4); ctx.lineTo(19, -2); ctx.lineTo(13, 0); ctx.fill();
    ctx.fillStyle = '#d8323a'; ctx.fillRect(5, -6, 9, 2.4); // bandana mask
    ell(ctx, 10.5, -4.6, 1.3, 1.3, '#fff');
    ctx.fillStyle = '#20202c';
    ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-10, 6 + flap); ctx.lineTo(5, 2); ctx.fill();
    if (king) { // gold crown with three points and a red jewel
      ctx.fillStyle = '#f0c040'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(4, -8); ctx.lineTo(4, -14); ctx.lineTo(6.5, -11); ctx.lineTo(9, -15.5); ctx.lineTo(11.5, -11); ctx.lineTo(14, -14); ctx.lineTo(14, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ell(ctx, 9, -9.5, 1.1, 1.1, '#d8323a');
    } else if (big) { ctx.fillStyle = '#3a2a20'; ctx.fillRect(4, -12, 11, 3); ctx.fillRect(6, -16, 7, 4); }
    ctx.restore();
  }

  function drawItem(it) {
    const bob = Math.sin(frame * 0.08 + it.x * 0.05) * 2;
    switch (it.type) {
      case 'letter': { // tea leaves: two leaves and a bud
        ctx.save(); ctx.translate(it.x + 8, it.y + 6 + bob); ctx.rotate(Math.sin(frame * 0.06 + it.x) * 0.15);
        teaSprig(0, 0, 1); ctx.restore(); break;
      }
      case 'stamp': { // golden teacup with a glow and steam
        const x = it.x + 11, y = it.y + 11 + bob;
        const glow = ctx.createRadialGradient(x, y, 2, x, y, 18);
        glow.addColorStop(0, 'rgba(255,230,120,.7)'); glow.addColorStop(1, 'rgba(255,230,120,0)');
        ctx.fillStyle = glow; ctx.fillRect(x - 18, y - 18, 36, 36);
        cupShape(x - 1, y + 2, 1.05, true);
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.4;
        for (let i = 0; i < 2; i++) { const sx = x - 4 + i * 6, w = Math.sin(frame * 0.12 + i) * 2; ctx.beginPath(); ctx.moveTo(sx, y - 4); ctx.quadraticCurveTo(sx + 3 + w, y - 8, sx, y - 12); ctx.stroke(); }
        break;
      }
      case 'heart': {
        const x = it.x + 9, y = it.y + 4 + bob;
        ctx.fillStyle = '#ff5a6e'; ctx.strokeStyle = '#8a1e2a'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.bezierCurveTo(x - 12, y + 3, x - 7, y - 6, x, y); ctx.bezierCurveTo(x + 7, y - 6, x + 12, y + 3, x, y + 12); ctx.fill(); ctx.stroke();
        ell(ctx, x - 4, y + 1, 2, 1.4, 'rgba(255,255,255,.6)'); break;
      }
      case 'cactus': { // thorn bush: spiky bramble, keep away
        const x = it.dx + 15, y = it.dy + 30;
        ctx.fillStyle = '#e8e0c8';
        for (let i = 0; i < 11; i++) {
          const a = Math.PI + i / 10 * Math.PI, r = 15;
          const px = x + Math.cos(a) * r, py = y - 11 + Math.sin(a) * r * 1.05;
          ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * 6, py + Math.sin(a) * 6); ctx.lineTo(px + Math.cos(a + 1.4) * 3, py + Math.sin(a + 1.4) * 3); ctx.lineTo(px + Math.cos(a - 1.4) * 3, py + Math.sin(a - 1.4) * 3); ctx.fill();
        }
        ell(ctx, x - 6, y - 8, 9, 8, '#3d6e2e', '#22401a', 1.3);
        ell(ctx, x + 6, y - 9, 9, 9, '#3d6e2e', '#22401a', 1.3);
        ell(ctx, x, y - 16, 9, 9, '#477d36', '#22401a', 1.3);
        ctx.strokeStyle = '#7a2a3a'; ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.moveTo(x - 10, y - 6); ctx.quadraticCurveTo(x - 2, y - 18, x + 9, y - 12); ctx.moveTo(x - 4, y - 20); ctx.lineTo(x + 3, y - 5); ctx.stroke();
        ell(ctx, x - 5, y - 14, 1.8, 1.8, '#d8323a'); ell(ctx, x + 6, y - 6, 1.8, 1.8, '#d8323a'); ell(ctx, x + 2, y - 19, 1.6, 1.6, '#d8323a');
        break;
      }
      case 'spring': {
        const x = it.x, sq = it.sq > 0 ? Math.sin(it.sq / 12 * Math.PI) * 5 : 0, y = it.y + sq;
        ctx.fillStyle = '#5a4a40'; ctx.fillRect(x, it.y + 11, 26, 3);
        ctx.strokeStyle = '#c0c8d0'; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i <= 4; i++) ctx.lineTo(x + (i % 2 ? 19 : 7), y + 4 + i * ((it.y + 11 - y - 4) / 4));
        ctx.stroke();
        rr(ctx, x, y, 26, 5, 2); ctx.fillStyle = '#e0453a'; ctx.fill(); ctx.strokeStyle = '#7a1e18'; ctx.lineWidth = 1; ctx.stroke();
        break;
      }
      case 'check': {
        const x = it.x + 4, base = it.y + it.h;
        ctx.fillStyle = '#6b4a2e'; ctx.fillRect(x, it.y, 4, it.h);
        const wave = Math.sin(frame * 0.15) * 2;
        ctx.fillStyle = it.on ? '#4fc46a' : '#c9b9a5';
        ctx.beginPath(); ctx.moveTo(x + 4, it.y + 2); ctx.quadraticCurveTo(x + 14, it.y + 4 + wave, x + 22, it.y + 8); ctx.lineTo(x + 4, it.y + 16); ctx.fill();
        if (it.on) { ctx.fillStyle = '#fff'; ctx.fillRect(x + 8, it.y + 6, 5, 5); }
        ell(ctx, x + 2, base - 1, 7, 2.5, 'rgba(80,40,10,.25)');
        break;
      }
      case 'mailbox': {
        // tea house stall: the finish line
        const x = it.x, y = it.y, locked = bosses.some(b => !b.dead), cx = x + 17;
        ctx.fillStyle = '#6b4a2e'; ctx.fillRect(x - 4, y + 6, 4, 38); ctx.fillRect(x + 34, y + 6, 4, 38);
        rr(ctx, x - 6, y + 28, 46, 16, 2); ctx.fillStyle = '#9c6b3c'; ctx.fill(); ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.fillStyle = '#7a4c27'; ctx.fillRect(x - 6, y + 34, 46, 2);
        // roof
        ctx.fillStyle = '#b8402e'; ctx.strokeStyle = '#6a2018'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x - 14, y + 8); ctx.quadraticCurveTo(cx, y - 18, x + 48, y + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e8c66a'; for (let i = 0; i < 5; i++) ctx.fillRect(x - 10 + i * 11, y + 6, 6, 3);
        text('TEA', cx, y - 1, 8, '#fff6d6', 'center', 900, null);
        // teapot on the counter
        ell(ctx, cx, y + 21, 8, 7, '#3f8a5a', '#1f4a30', 1.3);
        ctx.strokeStyle = '#1f4a30'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(cx + 7, y + 22); ctx.lineTo(cx + 13, y + 16); ctx.stroke();
        ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx - 8, y + 21, 4, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
        ell(ctx, cx, y + 14, 4, 1.6, '#2f6e48'); ell(ctx, cx, y + 12.5, 1.5, 1.5, '#ffd24a');
        cupShape(x + 2, y + 25, 0.42, false); cupShape(x + 31, y + 25, 0.42, false);
        if (!locked) {
          const st = clearT > 0 ? 1.6 : 1;
          ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5;
          for (let i = 0; i < 2; i++) { const sx = cx + 13 + i * 3, w = Math.sin(frame * 0.1 + i * 2) * 2.5; ctx.beginPath(); ctx.moveTo(sx, y + 14); ctx.quadraticCurveTo(sx + 4 + w, y + 9 - 3 * st, sx + w, y + 2 - 6 * st); ctx.stroke(); }
        } else { ctx.fillStyle = '#f0c040'; rr(ctx, cx - 6, y + 30, 12, 9, 2); ctx.fill(); ctx.strokeStyle = '#f0c040'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, y + 30, 4, Math.PI, 0); ctx.stroke(); }
        break;
      }
      case 'bell': { // temple bell in a little wooden frame, with a countdown ring while it sounds
        const x = it.x, y = it.y, cx = x + 12;
        ctx.fillStyle = '#5a3a20'; ctx.fillRect(x - 3, y + 2, 4, 40); ctx.fillRect(x + 23, y + 2, 4, 40);
        ctx.fillStyle = '#8a2a20'; rr(ctx, x - 7, y - 2, 38, 6, 2); ctx.fill();
        const sw = it.swing > 0 ? Math.sin(it.swing * 0.5) * (it.swing / 50) * 0.5 : 0;
        ctx.save(); ctx.translate(cx, y + 4); ctx.rotate(sw);
        ctx.strokeStyle = '#3a2418'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 5); ctx.stroke();
        ctx.fillStyle = '#c99a3a'; ctx.strokeStyle = '#6a4a10'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(-5, 6); ctx.quadraticCurveTo(-6, 18, -10, 22); ctx.lineTo(10, 22); ctx.quadraticCurveTo(6, 18, 5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e8c060'; ctx.fillRect(-7, 15, 14, 2);
        ell(ctx, 0, 23, 2.4, 2.4, '#6a4a10');
        ctx.restore();
        if (it.timer > 0) {
          ctx.strokeStyle = it.timer < 120 ? '#ff8a5c' : '#ffe27a'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cx, y - 14, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (it.timer / it.dur)); ctx.stroke();
        } else { ell(ctx, cx, y - 14, 7, 7, null, 'rgba(255,255,255,.35)', 2); }
        break;
      }
      case 'icicle': {
        if (it.st === 'gone') break;
        const jig = it.st === 'shake' ? (Math.random() - 0.5) * 2.5 : 0;
        ctx.fillStyle = '#cfeefe'; ctx.strokeStyle = '#7ab0d0'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(it.x + jig, it.y); ctx.lineTo(it.x + 12 + jig, it.y); ctx.lineTo(it.x + 6 + jig, it.y + 24); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(it.x + 3 + jig, it.y + 2, 2, 10);
        break;
      }
      case 'key': {
        const x = it.x + 9, y = it.y + 9 + bob;
        const gl = ctx.createRadialGradient(x, y, 2, x, y, 18);
        gl.addColorStop(0, 'rgba(255,225,120,.75)'); gl.addColorStop(1, 'rgba(255,225,120,0)');
        ctx.fillStyle = gl; ctx.fillRect(x - 18, y - 18, 36, 36);
        keyShape(x, y, 1.1, Math.sin(frame * 0.05) * 0.3 - 0.4);
        break;
      }
      case 'sign': {
        const x = it.x, y = it.y;
        ctx.fillStyle = '#6b4a2e'; ctx.fillRect(x + 11, y + 8, 4, 14);
        rr(ctx, x, y, 26, 12, 2); ctx.fillStyle = '#c48b52'; ctx.fill(); ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 1.2; ctx.stroke();
        text('!', x + 13, y + 6.5, 10, '#5a3a20', 'center', 900, null);
        break;
      }
    }
  }
  function keyShape(x, y, s, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s);
    ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 1.2; ctx.fillStyle = '#ffd24a';
    ctx.beginPath(); ctx.arc(-5, 0, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ell(ctx, -5, 0, 2, 2, '#8a5a10');
    ctx.fillStyle = '#ffd24a'; ctx.fillRect(0, -1.5, 11, 3); ctx.strokeRect(0, -1.5, 11, 3);
    ctx.fillRect(7, 1.5, 2, 3.5); ctx.fillRect(10, 1.5, 2, 2.5);
    ctx.restore();
  }
  function drawMover(m) {
    const th = lvl.theme, x = m.x, y = m.y;
    if (m.kind === 'v') { // wooden lift on ropes
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x + 6, y); ctx.lineTo(x + 6, 0); ctx.moveTo(x + 58, y); ctx.lineTo(x + 58, 0); ctx.stroke();
      rr(ctx, x, y, m.w, m.h, 2); ctx.fillStyle = '#9a6a40'; ctx.fill(); ctx.strokeStyle = '#4a3020'; ctx.stroke();
      ctx.fillStyle = '#6a4428'; for (let i = 1; i < 4; i++) ctx.fillRect(x + i * 16, y, 1.5, m.h);
      return;
    }
    if (th === 'lake') { // painted doonga boat
      ctx.fillStyle = '#2f6fd6'; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + m.w + 6, y); ctx.quadraticCurveTo(x + m.w, y + 14, x + m.w / 2, y + 14); ctx.quadraticCurveTo(x, y + 14, x - 6, y); ctx.fill();
      ctx.fillStyle = '#f0c030'; ctx.fillRect(x, y + 3, m.w, 2); ctx.fillStyle = '#d8323a'; ctx.fillRect(x + 4, y + 7, m.w - 8, 2);
      ctx.fillStyle = '#8a5a30'; ctx.fillRect(x + 4, y - 1, m.w - 8, 3);
    } else if (th === 'jungle') { // floating log
      rr(ctx, x, y, m.w, m.h + 2, 6); ctx.fillStyle = '#6a4a2a'; ctx.fill(); ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 1.2; ctx.stroke();
      ell(ctx, x + m.w - 4, y + 7, 4, 6, '#b88a5a', '#3a2614', 1); ell(ctx, x + m.w - 4, y + 7, 1.6, 2.6, '#8a5a30');
      ctx.strokeStyle = '#4a3218'; ctx.beginPath(); ctx.moveTo(x + 8, y + 4); ctx.lineTo(x + 40, y + 4); ctx.moveTo(x + 14, y + 9); ctx.lineTo(x + 50, y + 9); ctx.stroke();
    } else { // ice floe
      rr(ctx, x, y, m.w, m.h + 2, 3); ctx.fillStyle = '#d8f0fc'; ctx.fill(); ctx.strokeStyle = '#7ab0d0'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 3, y + 1, m.w - 6, 3);
    }
  }
  function drawRhino(r) {
    const cx = r.x + r.w / 2, by = r.y + r.h, step = r.pause > 0 ? 0 : Math.sin(r.t * 0.25) * 3;
    ctx.save(); ctx.translate(cx, by); ctx.scale(r.dir, 1);
    ctx.fillStyle = '#6e6a72';
    for (const [lx, ph] of [[-18, step], [-8, -step], [10, step], [20, -step]]) { rr(ctx, lx - 4 + ph * 0.5, -12, 8, 12, 2); ctx.fill(); }
    ell(ctx, -2, -20, 26, 14, '#8a8690', '#4a4650', 1.5);
    ctx.strokeStyle = '#6e6a72'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(-8, -20, 12, -1.2, 1.2); ctx.stroke(); ctx.beginPath(); ctx.arc(8, -22, 10, -1.3, 1.1); ctx.stroke();
    ell(ctx, 26, -18, 10, 8, '#8a8690', '#4a4650', 1.4);
    ctx.fillStyle = '#e8e0d0'; ctx.beginPath(); ctx.moveTo(30, -24); ctx.lineTo(36, -38); ctx.lineTo(36, -22); ctx.fill();
    ctx.beginPath(); ctx.moveTo(26, -25); ctx.lineTo(29, -31); ctx.lineTo(30, -25); ctx.fill();
    ell(ctx, 20, -27, 2.5, 4, '#7a7680'); ell(ctx, 25, -21, 1.3, 1.3, '#1a1a1a');
    ctx.strokeStyle = '#4a4650'; ctx.beginPath(); ctx.moveTo(-28, -22); ctx.lineTo(-33, -16); ctx.stroke();
    if (r.pause > 0 && r.pause % 20 < 10) { ell(ctx, 40, -16, 3, 2, 'rgba(255,255,255,.8)'); }
    ctx.restore();
  }
  function drawPuzzle() {
    for (const m of movers) if (m.x + m.w > camX - 60 && m.x < camX + VW + 60) drawMover(m);
    for (const r of rhinos) if (r.x + r.w > camX - 60 && r.x < camX + VW + 60) drawRhino(r);
    for (const pl of plates) {
      const d = pl.down ? 3 : 0;
      if (pl.down) { const gl = ctx.createRadialGradient(pl.x + 15, pl.y + 3, 2, pl.x + 15, pl.y + 3, 24); gl.addColorStop(0, 'rgba(140,255,170,.55)'); gl.addColorStop(1, 'rgba(140,255,170,0)'); ctx.fillStyle = gl; ctx.fillRect(pl.x - 10, pl.y - 20, 50, 30); }
      rr(ctx, pl.x + 1, pl.y + d, pl.w - 2, pl.h - d + 1, 2); ctx.fillStyle = pl.down ? '#7fd89a' : '#9aa0b4'; ctx.fill();
      ctx.strokeStyle = '#3a3f50'; ctx.lineWidth = 1.2; ctx.stroke();
      ell(ctx, pl.x + 15, pl.y + d + 3, 3, 1.4, pl.down ? '#e8fff0' : '#6a7088');
    }
    for (const g of gates) {
      const sy = -g.h * g.open; // door slides up into the stone above
      ctx.save(); ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.h); ctx.clip(); ctx.translate(0, sy);
      if (g.kind === 'lock') {
        ctx.fillStyle = '#6a4224'; ctx.fillRect(g.x + 2, g.y, g.w - 4, g.h);
        ctx.fillStyle = '#7e5230'; for (let i = 0; i < 3; i++) ctx.fillRect(g.x + 4 + i * 8, g.y, 6, g.h);
        ctx.fillStyle = '#3a3a44'; ctx.fillRect(g.x + 2, g.y + 14, g.w - 4, 5); ctx.fillRect(g.x + 2, g.y + g.h - 20, g.w - 4, 5);
        ell(ctx, g.x + 15, g.y + 50, 6, 7, '#d8a830', '#6a4a10', 1.2);
        ctx.fillStyle = '#2a1a10'; ell(ctx, g.x + 15, g.y + 48, 1.8, 1.8, '#2a1a10'); ctx.fillRect(g.x + 14, g.y + 49, 2, 5);
      } else {
        for (let i = 0; i < 4; i++) {
          const bx = g.x + 3 + i * 7;
          ctx.fillStyle = '#c9b45a'; ctx.fillRect(bx, g.y, 5, g.h);
          ctx.fillStyle = '#8f7d34'; for (let n = 1; n < 4; n++) ctx.fillRect(bx, g.y + n * 22, 5, 2);
        }
        ctx.fillStyle = '#6b5a2a'; ctx.fillRect(g.x, g.y + 18, g.w, 4); ctx.fillRect(g.x, g.y + g.h - 24, g.w, 4);
      }
      ctx.restore();
      if (g.kind === 'plate' && g.open < 0.05 && Math.abs(player.x - g.x) < 200) {
        ell(ctx, g.x + 15, g.y - 8, 3, 3, gateWanted(g.id) ? '#7fd89a' : '#e0453a');
      }
    }
    for (const b of boulders) {
      if (b.x + b.w < camX - 40 || b.x > camX + VW + 40) continue;
      const cx = b.x + 14, cy = b.y + 14;
      ell(ctx, cx, b.y + 28, 13, 2.5, 'rgba(0,0,0,.25)');
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(b.ang);
      ell(ctx, 0, 0, 14, 14, '#8f8c96', '#34323c', 1.8);
      ell(ctx, 3, 4, 9, 8, '#7d7a86');
      ell(ctx, -4, -5, 6, 4, 'rgba(255,255,255,.22)');
      ctx.strokeStyle = '#4a4752'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(-9, 3); ctx.lineTo(-3, 1); ctx.lineTo(1, 7); ctx.moveTo(4, -10); ctx.lineTo(6, -4); ctx.stroke();
      ell(ctx, 8, -8, 4, 2.6, '#5f9a5a');
      ctx.restore();
    }
  }
  function drawSignBubble(it) {
    const msg = isTouch ? it.text.replace('arrows or A/D', 'the arrow pads').replace('Space or JUMP', 'JUMP').replace('Shift or ROLL', 'ROLL') : it.text;
    ctx.font = '700 12px system-ui, sans-serif';
    // wrap to lines no wider than 280px so long hints stay inside the bubble
    const lines = [];
    let cur = '';
    for (const word of msg.split(' ')) {
      const t = cur ? cur + ' ' + word : word;
      if (ctx.measureText(t).width > 280 && cur) { lines.push(cur); cur = word; } else cur = t;
    }
    lines.push(cur);
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 22, h = lines.length * 16 + 12;
    const bx = Math.max(camX + 6, Math.min(camX + VW - w - 6, it.x + 13 - w / 2)), by = it.y - 16 - h;
    rr(ctx, bx, by, w, h, 8); ctx.fillStyle = 'rgba(255,250,236,.95)'; ctx.fill(); ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 1.5; ctx.stroke();
    lines.forEach((l, i) => text(l, bx + w / 2, by + 14 + i * 16, 12, '#4a2a14', 'center', 700, null));
  }

  /* ---------- HUD ---------- */
  function heartIcon(x, y, s, full) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = full ? '#ff5a6e' : 'rgba(60,30,20,.45)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.bezierCurveTo(-9, 1, -5, -6, 0, -2); ctx.bezierCurveTo(5, -6, 9, 1, 0, 8); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function drawHUD() {
    for (let i = 0; i < 3; i++) heartIcon(20 + i * 22, 20, 1.15, player.hp > i);
    if (gates.some(g => g.kind === 'lock')) {
      rr(ctx, 128, 10, 22, 20, 5); ctx.fillStyle = hasKey ? 'rgba(122,74,30,.85)' : 'rgba(30,40,60,.4)'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      if (hasKey) keyShape(139, 20, 0.75, -0.5); else { ctx.globalAlpha = 0.35; keyShape(139, 20, 0.75, -0.5); ctx.globalAlpha = 1; }
    }
    // lives
    ell(ctx, 87, 13, 3, 3.4, '#fff4e6', '#fff', 1.2); ell(ctx, 97, 13, 3, 3.4, '#fff4e6', '#fff', 1.2); // red panda head for lives
    ell(ctx, 92, 20, 8, 7.5, '#c8501e', '#fff', 1.6); ell(ctx, 92, 23, 4.5, 3, '#fff4e6'); ell(ctx, 89, 18.5, 1.2, 1.4, '#2a1610'); ell(ctx, 95, 18.5, 1.2, 1.4, '#2a1610'); ell(ctx, 92, 22, 1.2, 0.9, '#2a1610');
    text('x' + lives, 104, 21, 14, '#fff', 'left');
    // letters
    const lx = VW / 2 - 46;
    teaSprig(lx + 7, 18, 1.1);
    text(`${letters}/${lettersTotal}`, lx + 20, 19, 14, '#fff', 'left');
    // stamps
    const rx = VW - 130;
    text(String(score).padStart(6, '0'), rx - 10, 19, 14, '#fff6c8', 'right');
    for (let i = 0; i < 3; i++) {
      const got = stampsGot.includes(i);
      rr(ctx, rx + i * 22, 10, 18, 18, 3); ctx.fillStyle = got ? '#7a4a1e' : 'rgba(30,50,20,.35)'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      if (got) cupShape(rx + i * 22 + 8.5, 19, 0.62, true);
    }
    // wind warning: shown while you are in a gust zone and a gust is blowing or about to
    for (const z of lvl.wind) {
      const px = player.x + player.w / 2; if (px < z.x0 * TILE || px > z.x1 * TILE) continue;
      const ph = windPhase(z), soon = ph > z.period - 60;
      if (ph < z.on || soon) {
        ctx.globalAlpha = soon ? 0.5 + 0.5 * Math.sin(frame * 0.4) : 1;
        text(z.force < 0 ? '<<<  GUST  <<<' : '>>>  GUST  >>>', VW / 2, 82, 16, '#e8f6ff', 'center', 900, '#1a3a6a');
        ctx.globalAlpha = 1;
      }
    }
    const hb = bosses.find(b => !b.dead && player.x > b.minX - 6 * TILE && player.x < b.maxX + b.w + 6 * TILE);
    if (hb) {
      text(hb.name, VW / 2, 46, 13, '#ffd0c0');
      for (let i = 0; i < hb.maxHp; i++) { rr(ctx, VW / 2 - hb.maxHp * 11.5 + i * 23, 56, 20, 6, 3); ctx.fillStyle = hb.hp > i ? '#e0453a' : 'rgba(0,0,0,.3)'; ctx.fill(); }
    }
    if (banner > 0) {
      const a = Math.min(1, banner / 30);
      ctx.globalAlpha = a;
      text(`Level ${levelIdx + 1}`, VW / 2, VH / 2 - 40, 16, '#fff6c8');
      text(lvl.name, VW / 2, VH / 2 - 14, 30, '#fff');
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- menus ---------- */
  function button(label, x, y, w, h, action, opts = {}) {
    const idx = uiButtons.filter(b => !b.disabled).length;
    const b = { x, y, w, h, action, disabled: !!opts.disabled };
    uiButtons.push(b);
    const sel = !b.disabled && idx === uiSel;
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = b.disabled ? 'rgba(80,50,30,.55)' : sel ? '#ffd24a' : '#fff3dc'; ctx.fill();
    ctx.lineWidth = sel ? 3.5 : 2; ctx.strokeStyle = sel ? '#fff' : '#7a4c27'; ctx.stroke();
    let fs = opts.size || 16; ctx.font = `900 ${fs}px system-ui, sans-serif`; while (fs > 8 && ctx.measureText(label).width > w - 8) { fs -= 0.5; ctx.font = `900 ${fs}px system-ui, sans-serif`; }
    text(label, x + w / 2, y + h / 2 + (opts.sub ? -7 : 1), fs, b.disabled ? '#c9b49a' : '#5a3216', 'center', 900, null);
    if (opts.sub) { let ss = 11; ctx.font = `700 ${ss}px system-ui, sans-serif`; while (ss > 7 && ctx.measureText(opts.sub).width > w - 6) { ss -= 0.5; ctx.font = `700 ${ss}px system-ui, sans-serif`; } text(opts.sub, x + w / 2, y + h / 2 + 12, ss, b.disabled ? '#a8907a' : '#8a5a2e', 'center', 700, null); }
  }
  function panel(x, y, w, h) {
    rr(ctx, x, y, w, h, 16); ctx.fillStyle = 'rgba(26,48,24,.86)'; ctx.fill(); ctx.strokeStyle = 'rgba(210,240,180,.6)'; ctx.lineWidth = 2; ctx.stroke();
  }

  function drawTitle() {
    camX = frame * 0.6; levelIdx = 0;
    drawBackground();
    ctx.save(); ctx.translate(-((camX) % TILE), 0);
    for (let x = 0; x <= Math.ceil(VW / TILE) + 1; x++) {
      const v = (x + Math.floor(camX / TILE)) % 3;
      ctx.drawImage(tileImg('st' + v, g => sandTop(g, v)), x * TILE, 300, TILE + 0.6, TILE + 0.6);
      ctx.drawImage(tileImg('sf' + v, g => sandFill(g, v)), x * TILE, 330, TILE + 0.6, TILE + 0.6);
    }
    ctx.restore();
    // Habrey running then rolling
    const phase = (frame % 240) < 140;
    drawHabrey(VW * 0.18, phase ? 274 : 278, 22, phase ? 26 : 22, 1, !phase, frame * 0.3, frame * 0.35, false);
    drawCrow(VW * 0.8, 70 + Math.sin(frame * 0.05) * 8, 26, 18, -1, frame, false, false);
    drawCrow(VW * 0.68, 110 + Math.sin(frame * 0.06 + 1) * 8, 26, 18, -1, frame + 7, false, false);

    ctx.save(); ctx.translate(VW / 2, 70); ctx.rotate(-0.03);
    text('TEA ROLL', 3, 4, 56, 'rgba(30,60,20,.5)', 'center', 900, null);
    text('TEA ROLL', 0, 0, 56, '#f4ffe0', 'center', 900, '#2f5a1e');
    ctx.restore();
    text('The Hill Garden Harvest', VW / 2, 112, 18, '#fff1b8', 'center', 800, '#2f4a1e');
    text('The Crowbar Gang raided the tea harvest. Roll out and gather it back!', VW / 2, 138, 13, '#fff', 'center', 700, '#2f4a1e');

    // level cards in a 3-column grid (2 rows for 6 levels)
    const cols = 5, gap = 6;
    const bw = Math.min(150, (VW - 16 - gap * (cols - 1)) / cols), bh = 46;
    const x0 = VW / 2 - (cols * bw + (cols - 1) * gap) / 2, y0 = 152;
    LEVELS.forEach((L, i) => {
      const n = i + 1, locked = n > save.unlocked, st = (save.stamps[n] || []).filter(Boolean).length;
      const x = x0 + (i % cols) * (bw + gap), y = y0 + Math.floor(i / cols) * (bh + 6);
      button(locked ? 'Locked' : `${n}. ${L.name}`, x, y, bw, bh, () => { lives = 3; startLevel(i, false); },
        { disabled: locked, size: 13, sub: locked ? 'Finish the one before' : `Cups ${st}/3  Best ${save.best[n] || 0}` });
    });
    button(muted ? 'Sound: Off' : 'Sound: On', VW / 2 - 55, 258, 110, 28, toggleMute, { size: 13 });
    text(isTouch ? 'Tip: play in landscape. Add to Home Screen to install.' : 'Arrows/WASD move  -  Space jump  -  Shift roll  -  P pause  -  M mute', VW / 2, 294, 11, '#fff', 'center', 700);
  }

  function drawOverlay() {
    if (state === 'pause') {
      ctx.fillStyle = 'rgba(30,15,8,.5)'; ctx.fillRect(0, 0, VW, VH);
      panel(VW / 2 - 150, 70, 300, 236);
      text('Paused', VW / 2, 103, 28, '#fff3d2');
      button('Resume', VW / 2 - 110, 130, 220, 40, resume);
      button('Restart level', VW / 2 - 110, 178, 220, 38, () => { score = levelStartScore; startLevel(levelIdx, true); }, { size: 14 });
      button(muted ? 'Sound: Off' : 'Sound: On', VW / 2 - 110, 224, 105, 36, toggleMute, { size: 13 });
      button('Quit', VW / 2 + 5, 224, 105, 36, () => { state = 'title'; uiSel = 0; }, { size: 13 });
    } else if (state === 'clear' || state === 'end') {
      ctx.fillStyle = 'rgba(30,15,8,.45)'; ctx.fillRect(0, 0, VW, VH);
      panel(VW / 2 - 170, 50, 340, 260);
      const end = state === 'end';
      text(end ? 'The harvest is home!' : 'Leaves gathered!', VW / 2, 84, 26, '#fff3d2');
      if (end) text('Kaag Raja has flown off, the gang is gone and Everest has its tea house.', VW / 2, 110, 12, '#ffe7a8', 'center', 700);
      text(`Tea leaves  ${letters} / ${lettersTotal}`, VW / 2, 140, 16);
      text(`Golden cups  ${stampsGot.length} / 3`, VW / 2, 164, 16, '#ffd24a');
      text(`Time bonus  ${lvl.timeBonus || 0}`, VW / 2, 188, 16);
      text(`Score  ${score}`, VW / 2, 214, 20, '#fff6c8');
      if (end) {
        button('Title', VW / 2 - 70, 244, 140, 44, () => { state = 'title'; uiSel = 0; });
      } else {
        button('Next level', VW / 2 - 150, 244, 160, 44, () => startLevel(levelIdx + 1, true));
        button('Title', VW / 2 + 20, 244, 130, 44, () => { state = 'title'; uiSel = 0; });
      }
    } else if (state === 'over') {
      ctx.fillStyle = 'rgba(30,15,8,.55)'; ctx.fillRect(0, 0, VW, VH);
      panel(VW / 2 - 160, 90, 320, 180);
      text('Out of lives', VW / 2, 128, 28, '#fff3d2');
      text('The harvest is still out there. Give it another roll.', VW / 2, 160, 12, '#ffe7a8', 'center', 700);
      button('Try again', VW / 2 - 140, 196, 150, 44, () => { lives = 3; score = levelStartScore; startLevel(levelIdx, true); });
      button('Title', VW / 2 + 20, 196, 120, 44, () => { state = 'title'; uiSel = 0; });
    }
  }

  /* ---------- render ---------- */
  function render() {
    uiButtons = [];
    ctx.setTransform(S, 0, 0, S, 0, 0);
    if (state === 'title') { drawTitle(); syncDom(); return; }
    drawBackground();
    ctx.save();
    const sh = shake > 0 ? (Math.random() - 0.5) * shake * 0.6 : 0;
    const cx = Math.round(camX * S) / S;
    ctx.translate(-cx + sh, sh * 0.5);
    drawTiles();
    for (const it of items) if (it.x + it.w > camX - 40 && it.x < camX + VW + 40) drawItem(it);
    if (lvl.dyn) drawPuzzle();
    // wind streaks while a gust blows
    for (const z of lvl.wind) {
      if (windPhase(z) >= z.on || z.x1 * TILE < camX || z.x0 * TILE > camX + VW) continue;
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5;
      const span = (z.x1 - z.x0) * TILE;
      for (let i = 0; i < 26; i++) {
        const sx = z.x0 * TILE + (((i * 137 + levelTime * 9 * Math.sign(z.force)) % span) + span) % span, sy = 30 + (i * 53) % 270;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - Math.sign(z.force) * 26, sy); ctx.stroke();
      }
    }
    for (const e of enemies) {
      if (e.x + e.w < camX - 40 || e.x > camX + VW + 40) continue;
      ctx.save();
      if (!e.alive && e.fall !== undefined) { ctx.translate(e.x + e.w / 2, e.y + e.h / 2); ctx.rotate(e.rot); ctx.scale(1, -1); ctx.translate(-(e.x + e.w / 2), -(e.y + e.h / 2)); }
      if (e.type === 'scorp') drawScorpion(e);
      else if (e.type === 'snake') { if (e.alive) drawSnake(e); }
      else if (e.type === 'crow') drawCrow(e.x, e.y, e.w, e.h, e.face, e.t, false, false);
      else if (e.type === 'yeti' && (e.alive || e.y < VH + 100)) drawYeti(e);
      else if (e.type === 'king' && (e.alive || e.y < VH + 100)) drawCrow(e.x, e.y, e.w, e.h, e.face, e.t * (e.st === 'perch' ? 0.15 : e.st === 'swoop' ? 1.6 : 1), true, e.inv > 0 && (frame >> 2) % 2 === 0, true);
      else if (e.type === 'boss' && (e.alive || e.y < VH + 100)) drawCrow(e.x, e.y, e.w, e.h, e.face, e.t * (e.st === 'ground' ? 0.2 : 1), true, e.inv > 0 && (frame >> 2) % 2 === 0);
      ctx.restore();
    }
    for (const s of shots) { if (s.ice) { ctx.fillStyle = '#d8f0ff'; ctx.strokeStyle = '#6a9ac8'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(s.x + 6, s.y - 2); ctx.lineTo(s.x + 11, s.y + 6); ctx.lineTo(s.x + 6, s.y + 16); ctx.lineTo(s.x + 1, s.y + 6); ctx.closePath(); ctx.fill(); ctx.stroke(); continue; } if (s.snow) ell(ctx, s.x + 6, s.y + 6, 7, 7, '#f4f8ff', '#9ab0d0', 1.4); else ell(ctx, s.x + 6, s.y + 6, 6, 6, '#9b8b7e', '#5a4a40', 1.2); }
    const p = player;
    if (!(p.inv > 0 && !p.dead && (frame >> 2) % 2 === 0)) {
      if (p.dead) { ctx.save(); ctx.translate(p.x + p.w / 2, p.y + p.h / 2); ctx.scale(1, -1); ctx.translate(-(p.x + p.w / 2), -(p.y + p.h / 2)); }
      drawHabrey(p.x, p.y, p.w, p.h, p.face, p.roll, p.rollAng, p.onGround ? p.anim : 1.2, clearT > 0);
      if (p.dead) ctx.restore();
    }
    for (const it of items) if (it.type === 'sign' && it.near) drawSignBubble(it);
    for (const f of fx) {
      ctx.globalAlpha = Math.max(0, f.life / f.max);
      if (f.text) text(f.text, f.x, f.y, 13, f.c);
      else { ctx.fillStyle = f.c; ctx.fillRect(f.x - f.s / 2, f.y - f.s / 2, f.s, f.s); }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    drawHUD();
    drawOverlay();
    syncDom();
  }

  function syncDom() {
    const playing = state === 'play';
    pauseBtn.classList.toggle('show', playing);
    touchUI.hidden = !(isTouch && playing);
  }

  /* ---------- loop ---------- */
  let last = performance.now(), acc = 0;
  const STEP = 1000 / 60;
  function loop(now) {
    if (!canvas.width || canvas.width !== Math.round(VW * scale * dpr)) resize();
    acc += Math.min(100, now - last); last = now;
    while (acc >= STEP) { update(); acc -= STEP; }
    render();
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  // test hook: lets automated checks read state without affecting play
  window.__tea = { draw() { render(); }, step(n) { for (let i = 0; i < n; i++) update(); }, key(k, v) { setKey(k, v); }, get state() { return state; }, get player() { return player; }, get level() { return levelIdx; }, get score() { return score; }, get boss() { return boss; }, get lvl() { return lvl; }, get boulders() { return boulders; }, get plates() { return plates; }, get gates() { return gates; }, get movers() { return movers; }, get levelTime() { return levelTime; }, get rhinos() { return rhinos; }, get bosses() { return bosses; }, get items() { return items; }, get lives() { return lives; }, LEVELS, buildLevel, start: i => { lives = 3; startLevel(i, false); } };
})();
