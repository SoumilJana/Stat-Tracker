import { supabase } from '../../lib/supabase';
import { enrichPlayersWithRatings, type PlayerWithRating } from '../../lib/playerRating';
import { getOnFirePlayers } from '../../lib/streaks';
import { fetchLatestGame, gameKickoff } from '../../lib/gamePaymentsApi';
import type { SeasonDef } from '../../lib/seasons';
import type { GamePayment, RegistrationResponse } from '../../types/gamePayment';
import type { FanTeams } from './teams';
import { upNextState, type PeriodRow, type UpNextState } from './meStats';

export type SquadPlayer = PlayerWithRating & {
  id: string;
  role?: string;
  ranking_image_url?: string | null;
};

/** All players with all-time stats and ratings, same source and enrichment as the Players page. */
export async function fetchSquad(): Promise<SquadPlayer[]> {
  const [{ data, error }, firePlayers] = await Promise.all([
    supabase.from('player_stats').select('*').order('username'),
    getOnFirePlayers()
  ]);
  if (error) throw new Error(error.message);
  return enrichPlayersWithRatings(data || [], firePlayers).map((p) => ({
    ...p,
    id: (p.id || p.player_id) as string
  })) as SquadPlayer[];
}

export interface PeriodStats {
  rows: PeriodRow[];
  /** Leaderboard rank for the period, computed exactly as the Leaderboard page does */
  leaderboardRank: Map<string, number>;
}

/** Counting stats for a season, ranked exactly as the Leaderboard page ranks them. */
export async function fetchPeriodStats(season: SeasonDef, names: Map<string, string>): Promise<PeriodStats> {
  const { data, error } = await supabase.rpc('get_player_stats_in_range', {
    p_start_date: season.startDate,
    p_end_date: season.endDate
  });
  if (error) throw new Error(error.message);

  const raw = (data || []) as Array<Record<string, number | string | null>>;
  const rows: PeriodRow[] = raw.map((r) => ({
    player_id: r.player_id as string,
    games: Number(r.matches_played || 0),
    goals: Number(r.goals || 0),
    assists: Number(r.assists || 0),
    wins: Number(r.wins || 0),
    draws: Number(r.draws || 0),
    losses: Number(r.losses || 0),
    motm: Number(r.motm_awards || 0),
    bestDef: Number(r.best_defender_awards || 0),
    bestGk: Number(r.best_gk_awards || 0)
  }));

  const ranked = enrichPlayersWithRatings(
    rows.map((r) => ({
      player_id: r.player_id,
      username: names.get(r.player_id) || 'Unknown',
      games_played: r.games,
      total_goals: r.goals,
      total_assists: r.assists,
      best_defender_awards: r.bestDef,
      best_gk_awards: r.bestGk,
      motm_awards: r.motm
    }))
  );
  const leaderboardRank = new Map(ranked.map((p) => [p.player_id as string, p.leaderboardRank as number]));

  return { rows, leaderboardRank };
}

export interface UpNextData {
  state: UpNextState;
  liveSessionId: string | null;
}

/** The player's next game (registration + payment) and any live match. */
export async function fetchUpNext(userId: string): Promise<UpNextData> {
  const [game, liveRes] = await Promise.all([
    fetchLatestGame(),
    supabase.from('sessions').select('id').eq('status', 'IN_PROGRESS').order('date', { ascending: false }).limit(1)
  ]);
  const liveSessionId = (liveRes.data && liveRes.data[0]?.id) || null;

  if (!game) return { state: { kind: 'hidden' }, liveSessionId };

  const [regRes, inRes, payRes] = await Promise.all([
    supabase.from('game_registrations').select('response').eq('game_id', game.id).eq('user_id', userId).maybeSingle(),
    supabase.from('game_registrations').select('id', { count: 'exact', head: true }).eq('game_id', game.id).eq('response', 'IN'),
    supabase.from('game_payments').select('status, method, amount').eq('game_id', game.id).eq('user_id', userId).maybeSingle()
  ]);

  return {
    state: upNextState({
      game,
      kickoff: gameKickoff(game),
      response: (regRes.data?.response as RegistrationResponse | undefined) ?? null,
      payment: (payRes.data as Pick<GamePayment, 'status' | 'method' | 'amount'> | null) ?? null,
      inCount: inRes.count ?? 0
    }),
    liveSessionId
  };
}

/** Read straight from profiles. Any failure, including before the migration, reads as "not chosen". */
export async function fetchFanTeams(userId: string): Promise<FanTeams> {
  const { data, error } = await supabase.from('profiles').select('club_team, country_team').eq('id', userId).maybeSingle();
  if (error) return { club: null, country: null };
  return { club: data?.club_team ?? null, country: data?.country_team ?? null };
}

export async function saveFanTeams(teams: FanTeams): Promise<void> {
  const { error } = await supabase.rpc('set_fan_teams', { p_club: teams.club, p_country: teams.country });
  if (error) throw new Error(/set_fan_teams/.test(error.message) ? "Saving teams isn't switched on yet." : error.message);
}
