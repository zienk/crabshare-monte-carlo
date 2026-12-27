import type { Async } from '../../state/useSimulation';
import { Button, Notice } from '../../ui';

/** Why a run failed, with a way to ask again. */
export function RunError({ run }: { run: Async<unknown> }) {
  if (!run.error) return null;
  return (
    <div className="mb-6 max-w-[720px]">
      <Notice kind="error" action={<Button onClick={run.retry}>Thử lại</Button>}>
        {run.error} {run.data !== null && 'Kết quả đang hiện là của lần chạy trước.'}
      </Notice>
    </div>
  );
}
