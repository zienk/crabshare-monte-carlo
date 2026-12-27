import { useEffect, useState } from 'react';
import { getClient, type Client } from '../worker/client';

export interface State<T> {
  data: T | null; // the last result, also while a newer run works or after it failed
  status: 'idle' | 'running' | 'done' | 'error'; // idle: there is nothing to run
  error: string | null;
}
export type Async<T> = State<T> & { retry(): void };

export type Question<T> = (client: Client, signal: AbortSignal) => Promise<T>;

export const DEBOUNCE_MS = 80;

// Keeps only the newest run: starting one stops the one before, whose result or error is then never
// published.
export function latestRun<T>(client: () => Client, publish: (state: State<T>) => void) {
  let data: T | null = null;
  let question: Question<T> | null = null;
  let current = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop(): void {
    clearTimeout(timer);
    current.abort();
  }

  function start(next: Question<T> | null, delay = DEBOUNCE_MS): void {
    stop();
    question = next;
    if (!next) return publish({ data, status: 'idle', error: null });
    const { signal } = (current = new AbortController());
    publish({ data, status: 'running', error: null });
    timer = setTimeout(async () => {
      try {
        const result = await next(client(), signal);
        if (signal.aborted) return;
        data = result;
        publish({ data, status: 'done', error: null });
      } catch (error) {
        if (signal.aborted) return;
        publish({ data, status: 'error', error: error instanceof Error ? error.message : String(error) });
      }
    }, delay);
  }

  const retry = () => {
    if (question) start(question, 0);
  };

  return { start, stop, retry };
}

// Asks `run` again whenever one of `deps` changes. Pass null while the inputs are not valid: the last
// result stays.
export function useSimulation<T>(run: Question<T> | null, deps: readonly unknown[]): Async<T> {
  const [state, setState] = useState<State<T>>({ data: null, status: run ? 'running' : 'idle', error: null });
  const [runner] = useState(() => latestRun<T>(getClient, setState));
  useEffect(() => {
    runner.start(run);
    return runner.stop;
  }, [...deps, run === null]);
  return { ...state, retry: runner.retry };
}
