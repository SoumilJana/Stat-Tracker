import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Clock } from 'lucide-react';
import type { UnpaidFinishedGame } from '../../../types/gamePayment';
import type { PaymentStatusChoice } from '../../../lib/gamePaymentsApi';
import { formatGameDate } from '../../../lib/whatsappSummary';

const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export interface PastDuesCardProps {
  dues: UnpaidFinishedGame[];
  currentUserId?: string;
  isAdmin?: boolean;
  /** Admin: mark someone paid for a finished game */
  onMarkPaid?: (gameId: string, userId: string, choice: PaymentStatusChoice) => Promise<void>;
}

/** Finished games still owed for. Players see their own; admins see everyone. */
export function PastDuesCard({ dues, currentUserId, isAdmin = false, onMarkPaid }: PastDuesCardProps) {
  const [busy, setBusy] = useState<string | null>(null);

  const mine = dues.filter((d) => d.user_id === currentUserId);
  const others = isAdmin ? dues.filter((d) => d.user_id !== currentUserId) : [];
  if (mine.length === 0 && others.length === 0) return null;

  const byGame = new Map<string, UnpaidFinishedGame[]>();
  others.forEach((d) => byGame.set(d.game_id, [...(byGame.get(d.game_id) ?? []), d]));

  const mark = async (d: UnpaidFinishedGame, choice: PaymentStatusChoice) => {
    if (!onMarkPaid) return;
    const key = `${d.game_id}:${d.user_id}`;
    try {
      setBusy(key);
      await onMarkPaid(d.game_id, d.user_id, choice);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      {mine.map((d) => {
        const waiting = d.status === 'AWAITING_VERIFICATION';
        return (
          <div
            key={d.game_id}
            role="alert"
            className={`rounded-2xl border p-4 flex items-start gap-3 ${
              waiting ? 'border-amber-500/30 bg-amber-500/10' : 'border-red-500/40 bg-red-500/10'
            }`}
          >
            {waiting ? (
              <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white">
                {waiting
                  ? `Your ${rs(d.amount)} for ${formatGameDate(d.game_date)} is waiting for the admin to confirm`
                  : `You haven't paid ${rs(d.amount)} for ${formatGameDate(d.game_date)}`}
              </p>
              <p className="text-xs text-neutral-400 mt-0.5">
                {waiting
                  ? 'This stays here until the admin marks it paid.'
                  : 'The game is over, but you played. This stays here until the admin marks you paid.'}
              </p>
            </div>
            <Link
              to={`/payments?game=${d.game_id}`}
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${
                waiting ? 'bg-white/5 text-neutral-200 hover:bg-white/10' : 'bg-red-500 text-white hover:bg-red-400'
              }`}
            >
              {waiting ? 'View' : 'Pay now'}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        );
      })}

      {byGame.size > 0 && (
        <div className="rounded-2xl border border-white/10 bg-neutral-900 p-4">
          <h3 className="text-sm font-bold text-white">Still unpaid from finished games</h3>
          <p className="text-xs text-neutral-400 mt-0.5">Players who played but haven't been marked paid.</p>
          <div className="mt-3 space-y-4">
            {[...byGame.entries()].map(([gameId, rows]) => (
              <div key={gameId}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                    {formatGameDate(rows[0].game_date)} · {rows.length} unpaid
                  </p>
                  <Link
                    to={`/payments?game=${gameId}`}
                    className="text-xs font-semibold text-primary-400 hover:text-primary-300 inline-flex items-center gap-1"
                  >
                    Open game <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
                <ul className="mt-2 divide-y divide-white/5">
                  {rows.map((d) => {
                    const key = `${d.game_id}:${d.user_id}`;
                    return (
                      <li key={key} className="py-2 flex items-center justify-between gap-2">
                        <span className="text-sm text-neutral-200 truncate">
                          {d.username || 'Former player'}
                          <span className="ml-2 text-xs text-neutral-500">
                            {d.status === 'AWAITING_VERIFICATION' ? 'says paid by UPI' : rs(d.amount)}
                          </span>
                        </span>
                        {onMarkPaid && (
                          <span className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={busy === key}
                              onClick={() => mark(d, 'PAID_UPI')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-bold hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              Paid UPI
                            </button>
                            <button
                              type="button"
                              disabled={busy === key}
                              onClick={() => mark(d, 'PAID_CASH')}
                              className="px-2.5 py-1.5 rounded-lg bg-white/5 text-neutral-200 text-xs font-bold hover:bg-white/10 disabled:opacity-50"
                            >
                              Paid cash
                            </button>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
