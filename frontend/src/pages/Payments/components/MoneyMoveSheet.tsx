import { useState } from 'react';
import { BottomSheet, fieldInput, fieldLabel, primaryButton } from './BottomSheet';
import type { PlayerOption } from './BookingSheet';

const TURF = '__turf__';

export interface MoneyMoveSheetProps {
  players: PlayerOption[];
  prefill?: { fromId: string; toId: string | null; amount: number };
  defaultFrom?: string | null;
  onSave: (move: { fromUser: string; toUser: string | null; toTurf: boolean; amount: number; note?: string }) => Promise<void>;
  onClose: () => void;
}

export function MoneyMoveSheet({ players, prefill, defaultFrom, onSave, onClose }: MoneyMoveSheetProps) {
  const [from, setFrom] = useState(prefill?.fromId ?? defaultFrom ?? '');
  const [to, setTo] = useState(prefill ? prefill.toId ?? TURF : TURF);
  const [amountText, setAmountText] = useState(prefill ? String(Math.round(prefill.amount)) : '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const amount = Number(amountText);
  const valid = !!from && amount > 0 && (to === TURF || (to !== '' && to !== from));

  const handleSave = async () => {
    if (!valid) return;
    try {
      setSaving(true);
      await onSave({ fromUser: from, toUser: to === TURF ? null : to, toTurf: to === TURF, amount, note: note.trim() || undefined });
      onClose();
    } catch {
      /* caller shows the error */
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      title="Record a hand-over"
      subtitle="Money passed between people, or paid to the turf."
      onClose={onClose}
      footer={
        <button type="button" className={primaryButton} disabled={!valid || saving} onClick={handleSave}>
          {saving ? 'Saving...' : 'Record hand-over'}
        </button>
      }
    >
      <div>
        <label htmlFor="move-from" className={fieldLabel}>
          Who paid
        </label>
        <select id="move-from" className={fieldInput} value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="" disabled>
            Pick a player
          </option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.username}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="move-to" className={fieldLabel}>
          Paid to
        </label>
        <select id="move-to" className={fieldInput} value={to} onChange={(e) => setTo(e.target.value)}>
          <option value={TURF}>The turf</option>
          {players
            .filter((p) => p.id !== from)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.username}
              </option>
            ))}
        </select>
      </div>

      <div>
        <label htmlFor="move-amount" className={fieldLabel}>
          Amount
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400" aria-hidden="true">
            ₹
          </span>
          <input
            id="move-amount"
            inputMode="numeric"
            placeholder="0"
            className={`${fieldInput} pl-7 tabular-nums placeholder:text-neutral-500`}
            value={amountText}
            onChange={(e) => setAmountText(e.target.value.replace(/[^\d.]/g, ''))}
          />
        </div>
      </div>

      <div>
        <label htmlFor="move-note" className={fieldLabel}>
          Note <span className="font-normal text-neutral-400">(optional)</span>
        </label>
        <input
          id="move-note"
          className={`${fieldInput} placeholder:text-neutral-500`}
          placeholder="e.g. paid at the counter"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={80}
        />
      </div>
    </BottomSheet>
  );
}
