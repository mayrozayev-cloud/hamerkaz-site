import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { Server } from 'socket.io';
import { Table } from './table.js';
import { Store } from './store.js';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DISCONNECT_GRACE_MS = 2 * 60 * 1000;

if (ADMIN_PASSWORD.length < 8) console.warn('אזהרה: ADMIN_PASSWORD לא מוגדר (או קצר מ-8 תווים) — לוח המנהל כבוי');

const store = new Store(process.env.DATA_FILE || join(ROOT, 'data', 'players.json'));

// ---------- שולחנות ----------

const TABLE_DEFS = [
  { id: 'beginners', name: 'שולחן מתחילים', variant: 'holdem', smallBlind: 5, bigBlind: 10, maxSeats: 6, minBuyIn: 200, maxBuyIn: 1000 },
  { id: 'holdem-9', name: 'הולדם מלא', variant: 'holdem', smallBlind: 25, bigBlind: 50, maxSeats: 9, minBuyIn: 1000, maxBuyIn: 5000 },
  { id: 'omaha', name: 'אומהה פוט לימיט', variant: 'omaha', smallBlind: 10, bigBlind: 20, maxSeats: 6, minBuyIn: 400, maxBuyIn: 2000 },
  { id: 'high', name: 'היי רולר', variant: 'holdem', smallBlind: 100, bigBlind: 200, maxSeats: 6, minBuyIn: 4000, maxBuyIn: 20000 },
];

const tables = new Map();
for (const def of TABLE_DEFS) {
  const t = new Table({
    ...def,
    onChange: (table) => broadcastTable(table),
    onPlayerLeft: (playerId, chips) => {
      if (chips > 0 && store.getById(playerId)) store.adjust(playerId, chips, `קם/ה מ${def.name}`);
      pushProfile(playerId);
      broadcastLobby();
    },
  });
  tables.set(t.id, t);
}

function tableOfPlayer(playerId) {
  for (const t of tables.values()) if (t.seatOf(playerId) !== -1) return t;
  return null;
}

function chipsOnTable(playerId) {
  const t = tableOfPlayer(playerId);
  if (!t) return null;
  const s = t.seats[t.seatOf(playerId)];
  return { table: t.name, chips: s.stack + s.totalBet };
}

// ---------- HTTP: קבצים סטטיים ו-API מנהל ----------

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'x-frame-options': 'DENY',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS });
  res.end(JSON.stringify(body));
}

async function readJson(req, limit = 2_000_000) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('בקשה גדולה מדי');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('JSON לא תקין');
  }
}

// סשנים של מנהל בזיכרון (מתאפסים בהפעלה מחדש)
const adminSessions = new Map(); // token -> expiresAt
const adminFailures = new Map(); // ip -> {count, until}
const ADMIN_TTL = 12 * 60 * 60 * 1000;

function safeEqual(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}

function isAdmin(req) {
  const m = String(req.headers.authorization || '').match(/^Bearer (\w+)$/);
  const exp = m && adminSessions.get(m[1]);
  if (!exp || exp < Date.now()) return false;
  return true;
}

function adminPlayerView(p) {
  return {
    id: p.id,
    username: p.username,
    coins: p.coins,
    blocked: p.blocked,
    createdAt: p.createdAt,
    lastLogin: p.lastLogin,
    online: socketsByPlayer.has(p.id),
    atTable: chipsOnTable(p.id),
  };
}

// מוציא שחקן מהשולחן ומנתק אותו (חסימה / מחיקה / איפוס קוד)
function kick(playerId, message) {
  const t = tableOfPlayer(playerId);
  if (t) t.leave(playerId);
  for (const s of socketsByPlayer.get(playerId) || []) {
    s.emit('kicked', message);
    s.disconnect(true);
  }
}

