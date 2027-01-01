import { Outlet, NavLink, Link, useLocation } from 'react-router-dom';
import { Home, Users, LogOut, Activity, Trophy, User as UserIcon, CreditCard, Award } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../lib/utils';
import { useState, useEffect, useSyncExternalStore, Suspense } from 'react';
import { applyPendingUpdate, isUpdatePending, subscribeUpdatePending } from '../../lib/appUpdate';
import { supabase } from '../../lib/supabase';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { APP_VERSION } from '../../version';
import { canSeeMePage } from '../../lib/featureFlags';

function AccountDropdown({ user, profile, signOut }: { user: any, profile: any, signOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (open && user?.id && !stats) {
      supabase.from('player_stats').select('*').eq('player_id', user.id).single().then(({ data }) => {
        if (data) setStats(data);
      });
    }
  }, [open, user?.id, stats]);

  return (
    <div className="relative">
      <button 
        onClick={() => setOpen(!open)} 
        aria-label="Account Menu"
        className="w-10 h-10 rounded-full bg-neutral-800/90 border border-white/10 hover:border-primary-500/50 flex items-center justify-center text-neutral-400 hover:text-white transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 active:scale-95 overflow-hidden shadow-sm ring-1 ring-black/40"
      >
        {profile?.photo_url ? (
          <img src={profile.photo_url} alt="Profile" className="w-full h-full rounded-full object-cover" loading="lazy" decoding="async" />
        ) : (
          <UserIcon className="w-4 h-4" />
        )}
      </button>
      
      <AnimatePresence>
      {open && (
        <>
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 z-40" onClick={() => setOpen(false)} 
          />
          <motion.div 
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
            transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 mt-2.5 w-60 bg-neutral-900/95 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50 origin-top-right ring-1 ring-black/60"
          >
            <div className="px-4 py-3 border-b border-white/[0.08] bg-black/30">
              <p className="text-white font-bold truncate">{profile?.username || 'Player'}</p>
              <p className="text-xs text-neutral-400 capitalize">{profile?.role || 'player'}</p>
            </div>
            
            <div className="p-2">
              <div className="px-2 py-2 mb-1 grid grid-cols-3 gap-2 text-center text-xs border-b border-white/[0.06] pb-3">
                <div className="bg-neutral-800/60 border border-white/5 rounded-xl py-1.5">
                  <div className="font-bold text-primary-400">{stats?.total_goals || 0}</div>
                  <div className="text-[9px] text-neutral-400 uppercase tracking-wider mt-0.5">Goals</div>
                </div>
                <div className="bg-neutral-800/60 border border-white/5 rounded-xl py-1.5">
                  <div className="font-bold text-blue-400">{stats?.total_assists || 0}</div>
                  <div className="text-[9px] text-neutral-400 uppercase tracking-wider mt-0.5">Asts</div>
                </div>
                <div className="bg-neutral-800/60 border border-white/5 rounded-xl py-1.5">
                  <div className="font-bold text-white">{stats?.games_played || 0}</div>
                  <div className="text-[9px] text-neutral-400 uppercase tracking-wider mt-0.5">Games</div>
                </div>
              </div>
              
              {canSeeMePage(profile) && (
                <Link
                  to="/me"
                  onClick={() => setOpen(false)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-primary-400 hover:text-primary-300 hover:bg-primary-500/10 transition-colors mt-1"
                >
                  <UserIcon className="w-4 h-4" />
                  Preview Me page
                </Link>
              )}

              <button
                onClick={() => {
                  setOpen(false);
                  signOut();
                }}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors mt-1"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </motion.div>
        </>
      )}
      </AnimatePresence>
    </div>
  );
}

const NAV_ITEMS = [
  { name: 'Dashboard', mobileName: 'Home', path: '/', icon: Home },
  { name: 'Matches', mobileName: 'Matches', path: '/matches', icon: Activity },
  { name: 'Payments', mobileName: 'Payments', path: '/payments', icon: CreditCard },
  { name: 'Players', mobileName: 'Players', path: '/players', icon: Users },
  { name: 'Leaderboard', mobileName: 'Ranking', path: '/leaderboard', icon: Trophy },
  { name: 'Hall of Fame', mobileName: 'Awards', path: '/seasons', icon: Award },
];

