/** Cards rise into place as they scroll into view; still when reduced motion is on. */
export const rise = (still: boolean | null, delay = 0) => ({
  initial: still ? false : { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { type: 'spring' as const, stiffness: 220, damping: 20, delay }
});

export const CARD = 'bg-pitch-950 border border-emerald-500/20 rounded-3xl p-5 sm:p-6';
export const HEADING = 'text-[10px] font-bold text-neutral-400 uppercase tracking-[0.2em]';