async function handleAdmin(req, res, url) {
  if (ADMIN_PASSWORD.length < 8) return sendJson(res, 503, { error: 'לוח המנהל כבוי: צריך להגדיר ADMIN_PASSWORD בשרת' });
  const path = url.pathname.replace(/^\/api\/admin/, '');

  if (path === '/login' && req.method === 'POST') {
    const ip = clientIp(req);
    const f = adminFailures.get(ip);
    if (f && f.until > Date.now()) return sendJson(res, 429, { error: 'יותר מדי ניסיונות. נסו שוב בעוד 15 דקות' });
    const { password } = await readJson(req, 10_000);
    if (!safeEqual(password || '', ADMIN_PASSWORD)) {
      const expired = f && f.until && f.until <= Date.now();
      const count = (expired ? 0 : f?.count || 0) + 1;
      adminFailures.set(ip, { count, until: count >= 5 ? Date.now() + 15 * 60 * 1000 : 0 });
      return sendJson(res, 401, { error: 'סיסמה שגויה' });
    }
    adminFailures.delete(ip);
    const token = randomBytes(24).toString('hex');
    adminSessions.set(token, Date.now() + ADMIN_TTL);
    return sendJson(res, 200, { token });
  }

  if (!isAdmin(req)) return sendJson(res, 401, { error: 'צריך להתחבר כמנהל' });

  if (path === '/players' && req.method === 'GET') {
    const players = [...store.players.values()].map(adminPlayerView).sort((a, b) => a.username.localeCompare(b.username, 'he'));
    return sendJson(res, 200, { players });
  }
  if (path === '/players' && req.method === 'POST') {
    const { username, code, coins } = await readJson(req);
    const { player, code: finalCode } = store.createPlayer({ username, code, coins });
    return sendJson(res, 200, { player: adminPlayerView(player), code: finalCode });
  }
  const m = path.match(/^\/players\/([\w-]+)(\/[\w-]+)?$/);
  if (m) {
    const [, id, action] = m;
    if (!action && req.method === 'DELETE') {
      const p = store.mustGet(id);
      kick(id, 'החשבון נמחק');
      store.deletePlayer(p.id);
      return sendJson(res, 200, { ok: true });
    }
    if (action === '/coins' && req.method === 'POST') {
      const { delta, note } = await readJson(req);
      const reason = 'מנהל' + (note ? `: ${String(note).slice(0, 60)}` : '');
      const balance = store.adjust(id, delta, reason);
      pushProfile(id);
      return sendJson(res, 200, { balance });
    }
    if (action === '/reset-code' && req.method === 'POST') {
      const { code } = await readJson(req);
      store.mustGet(id);
      kick(id, 'הקוד שלך הוחלף. התחברו עם הקוד החדש');
      const newCode = store.resetCode(id, code);
      return sendJson(res, 200, { code: newCode });
    }
    if (action === '/block' && req.method === 'POST') {
      const { blocked } = await readJson(req);
      store.mustGet(id);
      if (blocked) kick(id, 'החשבון נחסם');
      store.setBlocked(id, blocked);
      return sendJson(res, 200, { ok: true });
    }
  }
  if (path === '/ledger' && req.method === 'GET') {
    const pid = url.searchParams.get('player');
    const rows = (pid ? store.ledger.filter((r) => r.playerId === pid) : store.ledger).slice(-300).reverse();
    return sendJson(res, 200, { ledger: rows });
  }
  if (path === '/export' && req.method === 'GET') {
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="shulchan-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      'cache-control': 'no-store',
      ...SECURITY_HEADERS,
    });
    return res.end(JSON.stringify(store.exportData()));
  }
  if (path === '/import' && req.method === 'POST') {
    if ([...tables.values()].some((t) => t.seats.some(Boolean))) throw new Error('אפשר לשחזר גיבוי רק כשאין אף אחד בשולחנות');
    const data = await readJson(req, 20_000_000);
    for (const ids of socketsByPlayer.keys()) kick(ids, 'השרת שוחזר מגיבוי. התחברו מחדש');
    store.importData(data);
    broadcastLobby();
    return sendJson(res, 200, { ok: true, players: store.players.size });
  }
  return sendJson(res, 404, { error: 'לא נמצא' });
}

const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      return res.end('ok');
    }
    if (url.pathname.startsWith('/api/admin')) return await handleAdmin(req, res, url);
  } catch (e) {
    return sendJson(res, 400, { error: e.message || 'שגיאה' });
  }

  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  if (path === '/admin') path = '/admin.html';
  const file = join(PUBLIC, path);
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] || 'application/octet-stream',
      'cache-control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=300',
      ...SECURITY_HEADERS,
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('לא נמצא');
  }
});

const io = new Server(httpServer, { serveClient: true, pingInterval: 10000, pingTimeout: 8000 });

// playerId -> Set<socket>
const socketsByPlayer = new Map();
const disconnectTimers = new Map();

function lobbyList() {
  return [...tables.values()].map((t) => t.summary());
}

let lobbyPending = false;
function broadcastLobby() {
  if (lobbyPending) return;
  lobbyPending = true;
  setImmediate(() => {
    lobbyPending = false;
    io.to('players').emit('lobby', lobbyList());
  });
}

const pendingTables = new Set();
function broadcastTable(table) {
  if (pendingTables.has(table)) return;
  pendingTables.add(table);
  setImmediate(() => {
    pendingTables.delete(table);
    const room = io.sockets.adapter.rooms.get('table:' + table.id);
    if (!room) return;
    for (const sid of room) {
      const s = io.sockets.sockets.get(sid);
      if (s) s.emit('table', table.viewFor(s.data.playerId));
    }
  });
}

function pushProfile(playerId) {
  const p = store.getById(playerId);
  if (!p) return;
  for (const s of socketsByPlayer.get(playerId) || []) s.emit('profile', store.publicProfile(p));
}

