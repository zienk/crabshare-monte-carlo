import { ArrowCounterClockwise, DotsThree, DownloadSimple, FolderOpen, type Icon } from '@phosphor-icons/react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { MAX_SEED } from '../engine/simulate';
import { download, exportScenario, importScenario } from '../state/files';
import { RUNS, validateSeed, type AppState } from '../state/state';
import { store, useApp } from '../state/store';
import { formatNumber, Segmented, useNumberText } from '../ui';
import { say } from './message';

const undoTo = (before: AppState) => () => store.replace(() => before);

function save() {
  const { valid, issues, ruleBIssues, planIssues } = store.get();
  // The day where the reader is, as 2026-12-27.
  download(`kich-ban-crabshare-${new Date().toLocaleDateString('sv')}.json`, exportScenario(valid));
  const mistakes = issues.length + ruleBIssues.length + planIssues.length > 0;
  say({ kind: 'info', text: mistakes ? 'Đã tải kịch bản. Ô đang nhập sai được lưu theo số hợp lệ gần nhất.' : 'Đã tải kịch bản.' });
}

async function open(file: File) {
  const result = importScenario(await file.text().catch(() => ''));
  if (!result.ok) return say({ kind: 'error', text: `${result.message} Kịch bản đang dùng vẫn được giữ nguyên.` });
  const before = store.get().valid;
  store.replace(() => result.state);
  say({ kind: 'info', text: `Đã mở kịch bản từ tệp ${file.name}.`, undo: undoTo(before) });
}

function reset() {
  const before = store.get().valid;
  store.reset();
  say({ kind: 'info', text: 'Đã đặt lại mọi số về mặc định.', undo: undoTo(before) });
}

function Item({ icon: Glyph, note, onClick, children }: { icon: Icon; note: string; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" className="menu__item" onClick={onClick}>
      <Glyph size={20} className="mt-px flex-none" aria-hidden />
      <span>
        <span className="block font-medium">{children}</span>
        <span className="block text-small text-muted">{note}</span>
      </span>
    </button>
  );
}

function SeedField({ seed }: { seed: number }) {
  const id = useId();
  // Only a valid seed reaches the state, so pages never see another one.
  const [draft, setDraft] = useState(seed);
  const { message, inputProps } = useNumberText({
    value: draft,
    limits: { min: 0, max: MAX_SEED, step: 1 },
    issue: validateSeed(draft)[0]?.message,
    onChange: (value) => {
      if (value === null) return;
      setDraft(value);
      if (validateSeed(value).length === 0) store.update((s) => ({ ...s, seed: value }));
    },
  });
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id} className="font-medium">
          Số khởi đầu <span className="text-small font-normal text-muted">seed</span>
        </label>
        <div className="w-28">
          <input id={id} className="field-input" aria-describedby={`${id}note`} {...inputProps} />
        </div>
      </div>
      <p id={`${id}note`} className="mt-1.5 text-small text-muted">
        {message ? <span className="text-error">{message}</span> : 'Giữ số này thì ra đúng kết quả cũ. Đổi số là thử một loạt lô ngẫu nhiên khác.'}
      </p>
    </div>
  );
}

/** Number of runs, seed and the scenario file, for all pages. */
export function Menu() {
  const { state, revision } = useApp();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  // A half-typed seed is dropped when the menu closes, where nobody would see its message.
  const [closed, setClosed] = useState(0);
  const runs = `${formatNumber(state.runs)} lô`;
  const then = (action: () => void) => () => {
    panel.current?.hidePopover();
    action();
  };
  return (
    <>
      <button type="button" className="bar-button" popoverTarget={id} aria-label={`${runs} mỗi lần chạy, mở trình đơn`}>
        {runs}
        <DotsThree size={22} weight="bold" aria-hidden />
      </button>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Tệp kịch bản"
        onChange={(event) => {
          const [file] = event.currentTarget.files ?? [];
          // So the same file can be chosen again after it was corrected.
          event.currentTarget.value = '';
          if (file) void open(file);
        }}
      />
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label="Trình đơn"
        className="popover menu"
        onToggle={(event) => event.newState === 'closed' && setClosed(closed + 1)}
      >
        <div className="space-y-5 p-4">
          <div>
            <p className="mb-1.5 font-medium">Số lô mỗi lần chạy</p>
            <Segmented
              label="Số lô mỗi lần chạy"
              fill
              value={state.runs}
              onChange={(next) => store.update((s) => ({ ...s, runs: next }))}
              options={RUNS.map((value) => ({ value, label: formatNumber(value) }))}
            />
            <p className="mt-1.5 text-small text-muted">Chạy nhiều lô hơn thì kết quả ổn định hơn, nhưng phải chờ lâu hơn.</p>
          </div>
          <SeedField key={`${revision} ${closed}`} seed={state.seed} />
        </div>
        <div className="border-t border-hairline p-2">
          <Item icon={DownloadSimple} note="Lưu mọi số đã nhập thành một tệp" onClick={then(save)}>
            Tải kịch bản
          </Item>
          <Item icon={FolderOpen} note="Dùng lại một tệp đã lưu" onClick={then(() => picker.current?.click())}>
            Mở kịch bản
          </Item>
          <Item icon={ArrowCounterClockwise} note="Mọi trang, cả hai loại cua" onClick={then(reset)}>
            Đặt lại mặc định
          </Item>
        </div>
      </div>
    </>
  );
}
