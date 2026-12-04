import { useState } from 'react';
import { ArrowRight, Pencil, Plus, Undo2, AlertTriangle, Check, Ticket, Wallet } from 'lucide-react';
import type { MoneyTrail, Transfer } from '../../../lib/moneyTrail';
import { holderDetail } from '../../../lib/moneyTrail';
import type { MoneyMove } from '../../../types/gamePayment';

const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export interface MoneyTrailCardProps {
  trail: MoneyTrail;
  moves: MoneyMove[];
  names: Record<string, string>;
  isAdmin?: boolean;
  /** Admin: open booker / collector / advance settings */
  onEditRoles?: () => void;
  /** Admin: record a hand-over (prefilled from a suggestion when given) */
  onRecordMove?: (prefill?: Transfer) => void;
  /** Admin: mark a suggested hand-over as done */
  onCompleteTransfer?: (t: Transfer) => Promise<void>;
  onUndoMove?: (move: MoneyMove) => void;
}

function Section({ title, children, prominent = false }: { title: string; children: React.ReactNode; prominent?: boolean }) {
  return (
    <section className="pt-4 mt-4 border-t border-white/5">
      <h4 className={prominent ? 'text-base font-bold text-white mb-2.5' : 'text-[13px] font-bold text-neutral-200 mb-2'}>{title}</h4>
      {children}
    </section>
  );
}