io.on('connection', (socket) => {
  let tokens = 20;
  const refill = setInterval(() => (tokens = Math.min(20, tokens + 5)), 1000);

  const handle = (event, fn) =>
    socket.on(event, async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (--tokens < 0) return reply({ ok: false, error: 'יותר מדי פעולות, נסו שוב בעוד רגע' });
      try {
        const result = await fn(payload || {});
        reply({ ok: true, ...(result || {}) });
      } catch (e) {
        reply({ ok: false, error: e.message || 'שגיאה' });
      }
    });

  const requirePlayer = () => {
    const p = socket.data.playerId && store.getById(socket.data.playerId);
    if (!p || p.blocked) throw new Error('צריך להתחבר קודם');
    return p;
  };

  const getTable = (id) => {
    const t = tables.get(id);
    if (!t) throw new Error('שולחן לא קיים');
    return t;
  };

  const attach = (p) => {
    socket.data.playerId = p.id;
    socket.join('players');
    if (!socketsByPlayer.has(p.id)) socketsByPlayer.set(p.id, new Set());
    socketsByPlayer.get(p.id).add(socket);
    clearTimeout(disconnectTimers.get(p.id));
    disconnectTimers.delete(p.id);
    const t = tableOfPlayer(p.id);
    if (t) t.setConnected(p.id, true);
    return { profile: store.publicProfile(p), lobby: lobbyList(), seatedAt: t ? t.id : null };
  };

  // חזרה עם טוקן שמור
  handle('hello', ({ token }) => {
    const p = store.fromToken(token);
    if (!p) return { needLogin: true };
    return attach(p);
  });

  handle('login', ({ username, code }) => {
    const { token, player } = store.login(String(username || ''), String(code || ''));
    return { token, ...attach(player) };
  });

  handle('logout', ({ token }) => {
    store.logout(token);
    socket.disconnect(true);
  });

  handle('watch', ({ tableId }) => {
    requirePlayer();
    const t = getTable(tableId);
    for (const room of socket.rooms) if (room.startsWith('table:')) socket.leave(room);
    socket.join('table:' + t.id);
    socket.emit('table', t.viewFor(socket.data.playerId));
  });

  handle('unwatch', () => {
    for (const room of socket.rooms) if (room.startsWith('table:')) socket.leave(room);
  });

  handle('sit', ({ tableId, seat, buyIn }) => {
    const p = requirePlayer();
    const t = getTable(tableId);
    const other = tableOfPlayer(p.id);
    if (other && other !== t) throw new Error('אתם כבר יושבים בשולחן אחר');
    buyIn = Math.floor(Number(buyIn));
    if (!(buyIn > 0)) throw new Error('סכום לא תקין');
    if (p.coins < buyIn) throw new Error('אין מספיק מטבעות');
    if (buyIn < t.minBuyIn || buyIn > t.maxBuyIn) throw new Error('סכום כניסה לא תקין');
    const seatIndex = seat == null ? null : Math.floor(Number(seat));
    store.adjust(p.id, -buyIn, `ישב/ה ב${t.name}`);
    try {
      t.sit(p.id, p.name, seatIndex, buyIn);
    } catch (e) {
      store.adjust(p.id, buyIn, 'החזר: הישיבה נכשלה');
      throw e;
    }
    pushProfile(p.id);
    broadcastLobby();
  });

  handle('rebuy', ({ tableId, amount }) => {
    const p = requirePlayer();
    const t = getTable(tableId);
    amount = Math.floor(Number(amount));
    if (!(amount > 0)) throw new Error('סכום לא תקין');
    if (p.coins < amount) throw new Error('אין מספיק מטבעות');
    store.adjust(p.id, -amount, `הוסיף/ה צ'יפים ב${t.name}`);
    try {
      t.addChips(p.id, amount);
      t.setSittingOut(p.id, false);
    } catch (e) {
      store.adjust(p.id, amount, 'החזר: ההוספה נכשלה');
      throw e;
    }
    pushProfile(p.id);
  });

  handle('act', ({ tableId, type, amount }) => {
    const p = requirePlayer();
    getTable(tableId).act(p.id, String(type), amount);
  });

  handle('sitout', ({ tableId, value }) => {
    const p = requirePlayer();
    getTable(tableId).setSittingOut(p.id, !!value);
  });

  handle('leave', ({ tableId }) => {
    const p = requirePlayer();
    getTable(tableId).leave(p.id);
    broadcastLobby();
  });

  socket.on('disconnect', () => {
    clearInterval(refill);
    const id = socket.data.playerId;
    if (!id) return;
    const set = socketsByPlayer.get(id);
    set?.delete(socket);
    if (set && set.size > 0) return;
    socketsByPlayer.delete(id);
    const t = tableOfPlayer(id);
    if (!t) return;
    t.setConnected(id, false);
    disconnectTimers.set(
      id,
      setTimeout(() => {
        disconnectTimers.delete(id);
        if (!socketsByPlayer.has(id)) {
          const tt = tableOfPlayer(id);
          if (tt) tt.leave(id);
          broadcastLobby();
        }
      }, DISCONNECT_GRACE_MS),
    );
  });
});

// כיבוי מסודר: מחזירים צ'יפים מהשולחנות לחשבונות ושומרים
function shutdown() {
  for (const t of tables.values()) {
    t.stopClock();
    t.seats.forEach((s) => {
      const chips = s ? s.stack + s.totalBet : 0;
      if (chips > 0 && store.getById(s.playerId)) store.adjust(s.playerId, chips, 'החזר: השרת נסגר');
    });
  }
  store.flush();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

httpServer.listen(PORT, () => console.log(`שולחן פוקר רץ על http://localhost:${PORT}`));
