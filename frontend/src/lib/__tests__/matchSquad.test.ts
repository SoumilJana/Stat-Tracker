import { describe, it, expect } from 'vitest';
import { compareSquadToTeams, summarizeMatchPayments, type TeamLineup } from '../matchSquad';
import type { GamePayment } from '../../types/gamePayment';

const lineups: TeamLineup[] = [
  { teamName: 'Team A', players: [{ id: 'a', username: 'Ann' }, { id: 'b', username: 'Ben' }] },
  { teamName: 'Team B', players: [{ id: 'c', username: 'Cal' }, { id: 'd', username: 'Dev' }] }
];

const pay = (user_id: string, status: GamePayment['status']): GamePayment => ({
  id: user_id, game_id: 'g', user_id, amount: 80, method: 'UPI', status
});

describe('compareSquadToTeams', () => {
  it('finds players who left the squad and squad players on no team', () => {
    const squad = [
      { user_id: 'a', username: 'Ann' },
      { user_id: 'b', username: 'Ben' },
      { user_id: 'c', username: 'Cal' },
      { user_id: 'e', username: 'Eve' }
    ];
    expect(compareSquadToTeams(squad, lineups)).toEqual({
      leftSquad: [{ id: 'd', name: 'Dev', teamName: 'Team B' }],
      notOnTeam: [{ id: 'e', name: 'Eve' }]
    });
  });

  it('reports nothing when the squad matches the teams', () => {
    const squad = ['a', 'b', 'c', 'd'].map((id) => ({ user_id: id, username: id }));
    expect(compareSquadToTeams(squad, lineups)).toEqual({ leftSquad: [], notOnTeam: [] });
  });
});

describe('summarizeMatchPayments', () => {
  it('splits team players into paid, waiting for the admin and not paid', () => {
    const summary = summarizeMatchPayments(lineups, [pay('a', 'VERIFIED'), pay('b', 'AWAITING_VERIFICATION'), pay('c', 'PENDING')]);
    expect(summary).toEqual({ total: 4, paid: 1, checking: ['Ben'], due: ['Cal', 'Dev'] });
  });
});
