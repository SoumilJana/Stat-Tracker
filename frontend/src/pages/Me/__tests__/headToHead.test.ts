import { describe, expect, it } from 'vitest';
import { headToHead, type PlayedMatch } from '../headToHead';

const team = (id: string, players: string[], wins?: number) => ({
  id,
  team_players: players.map((player_id) => ({ player_id })),
  session_team_stats: wins === undefined ? [] : [{ wins }],
});
const goal = (team_id: string) => ({ team_id, event_type: 'GOAL' });

describe('headToHead', () => {
  it('counts only matches on opposite teams, by team wins', () => {
    const matches: PlayedMatch[] = [
      { teams: [team('a', ['me'], 1), team('b', ['them'], 0)], events: [] },
      { teams: [team('c', ['me'], 3), team('d', ['them'], 5)], events: [] },
      { teams: [team('e', ['me'], 2), team('f', ['them'], 2)], events: [] },
      { teams: [team('g', ['me', 'them'], 1), team('h', [], 0)], events: [] },
      { teams: [team('i', ['me'], 1)], events: [] },
    ];
    expect(headToHead(matches, 'me', 'them')).toEqual({ wins: 1, losses: 1, level: 1 });
  });
  it('falls back to goals for matches without stored wins', () => {
    const matches: PlayedMatch[] = [{ teams: [team('a', ['me']), team('b', ['them'])], events: [goal('a'), goal('a'), goal('b')] }];
    expect(headToHead(matches, 'me', 'them')).toEqual({ wins: 1, losses: 0, level: 0 });
  });
});
