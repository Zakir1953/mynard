'use strict';
// MyNard для iPhone: доска, кубики, ход партии, окна — перенос NardGameView.kt и Dice3D.kt (Android).
// Вся отрисовка — на canvas в виртуальных координатах 1000 x 460, как на Android.

const L_ = () => Lang.current;
Object.defineProperty(window, 'L', { get: L_ });

// ---------------------------------------------------------------- хранение (как SharedPreferences "mynard")
const prefs = {
  get(k, def = null) { const v = localStorage.getItem('mynard.' + k); return v === null ? def : v; },
  getInt(k, def) { const v = localStorage.getItem('mynard.' + k); return v === null ? def : parseInt(v, 10); },
  set(k, v) { localStorage.setItem('mynard.' + k, String(v)); },
  remove(k) { localStorage.removeItem('mynard.' + k); },
  has(k) { return localStorage.getItem('mynard.' + k) !== null; },
};

// ---------------------------------------------------------------- цвета и рисование
const Palette = {
  background: 0xFF211710, shadow: 0xAA130D09, woodDark: 0xFF57341E, wood: 0xFF95633B, woodLight: 0xFFD4A46A,
  board: 0xFF936B4B, boardLight: 0xFFB88B62, pointLight: 0xFFE5C99A, ink: 0xFF281C16, gold: 0xFFE5B873,
  orange: 0xFFC87943, orangeLight: 0xFFE8A66C, muted: 0xFFC9AE8B, green: 0xFF64D6B0,
};
function C(n) {
  const a = Math.floor(n / 0x1000000) & 255;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${(a / 255).toFixed(3)})`;
}
function lighten(n) {
  const a = Math.floor(n / 0x1000000) & 255;
  const r = Math.min(255, Math.floor(((n >> 16) & 255) * 1.12));
  const g = Math.min(255, Math.floor(((n >> 8) & 255) * 1.12));
  const b = Math.min(255, Math.floor((n & 255) * 1.12));
  return a * 0x1000000 + r * 65536 + g * 256 + b;
}
const FONT = '-apple-system, "Helvetica Neue", Roboto, Arial, sans-serif';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

function rrPath(l, t, r, b, rad) {
  rad = Math.min(rad, (r - l) / 2, (b - t) / 2);
  ctx.beginPath();
  ctx.moveTo(l + rad, t);
  ctx.arcTo(r, t, r, b, rad);
  ctx.arcTo(r, b, l, b, rad);
  ctx.arcTo(l, b, l, t, rad);
  ctx.arcTo(l, t, r, t, rad);
  ctx.closePath();
}
function roundedRect(l, t, r, b, rad, color) { rrPath(l, t, r, b, rad); ctx.fillStyle = C(color); ctx.fill(); }
function roundedRectGradient(l, t, r, b, rad, top, bottom) {
  const g = ctx.createLinearGradient(l, t, l, b);
  g.addColorStop(0, C(top)); g.addColorStop(1, C(bottom));
  rrPath(l, t, r, b, rad); ctx.fillStyle = g; ctx.fill();
}
function strokeRR(l, t, r, b, rad, color, width) { rrPath(l, t, r, b, rad); setStroke(color, width); ctx.stroke(); }
function setStroke(color, width) { ctx.strokeStyle = C(color); ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
function line(x1, y1, x2, y2, color, width) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); setStroke(color, width); ctx.stroke(); }
function setFont(size, bold) { ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; }
function drawText(text, x, y, size, color, bold = false, align = 'left') {
  setFont(size, bold); ctx.fillStyle = C(color); ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y); ctx.textAlign = 'left';
}
/** Жирный текст по центру: если не помещается в maxWidth, шрифт уменьшается. */
function drawFitText(text, x, y, size, maxWidth, color) {
  setFont(size, true);
  const w = ctx.measureText(text).width;
  drawText(text, x, y, w > maxWidth ? size * maxWidth / w : size, color, true, 'center');
}
function measure(text, size, bold) { setFont(size, bold); return ctx.measureText(text).width; }

// ---------------------------------------------------------------- 3D-кубики (Dice3D.kt)
const Mat3 = {
  mul(a, b) { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k = 0; k < 3; k++) s += a[i * 3 + k] * b[k * 3 + j]; r[i * 3 + j] = s; } return r; },
  I: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; },
};
const tx = (m, x, y, z) => m[0] * x + m[1] * y + m[2] * z;
const ty = (m, x, y, z) => m[3] * x + m[4] * y + m[5] * z;
const tz = (m, x, y, z) => m[6] * x + m[7] * y + m[8] * z;

function faceRotation(v) {
  switch (v) {
    case 1: return Mat3.I;
    case 6: return Mat3.rotX(Math.PI);
    case 2: return Mat3.rotY(-Math.PI / 2);
    case 5: return Mat3.rotY(Math.PI / 2);
    case 3: return Mat3.rotX(Math.PI / 2);
    default: return Mat3.rotX(-Math.PI / 2);
  }
}

class Die3D {
  constructor() { this.value = 1; this.x = 0; this.y = 0; this.height = 0; this.rotation = Mat3.I; this.contacts = [400]; this.totalMs = 1000; }
  prepareThrow(value, fromX, fromY, toX, toY, contactsMs, totalMs) {
    this.value = value;
    this.startX = fromX; this.startY = fromY; this.endX = toX; this.endY = toY;
    this.roll = (2.5 + Math.random() * 1.5) * 2 * Math.PI;
    this.spin = (0.5 + Math.random()) * Math.PI * (Math.random() < 0.5 ? 1 : -1);
    this.yaw = (Math.random() - 0.5) * 0.7;
    this.wobble = 0.5 + Math.random() * 0.4;
    this.contacts = contactsMs;
    this.totalMs = totalMs;
    this.update(0);
  }
  heightAt(ms) {
    const c = this.contacts, c0 = c[0];
    if (ms < c0) { const u = ms / c0; return 1 - u * u; }
    for (let i = 0; i < c.length - 1; i++) {
      const a = c[i], b = c[i + 1];
      if (ms < b) {
        const g = (b - a) / 1000, u = (ms - a) / (b - a);
        const peak = 2 / Math.pow(c0 / 1000, 2) * Math.pow(g / 2, 2) / 2;
        return peak * 4 * u * (1 - u);
      }
    }
    return 0;
  }
  update(ms) {
    const t = Math.min(1, Math.max(0, ms / this.totalMs));
    const e = 1 - Math.pow(1 - t, 3), k = 1 - e;
    this.x = this.startX + (this.endX - this.startX) * e;
    this.y = this.startY + (this.endY - this.startY) * e;
    this.height = this.heightAt(ms);
    this.rotation = Mat3.mul(Mat3.mul(Mat3.mul(Mat3.rotZ(this.yaw + this.spin * k), Mat3.rotY(this.roll * k)),
      Mat3.rotX(this.wobble * k * Math.sin(t * 14))), faceRotation(this.value));
  }
}

const DiceRenderer = (() => {
  const faces = [
    [1, 0, 0, 1, 1, 0, 0, 0, 1, 0], [6, 0, 0, -1, 1, 0, 0, 0, -1, 0], [2, 1, 0, 0, 0, 0, -1, 0, 1, 0],
    [5, -1, 0, 0, 0, 0, 1, 0, 1, 0], [3, 0, 1, 0, 1, 0, 0, 0, 0, -1], [4, 0, -1, 0, 1, 0, 0, 0, 0, 1],
  ].map(([value, nx, ny, nz, ux, uy, uz, vx, vy, vz]) => ({ value, nx, ny, nz, ux, uy, uz, vx, vy, vz }));
  const pips = {
    1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  const tilt = Mat3.mul(Mat3.rotX(0.3), Mat3.rotY(-0.25));
  const light = (() => { const l = [-0.45, -0.55, 0.75]; const n = Math.hypot(...l); return l.map((v) => v / n); })();
  const project = (v, z, half, center) => center + v * half * (1 / (1 - z * 0.07));
  const rgba = (a, r, g, b) => `rgba(${Math.max(0, Math.min(255, r | 0))},${Math.max(0, Math.min(255, g | 0))},${Math.max(0, Math.min(255, b | 0))},${Math.max(0, Math.min(1, a))})`;

  /** Многоугольник со скруглёнными углами (как CornerPathEffect). */
  function roundedPoly(pts, radius) {
    // У каждого угла точки касания дуги не дальше половины соседних сторон: на острых углах
    // (грань видна почти с ребра) радиус уменьшается, иначе arcTo рисует выбросы.
    const n = pts.length;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[(i + n - 1) % n], c = pts[i], q = pts[(i + 1) % n];
      const ax = p[0] - c[0], ay = p[1] - c[1], bx = q[0] - c[0], by = q[1] - c[1];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      let r = 0;
      if (la > 1e-6 && lb > 1e-6) {
        const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
        const half = Math.acos(cos) / 2;
        const t = Math.tan(half);
        if (t > 1e-6) r = Math.min(radius, Math.min(la, lb) / 2 * t);
      }
      if (i === 0) ctx.moveTo((p[0] + c[0]) / 2, (p[1] + c[1]) / 2);
      if (r > 0.01) ctx.arcTo(c[0], c[1], q[0], q[1], r); else ctx.lineTo(c[0], c[1]);
    }
    ctx.closePath();
  }

  function facePts(r, f, inset, half, cx, cy) {
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const x = f.nx + (f.ux * a + f.vx * b) * inset, y = f.ny + (f.uy * a + f.vy * b) * inset, z = f.nz + (f.uz * a + f.vz * b) * inset;
      return [project(tx(r, x, y, z), tz(r, x, y, z), half, cx), project(ty(r, x, y, z), tz(r, x, y, z), half, cy)];
    });
  }

  function pipPath(r, f, pu, pv, radius, half, cx, cy) {
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = 2 * Math.PI * i / 12;
      const du = pu + Math.cos(a) * radius, dv = pv + Math.sin(a) * radius;
      const x = f.nx * 1.001 + f.ux * du + f.vx * dv, y = f.ny * 1.001 + f.uy * du + f.vy * dv, z = f.nz * 1.001 + f.uz * du + f.vz * dv;
      const px = project(tx(r, x, y, z), tz(r, x, y, z), half, cx), py = project(ty(r, x, y, z), tz(r, x, y, z), half, cy);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function draw(die, size, dimmed) {
    const h = die.height;
    const half = size / 2 * (1 + h * 0.35);
    const cx = die.x, cy = die.y - h * 55;
    const alpha = dimmed ? 0.42 : 1;

    ctx.fillStyle = rgba((95 * (1 - 0.55 * h) * alpha) / 255, 0x13, 0x0D, 0x09);
    const sx = die.x + 5 + h * 16, sy = die.y + 9 + h * 12;
    ctx.beginPath();
    ctx.ellipse(sx, sy + half * 0.075, half * 1.05, half * 0.875, 0, 0, Math.PI * 2);
    ctx.fill();

    const r = Mat3.mul(tilt, die.rotation);
    for (const f of faces) {
      const nz = tz(r, f.nx, f.ny, f.nz);
      if (nz <= 0.02) continue;
      const nxw = tx(r, f.nx, f.ny, f.nz), nyw = ty(r, f.nx, f.ny, f.nz);
      const lambert = Math.max(0, nxw * light[0] + nyw * light[1] + nz * light[2]);
      const bright = 0.55 + 0.45 * lambert;
      ctx.fillStyle = rgba(alpha, 0xB8 * bright, 0xA6 * bright, 0x86 * bright);
      roundedPoly(facePts(r, f, 1, half, cx, cy), half * 0.3);
      ctx.fill();
      ctx.fillStyle = rgba(alpha, 0xF7 * bright, 0xEE * bright, 0xDC * bright);
      roundedPoly(facePts(r, f, 0.86, half, cx, cy), half * 0.24);
      ctx.fill();
      const pipShade = 0.75 + 0.25 * bright;
      ctx.fillStyle = rgba(alpha, 0x28 * pipShade, 0x1C * pipShade, 0x16 * pipShade);
      for (const [pu, pv] of pips[f.value]) { pipPath(r, f, pu * 0.5, pv * 0.5, 0.17, half, cx, cy); ctx.fill(); }
    }
  }
  return { draw };
})();

// ---------------------------------------------------------------- таймеры и анимации
const timers = new Set();
function postDelayed(fn, ms) { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); }
function removeCallbacks() { for (const id of timers) clearTimeout(id); timers.clear(); }
const linear = (t) => t;
const decelerate = (f) => (t) => 1 - Math.pow(1 - t, 2 * f);
// Идущие анимации: если кадры перестали приходить, сторож (watchdog) доводит анимацию до конца.
const activeAnimations = new Set();
function animate(duration, interp, onUpdate, onEnd) {
  const start = performance.now();
  const a = {
    start, duration, cancelled: false, done: false,
    cancel() { a.cancelled = true; activeAnimations.delete(a); },
    finish() {
      if (a.done || a.cancelled) return;
      a.done = true;
      activeAnimations.delete(a);
      onUpdate(interp(1));
      if (onEnd) onEnd();
    },
  };
  activeAnimations.add(a);
  function step(now) {
    if (a.cancelled || a.done) return;
    const f = Math.min(1, Math.max(0, (performance.now() - start) / duration));
    if (f < 1) { onUpdate(interp(f)); requestAnimationFrame(step); } else a.finish();
  }
  requestAnimationFrame(step);
  return a;
}

// ---------------------------------------------------------------- геометрия доски (1000 x 460)
const frameLeft = 20, frameTop = 18, frameRight = 920, frameBottom = 442;
const centerX = 470, midY = (frameTop + frameBottom) / 2;
const barWidth = 28, gap = 12;
const boardLeft = frameLeft + 15, boardRight = frameRight - 15;
const pointWidth = (boardRight - boardLeft - barWidth - gap) / 12;
const leftPointsStart = boardLeft, rightPointsStart = centerX + barWidth / 2 + gap / 2;
const pointTopBase = frameTop + 50, pointBottomBase = frameBottom - 50, pointDepth = 115;
const checkerRadius = 27, stackSpacing = 12.5, dieSize = 46;
const contains = (r, x, y) => x >= r.l && x <= r.r && y >= r.t && y <= r.b;
const rect = (l, t, r, b) => ({ l, t, r, b });

// ---------------------------------------------------------------- состояние игры
// Человек играет тёмными (игрок 1, голова справа сверху), приложение — светлыми (игрок 0).
const Phase = { OPENING: 'OPENING', PLAYER_ROLL: 'PLAYER_ROLL', ROLLING: 'ROLLING', PLAYER_MOVE: 'PLAYER_MOVE', WAIT: 'WAIT', AI_TURN: 'AI_TURN', GAME_OVER: 'GAME_OVER' };
const human = 1, ai = 0;
const state = new NardState().reset();
let phase = Phase.OPENING;
let currentPlayer = human;
const diceValues = [5, 2];
const dice3d = [new Die3D(), new Die3D()];
let diceVisible = false, diceThrowing = false;
let remaining = [];
let headUsed = 0, headLimit = 1;
const firstTurn = [true, true];
let legal = [];
let status = () => L.whoFirst;
let subStatus = () => '';

let dragFrom = -1, dragX = 0, dragY = 0, dragTargets = [];
let fly = null;
let hiddenPlayer = -1, hiddenPoint = -1;

const AI_DEEP_BUDGET_MS = 5000;
let aiResult = [], aiResultReady = false, aiDiceSettled = false, gameGeneration = 0;
let throwAnimator = null, moveAnimator = null;
let rollBounds = rect(931, 381, 996, 432);
const menuBounds = rect(931, 16, 996, 68);

const wins = [prefs.getInt('wins0', 0), prefs.getInt('wins1', 0)];
let lastWinner = prefs.getInt('lastWinner', -1);

// фоновый расчёт хода приложения
const scriptBase = document.currentScript.src;
let aiWorker = null;
let aiRequestId = 0;
const aiCallbacks = new Map();
let lastAiRequest = null; // последний запрос: при перезапуске расчёта отправляется снова
/** Создаёт (или пересоздаёт) фоновый поток расчёта хода. */
function startAiWorker() {
  if (aiWorker) aiWorker.terminate();
  aiWorker = new Worker(new URL('ai-worker.js', scriptBase));
  aiWorker.onmessage = (e) => { const cb = aiCallbacks.get(e.data.id); aiCallbacks.delete(e.data.id); if (cb) cb(e.data.moves); };
  aiWorker.onerror = (e) => {
    e.preventDefault();
    reportError(`ИИ: ${e.message || 'ошибка расчёта'} (${e.lineno || ''})`);
    restartAiThinking(true);
  };
}
startAiWorker();

/** Расчёт не ответил или упал: поток перезапускается, запрос повторяется (повторно — без глубокого просчёта). */
let aiRestarts = 0;
function restartAiThinking(fast) {
  startAiWorker();
  if (!lastAiRequest || aiResultReady) return;
  aiRestarts++;
  const q = Object.assign({}, lastAiRequest, { deepBudgetMs: fast || aiRestarts > 1 ? 0 : lastAiRequest.deepBudgetMs });
  jlog(`сторож: перезапуск расчёта хода (${aiRestarts})`);
  aiWorker.postMessage(q);
}

// ---------------------------------------------------------------- журнал партии и ошибки
// Журнал (как logcat MyNardGame на Android): ходы в нумерации пользователя — 1 = правый нижний угол,
// низ справа налево 1–12, верх слева направо 13–24 (24 — голова тёмных). Хранится в телефоне.
let journal = [];
try { journal = JSON.parse(prefs.get('journal', '[]')) || []; } catch (e) { journal = []; }
function jlog(line) {
  const t = new Date();
  const hh = String(t.getHours()).padStart(2, '0'), mm = String(t.getMinutes()).padStart(2, '0');
  journal.push(`${hh}:${mm} ${line}`);
  while (journal.length > 80) journal.shift();
  try { prefs.set('journal', JSON.stringify(journal)); } catch (e) { /* хранилище переполнено */ }
}
/** Номер лунки для пользователя (позиция pos игрока player); 24+ — выброс. */
function userPoint(player, pos) { return pos >= 24 ? L.offWord : String(24 - (NardState.pointOf(player, pos) + 12) % 24); }
function movesText(player, moves) { return moves.map((m) => `${userPoint(player, m.from)}→${userPoint(player, m.to)}`).join(' '); }
function positionText() {
  const side = (p) => {
    const parts = [];
    for (let pos = 0; pos < 24; pos++) if (state.c[p][pos] > 0) parts.push(`${userPoint(p, pos)}:${state.c[p][pos]}`);
    return parts.join(' ') + ` (${L.offWord} ${state.off[p]})`;
  };
  return `${L.you}: ${side(human)} | ${L.pcLabel}: ${side(ai)}`;
}
function whoLabel(player) { return player === human ? L.you : online ? opponentLabel() : L.pcLabel; }

let lastErrorShown = 0;
/** Ошибка программы: в журнал и на экран (не чаще раза в 10 с), чтобы её можно было прислать снимком. */
function reportError(text) {
  jlog(`ОШИБКА: ${text}; фаза ${phase}; позиция ${positionText()}`);
  if (Date.now() - lastErrorShown < 10000) return;
  lastErrorShown = Date.now();
  showMessage(L.errorTitle, `${L.errorText}\n${text}\n${phase}, ${diceValues.join('-')}, [${remaining.join(',')}]`);
}
window.addEventListener('error', (e) => {
  reportError(`${e.message || e.error} (${String(e.filename || '').split('/').pop()}:${e.lineno || ''})`);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  if (r instanceof TypeError && online) return; // обрыв сети в сетевой игре показывается отдельно
  reportError(`promise: ${r && r.message ? r.message : r}`);
});

// ---------------------------------------------------------------- экран
let scale = 1, offsetX = 0, offsetY = 0, rotated = false, viewW = 0, viewH = 0;
const insetProbe = document.getElementById('insets');
let drawPending = false;
function invalidate() { if (!drawPending) { drawPending = true; requestAnimationFrame(draw); } }

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  invalidate();
}

function draw() {
  drawPending = false;
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth, h = window.innerHeight;
  const cs = getComputedStyle(insetProbe);
  const iT = parseFloat(cs.paddingTop) || 0, iR = parseFloat(cs.paddingRight) || 0, iB = parseFloat(cs.paddingBottom) || 0, iL = parseFloat(cs.paddingLeft) || 0;
  // В вертикальном положении доска рисуется повёрнутой: телефон нужно держать боком.
  rotated = h > w;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C(Palette.background);
  ctx.fillRect(0, 0, w, h);
  let il, it, ir, ib;
  if (rotated) {
    ctx.translate(w, 0); ctx.rotate(Math.PI / 2);
    viewW = h; viewH = w; il = iT; ir = iB; it = iR; ib = iL;
  } else {
    viewW = w; viewH = h; il = iL; ir = iR; it = iT; ib = iB;
  }
  const aw = viewW - il - ir, ah = viewH - it - ib;
  scale = Math.min(aw / 1000, ah / 460);
  offsetX = il + (aw - 1000 * scale) / 2;
  offsetY = it + (ah - 460 * scale) / 2;
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  drawBoard();
  drawHighlights();
  drawCheckers();
  drawControls();
  drawDice();
  drawMovingChecker();
  drawMessage();
  ctx.restore();
}

/** Экранная точка → координаты доски. */
function toBoard(clientX, clientY) {
  let lx = clientX, ly = clientY;
  if (rotated) { lx = clientY; ly = window.innerWidth - clientX; }
  return [(lx - offsetX) / scale, (ly - offsetY) / scale];
}

// ---------------------------------------------------------------- доска
function drawBoard() {
  const left = frameLeft, top = frameTop, right = frameRight, bottom = frameBottom;
  roundedRect(left + 6, top + 9, right + 6, bottom + 10, 18, Palette.shadow);
  roundedRectGradient(left, top + 5, right, bottom + 5, 18, Palette.woodDark, Palette.woodDark);
  roundedRectGradient(left, top, right, bottom, 18, Palette.woodLight, Palette.wood);
  roundedRectGradient(left + 9, top + 9, right - 9, bottom - 9, 12, Palette.boardLight, Palette.board);
  drawWoodGrain(left + 13, top + 12, right - 13, bottom - 12);

  drawNotchedPlank(leftPointsStart, centerX - barWidth / 2 - gap / 2, top + 12, pointTopBase, pointTopBase, leftPointsStart);
  drawNotchedPlank(centerX + barWidth / 2 + gap / 2, boardRight, top + 12, pointTopBase, pointTopBase, rightPointsStart);
  drawNotchedPlank(leftPointsStart, centerX - barWidth / 2 - gap / 2, pointBottomBase, bottom - 12, pointBottomBase, leftPointsStart);
  drawNotchedPlank(centerX + barWidth / 2 + gap / 2, boardRight, pointBottomBase, bottom - 12, pointBottomBase, rightPointsStart);
  roundedRect(centerX - barWidth / 2, top + 14, centerX + barWidth / 2, bottom - 14, 5, Palette.woodDark);
  roundedRectGradient(centerX - barWidth / 2 + 3, top + 14, centerX + barWidth / 2 - 3, bottom - 14, 3, 0xFFB17C4D, 0xFF765034);
  const seamTop = top + 12, seamBottom = bottom - 12;
  line(centerX, seamTop, centerX, seamBottom, 0x995B452E, 3);
  line(centerX - 8, seamTop, centerX - 8, seamBottom, 0x775B452E, 1.2);
  line(centerX + 8, seamTop, centerX + 8, seamBottom, 0x775B452E, 1.2);
  line(centerX - 2, seamTop, centerX - 2, seamBottom, 0x44F0D8AD, 1);
  drawBoardHinge(centerX, top + 108);
  drawBoardHinge(centerX, bottom - 108);

  for (let column = 0; column < 12; column++) {
    const pc = columnX(column);
    drawPoint(pc - checkerRadius, pc + checkerRadius, pointTopBase, pointTopBase + pointDepth, Palette.pointLight);
    drawPoint(pc - checkerRadius, pc + checkerRadius, pointBottomBase, pointBottomBase - pointDepth, Palette.pointLight);
  }
  drawPointSeparators(leftPointsStart, pointTopBase);
  drawPointSeparators(leftPointsStart, pointBottomBase);
  drawPointSeparators(rightPointsStart, pointTopBase);
  drawPointSeparators(rightPointsStart, pointBottomBase);
  line(left + 4, bottom - 2, right - 4, bottom - 2, Palette.woodDark, 2);
}

function columnX(column) { return column < 6 ? leftPointsStart + (column + 0.5) * pointWidth : rightPointsStart + (column - 6 + 0.5) * pointWidth; }
/** Лунки 0..11 — нижний ряд слева направо, 12..23 — верхний ряд справа налево. */
function columnOf(point) { return point < 12 ? point : 23 - point; }
function isTopRow(point) { return point >= 12; }
function stackY(point, index) { return isTopRow(point) ? pointTopBase + index * stackSpacing : pointBottomBase - index * stackSpacing; }
function countAt(player, point) { return state.c[player][NardState.posOf(player, point)]; }

function pointAt(x, y) {
  let column;
  if (x >= leftPointsStart && x < leftPointsStart + 6 * pointWidth) column = Math.floor((x - leftPointsStart) / pointWidth);
  else if (x >= rightPointsStart && x < rightPointsStart + 6 * pointWidth) column = 6 + Math.floor((x - rightPointsStart) / pointWidth);
  else return -1;
  column = Math.max(0, Math.min(11, column));
  if (y < frameTop || y > frameBottom) return -1;
  for (const point of [23 - column, column]) {
    const count = countAt(0, point) + countAt(1, point);
    if (count === 0) continue;
    const near = stackY(point, 0), far = stackY(point, count - 1);
    if (y >= Math.min(near, far) - checkerRadius && y <= Math.max(near, far) + checkerRadius) return point;
  }
  return y < midY ? 23 - column : column;
}

function exitPoint(player) { return player === 0 ? [frameLeft + 4, pointTopBase] : [frameRight - 4, pointBottomBase]; }

// ---------------------------------------------------------------- шашки и подсветка
function drawHighlights() {
  if (dragFrom < 0) return;
  for (const route of dragTargets) {
    if (route.target >= 24) {
      const z = bearOffZone();
      roundedRect(z.l, z.t, z.r, z.b, 5, 0x9964D6B0);
      strokeRR(z.l, z.t, z.r, z.b, 5, Palette.green, 2.5);
    } else highlightPoint(NardState.pointOf(human, route.target));
  }
}
/** Зона выбрасывания для человека: дом тёмных — правый нижний угол, выход вправо. */
function bearOffZone() { return rect(boardRight - 5, midY + 6, frameRight - 2, frameBottom - 12); }

function highlightPoint(point) {
  const cx = columnX(columnOf(point));
  const top = isTopRow(point);
  const base = top ? pointTopBase : pointBottomBase;
  const tip = top ? base + pointDepth : base - pointDepth;
  const r = checkerRadius;
  ctx.beginPath();
  if (top) { ctx.moveTo(cx - r, base); ctx.arc(cx, base, r, Math.PI, 2 * Math.PI); }
  else { ctx.moveTo(cx + r, base); ctx.arc(cx, base, r, 0, Math.PI); }
  ctx.lineTo(cx, tip);
  ctx.closePath();
  ctx.fillStyle = C(0xFFB4DCB2); ctx.fill();
  setStroke(Palette.green, 2.5); ctx.stroke();
}

function drawCheckers() {
  const movable = new Set(phase === Phase.PLAYER_MOVE && dragFrom < 0 && fly === null ? legal.map((m) => m.from) : []);
  for (let point = 0; point < 24; point++) {
    const cx = columnX(columnOf(point));
    const top = isTopRow(point);
    const base = top ? pointTopBase : pointBottomBase;
    for (let player = 0; player < 2; player++) {
      let count = countAt(player, point);
      if (player === hiddenPlayer && point === hiddenPoint) count--;
      if (count <= 0) continue;
      const color = player === 0 ? Palette.orange : Palette.ink;
      for (let i = 0; i < count; i++) drawChecker(cx, top ? base + i * stackSpacing : base - i * stackSpacing, color, checkerRadius);
      const topY = stackY(point, count - 1);
      if (count >= 4) drawText(String(count), cx, topY + 5.5, 15, player === 0 ? 0xFF4A2412 : 0xFFF1E4CF, true, 'center');
      if (player === human && movable.has(NardState.posOf(human, point))) {
        ctx.beginPath(); ctx.arc(cx, topY, checkerRadius + 3, 0, 2 * Math.PI); setStroke(Palette.gold, 3); ctx.stroke();
      }
    }
  }
}
function colorOf(player) { return player === 0 ? Palette.orange : Palette.ink; }

function drawMovingChecker() {
  if (fly) {
    const x = fly.fromX + (fly.toX - fly.fromX) * fly.t, y = fly.fromY + (fly.toY - fly.fromY) * fly.t;
    drawChecker(x, y, colorOf(fly.player), checkerRadius * (1 + 0.12 * Math.sin(Math.PI * fly.t)));
  }
  if (dragFrom >= 0) drawChecker(dragX, dragY, colorOf(human), checkerRadius * 1.1);
}

// ---------------------------------------------------------------- кубики
function drawDice() {
  if (!diceVisible) return;
  const dbl = diceValues[0] === diceValues[1];
  for (let i = 0; i < 2; i++) DiceRenderer.draw(dice3d[i], dieSize, isDieUsed(i));
  if (!diceThrowing && dbl && remaining.length > 0 && remaining.length < 4) {
    const d = dice3d[1];
    drawText(`×${remaining.length}`, d.x + 34, d.y + 6, 15, Palette.gold, true);
  }
}
function isDieUsed(index) {
  if (diceThrowing) return false;
  if (diceValues[0] === diceValues[1]) { const used = 4 - remaining.length; return index === 1 ? used >= 2 : used >= 4; }
  return !remaining.includes(diceValues[index]);
}
const rnd6 = () => 1 + Math.floor(Math.random() * 6);
function removeOne(arr, v) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); }

// Сторож: момент последнего продвижения партии; ход приложения, брошены ли его кости, где он в проигрыше ходов.
let lastProgress = Date.now();
function progress() { lastProgress = Date.now(); }
let aiTurnThrown = false;
let aiPlay = null;
let turnMoves = [];
let turnEnding = false; // ход человека без вариантов: ждём endTurn (а не розыгрыш первого хода)

function throwDice() {
  progress();
  if (currentPlayer === ai && !online) aiTurnThrown = true;
  const d1 = rnd6(), d2 = rnd6();
  diceValues[0] = d1; diceValues[1] = d2;
  remaining = [];
  if (currentPlayer === human) {
    phase = Phase.ROLLING;
    saveGame(); // кости человека запомнены: перезапуск не даст перебросить
    if (online) { onlineTurnN++; myRoutes.length = 0; online.sendRoll(onlineGameNo, onlineTurnN, d1, d2); }
  } else startAiThinking(d1, d2);
  animateDice(d1, d2, () => beginMoves());
}

/** Розыгрыш первого хода: левая кость — ПК, правая — вы; у кого больше — тот начинает. */
function throwOpening() {
  const dAi = rnd6(), dHuman = rnd6();
  diceValues[0] = dAi; diceValues[1] = dHuman;
  phase = Phase.ROLLING;
  status = () => L.openingRoll; subStatus = () => '';
  animateDice(dAi, dHuman, () => {
    if (dAi === dHuman) {
      phase = Phase.OPENING;
      status = () => L.tie(dHuman, dAi); subStatus = () => L.again;
      invalidate();
      return;
    }
    const first = dHuman > dAi ? human : ai;
    status = () => L.openingScore(dHuman, dAi, false);
    subStatus = () => L.firstMove(first === human, false);
    phase = Phase.WAIT;
    invalidate();
    postDelayed(() => {
      currentPlayer = first;
      subStatus = () => '';
      if (first === human) { phase = Phase.PLAYER_ROLL; status = () => L.yourTurn; }
      else { phase = Phase.AI_TURN; status = () => L.pcTurn; postDelayed(throwDice, 450); }
      saveGame();
      invalidate();
    }, 1400);
  });
}

/** Анимация броска двух костей со звуком; onEnd — когда кости остановились. */
function animateDice(d1, d2, onEnd) {
  const endX0 = 575 + Math.random() * 70, endY0 = 212 + Math.random() * 22;
  const endX1 = endX0 + 64 + Math.random() * 28, endY1 = 214 + Math.random() * 32;
  const clip = DiceSound.pick();
  const flightMs = 380;
  const hits = clip.hitsMs.map((h) => flightMs + h - clip.hitsMs[0]);
  const contacts0 = hits.filter((_, i) => i % 2 === 0);
  let contacts1 = hits.filter((_, i) => i % 2 === 1);
  if (contacts1.length === 0) contacts1 = [hits[0] + 25];
  const totalMs = Math.max(hits[hits.length - 1] + 260, flightMs + 450);
  dice3d[0].prepareThrow(d1, 1050, endY0 - 45 + Math.random() * 30, endX0, endY0, contacts0, totalMs);
  dice3d[1].prepareThrow(d2, 1085, endY1 - 30 + Math.random() * 30, endX1, endY1, contacts1, totalMs);
  diceVisible = true;
  diceThrowing = true;
  DiceSound.play(clip, flightMs);
  if (throwAnimator) throwAnimator.cancel();
  throwAnimator = animate(totalMs, linear, (f) => {
    const ms = f * totalMs;
    dice3d[0].update(ms); dice3d[1].update(ms);
    invalidate();
  }, () => {
    dice3d[0].update(totalMs); dice3d[1].update(totalMs);
    DiceSound.stop();
    diceThrowing = false;
    onEnd();
    invalidate();
  });
}

// ---------------------------------------------------------------- ход партии
function beginMoves() {
  progress();
  turnMoves = [];
  const d1 = diceValues[0], d2 = diceValues[1];
  remaining = NardRules.diceList(d1, d2);
  headUsed = 0;
  headLimit = NardRules.headLimit(firstTurn[currentPlayer], d1, d2);
  firstTurn[currentPlayer] = false;
  if (currentPlayer === human) {
    legal = NardRules.legalMoves(state, human, remaining, headUsed, headLimit);
    if (legal.length === 0) { status = () => L.noMove; phase = Phase.WAIT; turnEnding = true; postDelayed(endTurn, 1300); }
    else { status = () => L.yourTurn; phase = Phase.PLAYER_MOVE; }
    saveGame();
  } else if (online) {
    remoteSettled = true;
    setOpponentStatus();
    pumpRemote();
  } else {
    aiDiceSettled = true;
    if (!aiResultReady) status = () => L.thinking;
    startAiMovesIfReady();
  }
  invalidate();
}

function startAiThinking(d1, d2) {
  aiResultReady = false; aiDiceSettled = false; aiResult = [];
  const generation = gameGeneration;
  const id = ++aiRequestId;
  aiCallbacks.set(id, (moves) => {
    if (generation !== gameGeneration || aiResultReady) return;
    progress();
    aiResult = moves; aiResultReady = true;
    startAiMovesIfReady();
  });
  lastAiRequest = {
    id, state: state.toJSON(), me: ai, dice: NardRules.diceList(d1, d2),
    limit: NardRules.headLimit(firstTurn[ai], d1, d2), opponentFirstTurn: firstTurn[human],
    deepBudgetMs: window.AI_FAST ? 0 : AI_DEEP_BUDGET_MS, // AI_FAST - только для автотеста test/play.html
  };
  aiRestarts = 0;
  aiWorker.postMessage(lastAiRequest);
}

function startAiMovesIfReady() {
  if (!aiResultReady || !aiDiceSettled || phase !== Phase.AI_TURN) return;
  progress();
  aiDiceSettled = false;
  if (aiResult.length === 0) { status = () => L.noMove; postDelayed(endTurn, 1300); }
  else { status = () => L.pcTurn; playAiSequence(groupIntoRoutes(aiResult), 0); }
  invalidate();
}

/** Шаги одной шашки, продолжающие друг друга, объединяются в один составной ход. */
function groupIntoRoutes(seq) {
  const used = new Array(seq.length).fill(false);
  const routes = [];
  for (let i = 0; i < seq.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const route = [seq[i]];
    let extended = true;
    while (extended && route[route.length - 1].to < 24) {
      extended = false;
      for (let j = i + 1; j < seq.length; j++) {
        if (!used[j] && seq[j].from === route[route.length - 1].to) { used[j] = true; route.push(seq[j]); extended = true; break; }
      }
    }
    routes.push(route);
  }
  return routes;
}

function playAiSequence(routes, index) {
  progress();
  aiPlay = { routes, index };
  if (phase === Phase.GAME_OVER) return;
  if (index >= routes.length) { postDelayed(endTurn, 500); return; }
  postDelayed(() => animateMove(ai, routes[index], null, null, 450, () => playAiSequence(routes, index + 1)), 280);
}

function endTurn() {
  if (phase === Phase.GAME_OVER) return;
  progress();
  turnEnding = false;
  jlog(`${whoLabel(currentPlayer)} ${diceValues[0]}-${diceValues[1]}: ${turnMoves.length ? movesText(currentPlayer, turnMoves) : L.noMove.toLocaleLowerCase(L.locale)}`);
  turnMoves = [];
  aiPlay = null;
  const decided = NardRules.decidedResult(state, 1 - currentPlayer);
  if (online && currentPlayer === human) sendMyTurnDone(decided ? decided.winner : null);
  if (decided) {
    jlog(`${L.decided}: ${decided.winner === human ? L.win : L.loss}${decided.mars ? ', ' + L.mars : ''}`);
    phase = Phase.GAME_OVER;
    wins[decided.winner]++;
    lastWinner = decided.winner;
    saveScore();
    status = winLoss(decided.winner === human);
    subStatus = decided.mars ? () => L.mars : () => L.decided;
    legal = [];
    saveGame();
    announceResult(decided.winner, decided.mars, true);
    invalidate();
    return;
  }
  currentPlayer = 1 - currentPlayer;
  legal = [];
  if (currentPlayer === ai) {
    phase = Phase.AI_TURN;
    aiTurnThrown = false;
    setOpponentStatus();
    if (!online) postDelayed(throwDice, 450);
  } else {
    phase = Phase.PLAYER_ROLL;
    status = () => L.yourTurn; subStatus = () => '';
  }
  saveGame();
  invalidate();
}

function applyMove(player, m) {
  progress();
  state.apply(player, m);
  turnMoves.push(m);
  removeOne(remaining, m.die);
  if (m.from === 0) headUsed++;
  if (state.off[player] === 15) {
    jlog(`${whoLabel(player)} ${diceValues[0]}-${diceValues[1]}: ${movesText(player, turnMoves)} — ${player === human ? L.win : L.loss}`);
    turnMoves = [];
    phase = Phase.GAME_OVER;
    wins[player]++;
    lastWinner = player;
    saveScore();
    status = winLoss(player === human);
    subStatus = state.off[1 - player] === 0 ? () => L.mars : () => '';
    legal = [];
    saveGame();
    if (online && player === human) sendMyTurnDone(human);
    announceResult(player, state.off[1 - player] === 0, false);
  }
}

function afterPlayerMove() {
  if (phase === Phase.GAME_OVER) { invalidate(); return; }
  legal = remaining.length === 0 ? [] : NardRules.legalMoves(state, human, remaining, headUsed, headLimit);
  if (legal.length === 0) { phase = Phase.WAIT; turnEnding = true; postDelayed(endTurn, 450); }
  saveGame();
  invalidate();
}

/** Шашка летит сразу на конечную лунку; все шаги составного хода засчитываются в конце. */
function animateMove(player, moves, fromX, fromY, duration, onEnd) {
  const first = moves[0], last = moves[moves.length - 1];
  const fromPoint = NardState.pointOf(player, first.from);
  const count = countAt(player, fromPoint);
  hiddenPlayer = player; hiddenPoint = fromPoint;
  const sx = fromX ?? columnX(columnOf(fromPoint));
  const sy = fromY ?? stackY(fromPoint, count - 1);
  let target;
  if (last.to >= 24) target = exitPoint(player);
  else { const toPoint = NardState.pointOf(player, last.to); target = [columnX(columnOf(toPoint)), stackY(toPoint, countAt(player, toPoint))]; }
  fly = { player, fromX: sx, fromY: sy, toX: target[0], toY: target[1], t: 0 };
  if (moveAnimator) moveAnimator.cancel();
  moveAnimator = animate(duration, decelerate(1.4), (t) => { if (fly) fly.t = t; invalidate(); }, () => {
    fly = null; hiddenPlayer = -1; hiddenPoint = -1;
    for (const m of moves) { if (phase === Phase.GAME_OVER) break; applyMove(player, m); }
    onEnd();
    invalidate();
  });
}

// ---------------------------------------------------------------- меню
function showMenu() {
  const o = online;
  if (o) {
    showMessage(L.onlineTitle, L.onlineMenuText(o.code, wins[human], opponentLabel(), wins[ai]), [
      Btn(L.leaveOnline, { action: leaveOnline }),
      Btn(L.journal, { action: showJournal }),
      Btn(L.language, { action: showLanguages }),
      Btn(L.close, { primary: true }),
    ], { columns: 1 });
  } else {
    showMessage(L.menuTitle, '', [
      Btn(L.rivals, { action: showRivals }),
      Btn(L.createOnline, { action: () => ensureName(createOnline) }),
      Btn(L.joinByCode, { action: () => ensureName(() => askCode()) }),
      Btn(L.newGamePc, { action: askNewMatch }),
      Btn(L.journal, { action: showJournal }),
      Btn(L.language, { action: showLanguages }),
      Btn(L.close, { primary: true }),
    ], { columns: 1 });
  }
}

/** Журнал партии: последние ходы и текущая позиция (в нумерации лунок пользователя). */
function showJournal() {
  const lines = journal.slice(-9);
  showMessage(L.journal, (lines.length ? lines.join('\n') + '\n' : '') + positionText(),
    [Btn(L.close, { primary: true, action: showMenu })], { width: 640 });
}

function showLanguages() {
  showMessage(L.language, '', Lang.all.map((lang) => Btn(lang.nativeName, {
    primary: lang === Lang.current,
    action: () => { Lang.current = lang; prefs.set('language', lang.code); document.documentElement.lang = lang.code; invalidate(); showMenu(); },
  })), { columns: 1 });
}

function askNewMatch() {
  showMessage(L.newGameTitle, L.newGameText(wins[0] + wins[1] > 0, wins[human], wins[ai]),
    [Btn(L.cancel), Btn(L.start, { primary: true, action: startNewMatch })]);
}

/** Ввод кода сетевой игры (4 цифры) с клавиатурой в окне. */
function askCode(error = '') {
  const input = { s: '' };
  const buttons = [];
  for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']) {
    buttons.push(Btn(d, { close: false, action: () => { if (input.s.length < 4) input.s += d; invalidate(); } }));
  }
  buttons.push(Btn('⌫', { close: false, action: () => { input.s = input.s.slice(0, -1); invalidate(); } }));
  buttons.push(Btn(L.cancel));
  buttons.push(Btn(L.join, { primary: true, close: false, action: () => { if (input.s.length === 4) { message = null; joinOnline(input.s); } } }));
  showMessage(L.joinTitle, error || L.enterCode, buttons, { columns: 5, input });
}

/** Окно с итогом партии (появляется после последнего хода). */
function announceResult(winner, mars, early) {
  postDelayed(() => {
    if (phase !== Phase.GAME_OVER) return;
    const onlineGame = !!online;
    const meWon = winner === human;
    const them = onlineGame ? opponentLabel() : L.computer;
    const text = L.resultHow(meWon, mars, onlineGame, them) + (early ? L.earlyNote : '') + '\n' +
      L.scoreLine(wins[human], onlineGame ? opponentLabel() : L.pcLabel, wins[ai]) + '\n' +
      L.nextStarts(meWon, onlineGame ? them : L.computerObject);
    showMessage(meWon ? L.win : L.loss, text, [Btn(L.board), Btn(L.nextGame, { primary: true, action: nextGame })], { tag: 'result' });
  }, 700);
}

function nextGame() {
  const o = online;
  if (!o) { newGame(); return; }
  const starter = (lastSnap && lastSnap.lastWinner) || o.mySide;
  o.requestNewGame(onlineGameNo, starter);
}

// ---------------------------------------------------------------- окно сообщения
function Btn(text, o = {}) { return { text, primary: !!o.primary, close: o.close !== false, weight: o.weight || 1, action: o.action || (() => {}) }; }

let message = null;
let messageAnimator = null;

function showMessage(title, text, buttons = [Btn('OK', { primary: true })], o = {}) {
  const m = {
    title, text, buttons, columns: o.columns ?? buttons.length, input: o.input || null, width: o.width || 440,
    rowSizes: o.rowSizes || null, textField: !!o.textField, tag: o.tag || '', buttonBounds: [], appear: 0,
  };
  message = m;
  if (messageAnimator) messageAnimator.cancel();
  if (o.animate === false) { m.appear = 1; invalidate(); return; }
  messageAnimator = animate(220, decelerate(1.6), (t) => { m.appear = t; invalidate(); });
}

function wrapText(text, size, maxWidth) {
  if (!text.trim()) return [];
  const lines = [];
  for (const paragraph of text.split('\n')) {
    const mark = paragraph.startsWith(GOLD) ? GOLD : '';
    let ln = mark;
    for (const word of paragraph.split(' ')) {
      const w = mark && ln === mark && word.startsWith(GOLD) ? word.slice(1) : word;
      const candidate = (!ln || ln === mark) ? ln + w : ln + ' ' + w;
      if (measure(candidate.replace(GOLD, ''), size, mark !== '') <= maxWidth || !ln || ln === mark) ln = candidate;
      else { lines.push(ln); ln = mark + word; }
    }
    lines.push(ln);
  }
  return lines;
}

function drawMessage() {
  const m = message;
  if (!m) return;
  const a = m.appear;
  // затемнение всего экрана
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = `rgba(0,0,0,${(0x99 / 255) * a})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  const width = m.width;
  const textSize = 13.5;
  const lines = wrapText(m.text, textSize, width - 64);
  const lineH = 19;
  const cols = Math.max(1, m.columns);
  let rowList;
  if (m.rowSizes) { let start = 0; rowList = m.rowSizes.map((n) => { const r = []; for (let i = start; i < start + n; i++) r.push(i); start += n; return r; }); }
  else { rowList = []; for (let i = 0; i < m.buttons.length; i += cols) rowList.push(m.buttons.map((_, j) => j).slice(i, i + cols)); }
  const rows = rowList.length;
  const keyboard = m.rowSizes !== null;
  const gapX = keyboard ? 6 : cols > 2 ? 10 : 18;
  const gapY = keyboard ? 7 : 10;
  const bh = keyboard ? 32 : cols > 2 ? 34 : 36;
  const maxText = Math.max(0, ...m.buttons.map((b) => measure(b.text, 12.5, true)));
  const bw0 = cols === 1 ? Math.max(260, maxText + 40) : cols === 2 ? Math.max(132, maxText + 36) : (width - 72 - (cols - 1) * gapX) / cols;
  const unit = !keyboard ? bw0 : Math.min(...rowList.map((row) => (width - 60 - (row.length - 1) * gapX) / row.reduce((s, i) => s + m.buttons[i].weight, 0)));
  const inputH = m.input ? 62 : 0;
  const textH = lines.length === 0 ? 0 : lines.length * lineH + 8;
  const buttonsH = rows === 0 ? 0 : 14 + rows * bh + (rows - 1) * gapY;
  const height = 34 + 22 + 18 + textH + inputH + buttonsH + 26;
  const cx = 470, cy = 230;
  const left = cx - width / 2, top = cy - height / 2, right = cx + width / 2, bottom = cy + height / 2;

  ctx.save();
  const s = 0.9 + 0.1 * a;
  ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
  ctx.globalAlpha = 1;
  roundedRect(left + 5, top + 8, right + 5, bottom + 8, 16, Palette.shadow);
  roundedRectGradient(left, top, right, bottom, 16, Palette.woodLight, Palette.woodDark);
  roundedRectGradient(left + 9, top + 9, right - 9, bottom - 9, 11, Palette.boardLight, Palette.board);
  strokeRR(left + 14, top + 14, right - 14, bottom - 14, 8, 0x99E5B873, 1.2);

  let y = top + 34 + 14;
  drawText(m.title, cx, y, 18, Palette.gold, true, 'center');
  const half = measure(m.title, 18, true) / 2;
  const lineY = y - 6;
  line(left + 34, lineY, cx - half - 12, lineY, 0xAAE5B873, 1.2);
  line(cx + half + 12, lineY, right - 34, lineY, 0xAAE5B873, 1.2);

  y += 18 + 12;
  for (const ln of lines) {
    const gold = ln.startsWith(GOLD);
    drawText(gold ? ln.slice(1) : ln, cx, y, textSize, gold ? Palette.gold : Palette.pointLight, gold, 'center');
    y += lineH;
  }
  if (lines.length) y += 8;

  if (m.input && m.textField) {
    const fw = 260, boxTop = y - 8;
    roundedRectGradient(cx - fw / 2, boxTop, cx + fw / 2, boxTop + 46, 7, Palette.woodDark, 0xFF6E4A30);
    strokeRR(cx - fw / 2, boxTop, cx + fw / 2, boxTop + 46, 7, 0x88E5B873, 1.2);
    drawText(m.input.s + '|', cx, boxTop + 31, 20, Palette.gold, true, 'center');
    y += inputH;
  }
  if (m.input && !m.textField) {
    const cw = 40, cg = 12;
    let x = cx - (4 * cw + 3 * cg) / 2;
    const boxTop = y - 8;
    for (let i = 0; i < 4; i++) {
      roundedRectGradient(x, boxTop, x + cw, boxTop + 46, 7, Palette.woodDark, 0xFF6E4A30);
      strokeRR(x, boxTop, x + cw, boxTop + 46, 7, 0x88E5B873, 1.2);
      if (i < m.input.s.length) drawText(m.input.s[i], x + cw / 2, boxTop + 33, 26, Palette.gold, true, 'center');
      x += cw + cg;
    }
    y += inputH;
  }

  m.buttonBounds = [];
  let by = y + 14 - 12;
  for (const row of rowList) {
    const widthOf = (i) => keyboard ? m.buttons[i].weight * unit : bw0;
    const rowW = row.reduce((s2, i) => s2 + widthOf(i), 0) + (row.length - 1) * gapX;
    let bx = cx - rowW / 2;
    for (const index of row) {
      const b = m.buttons[index];
      const bw = widthOf(index);
      roundedRect(bx + 2, by + 4, bx + bw + 2, by + bh + 4, 9, Palette.shadow);
      if (b.primary) roundedRectGradient(bx, by, bx + bw, by + bh, 9, Palette.orangeLight, Palette.orange);
      else {
        roundedRectGradient(bx, by, bx + bw, by + bh, 9, 0xFF8A6243, Palette.woodDark);
        strokeRR(bx, by, bx + bw, by + bh, 9, 0x66E5B873, 1);
      }
      const big = [...b.text].length <= 2;
      const bigSize = keyboard ? 16 : 18;
      drawText(b.text, bx + bw / 2, by + bh / 2 + (big ? 6 : 5), big ? bigSize : 12.5, b.primary ? Palette.ink : Palette.muted, true, 'center');
      m.buttonBounds.push(rect(bx, by, bx + bw, by + bh));
      bx += bw + gapX;
    }
    by += bh + gapY;
  }
  ctx.restore();
}

