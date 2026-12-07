import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rank5, bestHand, compareRanks, newDeck } from '../server/cards.js';
import { Table } from '../server/table.js';

const cmp = (a, b) => compareRanks(rank5(a), rank5(b));

test('דירוג ידיים בסיסי', () => {
  assert.equal(rank5(['As', 'Ks', 'Qs', 'Js', 'Ts'])[0], 8);
  assert.equal(rank5(['9c', '9d', '9h', '9s', '2c'])[0], 7);
  assert.equal(rank5(['9c', '9d', '9h', '2s', '2c'])[0], 6);
  assert.equal(rank5(['2h', '7h', '9h', 'Jh', 'Kh'])[0], 5);
  assert.equal(rank5(['5c', '4d', '3h', '2s', 'Ac'])[0], 4);
  assert.deepEqual(rank5(['5c', '4d', '3h', '2s', 'Ac']), [4, 5]);
  assert.equal(rank5(['9c', '9d', '9h', '3s', '2c'])[0], 3);
  assert.equal(rank5(['9c', '9d', '3h', '3s', '2c'])[0], 2);
  assert.equal(rank5(['9c', '9d', '4h', '3s', '2c'])[0], 1);
  assert.equal(rank5(['Kc', '9d', '4h', '3s', '2c'])[0], 0);
});

test('שוברי שוויון', () => {
  assert.ok(cmp(['6c', '5d', '4h', '3s', '2c'], ['5c', '4d', '3h', '2s', 'Ac']) > 0); // רצף 6 > גלגל
  assert.ok(cmp(['Ac', 'Ad', 'Kh', '3s', '2c'], ['Ac', 'Ad', 'Qh', 'Js', 'Tc']) > 0); // קיקר
  assert.ok(cmp(['Kc', 'Kd', '2h', '2s', '3c'], ['Qc', 'Qd', 'Jh', 'Js', 'Ac']) > 0);
  assert.equal(cmp(['Ac', 'Kd', 'Qh', 'Js', '9c'], ['Ad', 'Kh', 'Qs', 'Jc', '9d']), 0);
});

test('הולדם: היד הטובה מ-7 קלפים', () => {
  const r = bestHand(['Ah', 'Kh'], ['Qh', 'Jh', 'Th', '2c', '3d']);
  assert.equal(r.rank[0], 8);
});

test('אומהה: חובה 2 מהיד ו-3 מהשולחן', () => {
  // 4 לבבות בשולחן ולב אחד ביד — בהולדם זה צבע, באומהה לא
  const hole = ['Ah', 'Kc', 'Qd', 'Js'];
  const board = ['2h', '5h', '8h', '9h', '3c'];
  assert.equal(bestHand(hole, board, 'holdem').rank[0], 5);
  assert.notEqual(bestHand(hole, board, 'omaha').rank[0], 5);
});

// עוזר: חפיסה מסודרת מראש. הקלפים נשלפים מהסוף (pop).
function riggedDeck(drawOrder) {
  const rest = newDeck().filter((c) => !drawOrder.includes(c));
  return () => [...rest, ...drawOrder.slice().reverse()];
}

function makeTable(extra = {}) {
  const left = [];
  const t = new Table({
    id: 't', name: 'בדיקה', smallBlind: 5, bigBlind: 10, maxSeats: 6,
    minBuyIn: 10, maxBuyIn: 100000, timers: false,
    onPlayerLeft: (id, chips) => left.push([id, chips]), ...extra,
  });
  return { t, left };
}

const totalChips = (t) => t.seats.reduce((a, s) => a + (s ? s.stack + s.totalBet : 0), 0);

test('ראש בראש: הדילר שם בליינד קטן ומשחק ראשון לפני הפלופ', () => {
  const { t } = makeTable();
  t.sit('a', 'אבי', 0, 1000);
  t.sit('b', 'בני', 1, 1000);
  t.startHand();
  assert.equal(t.dealer, 0);
  assert.equal(t.seats[0].bet, 5);
  assert.equal(t.seats[1].bet, 10);
  assert.equal(t.toAct, 0);
  t.act('a', 'call');
  assert.equal(t.toAct, 1); // לביג בליינד יש אופציה
  assert.ok(t.legalActions(1).canCheck);
  t.act('b', 'check');
  assert.equal(t.stage, 'flop');
  assert.equal(t.board.length, 3);
  assert.equal(t.toAct, 1); // אחרי הפלופ הביג בליינד ראשון
});

