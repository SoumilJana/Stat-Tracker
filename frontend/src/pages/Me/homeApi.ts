import { supabase } from '../../lib/supabase';

/** The match being played or coming up. */
const MATCH_FIELDS = 'id, date, status, mode, location, teams ( id, name ), events ( team_id, event_type )';

export interface HomeMatch {
  id: string;
  date: string;
  status: string;
  mode: string;
  teams: Array<{ id: string; name: string }>;
  events: Array<{ team_id: string; event_type: string }>;
}

export async function fetchNextMatch(): Promise<HomeMatch | null> {
  const { data } = await supabase.from('sessions').select(MATCH_FIELDS).in('status', ['SCHEDULED', 'IN_PROGRESS']).order('date', { ascending: false }).limit(1);
  return (data?.[0] as unknown as HomeMatch) || null;
}