/** Касание при открытом окне: только кнопки окна, доска не реагирует. */
function touchMessage(type, x, y) {
  const m = message;
  if (!m) return false;
  if (type === 'up' && m.appear > 0.9) {
    const index = m.buttonBounds.findIndex((r) => contains(r, x, y));
    if (index >= 0) {
      const b = m.buttons[index];
      if (b.close) message = null;
      invalidate();
      b.action();
    }
  }
  return true;
}

function stopAllAnimations() {
  if (throwAnimator) throwAnimator.cancel();
  if (moveAnimator) moveAnimator.cancel();
  removeCallbacks();
  fly = null; hiddenPlayer = -1; hiddenPoint = -1;
  dragFrom = -1; dragTargets = [];
  diceThrowing = false;
  remoteAnimating = false;
  DiceSound.stop(0);
  gameGeneration++;
}

function startNewMatch() {
  stopAllAnimations();
  wins[0] = 0; wins[1] = 0;
  lastWinner = -1;
  saveScore();
  newGame();
}

function saveScore() {
  if (online) return; // счёт сетевой игры хранится на сервере
  prefs.set('wins0', wins[0]); prefs.set('wins1', wins[1]); prefs.set('lastWinner', lastWinner);
}

// ---------------------------------------------------------------- сетевая игра
let online = null;
let lastSnap = null;
let onlineGameNo = 0, onlineTurnN = 0, onlineSynced = false, opponentOffline = false;
const myRoutes = [];
const remoteQueue = [];
let remoteApplied = 0, remoteDone = false, remoteSettled = false, remoteAnimating = false, openingSeen = 0;
let connectToken = 0;
let opponentName = '';

