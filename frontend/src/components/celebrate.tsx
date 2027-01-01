import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';

const CONFETTI_COLORS = ['#fbbf24', '#34d399', '#60a5fa', '#fb7185', '#fb923c'];

export function CountUp({ value }: { value: number }) {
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
export function Confetti() {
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
