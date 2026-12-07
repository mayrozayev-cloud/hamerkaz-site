const $ = (s) => document.querySelector(s);
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const KEY = 'shulchan.admin';
const ss = {
  get() { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set(v) { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch { /* פרטי */ } },
};

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

let token = ss.get();
let players = [];
let openAmount = null; // {id, sign}
let ledgerFor = null;

let toastTimer;
function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api/admin' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') {
    logout();
    throw new Error('צריך להתחבר שוב');
  }
  if (!res.ok) throw new Error(data.error || 'שגיאה');
  return data;
}

function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}

function logout() {
  token = null;
  ss.set(null);
  showScreen('a-login');
}

$('#a-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#a-login-error').textContent = '';
  try {
    const r = await api('/login', { method: 'POST', body: { password: $('#a-pass').value } });
    token = r.token;
    ss.set(token);
    $('#a-pass').value = '';
    start();
  } catch (err) {
    $('#a-login-error').textContent = err.message;
  }
});
$('#a-logout').addEventListener('click', logout);

async function start() {
  showScreen('a-main');
  await Promise.all([loadPlayers(), loadLedger()]);
}

async function loadPlayers() {
  try {
    players = (await api('/players')).players;
    renderPlayers();
  } catch (e) {
    toast(e.message, true);
  }
}

async function loadLedger() {
  try {
    const q = ledgerFor ? `?player=${encodeURIComponent(ledgerFor.id)}` : '';
    const { ledger } = await api('/ledger' + q);
    $('#a-ledger-title').textContent = ledgerFor ? `היסטוריה: ${ledgerFor.username}` : 'פעולות אחרונות';
    $('#a-ledger-all').hidden = !ledgerFor;
    $('#a-ledger').replaceChildren(
      ...(ledger.length ? ledger.map((r) =>
        h('li', {},
          h('span', { class: 'd ' + (r.delta > 0 ? 'pos' : 'neg') }, (r.delta > 0 ? '+' : '') + fmt(r.delta)),
          h('span', {}, ledgerFor ? r.reason : `${r.username} · ${r.reason}`),
          h('span', { class: 't' }, new Date(r.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })),
        )) : [h('li', { class: 'muted' }, 'אין עדיין פעולות')]),
    );
  } catch (e) {
    toast(e.message, true);
  }
}
$('#a-ledger-all').addEventListener('click', () => { ledgerFor = null; loadLedger(); });

function showCredentials(username, code) {
  const link = location.origin + '/';
  const text = `הוזמנת לשחק פוקר ב"שולחן" 🃏\nכניסה: ${link}\nשם משתמש: ${username}\nקוד: ${code}`;
  const box = $('#a-credentials');
  box.hidden = false;
  box.replaceChildren(
    h('div', { class: 'cred-line' }, 'שם משתמש: ', h('strong', {}, username)),
    h('div', { class: 'cred-line' }, 'קוד: ', h('code', {}, code)),
    h('p', { class: 'warn' }, 'שמרו או שלחו את הקוד עכשיו. אחרי שהחלון ייסגר אי אפשר לראות אותו שוב, רק להחליף לקוד חדש.'),
    h('div', { class: 'row' },
      h('a', { class: 'btn btn-wa', href: 'https://wa.me/?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener' }, 'שליחה בוואטסאפ'),
      h('button', {
        class: 'btn btn-ghost',
        onclick: async () => {
          try { await navigator.clipboard.writeText(text); toast('הועתק'); } catch { toast('לא הצלחתי להעתיק', true); }
        },
      }, 'העתקה'),
      h('button', { class: 'btn btn-ghost', onclick: () => { box.hidden = true; box.replaceChildren(); } }, 'סגירה'),
    ),
  );
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('#a-create').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  $('#a-create-error').textContent = '';
  try {
    const r = await api('/players', {
      method: 'POST',
      body: { username: f.get('username'), code: f.get('code') || undefined, coins: Number(f.get('coins') || 0) },
    });
    e.target.reset();
    showCredentials(r.player.username, r.code);
    await Promise.all([loadPlayers(), loadLedger()]);
  } catch (err) {
    $('#a-create-error').textContent = err.message;
  }
});

$('#a-search').addEventListener('input', renderPlayers);

function renderPlayers() {
  const q = $('#a-search').value.trim().toLowerCase();
  const list = players.filter((p) => !q || p.username.toLowerCase().includes(q));
  const total = players.reduce((a, p) => a + p.coins + (p.atTable ? p.atTable.chips : 0), 0);
  $('#a-total').textContent = fmt(total);
  $('#a-count').textContent = `(${players.length})`;
  $('#a-players').replaceChildren(...list.map(playerEl));
  if (!players.length) $('#a-players').append(h('li', { class: 'muted' }, 'עוד אין שחקנים. צרו את הראשון למעלה.'));
}

