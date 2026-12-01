'use strict';
// Длинные нарды: правила и ход приложения. Точный перенос NardRules.kt (Android).
// Позиции считаются от «головы» каждого игрока: 0 — голова, 23 — последняя лунка, 24 — выброшена.
// Игрок 0 (светлые): позиция = лунка доски. Игрок 1 (тёмные): лунка = (позиция + 12) % 24. Дом — 18..23.
// Файл работает и в окне, и в фоновом потоке (ai-worker.js).

function mv(from, to, die) { return { from, to, die }; }
function isOff(m) { return m.to >= 24; }

class NardState {
  constructor() { this.c = [new Int8Array(24), new Int8Array(24)]; this.off = [0, 0]; }
  reset() { for (let p = 0; p < 2; p++) { this.c[p].fill(0); this.c[p][0] = 15; this.off[p] = 0; } return this; }
  copy() { const s = new NardState(); s.c[0].set(this.c[0]); s.c[1].set(this.c[1]); s.off[0] = this.off[0]; s.off[1] = this.off[1]; return s; }
  apply(p, m) { this.c[p][m.from]--; if (m.to >= 24) this.off[p]++; else this.c[p][m.to]++; }
  undo(p, m) { this.c[p][m.from]++; if (m.to >= 24) this.off[p]--; else this.c[p][m.to]--; }
  allHome(p) { const r = this.c[p]; for (let i = 0; i < 18; i++) if (r[i] > 0) return false; return true; }
  key() { let s = ''; for (let p = 0; p < 2; p++) for (let i = 0; i < 24; i++) s += String.fromCharCode(97 + this.c[p][i]); return s; }
  toJSON() { return { c0: Array.from(this.c[0]), c1: Array.from(this.c[1]), off: this.off.slice() }; }
  static from(o) { const s = new NardState(); s.c[0].set(o.c0); s.c[1].set(o.c1); s.off = o.off.slice(); return s; }
  static pointOf(p, pos) { return p === 0 ? pos : (pos + 12) % 24; }
  static posOf(p, point) { return p === 0 ? point : (point + 12) % 24; }
}

