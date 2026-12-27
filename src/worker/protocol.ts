// What a worker can be asked to do. A request names one engine function and carries its arguments.
import { assembleCompare, assembleLot, compareBlock, sweepPoint } from '../engine/analysis';
import { assemblePlatform, runPlatformChunk } from '../engine/platform';
import { runBlock } from '../engine/simulate';
import { runTimeline } from '../engine/timeline';
import { flipRow, gridCell, incentivePoint, investorPriceCushion, neededLevel, stressCell } from '../engine/viability';

// To add a kind of work, add its function here and call it from client.ts.
export const jobs = {
  runBlock,
  assembleLot,
  compareBlock,
  assembleCompare,
  sweepPoint,
  runPlatformChunk,
  assemblePlatform,
  runTimeline,
  gridCell,
  neededLevel,
  investorPriceCushion,
  flipRow,
  incentivePoint,
  stressCell,
};

export type Jobs = typeof jobs;
export type JobName = keyof Jobs;

export interface Request {
  name: JobName;
  args: unknown[];
}
export type Reply = { value: unknown } | { error: string };

export function answer({ name, args }: Request, table: Jobs = jobs): Reply {
  try {
    return { value: (table[name] as (...args: unknown[]) => unknown)(...args) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

// The memory of every array inside a message. Listed as transferable, it moves to the other thread
// instead of being copied, and the sender can no longer read it.
export function buffersOf(message: unknown, found = new Set<ArrayBuffer>()): Set<ArrayBuffer> {
  if (ArrayBuffer.isView(message)) found.add(message.buffer as ArrayBuffer);
  else if (typeof message === 'object' && message !== null) {
    for (const part of Object.values(message)) buffersOf(part, found);
  }
  return found;
}
