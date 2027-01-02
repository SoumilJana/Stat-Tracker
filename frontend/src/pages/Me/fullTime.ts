/** Who earned a card from the latest finished match: the top team, and the award winners. */

import { supabase } from '../../lib/supabase';

export type Award = 'MOTM' | 'BEST_DEFENDER' | 'BEST_GK';

export interface ResultTeam {
  id: string;
  name: string;
  session_team_stats?: { wins: number } | { wins: number }[] | null;
  team_players: { player_id: string }[];
}

export interface MatchResult {
  date: string;
  location: string | null;
  teams: ResultTeam[];
  events: { team_id: string | null; player_id: string | null; assisted_by: string | null; event_type: string; is_own_goal: boolean | null }[];
  awards: { award_type: string; candidate_id: string }[];
}

/** `result` is your side first, then the others from the top: the goal score of a two-team match, otherwise games won. */
export type FullTimeCard = { result: number[] } & (
  | { kind: 'WINNERS'; teamName: string; playerIds: string[] }
  | { kind: Award; goals: number; assists: number }
);

const AWARDS: Award[] = ['MOTM', 'BEST_DEFENDER', 'BEST_GK'];

const gamesWon = (team: ResultTeam): number => [team.session_team_stats ?? []].flat()[0]?.wins ?? 0;

/** A shared top spot means there is no winning team that day. */
export function fullTimeCards(match: MatchResult, myId: string): FullTimeCard[] {
  const mySide = match.teams.find((t) => t.team_players.some((p) => p.player_id === myId));
  // Two teams play one match, so show the score the match page shows (own goals count for the side they went to)
  const shown = match.teams.length === 2
    ? (team: ResultTeam) => match.events.filter((e) => e.event_type === 'GOAL' && e.team_id === team.id).length
    : gamesWon;
  const others = match.teams.filter((t) => t !== mySide).map(shown).sort((a, b) => b - a);
  const result = mySide ? [shown(mySide), ...others] : others;
  const cards: FullTimeCard[] = [];
  const best = Math.max(0, ...match.teams.map(gamesWon));
  const top = match.teams.filter((t) => gamesWon(t) === best);
  if (best > 0 && top.length === 1 && top[0].team_players.some((p) => p.player_id === myId)) {
    cards.push({ kind: 'WINNERS', result, teamName: top[0].name, playerIds: top[0].team_players.map((p) => p.player_id) });
  }

  const goals = match.events.filter((e) => e.event_type === 'GOAL' && !e.is_own_goal);
  const mine = {
    goals: goals.filter((e) => e.player_id === myId).length,
    assists: goals.filter((e) => e.assisted_by === myId).length,
  };
  for (const award of AWARDS) {
    if (match.awards.some((a) => a.award_type === award && a.candidate_id === myId)) cards.push({ kind: award, result, ...mine });
  }
  return cards;
}

export async function fetchLatestResult(): Promise<MatchResult | null> {
  const { data, error } = await supabase
    .from('sessions')
    .select('id, date, location, teams ( id, name, session_team_stats ( wins ), team_players ( player_id ) ), events ( team_id, player_id, assisted_by, event_type, is_own_goal )')
    .eq('status', 'COMPLETED')
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const awards = await supabase.from('match_awards_view').select('award_type, candidate_id').eq('session_id', data.id);
  if (awards.error) throw new Error(awards.error.message);
  return { ...data, awards: awards.data ?? [] } as unknown as MatchResult;
}