function opponentLabel() { return opponentName || L.opponent; }

function ensureName(then) { if (!(prefs.get('myName', '') || '').trim()) askName(then); else then(); }

function askName(then = () => {}) {
  showNameKeyboard({ s: prefs.get('myName', '') || '' }, Lang.current === Ru, then, true);
}

/** Ввод имени своей клавиатурой в стиле игры: латиница (с буквами AZ/TR) и кириллица. */
function showNameKeyboard(input, cyrillic, then, anim) {
  const rows = cyrillic ? ['ЙЦУКЕНГШЩЗХЪ', 'ФЫВАПРОЛДЖЭ', 'ЯЧСМИТЬБЮЁ'] : ['QWERTYUIOPÖĞ', 'ASDFGHJKLIİƏ', 'ZXCVBNMÇŞÜ'];
  const lowerLocale = Lang.current === Tr || Lang.current === Az ? 'tr' : Lang.current.locale;
  const buttons = [], sizes = [];
  for (const row of rows) {
    for (const ch of row) {
      buttons.push(Btn(ch, {
        close: false, action: () => {
          const upper = input.s.length === 0 || input.s.endsWith(' ');
          if (input.s.length < 12) input.s += upper ? ch : ch.toLocaleLowerCase(lowerLocale);
          invalidate();
        },
      }));
    }
    sizes.push([...row].length);
  }
  buttons.push(Btn(cyrillic ? 'ABC' : 'АБВ', { close: false, weight: 1.6, action: () => showNameKeyboard(input, !cyrillic, then, false) }));
  buttons.push(Btn(L.space, { close: false, weight: 3.4, action: () => { if (input.s && !input.s.endsWith(' ') && input.s.length < 12) input.s += ' '; invalidate(); } }));
  buttons.push(Btn('⌫', { close: false, weight: 1.6, action: () => { input.s = input.s.slice(0, -1); invalidate(); } }));
  buttons.push(Btn(L.cancel, { weight: 2.2 }));
  buttons.push(Btn(L.done, {
    primary: true, close: false, weight: 2.2, action: () => {
      const name = input.s.trim();
      if (name) { message = null; prefs.set('myName', name); if (online) online.setName(name); invalidate(); then(); }
    },
  }));
  sizes.push(5);
  showMessage(L.yourNameTitle, L.nameText, buttons, { columns: 12, input, width: 600, rowSizes: sizes, textField: true, animate: anim });
}

