import { newDeck, shuffle, bestHand, compareRanks } from './cards.js';

const STREETS = ['preflop', 'flop', 'turn', 'river'];

/**
 * שולחן פוקר אחד. כל הלוגיקה רצה בשרת; הלקוח מקבל רק תצוגה.
 * options.timers=false מכבה טיימרים (לבדיקות).
 */
export class Table {
  constructor({
    id,
    name,
    variant = 'holdem',
    smallBlind,
    bigBlind,
    maxSeats = 6,
    minBuyIn = bigBlind * 20,
    maxBuyIn = bigBlind * 100,
    actionTimeoutMs = 20000,
    nextHandDelayMs = 4000,
    timers = true,
    deckFactory = () => shuffle(newDeck()),
    onChange = () => {},
    onPlayerLeft = () => {},
  }) {
    Object.assign(this, { id, name, variant, smallBlind, bigBlind, maxSeats, minBuyIn, maxBuyIn });
    this.opts = { actionTimeoutMs, nextHandDelayMs, timers, deckFactory };
    this.onChange = onChange;
    this.onPlayerLeft = onPlayerLeft; // (playerId, chipsReturned)
    this.seats = Array(maxSeats).fill(null);
    this.dealer = -1;
    this.handNo = 0;
    this.resetHandState();
    this.lastResult = null;
    this.log = [];
    this._actionTimer = null;
    this._nextHandTimer = null;
  }

  resetHandState() {
    this.stage = 'waiting';
    this.board = [];
    this.deck = [];
    this.toAct = -1;
    this.currentBet = 0;
    this.minRaise = this.bigBlind;
    this.actionDeadline = null;
  }

  // ---------- ניהול שחקנים ----------

  seatOf(playerId) {
    return this.seats.findIndex((s) => s && s.playerId === playerId);
  }

  sit(playerId, name, seatIndex, buyIn) {
    if (this.seatOf(playerId) !== -1) throw new Error('כבר יושב בשולחן');
    if (seatIndex == null) seatIndex = this.seats.findIndex((s) => !s);
    if (seatIndex < 0 || seatIndex >= this.maxSeats || this.seats[seatIndex]) throw new Error('המושב תפוס');
    if (!(buyIn >= this.minBuyIn && buyIn <= this.maxBuyIn)) throw new Error('סכום כניסה לא תקין');
    // שמות כפולים בשולחן מקבלים מספר כדי שיהיה ברור מי זה מי
    const taken = new Set(this.seats.filter(Boolean).map((x) => x.name));
    let unique = name;
    for (let k = 2; taken.has(unique); k++) unique = `${name} ${k}`;
    name = unique;
    this.seats[seatIndex] = {
      playerId,
      name,
      stack: buyIn,
      hole: [],
      bet: 0,
      totalBet: 0,
      folded: true, // לא משתתף ביד שכבר רצה
      allIn: false,
      inHand: false,
      acted: false,
      actedAtBet: null,
      sittingOut: false,
      timeouts: 0,
      connected: true,
      leaving: false,
      showCards: false,
    };
    this.addLog(`${name} התיישב/ה עם ${fmt(buyIn)}`);
    this.maybeScheduleHand();
    this.changed();
    return seatIndex;
  }

  // עזיבה: אם באמצע יד, מקפל ומסיר בסוף היד
  leave(playerId) {
    const i = this.seatOf(playerId);
    if (i === -1) return;
    const s = this.seats[i];
    if (this.stage === 'showdown') {
      s.leaving = true; // יוסר בניקוי שאחרי היד
      return;
    }
    if (s.inHand && !s.folded && this.stage !== 'waiting') {
      s.leaving = true;
      if (this.toAct === i) this.act(playerId, 'fold');
      else {
        s.folded = true;
        this.addLog(`${s.name} קיפל/ה ועזב/ה`);
        this.afterFoldOutOfTurn();
      }
      return;
    }
    this.removeSeat(i);
  }

  removeSeat(i) {
    const s = this.seats[i];
    if (!s) return;
    this.seats[i] = null;
    this.addLog(`${s.name} קם/ה מהשולחן`);
    this.onPlayerLeft(s.playerId, s.stack);
    this.changed();
  }

  setConnected(playerId, connected) {
    const i = this.seatOf(playerId);
    if (i === -1) return;
    this.seats[i].connected = connected;
    this.changed();
  }

