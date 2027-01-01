import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Confetti } from '../components/celebrate';
import NotificationsSetup from '../components/NotificationsSetup';
import AnkitaDashboard from '../components/AnkitaDashboard';
import { buildSeasons, getCurrentSeason } from '../lib/seasons';
import { calculateRatingBreakdown } from '../lib/playerRating';
import { fetchUnpaidFinishedGames } from '../lib/gamePaymentsApi';
import { PastDuesCard } from './Payments/components/PastDuesCard';
import { PlayerTiltCard } from './Players/components/PlayerTiltCard';
import type { Profile } from './Players/types';
import { fetchPeriodStats, fetchSquad, fetchUpNext } from './Me/meApi';
import { rowFromPlayerStats, squadAverageScores, type Period } from './Me/meStats';
import { fetchHome } from './Me/homeApi';
import { UpNext } from './Me/components/UpNext';
import { LastResult, SquadTotals } from './Me/components/SquadSections';
import { Milestones, MyStats } from './Me/components/MyStats';
import { RatingChart } from './Me/components/RatingChart';

/** Your own page: everything Home shows, plus your card and stats. Admin-only until launch. */
export default function Me() {
  const { profile } = useAuth();
  const still = useReducedMotion();
  const userId: string = profile?.id;
  const [period, setPeriod] = useState<Period>('all');
  const [burst, setBurst] = useState(0);

  const seasons = useMemo(() => buildSeasons(), []);
  const season = getCurrentSeason(seasons);
  const lastSeason = seasons[seasons.indexOf(season) + 1];
  const chosen = period === 'lastSeason' ? lastSeason : season;

  const squad = useQuery({ queryKey: ['me', 'squad'], queryFn: fetchSquad });
  const home = useQuery({ queryKey: ['me', 'home', season.startDate], queryFn: () => fetchHome(season) });
  const upNext = useQuery({ queryKey: ['me', 'upNext', userId], queryFn: () => fetchUpNext(userId) });
  const dues = useQuery({ queryKey: ['my-past-dues', userId], queryFn: () => fetchUnpaidFinishedGames().catch(() => []) });
  const periodStats = useQuery({
    queryKey: ['me', 'period', chosen.startDate],
    queryFn: () => fetchPeriodStats(chosen, new Map(squad.data!.map(p => [p.id, p.username]))),
    enabled: period !== 'all' && !!squad.data,
  });

  const me = squad.data?.find(p => p.id === userId);
  const isManager = me?.role === 'manager';
  const myDues = (dues.data ?? []).filter(d => d.user_id === userId);
  const isAnkita = profile?.username?.toLowerCase() === 'ankita' || profile?.full_name?.toLowerCase() === 'ankita';
  const allRows = useMemo(() => squad.data?.map(rowFromPlayerStats), [squad.data]);

  return (
    <div className="relative max-w-5xl mx-auto space-y-4 sm:space-y-6 pb-32 sm:pb-24">
      {burst > 0 && !still && <Confetti key={burst} />}

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight min-w-0 truncate">
          Hey, <span className="text-emerald-400">{profile?.username}</span>
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          <Link to="/rules" title="Rules & Guidelines" className="min-h-10 min-w-10 inline-flex items-center justify-center bg-pitch-950 text-emerald-400 rounded-xl border border-emerald-500/20">
            <BookOpen className="w-5 h-5" />
          </Link>
          <NotificationsSetup />
        </div>
      </div>

      {myDues.length > 0 && <PastDuesCard dues={myDues} currentUserId={userId} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
        <div className="space-y-4 sm:space-y-6 min-w-0">
          {me ? (
            <motion.div
              initial={still ? false : { opacity: 0, rotateY: 90 }}
              animate={{ opacity: 1, rotateY: 0 }}
              transition={{ type: 'spring', stiffness: 120, damping: 14 }}
              style={{ transformPerspective: 1000 }}
              className="max-w-[300px] mx-auto"
            >
              <PlayerTiltCard
                player={me as unknown as Profile}
                isDiamond={isManager}
                shouldReduceMotion={still}
                onClick={() => setBurst(b => b + 1)}
              />
              <p className="mt-2 text-center text-xs text-neutral-500">Tap your card to celebrate</p>
            </motion.div>
          ) : (
            <div className="h-96 max-w-[300px] mx-auto rounded-3xl skeleton-shimmer bg-neutral-900/60" />
          )}
          <MyStats
            playerId={userId}
            period={period}
            onPeriod={setPeriod}
            rows={period === 'all' ? allRows : periodStats.data?.rows}
            leaderboardRank={period === 'all' ? undefined : periodStats.data?.leaderboardRank.get(userId)}
            loading={period === 'all' ? squad.isLoading : periodStats.isLoading}
          />
          {me && <Milestones games={me.games_played} goals={me.total_goals} assists={me.total_assists} />}
        </div>

        <div className="space-y-4 sm:space-y-6 min-w-0">
          <UpNext state={upNext.data?.state} match={home.data?.nextMatch ?? null} />
          {home.data?.lastMatch && <LastResult match={home.data.lastMatch} />}
          {me && !isManager && me.games_played > 0 && (
            <RatingChart breakdown={calculateRatingBreakdown(me)} squad={squadAverageScores(squad.data!)} />
          )}
          {home.data && <SquadTotals seasonLabel={season.label} {...home.data} />}
        </div>
      </div>

      {isAnkita && <AnkitaDashboard />}

      {profile?.role === 'admin' && (
        <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:static left-0 right-0 px-4 z-40 flex justify-center pointer-events-none">
          <Link to="/matches/new" className="pointer-events-auto flex items-center justify-center gap-2.5 w-full sm:w-auto bg-emerald-500 text-black px-7 py-3 rounded-full font-black hover:bg-emerald-400 active:scale-95 transition uppercase tracking-widest text-xs">
            <Plus className="w-5 h-5" strokeWidth={3} /> New Match
          </Link>
        </div>
      )}
    </div>
  );
}