// Постоянные соперники: игры, где уже был второй игрок (код, имя, счёт).
function loadRivals() {
  return (prefs.get('rivals', '') || '').split('\n').filter((s) => s.trim()).map((ln) => {
    const f = ln.split('\t');
    return f.length < 5 ? null : { code: f[0], name: f[1], mine: parseInt(f[2], 10) || 0, theirs: parseInt(f[3], 10) || 0, time: Number(f[4]) || 0 };
  }).filter(Boolean).sort((a, b) => b.time - a.time);
}
function saveRival(code, name, mine, theirs) {
  const all = [{ code, name, mine, theirs, time: Date.now() }].concat(loadRivals().filter((r) => r.code !== code));
  prefs.set('rivals', all.slice(0, 8).map((r) => `${r.code}\t${r.name.replace(/\t/g, ' ')}\t${r.mine}\t${r.theirs}\t${r.time}`).join('\n'));
}
function showRivals() {
  const rivals = loadRivals();
  if (rivals.length === 0) { showMessage(L.rivals, L.rivalsEmpty); return; }
  const buttons = rivals.slice(0, 6).map((r) => Btn(`${(r.name || L.gameN(r.code)).toLocaleUpperCase(L.locale)} · ${r.mine}:${r.theirs}`, {
    action: () => ensureName(() => joinOnline(r.code)),
  }));
  buttons.push(Btn(L.changeName, { action: () => askName() }));
  buttons.push(Btn(L.close, { primary: true }));
  showMessage(L.rivals, L.rivalsText, buttons, { columns: 1 });
}

