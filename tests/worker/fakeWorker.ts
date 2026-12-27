// A worker in the same thread. Messages are copied and transferred as between real threads, and answers
// come back after an uneven delay, so jobs finish out of order.
import { answer, buffersOf, jobs, type Request } from '../../src/worker/protocol';
import type { WorkerPort } from '../../src/worker/pool';

const DELAYS = [7, 0, 3, 11, 1, 5];

export class FakeWorkers {
  posted: Request[] = [];
  moved: number[] = []; // arrays transferred with each request
  started = 0;
  terminated = 0;
  running = 0;
  mostRunning = 0;

  // `table` replaces the work itself; `intercept` may break a worker instead of letting it answer.
  constructor(
    private table: Partial<typeof jobs> = {},
    private intercept: (request: Request, worker: WorkerPort) => boolean = () => false,
  ) {}

  spawn = (): WorkerPort => {
    this.started++;
    let alive = true;
    const worker = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      postMessage: (message: Request, transfer: Transferable[]) => {
        const request = structuredClone(message, { transfer });
        this.posted.push(request);
        this.moved.push(transfer.length);
        this.mostRunning = Math.max(this.mostRunning, ++this.running);
        setTimeout(() => {
          this.running--;
          if (!alive || this.intercept(request, worker)) return;
          const reply = answer(request, { ...jobs, ...this.table });
          const data = structuredClone(reply, { transfer: [...buffersOf(reply)] });
          worker.onmessage?.({ data } as MessageEvent);
        }, DELAYS[this.posted.length % DELAYS.length]);
      },
      terminate: () => {
        alive = false;
        this.terminated++;
      },
    } as WorkerPort;
    return worker;
  };

  names = () => this.posted.map((request) => request.name);
}
