'use strict';
// Сетевая игра через Firebase Realtime Database (тот же проект и та же структура /games/{код}, что в
// OnlineGame.kt на Android), но без библиотеки Firebase: вход гостем и запись — по REST, слежение — EventSource.
// Поэтому iPhone и Android-телефон могут играть друг с другом.

const FB = {
  apiKey: 'AIzaSyDtLALKu-q2J546JUpgKwXHo8tE5IPVQb0',
  db: 'https://mynard-45298-default-rtdb.europe-west1.firebasedatabase.app',
};

const FbAuth = {
  uid: localStorage.getItem('fbUid') || '',
  refresh: localStorage.getItem('fbRefresh') || '',
  token: '',
  expires: 0,

  /** Действующий токен; гость создаётся один раз и запоминается (тот же uid после перезапуска). */
  async getToken() {
    if (this.token && Date.now() < this.expires - 120000) return this.token;
    let r;
    if (this.refresh) {
      r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${FB.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(this.refresh),
      });
      if (r.ok) {
        const j = await r.json();
        this.save(j.user_id, j.refresh_token, j.id_token, j.expires_in);
        return this.token;
      }
    }
    r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
    });
    if (!r.ok) throw new Error(L.noServerConn);
    const j = await r.json();
    this.save(j.localId, j.refreshToken, j.idToken, j.expiresIn);
    return this.token;
  },

  save(uid, refresh, token, expiresIn) {
    this.uid = uid; this.refresh = refresh; this.token = token;
    this.expires = Date.now() + Number(expiresIn || 3600) * 1000;
    localStorage.setItem('fbUid', uid);
    localStorage.setItem('fbRefresh', refresh);
  },
};

