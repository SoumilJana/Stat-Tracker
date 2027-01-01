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

