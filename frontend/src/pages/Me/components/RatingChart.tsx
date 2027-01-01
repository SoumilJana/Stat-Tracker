import { motion, useReducedMotion } from 'framer-motion';
import { BASE_OVR, type RatingBreakdown, type RatingComponentKey } from '../../../lib/playerRating';
import { CARD, HEADING, rise } from './motion';

const LABELS: Record<RatingComponentKey, string> = {
  GOAL: 'Goals', ASSIST: 'Assists', GAA: 'Defence', AWARD: 'Awards', RELIABILITY: 'Reliability',
};

const point = (i: number, score: number) => {
  const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
  return [150 + Math.cos(angle) * 90 * score, 125 + Math.sin(angle) * 90 * score] as const;
};
const polygon = (scores: number[]) => scores.map((s, i) => point(i, s).join(',')).join(' ');

/** The five parts the existing rating is built from, against the squad average. */
export function RatingChart({ breakdown, squad }: { breakdown: RatingBreakdown; squad: Record<RatingComponentKey, number> }) {
  const still = useReducedMotion();
  const parts = breakdown.components;
  return (
    <motion.section {...rise(still)} className={CARD} aria-label="Rating breakdown">
      <h3 className={HEADING}>Rating breakdown · all time</h3>
      <svg viewBox="0 0 300 245" className="mx-auto w-full max-w-sm" role="img" aria-label={parts.map(c => `${LABELS[c.key]} ${Math.round(c.score * 100)}`).join(', ')}>
        {[0.25, 0.5, 0.75, 1].map(r => <polygon key={r} points={polygon([r, r, r, r, r])} fill="none" stroke="rgba(255,255,255,0.08)" />)}
        <polygon points={polygon(parts.map(c => squad[c.key]))} fill="none" stroke="#a3a3a3" strokeDasharray="4 4" />
        <motion.polygon
          points={polygon(parts.map(c => c.score))}
          fill="rgba(16,185,129,0.25)" stroke="#34d399" strokeWidth={2}
          initial={still ? false : { scale: 0, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 160, damping: 14 }}
          style={{ transformOrigin: '150px 125px', transformBox: 'view-box' }}
        />
        {parts.map((c, i) => {
          const [x, y] = point(i, 1.24);
          return (
            <text key={c.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={700} fill="#d4d4d4">
              {LABELS[c.key]} {Math.round(c.score * 100)}
            </text>
          );
        })}
      </svg>
      <p className="text-center text-[11px] text-neutral-500">Dashed line is the squad average</p>
      <p className="mt-3 text-center text-xs text-neutral-400 leading-relaxed">
        {BASE_OVR} base {parts.map(c => `+ ${LABELS[c.key]} ${c.points.toFixed(1)}`).join(' ')} = <span className="font-black text-white">{breakdown.rating}</span>
      </p>
    </motion.section>
  );
}
