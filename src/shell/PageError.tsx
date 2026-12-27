import { Component, type ReactNode } from 'react';
import { Button, Notice } from '../ui';

interface PageErrorProps {
  /** Tries the page again when this changes: a reset or another file may have cured it. */
  revision: number;
  children: ReactNode;
}

/** Stands in for a page that failed, so the bar and the other pages still work. */
export class PageError extends Component<PageErrorProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(before: PageErrorProps) {
    if (this.state.failed && before.revision !== this.props.revision) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="max-w-[720px] px-4 pt-10 sm:px-8">
        <h1 className="sr-only">Trang gặp lỗi</h1>
        <Notice kind="error" action={<Button onClick={() => location.reload()}>Tải lại trang</Button>}>
          Trang này gặp lỗi nên không hiện được. Hãy tải lại trang, các số đã nhập vẫn còn. Nếu vẫn lỗi, hãy mở trình đơn ở góc phải và chọn
          “Đặt lại mặc định”.
        </Notice>
      </main>
    );
  }
}
