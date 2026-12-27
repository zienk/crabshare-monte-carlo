import { X } from '@phosphor-icons/react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AppState } from '../state/state';
import { store } from '../state/store';
import { Button, Notice } from '../ui';

export interface Message {
  kind: 'info' | 'error';
  text: string;
  /** Adds "Hoàn tác". */
  undo?(): void;
}

const INFO_MS = 10_000;

let current: Message | null = null;
const listeners = new Set<() => void>();

/** Shows one message under the top bar, in place of the one before; null takes it away. */
export function say(message: Message | null): void {
  current = message;
  listeners.forEach((listener) => listener());
}

/**
 * Says what was just done to the state and offers to go back to `before`. The offer ends with the next
 * change of any number, which going back would throw away.
 */
export function sayWithUndo(text: string, before: AppState): void {
  const after = store.get().state;
  const message: Message = { kind: 'info', text, undo: () => store.replace(() => before) };
  const stop = store.subscribe(() => {
    if (store.get().state === after) return;
    stop();
    if (current === message) say(null);
  });
  say(message);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function MessageBox() {
  const message = useSyncExternalStore(subscribe, () => current);
  return (
    <div className="message" aria-live="polite">
      {message && <MessageCard message={message} />}
    </div>
  );
}

function MessageCard({ message }: { message: Message }) {
  const [inUse, setInUse] = useState(false);
  useEffect(() => {
    if (message.kind !== 'info' || inUse) return;
    const timer = setTimeout(() => say(null), INFO_MS);
    return () => clearTimeout(timer);
  }, [message, inUse]);

  const close = () => {
    // The button in use is about to go, and the keyboard would start again at the top of the page.
    document.querySelector('main')?.focus({ preventScroll: true });
    setInUse(false);
    say(null);
  };
  return (
    <div
      onPointerEnter={() => setInUse(true)}
      onPointerLeave={() => setInUse(false)}
      onFocus={() => setInUse(true)}
      onBlur={() => setInUse(false)}
    >
      <Notice
        kind={message.kind}
        action={
          <div className="flex items-center gap-1">
            {message.undo && (
              <Button
                onClick={() => {
                  close();
                  message.undo?.();
                }}
              >
                Hoàn tác
              </Button>
            )}
            <button type="button" className="message__close" aria-label="Đóng thông báo" onClick={close}>
              <X size={16} aria-hidden />
            </button>
          </div>
        }
      >
        {message.text}
      </Notice>
    </div>
  );
}
