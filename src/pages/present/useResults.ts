import { useEffect, useState } from 'react';
import savedFile from '../../../fixtures/demo-results.json';
import { getClient } from '../../worker/client';
import { askAll, type Results } from './results';
import type { Saved } from './saved';

const saved = savedFile as Saved;

/** What the tests found; the page cannot repeat them in time. */
export const CHECKS = saved.checks;

/** The results of an earlier run: shown when the calculation fails, and measured by to keep the place of what is still to come. */
export const SAVED = saved.results;

export interface Shown {
  results: Partial<Results>;
  /** The calculation failed, so everything is from the file. */
  fromFile: boolean;
}

/** Works out the results of all screens once, when the presentation opens. */
export function useResults(): Shown {
  const [shown, setShown] = useState<Shown>({ results: {}, fromFile: false });
  useEffect(() => {
    const stop = new AbortController();
    const publish = (part: Partial<Results>) => {
      if (!stop.signal.aborted) setShown(({ results, fromFile }) => (fromFile ? { results, fromFile } : { results: { ...results, ...part }, fromFile }));
    };
    // In a function of its own, so that a browser that refuses to make workers ends here too.
    const run = async () => askAll(getClient(), publish, stop.signal);
    run().catch(() => {
      if (!stop.signal.aborted) setShown({ results: SAVED, fromFile: true });
    });
    return () => stop.abort();
  }, []);
  return shown;
}
