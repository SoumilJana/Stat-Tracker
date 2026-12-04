import { useState } from 'react';
import { X, Check } from 'lucide-react';
import type { GamePayment } from '../../../types/gamePayment';
import type { PaymentStatusChoice } from '../../../lib/gamePaymentsApi';

const OPTIONS: Array<{ value: PaymentStatusChoice; label: string; hint: string }> = [
  { value: 'PAID_UPI', label: 'Paid (UPI)', hint: 'Money received online' },
  { value: 'PAID_CASH', label: 'Paid (Cash received)', hint: 'Cash handed over' },
  { value: 'CASH_DUE', label: 'Cash Due', hint: 'Will pay cash at the turf' },
  { value: 'PAY_LATER', label: 'Pay Later', hint: 'Will pay online later' },
  { value: 'NOT_PAID', label: 'Not paid', hint: 'Clear the payment (shows as Due)' }
];

/** Which option matches the player's current payment */
export function currentChoice(payment?: GamePayment | null): PaymentStatusChoice | null {
  if (!payment) return 'NOT_PAID';
  if (payment.status === 'VERIFIED') return payment.method === 'UPI' ? 'PAID_UPI' : 'PAID_CASH';
  if (payment.status === 'PENDING') return payment.method === 'CASH' ? 'CASH_DUE' : 'PAY_LATER';
  if (payment.status === 'UNREPORTED') return 'NOT_PAID';
  return null; // Reviewing / Rejected: no matching option, admin picks one
}

/** Who has a paid share: null = the collector (default), 'TURF' = turf counter */
export type HolderChoice = { holderId: string | null; toTurf: boolean };

const TURF = '__turf__';

export interface PaymentStatusSheetProps {
  username: string;
  payment?: GamePayment | null;
  /** Players who can hold the money; shows "Who has the money?" when given */
  holderOptions?: Array<{ id: string; username: string }>;
  /** Default holder's name (the collector) */
  collectorName?: string | null;
  onSave: (choice: PaymentStatusChoice, holder?: HolderChoice) => Promise<void>;
  onClose: () => void;
}

export function PaymentStatusSheet({ username, payment, holderOptions, collectorName, onSave, onClose }: PaymentStatusSheetProps) {
  const current = currentChoice(payment);
  const [selected, setSelected] = useState<PaymentStatusChoice | null>(current);
  const [saving, setSaving] = useState(false);
  const currentHolder = payment?.paid_to_turf ? TURF : payment?.collected_by ?? '';
  const [holder, setHolder] = useState<string>(currentHolder);
  const showHolder = !!holderOptions && (selected === 'PAID_CASH' || selected === 'PAID_UPI');
  const holderChanged = showHolder && holder !== currentHolder;

  const handleSave = async () => {
    if (!selected || (selected === current && !holderChanged)) return;
    try {
      setSaving(true);
      await onSave(
        selected,
        showHolder ? { holderId: holder === TURF || holder === '' ? null : holder, toTurf: holder === TURF } : undefined
      );
      onClose();
    } catch {
      /* error already shown by the caller; keep the sheet open to retry */
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Change payment status for ${username}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-neutral-900 border border-white/10 rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Payment status</p>
            <h3 className="text-lg font-black text-white">{username}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2" role="radiogroup">
          {OPTIONS.map((opt) => {
            const isSelected = selected === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelected(opt.value)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-all ${
                  isSelected
                    ? 'bg-primary-950/40 border-primary-500/50'
                    : 'bg-neutral-950/60 border-white/5 hover:border-white/20'
                }`}
              >
                <span>
                  <span className="block text-sm font-bold text-white">
                    {opt.label}
                    {current === opt.value && (
                      <span className="ml-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">Current</span>
                    )}
                  </span>
                  <span className="block text-[11px] text-neutral-400">{opt.hint}</span>
                </span>
                {isSelected && <Check className="w-4 h-4 text-primary-400 shrink-0" />}
              </button>
            );
          })}
        </div>

        {showHolder && (
          <div className="mt-4">
            <label htmlFor="status-holder" className="block text-[13px] font-semibold text-neutral-200 mb-1.5">
              Who has the money?
            </label>
            <select
              id="status-holder"
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
              className="w-full min-h-11 rounded-xl bg-neutral-950 border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-primary-500/60 focus:ring-2 focus:ring-primary-500/20"
            >
              <option value="">{collectorName ? `${collectorName} (collector)` : 'The collector'}</option>
              {selected === 'PAID_CASH' && <option value={TURF}>Paid at the turf counter</option>}
              {holderOptions!.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.username}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          disabled={!selected || (selected === current && !holderChanged) || saving}
          onClick={handleSave}
          className="mt-4 w-full py-3 rounded-xl bg-primary-500 hover:bg-primary-400 text-neutral-950 font-bold text-sm transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
        >
          {saving ? 'Saving...' : 'Update status'}
        </button>
      </div>
    </div>
  );
}
