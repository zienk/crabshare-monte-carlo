import { useEffect, useRef, useState } from 'react';

const SECONDS = 12; // from the first day to the last
const STEP_MS = 350; // per day when the reader asked for less motion

/** The day on show. `null` until someone plays or moves it: then the whole picture stands there finished. */
export function usePlayer(lastDay: number) {
  const [at, setAt] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const day = Math.min(at ?? lastDay, lastDay);
  const from = useRef(0);

  useEffect(() => {
    if (!playing) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const first = from.current;
    let frame = 0;
    const next = (now: number) => {
      const passed = still ? Math.floor((now - start) / STEP_MS) : ((now - start) / 1000) * (lastDay / SECONDS);
      const reached = Math.min(lastDay, first + Math.max(0, passed));
      from.current = reached; // where to go on when the number of days changes on the way
      setAt(reached);
      if (reached >= lastDay) setPlaying(false);
      else frame = requestAnimationFrame(next);
    };
    frame = requestAnimationFrame(next);
    return () => cancelAnimationFrame(frame);
  }, [playing, lastDay]);

  return {
    day,
    playing,
    go: (to: number) => {
      setPlaying(false);
      setAt(Math.min(lastDay, Math.max(0, to)));
    },
    toggle: () => {
      from.current = day >= lastDay ? 0 : day;
      setPlaying(!playing);
      if (playing) setAt(Math.floor(day));
    },
  };
}
