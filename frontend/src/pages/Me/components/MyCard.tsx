import { useEffect, useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { Share2, Shirt } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CARD_H, CARD_W, drawPlayerCard, type CardData } from '../cardArt';
import { fetchFanTeams, saveFanTeams } from '../meApi';
import { CLUBS, COUNTRIES, TEAM_NAME_MAX, cleanTeamName, type FanTeams } from '../teams';
import { shareCardImage } from '../shareCard';

/** Loaded with CORS so the card can still be exported; anything that fails is left off. */
function loadImage(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** A separate address, so a cached non-CORS copy of the avatar can't block the export. */
const uncached = (url: string | null | undefined) =>
  url && !url.startsWith('data:') ? `${url}${url.includes('?') ? '&' : '?'}card=1` : url;

/** The card's outline, so the moving shine stays on the card. */
const SHAPE = 'polygon(1% 4%, 3% 1.6%, 7% 0.8%, 93% 0.8%, 97% 1.6%, 99% 4%, 99% 89%, 97.5% 92.5%, 93% 94.4%, 50% 99.3%, 7% 94.4%, 2.5% 92.5%, 1% 89%)';

type Props = {
  userId: string;
  photoUrl?: string | null;
  data: Omit<CardData, 'club' | 'country'>;
};

const FIELD = 'w-full bg-neutral-800 border border-neutral-700/80 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary-500/50';

/** Your card as one image, with sharing and your favourite club and country. */
export function MyCard({ userId, photoUrl, data }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const queryClient = useQueryClient();
  const saved = useQuery({ queryKey: ['me', 'teams', userId], queryFn: () => fetchFanTeams(userId) });
  const [draft, setDraft] = useState<FanTeams | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const teams: FanTeams = draft ?? saved.data ?? { club: null, country: null };
  const card: CardData = { ...data, club: cleanTeamName(teams.club ?? ''), country: cleanTeamName(teams.country ?? '') };
  const key = JSON.stringify(card);

  // The file is built ahead of the tap: phones only open the share sheet straight from one
  useEffect(() => {
    // Wait for the saved teams, so the card is not drawn twice
    if (saved.isPending) return;
    let stale = false;
    let later: ReturnType<typeof setTimeout>;
    setFile(null);
    const chosen = JSON.parse(key) as CardData;
    Promise.all([
      loadImage(uncached(photoUrl)),
      loadImage(chosen.club ? CLUBS[chosen.club] : null),
      loadImage(chosen.country ? COUNTRIES[chosen.country] : null),
    ]).then(([photo, club, country]) => {
      const el = canvas.current;
      const ctx = el?.getContext('2d');
      if (stale || !el || !ctx) return;
      drawPlayerCard(ctx, chosen, photo, { club, country });
      // Making the share file is slow on phones, so it waits for the card's entrance to finish
      later = setTimeout(() => {
        // Chat apps flatten transparency unpredictably, so the shared copy gets a solid backdrop
        const out = document.createElement('canvas');
        out.width = CARD_W;
        out.height = CARD_H;
        const outCtx = out.getContext('2d');
        if (!outCtx) return;
        outCtx.fillStyle = '#0a0a0a';
        outCtx.fillRect(0, 0, CARD_W, CARD_H);
        outCtx.drawImage(el, 0, 0);
        out.toBlob(blob => {
          if (blob && !stale) setFile(new File([blob], 'stattracker-card.png', { type: 'image/png' }));
        }, 'image/png');
      }, 700);
    });
    return () => { stale = true; clearTimeout(later); };
  }, [key, photoUrl, saved.isPending]);

  // Tilts towards the finger or pointer, with a highlight that follows it
  const still = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 200, damping: 20 };
  const sx = useSpring(px, spring);
  const sy = useSpring(py, spring);
  const rotateX = useTransform(sy, [0, 1], [12, -12]);
  const rotateY = useTransform(sx, [0, 1], [-14, 14]);
  const glareX = useTransform(sx, v => `${v * 100}%`);
  const glareY = useTransform(sy, v => `${v * 100}%`);
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX} ${glareY}, rgba(255,240,190,0.55), rgba(255,240,190,0) 55%)`;

  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    if (still) return;
    const box = e.currentTarget.getBoundingClientRect();
    px.set(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)));
    py.set(Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)));
  };
  const rest = () => { px.set(0.5); py.set(0.5); };

  const share = async () => {
    if (!file) return;
    setMessage((await shareCardImage(file)) === 'downloaded' ? 'Card saved to your downloads.' : '');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      await saveFanTeams({ club: card.club, country: card.country });
      await queryClient.invalidateQueries({ queryKey: ['me', 'teams', userId] });
      setDraft(null);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save your teams.');
    } finally {
      setSaving(false);
    }
  };

  const picker = (label: string, field: keyof FanTeams, options: Record<string, string>) => (
    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400">
      {label}
      <input
        list={`${field}-options`}
        value={teams[field] ?? ''}
        maxLength={TEAM_NAME_MAX}
        placeholder="Pick or type, or leave empty"
        onChange={e => setDraft({ ...teams, [field]: e.target.value })}
        className={`${FIELD} mt-1.5 normal-case font-medium tracking-normal`}
      />
      <datalist id={`${field}-options`}>
        {Object.keys(options).map(name => <option key={name} value={name} />)}
      </datalist>
    </label>
  );

  const editing = draft !== null;

  return (
    <div className="space-y-3">
      <div style={{ perspective: 900 }} onPointerMove={follow} onPointerDown={follow} onPointerLeave={rest} onPointerUp={rest} onPointerCancel={rest} className="touch-pan-y select-none">
        <motion.div style={still ? undefined : { rotateX, rotateY }} className="relative">
          <canvas
            ref={canvas}
            width={CARD_W}
            height={CARD_H}
            role="img"
            aria-label={`Player card for ${data.username}${data.games ? `: ${data.goals} goals, ${data.assists} assists, ${data.games} games` : ''}${card.club ? `, supports ${card.club}` : ''}${card.country ? `, ${card.country}` : ''}`}
            className="w-full h-auto drop-shadow-[0_0_26px_rgba(255,190,50,0.45)]"
          />
          {!still && (
            <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden mix-blend-overlay" style={{ clipPath: SHAPE }}>
              <motion.div className="absolute inset-0" style={{ background: glare }} />
              <motion.div
                data-sheen
                className="absolute -inset-y-1/4 w-1/2 rotate-[20deg] bg-gradient-to-r from-transparent via-white/90 to-transparent"
                initial={{ left: '-80%' }}
                animate={{ left: '150%' }}
                transition={{ duration: 1.6, ease: 'easeInOut', repeat: Infinity, repeatDelay: 2.2 }}
              />
            </div>
          )}
        </motion.div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={share} disabled={!file} className="flex items-center justify-center gap-2 min-h-11 rounded-full bg-emerald-500 text-black text-sm font-bold active:scale-95 transition disabled:opacity-50">
          <Share2 className="w-4 h-4" /> Share card
        </button>
        <button type="button" onClick={() => { setMessage(''); setDraft(editing ? null : teams); }} aria-expanded={editing} className="flex items-center justify-center gap-2 min-h-11 rounded-full border border-white/15 text-white text-sm font-bold active:scale-95 transition">
          <Shirt className="w-4 h-4" /> My teams
        </button>
      </div>
      {editing && (
        <form onSubmit={save} className="space-y-3 rounded-2xl border border-white/10 bg-neutral-900 p-4">
          {picker('Club', 'club', CLUBS)}
          {picker('Country', 'country', COUNTRIES)}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setDraft(null); setMessage(''); }} className="px-4 py-2 text-sm font-semibold text-neutral-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-bold rounded-xl bg-primary-500 text-black disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      )}
      {message && <p role="status" className="text-center text-xs text-neutral-400">{message}</p>}
    </div>
  );
}
