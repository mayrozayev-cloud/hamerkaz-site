/* global io */
const $ = (sel) => document.querySelector(sel);
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const RANK = { T: '10' };
const TOKEN_KEY = 'shulchan.token';

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* מצב פרטי */ } },
};

// יוצר אלמנט; טקסט תמיד דרך textContent כדי למנוע הזרקת קוד
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

const state = {
  profile: null,
  lobby: [],
  table: null, // התצוגה האחרונה מהשרת
  watching: null,
  raiseOpen: false,
  raiseTo: 0,
  clockSkew: 0,
};

const socket = io({ transports: ['websocket', 'polling'] });

function emit(event, payload = {}) {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err, res) => {
      if (err) return resolve({ ok: false, error: 'אין חיבור לשרת' });
      resolve(res);
    });
  });
}

// ---------- מסכים ----------

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}

let toastTimer;
function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

// ---------- התחברות ----------

function enterLobby(res) {
  state.profile = res.profile;
  state.lobby = res.lobby;
  renderProfile();
  renderLobby();
  // אם יושבים בשולחן — חוזרים אליו. אחרת לפי הקישור
  const target = res.seatedAt || routeTable();
  if (target) openTable(target);
  else show('screen-lobby');
}

async function hello() {
  const res = await emit('hello', { token: store.get(TOKEN_KEY) });
  if (!res.ok || res.needLogin) {
    show('screen-login');
    return;
  }
  enterLobby(res);
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#login-error').textContent = '';
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  const res = await emit('login', { username: $('#login-name').value, code: $('#login-code').value });
  if (btn) btn.disabled = false;
  if (!res.ok) {
    $('#login-error').textContent = res.error;
    return;
  }
  store.set(TOKEN_KEY, res.token);
  $('#login-code').value = '';
  enterLobby(res);
});

$('#logout-btn').addEventListener('click', async () => {
  const token = store.get(TOKEN_KEY);
  store.set(TOKEN_KEY, '');
  await emit('logout', { token });
  location.hash = '';
  location.reload();
});

socket.on('kicked', (msg) => {
  store.set(TOKEN_KEY, '');
  state.watching = null;
  $('#login-error').textContent = msg;
  show('screen-login');
});

socket.on('connect', () => hello());
socket.on('disconnect', (reason) => {
  // השרת ניתק בכוונה (חסימה / קוד חדש) — מתחברים מחדש למסך הכניסה
  if (reason === 'io server disconnect') setTimeout(() => socket.connect(), 300);
  else toast('החיבור נותק, מתחברים מחדש…', true);
});
socket.on('profile', (p) => { state.profile = p; renderProfile(); });
socket.on('lobby', (l) => { state.lobby = l; renderLobby(); });
socket.on('table', (t) => {
  if (t.id !== state.watching) return;
  const wasMyTurn = isMyTurn(state.table);
  state.clockSkew = t.serverNow - Date.now();
  state.table = t;
  if (!isMyTurn(t)) state.raiseOpen = false;
  if (!wasMyTurn && isMyTurn(t) && navigator.vibrate) navigator.vibrate(40);
  renderTable();
});

// ---------- לובי ----------

function renderProfile() {
  const p = state.profile;
  if (!p) return;
  $('#wallet-coins').textContent = fmt(p.coins);
  $('#hello-name').textContent = p.name;
}


function renderLobby() {
  const list = $('#table-list');
  list.replaceChildren(
    ...state.lobby.map((t) =>
      h('li', {},
        h('button', { class: 'table-card', onclick: () => openTable(t.id) },
          h('span', { class: 'tc-name' }, t.name),
          h('span', { class: 'tc-variant' + (t.variant === 'omaha' ? ' omaha' : '') }, t.variant === 'omaha' ? 'אומהה' : 'הולדם'),
          h('span', { class: 'tc-meta' }, `בליינדים ${fmt(t.smallBlind)}/${fmt(t.bigBlind)} · כניסה ${fmt(t.minBuyIn)}–${fmt(t.maxBuyIn)}`),
          h('span', { class: 'tc-players' }, `${t.players}/${t.maxSeats}`,
            h('span', { class: 'dots', 'aria-hidden': 'true' }, Array.from({ length: t.maxSeats }, (_, i) => h('i', { class: i < t.players ? 'on' : '' })))),
        ),
      ),
    ),
  );
}

// ---------- ניווט ----------

