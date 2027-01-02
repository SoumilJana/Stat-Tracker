import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import NotificationsSetup from '../components/NotificationsSetup';
import AnkitaDashboard from '../components/AnkitaDashboard';
import { buildSeasons, getCurrentSeason } from '../lib/seasons';
import { calculateRatingBreakdown } from '../lib/playerRating';
import { fetchUnpaidFinishedGames } from '../lib/gamePaymentsApi';
import { PastDuesCard } from './Payments/components/PastDuesCard';
import { MyCard } from './Me/components/MyCard';
import { VsCard } from './Me/components/VsCard';
import { FullTime } from './Me/components/FullTime';
import { fetchPeriodStats, fetchSquad, fetchUpNext } from './Me/meApi';
import { rowFromPlayerStats, squadAverageScores, type Period } from './Me/meStats';
import { fetchNextMatch } from './Me/homeApi';
import { UpNext } from './Me/components/UpNext';
import { MyStats } from './Me/components/MyStats';
import { RatingChart } from './Me/components/RatingChart';

/** How long the nav indicator takes to reach its tab. */
const NAV_SLIDE_MS = 450;

/** Your own page, and where the app opens: your card, stats, dues and the next match. */
export default function Me() {
  const { profile } = useAuth();
  const still = useReducedMotion();
  const userId: string = profile?.id;
  const [period, setPeriod] = useState<Period>('all');

  const seasons = useMemo(() => buildSeasons(), []);
  const season = getCurrentSeason(seasons);
  const lastSeason = seasons[seasons.indexOf(season) + 1];
  const chosen = period === 'lastSeason' ? lastSeason : season;

  const squad = useQuery({ queryKey: ['me', 'squad'], queryFn: fetchSquad });
  const nextMatch = useQuery({ queryKey: ['me', 'nextMatch'], queryFn: fetchNextMatch });
  const upNext = useQuery({ queryKey: ['me', 'upNext', userId], queryFn: () => fetchUpNext(userId), enabled: !!userId });
  const dues = useQuery({ queryKey: ['my-past-dues', userId], enabled: !!userId, queryFn: () => fetchUnpaidFinishedGames().catch(() => []) });
  const periodStats = useQuery({
    queryKey: ['me', 'period', chosen.startDate],
    queryFn: () => fetchPeriodStats(chosen, new Map(squad.data!.map(p => [p.id, p.username]))),
    enabled: period !== 'all' && !!squad.data,
  });

  // The card and chart are heavy to draw; drawing them mid-slide makes the nav indicator stutter
  const [settled, setSettled] = useState(!!still);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), NAV_SLIDE_MS);
    return () => clearTimeout(timer);
  }, []);

  const me = squad.data?.find(p => p.id === userId);
  const isManager = me?.role === 'manager';
  // Until a first game there are no numbers worth showing
  const noGames = !!me && !me.games_played;
  const myDues = (dues.data ?? []).filter(d => d.user_id === userId);
  const isAnkita = profile?.username?.toLowerCase() === 'ankita' || profile?.full_name?.toLowerCase() === 'ankita';
  const allRows = useMemo(() => squad.data?.map(rowFromPlayerStats), [squad.data]);

  return (
    <div className="relative max-w-5xl mx-auto space-y-4 sm:space-y-6 pb-32 sm:pb-24">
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

      {settled && me && !isManager && <FullTime me={me} squad={squad.data!} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
        <div className="space-y-4 sm:space-y-6 min-w-0">
          {me && settled ? (
            <motion.div
              initial={still ? false : { opacity: 0, rotateY: 90 }}
              animate={{ opacity: 1, rotateY: 0 }}
              transition={{ type: 'spring', stiffness: 120, damping: 14 }}
              style={{ transformPerspective: 1000 }}
              className="max-w-[320px] mx-auto"
            >
              <MyCard
                userId={userId}
                photoUrl={me.photo_url}
                data={{
                  username: me.username,
                  fullName: me.full_name,
                  position: me.position,
                  rating: me.rating,
                  isManager,
                  goals: me.total_goals ?? 0,
                  assists: me.total_assists ?? 0,
                  games: me.games_played ?? 0,
                  motm: me.motm_awards ?? 0,
                  bestDefender: me.best_defender_awards ?? 0,
                  bestGk: me.best_gk_awards ?? 0,
                }}
              />
            </motion.div>
          ) : (
            <div className="h-96 max-w-[320px] mx-auto rounded-3xl skeleton-shimmer bg-neutral-900/60" />
          )}
          {!noGames && <MyStats
            playerId={userId}
            period={period}
            onPeriod={setPeriod}
            rows={period === 'all' ? allRows : periodStats.data?.rows}
            leaderboardRank={period === 'all' ? undefined : periodStats.data?.leaderboardRank.get(userId)}
            loading={period === 'all' ? squad.isLoading : periodStats.isLoading}
          />}
        </div>

        <div className="space-y-4 sm:space-y-6 min-w-0">
          {settled && me && !isManager && me.games_played > 0 && (
            <RatingChart breakdown={calculateRatingBreakdown(me)} squad={squadAverageScores(squad.data!)} />
          )}
          <UpNext state={upNext.data?.state} match={nextMatch.data ?? null} spectator={isManager} />
        </div>
      </div>

      {settled && me && !isManager && !noGames && (
        <div className="max-w-md mx-auto">
          <VsCard me={me} squad={squad.data!} />
        </div>
      )}

      {isAnkita && <AnkitaDashboard />}

      {profile?.role === 'admin' && (
        <div className="flex justify-center">
          <Link to="/matches/new" className="flex items-center justify-center gap-2.5 w-full sm:w-auto bg-emerald-500 text-black px-7 py-3 rounded-full font-black hover:bg-emerald-400 active:scale-95 transition uppercase tracking-widest text-xs">
            <Plus className="w-5 h-5" strokeWidth={3} /> New Match
          </Link>
        </div>
      )}
    </div>
  );
}
