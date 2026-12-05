/**
 * StatTracker - Money trail
 * Module: frontend/src/lib/moneyTrail.ts
 *
 * Works out, for one game, where every rupee is: what the turf still needs,
 * who holds the players' money, who is out of pocket, who still has to pay,
 * refunds owed, and the hand-overs that square everything up.
 *
 * Model (docs/BOOKER_LEDGER_PLAN.md):
 *   - The booker paid the turf an advance. It counts as their share, so their
 *     BOOKER payment is money they "hold" and the advance is money they paid
 *     out. Net zero when advance = fee; owed back when they don't play.
 *   - Every other paid share is held by someone (holder_id) or went straight
 *     to the turf counter.
 *   - Hand-overs route through whoever gathers the money: the collector, or
 *     the last person the money was handed to (say the collector hands it all
 *     to the booker). They pay the turf balance and reimburse anyone out of
 *     pocket; nobody is asked to hand money back.
 */

import type { MoneyTrailData, PaymentMethod } from '../types/gamePayment';

export interface TrailGame {
  amount_per_player: number;
  total_turf_cost: number;
}

export interface TrailRoster {
  /** user_ids in the squad (playing) */
  squadIds: string[];
  /** user_ids on the waiting list */
  waitlistIds: string[];
  /** user_id -> username from the roster, used when the trail has no name */
  names?: Record<string, string>;
}

export interface HolderLine {
  userId: string | null;
  name: string;
  amount: number;
  upi: number;
  cash: number;
  /** Includes the holder's own share */
  ownShare: boolean;
  /** Handed to them by others, e.g. "Soumil" */
  from: string[];
}

export interface PersonAmount {
  userId: string;
  name: string;
  amount: number;
}

export interface DueLine extends PersonAmount {
  method: PaymentMethod | null;
  /** Fee went up after they paid */
  topUp: boolean;
}

export interface RefundLine extends PersonAmount {
  holderId: string | null;
  holderName: string;
  reason: 'dropout' | 'fee';
}

export interface Transfer {
  fromId: string;
  fromName: string;
  /** null = the turf */
  toId: string | null;
  toName: string;
  amount: number;
}