function routeTable() {
  const m = location.hash.match(/^#\/t\/([\w-]+)/);
  return m ? m[1] : null;
}

async function openTable(id) {
  state.watching = id;
  state.table = null;
  const res = await emit('watch', { tableId: id });
  if (!res.ok) {
    toast(res.error, true);
    state.watching = null;
    location.hash = '';
    show('screen-lobby');
    return;
  }
  if (location.hash !== `#/t/${id}`) history.pushState(null, '', `#/t/${id}`);
  show('screen-table');
}

function backToLobby() {
  emit('unwatch');
  state.watching = null;
  state.table = null;
  if (location.hash) history.pushState(null, '', location.pathname);
  show('screen-lobby');
}

$('#back-btn').addEventListener('click', backToLobby);
window.addEventListener('popstate', () => {
  const id = routeTable();
  if (id) openTable(id);
  else if (state.watching) backToLobby();
});

// ---------- שולחן ----------

const isMyTurn = (t) => !!t && t.mySeat !== -1 && t.toAct === t.mySeat && !!t.legal;

function cardEl(code, extra = '') {
  if (!code) return h('div', { class: 'card back ' + extra, 'aria-label': 'קלף סגור' });
  const r = RANK[code[0]] || code[0];
  const s = code[1];
  const red = s === 'h' || s === 'd';
  return h('div', { class: `card ${red ? 'red' : ''} ${extra}`, 'aria-label': `${r} ${SUIT[s]}` },
    h('span', { class: 'r' }, r), h('span', { class: 's' }, SUIT[s]));
}

function seatPositions(n) {
  // המושב שלי תמיד למטה; כיוון השעון כמו בשולחן אמיתי
  const portrait = window.innerHeight > window.innerWidth;
  const rx = portrait ? 37 : 44;
  const ry = portrait ? 44 : 40;
  return Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 + (k * 2 * Math.PI) / n;
    return { x: 50 + rx * Math.cos(a), y: 50 + ry * Math.sin(a) };
  });
}

function renderTable() {
  const t = state.table;
  if (!t) return;
  $('#t-name').textContent = t.name;
  $('#t-blinds').textContent = `${t.variant === 'omaha' ? 'אומהה' : 'הולדם'} · ${fmt(t.smallBlind)}/${fmt(t.bigBlind)}`;

  // לוח
  const winCards = new Set((t.stage === 'showdown' && t.lastResult?.winners.flatMap((w) => w.cards || [])) || []);
  $('#board').replaceChildren(...t.board.map((c) => cardEl(c, winCards.size ? (winCards.has(c) ? 'win' : 'dim') : '')));
  $('#pot').hidden = !t.pot;
  $('#pot-amount').textContent = fmt(t.pot);

  // סטטוס
  let status = '';
  const seated = t.seats.filter(Boolean).length;
  if (t.stage === 'waiting') status = seated < 2 ? 'מחכים לעוד שחקן כדי להתחיל' : 'יד חדשה מתחילה…';
  else if (t.stage === 'showdown' && t.lastResult) {
    status = t.lastResult.winners.map((w) => `${w.name} זכה/תה ב-${fmt(w.amount)}${w.hand ? ` · ${w.hand}` : ''}`).join(' | ');
  } else if (isMyTurn(t)) status = 'תורך';
  else if (t.toAct >= 0 && t.seats[t.toAct]) status = `מחכים ל${t.seats[t.toAct].name}`;
  $('#status').textContent = status;

  // מושבים
  const n = t.maxSeats;
  const base = t.mySeat !== -1 ? t.mySeat : 0;
  const pos = seatPositions(n);
  const winners = new Set(t.stage === 'showdown' && t.lastResult ? t.lastResult.winners.map((w) => w.seat) : []);
  const seatsEl = $('#seats');
  seatsEl.replaceChildren();
  for (let i = 0; i < n; i++) {
    const rel = (i - base + n) % n;
    const p = pos[rel];
    const s = t.seats[i];
    const style = { left: p.x + '%', top: p.y + '%' };
    if (!s) {
      if (t.mySeat === -1) {
        seatsEl.append(h('div', { class: 'seat empty', style },
          h('button', { onclick: () => openBuyIn(i), 'aria-label': `לשבת במושב ${i + 1}` }, 'לשבת')));
      }
      continue;
    }
    const cls = ['seat'];
    if (t.variant === 'omaha') cls.push('omaha');
    if (s.isMe) cls.push('me');
    if (s.inHand && s.folded && t.stage !== 'waiting') cls.push('folded');
    if (s.sittingOut) cls.push('out');
    if (!s.connected) cls.push('offline');
    if (t.toAct === i) cls.push('acting');
    if (winners.has(i)) cls.push('winner');

    const plate = h('div', { class: 'plate' },
      h('div', { class: 'nm' }, s.name + (s.isMe ? ' (את/ה)' : '')),
      h('div', { class: 'st' }, s.allIn ? 'אול-אין' : fmt(s.stack)));
    if (t.toAct === i && t.actionDeadline) {
      const bar = h('i');
      plate.append(h('div', { class: 'timer', 'aria-hidden': 'true' }, bar));
      const remaining = Math.max(0, t.actionDeadline - (Date.now() + state.clockSkew));
      const frac = Math.min(1, remaining / 20000);
      bar.style.transform = `scaleX(${frac})`;
      requestAnimationFrame(() => {
        bar.style.transition = `transform ${remaining}ms linear`;
        bar.style.transform = 'scaleX(0)';
      });
    }
    const showCards = s.cards.length && !(s.folded && !s.isMe && t.stage !== 'showdown');
    const seatEl = h('div', { class: cls.join(' '), style },
      h('div', { class: 'hole' }, showCards ? s.cards.map((c) => cardEl(c, winners.has(i) && c && winCards.has(c) ? 'win' : '')) : []),
      plate);

    // הימור ודילר — בכיוון מרכז השולחן
    const dx = 50 - p.x;
    const dy = 50 - p.y;
    if (s.bet > 0) {
      seatsEl.append(h('div', { class: 'bet', style: { left: `calc(${p.x + dx * 0.42}% )`, top: `${p.y + dy * 0.42}%`, transform: 'translate(-50%,-50%)' } },
        h('span', { class: 'coin', 'aria-hidden': 'true' }), fmt(s.bet)));
    }
    if (t.dealer === i && t.stage !== 'waiting') {
      seatsEl.append(h('div', { class: 'dealer', style: { left: `${p.x + dx * 0.28 + (dy > 0 ? 7 : -7)}%`, top: `${p.y + dy * 0.28}%`, transform: 'translate(-50%,-50%)' }, title: 'דילר' }, 'D'));
    }
    seatsEl.append(seatEl);
  }

  renderControls();
  renderLog();
}

