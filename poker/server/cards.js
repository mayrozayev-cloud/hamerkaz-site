import { randomInt } from 'node:crypto';

// קלף = מחרוזת של שני תווים: דרגה (2-9,T,J,Q,K,A) + צורה (s,h,d,c)
export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export function rankValue(card) {
  return RANKS.indexOf(card[0]) + 2; // 2..14
}

export function newDeck() {
  const deck = [];
  for (const r of RANKS) for (const s of SUITS) deck.push(r + s);
  return deck;
}

// ערבוב Fisher-Yates עם מחולל אקראיות קריפטוגרפי
export function shuffle(deck) {
  const d = deck.slice();
  for (let i = d.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export const CATEGORY_NAMES = [
  'קלף גבוה',
  'זוג',
  'שני זוגות',
  'שלישייה',
  'רצף',
  'צבע',
  'פול האוס',
  'רביעייה',
  'רצף צבע',
];

// מדרג יד של 5 קלפים. מחזיר מערך להשוואה לקסיקוגרפית: [קטגוריה, ...שוברי שוויון]
export function rank5(cards) {
  const vals = cards.map(rankValue).sort((a, b) => b - a);
  const suits = cards.map((c) => c[1]);
  const flush = suits.every((s) => s === suits[0]);

  const uniq = [...new Set(vals)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals[0] === 14 && vals[1] === 5) straightHigh = 5; // A-2-3-4-5
  }

  const counts = new Map();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  // מיון לפי כמות ואז לפי ערך
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const byGroup = groups.map((g) => g[0]);

  if (straightHigh && flush) return [8, straightHigh];
  if (groups[0][1] === 4) return [7, ...byGroup];
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, ...byGroup];
  if (flush) return [5, ...vals];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][1] === 3) return [3, ...byGroup];
  if (groups[0][1] === 2 && groups[1][1] === 2) return [2, ...byGroup];
  if (groups[0][1] === 2) return [1, ...byGroup];
  return [0, ...vals];
}

export function compareRanks(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

function combinations(arr, k) {
  const out = [];
  const pick = (start, combo) => {
    if (combo.length === k) return out.push(combo.slice());
    for (let i = start; i < arr.length; i++) {
      combo.push(arr[i]);
      pick(i + 1, combo);
      combo.pop();
    }
  };
  pick(0, []);
  return out;
}

// הולדם: הטוב מבין כל 5 הקלפים מתוך 7 (שימוש חופשי ביד ובשולחן)
// אומהה: חובה בדיוק 2 מהיד ו-3 מהשולחן
export function bestHand(hole, board, variant = 'holdem') {
  let best = null;
  const consider = (five) => {
    const r = rank5(five);
    if (!best || compareRanks(r, best.rank) > 0) best = { rank: r, cards: five };
  };
  if (variant === 'omaha') {
    for (const h of combinations(hole, 2)) for (const b of combinations(board, 3)) consider([...h, ...b]);
  } else {
    for (const five of combinations([...hole, ...board], 5)) consider(five);
  }
  return { ...best, name: CATEGORY_NAMES[best.rank[0]] };
}
