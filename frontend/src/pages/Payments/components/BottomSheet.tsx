import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export interface BottomSheetProps {
  title: string;
  /** One line under the title */
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Sticky action row at the bottom */
  footer?: React.ReactNode;
}

/**
 * Bottom sheet on phones, centred dialog from `sm` up. Escape and the scrim
 * close it; focus moves into the sheet on open.
 */
export function BottomSheet({ title, subtitle, onClose, children, footer }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-3"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-md max-h-[90dvh] flex flex-col bg-neutral-900 border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl outline-none animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-neutral-700" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <h3 className="text-lg font-black text-white tracking-tight">{title}</h3>
            {subtitle && <p className="text-xs text-neutral-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 min-h-11 min-w-11 -mr-2 -mt-1 inline-flex items-center justify-center rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-4 space-y-4">{children}</div>
        {footer && (
          <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-white/5">{footer}</div>
        )}
      </div>
    </div>
  );
}

export const fieldLabel = 'block text-[13px] font-semibold text-neutral-200 mb-1.5';
export const fieldInput =
  'w-full min-h-11 rounded-xl bg-neutral-950 border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-primary-500/60 focus:ring-2 focus:ring-primary-500/20';
export const primaryButton =
  'w-full min-h-12 rounded-xl bg-primary-500 hover:bg-primary-400 text-neutral-950 font-bold text-sm transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100';
