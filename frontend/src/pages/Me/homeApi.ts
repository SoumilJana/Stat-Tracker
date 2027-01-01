import { supabase } from '../../lib/supabase';
import type { SeasonDef } from '../../lib/seasons';

/** The squad-wide numbers and matches the Home page shows. */
const MATCH_FIELDS = 'id, date, status, mode, location, teams ( id, name ), events ( team_id, event_type )';

export interface HomeMatch {
  id: string;
  date: string;
  status: string;
  mode: string;
  teams: Array<{ id: string; name: string }>;
  events: Array<{ team_id: string; event_type: string }>;
}

export async function fetchHome(season: SeasonDef) {
  const goals = () => supabase.from('events').select('*', { count: 'exact', head: true }).eq('event_type', 'GOAL');
  const played = () => supabase.from('sessions').select('*', { count: 'exact', head: true }).eq('status', 'COMPLETED');
  const [all, allPlayed, inSeason, inSeasonPlayed, last, next] = await Promise.all([
    goals(),
    played(),
    goals().gte('timestamp', season.startDate).lt('timestamp', season.endDate),
    played().gte('date', season.startDate).lt('date', season.endDate),
    supabase.from('sessions').select(MATCH_FIELDS).eq('status', 'COMPLETED').order('date', { ascending: false }).limit(1),
    supabase.from('sessions').select(MATCH_FIELDS).in('status', ['SCHEDULED', 'IN_PROGRESS']).order('date', { ascending: false }).limit(1)
  ]);
  return {
    totalGoals: all.count || 0,
    totalMatches: allPlayed.count || 0,
    seasonGoals: inSeason.count || 0,
    seasonMatches: inSeasonPlayed.count || 0,
    lastMatch: (last.data?.[0] as unknown as HomeMatch) || null,
    nextMatch: (next.data?.[0] as unknown as HomeMatch) || null
  };
}