  setSittingOut(playerId, value) {
    const i = this.seatOf(playerId);
    if (i === -1) return;
    const s = this.seats[i];
    s.sittingOut = value;
    if (!value) s.timeouts = 0;
    this.maybeScheduleHand();
    this.changed();
  }

  addChips(playerId, amount) {
    const i = this.seatOf(playerId);
    if (i === -1) throw new Error('לא יושב בשולחן');
    const s = this.seats[i];
    if (s.inHand && this.stage !== 'waiting') throw new Error('אפשר להוסיף צ\'יפים רק בין ידיים');
    if (s.stack + amount > this.maxBuyIn) throw new Error('מעבר למקסימום בשולחן');
    s.stack += amount;
    this.maybeScheduleHand();
    this.changed();
  }

  // ---------- מחזור יד ----------

  eligibleForHand(i) {
    const s = this.seats[i];
    return s && !s.sittingOut && !s.leaving && s.stack > 0 && s.connected;
  }

  nextIndex(from, pred) {
    for (let k = 1; k <= this.maxSeats; k++) {
      const i = (from + k + this.maxSeats) % this.maxSeats;
      if (pred(i)) return i;
    }
    return -1;
  }

  countEligible() {
    return this.seats.filter((_, i) => this.eligibleForHand(i)).length;
  }

  maybeScheduleHand() {
    if (!this.opts.timers) return;
    if (this.stage !== 'waiting' || this._nextHandTimer) return;
    if (this.countEligible() < 2) return;
    this._nextHandTimer = setTimeout(() => {
      this._nextHandTimer = null;
      if (this.stage === 'waiting' && this.countEligible() >= 2) this.startHand();
    }, this.opts.nextHandDelayMs);
  }

  startHand() {
    if (this.stage !== 'waiting') throw new Error('יד כבר רצה');
    if (this.countEligible() < 2) throw new Error('צריך לפחות 2 שחקנים');
    this.resetHandState();
    this.handNo++;
    this.lastResult = null;
    for (let i = 0; i < this.maxSeats; i++) {
      const s = this.seats[i];
      if (!s) continue;
      const playing = this.eligibleForHand(i);
      Object.assign(s, {
        hole: [], bet: 0, totalBet: 0, allIn: false, acted: false, actedAtBet: null,
        inHand: playing, folded: !playing, showCards: false,
      });
    }
    const inHand = (i) => this.seats[i] && this.seats[i].inHand;
    this.dealer = this.nextIndex(this.dealer, inHand);
    const players = this.seats.filter((s) => s && s.inHand).length;
    let sb, bb;
    if (players === 2) {
      sb = this.dealer; // בראש בראש הדילר הוא הבליינד הקטן
      bb = this.nextIndex(sb, inHand);
    } else {
      sb = this.nextIndex(this.dealer, inHand);
      bb = this.nextIndex(sb, inHand);
    }
    this.sbSeat = sb;
    this.bbSeat = bb;
    this.deck = this.opts.deckFactory();
    const cardsEach = this.variant === 'omaha' ? 4 : 2;
    for (let c = 0; c < cardsEach; c++) {
      let i = sb;
      do {
        this.seats[i].hole.push(this.deck.pop());
        i = this.nextIndex(i, inHand);
      } while (i !== sb);
    }
    this.stage = 'preflop';
    this.addLog(`— יד #${this.handNo} —`);
    this.postBlind(sb, this.smallBlind, 'בליינד קטן');
    this.postBlind(bb, this.bigBlind, 'בליינד גדול');
    this.currentBet = this.bigBlind;
    this.minRaise = this.bigBlind;
    this.toAct = this.nextIndex(bb, (i) => this.canAct(i));
    if (this.toAct === -1 || this.activeNonAllIn() === 0 || this.roundComplete()) {
      this.advance();
    } else {
      this.startClock();
      this.changed();
    }
  }

  postBlind(i, amount, label) {
    const s = this.seats[i];
    const paid = Math.min(amount, s.stack);
    this.putChips(s, paid);
    this.addLog(`${s.name} שם/ה ${label} ${fmt(paid)}`);
  }

  putChips(s, amount) {
    s.stack -= amount;
    s.bet += amount;
    s.totalBet += amount;
    if (s.stack === 0) s.allIn = true;
  }

  canAct(i) {
    const s = this.seats[i];
    return !!s && s.inHand && !s.folded && !s.allIn;
  }

  livePlayers() {
    return this.seats.filter((s) => s && s.inHand && !s.folded);
  }