async function fbReq(method, path, body, keepalive = false) {
  const token = await FbAuth.getToken();
  const r = await fetch(`${FB.db}/${path}.json?auth=${encodeURIComponent(token)}`, {
    method, keepalive, headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    let msg = r.status + '';
    try { msg = (await r.json()).error || msg; } catch (e) { /* пусто */ }
    throw new Error(msg);
  }
  return r.json();
}

function encodeRoutes(routes) { return routes.map((r) => r.map((m) => `${m.from}-${m.to}-${m.die}`).join(',')).join('|'); }
function decodeRoutes(text) {
  if (!text || !text.trim()) return [];
  return text.split('|').map((r) => r.split(',').map((m) => { const v = m.split('-').map(Number); return mv(v[0], v[1], v[2]); }));
}
function initialBoard(game) {
  const start = new Array(24).fill(0); start[0] = 15;
  return { game, host: start.join(','), guest: start.join(','), offHost: 0, offGuest: 0, firstHost: true, firstGuest: true, turn: 0 };
}

class OnlineGame {
  constructor(code, mySide) { this.code = code; this.mySide = mySide; this.es = null; this.data = null; this.alive = false; }
  get otherSide() { return this.mySide === OnlineGame.HOST ? OnlineGame.GUEST : OnlineGame.HOST; }
  path(sub) { return `games/${this.code}` + (sub ? '/' + sub : ''); }

  setName(name) { fbReq('PUT', this.path('names/' + this.mySide), name).catch(() => {}); }

  /** Слежение за игрой: каждое изменение на сервере — новый снимок onSnap. */
  listen(onSnap, onError) {
    this.alive = true;
    this.onSnap = onSnap; this.onError = onError;
    this.connect();
    this.setPresence(true);
    this.presenceHandler = () => this.setPresence(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', this.presenceHandler);
    window.addEventListener('pagehide', this.presenceHandler);
  }

  setPresence(on) {
    if (!this.alive && on) return;
    fbReq('PUT', this.path('online/' + this.mySide), on, true).catch(() => {});
  }

  async connect() {
    if (!this.alive) return;
    if (this.es) this.es.close();
    let token;
    try { token = await FbAuth.getToken(); } catch (e) { this.retry(); return; }
    if (!this.alive) return;
    const es = new EventSource(`${FB.db}/${this.path()}.json?auth=${encodeURIComponent(token)}`);
    this.es = es;
    const apply = (ev, patch) => {
      const msg = JSON.parse(ev.data);
      if (!msg) return;
      const parts = msg.path.split('/').filter(Boolean);
      if (patch) for (const k of Object.keys(msg.data || {})) this.setAt(parts.concat(k.split('/').filter(Boolean)), msg.data[k]);
      else this.setAt(parts, msg.data);
      if (this.data === null) { this.alive = false; es.close(); this.onError(L.gameDeleted); return; }
      this.onSnap(OnlineGame.parse(this.data));
    };
    es.addEventListener('put', (ev) => apply(ev, false));
    es.addEventListener('patch', (ev) => apply(ev, true));
    es.addEventListener('auth_revoked', () => { FbAuth.token = ''; this.connect(); });
    es.addEventListener('cancel', () => { this.alive = false; es.close(); this.onError(L.noServerConn); });
    es.onerror = () => { if (es.readyState === EventSource.CLOSED) this.retry(); };
    // токен живёт час: переподключение заранее
    clearTimeout(this.renewTimer);
    this.renewTimer = setTimeout(() => this.connect(), 50 * 60 * 1000);
  }

  retry() { clearTimeout(this.retryTimer); this.retryTimer = setTimeout(() => this.connect(), 3000); }

  setAt(parts, value) {
    if (parts.length === 0) { this.data = value; return; }
    if (this.data === null || typeof this.data !== 'object') this.data = {};
    let node = this.data;
    for (let i = 0; i < parts.length - 1; i++) {
      if (node[parts[i]] === null || typeof node[parts[i]] !== 'object') node[parts[i]] = {};
      node = node[parts[i]];
    }
    const last = parts[parts.length - 1];
    if (value === null) delete node[last]; else node[last] = value;
  }

  leave() {
    if (this.alive) this.setPresence(false);
    this.alive = false;
    if (this.es) this.es.close();
    this.es = null;
    clearTimeout(this.renewTimer); clearTimeout(this.retryTimer);
    document.removeEventListener('visibilitychange', this.presenceHandler);
    window.removeEventListener('pagehide', this.presenceHandler);
  }

  sendRoll(game, n, d1, d2) {
    fbReq('PUT', this.path('turn'), { game, n, side: this.mySide, d1, d2, moves: '', done: false }).catch(() => {});
  }

  sendRoutes(routes) { fbReq('PUT', this.path('turn/moves'), encodeRoutes(routes)).catch(() => {}); }

  sendDone(game, n, mine, theirs, offMine, offTheirs, firstMine, firstTheirs, result) {
    const hostIsMe = this.mySide === OnlineGame.HOST;
    const update = {
      'turn/done': true,
      board: {
        game,
        host: Array.from(hostIsMe ? mine : theirs).join(','),
        guest: Array.from(hostIsMe ? theirs : mine).join(','),
        offHost: hostIsMe ? offMine : offTheirs,
        offGuest: hostIsMe ? offTheirs : offMine,
        firstHost: hostIsMe ? firstMine : firstTheirs,
        firstGuest: hostIsMe ? firstTheirs : firstMine,
        turn: n,
      },
    };
    if (result) { update.score = result.score; update.lastWinner = result.winner; }
    fbReq('PATCH', this.path(), update).catch(() => {});
  }

  sendOpening(round, hostDie, guestDie, starter) {
    fbReq('PATCH', this.path(), { 'game/opening': { round, host: hostDie, guest: guestDie }, 'game/starter': starter }).catch(() => {});
  }

  /** Следующая партия (если её ещё никто не начал): начинает победитель прошлой. */
  async requestNewGame(currentNo, starter) {
    try {
      const no = (await fbReq('GET', this.path('game/no'))) || 0;
      if (no !== currentNo) return;
      await fbReq('PATCH', this.path(), {
        'game/no': no + 1, 'game/starter': starter, 'game/opening': null, board: initialBoard(currentNo + 1), turn: null,
      });
    } catch (e) { /* связь пропала — партию начнёт соперник или повтор нажатия */ }
  }

  static parse(s) {
    const num = (v, def = 0) => (typeof v === 'number' ? v : def);
    const g = s.game || {}, op = g.opening || {}, b = s.board, t = s.turn, on = s.online || {}, sc = s.score || {}, nm = s.names || {};
    const board = b ? {
      game: num(b.game), host: String(b.host).split(',').map(Number), guest: String(b.guest).split(',').map(Number),
      offHost: num(b.offHost), offGuest: num(b.offGuest), firstHost: b.firstHost === true, firstGuest: b.firstGuest === true, turn: num(b.turn),
    } : null;
    const turn = t ? {
      game: num(t.game), n: num(t.n), side: t.side || '', d1: num(t.d1), d2: num(t.d2), routes: decodeRoutes(t.moves || ''), done: t.done === true,
    } : null;
    return {
      host: s.host || null, guest: s.guest || null, onlineHost: on.host === true, onlineGuest: on.guest === true,
      scoreHost: num(sc.host), scoreGuest: num(sc.guest), lastWinner: s.lastWinner || '',
      gameNo: num(g.no, 1), starter: g.starter || '', openingRound: num(op.round), openingHost: num(op.host), openingGuest: num(op.guest),
      board, turn, nameHost: nm.host || '', nameGuest: nm.guest || '',
    };
  }

  /** Создать игру со случайным свободным кодом из 4 цифр. */
  static async create() {
    await FbAuth.getToken();
    for (let attempt = 0; attempt <= 10; attempt++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const existing = await fbReq('GET', `games/${code}/host`);
      if (existing !== null) continue;
      await fbReq('PUT', `games/${code}`, {
        host: FbAuth.uid, created: { '.sv': 'timestamp' }, score: { host: 0, guest: 0 }, lastWinner: '',
        game: { no: 1, starter: '' }, board: initialBoard(1),
      });
      return new OnlineGame(code, OnlineGame.HOST);
    }
    throw new Error(L.codeFailed);
  }

  /** Войти в игру по коду (или вернуться в свою игру после перезапуска). */
  static async join(code) {
    await FbAuth.getToken();
    const uid = FbAuth.uid;
    const host = await fbReq('GET', `games/${code}/host`);
    if (host === null) throw new Error(L.gameNotFound(code));
    if (host === uid) return new OnlineGame(code, OnlineGame.HOST);
    const guest = await fbReq('GET', `games/${code}/guest`);
    if (guest === uid) return new OnlineGame(code, OnlineGame.GUEST);
    if (guest !== null) throw new Error(L.gameFull);
    await fbReq('PUT', `games/${code}/guest`, uid);
    // проверка: не занял ли место кто-то другой в ту же секунду
    if ((await fbReq('GET', `games/${code}/guest`)) !== uid) throw new Error(L.gameFull);
    return new OnlineGame(code, OnlineGame.GUEST);
  }
}
OnlineGame.HOST = 'host';
OnlineGame.GUEST = 'guest';
