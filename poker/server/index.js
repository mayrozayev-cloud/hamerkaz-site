import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { Table } from './table.js';
import { Store } from './store.js';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const DISCONNECT_GRACE_MS = 2 * 60 * 1000;

const store = new Store(process.env.DATA_FILE || join(ROOT, 'data', 'players.json'));

// ---------- שרת קבצים סטטיים ----------

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
};

const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end('ok');
  }
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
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
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'same-origin',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('לא נמצא');
  }
});

const io = new Server(httpServer, { serveClient: true, pingInterval: 10000, pingTimeout: 8000 });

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
      if (chips > 0) store.adjust(playerId, chips);
      pushProfile(playerId);
      broadcastLobby();
    },
  });
  tables.set(t.id, t);
}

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
    io.emit('lobby', lobbyList());
  });
}

const pendingTables = new Set();
function broadcastTable(table) {
  // מאחדים כמה שינויים באותו טיק לשידור אחד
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

function tableOfPlayer(playerId) {
  for (const t of tables.values()) if (t.seatOf(playerId) !== -1) return t;
  return null;
}

function cleanName(raw) {
  const name = String(raw || '')
    .replace(/[<>"'`\u0000-\u001f‎‏‪-‮]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  if (name.length < 2) throw new Error('שם חייב להיות לפחות 2 תווים');
  return name;
}

// ---------- חיבורים ----------

io.on('connection', (socket) => {
  // מגבלת קצב פשוטה נגד הצפה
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
    if (!p) throw new Error('צריך להתחבר קודם');
    return p;
  };

  const getTable = (id) => {
    const t = tables.get(id);
    if (!t) throw new Error('שולחן לא קיים');
    return t;
  };

  handle('hello', ({ token, name }) => {
    let p = store.get(token);
    if (!p) {
      if (!name) return { needName: true };
      p = store.create(cleanName(name));
    }
    socket.data.playerId = p.id;
    if (!socketsByPlayer.has(p.id)) socketsByPlayer.set(p.id, new Set());
    socketsByPlayer.get(p.id).add(socket);
    clearTimeout(disconnectTimers.get(p.id));
    disconnectTimers.delete(p.id);
    const t = tableOfPlayer(p.id);
    if (t) t.setConnected(p.id, true);
    return { token: p.token, profile: store.publicProfile(p), lobby: lobbyList(), seatedAt: t ? t.id : null };
  });

  handle('rename', ({ name }) => {
    const p = requirePlayer();
    if (tableOfPlayer(p.id)) throw new Error('אפשר לשנות שם רק מחוץ לשולחן');
    p.name = cleanName(name);
    store.save();
    pushProfile(p.id);
  });

  handle('bonus', () => {
    const p = requirePlayer();
    const amount = store.claimBonus(p);
    pushProfile(p.id);
    return { amount };
  });

  handle('watch', ({ tableId }) => {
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
    const seatIndex = seat == null ? null : Math.floor(Number(seat));
    store.adjust(p.id, -buyIn);
    try {
      t.sit(p.id, p.name, seatIndex, buyIn);
    } catch (e) {
      store.adjust(p.id, buyIn); // מחזירים אם הישיבה נכשלה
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
    store.adjust(p.id, -amount);
    try {
      t.addChips(p.id, amount);
      t.setSittingOut(p.id, false);
    } catch (e) {
      store.adjust(p.id, amount);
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
    // אחרי 2 דקות בלי חיבור — קמים מהשולחן והצ'יפים חוזרים לחשבון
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
      if (s) store.byId.get(s.playerId) && (store.byId.get(s.playerId).coins += s.stack + s.totalBet);
    });
  }
  store.flush();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

httpServer.listen(PORT, () => console.log(`שולחן פוקר רץ על http://localhost:${PORT}`));
