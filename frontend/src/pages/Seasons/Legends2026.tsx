import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { Crown, Flame, Hand, PartyPopper, Shield, Star, Target, Trophy } from 'lucide-react';

// The final 2026 results (8 Aug to 12 Dec), fixed here so later matches or data edits never change them.
const ID = {
  biswajit: '55f51b9b-91e2-477d-bc0f-7f3cb8803c85',
  asmit: '89e43afc-41a6-41ea-a747-4ae3e5e2901b',
  tubu: 'cedfe363-40d2-4e07-ba4a-c1de929d0746',
  soumil: 'd21a876d-14fd-47c9-b619-2bc5b423bbd5',
  moti: '23a815cd-36bf-44ce-8302-3ab4bfdfa4fe',
  kelly: 'efa44f56-f832-49f3-928b-6b306980ddc9',
  vaibhav: '9bf71614-ff03-451f-9be1-27b0cd3f0b87',
};

interface Winner { id: string; name: string }

const who = (key: keyof typeof ID): Winner => ({ id: ID[key], name: key[0].toUpperCase() + key.slice(1) });

interface Step { place: 1 | 2 | 3; players: Winner[]; value: number }

const PODIUMS: { title: string; unit: string; icon: typeof Trophy; text: string; block: string; steps: Step[] }[] = [
  {
    title: 'Golden Boot', unit: 'goals', icon: Trophy,
    text: 'text-amber-400', block: 'bg-amber-500/15 border-amber-500/40',
    steps: [
      { place: 1, players: [who('biswajit')], value: 67 },
      { place: 2, players: [who('asmit')], value: 51 },
      { place: 3, players: [who('tubu'), who('soumil')], value: 33 },
    ],
  },
  {
    title: 'Playmaker', unit: 'assists', icon: Target,
    text: 'text-blue-400', block: 'bg-blue-500/15 border-blue-500/40',
    steps: [
      { place: 1, players: [who('tubu')], value: 35 },
      { place: 2, players: [who('biswajit')], value: 34 },
      { place: 3, players: [who('asmit')], value: 23 },
    ],
  },
];

const HONOURS: { title: string; note: string; icon: typeof Trophy; text: string; border: string; players: Winner[] }[] = [
  { title: 'Golden Glove', note: '5 awards each', icon: Hand, text: 'text-orange-400', border: 'border-orange-500/30', players: [who('moti'), who('kelly')] },
  { title: 'Best Defender', note: '5 awards', icon: Shield, text: 'text-emerald-400', border: 'border-emerald-500/30', players: [who('vaibhav')] },
  { title: 'Man of the Match', note: '2 awards', icon: Star, text: 'text-rose-400', border: 'border-rose-500/30', players: [who('asmit')] },
  { title: 'Iron Man', note: '18 of 18 match days', icon: Flame, text: 'text-amber-400', border: 'border-amber-500/30', players: [who('biswajit')] },
];

const TOTALS = [
  { value: 18, label: 'match days' },
  { value: 32, label: 'players' },
  { value: 367, label: 'goals' },
];

const CONFETTI_COLORS = ['#fbbf24', '#34d399', '#60a5fa', '#fb7185', '#fb923c'];

type Photos = Map<string, { username: string; photo_url: string | null }>;

