import { describe, it, expect } from 'vitest';
import { buildMoneyTrail, formatMoneyTrailLines } from '../moneyTrail';
import type { MoneyTrailData, TrailPayment, MoneyMove } from '../../types/gamePayment';

// This week: Sat 5 Dec. Rick booked (₹80 advance), Soumil collects.
const SQUAD = ['anurag', 'biswajit', 'choton', 'soumil', 'aishik', 'rick', 'boni', 'shibam', 'aishikrc', 'bishal'];
const names = Object.fromEntries(
  ['Anurag', 'Biswajit', 'Choton', 'Soumil', 'Aishik', 'Rick', 'Boni', 'Shibam', 'AishikRC', 'Bishal', 'Asmit', 'Arjun', 'Vikram'].map(
    (n) => [n.toLowerCase(), n]
  )
);
const game = { amount_per_player: 80, total_turf_cost: 800 };

let seq = 0;
const pay = (user: string, over: Partial<TrailPayment> = {}): TrailPayment => ({
  id: `p${++seq}`,
  user_id: user,
  status: 'VERIFIED',
  method: 'UPI',
  amount: 80,
  paid_to_turf: false,
  holder_id: 'soumil',
  ...over
});
const move = (from: string, to: string | null, amount: number): MoneyMove => ({
  id: `m${++seq}`, from_user: from, to_user: to, to_turf: to === null, amount, created_at: '2026-12-05T08:00:00Z'
});

const booker = pay('rick', { method: 'BOOKER', holder_id: 'rick' });
const upiToSoumil = ['anurag', 'biswajit', 'choton', 'aishik'].map((u) => pay(u));
const soumilOwn = pay('soumil');
const cashDue = ['boni', 'shibam', 'aishikrc', 'bishal'].map((u) => pay(u, { method: 'CASH', status: 'PENDING', holder_id: 'soumil' }));
const cashPaid = (holder = 'soumil') =>
  ['boni', 'shibam', 'aishikrc', 'bishal'].map((u) => pay(u, { method: 'CASH', holder_id: holder }));

function trail(payments: TrailPayment[], over: Partial<MoneyTrailData> = {}, roster = { squadIds: SQUAD, waitlistIds: [] as string[] }, g = game) {
  const data: MoneyTrailData = {
    booked_by: 'rick',
    collector_id: 'soumil',
    booking_advance: 80,
    payments,
    moves: [],
    names,
    ...over
  };
  return buildMoneyTrail(g, data, roster);
}