function createOnline() {
  const token = ++connectToken;
  showMessage(L.onlineTitle, L.connecting, [Btn(L.cancel, { action: () => connectToken++ })], { tag: 'connect' });
  OnlineGame.create().then((game) => { if (token === connectToken) enterOnline(game); })
    .catch((err) => { if (token === connectToken) showMessage(L.noConnection, L.createFailed(err.message || L.noServerConn)); });
}

function joinOnline(code) {
  const token = ++connectToken;
  showMessage(L.onlineTitle, L.connectingGame(code), [Btn(L.cancel, { action: () => { connectToken++; prefs.remove('onlineCode'); } })], { tag: 'connect' });
  OnlineGame.join(code).then((game) => { if (token === connectToken) enterOnline(game); }).catch((err) => {
    if (token !== connectToken) return;
    if (prefs.get('onlineCode') === code) prefs.remove('onlineCode');
    const msg = err instanceof TypeError ? L.noServerConn : (err.message || L.noServerConn);
    askCode(L.joinFailed(msg));
  });
}

function enterOnline(game) {
  stopAllAnimations();
  online = game;
  onlineSynced = false;
  prefs.set('onlineCode', game.code);
  status = () => L.net; subStatus = () => '';
  opponentName = '';
  const myName = (prefs.get('myName', '') || '').trim();
  if (myName) game.setName(myName);
  game.listen(onSnap, (err) => showMessage(L.noConnection, L.connectionLost(err), [Btn(L.leave, { primary: true, action: leaveOnline })]));
  invalidate();
}