function CountUp({ value }: { value: number }) {
  const still = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (still || !inView) return;
    const controls = animate(0, value, { duration: 1.4, ease: 'easeOut', onUpdate: v => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [value, still, inView]);
  return <span ref={ref} className="tabular-nums">{still ? value : shown}</span>;
}

/** One burst of confetti over the showcase. Remounting it (new key) fires it again. */
function Confetti() {
  const [pieces] = useState(() =>
    Array.from({ length: 70 }, (_, i) => ({
      x: (Math.random() - 0.5) * 100,
      lift: 80 + Math.random() * 180,
      fall: 300 + Math.random() * 400,
      spin: (Math.random() - 0.5) * 1080,
      delay: Math.random() * 0.25,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    }))
  );
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[700px] overflow-hidden z-20">
      {pieces.map((c, i) => (
        <motion.span
          key={i}
          className="absolute left-1/2 top-40 w-2 h-3 rounded-[2px]"
          style={{ backgroundColor: c.color }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: `${c.x}vw`, y: [0, -c.lift, c.fall], opacity: [1, 1, 0], rotate: c.spin }}
          transition={{ duration: 2.4, delay: c.delay, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

function Face({ winner, photos, className }: { winner: Winner; photos: Photos; className: string }) {
  const profile = photos.get(winner.id);
  return profile?.photo_url ? (
    <img src={profile.photo_url} alt="" loading="lazy" decoding="async" className={`${className} rounded-full object-cover border-2 border-neutral-900`} />
  ) : (
    <div className={`${className} rounded-full bg-neutral-800 border-2 border-neutral-900 flex items-center justify-center font-semibold text-neutral-300`}>
      {winner.name[0]}
    </div>
  );
}

const names = (players: Winner[], photos: Photos) => players.map(w => photos.get(w.id)?.username || w.name).join(' & ');

const HEIGHTS = { 1: 'h-32', 2: 'h-24', 3: 'h-16' };
const ORDER = { 1: 'order-2', 2: 'order-1', 3: 'order-3' };
// Third place is revealed first and the winner last.
const DELAY = { 3: 0.1, 2: 0.45, 1: 0.8 };

export default function Legends2026({ photos }: { photos: Photos }) {
  const still = useReducedMotion();
  const [burst, setBurst] = useState(0);

  const rise = (delay: number) => ({
    initial: still ? false : { opacity: 0, y: 32 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { type: 'spring' as const, stiffness: 220, damping: 18, delay },
  });

  return (
    <section aria-label="2026 final awards" className="relative space-y-4">
      {!still && <Confetti key={burst} />}

      <motion.div {...rise(0)} className="rounded-2xl border border-amber-500/30 bg-neutral-900 p-6 text-center">
        <motion.div
          className="inline-flex text-amber-400"
          animate={still ? undefined : { y: [0, -8, 0], rotate: [-6, 6, -6] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Crown size={44} strokeWidth={1.5} />
        </motion.div>
        <h2 className="mt-2 text-2xl sm:text-3xl font-semibold text-white tracking-tight">Legends of 2026</h2>
        <p className="text-xs text-neutral-400 mt-1">Final awards · 8 Aug to 12 Dec</p>
        <dl className="mt-5 grid grid-cols-3 gap-2">
          {TOTALS.map(t => (
            <div key={t.label} className="rounded-xl bg-neutral-800/60 border border-white/[0.06] py-3 flex flex-col-reverse">
              <dt className="text-xs text-neutral-400">{t.label}</dt>
              <dd className="text-2xl font-semibold text-white"><CountUp value={t.value} /></dd>
            </div>
          ))}
        </dl>
        {!still && (
          <button
            onClick={() => setBurst(b => b + 1)}
            className="mt-4 inline-flex items-center gap-2 bg-amber-500/10 hover:bg-amber-500/20 active:scale-95 border border-amber-500/30 text-amber-400 text-xs font-medium px-4 min-h-11 rounded-lg transition"
          >
            <PartyPopper size={16} strokeWidth={1.5} /> Celebrate
          </button>
        )}
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {PODIUMS.map(({ title, unit, icon: Icon, text, block, steps }) => (
          <motion.div key={title} {...rise(0)} className="rounded-2xl border border-white/[0.08] bg-neutral-900 p-4 sm:p-6">
            <h3 className={`flex items-center justify-center gap-2 text-sm font-semibold ${text}`}>
              <Icon size={18} strokeWidth={1.5} /> {title}
            </h3>
            <ol className="mt-6 grid grid-cols-3 gap-2 items-end">
              {steps.map(({ place, players, value }) => (
                <motion.li key={place} {...rise(DELAY[place])} className={`${ORDER[place]} flex flex-col items-center text-center min-w-0`}>
                  <div className="flex -space-x-3">
                    {players.map(w => (
                      <Face key={w.id} winner={w} photos={photos} className={place === 1 ? 'w-20 h-20 text-2xl' : 'w-14 h-14 text-lg'} />
                    ))}
                  </div>
                  <p className="mt-2 w-full text-sm font-semibold text-white break-words">{names(players, photos)}</p>
                  <p className="text-xs text-neutral-400">
                    <span className={`text-lg font-semibold ${text}`}><CountUp value={value} /></span> {unit}
                  </p>
                  <div className={`mt-2 w-full ${HEIGHTS[place]} rounded-t-xl border border-b-0 ${block} flex items-start justify-center pt-2 text-xl font-semibold text-white`}>
                    {place}
                  </div>
                </motion.li>
              ))}
            </ol>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {HONOURS.map(({ title, note, icon: Icon, text, border, players }, i) => (
          <motion.div
            key={title}
            {...rise(i * 0.12)}
            whileHover={still ? undefined : { y: -6, rotate: i % 2 ? 1.5 : -1.5, transition: { delay: 0, duration: 0.15 } }}
            whileTap={still ? undefined : { scale: 0.96, transition: { delay: 0, duration: 0.1 } }}
            className={`relative overflow-hidden rounded-2xl border ${border} bg-neutral-900 p-4 flex flex-col items-center text-center`}
          >
            {!still && (
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-10 -skew-x-12 bg-white/[0.07]"
                initial={{ left: '-30%' }}
                animate={{ left: '130%' }}
                transition={{ duration: 1.1, delay: 1.2 + i * 0.3, repeat: Infinity, repeatDelay: 4 }}
              />
            )}
            <Icon size={22} strokeWidth={1.5} className={text} />
            <h3 className={`mt-2 text-sm font-semibold ${text}`}>{title}</h3>
            <div className="my-3 flex -space-x-3">
              {players.map(w => <Face key={w.id} winner={w} photos={photos} className="w-16 h-16 text-xl" />)}
            </div>
            <p className="text-sm font-semibold text-white">{names(players, photos)}</p>
            <p className="text-xs text-neutral-400 mt-1">{note}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
