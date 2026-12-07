import { randomBytes, randomUUID, scryptSync, timingSafeEqual, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const LEDGER_MAX = 5000;
const LOCK_AFTER = 8; // ניסיונות כושלים
const LOCK_MS = 10 * 60 * 1000;

const norm = (u) => String(u || '').trim().toLowerCase();

function hashCode(code, salt) {
  return scryptSync(String(code), salt, 32).toString('hex');
}

export function generateCode() {
  // 6 ספרות — קל להקליד בטלפון
  return String(randomInt(0, 1000000)).padStart(6, '0');
}

export function cleanUsername(raw) {
  const name = String(raw || '')
    .replace(/[<>"'`\u0000-\u001f‎‏‪-‮]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 2 || name.length > 16) throw new Error('שם משתמש: 2 עד 16 תווים');
  return name;
}

/**
 * שחקנים, כניסות ויתרות מטבעות. רק המנהל יוצר שחקנים וקובע יתרות.
 * מטבעות וירטואליים בלבד — אין בקוד שום מנגנון פדיון.
 */
export class Store {
  constructor(file) {
    this.file = file;
    this.players = new Map(); // id -> player
    this.sessions = new Map(); // token -> playerId
    this.ledger = [];
    this.failures = new Map(); // username -> {count, until}
    try {
      this.load(JSON.parse(readFileSync(file, 'utf8')));
    } catch {
      // אין עדיין קובץ
    }
    this._saveTimer = null;
  }

  load(data) {
    this.players.clear();
    this.sessions.clear();
    for (const p of data.players || []) {
      if (!p.codeHash) continue; // פורמט ישן בלי קוד — מדלגים
      this.players.set(p.id, p);
    }
    for (const [token, id] of Object.entries(data.sessions || {})) if (this.players.has(id)) this.sessions.set(token, id);
    this.ledger = Array.isArray(data.ledger) ? data.ledger.slice(-LEDGER_MAX) : [];
  }

  byUsername(username) {
    const key = norm(username);
    for (const p of this.players.values()) if (norm(p.username) === key) return p;
    return undefined;
  }

  getById(id) {
    return this.players.get(id);
  }

  // ---------- פעולות מנהל ----------

  createPlayer({ username, code, coins = 0 }) {
    username = cleanUsername(username);
    if (this.byUsername(username)) throw new Error('שם המשתמש כבר קיים');
    code = code ? String(code).trim() : generateCode();
    if (code.length < 4 || code.length > 20) throw new Error('קוד: 4 עד 20 תווים');
    coins = Math.floor(Number(coins) || 0);
    if (coins < 0) throw new Error('יתרה לא יכולה להיות שלילית');
    const salt = randomBytes(16).toString('hex');
    const p = {
      id: randomUUID(),
      username,
      name: username,
      salt,
      codeHash: hashCode(code, salt),
      coins: 0,
      blocked: false,
      createdAt: Date.now(),
      lastLogin: null,
    };
    this.players.set(p.id, p);
    if (coins) this.adjust(p.id, coins, 'טעינה ראשונה');
    this.save();
    return { player: p, code };
  }

  resetCode(id, code) {
    const p = this.mustGet(id);
    code = code ? String(code).trim() : generateCode();
    if (code.length < 4 || code.length > 20) throw new Error('קוד: 4 עד 20 תווים');
    p.salt = randomBytes(16).toString('hex');
    p.codeHash = hashCode(code, p.salt);
    this.logoutAll(id);
    this.save();
    return code;
  }

  setBlocked(id, blocked) {
    const p = this.mustGet(id);
    p.blocked = !!blocked;
    if (blocked) this.logoutAll(id);
    this.save();
  }

  deletePlayer(id) {
    this.mustGet(id);
    this.logoutAll(id);
    this.players.delete(id);
    this.save();
  }

  mustGet(id) {
    const p = this.players.get(id);
    if (!p) throw new Error('שחקן לא נמצא');
    return p;
  }

  // שינוי יתרה עם רישום ביומן. reason מתאר מי/למה.
  adjust(id, delta, reason) {
    const p = this.mustGet(id);
    delta = Math.trunc(Number(delta));
    if (!Number.isFinite(delta) || delta === 0) throw new Error('סכום לא תקין');
    if (p.coins + delta < 0) throw new Error('אין מספיק מטבעות');
    p.coins += delta;
    this.ledger.push({ at: Date.now(), playerId: p.id, username: p.username, delta, balance: p.coins, reason });
    if (this.ledger.length > LEDGER_MAX) this.ledger.shift();
    this.save();
    return p.coins;
  }

  // ---------- כניסת שחקן ----------

  login(username, code) {
    const key = norm(username);
    const f = this.failures.get(key);
    if (f && f.until > Date.now()) throw new Error('יותר מדי ניסיונות. נסו שוב בעוד כמה דקות');
    const p = this.byUsername(username);
    const ok = p && timingSafeEqual(Buffer.from(hashCode(code, p.salt), 'hex'), Buffer.from(p.codeHash, 'hex'));
    if (!ok) {
      const expired = f && f.until && f.until <= Date.now();
      const count = (expired ? 0 : f?.count || 0) + 1;
      this.failures.set(key, { count, until: count >= LOCK_AFTER ? Date.now() + LOCK_MS : 0 });
      throw new Error('שם משתמש או קוד שגויים');
    }
    if (p.blocked) throw new Error('החשבון חסום. פנו למנהל');
    this.failures.delete(key);
    const token = randomBytes(24).toString('hex');
    this.sessions.set(token, p.id);
    p.lastLogin = Date.now();
    this.save();
    return { token, player: p };
  }

  fromToken(token) {
    const id = typeof token === 'string' && this.sessions.get(token);
    const p = id && this.players.get(id);
    return p && !p.blocked ? p : undefined;
  }

  logout(token) {
    this.sessions.delete(token);
    this.save();
  }

  logoutAll(id) {
    for (const [t, pid] of this.sessions) if (pid === id) this.sessions.delete(t);
  }

  publicProfile(p) {
    return { id: p.id, name: p.name, coins: p.coins };
  }

  // ---------- גיבוי ----------

  exportData() {
    return {
      version: 2,
      exportedAt: Date.now(),
      players: [...this.players.values()],
      ledger: this.ledger,
    };
  }

  importData(data) {
    if (!data || data.version !== 2 || !Array.isArray(data.players)) throw new Error('קובץ גיבוי לא תקין');
    this.load({ players: data.players, ledger: data.ledger, sessions: {} });
    this.flush();
  }

  save() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.flush();
    }, 300);
  }

  flush() {
    clearTimeout(this._saveTimer);
    this._saveTimer = null;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify({ ...this.exportData(), sessions: Object.fromEntries(this.sessions) }));
    renameSync(tmp, this.file);
  }
}
