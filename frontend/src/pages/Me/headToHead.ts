/** Your record against one player, counted over the matches where you were on opposite teams. */

import { supabase } from '../../lib/supabase';

export interface MatchTeam {
  id: string;
  session_team_stats?: { wins: number } | { wins: number }[] | null;
  team_players: { player_id: string }[];
}

export interface PlayedMatch {
  teams: MatchTeam[];
  events: { team_id: string; event_type: string }[];
}

export interface HeadToHead {
  wins: number;
  losses: number;
  level: number;
}

const recordedWins = (team: MatchTeam): number | undefined => [team.session_team_stats ?? []].flat()[0]?.wins;

/**
 * The team with more wins on the day had the better of it. Older matches have no
 * stored wins, so their goals decide.
 */
export function headToHead(matches: PlayedMatch[], myId: string, rivalId: string): HeadToHead {
  const record = { wins: 0, losses: 0, level: 0 };
  for (const match of matches) {
    const teamOf = (id: string) => match.teams.find((t) => t.team_players.some((p) => p.player_id === id));
    const mine = teamOf(myId);
    const theirs = teamOf(rivalId);
    if (!mine || !theirs || mine.id === theirs.id) continue;

    const stored = recordedWins(mine) !== undefined && recordedWins(theirs) !== undefined;
    const score = (team: MatchTeam) =>
      stored ? recordedWins(team)! : match.events.filter((e) => e.team_id === team.id && e.event_type === 'GOAL').length;
    const margin = score(mine) - score(theirs);
    record[margin > 0 ? 'wins' : margin < 0 ? 'losses' : 'level'] += 1;
  }
  return record;
}

export async function fetchPlayedMatches(): Promise<PlayedMatch[]> {
  const { data, error } = await supabase
    .from('sessions')
    .select('teams ( id, session_team_stats ( wins ), team_players ( player_id ) ), events ( team_id, event_type )')
    .eq('status', 'COMPLETED');
  if (error) throw new Error(error.message);
  return (data || []) as unknown as PlayedMatch[];
}
