import { useState, useEffect, useCallback, useMemo, useRef, useContext } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, PlusCircle, ShieldCheck, RefreshCw, CalendarClock, Swords, ArrowLeft } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ConfirmContext, type ConfirmOptions } from '../contexts/ConfirmContext';
import { supabase } from '../lib/supabase';
import {
  fetchLatestGame,
  fetchGameById,
  fetchUnpaidFinishedGames,
  fetchPlayedUserIds,
  fetchLinkedMatchId,
  fetchGameRegistrations,
  fetchGamePayments,
  fetchPaymentProfiles,
  registerForGame,
  submitGamePayment,
  adminVerifyPayment,
  adminQuickVerifyPlayer,
  adminConfirmRoster,
  adminSettleRefund,
  adminSettleFeeDifference,
  adminRemovePlayer,
  adminSetPaymentStatus,
  createOrUpdateGame,
  buildPlayerRoster,
  canWaitlistPay,
  gameKickoff,
  fetchMoneyTrail,
  fetchAvailableProfilesForGame,
  adminSetGameRoles,
  adminSetPaymentHolder,
  adminRecordMoneyMove,
  adminDeleteMoneyMove
} from '../lib/gamePaymentsApi';
import { buildMoneyTrail, type Transfer } from '../lib/moneyTrail';
import type { PaymentStatusChoice } from '../lib/gamePaymentsApi';
import { DEFAULT_PAYMENT_PROFILES } from '../lib/upiUtils';
import { GameHeader } from './Payments/components/GameHeader';
import { ThresholdProgressBar } from './Payments/components/ThresholdProgressBar';
import { RegistrationDock } from './Payments/components/RegistrationDock';
import { PaymentSection } from './Payments/components/PaymentSection';
import { PlayerRosterList } from './Payments/components/PlayerRosterList';
import { WhatsAppSummaryModal } from './Payments/components/WhatsAppSummaryModal';
import { AdminReconciliationModal } from './Payments/components/AdminReconciliationModal';
import { CreateGameModal } from './Payments/components/CreateGameModal';
import { AdminAddPlayerModal } from './Payments/components/AdminAddPlayerModal';
import { WeeklyScheduleModal } from './Payments/components/WeeklyScheduleModal';
import { MoneyTrailCard } from './Payments/components/MoneyTrailCard';
import { BookingSheet, type PlayerOption } from './Payments/components/BookingSheet';
import { MoneyMoveSheet } from './Payments/components/MoneyMoveSheet';
import { PastDuesCard } from './Payments/components/PastDuesCard';
import type { HolderChoice } from './Payments/components/PaymentStatusSheet';
import type {
  Game,
  GameRegistration,
  GamePayment,
  PaymentProfile,
  RegistrationResponse,
  PaymentMethod,
  MoneyTrailData,
  MoneyMove,
  UnpaidFinishedGame
} from '../types/gamePayment';

