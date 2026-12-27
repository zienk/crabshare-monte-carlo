// Shares jobs among a fixed number of workers, one job per worker at a time.
import { buffersOf, type JobName, type Jobs, type Reply, type Request } from './protocol';

// The part of a Worker that the pool uses.
export interface WorkerPort {
  postMessage(message: Request, transfer: Transferable[]): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<Reply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
}

// Runs one engine function in a worker. Arrays in the arguments move there: the caller loses them.
export type Run = <K extends JobName>(name: K, ...args: Parameters<Jobs[K]>) => Promise<ReturnType<Jobs[K]>>;

// A failure of the browser or a worker, not of the calculation. Its message is written for the user.
export class WorkerFailure extends Error {}

const CANNOT_START =
  'Không khởi động được phần tính toán. Hãy tải lại trang. Nếu vẫn lỗi, mở bằng bản Chrome, Edge hoặc Firefox mới nhất.';
const CRASHED = 'Phần tính toán dừng đột ngột. Hãy bấm "Thử lại". Nếu vẫn lỗi, giảm số lô mô phỏng hoặc tải lại trang.';

// One call of a page. Its jobs share a priority and end together.
interface Call {
  urgent: boolean;
  ended: Error | null;
}

interface Job {
  call: Call;
  request: Request;
  resolve(value: unknown): void;
  reject(error: Error): void;
}

interface Slot {
  worker: WorkerPort;
  job: Job | null;
  answered: boolean; // at least once, so its script did load
}

export class Pool {
  #queue: Job[] = [];
  #slots: Slot[] = [];
  #spawn: () => WorkerPort;
  #size: number;

  constructor(spawn: () => WorkerPort, size: number) {
    this.#spawn = spawn;
    this.#size = size;
  }

  // Runs `work`, whose jobs go through the function it is given. When `signal` stops or one job
  // fails, the other jobs of the call are dropped and nothing more is handed out for it.
  // Urgent jobs go first, and jobs that are not urgent never take the last free worker.
  async call<T>(urgent: boolean, signal: AbortSignal | undefined, work: (run: Run) => Promise<T>): Promise<T> {
    const call: Call = { urgent, ended: null };
    const stop = () => this.#end(call, new DOMException('The run was stopped.', 'AbortError'));
    if (signal?.aborted) stop();
    signal?.addEventListener('abort', stop);
    const run = (name: JobName, ...args: unknown[]) =>
      new Promise((resolve, reject) => {
        if (call.ended) return reject(call.ended);
        this.#queue.push({ call, request: { name, args }, resolve, reject });
        this.#handOut();
      });
    try {
      return await work(run as Run);
    } finally {
      signal?.removeEventListener('abort', stop);
    }
  }

  // A job that is already running cannot be interrupted; its worker is free again when it answers.
  #end(call: Call, error: Error): void {
    call.ended = error;
    const pending = [...this.#queue, ...this.#slots.flatMap((slot) => slot.job ?? [])];
    this.#queue = this.#queue.filter((job) => job.call !== call);
    for (const job of pending) if (job.call === call) job.reject(error);
  }

  // Ends the call of a job that is in no queue and no slot any more, so `#end` would not find it.
  #fail(job: Job, error: Error): void {
    job.reject(error);
    this.#end(job.call, error);
  }

  #handOut(): void {
    for (let job = this.#next(); job; job = this.#next()) this.#start(job);
  }

  #next(): Job | undefined {
    const running = this.#slots.flatMap((slot) => slot.job ?? []);
    if (running.length >= this.#size) return undefined;
    let at = this.#queue.findIndex((job) => job.call.urgent);
    const background = running.filter((job) => !job.call.urgent).length;
    if (at < 0 && background < Math.max(1, this.#size - 1)) at = 0;
    return at < 0 ? undefined : this.#queue.splice(at, 1)[0];
  }

  #start(job: Job): void {
    let slot = this.#slots.find((s) => !s.job);
    if (!slot) {
      try {
        slot = this.#open();
      } catch {
        return this.#fail(job, new WorkerFailure(CANNOT_START));
      }
    }
    slot.job = job;
    try {
      slot.worker.postMessage(job.request, [...buffersOf(job.request)]);
    } catch (error) {
      slot.job = null;
      this.#fail(job, error as Error);
    }
  }

  #open(): Slot {
    const slot: Slot = { worker: this.#spawn(), job: null, answered: false };
    slot.worker.onmessage = ({ data }) => {
      const job = slot.job!;
      slot.job = null;
      slot.answered = true;
      if ('error' in data) this.#fail(job, new Error(data.error));
      else job.resolve(data.value);
      this.#handOut();
    };
    const fail = () => {
      slot.worker.terminate();
      if (slot.job) this.#end(slot.job.call, new WorkerFailure(slot.answered ? CRASHED : CANNOT_START));
      this.#slots = this.#slots.filter((s) => s !== slot);
      this.#handOut();
    };
    slot.worker.onerror = fail;
    slot.worker.onmessageerror = fail;
    this.#slots.push(slot);
    return slot;
  }
}
