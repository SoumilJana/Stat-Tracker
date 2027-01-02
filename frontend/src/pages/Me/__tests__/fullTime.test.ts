import { describe, expect, it } from 'vitest';
import { fullTimeCards, type MatchResult } from '../fullTime';

const match = (aWins: number, bWins: number): MatchResult => ({
  date: '2027-01-02T01:30:00Z',
  location: 'Turf',
  teams: [
    { id: 'a', name: 'Team A', session_team_stats: { wins: aWins }, team_players: [{ player_id: 'me' }, { player_id: 'pal' }] },
    { id: 'b', name: 'Team B', session_team_stats: [{ wins: bWins }], team_players: [{ player_id: 'them' }] },
  ],
  events: [
    { team_id: 'a', player_id: 'me', assisted_by: null, event_type: 'GOAL', is_own_goal: false },
    // An own goal is recorded against the side it counted for
    { team_id: 'b', player_id: 'me', assisted_by: null, event_type: 'GOAL', is_own_goal: true },
    { team_id: 'a', player_id: 'pal', assisted_by: 'me', event_type: 'GOAL', is_own_goal: null },
  ],
  awards: [{ award_type: 'BEST_GK', candidate_id: 'them' }],
});

describe('fullTimeCards', () => {
  it('gives the top team a winners card with its players', () => {
    expect(fullTimeCards(match(5, 3), 'me')).toEqual([{ kind: 'WINNERS', result: [2, 1], teamName: 'Team A', playerIds: ['me', 'pal'] }]);
  });

  it('gives no team card on a tie or to the losing side', () => {
    expect(fullTimeCards(match(4, 4), 'me')).toEqual([]);
    expect(fullTimeCards(match(2, 3), 'me')).toEqual([]);
    expect(fullTimeCards(match(0, 0), 'me')).toEqual([]);
  });

  it('gives an award card even from the losing team', () => {
    expect(fullTimeCards(match(5, 3), 'them')).toEqual([{ kind: 'BEST_GK', result: [1, 2], goals: 0, assists: 0 }]);
  });

  it('shows games won when three teams played', () => {
    const m = match(5, 3);
    m.teams.push({ id: 'c', name: 'Team C', session_team_stats: { wins: 4 }, team_players: [] });
    expect(fullTimeCards(m, 'me')[0].result).toEqual([5, 4, 3]);
  });

  it('leaves own goals out of the night on an award card', () => {
    const m = match(1, 2);
    m.awards = [{ award_type: 'MOTM', candidate_id: 'me' }];
    expect(fullTimeCards(m, 'me')).toEqual([{ kind: 'MOTM', result: [2, 1], goals: 1, assists: 1 }]);
  });
});
