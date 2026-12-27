import { answer, buffersOf, type Reply, type Request } from './protocol';

// The DOM types describe a window here, whose postMessage is another function.
const thread = self as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage(reply: Reply, transfer: Transferable[]): void;
};

thread.onmessage = ({ data }) => {
  const reply = answer(data);
  thread.postMessage(reply, [...buffersOf(reply)]);
};
