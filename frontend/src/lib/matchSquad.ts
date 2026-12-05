import type { GamePayment } from '../types/gamePayment';

export interface TeamLineup {
  teamName: string;
  players: { id: string; username?: string | null }[];
}

export interface SquadChanges {
  /** On a team, but no longer in the game's squad (dropped out / moved to waiting) */
  leftSquad: { id: string; name: string; teamName: string }[];
  /** In the game's squad, but on no team */
  notOnTeam: { id: string; name: string }[];
}

/** What changed in the game's squad since the teams were set */
export function compareSquadToTeams(
  squad: { user_id: string; username: string }[],
  lineups: TeamLineup[]
): SquadChanges {
  const squadIds = new Set(squad.map((p) => p.user_id));
  const onTeam = new Set<string>();
  const leftSquad: SquadChanges['leftSquad'] = [];

  lineups.forEach((t) =>
    t.players.forEach((p) => {
      onTeam.add(p.id);
      if (!squadIds.has(p.id)) leftSquad.push({ id: p.id, name: p.username || 'Unknown', teamName: t.teamName });
    })
  );

  const notOnTeam = squad
    .filter((p) => !onTeam.has(p.user_id))
    .map((p) => ({ id: p.user_id, name: p.username }));

  return { leftSquad, notOnTeam };
}

export interface MatchPaymentSummary {
  total: number;
  paid: number;
  /** Said they paid by UPI, admin hasn't confirmed */
  checking: string[];
  /** Nothing paid yet */
  due: string[];
}

/** Who on the teams has paid for the game */
export function summarizeMatchPayments(lineups: TeamLineup[], payments: GamePayment[]): MatchPaymentSummary {
  const byUser = new Map(payments.map((p) => [p.user_id, p]));
  const players = lineups.flatMap((t) => t.players);
  const summary: MatchPaymentSummary = { total: players.length, paid: 0, checking: [], due: [] };

  players.forEach((p) => {
    const status = byUser.get(p.id)?.status;
    const name = p.username || 'Unknown';
    if (status === 'VERIFIED') summary.paid += 1;
    else if (status === 'AWAITING_VERIFICATION') summary.checking.push(name);
    else summary.due.push(name);
  });

  return summary;
}