  activeNonAllIn() {
    return this.seats.filter((s) => s && s.inHand && !s.folded && !s.allIn).length;
  }

  roundComplete() {
    return this.seats.every((s) => !s || !s.inHand || s.folded || s.allIn || (s.acted && s.bet === this.currentBet));
  }

  // מה מותר לשחקן שתורו לשחק
  legalActions(i) {
    if (i !== this.toAct || !this.canAct(i)) return null;
    const s = this.seats[i];
    const toCall = Math.min(this.currentBet - s.bet, s.stack);
    const maxTo = s.bet + s.stack;
    const reopened = s.actedAtBet === null || this.currentBet - s.actedAtBet >= this.minRaise;
    const othersCanRespond = this.seats.some((o, k) => k !== i && this.canAct(k));
    const canRaise = reopened && maxTo > this.currentBet && othersCanRespond;
    let minTo = this.currentBet + this.minRaise;
    if (this.currentBet === 0) minTo = this.bigBlind;
    let raiseMax = maxTo;
    if (this.variant === 'omaha') {
      // פוט לימיט: מקסימום = הקופה אחרי השוואה + גובה ההשוואה
      const pot = this.seats.reduce((a, o) => a + (o ? o.totalBet : 0), 0);
      const callAmt = this.currentBet - s.bet;
      raiseMax = Math.min(maxTo, this.currentBet + pot + callAmt);
    }
    return {
      canCheck: toCall === 0,
      toCall,
      canRaise,
      minRaiseTo: Math.min(minTo, maxTo),
      maxRaiseTo: raiseMax,
      isBet: this.currentBet === 0,
    };
  }

  act(playerId, type, amount) {
    const i = this.seatOf(playerId);
    if (i === -1 || i !== this.toAct) throw new Error('לא התור שלך');
    const s = this.seats[i];
    const legal = this.legalActions(i);
    if (!legal) throw new Error('לא התור שלך');

    if (type === 'fold') {
      s.folded = true;
      this.addLog(`${s.name} קיפל/ה`);
    } else if (type === 'check') {
      if (!legal.canCheck) throw new Error('אי אפשר לבדוק, יש הימור');
      this.addLog(`${s.name} בדק/ה`);
    } else if (type === 'call') {
      if (legal.toCall === 0) throw new Error('אין מה להשוות');
      this.putChips(s, legal.toCall);
      this.addLog(`${s.name} השווה/תה ${fmt(legal.toCall)}${s.allIn ? ' (אול-אין)' : ''}`);
    } else if (type === 'raise' || type === 'allin') {
      // באומהה "אול-אין" מוגבל לגודל הקופה
      let to = type === 'allin' ? Math.min(s.bet + s.stack, legal.maxRaiseTo) : Math.floor(Number(amount));
      if (!Number.isFinite(to)) throw new Error('סכום לא תקין');
      const isAllIn = to === s.bet + s.stack;
      if (type === 'allin' && !legal.canRaise) {
        // אול-אין כשהעלאה לא מותרת = השוואה
        if (legal.toCall === 0) throw new Error('אי אפשר להעלות');
        return this.act(playerId, 'call');
      }
      if (!legal.canRaise) throw new Error('אי אפשר להעלות כרגע');
      if (to > legal.maxRaiseTo) throw new Error('מעל המקסימום');
      if (to < legal.minRaiseTo && !isAllIn) throw new Error(`מינימום ${fmt(legal.minRaiseTo)}`);
      if (to <= this.currentBet) {
        // אול-אין שקטן מההימור הנוכחי = השוואה חלקית
        if (isAllIn) return this.act(playerId, 'call');
        throw new Error('סכום נמוך מדי');
      }
      const raiseSize = to - this.currentBet;
      const wasBet = this.currentBet === 0;
      this.putChips(s, to - s.bet);
      if (raiseSize >= this.minRaise) {
        this.minRaise = raiseSize; // העלאה מלאה פותחת מחדש את ההימורים
      }
      this.currentBet = to;
      for (const [k, o] of this.seats.entries()) if (o && k !== i && this.canAct(k)) o.acted = false;
      this.addLog(`${s.name} ${wasBet ? 'הימר/ה' : 'העלה/תה ל-'}${wasBet ? ' ' : ''}${fmt(to)}${s.allIn ? ' (אול-אין)' : ''}`);
    } else {
      throw new Error('פעולה לא מוכרת');
    }
    s.acted = true;
    s.actedAtBet = this.currentBet;
    if (type !== 'fold') s.timeouts = 0;
    this.stopClock();
    this.afterAction(i);
  }

