import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Share2 } from 'lucide-react';
import { fetchLatestResult, fullTimeCards, type FullTimeCard } from '../fullTime';
import { drawFullTime, FT_H, FT_W, type Face } from '../fullTimeArt';
import { loadImage, shareCardImage, uncached } from '../shareCard';
import type { SquadPlayer } from '../meApi';
import { CARD, HEADING } from './motion';

const LABELS: Record<FullTimeCard['kind'], string> = {
  WINNERS: 'Winners',
  MOTM: 'Man of the Match',
  BEST_DEFENDER: 'Best Defender',
  BEST_GK: 'Best Keeper',
};

const face = async (player?: SquadPlayer): Promise<Face> => ({
  name: player?.username ?? 'Player',
  photo: await loadImage(uncached(player?.photo_url)),
});

/** Cards to show off what you won in the latest match. Nothing at all if you won nothing. */
export function FullTime({ me, squad }: { me: SquadPlayer; squad: SquadPlayer[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [kind, setKind] = useState<FullTimeCard['kind'] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const latest = useQuery({ queryKey: ['me', 'fullTime'], queryFn: fetchLatestResult });

  const cards = latest.data ? fullTimeCards(latest.data, me.id) : [];
  const card = cards.find((c) => c.kind === kind) ?? cards[0];
  const when = latest.data
    ? [new Date(latest.data.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), latest.data.location?.trim()].filter(Boolean).join(', ')
    : '';
  const key = card ? JSON.stringify([card, when]) : '';

  useEffect(() => {
    setFile(null);
    setMessage('');
    if (!key) return;
    let stale = false;
    const [drawn, date] = JSON.parse(key) as [FullTimeCard, string];
    const find = (id: string) => squad.find((p) => p.id === id);
    const art = drawn.kind === 'WINNERS'
      ? Promise.all(drawn.playerIds.map((id) => face(find(id)))).then((faces) => ({ ...drawn, when: date, squad: faces }))
      : face(find(me.id)).then((player) => ({ ...drawn, when: date, player }));
    art.then((ready) => {
      const el = canvas.current;
      const ctx = el?.getContext('2d');
      if (stale || !el || !ctx) return;
      drawFullTime(ctx, ready);
      el.toBlob((blob) => {
        if (blob && !stale) setFile(new File([blob], 'stattracker-full-time.png', { type: 'image/png' }));
      }, 'image/png');
    });
    return () => { stale = true; };
  }, [key, squad, me.id]);

  if (!card) return null;

  const share = async () => {
    if (!file) return;
    setMessage((await shareCardImage(file)) === 'downloaded' ? 'Card saved to your downloads.' : '');
  };

  return (
    <section className={`${CARD} max-w-md mx-auto`} aria-label="Full time">
      <h3 className={HEADING}>Full time</h3>
      {cards.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {cards.map((c) => (
            <button
              key={c.kind}
              type="button"
              aria-pressed={c.kind === card.kind}
              onClick={() => setKind(c.kind)}
              className={`min-h-11 px-4 rounded-full text-xs font-bold border ${c.kind === card.kind ? 'bg-emerald-500 text-black border-emerald-500' : 'text-neutral-300 border-neutral-700'}`}
            >
              {LABELS[c.kind]}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 space-y-3">
        <canvas
          ref={canvas}
          width={FT_W}
          height={FT_H}
          role="img"
          aria-label={`${LABELS[card.kind]} card, ${when}`}
          className="w-full max-w-[260px] mx-auto h-auto rounded-2xl"
        />
        <button type="button" onClick={share} disabled={!file} className="w-full flex items-center justify-center gap-2 min-h-11 rounded-full bg-emerald-500 text-black text-sm font-bold active:scale-95 transition disabled:opacity-50">
          <Share2 className="w-4 h-4" /> Share
        </button>
        {message && <p role="status" className="text-center text-xs text-neutral-400">{message}</p>}
      </div>
    </section>
  );
}
