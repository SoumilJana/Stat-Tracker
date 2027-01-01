/**
 * Pure helpers for the Me page. Everything here works on stats the app already
 * tracks; nothing invents a new metric (see docs/ME_PAGE_PLAN.md §5).
 */
import {
  calculateRatingBreakdown,
  RATING_COMPONENT_KEYS,
  type PlayerStats,
  type RatingComponentKey
} from '../../lib/playerRating';
import type { Game, GamePayment, RegistrationResponse } from '../../types/gamePayment';

export type Period = 'all' | 'season' | 'lastSeason';

export const PERIOD_LABELS: Record<Period, string> = {
  all: 'All time',
  season: 'This season',
  lastSeason: 'Last season'
};

/** One player's counting stats for a period. draws/losses are only tracked per range. */
export interface PeriodRow {
  player_id: string;
  games: number;
  goals: number;
  assists: number;
  wins: number;
  draws: number | null;
  losses: number | null;
  motm: number;
  bestDef: number;
  bestGk: number;
}

export type RankedStat = 'games' | 'goals' | 'assists' | 'wins' | 'awards';

export function awardsOf(row: Pick<PeriodRow, 'motm' | 'bestDef' | 'bestGk'>): number {
  return row.motm + row.bestDef + row.bestGk;
}

function statValue(row: PeriodRow, stat: RankedStat): number {
  return stat === 'awards' ? awardsOf(row) : row[stat];
}

/**
 * Squad rank for one stat (1 = best; ties share a rank). Null when the player
 * has nothing in that stat or isn't in the rows, so we never show "#14 for 0 goals".
 */
export function rankFor(rows: PeriodRow[], playerId: string, stat: RankedStat): number | null {
  const me = rows.find((r) => r.player_id === playerId);
  if (!me) return null;
  const value = statValue(me, stat);
  if (value <= 0) return null;
  return 1 + rows.filter((r) => statValue(r, stat) > value).length;
}

/** Map a player_stats row (all-time view) to a PeriodRow */
export function rowFromPlayerStats(p: PlayerStats & { player_id?: string; id?: string }): PeriodRow {
  return {
    player_id: (p.player_id || p.id) as string,
    games: p.games_played ?? 0,
    goals: p.total_goals ?? 0,
    assists: p.total_assists ?? 0,
    wins: p.total_wins ?? 0,
    draws: null,
    losses: null,
    motm: p.motm_awards ?? 0,
    bestDef: p.best_defender_awards ?? 0,
    bestGk: p.best_gk_awards ?? 0
  };
}

/**
 * Squad average of each rating component (0-1), over rated players with at least
 * one game. Managers are excluded: they are not rated (shown as 110 elsewhere).
 */
export function squadAverageScores(players: Array<PlayerStats & { role?: string }>): Record<RatingComponentKey, number> {
  const rated = players.filter((p) => (p.games_played ?? 0) > 0 && p.role !== 'manager');
  const totals = Object.fromEntries(RATING_COMPONENT_KEYS.map((k) => [k, 0])) as Record<RatingComponentKey, number>;
  if (rated.length === 0) return totals;
  for (const p of rated) {
    for (const c of calculateRatingBreakdown(p).components) totals[c.key] += c.score;
  }
  for (const k of RATING_COMPONENT_KEYS) totals[k] = totals[k] / rated.length;
  return totals;
}

/** Ratings below this many games are flagged as provisional (reliability is still low). */
export const PROVISIONAL_GAMES = 3;

// ---------------------------------------------------------------------------
// Up next
// ---------------------------------------------------------------------------

export type UpNextPayment =
  | { kind: 'paid' }
  | { kind: 'awaiting' }
  | { kind: 'due'; amount: number; cash: boolean }
  | { kind: 'later' };

export type UpNextState =
  | { kind: 'hidden' }
  | { kind: 'unanswered'; game: Game; inCount: number }
  | { kind: 'out'; game: Game; inCount: number }
  | { kind: 'in'; game: Game; inCount: number; payment: UpNextPayment };

const FINISHED: Game['status'][] = ['COMPLETED', 'CANCELLED', 'DRAFT'];
const PAYMENT_STAGES: Game['status'][] = ['PAYMENT_OPEN', 'REGISTRATION_CLOSED', 'ROSTER_CONFIRMED'];

export function upNextState(input: {
  game: Game | null;
  kickoff: Date | null;
  response: RegistrationResponse | null;
  payment: Pick<GamePayment, 'status' | 'method' | 'amount'> | null;
  inCount: number;
  now?: Date;
}): UpNextState {
  const { game, kickoff, response, payment, inCount } = input;
  const now = input.now ?? new Date();
  if (!game || FINISHED.includes(game.status)) return { kind: 'hidden' };
  // A game is "up next" until it has finished playing
  if (kickoff) {
    const end = new Date(kickoff.getTime() + (game.duration_minutes || 60) * 60_000);
    if (end < now) return { kind: 'hidden' };
  }
  if (!response) return { kind: 'unanswered', game, inCount };
  if (response === 'OUT') return { kind: 'out', game, inCount };

  let pay: UpNextPayment;
  if (payment?.status === 'VERIFIED') pay = { kind: 'paid' };
  else if (payment?.status === 'AWAITING_VERIFICATION') pay = { kind: 'awaiting' };
  else if (PAYMENT_STAGES.includes(game.status)) {
    pay = { kind: 'due', amount: Number(payment?.amount ?? game.amount_per_player), cash: payment?.method === 'CASH' };
  } else pay = { kind: 'later' };

  return { kind: 'in', game, inCount, payment: pay };
}
