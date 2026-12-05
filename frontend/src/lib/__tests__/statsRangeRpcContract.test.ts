// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The Seasons page, monthly Leaderboard and player ratings all read these
// columns from get_player_stats_in_range. A migration once rebuilt the RPC
// without motm_awards and "Man of the Season" silently went blank, so this
// checks the latest definition in supabase/migrations still returns them.
const REQUIRED_COLUMNS = [
  'player_id',
  'matches_played',
  'goals',
  'assists',
  'wins',
  'losses',
  'best_defender_awards',
  'best_gk_awards',
  'motm_awards',
];

const migrationsDir = resolve(__dirname, '../../../../supabase/migrations');

function latestDefinition(): { file: string; returns: string } {
  const files = readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
  let latest: { file: string; returns: string } | null = null;
  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?get_player_stats_in_range\s*\([\s\S]*?RETURNS\s+TABLE\s*\(([\s\S]*?)\)\s*LANGUAGE/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(sql))) latest = { file, returns: m[1] };
  }
  if (!latest) throw new Error('get_player_stats_in_range not found in migrations');
  return latest;
}

describe('get_player_stats_in_range contract', () => {
  it('latest migration returns every column the frontend reads', () => {
    const { file, returns } = latestDefinition();
    const columns = returns
      .split(',')
      .map(c => c.trim().split(/\s+/)[0]?.toLowerCase())
      .filter(Boolean);
    for (const col of REQUIRED_COLUMNS) {
      expect(columns, `${file} is missing ${col}`).toContain(col);
    }
  });
});