  afterFoldOutOfTurn() {
    if (this.livePlayers().length === 1) {
      this.stopClock();
      this.finishHand();
    } else if (this.roundComplete()) {
      this.stopClock();
      this.advance();
    } else this.changed();
  }

  afterAction(i) {
    if (this.livePlayers().length === 1) return this.finishHand();
    if (this.roundComplete()) return this.advance();
    this.toAct = this.nextIndex(i, (k) => this.canAct(k));
    this.startClock();
    this.changed();
  }

  // סיום סבב הימורים ומעבר לרחוב הבא
  advance() {
    for (const s of this.seats) if (s) { s.bet = 0; s.acted = false; s.actedAtBet = null; }
    this.currentBet = 0;
    this.minRaise = this.bigBlind;
    if (this.livePlayers().length === 1) return this.finishHand();

    const idx = STREETS.indexOf(this.stage);
    if (idx === STREETS.length - 1) return this.finishHand();
    this.stage = STREETS[idx + 1];
    const n = this.stage === 'flop' ? 3 : 1;
    this.deck.pop(); // שריפה
    for (let k = 0; k < n; k++) this.board.push(this.deck.pop());
    this.addLog(`${streetName(this.stage)}: ${this.board.join(' ')}`);

    if (this.activeNonAllIn() <= 1) {
      // כולם באול-אין — פותחים את כל הקלפים
      for (const s of this.livePlayers()) s.showCards = true;
      return this.advance();
    }
    this.toAct = this.nextIndex(this.dealer, (k) => this.canAct(k));
    this.startClock();
    this.changed();
  }