test('קיפול מעביר את הקופה ושומר על סך הצ\'יפים', () => {
  const { t } = makeTable();
  t.sit('a', 'א', 0, 1000);
  t.sit('b', 'ב', 1, 1000);
  t.sit('c', 'ג', 2, 1000);
  t.startHand(); // דילר 0, קטן 1, גדול 2, ראשון 0
  assert.equal(t.toAct, 0);
  t.act('a', 'raise', 30);
  t.act('b', 'fold');
  t.act('c', 'fold');
  assert.equal(t.stage, 'waiting');
  assert.equal(t.seats[0].stack, 1015);
  assert.equal(t.seats[1].stack, 995);
  assert.equal(t.seats[2].stack, 990);
});

test('מינימום העלאה ואכיפת תור', () => {
  const { t } = makeTable();
  t.sit('a', 'א', 0, 1000);
  t.sit('b', 'ב', 1, 1000);
  t.sit('c', 'ג', 2, 1000);
  t.startHand();
  assert.throws(() => t.act('b', 'call'), /התור/);
  assert.throws(() => t.act('a', 'raise', 15), /מינימום/);
  t.act('a', 'raise', 40); // העלאה של 30
  assert.equal(t.legalActions(1).minRaiseTo, 70);
});

test('קופות צד עם שלושה אול-אין', () => {
  // A (100) עם אסים, B (300) עם מלכים, C (1000) עם קלפים חלשים
  const { t } = makeTable({
    deckFactory: riggedDeck([
      // חלוקה מתחילה מהבליינד הקטן (1): B, C, A, B, C, A
      'Kc', '7d', 'Ac', 'Kd', '2s', 'Ad',
      'x', '3h', '8c', '9s', // שריפה + פלופ (x מוחלף)
    ].map((c) => (c === 'x' ? '4c' : c))),
  });
  t.sit('a', 'A', 0, 100);
  t.sit('b', 'B', 1, 300);
  t.sit('c', 'C', 2, 1000);
  const before = totalChips(t);
  t.startHand();
  t.act('a', 'allin');
  t.act('b', 'allin');
  t.act('c', 'call');
  assert.equal(t.stage, 'waiting');
  assert.equal(totalChips(t), before);
  const pots = t.lastResult.pots;
  assert.equal(pots[0].amount, 300); // קופה ראשית 100×3
  assert.equal(pots[1].amount, 400); // קופת צד 200×2
  assert.equal(t.seats[0].stack, 300); // A זוכה בראשית
  assert.equal(t.seats[1].stack, 400); // B זוכה בצד
  assert.equal(t.seats[2].stack, 700);
});

test('הימור שלא הושווה חוזר', () => {
  const { t } = makeTable();
  t.sit('a', 'א', 0, 1000);
  t.sit('b', 'ב', 1, 200);
  t.startHand(); // a דילר=קטן
  t.act('a', 'allin'); // 1000
  t.act('b', 'call'); // 200 אול-אין
  assert.equal(totalChips(t), 1200);
  const s = t.seats.filter(Boolean).map((x) => x.stack).sort((x, y) => x - y);
  assert.ok((s[0] === 0 && s[1] === 1200) || (s[0] === 400 && s[1] === 800) || (s[0] === 600 && s[1] === 600));
});

