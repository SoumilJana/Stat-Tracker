import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { PlayerRosterItem } from '../../../types/gamePayment';
import { BottomSheet, fieldInput, fieldLabel, primaryButton } from './BottomSheet';

export interface PlayerOption {
  id: string;
  username: string;
}

export interface BookingSheetProps {
  players: PlayerOption[];
  bookedBy: string | null;
  /** null = same as the booker */
  collectorId: string | null;
  advance: number;
  fee: number;
  activeSquad: PlayerRosterItem[];
  waitingList: PlayerRosterItem[];
  squadCapacity: number;
  /** Players who have a UPI account linked */
  upiOwnerIds: string[];
  onSave: (roles: { bookedBy: string | null; collectorId: string | null; bookingAdvance: number }) => Promise<void>;
  onClose: () => void;
}

const SAME = '__same__';

export function BookingSheet({
  players,
  bookedBy,
  collectorId,
  advance,
  fee,
  activeSquad,
  waitingList,
  squadCapacity,
  upiOwnerIds,
  onSave,
  onClose
}: BookingSheetProps) {
  const [booker, setBooker] = useState(bookedBy ?? '');
  const [collector, setCollector] = useState(collectorId && collectorId !== bookedBy ? collectorId : SAME);
  const [advanceText, setAdvanceText] = useState(String(Math.round(advance)));
  const [saving, setSaving] = useState(false);

  const nameOf = (id: string) => players.find((p) => p.id === id)?.username ?? 'this player';
  const advanceValue = Number(advanceText);
  const advanceValid = advanceText.trim() !== '' && Number.isFinite(advanceValue) && advanceValue >= 0;
  const effectiveCollector = collector === SAME ? booker : collector;

  // Warnings
  const inSquad = booker && activeSquad.some((p) => p.user_id === booker);
  const onWaitlist = booker && waitingList.some((p) => p.user_id === booker);
  const bumped =
    booker && !inSquad && activeSquad.length >= squadCapacity
      ? [...activeSquad].reverse().find((p) => p.payment?.status !== 'VERIFIED' && p.user_id !== booker)
      : undefined;
  const oldBookerLeaves = bookedBy && bookedBy !== booker;
  const collectorNoUpi = effectiveCollector && !upiOwnerIds.includes(effectiveCollector);

  const changed =
    (booker || null) !== (bookedBy ?? null) ||
    (collector === SAME ? null : collector) !== (collectorId && collectorId !== bookedBy ? collectorId : null) ||
    advanceValue !== Math.round(advance);

  const handleSave = async () => {
    if (!advanceValid) return;
    try {
      setSaving(true);
      await onSave({
        bookedBy: booker || null,
        collectorId: collector === SAME ? null : collector,
        bookingAdvance: advanceValue
      });
      onClose();
    } catch {
      /* caller shows the error; keep the sheet open */
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      title="Turf booking"
      subtitle="Who paid the advance, and who players pay."
      onClose={onClose}
      footer={
        <button type="button" className={primaryButton} disabled={!changed || !advanceValid || saving} onClick={handleSave}>
          {saving ? 'Saving...' : 'Save booking'}
        </button>
      }
    >
      <div>
        <label htmlFor="booking-booker" className={fieldLabel}>
          Booked by
        </label>
        <select id="booking-booker" className={fieldInput} value={booker} onChange={(e) => setBooker(e.target.value)}>
          <option value="">Nobody yet</option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.username}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-neutral-400 mt-1.5">
          They're put in the squad and marked paid: the advance is their share.
        </p>
      </div>

      <div>
        <label htmlFor="booking-advance" className={fieldLabel}>
          Advance paid to the turf
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400" aria-hidden="true">
            ₹
          </span>
          <input
            id="booking-advance"
            inputMode="numeric"
            className={`${fieldInput} pl-7 tabular-nums`}
            value={advanceText}
            onChange={(e) => setAdvanceText(e.target.value.replace(/[^\d.]/g, ''))}
            aria-invalid={!advanceValid}
          />
        </div>
        {advanceValid && advanceValue !== fee && booker && (
          <p className="text-[11px] text-neutral-400 mt-1.5 tabular-nums">
            {advanceValue < fee
              ? `${nameOf(booker)} still owes ₹${Math.round(fee - advanceValue)} of the ₹${Math.round(fee)} fee.`
              : `₹${Math.round(advanceValue - fee)} more than the fee: ${nameOf(booker)} gets it back from the pot.`}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="booking-collector" className={fieldLabel}>
          Players pay
        </label>
        <select
          id="booking-collector"
          className={fieldInput}
          value={collector}
          onChange={(e) => setCollector(e.target.value)}
        >
          <option value={SAME}>{booker ? `${nameOf(booker)} (the booker)` : 'The booker'}</option>
          {players
            .filter((p) => p.id !== booker)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.username}
              </option>
            ))}
        </select>
      </div>

      {(bumped || onWaitlist || oldBookerLeaves || collectorNoUpi) && (
        <ul className="space-y-2 rounded-xl bg-amber-500/5 border border-amber-500/20 p-3">
          {bumped && (
            <li className="flex gap-2 text-xs text-amber-100">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              Squad is full: {bumped.username} moves to the waiting list.
            </li>
          )}
          {onWaitlist && !bumped && (
            <li className="flex gap-2 text-xs text-amber-100">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              {nameOf(booker)} moves up from the waiting list.
            </li>
          )}
          {oldBookerLeaves && (
            <li className="flex gap-2 text-xs text-amber-100">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              {nameOf(bookedBy!)} is no longer marked paid and pays like everyone else.
            </li>
          )}
          {collectorNoUpi && (
            <li className="flex gap-2 text-xs text-amber-100">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              {nameOf(effectiveCollector)} has no UPI account in the app. Players can still pay them cash.
            </li>
          )}
        </ul>
      )}
    </BottomSheet>
  );
}