/** Выход из сетевой игры: возвращается партия с компьютером. */
function leaveOnline() {
  if (online) online.leave();
  online = null; lastSnap = null; opponentOffline = false;
  prefs.remove('onlineCode');
  stopAllAnimations();
  message = null;
  wins[0] = prefs.getInt('wins0', 0); wins[1] = prefs.getInt('wins1', 0);
  lastWinner = prefs.getInt('lastWinner', -1);
  state.reset();
  firstTurn[0] = true; firstTurn[1] = true;
  diceVisible = false;
  legal = [];
  if (prefs.has('game')) restoreGame(); else newGame();
  invalidate();
}

function winLoss(won) { return won ? () => L.win : () => L.loss; }
function setOpponentStatus() {
  if (online) { status = () => L.oppTurn1; subStatus = () => L.oppTurn2; } else { status = () => L.pcTurn; subStatus = () => ''; }
}

function startTurnOf(player) {
  currentPlayer = player;
  legal = [];
  if (player === human) { phase = Phase.PLAYER_ROLL; status = () => L.yourTurn; subStatus = () => ''; }
  else { phase = Phase.AI_TURN; setOpponentStatus(); }
  invalidate();
}

function onSnap(snap) {
  const o = online;
  if (!o) return;
  lastSnap = snap;
  const host = o.mySide === OnlineGame.HOST;
  wins[human] = host ? snap.scoreHost : snap.scoreGuest;
  wins[ai] = host ? snap.scoreGuest : snap.scoreHost;
  if (snap.guest === null) {
    status = () => L.waiting1; subStatus = () => L.waiting2;
    if (!message || message.tag !== 'code') {
      showMessage(L.codeTitle, L.codeText(o.code), [Btn(L.leave, { action: leaveOnline }), Btn(L.wait, { primary: true })], { tag: 'code' });
    }
    invalidate();
    return;
  }
  opponentOffline = !(host ? snap.onlineGuest : snap.onlineHost);
  opponentName = host ? snap.nameGuest : snap.nameHost;
  saveRival(o.code, opponentName, wins[human], wins[ai]);
  if (!onlineSynced || snap.gameNo !== onlineGameNo) { fullSync(snap); onlineSynced = true; return; }
  handleOpening(snap);
  handleTurn(snap);
  invalidate();
}

/** Полная загрузка партии с сервера: вход, возврат после перезапуска, новая партия. */
function fullSync(snap) {
  const o = online;
  if (!o) return;
  stopAllAnimations();
  if (message && (message.tag === 'code' || message.tag === 'connect' || message.tag === 'result')) message = null;
  const host = o.mySide === OnlineGame.HOST;
  onlineGameNo = snap.gameNo;
  state.reset();
  firstTurn[0] = true; firstTurn[1] = true;
  onlineTurnN = 0;
  const b = snap.board;
  if (b && b.game === snap.gameNo) {
    const mine = host ? b.host : b.guest, theirs = host ? b.guest : b.host;
    for (let p = 0; p < 24; p++) { state.c[human][p] = mine[p]; state.c[ai][p] = theirs[p]; }
    state.off[human] = host ? b.offHost : b.offGuest;
    state.off[ai] = host ? b.offGuest : b.offHost;
    firstTurn[human] = host ? b.firstHost : b.firstGuest;
    firstTurn[ai] = host ? b.firstGuest : b.firstHost;
    onlineTurnN = b.turn;
  }
  remoteQueue.length = 0;
  remoteDone = false; remoteSettled = false;
  myRoutes.length = 0;
  openingSeen = snap.openingRound;
  diceVisible = false;
  legal = [];
  subStatus = () => '';

  const turn = snap.turn && snap.turn.game === snap.gameNo ? snap.turn : null;
  if (turn && !turn.done && turn.n > onlineTurnN) {
    onlineTurnN = turn.n;
    const p = turn.side === o.mySide ? human : ai;
    currentPlayer = p;
    diceValues[0] = turn.d1; diceValues[1] = turn.d2;
    placeDice();
    remaining = NardRules.diceList(turn.d1, turn.d2);
    headUsed = 0;
    headLimit = NardRules.headLimit(firstTurn[p], turn.d1, turn.d2);
    firstTurn[p] = false;
    for (const route of turn.routes) for (const m of route) { state.apply(p, m); removeOne(remaining, m.die); if (m.from === 0) headUsed++; }
    if (p === human) {
      myRoutes.push(...turn.routes);
      legal = remaining.length === 0 ? [] : NardRules.legalMoves(state, human, remaining, headUsed, headLimit);
      status = () => L.yourTurn;
      if (legal.length === 0) { phase = Phase.WAIT; postDelayed(endTurn, 600); } else phase = Phase.PLAYER_MOVE;
    } else {
      remoteApplied = turn.routes.length;
      remoteSettled = true;
      phase = Phase.AI_TURN;
      setOpponentStatus();
    }
    invalidate();
    return;
  }

  for (let p = 0; p < 2; p++) if (state.off[p] === 15) { showGameOver(p, state.off[1 - p] === 0, false, false); return; }
  let next = -1;
  if (turn) next = turn.side === o.mySide ? ai : human;
  else if (snap.starter) next = snap.starter === o.mySide ? human : ai;
  if (next >= 0) {
    if (turn) {
      const d = NardRules.decidedResult(state, next);
      if (d) { showGameOver(d.winner, d.mars, true, false); return; }
    }
    startTurnOf(next);
    return;
  }
  // первая партия: розыгрыш первого хода (бросает телефон хозяина за обоих)
  phase = Phase.WAIT;
  status = () => L.openingRoll;
  if (host) postDelayed(() => hostOpeningRoll(snap.openingRound + 1), 900);
  invalidate();
}

function hostOpeningRoll(round) {
  const o = online;
  if (!o) return;
  const a = rnd6(), b = rnd6();
  o.sendOpening(round, a, b, a > b ? OnlineGame.HOST : b > a ? OnlineGame.GUEST : '');
}

