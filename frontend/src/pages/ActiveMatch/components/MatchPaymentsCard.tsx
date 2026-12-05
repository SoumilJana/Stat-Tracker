import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Wallet } from 'lucide-react';
import {
  fetchGameById,
  fetchGameRegistrations,
  fetchGamePayments,
  buildPlayerRoster
} from '../../../lib/gamePaymentsApi';
import { compareSquadToTeams, summarizeMatchPayments, type TeamLineup } from '../../../lib/matchSquad';
import type { Game, GamePayment, GameRegistration } from '../../../types/gamePayment';

interface MatchPaymentsCardProps {
  gameId: string;
  teams: { id: string; name: string }[];
  /** team id -> player profiles */
  teamPlayers: Record<string, { id: string; username?: string | null }[]>;
  isAdmin: boolean;
  isCompleted: boolean;
}

/** The game this match was made from: who has paid, and squad changes since teams were set */
export function MatchPaymentsCard({ gameId, teams, teamPlayers, isAdmin, isCompleted }: MatchPaymentsCardProps) {
  const [data, setData] = useState<{ game: Game | null; regs: GameRegistration[]; payments: GamePayment[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchGameById(gameId), fetchGameRegistrations(gameId), fetchGamePayments(gameId)])
      .then(([game, regs, payments]) => {
        if (!cancelled) setData({ game, regs, payments });
      })
      .catch(() => undefined); // extra info: the match page works without it
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  const lineups: TeamLineup[] = useMemo(
    () => teams.map((t) => ({ teamName: t.name, players: teamPlayers[t.id] ?? [] })),
    [teams, teamPlayers]
  );

  if (!data?.game) return null;

  const pay = summarizeMatchPayments(lineups, data.payments);
  const { activeSquad } = buildPlayerRoster(data.regs, data.payments, data.game.squad_capacity);
  const changes = compareSquadToTeams(activeSquad, lineups);
  const showChanges = isAdmin && !isCompleted && (changes.leftSquad.length > 0 || changes.notOnTeam.length > 0);
  const allPaid = pay.total > 0 && pay.paid === pay.total;

  return (
    <div className="mx-4 sm:mx-0 mb-4 space-y-3">
      <div className="rounded-2xl border border-white/10 bg-neutral-900 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Wallet className={`w-5 h-5 shrink-0 ${allPaid ? 'text-emerald-400' : 'text-amber-400'}`} />
            <p className="text-sm font-bold text-white">
              {pay.paid}/{pay.total} paid
              {isCompleted && !allPaid && <span className="ml-2 text-xs font-semibold text-red-400">Game over, still due</span>}
            </p>
          </div>
          <Link
            to={`/payments?game=${gameId}`}
            className="shrink-0 text-xs font-semibold text-primary-400 hover:text-primary-300 inline-flex items-center gap-1"
          >
            Payments <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {pay.due.length > 0 && (
          <p className="mt-2 text-xs text-neutral-300">
            <span className="font-bold text-red-400">Not paid: </span>
            {pay.due.join(', ')}
          </p>
        )}
        {pay.checking.length > 0 && (
          <p className="mt-1 text-xs text-neutral-300">
            <span className="font-bold text-amber-400">Waiting for admin to confirm: </span>
            {pay.checking.join(', ')}
          </p>
        )}
      </div>

      {showChanges && (
        <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-neutral-200 space-y-1">
            <p className="text-sm font-bold text-white">The squad changed after the teams were set</p>
            {changes.leftSquad.length > 0 && (
              <p>
                <span className="font-bold text-amber-300">Out of the squad, still on a team: </span>
                {changes.leftSquad.map((p) => `${p.name} (${p.teamName})`).join(', ')}
              </p>
            )}
            {changes.notOnTeam.length > 0 && (
              <p>
                <span className="font-bold text-amber-300">In the squad, on no team: </span>
                {changes.notOnTeam.map((p) => p.name).join(', ')}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