function renderControls() {
  const t = state.table;
  const myTurn = isMyTurn(t);
  $('#actions').hidden = !myTurn;
  const idle = $('#idle-bar');
  idle.replaceChildren();

  if (myTurn) {
    const L = t.legal;
    const me = t.seats[t.mySeat];
    const fold = $('#btn-fold');
    const call = $('#btn-call');
    const raise = $('#btn-raise');
    fold.textContent = 'קיפול';
    if (L.canCheck) call.replaceChildren('בדיקה');
    else if (L.toCall >= me.stack) call.replaceChildren('אול-אין', h('small', {}, fmt(L.toCall)));
    else call.replaceChildren('השוואה', h('small', {}, fmt(L.toCall)));
    raise.hidden = !L.canRaise;
    $('#raise-panel').hidden = !(L.canRaise && state.raiseOpen);
    if (L.canRaise) {
      if (!state.raiseOpen) state.raiseTo = L.minRaiseTo;
      state.raiseTo = Math.min(L.maxRaiseTo, Math.max(L.minRaiseTo, state.raiseTo));
      const range = $('#raise-range');
      range.min = L.minRaiseTo;
      range.max = L.maxRaiseTo;
      range.step = 1;
      range.value = state.raiseTo;
      const allIn = state.raiseTo === me.stack + me.bet;
      const verb = L.isBet ? 'הימור' : 'העלאה ל';
      if (state.raiseOpen) {
        raise.replaceChildren(allIn ? 'אול-אין' : (L.isBet ? 'להמר' : 'להעלות ל-'), h('small', {}, fmt(state.raiseTo)));
      } else {
        raise.replaceChildren(L.isBet ? 'הימור' : 'העלאה', h('small', {}, (L.isBet ? '' : 'מ-') + fmt(L.minRaiseTo)));
      }
      raise.setAttribute('aria-label', `${verb} ${fmt(state.raiseTo)}`);
    }
    return;
  }

  if (t.mySeat === -1) {
    const free = t.seats.findIndex((s) => !s);
    if (free === -1) idle.append(h('p', {}, 'השולחן מלא. אפשר לצפות או לבחור שולחן אחר.'));
    else idle.append(h('button', { class: 'btn btn-primary', onclick: () => openBuyIn(null) }, 'לשבת לשחק'));
    return;
  }
  const me = t.seats[t.mySeat];
  if (me.stack === 0 && (t.stage === 'waiting' || !me.inHand)) {
    idle.append(h('button', { class: 'btn btn-primary', onclick: () => openBuyIn(null, true) }, 'להוסיף מטבעות'));
  } else {
    idle.append(h('button', { class: 'btn btn-ghost', onclick: () => emit('sitout', { tableId: t.id, value: !me.sittingOut }) },
      me.sittingOut ? 'לחזור למשחק' : 'לשבת בחוץ'));
  }
  idle.append(h('button', { class: 'btn btn-ghost', onclick: leaveTable }, 'לקום מהשולחן'));
}

