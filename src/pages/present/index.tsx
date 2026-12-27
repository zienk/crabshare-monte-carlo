import { CaretLeft, CaretRight, Clock, CornersIn, CornersOut, X, type Icon } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { leavePresenter } from '../../shell/routes';
import './present.css';
import { SCREENS } from './screens';
import { clamp, clockText, LAST, placeFrom, screenAfter, type Place } from './steps';
import { useResults } from './useResults';

const DISCLAIMER = 'Kết quả đúng theo giả định đã nhập, không phải dự báo.';

/** The open screen is kept with the address in the browser history, so a reload returns to it. */
function usePlace() {
  const [place, setPlace] = useState<Place>(() => placeFrom(history.state?.present));
  useEffect(() => {
    history.replaceState({ ...history.state, present: place }, '');
  }, [place]);
  const go = (screen: number) =>
    setPlace((old) => ({ ...old, screen, startedAt: old.startedAt ?? (screen > old.screen ? Date.now() : null) }));
  const toggleClock = () => setPlace((old) => ({ ...old, hidden: !old.hidden }));
  return { place, go, toggleClock };
}

function leave(): void {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  leavePresenter();
}

/** Nine full-screen screens for the defence (spec section 11). */
export default function PresentPage() {
  const { place, go, toggleClock } = usePlace();
  const { results, fromFile } = useResults();
  const { screen, startedAt, hidden } = place;

  const onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape') return leave();
    // Someone who walks through the buttons with Tab presses them with the space bar.
    if (event.key === ' ' && event.target instanceof Element && event.target.closest('button')) return;
    const next = screenAfter(event, screen);
    if (next === null) return;
    event.preventDefault();
    if (!event.repeat) go(next);
  };
  const latest = useRef(onKey);
  useLayoutEffect(() => {
    latest.current = onKey;
  });
  // On the window, so a click on the page never takes the keys away.
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latest.current(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const { Body, hasResults, name, tone } = SCREENS[screen - 1];
  return (
    <main className={`present ${tone ? `present--${tone}` : ''}`}>
      <div key={screen} className={`present__screen present__screen--${screen}`}>
        <Body results={results} />
      </div>
      <footer className="present__foot">
        <p>
          {fromFile && <strong>Kết quả đã lưu</strong>}
          {hasResults && DISCLAIMER}
        </p>
        {!hidden && (
          <>
            <ClockFace startedAt={startedAt} />
            <span className="present__counter">
              {screen}/{LAST}
            </span>
          </>
        )}
        <Tool icon={CaretLeft} label="Màn trước" off={screen === 1} onPress={() => go(clamp(screen - 1))} />
        <Tool icon={CaretRight} label="Màn sau" off={screen === LAST} onPress={() => go(clamp(screen + 1))} />
        <Tool icon={Clock} label={hidden ? 'Hiện số màn và đồng hồ' : 'Ẩn số màn và đồng hồ'} letGo onPress={toggleClock} />
        <FullScreen />
        <Tool icon={X} label="Thoát trình bày" onPress={leave} />
      </footer>
      <div className="present__jump" role="group" aria-label="Chọn màn">
        {SCREENS.map((other, i) => (
          <button
            key={other.name}
            type="button"
            title={`${i + 1}. ${other.name}`}
            aria-label={`Màn ${i + 1}: ${other.name}`}
            aria-current={i + 1 === screen ? 'step' : undefined}
            onMouseDown={keepKeys}
            onClick={() => go(i + 1)}
          />
        ))}
      </div>
      <p className="sr-only" role="status">
        Màn {screen} trên {LAST}: {name}
      </p>
    </main>
  );
}

/** A click does not move the focus to a button, where the space bar would press it again. */
const keepKeys = (event: MouseEvent) => event.preventDefault();

interface ToolProps {
  icon: Icon;
  label: string;
  /** Nothing to do now. Not `disabled`: a disabled button that has the focus swallows the keys. */
  off?: boolean;
  /** Give the keys back to the screens after pressing. */
  letGo?: boolean;
  onPress(): void;
}

const Tool = ({ icon: Picture, label, off = false, letGo = false, onPress }: ToolProps) => (
  <button
    type="button"
    className="present__tool"
    title={label}
    aria-label={label}
    aria-disabled={off || undefined}
    onMouseDown={keepKeys}
    onClick={(event) => {
      if (letGo) event.currentTarget.blur();
      if (!off) onPress();
    }}
  >
    <Picture size="1em" aria-hidden />
  </button>
);

/** Time since the first move forward. */
function ClockFace({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (startedAt === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [startedAt]);
  return <span className="present__clock">{clockText(startedAt === null ? null : now - startedAt)}</span>;
}

function FullScreen() {
  const [isFull, setFull] = useState(() => document.fullscreenElement !== null);
  useEffect(() => {
    const follow = () => setFull(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', follow);
    return () => document.removeEventListener('fullscreenchange', follow);
  }, []);
  if (!document.fullscreenEnabled) return null;
  // The browser may refuse; the screens work the same without it.
  const toggle = () => void (isFull ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  return <Tool icon={isFull ? CornersIn : CornersOut} label={isFull ? 'Thoát toàn màn hình' : 'Toàn màn hình'} letGo onPress={toggle} />;
}
