import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Share2 } from 'lucide-react';
import { fetchPlayedMatches, headToHead } from '../headToHead';
import { loadImage, shareCardImage, uncached } from '../shareCard';
import { drawVsCard, VS_H, VS_W, type VsPlayer } from '../vsArt';
import type { SquadPlayer } from '../meApi';
import { CARD, HEADING } from './motion';

const toVs = (p: SquadPlayer): VsPlayer => ({
  username: p.username ?? 'Player',
  games: p.games_played ?? 0,
  goals: p.total_goals ?? 0,
  assists: p.total_assists ?? 0,
  awards: (p.motm_awards ?? 0) + (p.best_defender_awards ?? 0) + (p.best_gk_awards ?? 0),
});

/** Pick any player who has played and see how you compare. */
export function VsCard({ me, squad }: { me: SquadPlayer; squad: SquadPlayer[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [rivalId, setRivalId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const matches = useQuery({ queryKey: ['me', 'matches'], queryFn: fetchPlayedMatches, enabled: !!rivalId });

  const rivals = squad
    .filter((p) => p.id !== me.id && p.role !== 'manager' && (p.games_played ?? 0) > 0)
    .sort((a, b) => (a.username ?? '').localeCompare(b.username ?? ''));
  const rival = rivals.find((p) => p.id === rivalId);

  const record = rival && matches.data ? headToHead(matches.data, me.id, rival.id) : null;
  const key = record && rival ? JSON.stringify([toVs(me), toVs(rival), record]) : '';
  const myPhoto = me.photo_url;
  const rivalPhoto = rival?.photo_url;

  useEffect(() => {
    setFile(null);
    setMessage('');
    if (!key) return;
    let stale = false;
    const [mine, theirs, score] = JSON.parse(key);
    Promise.all([loadImage(uncached(myPhoto)), loadImage(uncached(rivalPhoto))]).then(([a, b]) => {
      const el = canvas.current;
      const ctx = el?.getContext('2d');
      if (stale || !el || !ctx) return;
      drawVsCard(ctx, { player: mine, photo: a }, { player: theirs, photo: b }, score);
      el.toBlob((blob) => {
        if (blob && !stale) setFile(new File([blob], 'stattracker-vs.png', { type: 'image/png' }));
      }, 'image/png');
    });
    return () => { stale = true; };
  }, [key, myPhoto, rivalPhoto]);

  const share = async () => {
    if (!file) return;
    setMessage((await shareCardImage(file)) === 'downloaded' ? 'Card saved to your downloads.' : '');
  };

  return (
    <section className={CARD} aria-label="Head to head">
      <h3 className={HEADING}>Head to head</h3>
      <select
        value={rivalId}
        onChange={(e) => setRivalId(e.target.value)}
        aria-label="Pick your rival"
        className="mt-3 w-full min-h-11 bg-neutral-800 border border-neutral-700/80 rounded-xl px-3 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-primary-500/50"
      >
        <option value="">Pick your rival</option>
        {rivals.map((p) => <option key={p.id} value={p.id}>{p.username}</option>)}
      </select>

      {matches.isError && rivalId && <p role="status" className="mt-3 text-sm text-red-400">Couldn't load your matches. Try again later.</p>}

      {rival && record && (
        <div className="mt-3 space-y-3">
          <canvas
            ref={canvas}
            width={VS_W}
            height={VS_H}
            role="img"
            aria-label={`${me.username} against ${rival.username}: ${record.wins} won, ${record.losses} lost, ${record.level} level on opposite teams`}
            className="w-full max-w-[320px] mx-auto h-auto rounded-2xl border border-white/10"
          />
          <button type="button" onClick={share} disabled={!file} className="w-full flex items-center justify-center gap-2 min-h-11 rounded-full bg-emerald-500 text-black text-sm font-bold active:scale-95 transition disabled:opacity-50">
            <Share2 className="w-4 h-4" /> Share
          </button>
          {message && <p role="status" className="text-center text-xs text-neutral-400">{message}</p>}
        </div>
      )}
    </section>
  );
}