describe('buildMoneyTrail — this week (Rick booked, Soumil collects)', () => {
  it('today: 4 UPI + Soumil own share held, 4 cash still due', () => {
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cashDue]);
    expect(t.collected).toBe(480);
    expect(t.turfPaid).toBe(80);
    expect(t.turfDue).toBe(720);
    expect(t.holders).toEqual([{ userId: 'soumil', name: 'Soumil', amount: 400, upi: 4, cash: 0, ownShare: true, from: [] }]);
    expect(t.due.map((d) => d.name)).toEqual(['Boni', 'Shibam', 'AishikRC', 'Bishal']);
    expect(t.outOfPocket).toEqual([]); // Rick's advance is his share
    expect(t.turfShort).toBe(320);
    expect(t.settled).toBe(false);
  });

  it('1. normal: cash comes in, Soumil pays the turf, nobody owes anyone', () => {
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cashPaid()], { moves: [move('soumil', null, 720)] });
    expect(t.collected).toBe(800);
    expect(t.turfDue).toBe(0);
    expect(t.transfers).toEqual([]);
    expect(t.settled).toBe(true);
  });

  it('2. Boni and Shibam give cash to Asmit: Asmit → Soumil ₹160', () => {
    const cash = cashPaid();
    cash[0].holder_id = 'asmit';
    cash[1].holder_id = 'asmit';
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cash], { moves: [move('soumil', null, 720)] });
    expect(t.transfers).toEqual([
      { fromId: 'asmit', fromName: 'Asmit', toId: 'soumil', toName: 'Soumil', amount: 160 }
    ]);
    expect(t.outOfPocket).toEqual([{ userId: 'soumil', name: 'Soumil', amount: 160 }]);
  });

  it('2b. Asmit pays his ₹160 straight to the turf: nothing owed', () => {
    const cash = cashPaid();
    cash[0].holder_id = 'asmit';
    cash[1].holder_id = 'asmit';
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cash], {
      moves: [move('asmit', null, 160), move('soumil', null, 560)]
    });
    expect(t.turfDue).toBe(0);
    expect(t.transfers).toEqual([]);
    expect(t.settled).toBe(true);
  });

  it('3. Bishal pays the turf counter: balance due drops to ₹640', () => {
    const cash = cashPaid();
    cash[3] = { ...cash[3], paid_to_turf: true, holder_id: null };
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cash]);
    expect(t.turfDue).toBe(640);
    expect(t.holders[0].amount).toBe(640);
    expect(t.transfers).toEqual([{ fromId: 'soumil', fromName: 'Soumil', toId: null, toName: 'Turf', amount: 640 }]);
  });

  it('4. AishikRC forgets cash: due ₹80, Soumil out of pocket after paying the turf', () => {
    const cash = cashPaid();
    cash[2] = { ...cash[2], status: 'PENDING' };
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cash], { moves: [move('soumil', null, 720)] });
    expect(t.due).toEqual([{ userId: 'aishikrc', name: 'AishikRC', amount: 80, method: 'CASH', topUp: false }]);
    expect(t.unrecovered).toEqual([{ userId: 'soumil', name: 'Soumil', amount: 80 }]);
  });

  it('5. UPI waiting to check is not counted as collected', () => {
    const upi = [...upiToSoumil];
    upi[2] = { ...upi[2], status: 'AWAITING_VERIFICATION' };
    const t = trail([booker, ...upi, soumilOwn, ...cashDue]);
    expect(t.collected).toBe(400);
    expect(t.checking).toEqual([{ userId: 'choton', name: 'Choton', amount: 80 }]);
  });

  it('6. Rick also pays the ₹720 balance: Soumil → Rick ₹720', () => {
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cashPaid()], { moves: [move('rick', null, 720)] });
    expect(t.transfers).toEqual([{ fromId: 'soumil', fromName: 'Soumil', toId: 'rick', toName: 'Rick', amount: 720 }]);
  });

  it('7. Rick can\'t play, nobody replaces him: his advance is not recovered', () => {
    const squad = SQUAD.filter((u) => u !== 'rick');
    const t = trail(
      [{ ...booker, status: 'REFUND_PENDING' }, ...upiToSoumil, soumilOwn, ...cashPaid()],
      { moves: [move('soumil', null, 720)] },
      { squadIds: squad, waitlistIds: [] }
    );
    expect(t.refunds).toEqual([]); // no refund line for the booker's own row
    expect(t.unrecovered).toEqual([{ userId: 'rick', name: 'Rick', amount: 80 }]);
    expect(t.expectedGap).toBe(-80);
  });

  it('7b. Rick can\'t play, Arjun takes the spot and pays: Soumil → Rick ₹80', () => {
    const squad = [...SQUAD.filter((u) => u !== 'rick'), 'arjun'];
    const t = trail(
      [{ ...booker, status: 'REFUND_PENDING' }, ...upiToSoumil, soumilOwn, ...cashPaid(), pay('arjun')],
      { moves: [move('soumil', null, 720)] },
      { squadIds: squad, waitlistIds: [] }
    );
    expect(t.transfers).toEqual([{ fromId: 'soumil', fromName: 'Soumil', toId: 'rick', toName: 'Rick', amount: 80 }]);
    expect(t.unrecovered).toEqual([]);
  });

  it('8. Anurag paid then dropped out: Soumil owes Anurag ₹80', () => {
    const upi = [...upiToSoumil];
    upi[0] = { ...upi[0], status: 'REFUND_PENDING' };
    const t = trail([booker, ...upi, soumilOwn, ...cashDue], {}, { squadIds: SQUAD.filter((u) => u !== 'anurag'), waitlistIds: [] });
    expect(t.refunds).toEqual([
      { userId: 'anurag', name: 'Anurag', amount: 80, holderId: 'soumil', holderName: 'Soumil', reason: 'dropout' }
    ]);
    expect(t.collected).toBe(400);
  });

  it('9. Shibam dropped out but his cash is with Asmit: Asmit owes the refund', () => {
    const t = trail(
      [booker, pay('shibam', { method: 'CASH', status: 'REFUND_PENDING', holder_id: 'asmit' })],
      {},
      { squadIds: ['rick'], waitlistIds: [] }
    );
    expect(t.refunds[0]).toMatchObject({ name: 'Shibam', holderName: 'Asmit', amount: 80 });
  });

  it('10. Biswajit pays Asmit\'s UPI by mistake: Asmit → Soumil ₹80', () => {
    const upi = [...upiToSoumil];
    upi[1] = { ...upi[1], holder_id: 'asmit' };
    const t = trail([booker, ...upi, soumilOwn, ...cashPaid()]);
    expect(t.transfers[0]).toEqual({ fromId: 'asmit', fromName: 'Asmit', toId: 'soumil', toName: 'Soumil', amount: 80 });
  });

  it('11. waitlisted Arjun pays early: held for the waiting list, not in the pot', () => {
    const t = trail([booker, pay('arjun')], {}, { squadIds: SQUAD, waitlistIds: ['arjun'] });
    expect(t.waitlistHeld).toEqual([{ userId: 'arjun', name: 'Arjun', amount: 80, holderName: 'Soumil' }]);
    expect(t.collected).toBe(80);
  });

  it('12. only 8 play: ₹160 short even if everyone pays', () => {
    const t = trail([booker], {}, { squadIds: SQUAD.slice(0, 8), waitlistIds: [] });
    expect(t.expectedGap).toBe(-160);
  });

  it('12b. fee raised to ₹100: paid players and Rick owe ₹20 top-ups', () => {
    const t = trail([booker, ...upiToSoumil], {}, { squadIds: ['rick', 'anurag', 'biswajit', 'choton', 'aishik'], waitlistIds: [] }, {
      amount_per_player: 100,
      total_turf_cost: 800
    });
    expect(t.due.every((d) => d.topUp && d.amount === 20)).toBe(true);
    expect(t.due.map((d) => d.name)).toContain('Rick');
  });

  it('12c. fee lowered after paying: refund of the difference owed by the holder', () => {
    const t = trail([pay('anurag', { amount: 100 })], { booked_by: null, collector_id: 'soumil' }, { squadIds: ['anurag'], waitlistIds: [] });
    expect(t.refunds[0]).toMatchObject({ name: 'Anurag', holderName: 'Soumil', amount: 20, reason: 'fee' });
    expect(t.holders[0].amount).toBe(80);
  });

  it('13. 15 players: turf ₹1,200, ₹80 each covers it, ₹1,120 due at the turf', () => {
    const squad15 = [...SQUAD, 'asmit', 'arjun', 'vikram', 'x1', 'x2'];
    const t = trail([booker], {}, { squadIds: squad15, waitlistIds: [] }, { amount_per_player: 80, total_turf_cost: 1200 });
    expect(t.expectedGap).toBe(0);
    expect(t.turfDue).toBe(1120);
  });

  it('14. Asmit hands over too much: Soumil → Asmit ₹40', () => {
    const cash = cashPaid();
    cash[0].holder_id = 'asmit';
    cash[1].holder_id = 'asmit';
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cash], {
      moves: [move('asmit', 'soumil', 200), move('soumil', null, 720)]
    });
    expect(t.transfers).toEqual([{ fromId: 'soumil', fromName: 'Soumil', toId: 'asmit', toName: 'Asmit', amount: 40 }]);
  });

  it('15. Soumil hands the ₹400 to Rick: Rick gathers it, nothing to send back', () => {
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cashDue], { moves: [move('soumil', 'rick', 400)] });
    expect(t.potName).toBe('Rick');
    expect(t.holders).toEqual([{ userId: 'rick', name: 'Rick', amount: 400, upi: 0, cash: 0, ownShare: true, from: ['Soumil'] }]);
    expect(t.transfers).toEqual([]);
    expect(t.outOfPocket).toEqual([]);
    expect(t.turfShort).toBe(320);
  });

  it('15b. then the cash comes to Soumil: Soumil → Rick ₹320, Rick pays the turf', () => {
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cashPaid()], { moves: [move('soumil', 'rick', 400)] });
    expect(t.transfers).toEqual([
      { fromId: 'soumil', fromName: 'Soumil', toId: 'rick', toName: 'Rick', amount: 320 },
      { fromId: 'rick', fromName: 'Rick', toId: null, toName: 'Turf', amount: 720 }
    ]);
  });

  it('collector defaults to the booker', () => {
    const t = trail([pay('rick', { method: 'BOOKER', holder_id: 'rick' }), pay('anurag', { holder_id: 'rick' })], {
      collector_id: null
    });
    expect(t.collectorName).toBe('Rick');
  });

  it('old games with no booker: no advance, no turf block', () => {
    const t = trail([], { booked_by: null, collector_id: null, booking_advance: 0 }, { squadIds: [], waitlistIds: [] });
    expect(t.turfPaid).toBe(0);
    expect(formatMoneyTrailLines(t)).toEqual([]);
  });

  it('UPI to an account nobody is linked to shows as unassigned', () => {
    const t = trail([pay('anurag', { holder_id: null })], { booked_by: null, collector_id: null }, { squadIds: ['anurag'], waitlistIds: [] });
    expect(t.unassigned).toBe(80);
    expect(t.holders[0].name).toBe('Unassigned account');
  });
});

describe('formatMoneyTrailLines', () => {
  it('this week\'s WhatsApp block', () => {
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cashDue]);
    expect(formatMoneyTrailLines(t)).toEqual([
      '🏟️ *Turf money*',
      'Booked by Rick, pay Soumil',
      '₹480 of ₹800 in · Soumil has ₹400',
      '₹720 still owed to the turf'
    ]);
  });

  it('cash with Asmit on game day', () => {
    const cash = cashPaid();
    cash[0].holder_id = 'asmit';
    cash[1].holder_id = 'asmit';
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cash], { moves: [move('soumil', null, 560)] });
    expect(formatMoneyTrailLines(t)).toEqual([
      '🏟️ *Turf money*',
      'Booked by Rick, pay Soumil',
      '₹800 of ₹800 in · Asmit has ₹160',
      'Asmit to give Soumil ₹160',
      '₹160 still owed to the turf'
    ]);
  });

  it('settled week', () => {
    const t = trail([booker, ...upiToSoumil, soumilOwn, ...cashPaid()], { moves: [move('soumil', null, 720)] });
    expect(formatMoneyTrailLines(t).at(-1)).toBe('Turf paid, all square');
  });
});