async function act(type, amount) {
  const t = state.table;
  state.raiseOpen = false;
  const res = await emit('act', { tableId: t.id, type, amount });
  if (!res.ok) toast(res.error, true);
}

$('#btn-fold').addEventListener('click', () => act('fold'));
$('#btn-call').addEventListener('click', () => act(state.table.legal.canCheck ? 'check' : 'call'));
$('#btn-raise').addEventListener('click', () => {
  if (!state.raiseOpen) {
    state.raiseOpen = true;
    state.raiseTo = state.table.legal.minRaiseTo;
    renderControls();
    return;
  }
  const me = state.table.seats[state.table.mySeat];
  if (state.raiseTo === me.stack + me.bet) act('allin');
  else act('raise', state.raiseTo);
});
$('#raise-range').addEventListener('input', (e) => {
  state.raiseTo = Number(e.target.value);
  renderControls();
});
document.querySelectorAll('[data-step]').forEach((b) =>
  b.addEventListener('click', () => {
    state.raiseTo += Number(b.dataset.step) * state.table.bigBlind;
    renderControls();
  }));
document.querySelectorAll('[data-preset]').forEach((b) =>
  b.addEventListener('click', () => {
    const t = state.table;
    const L = t.legal;
    const potAfterCall = t.pot + L.toCall;
    const map = {
      min: L.minRaiseTo,
      half: t.currentBet + Math.round(potAfterCall / 2),
      pot: t.currentBet + potAfterCall,
      max: L.maxRaiseTo,
    };
    state.raiseTo = map[b.dataset.preset];
    renderControls();
  }));

async function leaveTable() {
  const res = await emit('leave', { tableId: state.table.id });
  if (!res.ok) toast(res.error, true);
  else toast('המטבעות חזרו לחשבון שלך');
}

// ---------- כניסה לשולחן ----------

let buyInCtx = null;
function openBuyIn(seat, rebuy = false) {
  const t = state.table;
  const me = rebuy ? t.seats[t.mySeat] : null;
  const max = Math.min(t.maxBuyIn - (me ? me.stack : 0), state.profile.coins);
  const min = rebuy ? Math.min(t.minBuyIn, max) : t.minBuyIn;
  buyInCtx = { seat, rebuy };
  const slider = $('#buyin-slider');
  $('#buyin-error').textContent = '';
  $('#buyin-range').textContent = `בין ${fmt(t.minBuyIn)} ל-${fmt(t.maxBuyIn)} · יש לך ${fmt(state.profile.coins)}`;
  if (max < min || max <= 0) {
    $('#buyin-error').textContent = 'אין מספיק מטבעות לשולחן הזה. נסו שולחן קטן יותר או אספו את הבונוס היומי.';
    $('#buyin-ok').disabled = true;
    slider.disabled = true;
    $('#buyin-value').textContent = fmt(0);
  } else {
    $('#buyin-ok').disabled = false;
    slider.disabled = false;
    slider.min = min;
    slider.max = max;
    slider.step = t.bigBlind;
    slider.value = Math.min(max, Math.max(min, t.bigBlind * 50));
    $('#buyin-value').textContent = fmt(slider.value);
  }
  $('#buyin-ok').textContent = rebuy ? 'להוסיף' : 'שבו לשולחן';
  $('#buyin-dialog').showModal();
}
$('#buyin-slider').addEventListener('input', (e) => ($('#buyin-value').textContent = fmt(e.target.value)));
$('#buyin-dialog').addEventListener('close', async () => {
  if ($('#buyin-dialog').returnValue !== 'ok' || !buyInCtx) return;
  const amount = Number($('#buyin-slider').value);
  const t = state.table;
  const res = buyInCtx.rebuy
    ? await emit('rebuy', { tableId: t.id, amount })
    : await emit('sit', { tableId: t.id, seat: buyInCtx.seat, buyIn: amount });
  if (!res.ok) toast(res.error, true);
});

// ---------- היסטוריה ----------

function renderLog() {
  if ($('#log').hidden) return;
  $('#log-list').replaceChildren(...(state.table?.log || []).map((line) =>
    h('li', { class: line.startsWith('—') ? 'hand' : '' }, line)));
  const ol = $('#log-list');
  ol.scrollTop = ol.scrollHeight;
}
function toggleLog(open) {
  $('#log').hidden = !open;
  $('#log-btn').setAttribute('aria-expanded', String(open));
  if (open) renderLog();
}
$('#log-btn').addEventListener('click', () => toggleLog($('#log').hidden));
$('#log-close').addEventListener('click', () => toggleLog(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleLog(false); });

window.addEventListener('resize', () => state.table && renderTable());