function playerEl(p) {
  const sub = [];
  if (p.blocked) sub.push('חסום');
  if (p.atTable) sub.push(`יושב ב${p.atTable.table} עם ${fmt(p.atTable.chips)}`);
  else if (p.online) sub.push('מחובר');
  else sub.push(p.lastLogin ? `נכנס לאחרונה ${new Date(p.lastLogin).toLocaleDateString('he-IL')}` : 'עוד לא נכנס');

  const li = h('li', { class: 'player' + (p.blocked ? ' blocked' : '') },
    h('div', { class: 'p-top' },
      h('div', {},
        h('div', { class: 'p-name' }, h('span', { class: 'p-dot' + (p.online ? ' on' : ''), 'aria-hidden': 'true' }), p.username),
        h('div', { class: 'p-sub' }, sub.join(' · ')),
      ),
      h('div', { class: 'p-coins', 'aria-label': `יתרה ${fmt(p.coins)}` }, fmt(p.coins)),
    ),
    h('div', { class: 'p-actions' },
      h('button', { class: 'btn btn-plus', onclick: () => toggleAmount(p.id, 1) }, '+ טעינה'),
      h('button', { class: 'btn btn-minus', onclick: () => toggleAmount(p.id, -1) }, '− הורדה'),
      h('button', { class: 'btn btn-ghost', onclick: () => { ledgerFor = p; loadLedger(); $('#a-ledger').scrollIntoView({ behavior: 'smooth' }); } }, 'היסטוריה'),
      h('button', { class: 'btn btn-ghost', onclick: () => resetCode(p) }, 'קוד חדש'),
      h('button', { class: 'btn btn-ghost', onclick: () => block(p) }, p.blocked ? 'שחרור' : 'חסימה'),
      h('button', { class: 'btn btn-ghost', onclick: () => remove(p) }, 'מחיקה'),
    ),
  );

  if (openAmount && openAmount.id === p.id) {
    const sign = openAmount.sign;
    const input = h('input', { type: 'number', min: '1', step: '100', inputmode: 'numeric', placeholder: 'סכום', 'aria-label': 'סכום' });
    const note = h('input', { maxlength: '60', placeholder: 'הערה (לא חובה)', 'aria-label': 'הערה' });
    const submit = async () => {
      const amount = Math.floor(Number(input.value));
      if (!(amount > 0)) return toast('הקלידו סכום', true);
      try {
        const r = await api(`/players/${p.id}/coins`, { method: 'POST', body: { delta: sign * amount, note: note.value } });
        toast(`${sign > 0 ? 'נטענו' : 'הורדו'} ${fmt(amount)} · יתרה ${fmt(r.balance)}`);
        openAmount = null;
        await Promise.all([loadPlayers(), loadLedger()]);
      } catch (e) {
        toast(e.message, true);
      }
    };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
    li.append(h('div', { class: 'amount-box' },
      h('div', { class: 'quick' }, [100, 500, 1000, 5000, 10000].map((v) =>
        h('button', { type: 'button', onclick: () => { input.value = v; } }, (sign > 0 ? '+' : '−') + fmt(v)))),
      h('div', { class: 'amount-row' },
        input,
        h('button', { class: 'btn ' + (sign > 0 ? 'btn-plus' : 'btn-minus'), onclick: submit }, sign > 0 ? 'טעינה' : 'הורדה'),
        h('button', { class: 'btn btn-ghost', onclick: () => { openAmount = null; renderPlayers(); } }, 'ביטול')),
      note,
      p.atTable ? h('p', { class: 'p-sub' }, 'השינוי חל על היתרה בחשבון, לא על הצ\'יפים שעל השולחן.') : null,
    ));
    requestAnimationFrame(() => input.focus());
  }
  return li;
}

function toggleAmount(id, sign) {
  openAmount = openAmount && openAmount.id === id && openAmount.sign === sign ? null : { id, sign };
  renderPlayers();
}

async function resetCode(p) {
  if (!confirm(`להחליף את הקוד של ${p.username}? הקוד הישן יפסיק לעבוד והשחקן ינותק.`)) return;
  try {
    const r = await api(`/players/${p.id}/reset-code`, { method: 'POST', body: {} });
    showCredentials(p.username, r.code);
    loadPlayers();
  } catch (e) {
    toast(e.message, true);
  }
}

async function block(p) {
  if (!p.blocked && !confirm(`לחסום את ${p.username}? הוא ינותק ולא יוכל להיכנס.`)) return;
  try {
    await api(`/players/${p.id}/block`, { method: 'POST', body: { blocked: !p.blocked } });
    toast(p.blocked ? 'השחקן שוחרר' : 'השחקן נחסם');
    loadPlayers();
  } catch (e) {
    toast(e.message, true);
  }
}

async function remove(p) {
  if (!confirm(`למחוק את ${p.username} לצמיתות? היתרה שלו (${fmt(p.coins)}) תימחק.`)) return;
  try {
    await api(`/players/${p.id}`, { method: 'DELETE' });
    toast('השחקן נמחק');
    await Promise.all([loadPlayers(), loadLedger()]);
  } catch (e) {
    toast(e.message, true);
  }
}

$('#a-export').addEventListener('click', async () => {
  try {
    const res = await fetch('/api/admin/export', { headers: { authorization: 'Bearer ' + token } });
    if (!res.ok) throw new Error('ההורדה נכשלה');
    const blob = await res.blob();
    const a = h('a', { href: URL.createObjectURL(blob), download: `shulchan-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
  } catch (e) {
    toast(e.message, true);
  }
});

$('#a-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!confirm('השחזור מחליף את כל השחקנים והיתרות הנוכחיים בתוכן הקובץ. להמשיך?')) return;
  try {
    const data = JSON.parse(await file.text());
    const r = await api('/import', { method: 'POST', body: data });
    toast(`שוחזרו ${r.players} שחקנים`);
    await Promise.all([loadPlayers(), loadLedger()]);
  } catch (err) {
    toast(err.message || 'קובץ לא תקין', true);
  }
});

// רענון אוטומטי כל 20 שניות כדי לראות מי מחובר ומי בשולחן
setInterval(() => { if (token && !openAmount && document.visibilityState === 'visible') loadPlayers(); }, 20000);

if (token) start();
else showScreen('a-login');