export default function Payments() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  // ?game=<id> opens a past game (e.g. to pay for it after it ended)
  const [searchParams] = useSearchParams();
  const gameParam = searchParams.get('game');
  const confirmCtx = useContext(ConfirmContext);
  const askConfirm = (options: ConfirmOptions) =>
    confirmCtx ? confirmCtx.confirm(options) : Promise.resolve(window.confirm(options.title));
  const isAdmin = profile?.role === 'admin';
  // A manager follows the games but never plays or pays
  const isManager = profile?.role === 'manager';

  const [game, setGame] = useState<Game | null>(null);
  const [registrations, setRegistrations] = useState<GameRegistration[]>([]);
  const [payments, setPayments] = useState<GamePayment[]>([]);
  const [paymentProfiles, setPaymentProfiles] = useState<PaymentProfile[]>(DEFAULT_PAYMENT_PROFILES);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Modals state
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showReconciliationModal, setShowReconciliationModal] = useState(false);
  const [showCreateGameModal, setShowCreateGameModal] = useState(false);
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showBookingSheet, setShowBookingSheet] = useState(false);
  const [moveSheet, setMoveSheet] = useState<{ prefill?: Transfer } | null>(null);
  const [trailData, setTrailData] = useState<MoneyTrailData | null>(null);
  const [allPlayers, setAllPlayers] = useState<PlayerOption[]>([]);
  /** The match made from this game, once "Convert to Game" has been used */
  const [linkedMatchId, setLinkedMatchId] = useState<string | null>(null);
  /** Who played in that match (they owe even if they never tapped IN) */
  const [playedIds, setPlayedIds] = useState<string[]>([]);
  /** Finished games still owed for: own for players, everyone's for admins */
  const [pastDues, setPastDues] = useState<UnpaidFinishedGame[]>([]);

  const toastRef = useRef(toast);
  toastRef.current = toast;

  // Load all initial game & payment data
  const loadData = useCallback(async (isSilent = false) => {
    try {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);

      const [latestGame, dues] = await Promise.all([
        gameParam ? fetchGameById(gameParam) : fetchLatestGame(),
        // Extra: never block the page on it
        fetchUnpaidFinishedGames().catch(() => [] as UnpaidFinishedGame[])
      ]);
      setGame(latestGame);
      setPastDues(dues);

      if (latestGame) {
        const [regData, payData, profilesData, trail, matchId, played] = await Promise.all([
          fetchGameRegistrations(latestGame.id),
          fetchGamePayments(latestGame.id),
          fetchPaymentProfiles().catch(() => DEFAULT_PAYMENT_PROFILES),
          // The money trail is extra: never block the page on it
          fetchMoneyTrail(latestGame.id).catch(() => null),
          fetchLinkedMatchId(latestGame.id).catch(() => null),
          fetchPlayedUserIds(latestGame.id).catch(() => [] as string[])
        ]);

        setLinkedMatchId(matchId);
        setPlayedIds(played);
        setRegistrations(regData);
        setPayments(payData);
        setTrailData(trail);
        if (profilesData && profilesData.length > 0) {
          setPaymentProfiles(profilesData);
        }
      }
    } catch (err: any) {
      console.error('Failed to load payments data:', err);
      toastRef.current.error('Failed to load match & payment data. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [gameParam]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const refreshTrail = useCallback(() => {
    if (!game?.id) return;
    fetchMoneyTrail(game.id).then(setTrailData).catch(() => undefined);
  }, [game?.id]);

  // Admin: everyone who can book, collect or hold money
  useEffect(() => {
    if (!isAdmin) return;
    fetchAvailableProfilesForGame([])
      .then((list) => setAllPlayers(list.map((p) => ({ id: p.id, username: p.username }))))
      .catch(console.error);
  }, [isAdmin]);

  // Supabase Realtime live synchronization
  useEffect(() => {
    if (!game?.id) return;

    const channel = supabase
      .channel(`payments_game_${game.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_registrations', filter: `game_id=eq.${game.id}` },
        () => {
          fetchGameRegistrations(game.id).then(setRegistrations).catch(console.error);
          refreshTrail();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_payments', filter: `game_id=eq.${game.id}` },
        () => {
          fetchGamePayments(game.id).then(setPayments).catch(console.error);
          refreshTrail();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'games', filter: `id=eq.${game.id}` },
        (payload) => {
          if (payload.new) setGame(payload.new as Game);
          // Payment changes bump games.updated_at; non-admins can't see other
          // players' game_payments events, so refresh statuses from here too.
          fetchGamePayments(game.id).then(setPayments).catch(console.error);
          refreshTrail();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [game?.id, refreshTrail]);

  // Build ordered roster
  const { activeSquad, waitingList, outList } = useMemo(() => {
    return buildPlayerRoster(registrations, payments, game?.squad_capacity);
  }, [registrations, payments, game?.squad_capacity]);

  const rosterNames = useMemo(
    () => Object.fromEntries(registrations.map((r) => [r.user_id, r.profile?.username || 'Unknown Player'])),
    [registrations]
  );

  const moneyTrail = useMemo(() => {
    if (!game || !trailData) return null;
    return buildMoneyTrail(game, trailData, {
      squadIds: activeSquad.map((p) => p.user_id),
      waitlistIds: waitingList.map((p) => p.user_id),
      names: rosterNames
    });
  }, [game, trailData, activeSquad, waitingList, rosterNames]);

  const trailNames = useMemo(() => ({ ...rosterNames, ...(trailData?.names ?? {}) }), [rosterNames, trailData]);

  // Collector's UPI account first on the pay screen
  const orderedProfiles = useMemo(() => {
    const collector = trailData?.collector_id;
    if (!collector) return paymentProfiles;
    return [...paymentProfiles].sort(
      (a, b) => Number(b.owner_user_id === collector) - Number(a.owner_user_id === collector)
    );
  }, [paymentProfiles, trailData?.collector_id]);

  // Current user states
  const currentRegistration = registrations.find((r) => r.user_id === user?.id);
  const currentPayment = payments.find((p) => p.user_id === user?.id);
  const isGameOverEarly = game?.status === 'COMPLETED';
  // After the game, anyone who played in its match owes for it
  const isUserInSquad =
    activeSquad.some((p) => p.user_id === user?.id) || (isGameOverEarly && !!user && playedIds.includes(user.id));
  const isUserWaitlisted = waitingList.some((p) => p.user_id === user?.id);
  const isPaymentUnlocked = (game?.payment_opened_at !== null && game?.payment_opened_at !== undefined) || activeSquad.length >= 10;
  const waitlistCanPay = canWaitlistPay(activeSquad, isPaymentUnlocked);
  const myTrailPayment = trailData?.payments.find((p) => p.user_id === user?.id);
  const paidToName = myTrailPayment
    ? myTrailPayment.paid_to_turf
      ? 'the turf'
      : myTrailPayment.holder_id && myTrailPayment.holder_id !== user?.id
      ? trailNames[myTrailPayment.holder_id] ?? null
      : null
    : null;
  const isGameOver = game?.status === 'COMPLETED' || game?.status === 'CANCELLED';
  const isRosterLocked = game?.status === 'ROSTER_CONFIRMED' || game?.status === 'REGISTRATION_CLOSED';
  const kickoff = game ? gameKickoff(game) : null;
  const hasKickedOff = kickoff !== null && Date.now() >= kickoff.getTime();
  const isUserIn = currentRegistration?.response === 'IN';
  const inCount = activeSquad.length + waitingList.length;
  const canConvertToGame = isAdmin && !isGameOver && inCount >= 10 && !linkedMatchId;

  const registrationNotice = isGameOver
    ? 'This game is finished.'
    : isUserIn && hasKickedOff
    ? "The game has started. Message the admin if you can't play."
    : isRosterLocked
    ? isUserIn
      ? 'Roster is locked. You can still drop out until kickoff.'
      : 'Match roster has been finalized & locked by admin.'
    : undefined;

  // Handle player registration response
  const handleSelectResponse = async (response: RegistrationResponse) => {
    if (!game) return;
    const owesRefund = currentPayment?.status === 'VERIFIED' || currentPayment?.status === 'AWAITING_VERIFICATION';
    if (response === 'OUT' && isUserIn) {
      const ok = await askConfirm({
        title: 'Drop out of this game?',
        description: owesRefund
          ? `Your spot goes to the next player on the waiting list, and the admin will refund your ₹${Number(currentPayment?.amount ?? game.amount_per_player).toFixed(0)}.`
          : 'Your spot goes to the next player on the waiting list.' + (isRosterLocked ? " The roster is locked, so you can't rejoin yourself." : ''),
        confirmText: "I'm OUT",
        variant: 'danger'
      });
      if (!ok) return;
    }
    try {
      setSubmittingAction(true);
      await registerForGame(game.id, response, user?.id);
      toast.success(
        response === 'IN'
          ? "You're marked IN for the match!"
          : isUserIn && owesRefund
          ? "You're marked OUT. The admin will refund your payment."
          : "You're marked OUT."
      );
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update attendance response.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Handle submitting player payment claim
  const handleSubmitPayment = async (
    method: PaymentMethod,
    recipientProfileId?: string,
    utr?: string
  ) => {
    if (!game) return;
    try {
      setSubmittingAction(true);
      const result = await submitGamePayment(game.id, method, recipientProfileId, utr);
      toast.success(
        result?.joined_squad
          ? "Payment claim submitted! You've moved into the squad. Awaiting admin verification."
          : method === 'UPI'
          ? 'UPI payment claim submitted! Awaiting admin verification.'
          : method === 'CASH'
          ? 'Marked as cash due. Message the admin and pay at the turf on game day.'
          : 'Pay later recorded.'
      );
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit payment.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Admin Actions
  const handleQuickVerify = async (userId: string) => {
    if (!game) return;
    try {
      await adminQuickVerifyPlayer(game.id, userId);
      toast.success('Marked as paid by UPI.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to quick verify.');
    }
  };

  const handleVerifyPayment = async (paymentId: string) => {
    try {
      await adminVerifyPayment(paymentId, 'VERIFY');
      toast.success('Payment claim verified!');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to verify payment.');
    }
  };

  const handleRejectPayment = async (paymentId: string, reason: string) => {
    try {
      await adminVerifyPayment(paymentId, 'REJECT', reason);
      toast.warning('Payment claim rejected.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject payment.');
    }
  };

  const handleRevertPayment = async (paymentId: string) => {
    try {
      await adminVerifyPayment(paymentId, 'REVERT');
      toast.info('Payment reverted to pending.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to revert payment.');
    }
  };

  const handleConfirmRoster = async () => {
    if (!game) return;
    try {
      await adminConfirmRoster(game.id);
      toast.success('Match roster locked & confirmed! Roster is ready for New Match.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm roster.');
    }
  };

  const handleRemovePlayer = async (userId: string, username: string) => {
    if (!game) return;
    const pay = payments.find((p) => p.user_id === userId);
    const refund = pay?.status === 'VERIFIED' || pay?.status === 'AWAITING_VERIFICATION';
    const ok = await askConfirm({
      title: `Remove ${username}?`,
      description: refund
        ? `They'll be marked OUT and their ₹${Number(pay?.amount ?? game.amount_per_player).toFixed(0)} goes to Refunds to settle. The next waiting-list player moves into the squad.`
        : "They'll be marked OUT and owe nothing. The next waiting-list player moves into the squad.",
      confirmText: 'Remove Player',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await adminRemovePlayer(game.id, userId);
      toast.success(`${username} removed from the game.`);
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove player.');
    }
  };

  const handleChangePaymentStatus = async (userId: string, choice: PaymentStatusChoice, holder?: HolderChoice) => {
    if (!game) return;
    try {
      const existing = payments.find((p) => p.user_id === userId);
      const sameChoice =
        existing?.status === 'VERIFIED' &&
        ((choice === 'PAID_UPI' && existing.method === 'UPI') || (choice === 'PAID_CASH' && existing.method === 'CASH'));
      let paymentId = existing && !existing.id.startsWith('status-') ? existing.id : null;
      if (!sameChoice) {
        const res = await adminSetPaymentStatus(game.id, userId, choice);
        paymentId = res?.payment_id ?? null;
      }
      if (holder && paymentId) {
        await adminSetPaymentHolder(paymentId, holder.holderId, holder.toTurf);
      }
      toast.success('Payment status updated.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update payment status.');
      throw err;
    }
  };

  const handleSettleFeeDifference = async (paymentId: string) => {
    try {
      await adminSettleFeeDifference(paymentId);
      toast.success('Fee difference settled.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to settle fee difference.');
    }
  };

  const handleSettleRefund = async (paymentId: string) => {
    try {
      await adminSettleRefund(paymentId);
      toast.success('Refund marked as settled.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to settle refund.');
    }
  };

  const handleSaveRoles = async (roles: { bookedBy: string | null; collectorId: string | null; bookingAdvance: number }) => {
    if (!game) return;
    try {
      await adminSetGameRoles(game.id, roles);
      toast.success('Turf booking saved.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save the turf booking.');
      throw err;
    }
  };

  const handleRecordMove = async (move: { fromUser: string; toUser: string | null; toTurf: boolean; amount: number; note?: string }) => {
    if (!game) return;
    try {
      await adminRecordMoneyMove(game.id, move);
      toast.success('Hand-over recorded.');
      refreshTrail();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record the hand-over.');
      throw err;
    }
  };

  const handleCompleteTransfer = async (t: Transfer) => {
    await handleRecordMove({ fromUser: t.fromId, toUser: t.toId, toTurf: t.toId === null, amount: t.amount }).catch(() => undefined);
  };

  const handleUndoMove = async (move: MoneyMove) => {
    const from = trailNames[move.from_user ?? ''] ?? 'Someone';
    const to = move.to_turf ? 'the turf' : trailNames[move.to_user ?? ''] ?? 'someone';
    const ok = await askConfirm({
      title: 'Undo this hand-over?',
      description: `${from} → ${to} ₹${Math.round(move.amount)} will be removed from the money trail.`,
      confirmText: 'Undo',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await adminDeleteMoneyMove(move.id);
      toast.info('Hand-over removed.');
      refreshTrail();
    } catch (err: any) {
      toast.error(err.message || 'Failed to undo the hand-over.');
    }
  };

  const handleMarkPastPaid = async (gameId: string, userId: string, choice: PaymentStatusChoice) => {
    try {
      await adminSetPaymentStatus(gameId, userId, choice);
      toast.success('Marked paid.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to mark paid.');
    }
  };

  // Your own due for the game on screen is handled by the payment card below
  const visibleDues = pastDues.filter((d) => !(game && d.game_id === game.id && d.user_id === user?.id));
  const pastDuesCard = (
    <PastDuesCard
      dues={visibleDues}
      currentUserId={user?.id}
      isAdmin={isAdmin}
      onMarkPaid={isAdmin ? handleMarkPastPaid : undefined}
    />
  );

  const handleSaveGame = async (gameData: Partial<Game>) => {
    try {
      const saved = await createOrUpdateGame(gameData);
      toast.success('Match scheduled successfully!');
      setGame(saved);
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save game.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center text-primary-400 gap-3">
        <RefreshCw className="w-8 h-8 animate-spin" />
        <p className="text-sm font-semibold tracking-wide text-neutral-300">Loading match & payments...</p>
      </div>
    );
  }

  // Empty state: No active game scheduled
  if (!game) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-28">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">Payments & Game Roster</h1>
          <p className="text-neutral-400 mt-1 text-sm sm:text-base">
            Track match dues, player registrations, and automated UPI settlements.
          </p>
        </div>

        {pastDuesCard}

        <div className="bg-neutral-900 border border-white/10 rounded-3xl p-8 sm:p-14 text-center shadow-2xl relative overflow-hidden">
          <div className="w-16 h-16 rounded-2xl bg-neutral-800 border border-white/10 flex items-center justify-center text-neutral-400 mx-auto mb-4">
            <Calendar className="w-8 h-8" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-wide">No Active Match Scheduled</h2>
          <p className="mt-2 text-sm text-neutral-400 max-w-md mx-auto">
            There is currently no upcoming game open for player registration. Check back soon or ask your group admin to schedule one.
          </p>

          {isAdmin && (
            <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
              <button
                type="button"
                onClick={() => setShowCreateGameModal(true)}
                className="px-6 py-3 rounded-xl bg-primary-500 hover:bg-primary-400 text-neutral-950 font-bold text-sm shadow-lg shadow-primary-500/20 inline-flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <PlusCircle className="w-4 h-4" />
                Schedule Match Day
              </button>
              <button
                type="button"
                onClick={() => setShowScheduleModal(true)}
                className="px-6 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all"
              >
                <CalendarClock className="w-4 h-4" />
                Weekly Schedule
              </button>
            </div>
          )}
        </div>

        {showCreateGameModal && (
          <CreateGameModal
            existingGame={null}
            onSave={handleSaveGame}
            onClose={() => setShowCreateGameModal(false)}
          />
        )}

        {showScheduleModal && (
          <WeeklyScheduleModal
            notify={toast}
            onGameCreated={() => loadData(true)}
            onClose={() => setShowScheduleModal(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-32">
      {/* Page Title & Admin Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">Payments & Game Roster</h1>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={() => loadData(true)}
            className="p-2.5 rounded-xl bg-neutral-900 border border-white/10 text-neutral-400 hover:text-white transition-colors"
            title="Refresh Data"
            aria-label="Refresh Data"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-primary-400' : ''}`} />
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowScheduleModal(true)}
              className="p-2.5 rounded-xl bg-neutral-900 border border-white/10 text-neutral-400 hover:text-white transition-colors"
              title="Weekly Schedule"
              aria-label="Weekly Schedule"
            >
              <CalendarClock className="w-4 h-4" />
            </button>
          )}

          {linkedMatchId && (
            <button
              type="button"
              onClick={() => navigate(`/matches/${linkedMatchId}`)}
              className="px-3.5 py-2 rounded-xl bg-primary-500 hover:bg-primary-400 text-neutral-950 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
              title="Open the match made from this game"
            >
              <Swords className="w-4 h-4" />
              <span>View Match</span>
            </button>
          )}

          {canConvertToGame && (
            <button
              type="button"
              onClick={() => navigate(`/matches/new?game_id=${game.id}`)}
              className="px-3.5 py-2 rounded-xl bg-primary-500 hover:bg-primary-400 text-neutral-950 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
              title="Set teams for this game in New Match"
            >
              <Swords className="w-4 h-4" />
              <span>Convert to Game</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowReconciliationModal(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Center</span>
            </button>
          )}
        </div>
      </div>

      {gameParam && (
        <Link
          to="/payments"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to the current game
        </Link>
      )}

      {pastDuesCard}

      {/* 1. Game Header Card */}
      <GameHeader
        game={game}
        activeCount={activeSquad.length}
        onShareWhatsApp={() => setShowWhatsAppModal(true)}
        isAdmin={isAdmin}
        onEditGame={() => setShowCreateGameModal(true)}
      />

      {/* 2. Player count: up top until the 10 are in, then it moves to the bottom */}
      {activeSquad.length < 10 && (
        <ThresholdProgressBar activeCount={activeSquad.length} squadCapacity={game.squad_capacity} />
      )}

      {/* 3. Player Attendance Dock */}
      {!isManager && <RegistrationDock
        currentResponse={currentRegistration?.response}
        onSelectResponse={handleSelectResponse}
        loading={submittingAction}
        disabled={isGameOver || (isRosterLocked && !isUserIn)}
        inDisabled={isRosterLocked}
        outDisabled={isUserIn && hasKickedOff}
        disabledReason={registrationNotice}
      />}

      {/* 4. Payment Section (Direct UPI, QR & Status) */}
      {!isManager && <PaymentSection
        game={game}
        userPayment={currentPayment}
        paymentProfiles={orderedProfiles}
        paidToName={paidToName}
        isUserInSquad={isUserInSquad}
        isUserWaitlisted={isUserWaitlisted}
        isPaymentUnlocked={isPaymentUnlocked}
        canWaitlistPay={waitlistCanPay}
        onSubmitPayment={handleSubmitPayment}
        loading={submittingAction}
      />}

      {/* 5. Turf money: who booked, who has what, who owes whom */}
      {moneyTrail && (moneyTrail.bookerId || moneyTrail.collected > 0 || isAdmin) && (
        <MoneyTrailCard
          trail={moneyTrail}
          moves={trailData?.moves ?? []}
          names={trailNames}
          isAdmin={isAdmin}
          onEditRoles={isAdmin ? () => setShowBookingSheet(true) : undefined}
          onRecordMove={isAdmin ? (prefill) => setMoveSheet({ prefill }) : undefined}
          onCompleteTransfer={isAdmin ? handleCompleteTransfer : undefined}
          onUndoMove={isAdmin ? handleUndoMove : undefined}
        />
      )}

      {/* 6. Ordered Player Roster List */}
      <PlayerRosterList
        activeSquad={activeSquad}
        waitingList={waitingList}
        outList={outList}
        isAdmin={isAdmin}
        onQuickVerify={handleQuickVerify}
        currentUserId={user?.id}
        onOpenAddPlayer={() => setShowAddPlayerModal(true)}
        onChangePaymentStatus={handleChangePaymentStatus}
        onRemovePlayer={isGameOver ? undefined : handleRemovePlayer}
        amountPerPlayer={Number(game.amount_per_player)}
        holderOptions={isAdmin ? allPlayers : undefined}
        collectorName={moneyTrail?.collectorName}
      />

      {activeSquad.length >= 10 && (
        <ThresholdProgressBar activeCount={activeSquad.length} squadCapacity={game.squad_capacity} />
      )}

      {/* Modals */}
      {showScheduleModal && (
        <WeeklyScheduleModal
          notify={toast}
          players={allPlayers}
          onGameCreated={() => loadData(true)}
          onClose={() => setShowScheduleModal(false)}
        />
      )}

      {showAddPlayerModal && game && (
        <AdminAddPlayerModal
          isOpen={showAddPlayerModal}
          onClose={() => setShowAddPlayerModal(false)}
          gameId={game.id}
          alreadyInUserIds={activeSquad.concat(waitingList).map((p) => p.user_id)}
          amountPerPlayer={Number(game.amount_per_player)}
          onPlayerAdded={() => loadData(true)}
        />
      )}

      {showWhatsAppModal && (
        <WhatsAppSummaryModal
          game={game}
          activeSquad={activeSquad}
          waitingList={waitingList}
          moneyTrail={moneyTrail}
          onClose={() => setShowWhatsAppModal(false)}
        />
      )}

      {showReconciliationModal && (
        <AdminReconciliationModal
          game={game}
          activeSquad={activeSquad}
          allPayments={payments}
          playerNames={rosterNames}
          onRemovePlayer={handleRemovePlayer}
          onVerifyPayment={handleVerifyPayment}
          onRejectPayment={handleRejectPayment}
          onRevertPayment={handleRevertPayment}
          onQuickVerifyPlayer={handleQuickVerify}
          onConfirmRoster={handleConfirmRoster}
          onSettleRefund={handleSettleRefund}
          onSettleFeeDifference={handleSettleFeeDifference}
          onClose={() => setShowReconciliationModal(false)}
          hasMatch={!!linkedMatchId}
          onNavigateToMatch={(gameId) => {
            setShowReconciliationModal(false);
            navigate(linkedMatchId ? `/matches/${linkedMatchId}` : `/matches/new?game_id=${gameId}`);
          }}
        />
      )}

      {showBookingSheet && (
        <BookingSheet
          players={allPlayers}
          bookedBy={game.booked_by ?? null}
          collectorId={game.collector_id ?? null}
          advance={Number(game.booking_advance ?? 80)}
          fee={Number(game.amount_per_player)}
          activeSquad={activeSquad}
          waitingList={waitingList}
          squadCapacity={Math.max(10, game.squad_capacity ?? 10)}
          upiOwnerIds={paymentProfiles.map((p) => p.owner_user_id).filter((id): id is string => !!id)}
          onSave={handleSaveRoles}
          onClose={() => setShowBookingSheet(false)}
        />
      )}

      {moveSheet && (
        <MoneyMoveSheet
          players={allPlayers}
          prefill={moveSheet.prefill}
          defaultFrom={moneyTrail?.potId}
          onSave={handleRecordMove}
          onClose={() => setMoveSheet(null)}
        />
      )}

      {showCreateGameModal && (
        <CreateGameModal
          existingGame={game}
          onSave={handleSaveGame}
          onClose={() => setShowCreateGameModal(false)}
        />
      )}
    </div>
  );
}
