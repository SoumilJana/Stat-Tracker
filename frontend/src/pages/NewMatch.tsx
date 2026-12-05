import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { buildPlayerRoster } from '../lib/gamePaymentsApi';
import { useToast } from '../contexts/ToastContext';
import { Copy, CheckCircle2, ArrowRight, ShieldCheck } from 'lucide-react';
import type { SessionMode } from '../types/session';

/* oxlint-disable-next-line react/only-export-components */
export function getTeamBadgeText(mode: string, count: number): string {
  if (mode === 'SPECIAL_7V7') {
    if (count < 7) return `${count}/7 Starters`;
    if (count === 7) return '7 Starters';
    return `7 Starters + ${count - 7} Sub${count - 7 > 1 ? 's' : ''}`;
  }
  return `${count} Players`;
}

export default function NewMatch() {
  const navigate = useNavigate();
  const toast = useToast();
  const [players, setPlayers] = useState<any[]>([]);
  const [location, setLocation] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState('19:00');
  const [mode, setMode] = useState<SessionMode>('STANDARD');
  const [numTeams, setNumTeams] = useState(3);
  const [confirmedRosterLoaded, setConfirmedRosterLoaded] = useState(false);
  // Game-day extras (walk-ins / replacements who never tapped IN)
  const [showAllPlayers, setShowAllPlayers] = useState(false);
  const [extraPlayers, setExtraPlayers] = useState<any[] | null>(null);
  
  const [teamA, setTeamA] = useState<string[]>([]);
  const [teamB, setTeamB] = useState<string[]>([]);
  const [teamC, setTeamC] = useState<string[]>([]);
  const [teamD, setTeamD] = useState<string[]>([]);
  const [teamE, setTeamE] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [matchCreated, setMatchCreated] = useState(false);
  const [copied, setCopied] = useState(false);
  const [createdSessionId, setCreatedSessionId] = useState<string | null>(null);
  const [gameId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('game_id') : null
  );

  useEffect(() => {
    if (gameId) {
      // This game already became a match: open it instead of making another
      supabase.from('sessions').select('id').eq('game_id', gameId).maybeSingle().then(({ data }) => {
        if (data?.id) navigate(`/matches/${data.id}`, { replace: true });
      });

      // Load specific confirmed game roster from Payments
      Promise.all([
        supabase.from('games').select('*').eq('id', gameId).single(),
        supabase.from('game_registrations')
          .select(`
            user_id,
            joined_at,
            response,
            profile:profiles (*)
          `)
          .eq('game_id', gameId)
          .eq('response', 'IN')
          .order('joined_at', { ascending: true }),
        supabase.rpc('get_game_payment_statuses', { p_game_id: gameId })
      ]).then(([gameRes, regRes, payRes]) => {
        if (gameRes.data) {
          const game = gameRes.data;
          if (game.game_date) setDate(game.game_date);
          if (game.start_time) setTime(game.start_time);
          if (game.location) setLocation(game.location);
          if (game.mode === 'SPECIAL_7V7') setMode('SPECIAL_7V7');
        }

        if (regRes.data && regRes.data.length > 0) {
          // Same squad rules as the Payments page: paid players first, sticky 15 capacity
          const { activeSquad } = buildPlayerRoster(
            regRes.data as any[],
            (payRes.data as any[]) || [],
            gameRes.data?.squad_capacity
          );
          const profileByUser = new Map(regRes.data.map((r: any) => [r.user_id, r.profile]));
          const filteredProfiles = activeSquad
            .map((p) => profileByUser.get(p.user_id))
            .filter((p: any) => p && p.role !== 'manager');

          setPlayers(filteredProfiles);
          setConfirmedRosterLoaded(true);

          // Team count follows the squad: 15 players -> 3 teams Winner Stays, otherwise 2 teams
          if (activeSquad.length >= 15) {
            setMode('WINNER_STAYS');
            setNumTeams(3);
          } else if (gameRes.data?.mode !== 'SPECIAL_7V7') {
            setMode('STANDARD');
          }
          return;
        }

        // Fallback if no specific registrations found
        supabase.from('profiles').select('*').neq('role', 'manager').order('username').then(({ data }) => {
          if (data) setPlayers(data);
        });
      });
    } else {
      supabase.from('profiles').select('*').neq('role', 'manager').order('username').then(({ data }) => {
        if (data) setPlayers(data);
      });
    }
  }, []);

  // Load everyone else the first time the admin asks for all players
  useEffect(() => {
    if (!showAllPlayers || extraPlayers !== null) return;
    supabase.from('profiles').select('*').neq('role', 'manager').order('username').then(({ data }) => {
      setExtraPlayers(data || []);
    });
  }, [showAllPlayers, extraPlayers]);

  const squadIds = new Set(players.map((p) => p.id));
  const visiblePlayers = confirmedRosterLoaded && showAllPlayers
    ? [...players, ...(extraPlayers || []).filter((p) => !squadIds.has(p.id))]
    : players;

  // When mode or numTeams changes, clear unused teams
  useEffect(() => {
    if (mode !== 'WINNER_STAYS') {
      setTeamC([]);
      setTeamD([]);
      setTeamE([]);
    } else {
      if (numTeams < 4) setTeamD([]);
      if (numTeams < 5) setTeamE([]);
    }
  }, [mode, numTeams]);

  const togglePlayer = (team: 'A' | 'B' | 'C' | 'D' | 'E', playerId: string) => {
    const setters = { A: setTeamA, B: setTeamB, C: setTeamC, D: setTeamD, E: setTeamE };
    const states = { A: teamA, B: teamB, C: teamC, D: teamD, E: teamE };
    
    if (states[team].includes(playerId)) {
      setters[team](prev => prev.filter(id => id !== playerId));
    } else {
      setters[team](prev => [...prev, playerId]);
      // Remove from others
      Object.keys(setters).forEach(key => {
        if (key !== team) {
          setters[key as keyof typeof setters](prev => prev.filter(id => id !== playerId));
        }
      });
    }
  };

  const startMatch = async () => {
    if (mode === 'SPECIAL_7V7') {
      if (teamA.length < 7 || teamB.length < 7) {
        toast.warning("Both teams need at least 7 starters for 7v7 Special Mode.");
        return;
      }
    } else {
      if (teamA.length === 0 || teamB.length === 0) {
        toast.warning("Team A and Team B need at least 1 player.");
        return;
      }
    }
    if (mode === 'WINNER_STAYS') {
      if (teamC.length === 0) {
        toast.warning("Team C needs at least 1 player for Winner Stays.");
        return;
      }
      if (numTeams >= 4 && teamD.length === 0) {
        toast.warning("Team D needs at least 1 player.");
        return;
      }
      if (numTeams === 5 && teamE.length === 0) {
        toast.warning("Team E needs at least 1 player.");
        return;
      }
    }

    setSubmitting(true);

    try {
      // 1. Create session
      const { data: session, error: sessionError } = await supabase
        .from('sessions')
        .insert({ 
          location, 
          mode: mode, 
          status: 'SCHEDULED',
          date: new Date(`${date}T${time}:00`).toISOString(),
          ...(gameId ? { game_id: gameId } : {})
        })
        .select()
        .single();

      if (sessionError) {
        // Someone already made the match for this game
        if (gameId && sessionError.code === '23505') {
          const { data: existing } = await supabase.from('sessions').select('id').eq('game_id', gameId).maybeSingle();
          if (existing?.id) {
            toast.info('This game already has a match.');
            navigate(`/matches/${existing.id}`, { replace: true });
            return;
          }
        }
        throw sessionError;
      }
      setCreatedSessionId(session.id);

      // 2. Create Teams
      const teamsToInsert = [
        { session_id: session.id, name: 'Team A' },
        { session_id: session.id, name: 'Team B' }
      ];
      
      if (mode === 'WINNER_STAYS') {
        teamsToInsert.push({ session_id: session.id, name: 'Team C' });
        if (numTeams >= 4) teamsToInsert.push({ session_id: session.id, name: 'Team D' });
        if (numTeams === 5) teamsToInsert.push({ session_id: session.id, name: 'Team E' });
      }

      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .insert(teamsToInsert)
        .select();

      if (teamsError) throw teamsError;

      // 3. Assign Players to Teams
      const teamPlayersData = [
        ...teamA.map(playerId => ({ team_id: teams[0].id, player_id: playerId })),
        ...teamB.map(playerId => ({ team_id: teams[1].id, player_id: playerId }))
      ];
      
      if (mode === 'WINNER_STAYS') {
        teamPlayersData.push(...teamC.map(playerId => ({ team_id: teams[2].id, player_id: playerId })));
        if (numTeams >= 4) {
          teamPlayersData.push(...teamD.map(playerId => ({ team_id: teams[3].id, player_id: playerId })));
        }
        if (numTeams === 5) {
          teamPlayersData.push(...teamE.map(playerId => ({ team_id: teams[4].id, player_id: playerId })));
        }
      }

      const { error: tpError } = await supabase.from('team_players').insert(teamPlayersData);
      if (tpError) throw tpError;

      // Trigger push notification
      try {
        await supabase.functions.invoke('send-push-notification', {
          body: {
            notificationType: 'MATCH_CREATED',
            sessionId: session.id,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
          }
        });
      } catch (err) {
        console.error("Failed to send match created notification", err);
      }

      // Show success view
      setMatchCreated(true);

    } catch (e: any) {
      console.error(e);
      toast.error('Failed to create match: ' + e.message);
      setSubmitting(false);
    }
  };

  const getFormattedMatchDetails = () => {
    const formatTeam = (teamName: string, teamIds: string[]) => {
      const playerNames = teamIds.map((id, index) => {
        const player = [...players, ...(extraPlayers || [])].find(p => p.id === id);
        if (!player) return '';
        if (mode === 'SPECIAL_7V7') {
          const role = index < 7 ? '(Starter)' : '(Sub)';
          return `• ${player.username} ${role}`;
        }
        return `• ${player.username}`;
      }).filter(Boolean).join('\n');
      return `**${teamName}**\n${playerNames}`;
    };

    let text = `🏆 *New Match Scheduled!* 🏆\n\n`;
    text += `📅 Date: ${date}\n`;
    text += `⏰ Time: ${time}\n`;
    text += `📍 Location: ${location || 'TBD'}\n`;
    text += `🎯 Mode: ${mode === 'STANDARD' ? 'Standard Match' : mode === 'SPECIAL_7V7' ? '7v7 Special Mode' : 'Winner Stays'}\n\n`;
    
    text += `${formatTeam('Team A', teamA)}\n\n`;
    text += `${formatTeam('Team B', teamB)}`;
    
    if (mode === 'WINNER_STAYS') {
      text += `\n\n${formatTeam('Team C', teamC)}`;
      if (numTeams >= 4) text += `\n\n${formatTeam('Team D', teamD)}`;
      if (numTeams === 5) text += `\n\n${formatTeam('Team E', teamE)}`;
    }

    return text;
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(getFormattedMatchDetails());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (matchCreated) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto pb-24 text-center">
        <div className="bg-black border border-primary-500/30 rounded-3xl p-8 sm:p-12 space-y-8 shadow-2xl">
          <div className="w-20 h-20 bg-primary-500/20 text-primary-500 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-3xl font-black text-white uppercase tracking-widest">Match Scheduled!</h2>
          <p className="text-neutral-400">Your match has been successfully created. Share the details with your players.</p>
          
          <div className="bg-neutral-900/50 p-6 rounded-2xl text-left border border-white/5 whitespace-pre-wrap font-mono text-sm text-neutral-300">
            {getFormattedMatchDetails()}
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
            <button 
              onClick={handleCopy}
              className="bg-primary-500 text-black px-8 py-4 rounded-full font-black text-sm tracking-widest uppercase hover:bg-primary-400 transition-all flex items-center justify-center gap-2"
            >
              {copied ? <CheckCircle2 className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
              {copied ? 'Copied!' : 'Copy Details'}
            </button>
            <button 
              onClick={() => navigate(createdSessionId ? `/matches/${createdSessionId}` : '/matches')}
              className="bg-white/5 text-white border border-white/10 px-8 py-4 rounded-full font-black text-sm tracking-widest uppercase hover:bg-white/10 transition-all flex items-center justify-center gap-2"
            >
              {createdSessionId ? 'Open Match' : 'Go to Matches'}
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-36 sm:pb-24">
      <div>
        <h2 className="text-2xl font-bold text-white">Start New Match</h2>
        <p className="mt-1 text-sm text-neutral-400">Set up teams and details to begin.</p>
        {confirmedRosterLoaded && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Game Day Squad Loaded ({players.length} Players)
            </div>
            <label className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-white/10 text-neutral-300 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showAllPlayers}
                onChange={(e) => setShowAllPlayers(e.target.checked)}
                className="w-4 h-4 rounded border-white/10 bg-black text-primary-500 focus:ring-primary-500"
              />
              Show all players
            </label>
          </div>
        )}
      </div>

      <div className="bg-black border border-white/5 rounded-3xl p-6 sm:p-10 space-y-8 shadow-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-neutral-500 mb-3">Date</label>
            <input 
              type="date" 
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full bg-neutral-900/50 border border-white/5 rounded-xl px-4 py-3 text-white focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none transition-all [color-scheme:dark]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-neutral-500 mb-3">Time</label>
            <input 
              type="time" 
              value={time}
              onChange={e => setTime(e.target.value)}
              className="w-full bg-neutral-900/50 border border-white/5 rounded-xl px-4 py-3 text-white focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none transition-all [color-scheme:dark]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-neutral-500 mb-3">Location</label>
            <input 
              type="text" 
              value={location}
              onChange={e => setLocation(e.target.value)}
              className="w-full bg-neutral-900/50 border border-white/5 rounded-xl px-4 py-3 text-white focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none transition-all placeholder-neutral-600"
              placeholder="e.g. AstroTurf Arena"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-neutral-500 mb-3">Mode</label>
            <select 
              value={mode}
              onChange={e => setMode(e.target.value as SessionMode)}
              className="w-full bg-neutral-900/50 border border-white/5 rounded-xl px-4 py-3 text-white outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            >
              <option value="STANDARD">Standard Match</option>
              <option value="WINNER_STAYS">Winner Stays</option>
              <option value="SPECIAL_7V7">7v7 Special Mode</option>
            </select>
          </div>
          {mode === 'WINNER_STAYS' && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-neutral-500 mb-3">Number of Teams</label>
              <select 
                value={numTeams}
                onChange={e => setNumTeams(parseInt(e.target.value))}
                className="w-full bg-neutral-900/50 border border-white/5 rounded-xl px-4 py-3 text-white outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
              >
                <option value={3}>3 Teams</option>
                <option value={4}>4 Teams</option>
                <option value={5}>5 Teams</option>
              </select>
            </div>
          )}
        </div>

        <div className="pt-6 border-t border-white/5">
          <h3 className="text-xl font-bold text-white mb-6 tracking-widest uppercase">Assign Teams</h3>
          <div className={`grid grid-cols-1 gap-4 sm:gap-6 ${mode === 'WINNER_STAYS' ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2'}`}>
            {[
              { id: 'A', name: 'Team A', teamArr: teamA, colors: { border: 'border-primary-500/20', shadow: 'shadow-primary-900/10', text: 'text-primary-400', badge: 'bg-primary-500/20 text-primary-400', bgSel: 'bg-primary-500/10 border-primary-500/30', hover: 'hover:bg-primary-900/20 hover:border-primary-500/30', ring: 'text-primary-500 focus:ring-primary-500' } },
              { id: 'B', name: 'Team B', teamArr: teamB, colors: { border: 'border-blue-500/20', shadow: 'shadow-blue-900/10', text: 'text-blue-400', badge: 'bg-blue-500/20 text-blue-400', bgSel: 'bg-blue-500/10 border-blue-500/30', hover: 'hover:bg-blue-900/20 hover:border-blue-500/30', ring: 'text-blue-500 focus:ring-blue-500' } },
              ...(mode === 'WINNER_STAYS' ? [{ id: 'C', name: 'Team C', teamArr: teamC, colors: { border: 'border-orange-500/20', shadow: 'shadow-orange-900/10', text: 'text-orange-400', badge: 'bg-orange-500/20 text-orange-400', bgSel: 'bg-orange-500/10 border-orange-500/30', hover: 'hover:bg-orange-900/20 hover:border-orange-500/30', ring: 'text-orange-500 focus:ring-orange-500' } }] : []),
              ...(mode === 'WINNER_STAYS' && numTeams >= 4 ? [{ id: 'D', name: 'Team D', teamArr: teamD, colors: { border: 'border-purple-500/20', shadow: 'shadow-purple-900/10', text: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-400', bgSel: 'bg-purple-500/10 border-purple-500/30', hover: 'hover:bg-purple-900/20 hover:border-purple-500/30', ring: 'text-purple-500 focus:ring-purple-500' } }] : []),
              ...(mode === 'WINNER_STAYS' && numTeams === 5 ? [{ id: 'E', name: 'Team E', teamArr: teamE, colors: { border: 'border-pink-500/20', shadow: 'shadow-pink-900/10', text: 'text-pink-400', badge: 'bg-pink-500/20 text-pink-400', bgSel: 'bg-pink-500/10 border-pink-500/30', hover: 'hover:bg-pink-900/20 hover:border-pink-500/30', ring: 'text-pink-500 focus:ring-pink-500' } }] : [])
            ].map((teamData) => (
              <div key={teamData.id} className={`space-y-3 p-5 bg-black border ${teamData.colors.border} rounded-2xl shadow-lg ${teamData.colors.shadow}`}>
                <h4 className={`font-bold ${teamData.colors.text} flex items-center justify-between uppercase tracking-widest text-sm mb-4`}>
                  {teamData.name} <span className={`${teamData.colors.badge} px-3 py-1 rounded-full text-[10px]`}>{getTeamBadgeText(mode, teamData.teamArr.length)}</span>
                </h4>
                <div className="space-y-2">
                  {visiblePlayers.map(p => {
                    const isSelected = teamData.teamArr.includes(p.id);
                    const isAssignedElsewhere = [teamA, teamB, teamC, teamD, teamE].some(arr => arr !== teamData.teamArr && arr.includes(p.id));
                    const maxCapacity = mode === 'SPECIAL_7V7' ? 10 : 5;
                    const isTeamFull = teamData.teamArr.length >= maxCapacity;
                    const isDisabled = isAssignedElsewhere || (isTeamFull && !isSelected);

                    return (
                      <label key={`${teamData.id}-${p.id}`} className={`flex items-center justify-between p-3 rounded-xl transition-all border border-transparent ${isDisabled ? 'opacity-40 cursor-not-allowed bg-black' : isSelected ? teamData.colors.bgSel : `bg-neutral-900/50 border-white/5 ${teamData.colors.hover} cursor-pointer`}`}>
                        <span className={`font-medium text-sm ${isDisabled ? 'text-neutral-500' : isSelected ? 'text-white' : 'text-neutral-300'}`}>
                          {p.username}
                          {confirmedRosterLoaded && !squadIds.has(p.id) && (
                            <span className="ml-1.5 text-[10px] uppercase tracking-wider text-amber-400">Not in squad</span>
                          )}
                        </span>
                        <input 
                          type="checkbox" 
                          checked={isSelected}
                          disabled={isDisabled}
                          onChange={() => togglePlayer(teamData.id as any, p.id)}
                          className={`w-5 h-5 rounded-md border-white/10 ${teamData.colors.ring} focus:ring-offset-0 focus:ring-offset-transparent bg-black disabled:opacity-50`}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      
      {/* Fixed bottom action bar for mobile */}
      <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-0 left-0 right-0 px-4 md:relative md:bg-transparent md:border-0 md:p-0 md:flex md:justify-end z-40 pointer-events-none">
        <button 
          onClick={startMatch}
          disabled={submitting}
          className="pointer-events-auto w-full md:w-auto bg-primary-500 text-black px-7 py-3 sm:py-3.5 rounded-full font-black text-xs sm:text-sm tracking-widest uppercase hover:bg-primary-400 active:scale-95 transition-all shadow-[0_8px_25px_rgba(16,185,129,0.35)] disabled:opacity-50 disabled:shadow-none disabled:active:scale-100 disabled:cursor-not-allowed flex items-center justify-center gap-2 select-none"
        >
          {submitting ? (
            <>
              <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
              Scheduling...
            </>
          ) : 'Schedule Match'}
        </button>
      </div>
    </div>
  );
}
