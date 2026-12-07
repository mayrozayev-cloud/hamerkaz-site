import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

export const START_COINS = 10000;
export const DAILY_BONUS = 2000;
const DAY = 24 * 60 * 60 * 1000;

/**
 * שמירת שחקנים ויתרות מטבעות בקובץ JSON.
 * מטבעות וירטואליים בלבד — אין קנייה ואין פדיון.
 */
export class Store {
  constructor(file) {
    this.file = file;
    this.byToken = new Map();
    this.byId = new Map();
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      for (const p of data.players || []) this.index(p);
    } catch {
      // קובץ לא קיים עדיין
    }
    this._saveTimer = null;
  }

  index(p) {
    this.byToken.set(p.token, p);
    this.byId.set(p.id, p);
  }

  create(name) {
    const p = {
      id: randomUUID(),
      token: randomBytes(24).toString('hex'),
      name,
      coins: START_COINS,
      lastBonus: Date.now(),
      handsPlayed: 0,
      createdAt: Date.now(),
    };
    this.index(p);
    this.save();
    return p;
  }

  get(token) {
    return typeof token === 'string' ? this.byToken.get(token) : undefined;
  }

  getById(id) {
    return this.byId.get(id);
  }

  canClaimBonus(p) {
    return Date.now() - p.lastBonus >= DAY;
  }

  nextBonusAt(p) {
    return p.lastBonus + DAY;
  }

  claimBonus(p) {
    if (!this.canClaimBonus(p)) throw new Error('הבונוס היומי כבר נאסף');
    p.coins += DAILY_BONUS;
    p.lastBonus = Date.now();
    this.save();
    return DAILY_BONUS;
  }

  adjust(id, delta) {
    const p = this.byId.get(id);
    if (!p) return;
    if (p.coins + delta < 0) throw new Error('אין מספיק מטבעות');
    p.coins += delta;
    this.save();
  }

  publicProfile(p) {
    return { id: p.id, name: p.name, coins: p.coins, canClaimBonus: this.canClaimBonus(p), nextBonusAt: this.nextBonusAt(p), bonus: DAILY_BONUS };
  }

  // שמירה מושהית כדי לא לכתוב לדיסק על כל פעולה
  save() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.flush();
    }, 500);
  }

  flush() {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify({ players: [...this.byId.values()] }));
    renameSync(tmp, this.file);
  }
}
