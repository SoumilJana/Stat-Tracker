import { describe, it, expect } from 'vitest';
import { rankFor, rowFromPlayerStats, squadAverageScores, upNextState, awardsOf, type PeriodRow } from '../meStats';
import { canSeeMePage } from '../../../lib/featureFlags';
import type { Game } from '../../../types/gamePayment';

const row = (id: string, o: Partial<PeriodRow> = {}): PeriodRow => ({
  player_id: id, games: 0, goals: 0, assists: 0, wins: 0, draws: null, losses: null, motm: 0, bestDef: 0, bestGk: 0, ...o
});

describe('rankFor', () => {
  const rows = [row('a', { goals: 10 }), row('b', { goals: 7 }), row('c', { goals: 10 }), row('d', { goals: 0 })];
  it('ranks by value with shared ranks for ties', () => {
    expect(rankFor(rows, 'a', 'goals')).toBe(1);
    expect(rankFor(rows, 'c', 'goals')).toBe(1);
    expect(rankFor(rows, 'b', 'goals')).toBe(3);
  });
  it('returns null for zero values and unknown players', () => {
    expect(rankFor(rows, 'd', 'goals')).toBeNull();
    expect(rankFor(rows, 'zzz', 'goals')).toBeNull();
  });
  it('ranks awards as MOTM + Best Def + Best GK', () => {
    const r = [row('a', { motm: 1, bestDef: 1 }), row('b', { bestGk: 3 })];
    expect(awardsOf(r[0])).toBe(2);
    expect(rankFor(r, 'b', 'awards')).toBe(1);
    expect(rankFor(r, 'a', 'awards')).toBe(2);
  });
});

describe('rowFromPlayerStats', () => {
  it('maps the all-time view and leaves draws/losses unknown', () => {
    const r = rowFromPlayerStats({ player_id: 'x', username: 'x', games_played: 5, total_goals: 3, total_assists: 2, total_wins: 4, motm_awards: 1 });
    expect(r).toMatchObject({ player_id: 'x', games: 5, goals: 3, assists: 2, wins: 4, motm: 1, draws: null, losses: null });
  });
});

describe('squadAverageScores', () => {
  it('ignores managers and players without games', () => {
    const avg = squadAverageScores([
      { username: 'a', position: 'FWD', games_played: 4, total_goals: 16, total_assists: 4 },
      { username: 'm', role: 'manager', games_played: 4, total_goals: 0, total_assists: 0 },
      { username: 'n', games_played: 0, total_goals: 0, total_assists: 0 }
    ]);
    expect(avg.GOAL).toBe(1);
    expect(avg.ASSIST).toBe(1);
  });
  it('returns zeros for an empty squad', () => {
    expect(squadAverageScores([]).GOAL).toBe(0);
  });
});

describe('upNextState', () => {
  const game = { id: 'g', status: 'PAYMENT_OPEN', amount_per_player: 80, duration_minutes: 60 } as Game;
  const now = new Date('2026-11-15T10:00:00Z');
  const kickoff = new Date('2026-11-16T01:30:00Z');

  it('hides finished, cancelled and past games', () => {
    expect(upNextState({ game: null, kickoff: null, response: null, payment: null, inCount: 0, now }).kind).toBe('hidden');
    expect(upNextState({ game: { ...game, status: 'COMPLETED' }, kickoff, response: 'IN', payment: null, inCount: 0, now }).kind).toBe('hidden');
    expect(upNextState({ game, kickoff: new Date('2026-11-14T01:30:00Z'), response: 'IN', payment: null, inCount: 0, now }).kind).toBe('hidden');
  });
  it('reports unanswered and out', () => {
    expect(upNextState({ game, kickoff, response: null, payment: null, inCount: 9, now }).kind).toBe('unanswered');
    expect(upNextState({ game, kickoff, response: 'OUT', payment: null, inCount: 9, now }).kind).toBe('out');
  });
  it('maps payment status for players who are in', () => {
    const pay = (status: string, method = 'UPI') =>
      upNextState({ game, kickoff, response: 'IN', payment: { status: status as never, method: method as never, amount: 80 }, inCount: 9, now });
    expect(pay('VERIFIED')).toMatchObject({ kind: 'in', payment: { kind: 'paid' } });
    expect(pay('AWAITING_VERIFICATION')).toMatchObject({ payment: { kind: 'awaiting' } });
    expect(pay('PENDING', 'CASH')).toMatchObject({ payment: { kind: 'due', amount: 80, cash: true } });
    expect(upNextState({ game, kickoff, response: 'IN', payment: null, inCount: 9, now })).toMatchObject({ payment: { kind: 'due', amount: 80, cash: false } });
  });
  it('says payment opens later while registration is still open', () => {
    expect(upNextState({ game: { ...game, status: 'REGISTRATION_OPEN' }, kickoff, response: 'IN', payment: null, inCount: 3, now }))
      .toMatchObject({ payment: { kind: 'later' } });
  });
});

describe('canSeeMePage', () => {
  it('is admin-only', () => {
    expect(canSeeMePage({ role: 'admin' })).toBe(true);
    expect(canSeeMePage({ role: 'player' })).toBe(false);
    expect(canSeeMePage({ role: 'manager' })).toBe(false);
    expect(canSeeMePage(null)).toBe(false);
  });
});