export interface MoneyTrail {
  fee: number;
  turfCost: number;
  advance: number;
  bookerId: string | null;
  bookerName: string | null;
  collectorId: string | null;
  collectorName: string | null;
  /** Gathers the money and pays the turf: the collector, or whoever it was handed to */
  potId: string | null;
  potName: string | null;
  /** Money from players for this game: paid shares, the booker's included */
  collected: number;
  /** Paid to the turf so far (advance, counter cash, recorded turf payments) */
  turfPaid: number;
  turfDue: number;
  holders: HolderLine[];
  /** Paid more than they hold: owed this back */
  outOfPocket: PersonAmount[];
  due: DueLine[];
  checking: PersonAmount[];
  waitlistHeld: Array<PersonAmount & { holderName: string }>;
  refunds: RefundLine[];
  /** Suggested hand-overs that square everything up */
  transfers: Transfer[];
  /** Turf balance the collector can't cover yet */
  turfShort: number;
  /** Out-of-pocket money nobody can repay yet */
  unrecovered: PersonAmount[];
  /** Left over with the collector after everything */
  extra: number;
  /** fee x squad - turf cost: < 0 short even if everyone pays, > 0 extra */
  expectedGap: number;
  /** Money held by an account nobody is linked to */
  unassigned: number;
  settled: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildMoneyTrail(game: TrailGame, data: MoneyTrailData, roster: TrailRoster): MoneyTrail {
  const fee = Number(game.amount_per_player) || 0;
  const turfCost = Number(game.total_turf_cost) || 0;
  const bookerId = data.booked_by;
  const collectorId = data.collector_id ?? bookerId;
  const advance = bookerId ? Number(data.booking_advance) || 0 : 0;

  const squad = new Set(roster.squadIds);
  const waitlist = new Set(roster.waitlistIds);
  const nameOf = (id: string | null | undefined): string => {
    if (!id) return 'Unassigned account';
    return data.names[id] || roster.names?.[id] || 'Former player';
  };

  const hold = new Map<string, number>();
  const add = (id: string, amt: number) => hold.set(id, r2((hold.get(id) ?? 0) + amt));
  const breakdown = new Map<string, { upi: number; cash: number; own: boolean }>();
  const note = (id: string, method: PaymentMethod, self: boolean) => {
    const b = breakdown.get(id) ?? { upi: 0, cash: 0, own: false };
    if (self) b.own = true;
    else if (method === 'CASH') b.cash += 1;
    else b.upi += 1;
    breakdown.set(id, b);
  };

  let collected = 0;
  let turfPaid = advance;
  let unassigned = 0;
  const due: DueLine[] = [];
  const checking: PersonAmount[] = [];
  const waitlistHeld: MoneyTrail['waitlistHeld'] = [];
  const refunds: RefundLine[] = [];
  const paidUsers = new Set<string>();

  if (bookerId) add(bookerId, -advance);

  for (const p of data.payments) {
    const amount = Number(p.amount) || 0;
    const inSquad = squad.has(p.user_id);
    const onWaitlist = waitlist.has(p.user_id);

    if (p.status === 'VERIFIED') {
      paidUsers.add(p.user_id);
      if (onWaitlist && !inSquad) {
        waitlistHeld.push({ userId: p.user_id, name: nameOf(p.user_id), amount, holderName: p.paid_to_turf ? 'the turf' : nameOf(p.holder_id) });
        continue;
      }
      // Paid more than the fee: the extra is a refund owed, not part of the pot
      const value = amount > fee && fee > 0 ? fee : amount;
      if (amount > fee && fee > 0 && p.method !== 'BOOKER') {
        refunds.push({
          userId: p.user_id, name: nameOf(p.user_id), amount: r2(amount - fee),
          holderId: p.holder_id, holderName: nameOf(p.holder_id), reason: 'fee'
        });
      }
      if (amount < fee && inSquad) {
        due.push({ userId: p.user_id, name: nameOf(p.user_id), amount: r2(fee - amount), method: p.method, topUp: true });
      }
      collected += value;
      if (p.paid_to_turf) {
        turfPaid += value;
      } else if (p.holder_id) {
        add(p.holder_id, value);
        note(p.holder_id, p.method, p.holder_id === p.user_id);
      } else {
        unassigned += value;
      }
    } else if (p.status === 'AWAITING_VERIFICATION') {
      paidUsers.add(p.user_id);
      checking.push({ userId: p.user_id, name: nameOf(p.user_id), amount });
    } else if (p.status === 'REFUND_PENDING' && p.method !== 'BOOKER') {
      refunds.push({
        userId: p.user_id, name: nameOf(p.user_id), amount,
        holderId: p.holder_id, holderName: p.paid_to_turf ? 'the turf' : nameOf(p.holder_id), reason: 'dropout'
      });
    }
  }

  // Squad players with nothing paid or claimed
  const methodOf = new Map(data.payments.map((p) => [p.user_id, p.method] as const));
  for (const id of roster.squadIds) {
    if (!paidUsers.has(id)) {
      due.push({ userId: id, name: nameOf(id), amount: fee, method: methodOf.get(id) ?? null, topUp: false });
    }
  }

  const handedFrom = new Map<string, string[]>();
  for (const m of data.moves) {
    if (m.from_user) add(m.from_user, -m.amount);
    if (m.to_turf) turfPaid += m.amount;
    else if (m.to_user) {
      add(m.to_user, m.amount);
      if (m.from_user) {
        const list = handedFrom.get(m.to_user) ?? [];
        const name = nameOf(m.from_user);
        if (!list.includes(name)) list.push(name);
        handedFrom.set(m.to_user, list);
      }
    }
  }

  turfPaid = r2(turfPaid);
  collected = r2(collected);
  const turfDue = Math.max(0, r2(turfCost - turfPaid));

  const holders: HolderLine[] = [...hold.entries()]
    .filter(([, amt]) => amt > 0)
    .map(([id, amt]) => {
      const b = breakdown.get(id);
      return {
        userId: id, name: nameOf(id), amount: amt, upi: b?.upi ?? 0, cash: b?.cash ?? 0,
        ownShare: b?.own ?? false, from: handedFrom.get(id) ?? []
      };
    })
    .sort((a, b) => b.amount - a.amount);
  if (unassigned > 0) {
    holders.push({ userId: null, name: 'Unassigned account', amount: r2(unassigned), upi: 0, cash: 0, ownShare: false, from: [] });
  }

  const outOfPocket: PersonAmount[] = [...hold.entries()]
    .filter(([, amt]) => amt < 0)
    .map(([id, amt]) => ({ userId: id, name: nameOf(id), amount: r2(-amt) }))
    .sort((a, b) => b.amount - a.amount);

  // Who gathers the money: the last person it was handed to who still holds
  // some (a reimbursement leaves them at zero), else the collector.
  let potId = collectorId;
  for (let i = data.moves.length - 1; i >= 0; i--) {
    const to = data.moves[i].to_user;
    if (to && (hold.get(to) ?? 0) > 0) {
      potId = to;
      break;
    }
  }

  // Suggested hand-overs, routed through whoever gathers the money
  const transfers: Transfer[] = [];
  let turfShort = 0;
  let extra = 0;
  const unrecovered: PersonAmount[] = [];

  if (potId) {
    const work = new Map(hold);
    let pot = work.get(potId) ?? 0;
    for (const [id, amt] of work) {
      if (id !== potId && amt > 0) {
        transfers.push({ fromId: id, fromName: nameOf(id), toId: potId, toName: nameOf(potId), amount: amt });
        pot = r2(pot + amt);
        work.set(id, 0);
      }
    }
    if (turfDue > 0) {
      // Money set aside for the turf. Only suggest paying it once everyone has
      // paid (or it already covers the whole balance), not in instalments.
      const pay = Math.max(0, Math.min(pot, turfDue));
      const ready = due.length === 0 && checking.length === 0;
      if (pay > 0 && (ready || pay >= turfDue)) {
        transfers.push({ fromId: potId, fromName: nameOf(potId), toId: null, toName: 'Turf', amount: r2(pay) });
      }
      turfShort = r2(turfDue - pay);
      pot = r2(pot - pay);
    }
    for (const person of outOfPocket) {
      if (person.userId === potId) continue;
      const pay = Math.max(0, Math.min(pot, person.amount));
      if (pay > 0) {
        transfers.push({ fromId: potId, fromName: nameOf(potId), toId: person.userId, toName: person.name, amount: r2(pay) });
        pot = r2(pot - pay);
      }
      if (person.amount - pay > 0) unrecovered.push({ ...person, amount: r2(person.amount - pay) });
    }
    if (pot < 0) unrecovered.unshift({ userId: potId, name: nameOf(potId), amount: r2(-pot) });
    extra = pot > 0 ? pot : 0;
  }

  const expectedGap = r2(fee * roster.squadIds.length - turfCost);
  const settled =
    turfDue === 0 && transfers.length === 0 && due.length === 0 && checking.length === 0 &&
    refunds.length === 0 && unrecovered.length === 0 && unassigned === 0;

  return {
    fee,
    turfCost,
    advance,
    bookerId,
    bookerName: bookerId ? nameOf(bookerId) : null,
    collectorId,
    collectorName: collectorId ? nameOf(collectorId) : null,
    potId,
    potName: potId ? nameOf(potId) : null,
    collected,
    turfPaid,
    turfDue,
    holders,
    outOfPocket,
    due,
    checking,
    waitlistHeld,
    refunds,
    transfers,
    turfShort,
    unrecovered,
    extra: r2(extra),
    expectedGap,
    unassigned: r2(unassigned),
    settled
  };
}

const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Holder detail, e.g. "4 UPI, 2 cash, own share" */
export function holderDetail(h: HolderLine): string {
  const parts: string[] = [];
  if (h.upi) parts.push(`${h.upi} UPI`);
  if (h.cash) parts.push(`${h.cash} cash`);
  if (h.from.length) parts.push(`from ${h.from.join(', ')}`);
  else if (h.ownShare) parts.push('own share');
  return parts.join(', ');
}

/**
 * Money trail block for the WhatsApp message. Kept short: the squad list above
 * it already says who has paid and who owes cash, so this only adds who booked,
 * who to pay, where the money is, and what's left. Empty for old games with no
 * booker and nothing collected.
 */
export function formatMoneyTrailLines(t: MoneyTrail): string[] {
  if (!t.bookerId && t.collected === 0) return [];
  const lines: string[] = ['🏟️ *Turf money*'];

  const who = [
    t.bookerName ? `Booked by ${t.bookerName}` : null,
    t.collectorName ? `pay ${t.collectorName}` : null
  ].filter(Boolean);
  if (who.length) lines.push(who.join(', '));

  const holding = t.holders.map((h) => `${h.name} has ${rs(h.amount)}`).join(', ');
  lines.push(`${rs(t.collected)} of ${rs(t.turfCost)} in${holding ? ` · ${holding}` : ''}`);

  for (const tr of t.transfers) {
    if (tr.toId) lines.push(`${tr.fromName} to give ${tr.toName} ${rs(tr.amount)}`);
  }
  for (const r of t.refunds) lines.push(`${r.holderName} to refund ${r.name} ${rs(r.amount)}`);
  for (const u of t.unrecovered) lines.push(`${u.name} is ${rs(u.amount)} out of pocket`);
  if (t.expectedGap < 0) lines.push(`${rs(-t.expectedGap)} short even if everyone pays`);
  if (t.extra > 0) lines.push(`${rs(t.extra)} extra with ${t.potName}`);

  lines.push(t.turfDue > 0 ? `${rs(t.turfDue)} still owed to the turf` : t.settled ? 'Turf paid, all square' : 'Turf paid');
  return lines;
}