test('חלוקה שווה בתיקו', () => {
  const { t } = makeTable({
    deckFactory: riggedDeck(['2c', '3d', '2d', '3c', '4h', 'As', 'Ks', 'Qs', '5h', 'Js', '6h', 'Ts']),
  });
  t.sit('a', 'א', 0, 1000);
  t.sit('b', 'ב', 1, 1000);
  t.startHand();
  t.act('a', 'call');
  t.act('b', 'check');
  for (let k = 0; k < 3; k++) {
    t.act(t.seats[t.toAct].playerId, 'check');
    t.act(t.seats[t.toAct].playerId, 'check');
  }
  assert.equal(t.seats[0].stack, 1000);
  assert.equal(t.seats[1].stack, 1000);
});

test('שחקן לא רואה קלפים של אחרים', () => {
  const { t } = makeTable();
  t.sit('a', 'א', 0, 1000);
  t.sit('b', 'ב', 1, 1000);
  t.startHand();
  const v = t.viewFor('a');
  assert.equal(v.seats[0].cards.length, 2);
  assert.ok(v.seats[0].cards.every(Boolean));
  assert.ok(v.seats[1].cards.every((c) => c === null));
  const spectator = t.viewFor('zzz');
  assert.ok(spectator.seats.every((s) => !s || s.cards.every((c) => c === null)));
});

test('עזיבה באמצע יד מקפלת ומחזירה צ\'יפים בסוף', () => {
  const { t, left } = makeTable();
  t.sit('a', 'א', 0, 1000);
  t.sit('b', 'ב', 1, 1000);
  t.sit('c', 'ג', 2, 1000);
  t.startHand();
  t.leave('c'); // ביג בליינד עוזב לא בתורו
  assert.equal(t.seats[2].folded, true);
  t.act('a', 'fold');
  assert.equal(t.stage, 'waiting');
  assert.equal(t.seats[2], null);
  assert.deepEqual(left, [['c', 990]]);
  assert.equal(t.seats[1].stack, 1010);
});

test('אומהה: 4 קלפים ומגבלת פוט', () => {
  const { t } = makeTable({ variant: 'omaha' });
  t.sit('a', 'א', 0, 1000);
  t.sit('b', 'ב', 1, 1000);
  t.sit('c', 'ג', 2, 1000);
  t.startHand();
  assert.equal(t.seats[0].hole.length, 4);
  // קופה 15, השוואה 10 → מקסימום 10 + 15 + 10 = 35
  assert.equal(t.legalActions(0).maxRaiseTo, 35);
});

test('סימולציה: 3000 ידיים אקראיות בלי שגיאות ובלי צ\'יפים שנעלמים', () => {
  for (const variant of ['holdem', 'omaha']) {
    const { t } = makeTable({ variant });
    const n = 6;
    for (let k = 0; k < n; k++) t.sit('p' + k, 'P' + k, k, 200 + k * 150);
    const total = totalChips(t);
    let hands = 0;
    for (let h = 0; h < 1500; h++) {
      // מחזירים שחקנים שנגמרו להם הצ'יפים
      for (const s of t.seats) if (s && s.stack === 0) { s.stack = 300; s.sittingOut = false; }
      const expected = t.seats.reduce((a, s) => a + (s ? s.stack : 0), 0);
      if (t.countEligible() < 2) continue;
      t.startHand();
      hands++;
      let guard = 0;
      while (t.stage !== 'waiting') {
        assert.ok(guard++ < 200, 'לולאה אינסופית');
        const i = t.toAct;
        const p = t.seats[i].playerId;
        const L = t.legalActions(i);
        const r = Math.random();
        if (r < 0.15 && !L.canCheck) t.act(p, 'fold');
        else if (r < 0.3 && L.canRaise) t.act(p, 'allin');
        else if (r < 0.5 && L.canRaise) {
          const to = L.minRaiseTo + Math.floor(Math.random() * (L.maxRaiseTo - L.minRaiseTo + 1));
          t.act(p, 'raise', to);
        } else t.act(p, L.canCheck ? 'check' : 'call');
        assert.equal(totalChips(t), expected);
      }
      assert.equal(t.seats.reduce((a, s) => a + (s ? s.stack : 0), 0), expected);
      assert.ok(t.seats.every((s) => !s || s.stack >= 0));
    }
    assert.ok(hands > 1000);
    assert.ok(total > 0);
  }
});