  // חלוקת קופות כולל קופות צד
  buildPots() {
    const contrib = this.seats.map((s) => (s ? s.totalBet : 0));
    const levels = [...new Set(contrib.filter((c) => c > 0))].sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const lvl of levels) {
      let amount = 0;
      const eligible = [];
      this.seats.forEach((s, i) => {
        if (!s) return;
        amount += Math.max(0, Math.min(s.totalBet, lvl) - prev);
        if (s.inHand && !s.folded && s.totalBet >= lvl) eligible.push(i);
      });
      if (amount > 0) {
        const last = pots[pots.length - 1];
        // כסף מת של מי שקיפל מעל כל הזכאים מצטרף לקופה הקודמת
        if (eligible.length === 0 && last) { last.amount += amount; prev = lvl; continue; }
        // מיזוג קופות עם אותם זכאים
        if (last && last.eligible.join() === eligible.join()) last.amount += amount;
        else pots.push({ amount, eligible });
      }
      prev = lvl;
    }
    return pots;
  }

  finishHand() {
    this.stopClock();
    const live = this.livePlayers();
    const pots = this.buildPots();
    const winnings = new Map();
    const results = [];
    const showdown = live.length > 1;
    if (showdown) {
      // משלימים את הלוח אם צריך (למשל אחרי אול-אין)
      while (this.board.length < 5) this.board.push(this.deck.pop());
      for (const s of live) s.showCards = true;
    }
    const evals = new Map();
    if (showdown) {
      this.seats.forEach((s, i) => {
        if (s && s.inHand && !s.folded) evals.set(i, bestHand(s.hole, this.board, this.variant));
      });
    }
    for (const pot of pots) {
      let winners;
      if (pot.eligible.length === 0) continue;
      if (pot.eligible.length === 1) winners = pot.eligible;
      else {
        let best = null;
        winners = [];
        for (const i of pot.eligible) {
          const r = evals.get(i).rank;
          const c = best ? compareRanks(r, best) : 1;
          if (c > 0) { best = r; winners = [i]; }
          else if (c === 0) winners.push(i);
        }
      }
      const share = Math.floor(pot.amount / winners.length);
      let odd = pot.amount - share * winners.length;
      // צ'יפ עודף הולך לזוכה הראשון משמאל לדילר
      const ordered = [...winners].sort((a, b) => ((a - this.dealer - 1 + this.maxSeats) % this.maxSeats) - ((b - this.dealer - 1 + this.maxSeats) % this.maxSeats));
      for (const i of ordered) {
        const won = share + (odd > 0 ? 1 : 0);
        if (odd > 0) odd--;
        winnings.set(i, (winnings.get(i) || 0) + won);
      }
      results.push({ amount: pot.amount, winners: ordered });
    }
    for (const [i, amt] of winnings) {
      const s = this.seats[i];
      s.stack += amt;
      const e = evals.get(i);
      this.addLog(`${s.name} זכה/תה ב-${fmt(amt)}${e ? ` עם ${e.name}` : ''}`);
    }
    this.lastResult = {
      handNo: this.handNo,
      pots: results,
      winners: [...winnings.entries()].map(([seat, amount]) => ({
        seat,
        name: this.seats[seat].name,
        amount,
        hand: evals.get(seat)?.name || null,
        cards: evals.get(seat)?.cards || null,
      })),
    };
    this.stage = 'showdown';
    this.toAct = -1;
    this.changed();

    const cleanup = () => {
      for (let i = 0; i < this.maxSeats; i++) {
        const s = this.seats[i];
        if (!s) continue;
        s.inHand = false;
        s.bet = 0;
        s.totalBet = 0;
        if (s.leaving) this.removeSeat(i);
        else if (s.stack === 0) s.sittingOut = true; // נגמרו הצ'יפים
      }
      this.stage = 'waiting';
      this.board = [];
      this.toAct = -1;
      this.changed();
      this.maybeScheduleHand();
    };
    if (this.opts.timers) setTimeout(cleanup, Math.max(this.opts.nextHandDelayMs, 3000));
    else cleanup();
  }

  // ---------- שעון פעולה ----------

  startClock() {
    this.stopClock();
    if (!this.opts.timers || this.toAct === -1) return;
    const i = this.toAct;
    const s = this.seats[i];
    const ms = s.connected ? this.opts.actionTimeoutMs : Math.min(5000, this.opts.actionTimeoutMs);
    this.actionDeadline = Date.now() + ms;
    this._actionTimer = setTimeout(() => this.onTimeout(i), ms);
  }

  stopClock() {
    clearTimeout(this._actionTimer);
    this._actionTimer = null;
    this.actionDeadline = null;
  }

  onTimeout(i) {
    if (this.toAct !== i || !this.seats[i]) return;
    const s = this.seats[i];
    const legal = this.legalActions(i);
    s.timeouts++;
    if (s.timeouts >= 2) s.sittingOut = true;
    this.act(s.playerId, legal.canCheck ? 'check' : 'fold');
  }

  // ---------- תצוגה ----------

  addLog(line) {
    this.log.push(line);
    if (this.log.length > 60) this.log.shift();
  }

  changed() {
    this.onChange(this);
  }

  potTotal() {
    return this.seats.reduce((a, s) => a + (s ? s.totalBet : 0), 0);
  }

  summary() {
    return {
      id: this.id,
      name: this.name,
      variant: this.variant,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      maxSeats: this.maxSeats,
      minBuyIn: this.minBuyIn,
      maxBuyIn: this.maxBuyIn,
      players: this.seats.filter(Boolean).length,
    };
  }

  // מצב השולחן כפי שהוא נראה לשחקן מסוים — רק הקלפים שלו גלויים
  viewFor(playerId) {
    const me = this.seatOf(playerId);
    const revealing = this.stage === 'showdown';
    return {
      ...this.summary(),
      stage: this.stage,
      handNo: this.handNo,
      board: this.board,
      pot: this.potTotal(),
      currentBet: this.currentBet,
      dealer: this.dealer,
      toAct: this.toAct,
      actionDeadline: this.actionDeadline,
      serverNow: Date.now(),
      mySeat: me,
      legal: me !== -1 ? this.legalActions(me) : null,
      lastResult: this.lastResult,
      log: this.log.slice(-25),
      seats: this.seats.map((s, i) => {
        if (!s) return null;
        const visible = i === me || (s.showCards && (revealing || this.stage !== 'waiting'));
        return {
          name: s.name,
          stack: s.stack,
          bet: s.bet,
          folded: s.folded,
          inHand: s.inHand,
          allIn: s.allIn,
          sittingOut: s.sittingOut,
          connected: s.connected,
          cards: s.hole.length ? (visible ? s.hole : s.hole.map(() => null)) : [],
          isMe: i === me,
        };
      }),
    };
  }
}

export function fmt(n) {
  return Number(n).toLocaleString('en-US');
}

function streetName(st) {
  return { flop: 'פלופ', turn: 'טרן', river: 'ריבר' }[st] || st;
}