// The launch navigation: Me in the centre, Leaderboard and Hall of Fame together under Ranks.
// Admins only until launch.
const ME_NAV_ITEMS = [
  { name: 'Matches', mobileName: 'Matches', path: '/matches', icon: Activity },
  { name: 'Payments', mobileName: 'Pay', path: '/payments', icon: CreditCard },
  { name: 'Me', mobileName: 'Me', path: '/me', icon: UserIcon },
  { name: 'Ranks', mobileName: 'Ranks', path: '/leaderboard', icon: Trophy },
  { name: 'Players', mobileName: 'Players', path: '/players', icon: Users },
];

const RANK_PAGES = [
  { name: 'Leaderboard', path: '/leaderboard' },
  { name: 'Hall of Fame', path: '/seasons' },
];

export default function AppLayout() {
  const { signOut, user, profile } = useAuth();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const isMatchScreen = /^\/matches\/[^/]+/.test(location.pathname);
  const meNav = canSeeMePage(profile);
  const navItems = meNav ? ME_NAV_ITEMS : NAV_ITEMS;
  // The Ranks tab stays lit on both of its pages
  const inRanks = meNav && RANK_PAGES.some(p => p.path === location.pathname);
  const updateReady = useSyncExternalStore(subscribeUpdatePending, isUpdatePending, () => false);

  // An update that arrived during a match is applied once the user leaves the match screens
  useEffect(() => {
    applyPendingUpdate(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const isAnkita = profile?.username?.toLowerCase() === 'ankita' || profile?.full_name?.toLowerCase() === 'ankita' || profile?.name?.toLowerCase() === 'ankita';
    if (isAnkita) {
      document.body.classList.add('theme-pink');
    } else {
      document.body.classList.remove('theme-pink');
    }
  }, [profile]);

  return (
    <div className="min-h-screen bg-neutral-950 flex flex-col md:flex-row">
      {/* Mobile Bottom Dock Navigation (Flush with viewport bottom edge - suppressed during active matches for Whistle Mode) */}
      {!isMatchScreen && (
        <nav
          aria-label="Mobile Navigation"
          className="fixed bottom-0 inset-x-0 z-50 flex justify-center pointer-events-none md:hidden"
        >
          <motion.div layoutRoot className="pointer-events-auto w-full max-w-lg bg-neutral-900/95 backdrop-blur-2xl border-t border-x sm:border-x border-white/10 rounded-t-[22px] shadow-[0_-6px_24px_rgba(0,0,0,0.55)] px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex items-center justify-between ring-1 ring-black/40">
            {navItems.map((item) => item.path === '/me' ? (
              <NavLink key={item.name} to={item.path} aria-label="Me" className="flex-1 flex flex-col items-center -mt-6 min-h-[44px] select-none active:scale-95 transition-transform">
                {({ isActive }) => (
                  <>
                    <span className="relative w-[52px] h-[52px]">
                      <span className="w-full h-full rounded-full border-2 border-neutral-600 bg-neutral-800 overflow-hidden flex items-center justify-center text-neutral-300 ring-4 ring-neutral-900">
                        {profile?.photo_url ? <img src={profile.photo_url} alt="" className="w-full h-full object-cover" /> : <UserIcon className="w-4 h-4" />}
                      </span>
                      {isActive && (
                        <motion.span
                          layoutId="mobile-nav-dock-pill"
                          className="absolute inset-0 border-2 border-primary-400 shadow-[0_0_16px_rgba(16,185,129,0.5)]"
                          style={{ borderRadius: 999 }}
                          transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 30 }}
                        />
                      )}
                    </span>
                    <span className={cn("mt-1 text-[10px] leading-none", isActive ? "font-bold text-primary-300" : "font-medium text-neutral-400")}>Me</span>
                  </>
                )}
              </NavLink>
            ) : (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    "relative flex flex-col items-center justify-center flex-1 py-1 min-h-[44px] rounded-xl transition-all select-none active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50",
                    isActive || (inRanks && item.name === 'Ranks') ? "text-primary-400" : "text-neutral-400 hover:text-neutral-200"
                  )
                }
              >
                {({ isActive: onPath }) => {
                  const isActive = onPath || (inRanks && item.name === 'Ranks');
                  return (
                  <>
                    {isActive && (
                      <motion.div
                        layoutId="mobile-nav-dock-pill"
                        className="absolute inset-0 bg-primary-950/70 border border-primary-500/30 shadow-[0_0_12px_rgba(16,185,129,0.18)]"
                        style={{ borderRadius: 12 }}
                        transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                    <div className="relative z-10 flex flex-col items-center justify-center">
                      <item.icon
                        className={cn(
                          "w-[18px] h-[18px] mb-0.5 transition-transform duration-200",
                          isActive ? "scale-105 text-primary-400" : "group-hover:scale-105 opacity-75 group-hover:opacity-100"
                        )}
                      />
                      <span
                        className={cn(
                          "text-[10px] tracking-tight leading-none truncate max-w-[50px] text-center",
                          isActive ? "font-bold text-primary-300" : "font-medium"
                        )}
                      >
                        {item.mobileName}
                      </span>
                    </div>
                  </>
                  );
                }}
              </NavLink>
            ))}
          </motion.div>
        </nav>
      )}

      {/* Desktop Sidebar Nav */}
      <nav className="hidden md:flex flex-col w-64 bg-neutral-900 border-r border-neutral-800 shrink-0">
        <div className="p-6 border-b border-white/[0.05]">
          <h1 className="text-xl font-black text-white flex items-center gap-2.5 tracking-tight">
            <img src="/pwa-192x192.png" alt="StatTracker Logo" className="w-8 h-8 rounded-xl shadow-md border border-white/10" />
            StatTracker
            <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded-full bg-white/10 text-neutral-300 border border-white/10">v{APP_VERSION}</span>
          </h1>
        </div>
        <div className="flex-1 px-4 space-y-1.5 mt-4 relative">
          {navItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all relative overflow-hidden group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50",
                  isActive ? "text-primary-400 font-bold" : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50"
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.div
                      layoutId="desktop-nav-indicator"
                      className="absolute inset-0 bg-primary-950/50 border border-primary-500/20 rounded-xl"
                      transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 350, damping: 30 }}
                    />
                  )}
                  <item.icon className="w-5 h-5 relative z-10 transition-transform duration-200 group-hover:scale-105" />
                  <span className="relative z-10">{item.name}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden min-h-0 h-screen">
        {/* Seamless Top Header (Mobile Brand + Desktop Profile Bar, with safe area inset protection) */}
        <header className="pt-[env(safe-area-inset-top)] min-h-14 sm:min-h-16 shrink-0 flex items-center justify-between md:justify-end px-4 sm:px-6 md:px-8 sticky top-0 z-40 bg-neutral-950/85 backdrop-blur-md md:bg-transparent">
          {/* Mobile Brand Lockup */}
          <div className="flex md:hidden items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-neutral-900 border border-white/10 p-1 flex items-center justify-center">
              <img src="/pwa-192x192.png" alt="StatTracker Logo" className="w-full h-full rounded-lg object-cover" />
            </div>
            <span className="text-base sm:text-lg font-black text-white tracking-tight">StatTracker</span>
            <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded-full bg-white/10 text-neutral-300 border border-white/10">v{APP_VERSION}</span>
          </div>
          
          <div className="flex items-center gap-3">
            {user ? (
              <AccountDropdown user={user} profile={profile} signOut={signOut} />
            ) : (
              <NavLink
                to="/login"
                className="text-primary-400 text-xs sm:text-sm font-bold hover:text-primary-300 transition-all bg-primary-950/40 hover:bg-primary-950/60 border border-primary-500/30 px-3.5 py-1.5 rounded-full pointer-events-auto shadow-sm active:scale-95 flex items-center gap-1.5"
              >
                Sign In
              </NavLink>
            )}
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto w-full relative">
          {updateReady && (
            <div role="status" className="mx-4 mt-3 md:mx-8 px-3 py-2 rounded-xl bg-primary-950/60 border border-primary-500/30 text-primary-300 text-xs font-semibold text-center">
              Update ready. It will load when you leave this screen.
            </div>
          )}
          <div className={cn("p-4 md:p-8 max-w-7xl mx-auto w-full min-h-full", isMatchScreen ? "pb-6 md:pb-8" : "pb-28 sm:pb-32 md:pb-8")}>
            {inRanks && (
              <div className="mb-4 flex bg-neutral-900 border border-white/[0.08] rounded-full p-1 max-w-md mx-auto">
                {RANK_PAGES.map(p => (
                  <NavLink
                    key={p.path}
                    to={p.path}
                    className={({ isActive }) => cn(
                      "flex-1 min-h-10 inline-flex items-center justify-center rounded-full text-xs font-bold transition-colors",
                      isActive ? "bg-primary-500/15 text-primary-400" : "text-neutral-400 hover:text-white"
                    )}
                  >
                    {p.name}
                  </NavLink>
                ))}
              </div>
            )}
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.18, ease: "easeOut" }}
                className="w-full"
              >
                <Suspense fallback={<div className="py-16 text-center text-primary-500">Loading...</div>}><Outlet /></Suspense>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}
