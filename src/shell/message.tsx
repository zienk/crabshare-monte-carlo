import { X } from '@phosphor-icons/react';
import { useEffect, useSyncExternalStore } from 'react';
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

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function MessageBox() {
  const message = useSyncExternalStore(subscribe, () => current);
  useEffect(() => {
    if (message?.kind !== 'info') return;
    const timer = setTimeout(() => say(null), INFO_MS);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div className="message" aria-live="polite">
      {message && (
        <Notice
          kind={message.kind}
          action={
            <div className="flex items-center gap-1">
              {message.undo && (
                <Button
                  onClick={() => {
                    say(null);
                    message.undo?.();
                  }}
                >
                  Hoàn tác
                </Button>
              )}
              <button type="button" className="message__close" aria-label="Đóng thông báo" onClick={() => say(null)}>
                <X size={16} aria-hidden />
              </button>
            </div>
          }
        >
          {message.text}
        </Notice>
      )}
    </div>
  );
}
