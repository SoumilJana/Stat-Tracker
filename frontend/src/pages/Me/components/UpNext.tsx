import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { formatGameDate } from '../../../lib/whatsappSummary';
import type { UpNextState } from '../meStats';
import type { HomeMatch } from '../homeApi';
import { CARD, HEADING, rise } from './motion';

const teamNames = (match: HomeMatch) =>
  [...(match.teams || [])].sort((a, b) => a.name.localeCompare(b.name)).map(t => t.name.replace('Team ', ''));

function status(state: Exclude<UpNextState, { kind: 'hidden' }>): { text: string; tone: string; action: string } {
  if (state.kind === 'unanswered') return { text: "You haven't answered yet", tone: 'text-amber-400', action: 'Answer' };
  if (state.kind === 'out') return { text: "You're out", tone: 'text-neutral-400', action: 'Change' };
  const { payment } = state;
  if (payment.kind === 'paid') return { text: "You're in · Paid", tone: 'text-emerald-400', action: 'View' };
  if (payment.kind === 'awaiting') return { text: "You're in · Payment awaiting verification", tone: 'text-amber-400', action: 'View' };
  if (payment.kind === 'due') {
    return { text: `You're in · ₹${Math.round(payment.amount)} due${payment.cash ? ' (cash)' : ''}`, tone: 'text-amber-400', action: 'Pay' };
  }
  return { text: "You're in", tone: 'text-emerald-400', action: 'View' };
}

/** The live match, the next game with your in/out and payment, or both in one card. */
export function UpNext({ state, match, spectator = false }: { state?: UpNextState; match: HomeMatch | null; spectator?: boolean }) {
  const still = useReducedMotion();
  const game = state && state.kind !== 'hidden' ? state : null;
  const live = match?.status === 'IN_PROGRESS';
  // A spectator (the manager) sees the game but has nothing to answer or pay
  const mine = game && !spectator ? status(game) : null;
  const teams = match ? teamNames(match) : [];

  return (
    <motion.section {...rise(still, 0.05)} className={CARD} aria-label="Up next">
      <div className="flex items-center justify-between gap-2">
        <h3 className={HEADING}>{live ? 'Live now' : 'Up next'}</h3>
        {match?.mode === 'SPECIAL_7V7' && (
          <span className="mr-auto px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/10 text-purple-400 border border-purple-500/20">7v7 Special</span>
        )}
        <Link to="/matches" className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1">
          Matches <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {!game && !match && <p className="mt-3 text-sm text-neutral-400">No upcoming game yet.</p>}

      {game && (
        <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-lg font-black text-white">{formatGameDate(game.game.game_date)}</p>
            {mine && <p className={`text-sm font-bold ${mine.tone}`}>{mine.text}</p>}
            <p className="text-xs text-neutral-500">{game.inCount} players in</p>
          </div>
          {mine && (
            <Link to="/payments" className="min-h-11 inline-flex items-center bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-black font-black text-xs uppercase tracking-widest px-5 rounded-full transition">
              {mine.action}
            </Link>
          )}
        </div>
      )}

      {match && (
        <Link to={`/matches/${match.id}`} className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white/[0.03] border border-white/[0.06] hover:border-emerald-500/30 px-4 py-3">
          <span className="text-sm font-bold text-white truncate">{teams.join(' vs ') || 'Teams to be set'}</span>
          <span className="text-xs text-neutral-400 shrink-0">{new Date(match.date).toLocaleDateString()}</span>
        </Link>
      )}
    </motion.section>
  );
}