function handleOpening(snap) {
  const o = online;
  if (!o || snap.openingRound <= openingSeen) return;
  openingSeen = snap.openingRound;
  const host = o.mySide === OnlineGame.HOST;
  const mine = host ? snap.openingHost : snap.openingGuest;
  const theirs = host ? snap.openingGuest : snap.openingHost;
  const starter = snap.starter;
  diceValues[0] = theirs; diceValues[1] = mine;
  phase = Phase.WAIT;
  status = () => L.openingRoll; subStatus = () => '';
  animateDice(theirs, mine, () => {
    if (!starter) {
      status = () => L.tie(mine, theirs); subStatus = () => L.again;
      if (host) postDelayed(() => hostOpeningRoll(openingSeen + 1), 1400);
    } else {
      const first = starter === o.mySide ? human : ai;
      status = () => L.openingScore(mine, theirs, true);
      subStatus = () => L.firstMove(first === human, true);
      postDelayed(() => startTurnOf(first), 1400);
    }
    invalidate();
  });
}

/** Бросок и маршруты соперника приходят по сети и проигрываются анимацией по очереди. */
function handleTurn(snap) {
  const o = online;
  const t = snap.turn;
  if (!o || !t) return;
  if (t.game !== onlineGameNo || t.side !== o.otherSide) return;
  if (t.n > onlineTurnN) {
    onlineTurnN = t.n;
    remoteApplied = 0; remoteDone = false; remoteSettled = false;
    remoteQueue.length = 0;
    currentPlayer = ai;
    phase = Phase.AI_TURN;
    setOpponentStatus();
    diceValues[0] = t.d1; diceValues[1] = t.d2;
    remaining = [];
    animateDice(t.d1, t.d2, () => beginMoves());
  }
  if (t.n === onlineTurnN) {
    for (let i = remoteApplied; i < t.routes.length; i++) remoteQueue.push(t.routes[i]);
    remoteApplied = Math.max(remoteApplied, t.routes.length);
    if (t.done) remoteDone = true;
    pumpRemote();
  }
}

function pumpRemote() {
  if (!remoteSettled || remoteAnimating || phase === Phase.GAME_OVER) return;
  const route = remoteQueue.length ? remoteQueue.shift() : null;
  if (route) {
    remoteAnimating = true;
    animateMove(ai, route, null, null, 420, () => { remoteAnimating = false; pumpRemote(); });
    return;
  }
  if (remoteDone) { remoteDone = false; remoteSettled = false; postDelayed(endTurn, 350); }
}

function sendMyTurnDone(winner) {
  const o = online, snap = lastSnap;
  if (!o || !snap) return;
  let result = null;
  if (winner !== null && winner !== undefined) {
    const winnerSide = winner === human ? o.mySide : o.otherSide;
    result = {
      score: { host: snap.scoreHost + (winnerSide === OnlineGame.HOST ? 1 : 0), guest: snap.scoreGuest + (winnerSide === OnlineGame.GUEST ? 1 : 0) },
      winner: winnerSide,
    };
  }
  o.sendDone(onlineGameNo, onlineTurnN, state.c[human], state.c[ai], state.off[human], state.off[ai], firstTurn[human], firstTurn[ai], result);
}

function showGameOver(winner, mars, early, announce) {
  phase = Phase.GAME_OVER;
  status = winLoss(winner === human);
  subStatus = mars ? () => L.mars : early ? () => L.decided : () => '';
  legal = [];
  if (announce) announceResult(winner, mars, early);
  invalidate();
}

// ---------------------------------------------------------------- сохранение партии
function saveGame() {
  if (online) return;
  const text = ['v1', Array.from(state.c[0]).join(','), Array.from(state.c[1]).join(','), `${state.off[0]},${state.off[1]}`,
    String(currentPlayer), `${firstTurn[0]},${firstTurn[1]}`, phase, `${diceValues[0]},${diceValues[1]}`,
    remaining.join(','), String(headUsed), String(headLimit)].join(';');
  prefs.set('game', text);
}

function restoreGame() {
  const text = prefs.get('game');
  if (!text) return;
  try {
    const f = text.split(';');
    if (f[0] !== 'v1') return;
    const c0 = f[1].split(',').map(Number), c1 = f[2].split(',').map(Number), off = f[3].split(',').map(Number);
    const first = f[5].split(',').map((v) => v === 'true');
    const dice = f[7].split(',').map(Number);
    const rest = f[8].split(',').filter((v) => v.trim()).map(Number);
    const sum = (a) => a.reduce((s, v) => s + v, 0);
    if (sum(c0) + off[0] !== 15 || sum(c1) + off[1] !== 15) return;
    for (let pos = 0; pos < 24; pos++) { state.c[0][pos] = c0[pos]; state.c[1][pos] = c1[pos]; }
    state.off[0] = off[0]; state.off[1] = off[1];
    currentPlayer = Number(f[4]);
    firstTurn[0] = first[0]; firstTurn[1] = first[1];
    diceValues[0] = dice[0]; diceValues[1] = dice[1];
    remaining = rest;
    headUsed = Number(f[9]); headLimit = Number(f[10]);
    switch (f[6]) {
      case Phase.GAME_OVER: {
        phase = Phase.GAME_OVER;
        const winner = [0, 1].find((p) => state.off[p] === 15);
        const decided = winner === undefined ? (NardRules.decidedResult(state, 0) || NardRules.decidedResult(state, 1)) : null;
        const w = winner ?? (decided ? decided.winner : human);
        const mars = winner !== undefined ? state.off[1 - winner] === 0 : !!(decided && decided.mars);
        status = winLoss(w === human);
        subStatus = mars ? () => L.mars : winner === undefined ? () => L.decided : () => '';
        placeDice();
        break;
      }
      case Phase.ROLLING:
        currentPlayer = human; placeDice(); beginMoves();
        break;
      case Phase.PLAYER_MOVE: case Phase.WAIT:
        currentPlayer = human; placeDice();
        legal = remaining.length === 0 ? [] : NardRules.legalMoves(state, human, remaining, headUsed, headLimit);
        if (legal.length === 0) { phase = Phase.WAIT; turnEnding = true; postDelayed(endTurn, 600); }
        else { phase = Phase.PLAYER_MOVE; status = () => L.yourTurn; }
        break;
      case Phase.AI_TURN:
        currentPlayer = ai; phase = Phase.AI_TURN; aiTurnThrown = false; status = () => L.pcTurn; postDelayed(throwDice, 700);
        break;
      case Phase.PLAYER_ROLL:
        currentPlayer = human; phase = Phase.PLAYER_ROLL; status = () => L.yourTurn;
        break;
      default:
        phase = Phase.OPENING; status = () => L.whoFirst;
    }
  } catch (e) {
    console.warn('restore failed', e);
    state.reset();
  }
}

/** Показать кости лежащими на доске (без броска) — при восстановлении партии. */
function placeDice() {
  const spots = [[610, 223], [690, 230]];
  for (let i = 0; i < 2; i++) {
    const [x, y] = spots[i];
    dice3d[i].prepareThrow(diceValues[i], x, y, x, y, [0], 1);
    dice3d[i].update(1);
  }
  diceVisible = true;
  diceThrowing = false;
}

function newGame() {
  gameGeneration++;
  state.reset();
  firstTurn[0] = true; firstTurn[1] = true;
  diceVisible = false;
  remaining = [];
  legal = [];
  subStatus = () => '';
  if (lastWinner === -1) { currentPlayer = human; phase = Phase.OPENING; status = () => L.whoFirst; }
  else if (lastWinner === human) { currentPlayer = human; phase = Phase.PLAYER_ROLL; status = () => L.yourTurn; }
  else { currentPlayer = ai; phase = Phase.AI_TURN; aiTurnThrown = false; status = () => L.pcTurn; postDelayed(throwDice, 700); }
  jlog(`— ${L.newGameTitle} —`);
  turnMoves = [];
  aiPlay = null;
  progress();
  saveGame();
  invalidate();
}

// ---------------------------------------------------------------- панель справа
function drawControls() {
  const left = 931, right = 996;
  roundedRect(left + 3, 20, right + 3, 73, 9, Palette.shadow);
  roundedRectGradient(left, 16, right, 68, 9, 0xFFDDB67B, Palette.wood);
  const midX = (left + right) / 2;
  drawFitText(L.menuWord, midX, 16 + 26 + 4.5, 12, right - left - 8, Palette.ink);

  const st = status(), sub = subStatus();
  drawFitText(st, midX, 111, st.length > 8 ? 8 : 9.5, 64, Palette.muted);
  if (sub) drawFitText(sub, midX, 126, 9, 64, Palette.gold);

  drawFitText(L.score, midX, 146, 8, 64, Palette.muted);
  drawChecker(left + 15, 160, colorOf(human), 9);
  drawText(String(wins[human]), left + 32, 164.5, 12, Palette.muted, true);
  drawChecker(left + 15, 188, colorOf(ai), 9);
  drawText(String(wins[ai]), left + 32, 192.5, 12, Palette.muted, true);
  if (online) {
    drawFitText((opponentName || `${L.net} ${online.code}`).toLocaleUpperCase(L.locale), midX, 220, 7.5, 64, Palette.muted);
    if (opponentOffline) {
      drawFitText(L.oppOffline1, midX, 236, 7.5, 64, 0xFFE07A5F);
      drawFitText(L.oppOffline2, midX, 246, 7.5, 64, 0xFFE07A5F);
    }
  }

  const active = phase === Phase.PLAYER_ROLL || phase === Phase.GAME_OVER || (phase === Phase.OPENING && !online);
  const buttonTop = 381;
  rollBounds = rect(left, buttonTop, right, buttonTop + 51);
  roundedRect(left + 2, buttonTop + 4, right + 2, buttonTop + 55, 10, Palette.shadow);
  roundedRectGradient(left, buttonTop, right, buttonTop + 51, 10, active ? Palette.orangeLight : 0xFFB08A62, active ? Palette.orange : 0xFF7E5A3C);
  drawFitText(phase === Phase.GAME_OVER ? L.restart : L.roll, midX, buttonTop + 31, 12, right - left - 8, active ? Palette.ink : 0xFF5A4232);
  drawText('By Zakir Veliyev', midX + 1.5, buttonTop + 51 + 15, 8, 0xD9C9AE8B, false, 'center');
}

// ---------------------------------------------------------------- элементы доски
function drawWoodGrain(left, top, right, bottom) {
  for (let i = 0; i < 34; i++) {
    const y = top + 5 + i * 12;
    if (y < bottom) line(left + 5, y, right - 5, y + Math.sin(i * 0.8) * 2, 0x18714D32, 1);
  }
}

