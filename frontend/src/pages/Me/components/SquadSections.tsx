import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { CountUp } from '../../../components/celebrate';
import type { HomeMatch } from '../homeApi';
import { CARD, HEADING, rise } from './motion';

export function LastResult({ match }: { match: HomeMatch }) {
  const still = useReducedMotion();
  const teams = [...(match.teams || [])].sort((a, b) => a.name.localeCompare(b.name));
  const score = (id: string) => (match.events || []).filter(e => e.event_type === 'GOAL' && e.team_id === id).length;
  return (
    <motion.section {...rise(still)} aria-label="Last result">
      <Link to={`/matches/${match.id}`} className={`${CARD} block hover:border-emerald-500/40`}>
        <div className="flex items-center justify-between">
          <h3 className={HEADING}>Last result</h3>
          <span className="text-xs text-neutral-500">{new Date(match.date).toLocaleDateString()}</span>
        </div>
        <p className="mt-3 text-center text-[10px] uppercase font-bold tracking-[0.2em] text-neutral-500">
          {teams.map(t => t.name.replace('Team ', '')).join(' vs ')}
        </p>
        <p className="text-center text-4xl font-black text-emerald-500 tracking-widest tabular-nums">
          {teams.map(t => score(t.id)).join(' - ')}
        </p>
      </Link>
    </motion.section>
  );
}

interface TotalsProps {
  seasonLabel: string;
  seasonMatches: number;
  seasonGoals: number;
  totalMatches: number;
  totalGoals: number;
}

export function SquadTotals({ seasonLabel, seasonMatches, seasonGoals, totalMatches, totalGoals }: TotalsProps) {
  const still = useReducedMotion();
  const groups = [
    { title: seasonLabel, to: '/seasons', values: [['Matches', seasonMatches], ['Goals', seasonGoals]] as const },
    { title: 'Overall', to: '/leaderboard', values: [['Matches', totalMatches], ['Goals', totalGoals]] as const },
  ];
  return (
    <motion.section {...rise(still)} className={`${CARD} space-y-4`} aria-label="Squad totals">
      {groups.map(g => (
        <div key={g.title}>
          <div className="flex items-center justify-between gap-2">
            <h3 className={HEADING}>{g.title}</h3>
            <Link to={g.to} className="text-xs font-bold text-emerald-400 flex items-center gap-1 shrink-0">
              View <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-center">
            {g.values.map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-white/[0.03] py-3">
                <p className="text-2xl font-black text-white"><CountUp value={value} /></p>
                <p className="text-xs text-neutral-400">{label}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </motion.section>
  );
}