export function MoneyTrailCard({
  trail: t,
  moves,
  names,
  isAdmin = false,
  onEditRoles,
  onRecordMove,
  onCompleteTransfer,
  onUndoMove
}: MoneyTrailCardProps) {
  const [busy, setBusy] = useState<number | null>(null);

  const held = t.holders.reduce((s, h) => s + h.amount, 0);
  const checking = t.checking.reduce((s, c) => s + c.amount, 0);
  const total = Math.max(t.turfCost, 1);
  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / total) * 100))}%`;
  const turfPaidShown = Math.min(t.turfPaid, t.turfCost);
  const heldShown = Math.min(held, Math.max(0, t.turfCost - turfPaidShown));
  const checkingShown = Math.min(checking, Math.max(0, t.turfCost - turfPaidShown - heldShown));

  const nameOf = (id: string | null) => (id ? names[id] || 'Former player' : 'Turf');

  const complete = async (tr: Transfer, i: number) => {
    if (!onCompleteTransfer) return;
    try {
      setBusy(i);
      await onCompleteTransfer(tr);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bg-neutral-900 border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-white tracking-tight">Turf money</h3>
          <p className="text-xs text-neutral-400 mt-0.5 tabular-nums">
            {rs(t.collected)} of {rs(t.turfCost)} collected
            {t.turfDue > 0 ? '' : ' · turf fully paid'}
          </p>
        </div>
        {isAdmin && onEditRoles && (
          <button
            type="button"
            onClick={onEditRoles}
            className="shrink-0 min-h-11 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-white/10 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-95"
          >
            <Pencil className="w-3.5 h-3.5" />
            Booking
          </button>
        )}
      </div>

      {/* Who booked, who to pay */}
      {t.bookerId ? (
        <dl className="grid grid-cols-2 gap-2 mt-3">
          <div className="rounded-xl bg-neutral-950/70 border border-white/5 px-3 py-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-neutral-400">
              <Ticket className="w-3.5 h-3.5 text-primary-400" aria-hidden="true" />
              Booked by
            </dt>
            <dd className="text-sm font-bold text-white truncate">{t.bookerName}</dd>
            <dd className="text-[11px] text-neutral-400 tabular-nums">{rs(t.advance)} advance paid</dd>
          </div>
          <div className="rounded-xl bg-neutral-950/70 border border-white/5 px-3 py-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-neutral-400">
              <Wallet className="w-3.5 h-3.5 text-primary-400" aria-hidden="true" />
              Pay to
            </dt>
            <dd className="text-sm font-bold text-white truncate">{t.collectorName}</dd>
            <dd className="text-[11px] text-neutral-400">UPI or cash</dd>
          </div>
        </dl>
      ) : (
        isAdmin &&
        onEditRoles && (
          <button
            type="button"
            onClick={onEditRoles}
            className="mt-3 w-full min-h-11 rounded-xl border border-dashed border-primary-500/40 text-primary-300 text-sm font-semibold hover:bg-primary-500/5 transition-colors"
          >
            Set who booked the turf
          </button>
        )
      )}

      {/* Turf cost meter */}
      <div className="mt-4">
        <div
          className="h-2.5 w-full rounded-full bg-neutral-800 overflow-hidden flex"
          role="img"
          aria-label={`Turf ${rs(t.turfCost)}: ${rs(turfPaidShown)} paid to the turf, ${rs(heldShown)} collected, ${rs(checkingShown)} being checked`}
        >
          <div className="h-full bg-emerald-600" style={{ width: pct(turfPaidShown) }} />
          <div className="h-full bg-emerald-400" style={{ width: pct(heldShown) }} />
          <div className="h-full bg-amber-400/80" style={{ width: pct(checkingShown) }} />
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[11px] text-neutral-300 tabular-nums">
          <li className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
            Paid to turf {rs(t.turfPaid)}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Held {rs(held)}
          </li>
          {checking > 0 && (
            <li className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400/80" aria-hidden="true" />
              Being checked {rs(checking)}
            </li>
          )}
          {t.turfCost - turfPaidShown - heldShown - checkingShown > 0 && (
            <li className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-neutral-600" aria-hidden="true" />
              To come {rs(t.turfCost - turfPaidShown - heldShown - checkingShown)}
            </li>
          )}
        </ul>
      </div>

      {(t.due.length > 0 || t.checking.length > 0) && (
        <Section title="Still to pay" prominent>
          <ul className="flex flex-wrap gap-2">
            {t.due.map((d) => (
              <li
                key={`due-${d.userId}`}
                className="text-[15px] font-semibold px-3 py-2 rounded-xl bg-neutral-950/70 border border-white/15 text-white tabular-nums"
              >
                {d.name} <span className="text-orange-300 font-bold">{rs(d.amount)}</span>
                {d.topUp ? <span className="text-neutral-400 font-medium text-[13px]"> top-up</span> : null}
              </li>
            ))}
            {t.checking.map((c) => (
              <li
                key={`chk-${c.userId}`}
                className="text-[15px] font-semibold px-3 py-2 rounded-xl bg-amber-500/5 border border-amber-500/25 text-white tabular-nums"
              >
                {c.name} <span className="text-amber-300 font-bold">{rs(c.amount)}</span>
                <span className="text-neutral-400 font-medium text-[13px]"> being checked</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {t.holders.length > 0 && (
        <Section title="Who has the money">
          <ul className="divide-y divide-white/5">
            {t.holders.map((h) => (
              <li key={h.userId ?? 'unassigned'} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className={`text-sm font-semibold truncate ${h.userId ? 'text-white' : 'text-amber-300'}`}>{h.name}</p>
                  {holderDetail(h) && <p className="text-[11px] text-neutral-400">{holderDetail(h)}</p>}
                </div>
                <span className="text-sm font-bold text-emerald-300 tabular-nums shrink-0">{rs(h.amount)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {t.refunds.length > 0 && (
        <Section title="Refunds owed">
          <ul className="space-y-1.5">
            {t.refunds.map((r) => (
              <li key={`ref-${r.userId}-${r.reason}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-neutral-200 min-w-0">
                  {r.holderName} <ArrowRight className="inline w-3.5 h-3.5 text-neutral-500" aria-label="to" /> {r.name}
                  <span className="text-[11px] text-neutral-400"> · {r.reason === 'fee' ? 'fee dropped' : 'dropped out'}</span>
                </span>
                <span className="font-bold text-amber-300 tabular-nums shrink-0">{rs(r.amount)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {t.transfers.length > 0 && (
        <Section title="To square up">
          <ul className="space-y-2">
            {t.transfers.map((tr, i) => (
              <li
                key={`${tr.fromId}-${tr.toId ?? 'turf'}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-neutral-950/70 border border-white/5 pl-3 pr-1.5 py-1.5"
              >
                <span className="text-sm text-neutral-100 min-w-0 flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold">{tr.fromName}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" aria-label="pays" />
                  <span className="font-semibold">{tr.toId ? tr.toName : 'the turf'}</span>
                  <span className="font-bold text-primary-300 tabular-nums">{rs(tr.amount)}</span>
                </span>
                {isAdmin && onCompleteTransfer && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => complete(tr, i)}
                    className="shrink-0 min-h-11 px-3 rounded-lg bg-primary-500 hover:bg-primary-400 text-neutral-950 text-xs font-bold inline-flex items-center gap-1 transition-colors active:scale-95 disabled:opacity-50"
                    aria-label={`Mark ${tr.fromName} paid ${tr.toId ? tr.toName : 'the turf'} ${rs(tr.amount)}`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {busy === i ? 'Saving' : 'Done'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {(t.expectedGap < 0 || t.unrecovered.length > 0 || t.extra > 0 || t.turfShort > 0 || t.waitlistHeld.length > 0) && (
        <ul className="mt-4 space-y-1.5">
          {t.turfShort > 0 && t.due.length > 0 && (
            <li className="text-xs text-neutral-300 flex gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="tabular-nums">
                {rs(t.turfDue)} left to pay the turf
                {t.turfDue - t.turfShort > 0 && t.collectorName ? `: ${t.collectorName} has ${rs(t.turfDue - t.turfShort)} for it` : ''}, the rest comes in as everyone pays.
              </span>
            </li>
          )}
          {t.expectedGap < 0 && (
            <li className="text-xs text-neutral-300 flex gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="tabular-nums">
                {rs(-t.expectedGap)} short even if everyone pays. Raise the fee or find more players.
              </span>
            </li>
          )}
          {t.unrecovered.map((u) => (
            <li key={`unrec-${u.userId}`} className="text-xs text-neutral-300 flex gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="tabular-nums">{u.name} is {rs(u.amount)} out of pocket.</span>
            </li>
          ))}
          {t.waitlistHeld.map((w) => (
            <li key={`wl-${w.userId}`} className="text-xs text-neutral-400 tabular-nums">
              {w.holderName} holds {rs(w.amount)} from {w.name} (waiting list): refunded if they don't get a spot.
            </li>
          ))}
          {t.extra > 0 && (
            <li className="text-xs text-neutral-300 tabular-nums">
              {rs(t.extra)} extra with {t.collectorName}.
            </li>
          )}
        </ul>
      )}

      {t.settled && t.collected > 0 && (
        <p className="mt-4 text-sm font-semibold text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4" aria-hidden="true" />
          All square. Nobody owes anyone.
        </p>
      )}

      {isAdmin && moves.length > 0 && (
        <Section title="Recorded hand-overs">
          <ul className="space-y-1">
            {moves.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-neutral-300 min-w-0 tabular-nums">
                  {nameOf(m.from_user)} <ArrowRight className="inline w-3.5 h-3.5 text-neutral-500" aria-label="to" />{' '}
                  {m.to_turf ? 'the turf' : nameOf(m.to_user)} {rs(m.amount)}
                  {m.note ? <span className="text-[11px] text-neutral-500"> · {m.note}</span> : null}
                </span>
                {onUndoMove && (
                  <button
                    type="button"
                    onClick={() => onUndoMove(m)}
                    className="shrink-0 min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                    aria-label={`Undo ${nameOf(m.from_user)} to ${m.to_turf ? 'the turf' : nameOf(m.to_user)} ${rs(m.amount)}`}
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {isAdmin && onRecordMove && (
        <button
          type="button"
          onClick={() => onRecordMove()}
          className="mt-4 w-full min-h-11 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-white/10 text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
        >
          <Plus className="w-4 h-4" />
          Record a hand-over
        </button>
      )}
    </div>
  );
}