function drawNotchedPlank(left, right, top, bottom, notchBaseY, firstPointLeft) {
  const notches = () => {
    for (let i = 0; i < 6; i++) {
      const cx = firstPointLeft + (i + 0.5) * pointWidth;
      ctx.moveTo(cx + checkerRadius, notchBaseY);
      ctx.arc(cx, notchBaseY, checkerRadius, 0, 2 * Math.PI);
    }
  };
  // планка минус выемки: внутри прямоугольника правило evenodd вырезает круги
  ctx.save();
  ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();
  const g = ctx.createLinearGradient(left, top, left, bottom);
  g.addColorStop(0, C(0xFF815A39)); g.addColorStop(1, C(0xFF543923));
  ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); notches();
  ctx.fillStyle = g; ctx.fill('evenodd');
  ctx.save();
  ctx.clip('evenodd');
  const ph = bottom - top;
  for (let i = 0; i <= 4; i++) {
    const y = top + 4 + i * (ph - 8) / 4;
    line(left + 2, y, right - 2, y + Math.sin(i * 0.8) * 1.2, 0x44725136, 1);
  }
  ctx.restore();
  ctx.beginPath(); notches();
  ctx.fillStyle = C(lighten(Palette.pointLight)); ctx.fill();
  ctx.restore();
  if (notchBaseY !== top) line(left, top, right, top, 0xAAE2BD8C, 1);
}

function drawPoint(left, right, baseY, tipY, color) {
  const center = (left + right) / 2;
  const overlap = baseY > tipY ? 1.5 : -1.5;
  const sides = () => { ctx.beginPath(); ctx.moveTo(left, baseY); ctx.lineTo(center, tipY); ctx.lineTo(right, baseY); };
  sides();
  ctx.strokeStyle = C(0x66502F1C); ctx.lineWidth = 3; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.stroke();
  const g = ctx.createLinearGradient(left, baseY, right, tipY);
  g.addColorStop(0, C(lighten(color))); g.addColorStop(1, C(color));
  ctx.beginPath(); ctx.moveTo(left, baseY + overlap); ctx.lineTo(right, baseY + overlap); ctx.lineTo(center, tipY); ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  sides();
  ctx.strokeStyle = C(0x4454311D); ctx.lineWidth = 1.2; ctx.stroke();
}

function drawPointSeparators(firstPointLeft, baseY) {
  const firstCenter = firstPointLeft + pointWidth / 2, lastCenter = firstPointLeft + 5.5 * pointWidth;
  const hl = baseY < midY;
  line(firstPointLeft, baseY, firstCenter - 27, baseY, 0xAA583D29, 1.8);
  if (hl) line(firstPointLeft + 1, baseY + 1.5, firstCenter - 28, baseY + 1.5, 0x66F0D8AD, 0.8);
  for (let i = 0; i < 5; i++) {
    const le = firstPointLeft + (i + 0.5) * pointWidth + 27, re = firstPointLeft + (i + 1.5) * pointWidth - 27;
    line(le, baseY, re, baseY, 0xAA583D29, 1.8);
    if (hl) line(le + 1, baseY + 1.5, re - 1, baseY + 1.5, 0x66F0D8AD, 0.8);
  }
  line(lastCenter + 27, baseY, firstPointLeft + 6 * pointWidth, baseY, 0xAA583D29, 1.8);
  if (hl) line(lastCenter + 28, baseY + 1.5, firstPointLeft + 6 * pointWidth - 1, baseY + 1.5, 0x66F0D8AD, 0.8);
}

function drawBoardHinge(cx, cy) {
  const w = 12, h = 38;
  roundedRect(cx - w / 2 + 2, cy - h / 2 + 2, cx + w / 2 + 2, cy + h / 2 + 2, 1.5, 0x66543720);
  roundedRect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 1.5, 0xFF60452D);
  line(cx - w / 2 + 2, cy - h / 2 + 3, cx - w / 2 + 2, cy + h / 2 - 3, 0x558D704C, 1);
}

function drawChecker(cx, y, color, radius) {
  const isOrange = color === Palette.orange;
  const ell = (l, t, r, b) => { ctx.beginPath(); ctx.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, 2 * Math.PI); };
  const fl = cx - radius, ft = y - radius, fr = cx + radius, fb = y + radius;
  ell(fl - 1, ft + 4, fr + 1, fb + 5); ctx.fillStyle = C(Palette.woodDark); ctx.fill();
  ell(fl, ft + 2, fr, fb + 4); ctx.fillStyle = C(isOrange ? 0xFF844523 : 0xFF34261F); ctx.fill();
  const gx = cx - radius * 0.36, gy = y - radius * 0.5;
  const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, radius * 1.9);
  g.addColorStop(0, C(isOrange ? 0xFFF3C28D : 0xFF8A7B70)); g.addColorStop(1, C(isOrange ? 0xFF8A4828 : 0xFF1E1510));
  ell(fl, ft, fr, fb); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = C(isOrange ? 0xFFFFD5AC : 0xFFD7C9B6); ctx.lineWidth = 1.8; ctx.stroke();

  ctx.save();
  ell(fl, ft, fr, fb); ctx.clip();
  const R = radius;
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.72, y - R * 0.12);
  ctx.bezierCurveTo(cx - R * 0.34, y - R * 0.62, cx + R * 0.22, y - R * 0.53, cx + R * 0.73, y - R * 0.14);
  ctx.moveTo(cx - R * 0.76, y + R * 0.14);
  ctx.bezierCurveTo(cx - R * 0.3, y - R * 0.22, cx + R * 0.26, y - R * 0.18, cx + R * 0.75, y + R * 0.12);
  ctx.moveTo(cx - R * 0.68, y + R * 0.4);
  ctx.bezierCurveTo(cx - R * 0.2, y + R * 0.08, cx + R * 0.18, y + R * 0.12, cx + R * 0.62, y + R * 0.38);
  setStroke(isOrange ? 0xAA7A4024 : 0x88766A60, 1.2); ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, y, radius - 4, radius - 3, 0, 205 * Math.PI / 180, 335 * Math.PI / 180);
  setStroke(0xCCFFFFFF, 1.8); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- касания
function routesFrom(start) {
  const best = new Map();
  const memo = new Map();
  function explore(s, rest, used, at, path) {
    for (const m of NardRules.legalMoves(s, human, rest, used, headLimit, memo)) {
      if (m.from !== at) continue;
      const newPath = path.concat([m]);
      const key = m.to >= 24 ? 24 : m.to;
      const known = best.get(key);
      if (!known || known.length > newPath.length) best.set(key, newPath);
      if (m.to >= 24 || rest.length <= 1) continue;
      const next = s.copy(); next.apply(human, m);
      const r2 = rest.slice(); removeOne(r2, m.die);
      explore(next, r2, used + (m.from === 0 ? 1 : 0), m.to, newPath);
    }
  }
  explore(state, remaining, headUsed, start, []);
  return [...best.entries()].map(([target, moves]) => ({ target, moves }));
}

function finishDrag(x, y) {
  const offRoutes = dragTargets.filter((r) => r.target >= 24);
  let route = null;
  if (offRoutes.length && x > boardRight - 8 && y > midY) route = offRoutes[0];
  else {
    const point = pointAt(x, y);
    if (point >= 0) { const pos = NardState.posOf(human, point); route = dragTargets.find((r) => r.target < 24 && r.target === pos) || null; }
  }
  dragFrom = -1; dragTargets = [];
  if (!route) { hiddenPlayer = -1; hiddenPoint = -1; invalidate(); return; }
  if (online) { myRoutes.push(route.moves); online.sendRoutes(myRoutes); }
  animateMove(human, route.moves, x, y, 180, afterPlayerMove);
}

function cancelDrag() { dragFrom = -1; dragTargets = []; hiddenPlayer = -1; hiddenPoint = -1; invalidate(); }

// Касание, которое сейчас обрабатывается. Новое касание принимается всегда, кроме второго пальца во время
// перетаскивания: если Safari не сообщил об отпускании прошлого пальца, игра не должна «глохнуть».
let activePointer = null;
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  try { DiceSound.unlock(); } catch (err) { /* звук не обязателен */ }
  if (activePointer !== null && activePointer !== e.pointerId && dragFrom >= 0) return;
  if (activePointer !== null && dragFrom >= 0) cancelDrag();
  activePointer = e.pointerId;
  const [x, y] = toBoard(e.clientX, e.clientY);
  if (message) return;
  if (phase === Phase.PLAYER_MOVE && fly === null) {
    const point = pointAt(x, y);
    if (point >= 0) {
      const pos = NardState.posOf(human, point);
      if (legal.some((m) => m.from === pos)) {
        dragFrom = pos; dragTargets = routesFrom(pos);
        dragX = x; dragY = y;
        hiddenPlayer = human; hiddenPoint = point;
        invalidate();
      }
    }
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== activePointer || dragFrom < 0) return;
  const [x, y] = toBoard(e.clientX, e.clientY);
  dragX = x; dragY = y;
  invalidate();
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId !== activePointer) return;
  activePointer = null;
  const [x, y] = toBoard(e.clientX, e.clientY);
  if (touchMessage('up', x, y)) return;
  if (dragFrom >= 0) finishDrag(x, y);
  else if (contains(menuBounds, x, y)) showMenu();
  else if (contains(rollBounds, x, y)) {
    if (phase === Phase.PLAYER_ROLL) throwDice();
    else if (phase === Phase.OPENING) { if (!online) throwOpening(); }
    else if (phase === Phase.GAME_OVER) nextGame();
  }
});
canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === activePointer) { activePointer = null; cancelDrag(); } });

// ---------------------------------------------------------------- сторож
// Раз в секунду: застрявшая анимация доводится до конца; ход приложения, который не продвигается,
// продолжается с того места, где остановился; ход человека без вариантов завершается.
function watchdog() {
  const now = performance.now();
  for (const a of [...activeAnimations]) {
    if (now - a.start > a.duration + 1500) { jlog('сторож: анимация доведена до конца'); a.finish(); }
  }
  if (online || message || fly || diceThrowing || dragFrom >= 0) return;
  const idle = Date.now() - lastProgress;
  if (phase === Phase.AI_TURN && idle > 20000) {
    progress();
    if (!aiTurnThrown) { jlog('сторож: бросок приложения'); throwDice(); }
    else if (!aiResultReady) restartAiThinking(false);
    else if (aiPlay && aiPlay.index < aiPlay.routes.length) {
      jlog('сторож: продолжение хода приложения');
      // маршрут, на котором оборвалось, засчитывается, если его шаги ещё не сделаны
      playAiSequence(aiPlay.routes, aiPlay.index);
    } else if (aiDiceSettled || aiPlay) { jlog('сторож: передача хода'); aiDiceSettled = true; if (!aiPlay) startAiMovesIfReady(); else endTurn(); }
    else { aiDiceSettled = true; startAiMovesIfReady(); }
    invalidate();
  } else if (phase === Phase.WAIT && turnEnding && idle > 8000) {
    progress();
    jlog('сторож: завершение хода без вариантов');
    endTurn();
  }
}
setInterval(watchdog, 1000);
document.addEventListener('gesturestart', (e) => e.preventDefault());

// ---------------------------------------------------------------- запуск
{
  const saved = Lang.byCode(prefs.get('language'));
  Lang.current = saved || Lang.fromSystem();
  document.documentElement.lang = Lang.current.code;
  restoreGame();
  const code = prefs.get('onlineCode');
  if (code) setTimeout(() => joinOnline(code), 0);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { progress(); invalidate(); } });
resize();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
