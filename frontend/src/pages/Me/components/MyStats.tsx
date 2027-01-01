import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CountUp } from '../../../components/celebrate';
import { awardsOf, rankFor, PERIOD_LABELS, type Period, type PeriodRow, type RankedStat } from '../meStats';
import { CARD, HEADING, rise } from './motion';

const PERIODS: Period[] = ['all', 'season', 'lastSeason'];

interface MyStatsProps {
  playerId: string;
  period: Period;
  onPeriod: (p: Period) => void;
  rows?: PeriodRow[];
  leaderboardRank?: number;
  loading: boolean;
}

export function MyStats({ playerId, period, onPeriod, rows, leaderboardRank, loading }: MyStatsProps) {
  const still = useReducedMotion();
  const mine = rows?.find(r => r.player_id === playerId);
  const stats: Array<[RankedStat, string, number]> = mine
    ? [['games', 'Games', mine.games], ['goals', 'Goals', mine.goals], ['assists', 'Assists', mine.assists], ['awards', 'Awards', awardsOf(mine)]]
    : [];

  return (
    <motion.section {...rise(still)} className={CARD} aria-label="My stats">
      <h3 className={HEADING}>My stats</h3>
      <div className="mt-3 flex bg-neutral-900 rounded-full p-1">
        {PERIODS.map(p => (
          <button
            key={p}
            onClick={() => onPeriod(p)}
            aria-pressed={period === p}
            className={`flex-1 rounded-full min-h-10 text-xs font-bold transition-colors ${period === p ? 'bg-emerald-500/15 text-emerald-400' : 'text-neutral-400 hover:text-white'}`}
          >
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-3 h-24 rounded-2xl skeleton-shimmer bg-neutral-900/60" />
      ) : !mine || mine.games === 0 ? (
        <p className="mt-4 text-center text-sm text-neutral-400">
          {period === 'season' ? "This season has just started. Play a game and you'll be on the board." : 'No games in this period.'}
        </p>
      ) : (
        <>
          <div key={period} className="mt-3 grid grid-cols-4 gap-2 text-center">
            {stats.map(([key, label, value]) => {
              const rank = rankFor(rows!, playerId, key);
              return (
                <div key={key} className="rounded-2xl bg-white/[0.03] py-3">
                  <p className="text-2xl font-black text-white"><CountUp value={value} /></p>
                  <p className="text-[11px] text-neutral-400">{label}</p>
                  <p className="text-[11px] font-bold text-emerald-400 h-4">{rank ? `#${rank}` : ''}</p>
                </div>
              );
            })}
          </div>
          {period !== 'all' && leaderboardRank && (
            <p className="mt-3 text-center text-xs text-neutral-400">
              <span className="font-black text-white">#{leaderboardRank}</span> on that season's leaderboard
            </p>
          )}
        </>
      )}
    </motion.section>
  );
}

const STEPS = [10, 25, 50, 100, 250, 500];

/** Progress to the next round number. Tapping a finished one isn't needed: it moves on to the next. */
export function Milestones({ games, goals, assists }: { games: number; goals: number; assists: number }) {
  const still = useReducedMotion();
  const [open, setOpen] = useState<string | null>(null);
  const items = [
    { label: 'goals', value: goals, color: 'bg-amber-400' },
    { label: 'assists', value: assists, color: 'bg-blue-400' },
    { label: 'games', value: games, color: 'bg-emerald-400' },
  ];
  return (
    <motion.section {...rise(still)} className={`${CARD} space-y-3`} aria-label="Milestones">
      <h3 className={HEADING}>Next milestones</h3>
      {items.map(({ label, value, color }) => {
        const next = STEPS.find(s => s > value) ?? value + 100;
        return (
          <button key={label} onClick={() => setOpen(open === label ? null : label)} className="block w-full text-left">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-white">{next} {label}</span>
              <span className="text-neutral-400 tabular-nums">{open === label ? `${next - value} to go` : `${value} / ${next}`}</span>
            </div>
            <div className="mt-1.5 h-2.5 rounded-full bg-neutral-800 overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${color}`}
                initial={still ? false : { width: 0 }}
                whileInView={{ width: `${(value / next) * 100}%` }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: 'easeOut' }}
              />
            </div>
          </button>
        );
      })}
    </motion.section>
  );
}