const NardRules = (() => {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  function headLimit(firstTurn, d1, d2) { return firstTurn && d1 === d2 && (d1 === 3 || d1 === 4 || d1 === 6) ? 2 : 1; }
  function diceList(d1, d2) { return d1 === d2 ? [d1, d1, d1, d1] : [d1, d2]; }
  function removeOne(arr, v) { const r = arr.slice(); const i = r.indexOf(v); if (i >= 0) r.splice(i, 1); return r; }
  function distinct(arr) { return [...new Set(arr)]; }

  /** Нельзя строить заграждение из 6+ лунок подряд, если впереди него нет ни одной шашки соперника. */
  function violatesBlock(s, me) {
    const mine = s.c[me], opp = s.c[1 - me];
    let q = 0;
    while (q < 24) {
      if (mine[(q + 12) % 24] === 0) { q++; continue; }
      const start = q;
      while (q < 24 && mine[(q + 12) % 24] > 0) q++;
      const end = q - 1;
      if (end - start + 1 >= 6) {
        let ahead = false;
        for (let r = end + 1; r < 24; r++) if (opp[r] > 0) { ahead = true; break; }
        if (!ahead) return true;
      }
    }
    return false;
  }

  function singleSteps(s, me, die, headUsed, hLimit) {
    const result = [];
    const mine = s.c[me], opp = s.c[1 - me];
    const home = s.allHome(me);
    for (let pos = 0; pos < 24; pos++) {
      if (mine[pos] === 0) continue;
      if (pos === 0 && headUsed >= hLimit) continue;
      const target = pos + die;
      if (target <= 23) {
        if (opp[(target + 12) % 24] > 0) continue;
        mine[pos]--; mine[target]++;
        const blocked = violatesBlock(s, me);
        mine[pos]++; mine[target]--;
        if (blocked) continue;
        result.push(mv(pos, target, die));
      } else if (home) {
        if (target === 24) result.push(mv(pos, 24, die));
        else {
          let farther = false;
          for (let p = 18; p < pos; p++) if (mine[p] > 0) { farther = true; break; }
          if (!farther) result.push(mv(pos, 24, die));
        }
      }
    }
    return result;
  }

  function memoKey(s, dice, headUsed) { return s.key() + dice.slice().sort().join('') + headUsed; }

  function maxLen(s, me, dice, headUsed, hLimit, memo) {
    if (dice.length === 0) return 0;
    const key = memoKey(s, dice, headUsed);
    const known = memo.get(key);
    if (known !== undefined) return known;
    let best = 0;
    outer: for (const die of distinct(dice)) {
      for (const m of singleSteps(s, me, die, headUsed, hLimit)) {
        const next = s.copy(); next.apply(me, m);
        const len = 1 + maxLen(next, me, removeOne(dice, die), headUsed + (m.from === 0 ? 1 : 0), hLimit, memo);
        if (len > best) best = len;
        if (best === dice.length) break outer;
      }
    }
    memo.set(key, best);
    return best;
  }

  /** Ходы, после которых всё ещё можно сыграть максимально возможное число костей. */
  function legalMoves(s, me, dice, headUsed, hLimit, memo = new Map()) {
    const total = maxLen(s, me, dice, headUsed, hLimit, memo);
    if (total === 0) return [];
    const result = [];
    for (const die of distinct(dice)) {
      for (const m of singleSteps(s, me, die, headUsed, hLimit)) {
        const next = s.copy(); next.apply(me, m);
        if (1 + maxLen(next, me, removeOne(dice, die), headUsed + (m.from === 0 ? 1 : 0), hLimit, memo) === total) result.push(m);
      }
    }
    if (total === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const big = Math.max(dice[0], dice[1]);
      if (result.some((m) => m.die === big)) return result.filter((m) => m.die === big);
    }
    return result;
  }

  // Хеш позиции: две 26-битные половины (в JS нет быстрых 64-битных чисел).
  let seed = 20261108;
  function rnd26() { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; const a = seed >>> 6; seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (a ^ (seed << 3)) & 0x3ffffff; }
  const zHi = [], zLo = [];
  for (let p = 0; p < 2; p++) { zHi.push([]); zLo.push([]); for (let pos = 0; pos < 24; pos++) { const h = new Int32Array(16), l = new Int32Array(16); for (let k = 0; k < 16; k++) { h[k] = rnd26(); l[k] = rnd26(); } zHi[p].push(h); zLo[p].push(l); } }
  const offHi = [new Int32Array(16), new Int32Array(16)], offLo = [new Int32Array(16), new Int32Array(16)];
  for (let p = 0; p < 2; p++) for (let k = 0; k < 16; k++) { offHi[p][k] = rnd26(); offLo[p][k] = rnd26(); }
  function hashOf(s, extra) {
    let hi = offHi[0][s.off[0]] ^ offHi[1][s.off[1]], lo = offLo[0][s.off[0]] ^ offLo[1][s.off[1]];
    for (let p = 0; p < 2; p++) {
      const row = s.c[p], H = zHi[p], Lo = zLo[p];
      for (let pos = 0; pos < 24; pos++) { const n = row[pos]; if (n !== 0) { hi ^= H[pos][n]; lo ^= Lo[pos][n]; } }
    }
    // extra (кости и снятия с головы) подмешивается в обе половины
    hi ^= Math.imul(extra, 0x9E3779B1) & 0x3ffffff;
    lo ^= Math.imul(extra + 0x5bd1e995, 0x85EBCA6B) & 0x3ffffff;
    return hi * 67108864 + lo; // точное целое < 2^52
  }

  /** Все различные позиции, которые можно получить за ход (с одним из путей к каждой). */
  function finalStates(s, me, dice, headUsed, hLimit) {
    let best = 0;
    let result = [];
    let seenFinal = new Set();
    const visited = new Set();
    function dfs(state, rest, used, path) {
      let restCode = used * 7919;
      for (const d of rest) restCode = (Math.imul(restCode, 31) + d * 1000003) | 0;
      const vh = hashOf(state, restCode);
      if (visited.has(vh)) return;
      visited.add(vh);
      let any = false;
      for (const die of distinct(rest)) {
        for (const m of singleSteps(state, me, die, used, hLimit)) {
          any = true;
          const next = state.copy(); next.apply(me, m);
          dfs(next, removeOne(rest, die), used + (m.from === 0 ? 1 : 0), path.concat([m]));
        }
      }
      if (!any && path.length > 0) {
        if (path.length > best) { best = path.length; result = []; seenFinal = new Set(); }
        if (path.length === best) {
          const h = hashOf(state, 0);
          if (!seenFinal.has(h)) { seenFinal.add(h); result.push({ moves: path, state }); }
        }
      }
    }
    dfs(s, dice, headUsed, []);
    if (best === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const big = Math.max(dice[0], dice[1]);
      const withBig = result.filter((o) => o.moves[0].die === big);
      if (withBig.length) return withBig;
    }
    return result;
  }

  // Веса оценки позиции (подобраны самоигрой на Android, см. NardTuner).
  const W_HEAD = 0, W_STACK = 1, W_BLOCK = 2, W_BLOCK_FAR = 3, W_RUN = 4, W_HOME = 5, W_HELD = 6, W_HEAD_BLOCK = 7,
    W_CAPTURE = 8, W_FENCE = 9, W_CAPTURE3 = 10, W_POS6 = 11, W_REACH = 12, W_POS5 = 13, W_HOME_EARLY = 14, W_HOLE = 15, W_TRAP = 16;
  const weights = [4.0, 1.28, 0.0, 0.7, 0.45, 3.0, 1.0, 1.0, 4.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 3.0];
  const fenceStep = [0.0, 0.0, 0.0, 0.5, 2.0, 5.0, 10.0];
  const captureValue = [0.6, 0.8, 1.2, 1.1, 1.2, 1.0];
  const MARS_VALUE = 50.0;

  function pathMask(s, p) {
    const row = s.c[p];
    let pos = 0;
    while (pos < 24 && row[pos] === 0) pos++;
    let mask = 0;
    while (pos < 24) { mask |= 1 << NardState.pointOf(p, pos); pos++; }
    return mask;
  }
  function isRace(s) { return (pathMask(s, 0) & pathMask(s, 1)) === 0; }
  function pips(s, p) { let sum = 0; for (let pos = 0; pos < 24; pos++) sum += s.c[p][pos] * (24 - pos); return sum; }
  function raceLength(s, p) { return Math.max(pips(s, p), 3.5 * (15 - s.off[p])); }
  function turnsToSave(s, p) {
    const row = s.c[p];
    let outsidePips = 0, outside = 0, maxPos = 18;
    for (let pos = 0; pos < 24; pos++) {
      if (row[pos] === 0) continue;
      if (pos < 18) { outsidePips += row[pos] * (18 - pos); outside += row[pos]; }
      if (pos > maxPos) maxPos = pos;
    }
    return Math.max((outsidePips + 24 - maxPos) / 8.17, (outside + 1) / 2.33);
  }
  function marsRisk(s, p) {
    if (s.off[p] > 0) return 0;
    const margin = turnsToSave(s, p) - raceLength(s, 1 - p) / 8.17 + 0.5;
    return 1 / (1 + Math.exp(-2.5 * margin));
  }
  function outsidePips(s, p) { let sum = 0; for (let pos = 0; pos < 18; pos++) sum += s.c[p][pos] * (18 - pos); return sum; }
  function raceValue(s, me) {
    const opp = 1 - me;
    return (raceLength(s, opp) - raceLength(s, me)) + MARS_VALUE * (marsRisk(s, opp) - marsRisk(s, me)) +
      0.3 * (outsidePips(s, opp) - outsidePips(s, me));
  }

  function side(s, me, w) {
    const mine = s.c[me], opp = s.c[1 - me];
    let score = 0;
    let pp = 0;
    for (let pos = 0; pos < 24; pos++) pp += mine[pos] * (24 - pos);
    score -= pp;
    score -= mine[0] * w[W_HEAD];
    let held = 0;
    for (let pos = 1; pos < 24; pos++) {
      if (mine[pos] > 0) held++;
      if (mine[pos] > 3) score -= (mine[pos] - 3) * w[W_STACK];
    }
    score += held * w[W_HELD];

    let firstOpp = 24, blocked = 0;
    for (let q = 0; q < 24; q++) {
      if (opp[q] === 0) continue;
      if (firstOpp === 24) firstOpp = q;
      const weight = Math.min(opp[q], 2) * (q === 0 ? w[W_HEAD_BLOCK] : 1);
      for (let k = 1; k <= 6; k++) {
        const t = q + k;
        if (t > 23) break;
        if (mine[(t + 12) % 24] > 0) blocked += weight * (k <= 3 ? 1 : w[W_BLOCK_FAR]);
      }
    }
    score += blocked * w[W_BLOCK];

    let pos = 0;
    while (pos < 24) {
      if (mine[pos] === 0) { pos++; continue; }
      const start = pos;
      while (pos < 24 && mine[pos] > 0) pos++;
      const length = pos - start;
      if (length >= 2) {
        const qStart = (start + 12) % 24;
        if (qStart > firstOpp || (start <= 11 && pos - 1 >= 12)) {
          const l = Math.min(length, 6);
          score += l * l * w[W_RUN];
          score += fenceStep[Math.min(length, 6)] * w[W_FENCE];
        }
      }
    }

    let captured = 0, count = 0, hole = -1;
    for (let p = 13; p <= 18; p++) { if (mine[p] > 0) { captured += captureValue[p - 13]; count++; } else hole = p; }
    const headFactor = 0.25 + 1.5 * opp[0] / 15;
    score += captured * w[W_CAPTURE] * headFactor;
    if (count >= 3) score += (count - 2) * (count - 2) * w[W_CAPTURE3] * headFactor;
    if (count === 5) score += (18 - hole) / 5 * w[W_HOLE] * headFactor;

    if (mine[0] >= 3) {
      if (mine[6] > 0) score -= w[W_POS6];
      let home = 0;
      for (let p = 18; p < 24; p++) home += mine[p];
      score -= home * w[W_HOME_EARLY];
    }

    if (w[W_REACH] !== 0) {
      let reach = 0;
      for (let p = 6; p <= 11; p++) {
        if (mine[p] === 0) continue;
        let ways = 0;
        for (let d = 1; d <= 6; d++) { const t = p + d; if (t >= 13 && t <= 18 && opp[(t + 12) % 24] === 0) ways++; }
        reach += Math.min(mine[p], 2) * ways / 6;
      }
      score += reach * w[W_REACH];
    }

    if (w[W_TRAP] !== 0) {
      let trap = 0;
      for (let q = 1; q < 24; q++) {
        if (opp[q] === 0) continue;
        let closed = 0;
        for (let d = 1; d <= 6; d++) { const t = q + d; if (t <= 23 && mine[(t + 12) % 24] > 0) closed++; }
        if (closed >= 3) { const f = closed / 6; trap += opp[q] * f * f * f * f; }
      }
      score += trap * w[W_TRAP];
    }

    if (mine[5] > 0 && w[W_POS5] !== 0) {
      let oppBefore = false;
      for (let q = 0; q < 17; q++) if (opp[q] > 0) { oppBefore = true; break; }
      if (oppBefore) score += w[W_POS5];
    }

    if (s.allHome(me)) score += w[W_HOME];
    return score;
  }

  function evaluate(s, me, w = weights) {
    return isRace(s) ? raceValue(s, me) : side(s, me, w) - side(s, 1 - me, w);
  }

  function terminalOr(s, me, fn) {
    if (s.off[1 - me] === 15) return -10000;
    if (s.off[me] === 15) return 10000;
    return fn();
  }

  /** Оценка лучшей позиции, которую me может получить броском a-b (ходы делаются и отменяются на месте). */
  function bestEval(s, me, a, b, hLimit, w = weights) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    if (a === b) counts[a] = 4; else { counts[a] = 1; counts[b] = 1; }
    const big = a === b ? 0 : Math.max(a, b);
    const bestByLen = [-Infinity, -Infinity, -Infinity, -Infinity, -Infinity];
    let bigOnly = -Infinity;
    const visited = new Set();
    function rec(used, depth, firstDie) {
      let restCode = used;
      for (let d = 1; d <= 6; d++) restCode = restCode * 5 + counts[d];
      const h = hashOf(s, restCode);
      if (visited.has(h)) return;
      visited.add(h);
      let any = false;
      for (let die = 1; die <= 6; die++) {
        if (counts[die] === 0) continue;
        for (const m of singleSteps(s, me, die, used, hLimit)) {
          any = true;
          s.apply(me, m);
          counts[die]--;
          rec(used + (m.from === 0 ? 1 : 0), depth + 1, depth === 0 ? die : firstDie);
          counts[die]++;
          s.undo(me, m);
        }
      }
      if (!any && depth > 0) {
        const v = terminalOr(s, me, () => evaluate(s, me, w));
        if (v > bestByLen[depth]) bestByLen[depth] = v;
        if (depth === 1 && firstDie === big && v > bigOnly) bigOnly = v;
      }
    }
    rec(0, 0, 0);
    let len = 4;
    while (len > 0 && bestByLen[len] === -Infinity) len--;
    if (len === 0) return evaluate(s, me, w);
    if (len === 1 && big > 0 && bigOnly > -Infinity) return bigOnly;
    return bestByLen[len];
  }

  function myExpected(state, me, w, deadline) {
    const work = state.copy();
    let sum = 0;
    for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
      if (now() > deadline) return null;
      sum += (a === b ? 1 : 2) * bestEval(work, me, a, b, 1, w);
    }
    return sum / 36;
  }

  function deepValue(state, me, opponentFirstTurn, deepReplies, w, deadline) {
    let sum = 0;
    for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
      if (now() > deadline) return null;
      const weight = a === b ? 1 : 2;
      const replies = finalStates(state, 1 - me, diceList(a, b), 0, headLimit(opponentFirstTurn, a, b));
      let value;
      if (replies.length === 0) {
        value = myExpected(state, me, w, deadline);
        if (value === null) return null;
      } else {
        let worst = Infinity;
        const sorted = replies.map((r) => ({ r, e: evaluate(r.state, me, w) })).sort((x, y) => x.e - y.e).slice(0, deepReplies);
        for (const { r } of sorted) {
          let v;
          if (r.state.off[1 - me] === 15) v = -10000;
          else { v = myExpected(r.state, me, w, deadline); if (v === null) return null; }
          if (v < worst) worst = v;
        }
        value = worst;
      }
      sum += weight * value;
    }
    return sum / 36;
  }

  /**
   * Сильный выбор хода: варианты проверяются против всех 21 ответных бросков соперника,
   * затем лучшие — ещё на ход вперёд (если укладываемся в deepBudgetMs).
   */
  function chooseSequence(s, me, dice, headUsed, hLimit, opponentFirstTurn, opts = {}) {
    const timeBudgetMs = opts.timeBudgetMs ?? 1200, minCandidates = opts.minCandidates ?? 6;
    const deepBudgetMs = opts.deepBudgetMs ?? 0, deepCandidates = opts.deepCandidates ?? 6, deepReplies = opts.deepReplies ?? 3;
    const w = weights;
    const started = now();
    const outcomes = finalStates(s, me, dice, headUsed, hLimit);
    if (outcomes.length === 0) return [];
    if (outcomes.length === 1) return outcomes[0].moves;
    const winning = outcomes.find((o) => o.state.off[me] === 15);
    if (winning) return winning.moves;

    const candidates = outcomes.map((o) => ({ o, e: evaluate(o.state, me, w) })).sort((x, y) => y.e - x.e).map((x) => x.o);
    const scored = [];
    for (let index = 0; index < candidates.length; index++) {
      if (index >= minCandidates && now() - started > timeBudgetMs) break;
      const cand = candidates[index];
      let sum = 0;
      for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
        sum -= (a === b ? 1 : 2) * bestEval(cand.state, 1 - me, a, b, headLimit(opponentFirstTurn, a, b), w);
      }
      scored.push({ o: cand, v: sum / 36 });
    }
    scored.sort((x, y) => y.v - x.v);
    const shallowBest = scored[0].o;
    if (deepBudgetMs <= 0 || scored.length < 2) return shallowBest.moves;

    const deadline = started + deepBudgetMs;
    let deepBest = null, deepBestValue = -Infinity, completed = 0;
    for (const { o } of scored.slice(0, deepCandidates)) {
      const value = deepValue(o.state, me, opponentFirstTurn, deepReplies, w, deadline);
      if (value === null) break;
      completed++;
      if (value > deepBestValue) { deepBestValue = value; deepBest = o; }
    }
    return completed >= 2 ? deepBest.moves : shallowBest.moves;
  }

  // ---- итог, известный заранее
  function minTurnsToFinish(s, p) { return Math.max(Math.floor((pips(s, p) + 23) / 24), Math.floor((15 - s.off[p] + 3) / 4)); }
  function minTurnsToSave(s, p) {
    let op = 0, outside = 0;
    for (let pos = 0; pos < 18; pos++) { op += s.c[p][pos] * (18 - pos); outside += s.c[p][pos]; }
    return Math.max(Math.floor((op + 1 + 23) / 24), Math.floor((outside + 1 + 3) / 4));
  }
  function worstTurns(s, p, memo) {
    if (s.off[p] === 15) return 0;
    const key = Array.from(s.c[p]).map((x) => x.toString(16)).join('');
    const known = memo.get(key);
    if (known !== undefined) return known;
    let worst = 0;
    outer: for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
      const outs = finalStates(s, p, diceList(a, b), 0, 1);
      const best = outs.length === 0 ? 99 : Math.min(...outs.map((o) => worstTurns(o.state, p, memo)));
      if (best + 1 > worst) worst = best + 1;
      if (worst >= 99) break outer;
    }
    memo.set(key, worst);
    return worst;
  }
  function maxTurnsToFinish(s, p) {
    const left = 15 - s.off[p];
    if (s.allHome(p) && left <= 6) return worstTurns(s, p, new Map());
    return Math.floor((pips(s, p) + 1) / 2);
  }
  /** Итог, который уже не зависит от бросков (null — ещё не ясен). next — кто ходит следующим. */
  function decidedResult(s, next) {
    if (!isRace(s)) return null;
    for (let a = 0; a < 2; a++) {
      const b = 1 - a;
      if (s.off[a] === 15) return { winner: a, mars: s.off[b] === 0 };
      const aMax = maxTurnsToFinish(s, a);
      const bAllowed = next === a ? aMax - 1 : aMax;
      if (minTurnsToFinish(s, b) <= bAllowed) continue;
      if (s.off[b] > 0) return { winner: a, mars: false };
      if (minTurnsToSave(s, b) > bAllowed) return { winner: a, mars: true };
      return null;
    }
    return null;
  }

  return { headLimit, diceList, legalMoves, finalStates, chooseSequence, evaluate, decidedResult, isRace, bestEval };
})();

if (typeof module !== 'undefined') module.exports = { NardState, NardRules };
