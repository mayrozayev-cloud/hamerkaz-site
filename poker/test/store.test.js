import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/store.js';

const fresh = () => new Store(join(mkdtempSync(join(tmpdir(), 'st-')), 'p.json'));

test('יצירת שחקן, כניסה עם קוד וקוד שגוי', () => {
  const s = fresh();
  const { player, code } = s.createPlayer({ username: 'Dani', coins: 500 });
  assert.match(code, /^\d{6}$/);
  assert.equal(player.coins, 500);
  assert.ok(!JSON.stringify(s.exportData()).includes(code)); // הקוד לא נשמר גלוי
  const { token } = s.login('dani', code); // לא רגיש לאותיות גדולות
  assert.equal(s.fromToken(token).id, player.id);
  assert.throws(() => s.login('dani', '000000x'), /שגויים/);
  assert.throws(() => s.createPlayer({ username: 'DANI' }), /קיים/);
});

test('נעילה אחרי ניסיונות כושלים', () => {
  const s = fresh();
  const { code } = s.createPlayer({ username: 'מיכל', code: '1234' });
  for (let i = 0; i < 8; i++) assert.throws(() => s.login('מיכל', '9999'));
  assert.throws(() => s.login('מיכל', code), /יותר מדי/);
});

test('טעינה והורדה עם יומן, בלי יתרה שלילית', () => {
  const s = fresh();
  const { player } = s.createPlayer({ username: 'יוסי' });
  s.adjust(player.id, 1000, 'מנהל');
  s.adjust(player.id, -300, 'מנהל');
  assert.equal(player.coins, 700);
  assert.throws(() => s.adjust(player.id, -701, 'מנהל'), /אין מספיק/);
  assert.deepEqual(s.ledger.map((r) => r.delta), [1000, -300]);
});

test('חסימה ואיפוס קוד מנתקים סשנים', () => {
  const s = fresh();
  const { player, code } = s.createPlayer({ username: 'רון', code: '4321' });
  const { token } = s.login('רון', code);
  const newCode = s.resetCode(player.id);
  assert.equal(s.fromToken(token), undefined);
  assert.throws(() => s.login('רון', code));
  s.login('רון', newCode);
  s.setBlocked(player.id, true);
  assert.throws(() => s.login('רון', newCode), /חסום/);
});

test('גיבוי ושחזור', () => {
  const a = fresh();
  const { code } = a.createPlayer({ username: 'שירה', code: '5555', coins: 2500 });
  const b = fresh();
  b.importData(JSON.parse(JSON.stringify(a.exportData())));
  assert.equal(b.byUsername('שירה').coins, 2500);
  b.login('שירה', code);
});
