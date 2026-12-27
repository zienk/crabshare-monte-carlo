import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEBOUNCE_MS, latestRun, type State } from '../../src/state/useSimulation';
import type { Client } from '../../src/worker/client';

const client = {} as Client;

// Runs that end only when the test says so, and that ignore their stop signal, like a job that is
// already on a worker.
function setUp() {
  const states: State<string>[] = [];
  const signals: Record<string, AbortSignal> = {};
  const ends: Record<string, { resolve(value: string): void; reject(error: Error): void }> = {};
  const started: string[] = [];
  const runner = latestRun<string>(() => client, (state) => states.push(state));
  const run = (name: string) => (_: Client, signal: AbortSignal) => {
    started.push(name);
    signals[name] = signal;
    return new Promise<string>((resolve, reject) => (ends[name] = { resolve, reject }));
  };
  return { runner, run, states, signals, ends, started, last: () => states[states.length - 1] };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const pause = (ms = DEBOUNCE_MS) => vi.advanceTimersByTimeAsync(ms);

test('waits 80 ms, so a dragged number starts one run', async () => {
  const { runner, run, started, last } = setUp();
  expect(DEBOUNCE_MS).toBe(80);
  for (const name of ['a', 'b', 'c']) {
    runner.start(run(name));
    await pause(79);
  }
  expect(started).toEqual([]);
  expect(last()).toEqual({ data: null, status: 'running', error: null });
  await pause(1);
  expect(started).toEqual(['c']);
});

test('an older run that ends after a newer one started never shows', async () => {
  const { runner, run, states, signals, ends, last } = setUp();
  runner.start(run('a'));
  await pause();
  runner.start(run('b'));
  expect(signals.a.aborted).toBe(true);
  await pause();
  const before = states.length;

  ends.a.resolve('result of a');
  await pause();
  expect(states.length).toBe(before);
  ends.b.resolve('result of b');
  await pause();
  expect(last()).toEqual({ data: 'result of b', status: 'done', error: null });
});

test('an older run that fails late does not show its error over the newer result', async () => {
  const { runner, run, ends, last } = setUp();
  runner.start(run('a'));
  await pause();
  runner.start(run('b'));
  await pause();
  ends.b.resolve('result of b');
  await pause();
  ends.a.reject(new Error('late'));
  await pause();
  expect(last()).toEqual({ data: 'result of b', status: 'done', error: null });
});

test('the last result stays while a new run works, when it fails and when there is nothing to run', async () => {
  const { runner, run, signals, ends, last } = setUp();
  runner.start(run('a'));
  await pause();
  ends.a.resolve('result of a');
  await pause();

  runner.start(run('b'));
  expect(last()).toEqual({ data: 'result of a', status: 'running', error: null });
  await pause();
  ends.b.reject(new Error('Phần tính toán dừng đột ngột.'));
  await pause();
  expect(last()).toEqual({ data: 'result of a', status: 'error', error: 'Phần tính toán dừng đột ngột.' });

  runner.start(run('c'));
  await pause();
  runner.start(null);
  expect(signals.c.aborted).toBe(true);
  expect(last()).toEqual({ data: 'result of a', status: 'idle', error: null });
});

test('retry repeats the last run at once and clears the error', async () => {
  const { runner, run, started, ends, last } = setUp();
  runner.start(run('a'));
  await pause();
  ends.a.reject(new Error('broken'));
  await pause();

  runner.retry();
  expect(last()).toEqual({ data: null, status: 'running', error: null });
  await pause(0);
  expect(started).toEqual(['a', 'a']);
  ends.a.resolve('result of a');
  await pause();
  expect(last()).toEqual({ data: 'result of a', status: 'done', error: null });
});

test('retry does nothing when there is nothing to run', async () => {
  const { runner, run, started, states } = setUp();
  runner.retry();
  runner.start(run('a'));
  runner.start(null);
  const before = states.length;
  runner.retry();
  await pause();
  expect(started).toEqual([]);
  expect(states.length).toBe(before);
});

test('a page that mounts, unmounts and mounts again, as in strict mode, gets one run and one result', async () => {
  const { runner, run, started, ends, last } = setUp();
  runner.start(run('a'));
  runner.stop();
  runner.start(run('a'));
  await pause();
  expect(started).toEqual(['a']);
  ends.a.resolve('result of a');
  await pause();
  expect(last()).toEqual({ data: 'result of a', status: 'done', error: null });
});

test('nothing shows after the page is gone', async () => {
  const { runner, run, states, signals, ends } = setUp();
  runner.start(run('a'));
  await pause();
  runner.stop();
  expect(signals.a.aborted).toBe(true);
  const before = states.length;
  ends.a.resolve('late');
  await pause();
  expect(states.length).toBe(before);
});

test('a run that throws before it starts, or a page without workers, ends as an error', async () => {
  const { runner, last } = setUp();
  runner.start(() => {
    throw new Error('bad input');
  });
  await pause();
  expect(last()).toEqual({ data: null, status: 'error', error: 'bad input' });

  const states: State<string>[] = [];
  const broken = latestRun<string>(() => {
    throw new Error('Worker is not defined');
  }, (state) => states.push(state));
  broken.start(async () => 'never');
  await pause();
  expect(states[states.length - 1].status).toBe('error');
});
